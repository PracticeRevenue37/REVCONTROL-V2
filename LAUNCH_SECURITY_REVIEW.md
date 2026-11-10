# Launch dependency remediation investigation

Read-only: no project edits, installs, updates, builds, or secret/environment reads. Public npm metadata fetched directly from https://registry.npmjs.org/<package>. Installed package.json versions agree with bun.lock. Advisory applicability and fixed boundaries below come from the supplied scan, not independent exploit reproduction.

## Recommended low-risk changes

In package.json dependencies, replace zod ^4.6.5 with ^4.6.6 (minimum patched version; 4.6.7 is also published). Exact command for the applying agent:

```sh
bun add zod@4.6.6
```

Preserve existing overrides. Replace the package.json overrides object with:

```json
{
  "rolldown": "1.2.1",
  "dompurify": "3.4.17",
  "undici": "7.30.1",
  "source-map-js": "1.2.2",
  "js-yaml": "4.3.2",
  "body-parser": "2.4.0",
  "brace-expansion": "1.1.21"
}
```

Then run `bun install` to regenerate bun.lock (not executed here). All six transitive pins are published and satisfy the observed consumer ranges. Prefer these targeted overrides to adding unused direct dependencies or broad parent upgrades. zod 4.6.6 satisfies all observed zod consumers; ensure the resulting lock has no remaining vulnerable duplicate.

- dompurify 3.4.16 -> 3.4.17: mermaid 11.17.2 requests ^3.3.3; fixes BOTH critical/high alerts. Do not use 3.4.16: scan boundaries are strict >.
- undici 7.30.0 -> 7.30.1: @ai-sdk/provider-utils requests ^7.29.0; Node >=20.18.1. Do NOT jump to latest 8.12.3 (major and Node >=22.19.0).
- source-map-js 1.2.1 -> 1.2.2: @tailwindcss/node requests ^1.2.1.
- js-yaml 4.3.0 -> 4.3.2: xmlbuilder2 requests ^4.1.1 and eslint tooling ^4.3.0. Fixes both YAML alerts without latest-major 5.5.0.
- body-parser 2.3.0 -> 2.4.0: express 5.2.1 requests ^2.2.1; Node >=18.
- brace-expansion 1.1.16 -> 1.1.21: minimatch 3.1.5 requests ^1.1.7; fixes all four high alerts plus the moderate alert. Do NOT use latest-major 5.0.12.

## Import paths and higher-risk decisions

### xlsx: public npm cannot supply a patched release

Installed 0.18.5; npm latest is STILL 0.18.5. Neither scan command `bun add xlsx@0.19.3` nor `bun add xlsx@0.20.2` can resolve against public npm. Both alerts require >=0.20.2 overall. Official SheetJS docs identify 0.20.3 at https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz (HEAD returned 200; a Python GET returned 403, so archive contents were not independently inspected).

Conditional recommended source migration, after artifact/provenance review:

```sh
bun add 'xlsx@https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz'
```

Exact package.json replacement: dependencies.xlsx = "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz". Imports remain xlsx. This is a 0.x minor/API-risk plus distribution-source change, not a safe patch and not a mandatory switch to a different spreadsheet library. Do not substitute an unrelated npm fork without review.

Reachable server parsing: src/backend/fns/parse-file.server.ts:27,62-64 and refresh-reference.server.ts:24,46-47 use XLSX.read(Uint8Array,{type:"array",cellDates:true}) and utils.sheet_to_json with header:1, raw:false, dateNF and defval. Test XLS/XLSX, dates, blank cells, malicious workbooks, and reference refresh. Official install documentation: https://docs.sheetjs.com/docs/getting-started/installation/nodejs/ .

### unpdf / tar: genuine major or dependency-chain removal needed

Installed chain: unpdf 0.12.1 -> optional canvas ^2.11.2 (2.11.2) -> @mapbox/node-pre-gyp ^1.0.0 (1.0.11) -> tar ^6.1.11 (6.2.1). The sibling chain is node-pre-gyp -> rimraf 3 -> glob 7 -> minimatch 3 -> brace-expansion 1.1.16. No tar 6 release newer than 6.2.1 is published. tar 7.5.22 is published and exceeds every scan cutoff, including >7.5.20, but DOES NOT satisfy ^6.1.11. Do not blindly override tar to 7 or canvas to 3: both bypass upstream major constraints.

unpdf 0.12.2 is the newest 0.x and STILL depends optionally on canvas ^2.11.2: not a fix. Recommended migration after runtime validation:

```sh
bun add unpdf@1.9.1
```

Exact package.json replacement: dependencies.unpdf = "1.9.1" (use --exact if pin preservation is required). This is a real 0.x -> 1.x major and requires Node >=22. Published 1.9.1 has no ordinary/optional dependencies; @napi-rs/canvas is an OPTIONAL peer, only add if an actually used rendering path needs it. Do not add canvas just to replace a removed dependency.

src/backend/fns/tier2.server.ts:24,52-53 uses getDocumentProxy(bytes), then extractText(pdf,{mergePages:true}). Published 1.9.1 declarations retain both signatures, with merged text:string. Default serverless PDF.js build remains available. Test actual PDFs, fonts, worker/serverless deployment, extraction quality, encrypted/malformed documents, and deployed runtime. API-surface compatibility is verified, runtime compatibility is not. Removing the optional native canvas chain may avoid tar exposure in a constrained text-only deployment, but global --no-optional is not a safe general recommendation because other packages require optional native binaries. tar is native-addon installation/archive handling, not the PDF text parser itself; distinguish lockfile presence from runtime exploitability.

### MCP: same-major patches exist, wrapper update alone does NOT fix them

Installed @lovable.dev/mcp-js 3.0.4 pins sdk 1.28.0 and server 2.0.0; server pins core 2.0.0. Public npm latest stable wrapper 3.3.0 STILL pins sdk 1.28.0 and server 2.0.0 (while adding core/client 2.3.0). Consequently `bun update @lovable.dev/mcp-js` / `bun add @lovable.dev/mcp-js@3.3.0` alone does not clear the high MCP alerts. Do not adopt 4.0.0-rc.1 merely for security.

Published security targets: @modelcontextprotocol/sdk 1.32.0 (Node >=18), @modelcontextprotocol/server 2.3.0 (Node >=20), with server pulling exact core 2.3.0. These are same-major upgrades but violate the wrapper's EXACT pins, unlike the low-risk range-compatible overrides above. Not approved as a blind compatible override. A maintainer-reviewed/tested candidate adds these two overrides to the earlier object:

```json
{
  "@modelcontextprotocol/sdk": "1.32.0",
  "@modelcontextprotocol/server": "2.3.0"
}
```

Do not separately force core 2.0.0; server 2.3.0 needs core 2.3.0. Current wrapper imports sdk/server/zod-compat.js, sdk/server/zod-json-schema-compat.js, and server exports McpServer, createMcpHandler, CLIENT_INFO_META_KEY, CLIENT_CAPABILITIES_META_KEY. SDK 1.32.0 retains wildcard subpath exports; server 2.3.0 retains the referenced symbols in its published implementation. This supports feasibility but does not prove behavior compatibility across pinned versions. Require integration tests or upstream approval before applying; no unavoidable MCP major is established.

Actual reachability: vite.config.ts:8 mcpPlugin; src/routes/mcp.ts createTanStackMcpHandler; src/routes/[.well-known]/oauth-protected-resource.ts metadata handler; src/lib/mcp/index.ts defineMcp; src/lib/mcp/tools/get-app-info.ts defineTool. Current tool has empty schema and static read-only response; no app-defined experimental tasks or OAuth client found. Wrapper 3.0.4 constructs a fresh server per request through createMcpHandler(...,{legacy:"stateless",maxSubscriptions:0}), reducing shared-instance/session exposure but NOT fixing validation DoS or declaring the package safe. Test initialize/list-tools/call-tool, OAuth metadata/auth, malformed/oversized requests, concurrent-client isolation and Vite generation. Generated routes should not be hand-edited.

### Other application paths

AI: src/routes/api/assistant.ts createAnthropic + streamText, and app.assistant.$threadId.tsx useChat + DefaultChatTransport -> AI provider-utils -> undici. Preserve AI parent versions; patched undici 7 is sufficient for the supplied alerts.
Mermaid: src/components/ai-elements/message.tsx:18 -> @streamdown/mermaid -> mermaid -> dompurify. Preserve plugin; sanitize hostile Mermaid/AI output in regression tests.
Zod: src/pages/public/SignupForm.tsx and src/routes/api/signup-check.ts plus MCP/core and TanStack router-generator/plugin. Single patched 4.x resolution is compatible with observed ^4.2.0, ^4.5.4, and ^3.25 || ^4.0 constraints.
YAML attribution: scan lists TanStack Start, while lock edges found for YAML are xmlbuilder2 (transitive framework tooling) and eslint; verify production bundling rather than treating all scan parent labels as direct imports. Tailwind source maps are build tooling.

## Full critical/high alert table (verbatim scan rows)

| Package                 | Installed | Severity | Advisory                                                                                                                                                              | Fixed in                           | Scan suggestion     |
| ----------------------- | --------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------- |
| @streamdown/mermaid     | 1.0.3     | critical | DOMPurify SAFE_FOR_TEMPLATES bypass: split template expressions survive in attached shadow root content on DOM output modes (via dompurify)                           | dompurify@>3.4.16                  | -                   |
| unpdf                   | 0.12.1    | critical | node-tar: Decompression/parse DoS via unlimited input (via tar)                                                                                                       | tar@>7.5.18                        | -                   |
| @ai-sdk/anthropic       | 4.0.71    | high     | undici vulnerable to Denial of Service via unhandled error on excessive content-encodings (via undici)                                                                | undici@7.30.1                      | -                   |
| @ai-sdk/react           | 4.0.125   | high     | undici vulnerable to Denial of Service via unhandled error on excessive content-encodings (via undici)                                                                | undici@7.30.1                      | -                   |
| @lovable.dev/mcp-js     | 3.0.4     | high     | MCP TypeScript server SDK: Shared transport or server instances delivered one HTTP client's messages to another (via @modelcontextprotocol/server)                    | @modelcontextprotocol/server@2.3.0 | -                   |
| @lovable.dev/mcp-js     | 3.0.4     | high     | MCP TypeScript SDK: Experimental tasks were not tied to the session that created them (via @modelcontextprotocol/sdk)                                                 | @modelcontextprotocol/sdk@1.32.0   | -                   |
| @lovable.dev/mcp-js     | 3.0.4     | high     | MCP TypeScript SDK: OAuth client could send credentials to an authorization server chosen by the MCP server (via @modelcontextprotocol/sdk)                           | @modelcontextprotocol/sdk@1.31.0   | -                   |
| @lovable.dev/mcp-js     | 3.0.4     | high     | MCP TypeScript SDK: One HTTP request within the default size limit could exhaust server memory during validation (via @modelcontextprotocol/sdk)                      | @modelcontextprotocol/sdk@1.32.0   | -                   |
| @lovable.dev/mcp-js     | 3.0.4     | high     | MCP TypeScript SDK: One HTTP request within the default size limit could exhaust server memory during validation (via @modelcontextprotocol/server)                   | @modelcontextprotocol/server@2.3.0 | -                   |
| @lovable.dev/mcp-js     | 3.0.4     | high     | Zod can exhaust memory while validating oversized constrained collections (via zod)                                                                                   | zod@4.6.6                          | -                   |
| @lovable.dev/mcp-js     | 3.0.4     | high     | body-parser vulnerable to Denial of Service via trailing bytes after a compressed request body (via body-parser)                                                      | body-parser@2.4.0                  | -                   |
| @streamdown/mermaid     | 1.0.3     | high     | DOMPurify IN_PLACE: hook that removes a parent or sibling leaves the detached subtree's event handlers armed (incomplete fix for GHSA-p98j-92pf-mc4p) (via dompurify) | dompurify@>3.4.16                  | -                   |
| @tailwindcss/vite       | 4.3.3     | high     | source-map-js allows event-loop denial of service through indexed source-map section offsets (via source-map-js)                                                      | source-map-js@1.2.2                | -                   |
| @tanstack/react-start   | 1.168.60  | high     | JS-YAML: Quadratic CPU consumption in !!omap resolution (3.x and 4.x) — CVE-2026-59870 fix not backported (via js-yaml)                                               | js-yaml@4.3.1                      | -                   |
| @tanstack/react-start   | 1.168.60  | high     | Zod can exhaust memory while validating oversized constrained collections (via zod)                                                                                   | zod@4.6.6                          | -                   |
| @tanstack/react-start   | 1.168.60  | high     | js-yaml: maxTotalMergeKeys does not limit CPU use for empty merge sources (via js-yaml)                                                                               | js-yaml@4.3.2                      | -                   |
| @tanstack/router-plugin | 1.168.42  | high     | Zod can exhaust memory while validating oversized constrained collections (via zod)                                                                                   | zod@4.6.6                          | -                   |
| ai                      | 7.0.122   | high     | undici vulnerable to Denial of Service via unhandled error on excessive content-encodings (via undici)                                                                | undici@7.30.1                      | -                   |
| unpdf                   | 0.12.1    | high     | Arbitrary File Read/Write via Hardlink Target Escape Through Symlink Chain in node-tar Extraction (via tar)                                                           | tar@7.5.8                          | -                   |
| unpdf                   | 0.12.1    | high     | Race Condition in node-tar Path Reservations via Unicode Ligature Collisions on macOS APFS (via tar)                                                                  | tar@>7.5.3                         | -                   |
| unpdf                   | 0.12.1    | high     | brace-expansion: DoS via unbounded expansion length causing an out-of-memory process crash (via brace-expansion)                                                      | brace-expansion@1.1.17             | -                   |
| unpdf                   | 0.12.1    | high     | brace-expansion: DoS via unbounded intermediate arrays, bypassing the CVE-2026-14257 mitigation (via brace-expansion)                                                 | brace-expansion@1.1.18             | -                   |
| unpdf                   | 0.12.1    | high     | brace-expansion: DoS via uncontrolled recursion in parseCommaParts causing stack exhaustion (via brace-expansion)                                                     | brace-expansion@1.1.19             | -                   |
| unpdf                   | 0.12.1    | high     | brace-expansion: DoS via uncontrolled recursion on nested brace groups causing stack exhaustion (via brace-expansion)                                                 | brace-expansion@1.1.20             | -                   |
| unpdf                   | 0.12.1    | high     | node-tar Symlink Path Traversal via Drive-Relative Linkpath (via tar)                                                                                                 | tar@>7.5.10                        | -                   |
| unpdf                   | 0.12.1    | high     | node-tar Vulnerable to Arbitrary File Creation/Overwrite via Hardlink Path Traversal (via tar)                                                                        | tar@7.5.7                          | -                   |
| unpdf                   | 0.12.1    | high     | node-tar is Vulnerable to Arbitrary File Overwrite and Symlink Poisoning via Insufficient Path Sanitization (via tar)                                                 | tar@>7.5.2                         | -                   |
| unpdf                   | 0.12.1    | high     | node-tar: Negative tar entry size causes infinite loop in archive replace (via tar)                                                                                   | tar@>7.5.17                        | -                   |
| unpdf                   | 0.12.1    | high     | node-tar: Uncontrolled recursion in mapHas/filesFilter allows uncatchable stack-overflow DoS via crafted long-path tar with member selection (via tar)                | tar@>7.5.20                        | -                   |
| unpdf                   | 0.12.1    | high     | tar has Hardlink Path Traversal via Drive-Relative Linkpath (via tar)                                                                                                 | tar@>7.5.9                         | -                   |
| xlsx                    | 0.18.5    | high     | Prototype Pollution in sheetJS                                                                                                                                        | 0.19.3                             | bun add xlsx@0.19.3 |
| xlsx                    | 0.18.5    | high     | SheetJS Regular Expression Denial of Service (ReDoS)                                                                                                                  | 0.20.2                             | bun add xlsx@0.20.2 |
| zod                     | 4.6.5     | high     | Zod can exhaust memory while validating oversized constrained collections                                                                                             | 4.6.6                              | bun add zod@4.6.6   |

Total: 33 critical/high alert rows (2 critical, 31 high). Moderate rows were also read; targeted pins above resolve overlapping moderate issues, but remaining MCP hono/fast-uri/ip-address moderate alerts need a separate scoped pass. Do not claim the entire scan is clean. After applying, regenerate lock, rescan, and run integration checks; nothing has been installed or tested in this read-only investigation.

## Applied on 2026-10-27

Seven range-compatible patches installed: zod 4.6.6, dompurify 3.4.17, undici 7.30.1, source-map-js 1.2.2, js-yaml 4.3.2, body-parser 2.4.0, brace-expansion 1.1.21. Fresh dependency scan: 16 critical/high rows remain (1 critical, 15 high), down from 33.

Remaining packages: unpdf 0.12.1 (1 critical and 8 high tar alerts), @lovable.dev/mcp-js 3.0.4 (5 high SDK/server alerts), xlsx 0.18.5 (2 high alerts). These require separately validated major/pin/source migrations; none was forced.

Access: shared session gate now covers all 14 private registry services before module loading. Booking webhook retains secret verification; cron retains scheduler/server authentication. Public login/reset/signup remain deliberate exceptions. /mcp exposes only static get_app_info; no database/user/audit tools. Its warning remains unresolved, not a patient-data exposure. OAuth addition awaits supported own-auth integration rather than switching authentication systems.

Fixed stale coder-assignment authority; legacy admin MFA reset delegates to canonical reset; mandatory reset cleanup/session errors fail closed. Chart-note/sample-list disclosure fails closed on audit-log failure. Existing BAA download already fails closed and its tests pass.

Browser: full phone heading verified at 390px. Sample browser title includes REVLENS. All content-route titles and descriptions inspected; descriptions consistently include REVLENS. 18 anonymous private-route requests return 401. No publishing performed. Signed-in tenant/action end-to-end verification remains blocked by isolated role sessions.

Deep scan was started before this request and has not yet delivered its completion notification; no results inferred or marked fixed.

Verification: 140 Vitest assertions passed across 11 files, plus 4 Bun synthetic-parser tests (144 total). The first attempted Vitest run incorrectly included two Bun test files and failed to import bun:test; the parser file was rerun successfully with Bun. The staging golden-engine integration was not run because it requires an isolated backend. Automatic preview compilation reports build OK. These results do not establish successful authenticated tenant flows, comprehensive handler action matrices, or published runtime behavior.

## Remaining-alert remediation (2026-10-27, second pass)

| Package                                          | Where used                                                                                                                                                | Decision                                                                                                                                                | Result                                                                                                                                         |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| xlsx 0.18.5 (2 high)                             | Excel uploads (`parse-file.server.ts` readSpreadsheet; Upload Center accepts .xlsx/.xls) and admin reference-data refresh (`refresh-reference.server.ts`) | **Replace** — needed, so swapped npm `xlsx` for the official SheetJS CDN release, pinned exactly: `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` | Before/after read of a synthetic workbook: identical rows                                                                                      |
| unpdf 0.12.1 (1 critical, 8 high via tar/canvas) | Chart-note text extraction only (`tier2.server.ts` extractNoteText). BAA PDFs use pdf-lib; reports print from the browser — neither uses unpdf            | **Upgrade** to 1.9.1 (no canvas/tar dependency chain; same API)                                                                                         | Same text from a synthetic 2-page note; only difference: pages now joined by a line break instead of a space (no effect on audit calculations) |
| @lovable.dev/mcp-js 3.0.4 (5 high)               | `/mcp` endpoint with one static `get_app_info` tool; no app feature used it                                                                               | **Remove** — package, plugin, `src/lib/mcp`, `/mcp` and `/.well-known/oauth-protected-resource` deleted                                                 | Both URLs now return 404                                                                                                                       |

**New dependency scan:** 0 known vulnerabilities in 40 production dependencies (was 16 critical/high + 10 medium).

**Tests:** 183 Vitest tests (security, MFA, PHI/email privacy, BAA PDF/download, CSV, soft-launch, new `file-readers.test.ts`) + 11 Bun tests (parsers, engine golden, no-client-run-audit) pass. Build OK.

### Still open

- **Medium:** the scanner cannot check the SheetJS CDN tarball (not on npm); watch SheetJS advisories manually and bump the pinned URL.
- **Medium:** unpdf 1.x on the live server runtime is untested with real chart notes (works locally); try one synthetic chart-note upload after the next publish.
- **Low:** real Excel files from practices were not re-tested — only a synthetic workbook.
- Nothing was published; the live site still runs the old packages and the old `/mcp` until republished.
