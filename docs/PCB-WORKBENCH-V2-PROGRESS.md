# PCB Workbench V2 — progress and checkpoint

Spec: [PCB-WORKBENCH-V2-DEVELOPMENT-PLAN.md](PCB-WORKBENCH-V2-DEVELOPMENT-PLAN.md) (owner, 11 Dec 2026). Owner's uploaded copy checked byte-identical to the file on main.
Working branch: `claude/project-thread-l86aur` (one PR per milestone, squash-merged after the local gate passes; GitHub Actions is unavailable).

## Resume here (checkpoint)

- **Last completed:** M5 (Boardview Assist tab, rule-based). Before it: M4 part 1 (#351), M3 part 1 (#347), M2 (#345, #346), M1 (#310, #311, #343), public repo (#344).
- **In progress:** nothing. M0-M5 as asked by the owner are delivered; requirement-by-requirement status, limitations, rollback and demo: [pcb-workbench/TRACEABILITY.md](pcb-workbench/TRACEABILITY.md). Next candidates: M6, or the open items listed there (board parsing in a worker, virtual lists, trace modes, datasheet blocks, KB case links, optional model backend after owner decision). M3 part 2 and M4 KB links wait for trusted evidence sources (see their sections).
- **To resume:** `git fetch origin && git checkout -B claude/project-thread-l86aur origin/main`, read this file, run `bash tools/tests/run_all.sh`, continue with the first unchecked item of the current milestone.
- Private test files (never commit): project folder `schematic-reader-test/` (PDFs + eval scripts). Open-source ground truth is fetched by `tools/tests/fixtures/fetch_open_fixtures.sh` (added in M1).

## Overall

| Milestone | Scope (spec §14) | Status | PR |
|---|---|---|---|
| M0 | Baseline, security audit, tests, architecture decisions | **done** | #307 |
| M1 | Extraction/OCR + source evidence, vector connectivity with validation | **done** (99 % target not met: 92.6 %, so labelled inferred; OCR preprocessing moved to M6) | #310, #311, #343 |
| M2 | Shared graph, boardview cross-probe, workbench UI, format improvements (KiCad) | **done** (core; panels listed under M2 part 2 moved) | #345, #346 |
| M3 | Circuit blocks + power sequence | part 1 done: Power tab (rails, sources, missing-rail checks) from the board netlist | #347 |
| M4 | Measurements, local projects, KB integration | part 1 done: Log tab (readings vs references), IndexedDB projects, project file with checksum, CSV | M4a PR |
| M5 | Optional evidence-grounded AI (deterministic first) | deterministic part done: Assist tab (labelled evidence, abstains, report); optional model backend not built (needs owner approval: paid service + server) | M5 PR |
| M6 | Advanced features + SEO | not started | — |

Overall: M0, M1, M2 complete; M3, M4 part 1 and M5 (rule-based part) done.

## M0 — done (11 Dec 2026)

Details: [docs/pcb-workbench/M0-BASELINE-SECURITY-ARCHITECTURE.md](pcb-workbench/M0-BASELINE-SECURITY-ARCHITECTURE.md)

| Requirement (spec §5) | Status | Evidence |
|---|---|---|
| Inventory + baseline tests re-run | done | M0 doc §1–2 |
| Dependency advisories reviewed, upgrades isolated + compatibility tested | done: pdf.js 3.11.174 → 6.5.438, fflate → 0.8.4; tesseract kept | M0 doc §4.1; esp32poe result identical; PDF panel renders |
| `isEvalSupported:false` in both readers | kept (+ `enableScripting:false`) | `pcb-workbench/pw-pdf.js` |
| CSP / script / wasm / worker loading audit | done: CSP meta on both tools | browser test (OCR + pdf.js under CSP, 0 violations) |
| HTML/URL escaping, hostile names | done | browser test (`<svg onload>` names shown as text) |
| File size / pages / pixels / pins / decompressed-bytes limits | done | `pw-limits.js`, `pw_schema_test.js`, browser oversize test |
| Fuzz parsers, no hangs/crashes on bad coordinates | done | `boardview_fuzz_test.js` 2,183 checks |
| Cancel previous task when loading the next file; dispose workers/URLs | partial: image object URL now revoked; full cancel/dispose comes with worker parsing (M1/M2) | — |
| No network transfer by default, verified | done | browser test: 0 off-site requests, 0 uploads |
| Licences / lawful fixtures | done | M0 doc §4.7 |
| Versioned offline caches | n/a so far: `sw.js` does not cache the readers; any new pre-cache will bump the cache name | — |
| Performance baseline measured (not asserted) | done | M0 doc §3: 637 ms parse task and 580 ms big-net search fail the proposed targets |
| Canonical project schema + validation + migration | done (`schemaVersion 1`, imports Schematic Reader 0.1 JSON) | `pw_schema_test.js` 26 checks |

**Files added:** `pcb-workbench/pw-limits.js`, `pw-schema.js`, `pw-pdf.js`; `boardview/pdfjs/{pdf.min.mjs,pdf.worker.min.mjs,wasm/,cmaps/,standard_fonts/,README.md}`; `tools/tests/{pw_schema_test.js,boardview_fuzz_test.js,run_all.sh}`, `tools/tests/lib/{mini-pdf.js,pdfjs-node.js}`, `tools/tests/browser/{serve.js,m0_security_test.js}`, `tools/tests/bench/{big_board.js,m0_perf_baseline.js}`, this file, M0 doc.
**Files changed:** `boardview.html`, `schematic.html` (CSP, loaders), `boardview/bv-app.js` (pdf.js loader, limits), `boardview/bv-formats.js` (capped inflate, limits), `schematic/sr-app.js` (pdf.js loader, limits, OCR pixel cap), `boardview/fflate/*` (0.8.4), `tools/tests/boardview_formats_test.js` (fixture dump for fuzzing).
**Removed:** `boardview/pdfjs/pdf.min.js`, `pdf.worker.min.js` (3.11.174).

**Test results at merge:** `bash tools/tests/run_all.sh` → schematic 13 passed, boardview all passed, schema 26 passed, fuzz 2,183 passed, KB 8,003 cases 0 errors, redirects 0 problems, browser 19 passed.

## Review of the owner's "Review Boardview Enhancements" PDF (11 Dec)

Every point was checked against the current code and the spec. All technical points were already in the spec; none conflicts with it.

| Review point | Checked against code | Decision | Where |
|---|---|---|---|
| Adjacent resistor values swap; IC gets neighbour's MPN → symbol boundaries + global matching | confirmed (`sr-parse.js` assigns by distance + learned offsets) | **accepted** | M1 |
| VCC/VDD pin names taken as rails → separate pin labels from net labels | confirmed (rails list includes IC pin names) | **accepted** | M1 (pin labels sit inside symbol boundaries; net labels sit on wires) |
| BGA ball names as parts → pin-grid recognition | confirmed (`markPinColumns` heuristic only) | **accepted** | M1 |
| Vendor-specific prefixes missed → configurable profiles | confirmed (UEXT1, CHRG1 go to unknown) | **accepted** | M1 |
| No connectivity → `getOperatorList()` vector wires/junctions | confirmed | **accepted, top priority** | M1 (pdf.js 6 upgrade done in M0 for this) |
| Confidence + manual verification for weak values | partly exists (OCR conf, "check" flags) | **accepted** | M1 evidence model |
| Show value **coverage** as well as value precision | correct: audit only reports precision | **accepted** | M1 benchmark reports precision, recall/coverage and F1 |
| Detect PDFs whose text is drawn as outlines (not real text) | correct: LIME2 is this case; current rule is "< 40 words → OCR" | **accepted** | M1 page classification |
| OCR: adaptive resolution, rotation, contrast, separate ref/value passes, low-confidence retry | confirmed missing | **accepted** | M1 |
| Worker parsing + cancellation (`bv-app.js` 342–355) | confirmed; baseline measured a 637 ms main-thread task | **accepted** | M2 |
| Virtualised lists instead of 600/800/300 caps (`bv-app.js` 523, 526, 801) | confirmed at those lines | **accepted** | M2 |
| Incremental PDF indexing + caching (`bv-app.js` ~764) | confirmed (indexes all pages each open) | **accepted** | M2 |
| KB links matched by board, part, net (`bv-app.js` ~445) | confirmed (links are generic searches) | **accepted** | M4 |
| Use file hashes to identify saved projects (`bv-app.js` ~372) | confirmed (12-byte hash used for notes) | **accepted** | M4 (full SHA-256 in project sources) |
| Trace modes: same-net / passive traversal / functional; no equivalence across R/C | confirmed (`traceSignal` crosses R/L/FB without a mode) | **accepted** | M2 |
| KiCad and open formats first; proprietary/encrypted only with lawful access | agrees with spec | **accepted** | M2 KiCad adapter |
| Upgrade PDF.js/Tesseract with compatibility tests | checked advisories | **accepted for pdf.js + fflate (done)**; Tesseract has no advisory, upgrade decided by OCR benchmark in M1 | M0 |
| File limits, timeouts, decompression guard, validation, CSP, malformed-file tests | — | **accepted, done** | M0 |
| Acceptance targets (≥98% recall etc.) and 50-schematic corpus | same as spec §13 | **accepted as proposed targets** (not lowered, reported honestly) | M1 onward |
| Numeric "scores" (8/10, 4.5/10 …) | opinions, not measurable requirements | **not used as requirements** | — |
| "Framework 94%" value precision | the audit reports 16 of 17 sampled values (94.1%), same number | noted, no change | — |

## M1 part 1 — done (11 Dec 2026)

Details: [docs/pcb-workbench/M1-CONNECTIVITY.md](pcb-workbench/M1-CONNECTIVITY.md)

| Requirement (spec §M1 vector connectivity) | Status | Evidence |
|---|---|---|
| Operator list with transforms, paths, curves, fills | done | `pw-vector.js`; 529/529 true wires on ESP32-PoE |
| Wires vs symbol outlines / text / curves | done | `pw-connect.js` step 2-3; tests 1-3 |
| Junction dots, T-junctions, crossings without dot | done | tests 2, 3 |
| Net labels, power symbols, NC marks | done (power names restricted to rail/ground) | tests 4, 6 |
| Merge names only within validated scope | done for one page (conflicting groups never merged) | test 5 |
| Rotated pages | done | test 7 |
| Spatial index + tolerance-aware joining | done | `Grid`, `tol` from median stroke width |
| Page classification (text / outlined / scan / too large) | done | test 10; LIME2 165 s → 1 ms |
| Test against independent CAD netlist | done | `connectivity_eval.js` vs `.kicad_pcb`: 91.2 % combined, 96 % pin-level |
| ≥ 99 % verified pin→net precision | **not met** (inferred only) | see M1-CONNECTIVITY.md |
| Cross-page labels, off-page/hierarchical ports | partial (same page only) | part 2 |
| Overlay, net list, CSV/JSON export | done (Nets tab, Schematic Reader 0.2.0) | `m1_nets_test.js` 25/25 |
| User correction of nets, boardview mismatch check | not started | M2 |
| Multi-unit / stacked / hidden pins | not started | part 2 |

Files: `pcb-workbench/pw-vector.js`, `pcb-workbench/pw-connect.js`, `tools/tests/pw_connect_test.js`, `tools/tests/bench/connectivity_eval.js`, `tools/tests/fixtures/kicad_pcb.js`, `tools/tests/fixtures/fetch_open_fixtures.sh`, `docs/pcb-workbench/M1-CONNECTIVITY.md`.

## Deep links for /troubleshoot (11 Dec, request from the troubleshooting thread)

`/boardview#find=NET`, `/boardview#part=REF`, `/schematic#find=NAME`, `/schematic#part=REF`: the name is put in the search box / filter, and once the user's own file is open the part or net is selected (schematic: parts, rails, grounds, else the Nets tab). Only names of letters, digits and `+-_./#()[]:` up to 64 characters are accepted; the hint loads nothing and sends nothing. Test: `tools/tests/browser/deeplink_test.js` (12 checks).

## M2 part 1 — KiCad boards in Boardview (11 Dec)

`boardview/bv-formats.js` reads `.kicad_pcb` (KiCad 4/5 `module` and KiCad 6-8 `footprint`): pads (rotated with the footprint, mm → mils, y up), nets, pin functions, through-hole parts, vias (as probe points), Edge.Cuts outline (lines, rects, circles, polygons, both arc styles). Written from the public file format description, not a port.
Checks: `node tools/tests/boardview_formats_test.js` (demo board written as KiCad 8 and KiCad 5, rotation, pin function, TH, via, arc; plus 3 real open boards when fetched). Pads checked against copper tracks of the same net: ESP32-PoE 400/404, KiCad 8 `pic_programmer` 119/119, `video` 1321/1344 (the rest are neighbouring pads). Pad-to-net equal to the independent reader on ESP32-PoE 457/457. Parse time: 32 ms / 30 ms / 252 ms (6.5 MB). Fuzz: 2427 checks.

## M2 part 2 — /pcb-workbench (11 Dec)

`pcb-workbench.html` (beta, noindex, not linked from the menu yet): Schematic Reader and Boardview side by side (iframes of the normal pages with `?embed=1`, draggable splitter; phone: Schematic / Board / Check tabs).
- `pcb-workbench/pw-bridge.js` (loaded by both pages, does nothing unless inside the workbench): postMessage to the parent with the exact origin; a probe from the other pane is applied with echo off, and the workbench also ignores an echo within 800 ms, so selections never loop.
- Cross-probe: part ↔ part by **exact reference** (case ignored), board pin → its part, net ↔ net by exact name; an unnamed schematic net goes to the board net its pins land on (majority, tie = no answer, labelled inferred). Not found is said, never guessed.
- Board identity: matched / only in schematic / only on board / repeated on board. Under 60 % match (both sides ≥ 5 parts) linking pauses until the user presses "Link anyway".
- Net check (`pcb-workbench/pw-compare.js`): each inferred schematic net is checked through its ref.pin members that exist on the board: agrees / differs / not checked, plus "name differs" (KiCad `/sheet/NAME` compared by last part). CSV export.
- Language and theme are set once in the workbench and passed to both panes.
- Tests: `node tools/tests/pw_compare_test.js` (16), `node tools/tests/browser/m2_workbench_test.js` (27: both directions, no echo, missing part, Link off, wrong board pause + confirm, Arabic/light/phone, ESP32-PoE real files, standalone pages unchanged).
- ESP32-PoE Rev C result: 104 of 110 schematic parts on the board (J1-J3, J6, SP1, XTAL2 are drawing-only labels or have other refs on the board); net check 20 agree, 3 differ, 119 not checked (most schematic nets reach fewer than 2 numbered pins). The 3 "differ" rows are real schematic-reading errors that the board netlist exposes (e.g. +3.3V merged with +3.3VLAN).
- Not done in M2 (moved): left explorer / right inspector / minimap as their own panels (each pane keeps its own lists and info), separate-monitor window, undo/redo, virtualised lists, aliases/candidates for near-matching references.

## M3 part 1 — Power tab in Boardview (11 Dec)

`pcb-workbench/pw-power.js` (browser + Node) reads the board netlist; Boardview has a new **Power** tab (EN/AR).
- Rails: nets whose name looks like a rail (KiCad sheet paths compared by last part, Apple `PP…` names; `_EN/_PG/_ON`, `PHASE/LX/BOOT` excluded). Voltage shown only when the name says it, marked "from the name".
- Sources, each with evidence and a confidence word: switching regulator (IC pin on the far side of an inductor from the rail; inductor recognised by its value, `coil?` without a value → low), linear regulator or load switch (IC ≤ 8 pins on two rails + ground; input side unknown), power switch (transistor on two rails, gate net listed). Inputs found directly or through one diode / fuse / coil / transistor (not resistors: pull-ups are not power paths). Control nets only by name.
- Not sources: an inductor whose far side has a capacitor to ground is an LC **filter** feeding a chip; a chip with more than 4 pins on the node is a load.
- Series parts between rails (fuse, bead, coil, 0R), upstream rails (cycles allowed and marked), and missing-rail checks in order: unpowered short check first, series parts, inputs, controls, switch node, then "voltages, enable levels and order come from the schematic/datasheet". No expected voltage, level, timing or power state is produced. Safety note in the card.
- Tests: `node tools/tests/pw_power_test.js` (19, synthetic + ESP32-PoE), `node tools/tests/browser/m3_power_test.js` (13). ESP32-PoE: +3V3 ← U7 (SY8089 buck) via L2 2.2uH, input +5V through D3/FET2; +3.3VLAN ↔ +3V3 by FET3 (real design). KiCad `video` board: L2/L4/L5 correctly read as LC filters for chip supplies, not regulators. 50k-pin board: 148 ms.
- Not done yet (M3 part 2): blocks from MPN + trusted datasheet pinouts (needs a reviewed pinout source), state-specific sequence (adapter/battery, S5/S3/S0) and explain-circuit / charger / USB-C / BIOS diagnostics. These need schematic or datasheet evidence and will be built only where that evidence exists.

## M4 part 1 — Log tab + saved projects in Boardview (11 Dec)

`pcb-workbench/pw-measure.js` (readings and comparison) and `pcb-workbench/pw-store.js` (IndexedDB + project files), both browser + Node. Boardview has a new **Log** tab (EN/AR).
- A reading is on a pin (`U1.1`, with its net) or a net, with mode (voltage, resistance, diode, continuity, frequency, current, scope, other), value, unit, power state, black-probe point and notes. A **reference** is the same plus where it came from (known-good board, schematic, datasheet, repair case, other), a source note and a tolerance written by the user.
- Comparison only against a reference of the same target, mode, power state and unit family (mV↔V, Ω↔kΩ↔MΩ…). Results: *pending* (no reference, no tolerance, or no value), *within tolerance*, *outside tolerance* (a hint, not a diagnosis), *different conditions* (state/mode differ, or the power state was not noted). **There is no built-in tolerance**: a reference without one never gives a verdict.
- Projects are saved in this browser (IndexedDB `shubietah-pcb-workbench`) only when Save is pressed; Delete asks twice; undo for the last deleted reading. Opening the same board file again (same SHA-256) reopens its project; opening a project saved for another board shows a warning. Storage over 80 % shows a warning.
- Project file (`.pcbproject.json`): `{format, manifest:{sha256,…}, project}`; the hash covers the project, so an edited or damaged file is refused. It holds readings and board identity only, not the board or schematic file. CSV export has a status column and is guarded against spreadsheet formulas.
- Tests: `node tools/tests/pw_measure_test.js` (24), `node tools/tests/browser/m4_log_test.js` (27: pending/match/outlier/incompatible in the UI, delete + undo, save, reload reopens by hash, other-board warning, export/import, edited file refused, CSV, Arabic, two-step delete, phone width, nothing sent).
- Also: Boardview tab row scrolls instead of overflowing on phones (6 tabs); dropdowns use the page style.
- Not done yet (M4 part 2): links from a reading or board to matching KB repair cases (needs a reviewed board-model ↔ case mapping so nothing is invented); readings in /schematic and /pcb-workbench (Boardview only for now); photo attachments.

## M5 — Assist tab in Boardview, rule-based (11 Dec)

`pcb-workbench/pw-assist.js` (browser + Node). Boardview has a new **Assist** tab (EN/AR). No AI model, no key, no network: fixed rules over the board file, the Power rules (M3) and the user's readings (M4).
- Questions: a rail with "why/no/missing/لماذا/لا يوجد…" (trace a missing rail), a net, a part, a pin (`U7.3`), "next", "compare", "report" (and Arabic words). Quick buttons: what to check next, compare my readings, repair report, about the selection.
- Every line carries a label: **board file** (fact from the file), **inferred** (rule-based guess with its evidence and confidence), **your reading** / **your reference**, **general habit** (not board-specific), **unknown** (expected voltage, pin function, timing: never guessed). Names in the answer link to the board.
- Missing rail: sources, series parts, readings on the rail, the first upstream rail measured outside tolerance ("start there"), or "inputs measured OK, look between them and the rail", rails not measured yet, a short-to-ground hint only when a resistance reading is below the user's reference (lists the capacitors on that net, labelled general habit), and the ordered checks with "already measured" marks.
- Abstains: no board name and no known request → examples from this board; names that are not on the board → "X is not on this board" and nothing is said about them; a pin that does not exist is not invented. Question text is only matched against board names and a word list; HTML/injection text is never run or repeated as a claim. Readings saved for another board are warned about and readings on pins not on this board are left out.
- Repair report: board file + SHA-256, project details, readings table with statuses, totals, left-out readings, disclaimer; downloads as Markdown.
- Tests: `node tools/tests/pw_assist_test.js` (25, incl. hallucinated names, injection, other-board readings, ESP32-PoE), `node tools/tests/browser/m5_assist_test.js` (19: labels, links, abstention, injection not run, Log readings, report download, Arabic, phone, nothing sent).
- Not built: the optional model backend (spec: authenticated server, rate limits, cost caps, consent, redaction). It needs a paid service and a server, so it waits for an owner decision. Also not built: historical KB cases in answers (needs a reviewed board ↔ case mapping), image analysis, replacement-part comparison.

## Boardview: board files read in a worker (11 Dec, follow-up)

`boardview/bv-parse-worker.js` runs the same parsers (`bv-formats.js`, `bv-tvw.js`, limits) off the main thread. A **Stop** button appears while reading; choosing another file ends the earlier read (the worker is terminated, so a late result never replaces the newer board). If workers are unavailable (or the page is opened from file://), the page parses as before.
- Follow-up (same PR line): the part and net lists sort with one `Intl.Collator` (was `localeCompare` numeric, about 0.4 s); the Power analysis runs right after the board is shown. Longest main-thread task on the 50,000-pin board fell from about 0.7 s to about 0.26 s. Target (under 100 ms) still not met; the remaining task is receiving the board from the worker.
- **12 Dec: 100 ms target met.** Longest main-thread task on the 50,000-pin board is now about 50-60 ms (was 0.26 s; board ready in about 0.7 s instead of 1.3 s), measured by `bv_worker_test.js` (limit 100 ms, 200 ms on CI), counting only tasks after the file input fires. Three changes: (1) `Path2D.closePath()` is quadratic in Chromium (20k closed part outlines took 1.5 s in a micro-benchmark, 0.23 s per first paint here), so outlines are closed by drawing back to the first corners (`addPoly` in bv-app.js); (2) the worker sends the board in columns (`boardview/bv-pack.js`: typed arrays and string tables, buffers moved, not copied) and the page rebuilds it in 20 ms slices; Stop still works meanwhile; (3) the Power analysis runs in the worker and comes with the board, and a short pause separates receiving from drawing. `node tools/tests/bv_pack_test.js` (44: every demo format, the 50k board and the real KiCad fixtures give the exact same board and Power analysis after packing).
- Measured on a synthetic 50,000-pin Test_Link board (`tools/tests/bench/big_board.js 50000`, Chromium, cloud sandbox): ready in about 1.3-1.4 s; the **longest main-thread task is still about 0.7 s** (earlier baseline 637 ms parse task). The parse itself is now off-thread, but the remaining long task (receiving the board and building the grid and lists on the page) is not yet split. The proposed target (no main-thread task over 100 ms) is **not met**.
- Tests: `node tools/tests/browser/bv_worker_test.js` (8: worker used, board complete, search works, Stop shown, newer file wins, unknown file message, nothing sent, no errors). m0_security 19, m3_power 13, m4_log 27, m5_assist 19, deeplink 12 still pass.

## Boardview: full part and net lists (11 Dec)

The Parts and Nets tabs no longer stop at 600 / 800 entries: a virtual list keeps only the rows in view (about 50) in the page and draws the rest as the list scrolls, so every part and net is reachable. Filter, click-to-select and RTL work as before.
- Test: `node tools/tests/browser/bv_lists_test.js` (7: 14,861 parts and 7,475 nets on the 50k-pin board, ~54 rows in the page, last part/net reachable by scrolling, filter, click selects).

## Boardview: trace modes (11 Dec)

When tracing a net, three modes (spec §7): **Same net** (only pins joined by copper in the file), **Through links** (also jumpers, fuses, ferrite beads and resistors whose value in the file is 0 Ω), **Through passives** (any series R, L, bead, fuse or jumper; the old behaviour and still the default for the Trace button and the T key). Every hop shows the kind of part it crosses; the note says the next net is a different net, not the same signal. Capacitors are never crossed; rails end the path; ground is never crossed. Functional path inference stays in the Power tab (inferred, labelled).
- `BVFormats.traceSignal(b, net, {cross})` takes a rule for which parts may be crossed.
- Tests: `boardview_formats_test.js` (cross rule), `node tools/tests/browser/bv_trace_test.js` (11: each mode's nets, hop kinds, notes, Arabic, Stop).
- Not done: short mode, jumper suggestions (spec §7) need confirmed measurements and electrical checks; not built.

## Boardview: knowledge-base links by board number (11 Dec)

- Board number read from the **file name** with the knowledge base's own patterns (Apple 820-, Compal LA-, Quanta DA…MB…, LCFC NM-, Inventec 6050A, MSI MS-, Wistron 448., NVIDIA PG1xx, plus a few vendor ones; Apple revision letters collapsed). Shown with the label "from the file name", never as verified.
- Rank: exact KB board page first (`kb/links.json` board map, same-site static file, read only when a number is found), then all cases for that exact number (`/#board/NUM`), then BIOS/schematic search. Part and net links stay "search all cases" and say they are related, not board-specific. Assist adds one labelled (inferred) line with the same links.
- The free app has no knowledge base: links open the website, and `kb/links.json` is not fetched there (no network by default).
- Tests: `node tools/tests/browser/bv_kb_test.js` (10: number + label, exact page, board cases, only links.json read, Assist line, unknown number = no page claimed, no number = no box, Arabic, nothing sent), `pw_assist_test.js` (+2).
- Not done: matching on net/part/symptom inside the cases of that board (needs a per-board case index; the case data does not yet carry nets in a structured way).

## M6 part 1 — compare with another revision (11 Dec)

- Boardview Info tab (nothing selected): "Compare with another revision" opens a second board file (any supported format, read in the same worker, stays on the device). `pcb-workbench/pw-revcompare.js` matches parts by reference and pin number and nets by name, then finds renamed nets by their ref.pin endpoints (exact = same set; partial = ≥ 90 % both ways with 3+ endpoints). A pin on a net that was only renamed is not a change. Positions are not compared (other origins/units between revisions).
- Shows counts and lists (200 per list on screen, all in the CSV); parts and nets of the open board are links; parts only in the other file are plain text. CSV download with formula guard. EN/AR, phone width.
- Real test: OLIMEX ESP32-PoE Rev C vs Rev D (Apache-2.0, fetch script, md5 pinned): R7 removed; C19, D6, D7, R16, R17, R22, BAT_SENS_E1 added; 19 nets renamed `/` → `\`; 21 parts with real pin-net changes (U1 pin 20 off GND, the UART/USB rework around R18/R19) and 95 the same. Without rename matching it would report 38 changed.
- Tests: `node tools/tests/pw_revcompare_test.js` (13), `node tools/tests/browser/bv_compare_test.js` (13).
- Not done: a merged/split net (one net in A joins another in B, e.g. `Net-(C13-Pad1)` → `Net-(C11-Pad1)`) is shown as pin changes, not named as a merge.

## M6 part 2 — board photo overlay (11 Dec)

- Boardview Info tab (top or bottom shown): "Board photo" opens a photo of that side (local object URL, size and pixel limits from pw-limits). It is drawn under the board drawing with an opacity slider; each side has its own photo.
- "Pick points": click a pin or test point on the drawing (snaps to its centre), then the same spot on the photo (the drawing is hidden for that click). `pcb-workbench/pw-photo.js` fits a least-squares affine (rotation, scale, shear, mirror) photo → board. Points on one line are refused.
- Error is reported honestly: with 3 points the fit is always exact, so the page says the error is unknown; from 4 points it shows the rms and worst error in mm and each point's error, and marks the worst point when it stands out. The overlay is labelled "aligned by you".
- Points are saved on this device per board + side + photo file name/size, so opening the same photo again restores them. Undo, clear, remove, Esc ends pick mode. EN/AR, phone width.
- Tests: `node tools/tests/pw_photo_test.js` (9: exact recovery, noisy clicks give a non-zero error, a wrong point has the largest error, collinear refused, mirrored photo), `node tools/tests/browser/bv_photo_test.js` (18, photo made in the test under a known 90° rotation; a pin not used for alignment lands < 0.5 mm away).
- Thermal overlay: see M6 part 6 below. No real board photo in the tests (no openly licensed photo + boardview pair found yet).

## M6 part 6 — thermal image overlay (12 Dec)

- Board photo box: "This is a thermal camera image". The image is lined up like a photo (3+ points). `pcb-workbench/pw-thermal.js` reads a relative heat level from each pixel's colour on the palette the user picks (Iron, Rainbow, White hot, Black hot); pixels off the palette (text, scale bar) are left out; very hot cells with a much colder cell within 2 cells are taken as camera overlay (white text, crosshair) and left out, then a median filter (3x3, 5x5 on maps 150+ cells across) drops thin lines. If under 30 % of the picture has colours of the chosen palette, nothing is listed and the page asks for the camera's palette (fix after the public repo CI showed white camera text read as a hot spot with its fonts).
- Hottest spots: true local peaks that stand out from the median by at least 0.05 and by a quarter of the way to the hottest level (so a flat image, or the wrong palette, lists none). Up to 5, numbered on the board; once aligned, each names the part it is on or near (links), else "not on a part (check the alignment)".
- Temperature: never from the camera data (not read). Only when the user types the low/high °C printed on the image, shown as "≈ x °C (estimate from the colour and your scale)". Palette and scale are saved on this device with the alignment.
- Tests: `node tools/tests/pw_thermal_test.js` (20, synthetic images on all 4 palettes, off-palette pixels, white lines, flat image, scale, parts under a point), `node tools/tests/browser/bv_thermal_test.js` (14: synthetic Iron image with spots on R1 and U3 and white camera text: R1 first, U3 second, text not listed, scale 25-75 °C gives ≈ 69 °C labelled an estimate, saved, part links, wrong palette lists nothing, Arabic only, nothing sent).
- Not tested with a real camera image (no openly licensed thermal image + board file pair found). Radiometric data (FLIR etc.) is not read.

## M6 part 7 — BGA ball maps (12 Dec)

- Part panel: "Ball map" for parts whose pins sit on a regular grid (`pcb-workbench/pw-bga.js`). Ball names come from the board file when every pin is named like A1/AB12 (JEDEC rows without I O Q S X Z, A1 top left). Otherwise the grid is laid out from pin positions (turned to the main pin direction, empty rows/columns kept, bottom parts mirrored like the bottom view) and rows/columns are only numbered, with a note that the real ball names are in the datasheet.
- Balls coloured by net kind (ground, rail, signal, not connected), empty places shown as dots, counts, pitch in mm; the selected pin and every ball on the selected net are marked; clicking a ball selects that pin.
- Not shown for QFP/QFN/PLCC (pins only on the outer rings), headers and connectors (fewer than 4 rows), sparse grids.
- Tests: `node tools/tests/pw_bga_test.js` (18: JEDEC rows, named 23x23 with empty centre, numbered grid turned 30°, mirror, QFP/header not maps, demo U1000 14x14, and no false map on any part of the real KiCad files video, pic_programmer, ESP32-PoE), `node tools/tests/browser/bv_bga_test.js` (11: map, counts, click ball → pin, net marked, bottom part note, QFP none, Arabic, phone width, nothing sent). Synthetic boards: `tools/tests/lib/bga-board.js`. No real board file with a BGA in the open fixtures yet.

## M6 part 8 — BOM from the board file (12 Dec)

- Parts tab: "BOM" switches the list to lines grouped by what the board file says (value, part number, device/footprint) and the type from the reference prefix; quantity, references in natural order, sides. The filter also searches values. A line opens in Info (parts as links, outlined on the board). "Download BOM (CSV)" (formula-safe). Parts with no value/part number/footprint in the file are listed as "not in the file" (e.g. most .brd files); nothing is looked up. `pcb-workbench/pw-bom.js`.
- Tests: `node tools/tests/pw_bom_test.js` (8: grouping, natural order, CSV + formula neutralised, demo .brd with no values, real ESP32-PoE: all 117 parts in 61 lines), `node tools/tests/browser/bv_bom_test.js` (11: button, lines, filter, line → parts + outline, CSV download, part click, off again, Arabic, nothing sent).

## M6 part 9 — symbol library (12 Dec)

- Schematic Reader: "Symbols" tab. The reference letters found in this file (R, C, Q, U …) with their usual symbol drawing (kb-visuals), meaning (EN/AR) and the parts using them, most used first; a line opens the Parts tab filtered to that type. "All reference letters the reader knows" lists the reader's whole table (62 letters). The tab says this is the usual convention, not read from the file's own legend page.
- Test: `node tools/tests/browser/sr_symbols_test.js` (10: made-up PDF with R/C/Q/U, symbol drawings, the note, full list, click → filtered parts, Arabic only, real ESP32-PoE: 15 letter groups cover all 110 parts, nothing sent).

## M6 part 10 — marking decoder (12 Dec)

- Part panel for resistors, capacitors (with a "Tantalum / electrolytic" switch) and inductors: "Code on the part". The code the user types (103, 4R7, 01C EIA-96, 104, J3, 107C, 2R2 …) is decoded with the site's own decoders from Calculators & codes (`kb-codes/kb-codes.js`, now also loadable outside the home page: it only wires into the Calculators page when that page exists). Shows the value, how it was read and other possible readings; says it is not checked against the board file or schematic. ICs, transistors and diodes keep the chip-marking look-up (KB IC pages).
- Test: `node tools/tests/browser/bv_marking_test.js` (13: 103, 4R7, 01C, nonsense, 104, tantalum 107C, 2R2, IC form, Arabic, nothing sent).

## M6 part 11 — several boards open as tabs (12 Dec)

- Boardview: opening a board while one is open adds a tab (bottom left of the board view, up to 8; the 9th replaces the board on screen, with a message). Each tab keeps its own board, view (side, rotation, mirror, zoom), selection, notes, photos/thermal, comparison, Log project, BOM line, Power and Assist state; switching restores them. × closes a tab; a file that cannot be read shows the error but the open boards stay in their tabs. The bar is hidden with one board. Not in the Workbench (its Boardview pairs one board with one PDF and still replaces it). Free app version 0.5.0.
- Test: `node tools/tests/browser/bv_tabs_test.js` (14). All bv_*, m0-m5, deeplink, old_browser, pw_intro tests pass with tabs.

## M6 part 3 — test-point finder (11 Dec)

- Every net view (and the pin view, shorter) has "Where to probe": `pcb-workbench/pw-probe.js` ranks the places on that net from the board file only: test pads (nails, one-pad TP parts) → pads of two-pin passives (R, C, L, bead, fuse, diode; laptop PR/PC/PL refs too) → connector pins → vias → IC and other pins (marked "small pin"). The side being viewed first, then the larger pad. A T part with several pads (transformer) is not called a test pad; a 4-pin resistor array is not a two-pin passive.
- Click a place: that pad is selected and zoomed. 8 places on the net view, 4 on the pin view, with a count of the rest. EN/AR.
- Tests: `node tools/tests/pw_probe_test.js` (10, includes ESP32-PoE GND), `node tools/tests/browser/bv_probe_test.js` (10).
- Not done: no distance/nearest-to-cursor ranking; no copper/solder-mask data, so "exposed" is not known for vias.

## M6 part 4 — offline Boardview (11 Dec)

- Opt-in only: the Boardview start screen offers "Save for offline use" with its size (about 5 MB: page, scripts, parse worker, pdf.js with wasm, fonts and cmaps). Nothing is cached until the user asks; board and PDF files are never cached.
- The file list is `boardview/offline.json`, written by `python3 tools/offline_manifest.py` (version = hash of the listed files; `--check` runs in run_all.sh and fails when it is stale: re-run the script after changing Boardview, pcb-workbench or pdf.js files). boardview.html itself is not hashed, so SEO edits do not make it stale.
- Files go into Cache Storage `shubietah-tools-v1`. `sw.js` (site-wide) changed in one place: its activate step no longer deletes `shubietah-tools-*` caches. It already falls back to any cache when the network fails. A saved copy is refreshed automatically when the page is opened online and the version changed; "Remove offline copy" deletes it.
- Website only (the free app is already offline; the button is hidden off the site).
- Test: `node tools/tests/browser/bv_offline_test.js` (10: save, cut the network, reload: page opens, a board opens through the worker, pdf.js loads; board file not in any cache; remove; Arabic).

## M6 part 5 — /pcb-workbench start page (11 Dec)

- /pcb-workbench opens with an About dialog on the first visit (EN or AR, one at a time): what it is, start in three steps, the three tools (Boardview, Schematic Reader, free desktop app) with links, what the evidence labels mean, limits. Shown once (remembered on this device); the header "About" button reopens it. `?nointro` skips it.
- Robots/indexing unchanged (still noindex): that is the SEO thread's decision. The dialog text is in the HTML, so it is crawlable once indexing is turned on.
- The Boardview offline button is hidden inside the workbench pane.
- Test: `node tools/tests/browser/pw_intro_test.js` (10). m2_workbench_test marks the dialog as seen.

## Fix: older browsers (12 Dec)

- Owner report: /schematic on Chrome 109 (Windows 7) said "Could not read this file: Promise.withResolvers is not a function". pdf.js 6.5 calls Promise.withResolvers, Promise.try and URL.parse without checking, and its bundled core-js does not add them.
- `pcb-workbench/pw-polyfill.js` adds them only when missing; `pw-pdf.js` loads it before pdf.js, and the pdf.js worker is now `pcb-workbench/pw-pdf-worker.mjs` (imports the polyfill, then the original worker). Both are in the offline file list.
- Test: `node tools/tests/browser/old_browser_test.js` on a real Chromium 109.0.5414 (snapshot 1070081 from storage.googleapis.com/chromium-browser-snapshots; set OLD_CHROME, skips when absent): reproduced the error before the fix; after it, 9 passed (ESP32-PoE PDF read and drawn, Nets worker, Boardview board + PDF, Workbench). OCR of an image also checked on 109.

## Firefox (12 Dec)

- Owner asked whether it works on Firefox (Windows 7: last Firefox is 115 ESR). Tested stock Firefox 115.14 ESR and 153.9 ESR (Debian builds) with geckodriver.
- Found and fixed: on Firefox 115 **and on Chrome 109** the schematic page was drawn almost blank (954 of 35,785 drawing commands on ESP32-PoE page 1). pdf.js trims font buffers with `ArrayBuffer.prototype.transferToFixedLength` (Chrome 114+, Firefox 122+); in the worker the error was only a warning, so every glyph and most paths were dropped. `pw-polyfill.js` now adds `transferToFixedLength`/`transfer` (copy) when missing. The 9 Chrome 109 checks above only looked for a canvas; `old_browser_test.js` now also counts page-1 drawing commands (fails without the fix).
- Current Firefox: the parts table wrapped the part icon above its ref (BAT1); the Ref column is now `nowrap`.
- Test: `FIREFOX=/path/firefox node tools/tests/browser/firefox_test.js` (needs geckodriver and selenium-webdriver, not a repo dependency; skips otherwise; OCR_IMAGE=<png> adds an OCR check). 16 of 16 on Firefox 115.14 ESR and on 153.9 ESR: Schematic Reader reads 138 rows and draws the full page, Nets worker, OCR, Boardview board + PDF + Where to probe + trace, Workbench links both panes, no script errors. Chrome 109: 10 of 10.
- Free app version 0.4.1 (tools/standalone/VERSION).

## Hand tool, menu link, Windows installer fix (12 Dec)
- Schematic Reader page view: drag with the mouse to move the page (hand cursor), also in the Workbench pane. Touch keeps native scrolling. Test: tools/tests/browser/sr_pan_test.js (current Chromium; OLD_CHROME=... for Chrome 109); firefox_test.js has a drag check (passed on Firefox 115.14 and 153.9).
- Side menu: "PCB Workbench (beta)" / "منصة PCB (تجريبية)" links to /pcb-workbench under Engineering tools (owner "yes", 12 Dec). Page stays noindex.
- First release run (v0.5.0): Linux AppImage + .deb published; Windows failed because WiX cannot take "&" in productName (CNDL0104). productName is now "Shubietah Board and Schematic" (window title keeps "&"). Free app 0.5.1: owner runs Actions > release again.
- m3_power_test waits for the Power count to fill in (it is set after the board unpacks since #374).

## Workbench layout (owner 12 Dec: "make both windows larger and add note or label below each")
- Caption bar under each pane (what it is + how to use, EN/AR) with a "Larger" / "Show both" button (one pane full width; hidden on phones).
- Embedded panes give the drawing more room (pw-bridge.js, screens wider than 900 px per pane): schematic page view 58% (was 44%), Boardview side panel 300 px (was 380).
- Schematic page view re-fits on resize while the user has not zoomed by hand (S.pv.auto).
- Test: tools/tests/browser/pw_layout_test.js (12). Free app 0.5.2.

## Public repo "Shubietah Board & Schematic" (owner, 11 Dec)

Free public copy of Boardview + Schematic Reader: https://github.com/shubietah/Shubietah-Board-Schematic (public, Apache-2.0, created by the owner). Site names are unchanged; only the public repo uses that name.

- **This repo is where code is written.** The public repo is generated from it by `python3 tools/standalone/export.py <clone of the public repo>` (allow-list of files, same paths, so the same tests run there; owner's LICENSE kept; refuses board/PDF/firmware files, keys, tokens and private paths). Template files (README EN/AR, launcher page, Tauri app, workflows) live in `tools/standalone/template/`.
- **Every update goes to both repos:** after a Boardview / Schematic / pcb-workbench PR merges here, run the export into a clone of the public repo, run `bash scripts/test.sh` there, commit and push to its `main`.
- Public repo checks: `.github/workflows/test.yml` (unit + Playwright) on every push. Apps: `.github/workflows/release.yml` builds Windows (.msi, -setup.exe) and Linux (.AppImage, .deb) with Tauri 2 and publishes a release named after the version (`v__VERSION__` from `src-tauri/tauri.conf.json`); start it with a `v*` tag or "Run workflow" in the Actions tab.
- First push 11 Dec: version 0.3.0, tests workflow green.

## Load sample (16 Dec 2026)

- `/pcb-workbench` "Load sample" button (owner chose a public open-hardware demo): OLIMEX ESP32-PoE Rev C schematic PDF + `.kicad_pcb` (Apache-2.0, unchanged, LICENSE + NOTICE.txt) in `pcb-workbench/samples/olimex-esp32-poe-rev-c/`. The files go into each pane's own file input (DataTransfer + change), as a user pick would. Matches 104/110.
- `tools/seo_audit.py` allows board files only inside `pcb-workbench/samples/<dir>/` while that folder has LICENSE and NOTICE.txt. `export.py` skips `samples/` and removes the button from the free app.
- Test: `tools/tests/browser/pw_sample_test.js` (site only).

## Known issues / limitations (current)

- Schematic connectivity is **inferred** only (92.6 % measured on one open board); shown in the Nets tab with that notice. Runs in a Web Worker with Stop.

- Board parsing runs in a worker; the longest main-thread task on a 50k-pin board is ~50-60 ms (target 100 ms met 12 Dec).
- `frame-ancestors` cannot be set from `<meta>`; needs a header (owner decision, affects all pages).
- Node tests print pdf.js warnings about `@napi-rs/canvas`/`DOMMatrix` (Node only, rendering not used there).

## Next tasks

1. M6 done except items listed as not done above (thermal overlay, BGA maps, BOM/symbol library, marking decoder, multi-project tabs, multimeter import, SPICE export).
2. Final traceability update (docs/pcb-workbench/TRACEABILITY.md).
3. Open: KB matching on nets/parts inside a board's cases; paid AI backend (owner decision).
