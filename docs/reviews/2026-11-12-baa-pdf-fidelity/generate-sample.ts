import { writeFileSync } from "node:fs";
import { extractText } from "unpdf";
import { baaPdf } from "../../../src/backend/fns/email-delivery.server";
import { baaSample } from "../../../tests/fixtures/baa-sample";

// Offline only: no database, storage or email access.
const bytes = Uint8Array.from(atob(await baaPdf(baaSample)), (c) => c.charCodeAt(0));
writeFileSync(new URL("synthetic-baa.pdf", import.meta.url), bytes);
const byteLength = bytes.length;
const { text, totalPages } = await extractText(bytes, { mergePages: true });
writeFileSync(new URL("synthetic-baa.txt", import.meta.url), text);
console.log(`Synthetic BAA: ${totalPages} pages, ${byteLength} bytes.`);
console.log(
  text
    .split("\n")
    .filter((line) => line.includes("§ 160.103") || line.includes("— UControl Billing"))
    .join("\n"),
);
