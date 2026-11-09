import { createHash, timingSafeEqual } from "node:crypto";

export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_FILES = 100;
const ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,199}\.(835|837|edi|x12|txt)$/i;
const fail = () => {
  throw new Error("INVALID_REQUEST");
};

export function authorized(header, secret) {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const a = createHash("sha256").update(header.slice(7)).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

export function requestInput(body) {
  if (
    !body ||
    !ID.test(body.connection_id ?? "") ||
    !["test", "list", "fetch"].includes(body.action)
  )
    fail();
  if (
    body.action === "fetch" &&
    (!NAME.test(body.file ?? "") || !body.version || typeof body.version !== "string")
  )
    fail();
  return {
    connectionId: body.connection_id,
    action: body.action,
    file: body.file,
    version: body.version,
  };
}

export function connectionConfig(config) {
  // Host/folder are provisioned by the server operator, never accepted from requests.
  if (
    !config ||
    !ID.test(config.org_id ?? "") ||
    typeof config.host !== "string" ||
    !config.host ||
    /[\s/@?#]/.test(config.host) ||
    !config.username ||
    !config.private_key ||
    !/^SHA256:[A-Za-z0-9+/]{43}$/.test(config.host_key ?? "")
  )
    fail();
  const root = config.root;
  if (
    typeof root !== "string" ||
    !root.startsWith("/") ||
    root === "/" ||
    /[\\%\x00-\x1f\x7f]/.test(root) ||
    root
      .split("/")
      .slice(1)
      .some((p) => !p || p === "." || p === "..")
  )
    fail();
  const port = config.port ?? 22;
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail();
  return { ...config, port };
}

export function verifiedHostKey(key, expected) {
  const actual = `SHA256:${createHash("sha256").update(key).digest("base64").replace(/=+$/, "")}`;
  return actual === expected;
}

export function eligibleFile(file) {
  return (
    file.type === "-" &&
    NAME.test(file.name) &&
    Number.isSafeInteger(file.size) &&
    file.size > 0 &&
    file.size <= MAX_BYTES &&
    Number.isSafeInteger(file.modifyTime)
  );
}

export function versionOf(file) {
  return `${file.modifyTime}:${file.size}`;
}

export function boundedBytes(current, chunk) {
  const total = current + chunk.length;
  if (total > MAX_BYTES) throw new Error("FILE_SIZE_REJECTED");
  return total;
}
