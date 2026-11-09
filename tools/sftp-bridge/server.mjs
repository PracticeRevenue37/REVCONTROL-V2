// External Node host only: never imported by the app's server or browser bundle.
import { createServer } from "node:http";
import { Writable } from "node:stream";
import {
  authorized,
  boundedBytes,
  connectionConfig,
  eligibleFile,
  MAX_FILES,
  requestInput,
  verifiedHostKey,
  versionOf,
} from "./safety.mjs";

const token = process.env.SFTP_BRIDGE_TOKEN;
const provisioned = JSON.parse(process.env.SFTP_BRIDGE_CONNECTIONS_JSON ?? "{}");
if (!token) throw new Error("BRIDGE_NOT_CONFIGURED");
const configs = new Map(
  Object.entries(provisioned).map(([id, config]) => [id, connectionConfig(config)]),
);
let busy = false;
const send = (res, status, body) => {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};

const server = createServer(async (req, res) => {
  if (req.url !== "/v1/sftp" || req.method !== "POST") return send(res, 404, { code: "NOT_FOUND" });
  if (!authorized(req.headers.authorization, token))
    return send(res, 401, { code: "NOT_AUTHORIZED" });
  if (busy) return send(res, 409, { code: "BRIDGE_BUSY" });
  busy = true;
  let client;
  let timeout;
  const close = () => {
    void client?.end().catch(() => {});
  };
  req.on("aborted", close);
  res.on("close", close);
  try {
    let text = "";
    for await (const chunk of req) {
      text += chunk.toString("utf8");
      if (Buffer.byteLength(text) > 4096) throw new Error("INVALID_REQUEST");
    }
    const input = requestInput(JSON.parse(text));
    const config = configs.get(input.connectionId);
    if (!config) return send(res, 404, { code: "NOT_CONFIGURED" });
    const { default: SftpClient } = await import("ssh2-sftp-client");
    client = new SftpClient();
    timeout = setTimeout(() => {
      send(res, 504, { code: "SFTP_TIMEOUT" });
      close();
    }, 45_000);
    await client.connect({
      host: config.host,
      port: config.port,
      username: config.username,
      privateKey: config.private_key,
      passphrase: config.passphrase,
      readyTimeout: 15_000,
      retries: 0,
      hostVerifier: (key) => verifiedHostKey(key, config.host_key),
    });
    const resolved = await client.realPath(config.root);
    if (resolved !== config.root) throw new Error("BAD_FOLDER");
    if (input.action === "test") {
      const stat = await client.stat(config.root);
      if (!stat.isDirectory) throw new Error("BAD_FOLDER");
      return send(res, 200, { ok: true });
    }
    const listed = await client.list(config.root);
    if (listed.length > 5000) throw new Error("DIRECTORY_LIMIT");
    const files = listed.filter(eligibleFile).sort((a, b) => a.name.localeCompare(b.name));
    if (input.action === "list")
      return send(res, 200, {
        files: files
          .slice(0, MAX_FILES)
          .map((f) => ({ name: f.name, path: f.name, version: versionOf(f), size: f.size })),
        truncated: files.length > MAX_FILES,
      });
    const file = files.find((f) => f.name === input.file && versionOf(f) === input.version);
    if (!file) throw new Error("FILE_CHANGED");
    const path = `${config.root}/${file.name}`;
    if ((await client.realPath(path)) !== path) throw new Error("BAD_FOLDER");
    const chunks = [];
    let size = 0;
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        try {
          size = boundedBytes(size, chunk);
          chunks.push(Buffer.from(chunk));
          callback();
        } catch {
          callback(new Error("FILE_SIZE_REJECTED"));
        }
      },
    });
    await client.get(path, sink);
    const after = await client.stat(path);
    if (size !== file.size || after.size !== file.size || after.modifyTime !== file.modifyTime)
      throw new Error("FILE_CHANGED");
    if (!res.writableEnded && !res.destroyed) {
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": size,
        "Cache-Control": "no-store",
      });
      res.end(Buffer.concat(chunks, size));
    }
  } catch (error) {
    const allowed = [
      "INVALID_REQUEST",
      "BAD_FOLDER",
      "DIRECTORY_LIMIT",
      "FILE_CHANGED",
      "FILE_SIZE_REJECTED",
    ];
    send(res, 422, { code: allowed.includes(error?.message) ? error.message : "SFTP_UNAVAILABLE" });
  } finally {
    clearTimeout(timeout);
    await client?.end().catch(() => {});
    busy = false;
  }
});
server.requestTimeout = 15_000;
server.headersTimeout = 10_000;
server.listen(Number(process.env.PORT ?? 8081), "127.0.0.1");
