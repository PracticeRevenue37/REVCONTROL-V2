import { expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { dropPrefix, assertDropFile } from "@/backend/fns/connectors/types";
import { gmailRaw } from "@/backend/fns/email-delivery.server";
import { inspectChartNote, inspectUpload } from "@/lib/file-security";
import { readUploadArchive } from "@/lib/upload-archive";

const org = "11111111-1111-4111-8111-111111111111";

it("connector prefix rejects every ASCII control and DEL", () => {
  for (const code of [...Array.from({ length: 32 }, (_, n) => n), 127]) {
    expect(() =>
      dropPrefix({ org_id: org, drop_path: `${org}/inbox${String.fromCharCode(code)}` }),
    ).toThrow("BAD_DROP_PATH");
  }
});

it("connector member names reject every ASCII control and DEL", () => {
  for (const code of [...Array.from({ length: 32 }, (_, n) => n), 127]) {
    const name = `synthetic${String.fromCharCode(code)}.835`;
    expect(() =>
      assertDropFile(`${org}/inbox`, {
        name,
        path: `${org}/inbox/${name}`,
        version: "1",
        size: 20,
      }),
    ).toThrow("BAD_DROP_PATH");
  }
});

it("Gmail headers reject CR, LF and NUL injection", () => {
  for (const control of ["\r", "\n", String.fromCharCode(0)]) {
    expect(() =>
      gmailRaw(
        {
          to: "synthetic@example.test",
          subject: `Synthetic${control}Bcc: other`,
          html: "Synthetic",
          text: "Synthetic",
        },
        "sender@example.test",
        "reply@example.test",
      ),
    ).toThrow("INVALID_EMAIL_HEADER");
  }
});

it("chart TXT rejects forbidden controls and DEL but permits tab/newline/CR", async () => {
  for (const code of [
    ...Array.from({ length: 32 }, (_, n) => n).filter((n) => ![9, 10, 13].includes(n)),
    127,
  ]) {
    await expect(
      inspectChartNote("synthetic.txt", strToU8(`Synthetic${String.fromCharCode(code)}note`)),
    ).rejects.toThrow("TEXT_CONTENT_REJECTED");
  }
  expect(await inspectChartNote("synthetic.txt", strToU8("Synthetic\ttext\r\nnote"))).toBe("TXT");
});

it("binary magic detects ZIP and ELF rather than treating them as CSV text", () => {
  for (const bytes of [new Uint8Array([80, 75, 3, 4, 65]), new Uint8Array([127, 69, 76, 70, 65])]) {
    expect(() => inspectUpload(bytes)).toThrow("ACTIVE_CONTENT_REJECTED");
  }
});

it("ordinary upload text rejects forbidden controls but permits tab/newline/CR", () => {
  for (const code of Array.from({ length: 32 }, (_, n) => n).filter(
    (n) => ![9, 10, 13].includes(n),
  )) {
    expect(() =>
      inspectUpload(strToU8(`code,amount\nSynthetic${String.fromCharCode(code)},20`)),
    ).toThrow("TEXT_CONTENT_REJECTED");
  }
  expect(inspectUpload(strToU8("code,amount\r\nSynthetic\ttext,20"))).toBe("CSV");
});

it("ZIP rejects embedded NUL paths", () => {
  expect(() =>
    readUploadArchive(
      zipSync({ [`synthetic${String.fromCharCode(0)}.txt`]: strToU8("Synthetic") }),
    ),
  ).toThrow("ZIP_PATH_REJECTED");
});
