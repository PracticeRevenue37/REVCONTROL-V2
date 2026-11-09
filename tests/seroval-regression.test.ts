import { expect, it } from "vitest";
import { fromJSON, toJSON } from "seroval";
it("SSR serialization roundtrips dates, maps, regex and typed arrays after 1.6.11 patch", () => {
  const input = {
    date: new Date("2026-11-09T00:00:00Z"),
    map: new Map([["synthetic", 2]]),
    regex: /synthetic/gi,
    bytes: new Uint8Array([1, 2, 255]),
  };
  expect(fromJSON(toJSON(input))).toEqual(input);
});
it("does not execute a typed-array own constructor", () => {
  const bytes = new Uint8Array([1, 2]);
  Object.defineProperty(bytes, "constructor", {
    value: { name: '(()=>{throw Error("EXECUTED")})()' },
  });
  expect(() => fromJSON(toJSON(bytes))).not.toThrow("EXECUTED");
});
