import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  authorized,
  boundedBytes,
  connectionConfig,
  eligibleFile,
  MAX_BYTES,
  requestInput,
  verifiedHostKey,
} from "./safety.mjs";

const id = "11111111-1111-4111-8111-111111111111";
test("rejects unauthorized and unset bridge credentials", () => {
  assert.equal(authorized("Bearer synthetic-test-only", "synthetic-test-only"), true);
  assert.equal(authorized("Bearer wrong", "synthetic-test-only"), false);
  assert.equal(authorized(undefined, undefined), false);
});
test("allows only opaque connection IDs and safe selected filenames", () => {
  assert.equal(requestInput({ connection_id: id, action: "test" }).connectionId, id);
  for (const file of ["../synthetic.835", "/synthetic.835", "synthetic%2f.835", "synthetic.exe"])
    assert.throws(() => requestInput({ connection_id: id, action: "fetch", file, version: "1" }));
  assert.throws(() => requestInput({ connection_id: "other", action: "test" }));
});
test("pins server keys and rejects mismatches", () => {
  const key = Buffer.from("synthetic-host-key");
  const pin = `SHA256:${createHash("sha256").update(key).digest("base64").replace(/=+$/, "")}`;
  assert.equal(verifiedHostKey(key, pin), true);
  assert.equal(verifiedHostKey(Buffer.from("different-test-key"), pin), false);
});
test("rejects unrestricted, traversal and encoded operator folders", () => {
  const config = {
    org_id: id,
    host: "sftp.example.test",
    username: "test-only",
    private_key: "synthetic-not-a-key",
    host_key: `SHA256:${"a".repeat(43)}`,
    root: "/test-practice/inbox",
  };
  assert.equal(connectionConfig(config).port, 22);
  for (const root of ["/", "/test/../other", "/test/%2e%2e", "/test\\other"])
    assert.throws(() => connectionConfig({ ...config, root }));
});
test("accepts only regular bounded X12 files, never symlinks", () => {
  const file = { name: "synthetic.835", type: "-", size: 100, modifyTime: 1000 };
  assert.equal(eligibleFile(file), true);
  assert.equal(eligibleFile({ ...file, type: "l" }), false);
  assert.equal(eligibleFile({ ...file, size: MAX_BYTES + 1 }), false);
});
test("bounds actual transferred bytes at the locked 50 MiB cap", () => {
  assert.equal(MAX_BYTES, 50 * 1024 * 1024);
  assert.equal(boundedBytes(MAX_BYTES - 1, Buffer.alloc(1)), MAX_BYTES);
  assert.throws(() => boundedBytes(MAX_BYTES, Buffer.alloc(1)), /FILE_SIZE_REJECTED/);
});
