import { writeFileSync } from "node:fs";
import { extractText } from "unpdf";
import { baaPdf } from "../../../src/backend/fns/email-delivery.server";
import { baaSample } from "../../../tests/fixtures/baa-sample";

// Offline synthetic sample only; previous samples and retained agreements are untouched.
const bytes = Uint8Array.from(atob(await baaPdf(baaSample)), (c) => c.charCodeAt(0));
const size = bytes.length;
writeFileSync(new URL("synthetic-baa-v2.pdf", import.meta.url), bytes);
const { text, totalPages } = await extractText(bytes, { mergePages: true });
writeFileSync(new URL("synthetic-baa-v2.txt", import.meta.url), text);
console.log(`Synthetic BAA v2: ${totalPages} pages, ${size} bytes`);
