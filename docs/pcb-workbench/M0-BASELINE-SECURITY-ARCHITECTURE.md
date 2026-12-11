# PCB Workbench V2 — M0: baseline, security audit, architecture decisions

Date: 11 Dec 2026. Spec: [PCB-WORKBENCH-V2-DEVELOPMENT-PLAN.md](../PCB-WORKBENCH-V2-DEVELOPMENT-PLAN.md) sections 2, 4, 5, 14 (M0).
Progress tracker: [PCB-WORKBENCH-V2-PROGRESS.md](../PCB-WORKBENCH-V2-PROGRESS.md).

## 1. Inventory (HEAD b1af46ee, before any V2 change)

| Area | Files | State |
|---|---|---|
| Schematic Reader 0.1.0 | `schematic.html`, `schematic/sr-parse.js` (549 lines, rules), `schematic/sr-app.js` (362, UI/OCR), `schematic/ocr/` (tesseract.js 5.1.1) | noindex, linked from `#schtools` |
| Boardview 0.6.0 | `boardview.html`, `boardview/bv-formats.js` (970), `bv-tvw.js` (380), `bv-app.js` (853), `bv-demo.js` (74), `boardview/pdfjs` (3.11.174), `boardview/fflate` (0.8.x) | indexed (`pipeline/seo.py`) |
| Tests | `tools/tests/schematic_parse_test.js`, `tools/tests/boardview_formats_test.js` | synthetic only |
| Deploy | `wrangler.jsonc` (static assets + `/api/*` Worker), `.assetsignore` (`/tools` not served), `sw.js` cache `shubietah-kb-v3` (does not pre-cache the readers) | Cloudflare Workers git build of `main` |
| CI | `.github/workflows/kb-checks.yml` | Actions unavailable (billing): local gate `bash tools/tests/run_all.sh` |

Boardview capabilities confirmed in code: canvas renderer with spatial grid, part/net search with suggestions, net highlight, `traceSignal` (series R/L/FB/F/JP, rails stop, GND skipped), PDF panel with text index + search (300 hits shown), cross-probe by name, notes per file hash, distance measure, KB links. Lists capped at 600 parts / 800 nets (`bv-app.js:523/526`).

## 2. Baseline test run (re-run, not copied from the audit)

| Command | Result (11 Dec, before changes) |
|---|---|
| `node tools/tests/schematic_parse_test.js` | 13 passed |
| `node tools/tests/boardview_formats_test.js` | all passed (108 checks) |
| `python3 pipeline/kb_check.py index.html --max-mb 20` | 8,003 cases, 0 errors, 0 policy warnings |
| `python3 tools/check_redirects.py` | 144 rules, 0 problems |
| Schematic Reader on `esp32poe.pdf` in Chromium | 110 parts, 76 with value, 16 rails, 4 grounds (matches the audit) |

## 3. Performance baseline (measured)

`node tools/tests/bench/m0_perf_baseline.js 50000` — Chromium 158 headless, container CPU (shared, no GPU), synthetic 50,000-pin `.brd` (14,861 parts, 7,475 nets, 1.65 MB) and `bbb.pdf` (BeagleBone Black, 11 pages).

| Metric | Proposed target (spec §5) | Baseline 0.6.0 / 0.1.0 | Verdict |
|---|---|---|---|
| Board load to first draw | — | 1,020 ms | — |
| Longest main-thread task while parsing the board | < 100 ms | **637 ms** (+287 ms) | **fails** → worker parsing (M2) |
| Pan/zoom frame time p95 (60 wheel/drag steps) | < 33 ms | 16.8 ms (max 217 ms, first frame after fit) | meets |
| Search (5 queries) | p95 < 150 ms | 25–140 ms; **580 ms** for `GND` (largest net) | **fails for big nets** → virtualised lists (M2) |
| JS heap after load | — | 19.6 MB | — |
| Schematic Reader, BBB 11-page PDF | no task > 100 ms | 485 ms total, one 85 ms task | meets |

These are one machine's numbers; the bench script is in the repo so they can be re-run on the documented devices.

## 4. Security audit

### 4.1 Dependencies (checked with `npm audit` against the GitHub advisory database, 11 Dec 2026)

| Library | Was | Advisory | Action (this PR) |
|---|---|---|---|
| pdf.js | 3.11.174 | **GHSA-wgrm-67xf-hhpq / CVE-2024-4367 (high)**: arbitrary JS from a crafted font, ≤ 4.1.392. Both readers already passed `isEvalSupported: false`, which blocks it. | **Upgraded to 6.5.438 legacy build** (no open advisories). `isEvalSupported: false` and `enableScripting: false` kept. Loaded only via `pcb-workbench/pw-pdf.js`. The scripting sandbox (QuickJS) is not shipped. |
| fflate | 0.8.x | GHSA-px8p-9vwx-vf98 (moderate): `unzipSync` endless loop on bad ZIP64, < 0.8.3. The site uses `unzlibSync` only. | Upgraded to **0.8.4**; inflate now goes through a size-capped streaming decoder. |
| tesseract.js / core | 5.1.1 | none for ≥ 1.0.19 | Kept (7.0.0 exists; upgrade is an OCR-accuracy question, evaluated in M1 with the OCR benchmark, not a security fix). |

pdf.js 6 API changes handled: ES module only (dynamic `import()`), path data in `constructPath` is a packed `Float32Array` with `DrawOPS` codes, wasm/cmaps/standard fonts are passed as local URLs. Compatibility proof: the Schematic Reader gives exactly the 3.11 result on `esp32poe.pdf` (110/76/16/4) and the Boardview PDF panel renders (browser test).

### 4.2 Input limits (`pcb-workbench/pw-limits.js`, used by both readers)

PDF 250 MB, image 60 MB, board files 200 MB together (checked from `File.size` **before** reading), 600 pages, 120 Mpx images, 80 Mpx per OCR page (DPI is reduced to fit), 3 M pins, 1 M parts, unpacked `.fz` 512 MB (streaming inflate stops at the cap; a 64 KB zip bomb is stopped in ~0.1 s). Messages in English and Arabic.

### 4.3 HTML/URL escaping

Both apps build HTML through `esc()` for every file-derived string. Verified dynamically: a board whose part and net names are `<svg/onload=…>` / `<img onerror=…>` and a PDF whose labels and file name contain markup are shown as text; no script runs (browser test). URL parameters built with `encodeURIComponent`.

### 4.4 Content-Security-Policy (new, `<meta>` on `/boardview` and `/schematic`)

`default-src 'self'; script-src 'self' 'wasm-unsafe-eval' <hash of the theme snippet> https://static.cloudflareinsights.com; worker-src 'self' blob:; connect-src 'self' https://cloudflareinsights.com; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'`

- No script from another site can run and no request can go to another host (except the Cloudflare Web Analytics beacon the owner already uses, which sends page URLs only, never file content).
- `form-action 'none'` and `connect-src 'self'` mean file content has no path off the site even if a bug tried.
- Tested: OCR (wasm + worker) and pdf.js work under the policy; the inline theme script runs via its hash; no violations logged.
- Not covered by `<meta>`: `frame-ancestors` (needs an HTTP header; can be added in the Worker/`_headers` later, owner decision because it affects all pages).

### 4.5 Privacy (no upload by default)

Browser test intercepts every request: opening a board, a PDF and an image (OCR) sends **0** requests off-site and **0** POST/PUT. File names, hashes and extracted data stay in the page (localStorage for notes only).

### 4.6 Fuzzing

`tools/tests/boardview_fuzz_test.js`: every fixture from the format test, mutated 40× each (truncate, byte flips, huge numbers, NaN, dropped/duplicated lines), random noise for 9 extensions, a large `.fz`, and 200 random item sets for the schematic rules. Result: **2,183 checks, no crash, no non-Error throw, no NaN geometry, slowest case 429 ms**.

### 4.7 Licences

pdf.js Apache-2.0 (+ OpenJPEG BSD-2, JBIG2 Apache-2.0/pdf.js, QCMS MIT licences in `boardview/pdfjs/wasm/`), fflate MIT, tesseract.js Apache-2.0, OpenBoardView MIT, TRACE MIT. No proprietary board files, keys or restricted schematics in git; real test files stay in the private project folder with their licences recorded there.

## 5. Architecture decisions (ADR)

| # | Decision | Why | Alternatives rejected |
|---|---|---|---|
| A1 | New shared modules in `pcb-workbench/` (UMD/IIFE, JSDoc), loaded by plain `<script>`; Node tests `require()` them | Matches `sr-parse.js`/`bv-formats.js` conventions; no build step, works on Cloudflare static assets | React/Vite rewrite (spec forbids heavy rewrite) |
| A2 | Canonical project model `pcb-workbench/pw-schema.js`, `schemaVersion: 1` | Spec §4; one model for schematic, board, measurements; evidence status on every fact | Separate per-tool JSON |
| A3 | Stable ids: `c:<REF>`, `p:<REF>.<PIN>`, `n:<NET>` (page-scoped nets `n:p<page>:<NET>`) | Exact-reference cross-probing across sources | Random ids (no cross-source join) |
| A4 | Unknown ≠ zero ≠ no-connect: `pin.net = null` means not known; `pin.nc = true` only when a source marks NC; values keep `raw` and `normalized` | Spec §4; never invent connections | Empty string / 0 defaults |
| A5 | Corrections are overrides (`from`, `to`, reason, who, when, active) applied in an `effective()` view; source facts never change | Auditable, reversible (spec §4) | Editing parsed data in place |
| A6 | pdf.js 6.5.438 legacy build, one loader `pw-pdf.js` | Security (4.1), vector path API needed for M1, older Safari support | Staying on 3.11 with mitigation only |
| A7 | Canvas 2D first; WebGL only if profiling shows the need | Baseline frame p95 16.8 ms at 50k pins already meets target | WebGL now |
| A8 | Parsing moves to a Web Worker with cancel/progress in M2 (board) and M1 (vector connectivity) | Baseline 637 ms main-thread task | Chunking on main thread |
| A9 | Workbench page `/pcb-workbench` reuses the engines; `/schematic` and `/boardview` stay as they are | Spec §3, backward compatibility | Replacing the two tools |
| A10 | Ground truth for accuracy = the design's own CAD (KiCad `.kicad_pcb` pad nets, `.sch`), BOMs and hand labels; real files kept outside git | Spec §13, licences | Scoring against our own output |

## 6. How to re-run M0

```
bash tools/tests/run_all.sh                 # all unit, fuzz, KB and browser checks
node tools/tests/bench/m0_perf_baseline.js  # performance numbers (JSON)
```
