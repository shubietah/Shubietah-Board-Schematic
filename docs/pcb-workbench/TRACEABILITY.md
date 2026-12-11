# PCB Workbench V2: requirement traceability (11 Dec 2026)

Spec: [PCB-WORKBENCH-V2-DEVELOPMENT-PLAN.md](../PCB-WORKBENCH-V2-DEVELOPMENT-PLAN.md). Progress and details: [PCB-WORKBENCH-V2-PROGRESS.md](../PCB-WORKBENCH-V2-PROGRESS.md).
Scope asked by the owner: M0-M5 ("complete pcb workbench"). M6 (advanced features + SEO pages) has not been started.
Status words: **done** (implemented and tested), **partial** (part implemented and tested; the rest is listed), **not done**.
All tests below run with `bash tools/tests/run_all.sh` (unit, fuzz, KB, SEO and Playwright suites); last full run 11 Dec: ALL CHECKS PASSED.

## Summary

| Milestone | Status | PRs |
|---|---|---|
| M0 baseline, security, limits, project schema | done (dispose/cancel partial) | #307 |
| M1 extraction, vector connectivity, Nets tab, worker, pin numbers | partial: connectivity is **inferred** (92.6 % vs 99 % target); OCR preprocessing not done | #310, #311, #343 |
| M2 KiCad boards, /pcb-workbench cross-probe, net check | partial: core done; inspector/minimap panels, virtual lists, trace modes not done | #345, #346 |
| M3 power rails / sequence | partial: Power tab from board netlist; MPN/datasheet blocks and state sequence not done | #347 |
| M4 measurements, local projects | partial: Log tab + IndexedDB + project file + CSV done; KB case links, photos, ZIP with sources not done | #351 |
| M5 assistant | partial: deterministic assistant done; optional model backend not built (owner decision: paid service + server) | #352 |
| M6 advanced + SEO | not done | — |
| Public repo "Shubietah Board & Schematic" | done (export + tests; release run by owner) | #344 |

## Matrix

| Spec § | Requirement | Status | Evidence (test / file) |
|---|---|---|---|
| 1 | Progress doc, small PRs, no force push to main, no deletion of features | done | progress doc; PRs #307-#352 squash-merged after local gate |
| 2 | Baseline re-run | done | M0 doc §1-2 |
| 3 | /pcb-workbench with shared engines, standalone routes kept | done | `pcb-workbench.html`, `m2_workbench_test.js` (27) |
| 3 | Left explorer / right inspector / bottom panels as own panels, minimap, separate window, undo/redo | not done | each pane keeps its own lists; Log/Power/Assist are tabs |
| 3 | Bidirectional cross-probe, exact match first, mismatch warning + confirm | done | `m2_workbench_test.js`, `pw-compare.js`, `pw_compare_test.js` |
| 3 | Mobile tabs/drawers, EN/AR, RTL, dark/light | done | m1/m2/m3/m4/m5 browser tests (Arabic, phone width); schematic one language at a time (#343) |
| 3 | Virtualised result lists | not done | lists still capped |
| 3 | Processing stages, cancel | partial | schematic connectivity in a Worker with Stop (#343); board parsing still on main thread |
| 4 | Canonical project schema, validation, migration | done | `pw-schema.js`, `pw_schema_test.js` |
| 4 | Evidence status verified/inferred/historical/user-confirmed/unknown; overrides auditable | done in schema; UI labels in Nets, Power, Log, Assist | `pw_schema_test.js`, `pw_assist_test.js` |
| 4 | Worker-based parsing/geometry/OCR | partial | connectivity worker (`pw-connect-worker.js`); OCR worker is tesseract's own; board parse not in worker |
| 5 | pdf.js / fflate upgrade, isEvalSupported:false, CSP | done | M0 doc, `m0_security_test.js` (19) |
| 5 | Size/page/pixel/pin/decompression limits, fuzzing | done | `pw-limits.js`, `boardview_fuzz_test.js` (2427) |
| 5 | Cancel previous task / dispose | partial | image URLs revoked; full dispose not done |
| 5 | No network transfer by default | done | every browser test checks 0 off-site requests and 0 uploads |
| 5 | Performance measured, not asserted | done | M0 doc §3 (637 ms parse task, 580 ms big-net search: targets **not** met) |
| 6 | Text with page/bbox; vendor prefixes; value normalisation | partial (existing reader; vendor profiles not added) | `schematic_parse_test.js` |
| 6 | Symbol boundaries, global value matching, alternatives | not done | adjacent-value swap still possible |
| 6 | OCR adaptive resolution/deskew/retry | not done | dense scans still flagged unreliable |
| 6 | Vector connectivity: operator list, junctions, crossings, labels, rotation, spatial join | done (inferred label) | `pw_connect_test.js` (27), `connectivity_eval.js`: 91.2-92.6 % vs CAD; **99 % target not met** |
| 6 | Cross-page labels, hierarchical ports, multi-unit pins | partial (same page) | M1-CONNECTIVITY.md |
| 6 | Compare with board netlist, flag mismatches | done | Workbench Check panel, `pw_compare_test.js`; ESP32-PoE 20 agree / 3 differ |
| 6 | CSV/JSON export, overlay | done | `m1_nets_test.js` (35) |
| 7 | Existing adapters preserved, KiCad added | done | `boardview_formats_test.js` (KiCad 5/8 + 3 real boards) |
| 7 | Gerber/Excellon/IPC-2581/ODB++ | not done | — |
| 7 | Same-net vs passive traversal vs functional modes | not done | existing trace crosses R/L/FB without a mode switch |
| 7 | Short mode, jumper suggestions | not done | — |
| 8 | Power rails, sources with evidence, upstream, missing-rail steps, safety note, no invented voltages | done | `pw_power_test.js` (19), `m3_power_test.js` (13) |
| 8 | Blocks from MPN + trusted datasheet; state-specific sequence; charger/USB-C/BIOS diagnostics | not done | needs a reviewed datasheet/pinout source |
| 9 | IndexedDB explicit save/delete, quota warning, migration | done | `pw-store.js`, `m4_log_test.js` (27) |
| 9 | Portable project file with manifest hash | done (JSON; ZIP with source files not done) | `pw_measure_test.js` (24), `m4_log_test.js` |
| 9 | Measurement fields, compatible-condition comparison, no universal ±5 % | done | `pw-measure.js`, `pw_measure_test.js` |
| 9 | Photos, bookmarks, print report | partial: Markdown repair report (M5); photos and bookmarks not done | `m5_assist_test.js` |
| 9 | KB integration by board/MPN/net | not done | needs a reviewed board ↔ case mapping; existing generic KB links kept |
| 10 | Deterministic diagnostics first, local, no key | done | `pw-assist.js` |
| 10 | Every board-specific claim cites pin/net/part; labels verified/inferred/unknown; abstains | done | `pw_assist_test.js` (25), `m5_assist_test.js` (19) |
| 10 | Injection, hallucinated pins/nets, conflicting revision | done | same tests (U7000/PP3V3_G3H/U1.99 reported not on board; HTML not run; other-board readings left out) |
| 10 | Trace missing voltage, compare measurements, next checks, explain pin/part, report | done | same tests |
| 10 | Optional model backend (auth, rate limits, cost caps, consent, redaction) | not done | owner decision needed (paid service + server) |
| 10 | Compare replacements, image analysis, learning mode, expert-reviewed accuracy evaluation | not done | — |
| 11 | Advanced features (photo overlay, BGA maps, PWA, …) | not done | — |
| 12 | SEO: /boardview indexed; /schematic indexed on owner request (11 Dec); /pcb-workbench noindex beta | as decided by owner/SEO thread | SEO thread owns robots |
| 13 | 50-schematic corpus with ground truth | not done | 1 open CAD board + 2 KiCad demos + private test set (not in git) |
| 13 | Screenshots of actual UI | done | project files `pcb-workbench-v2/screenshots/` |
| 13 | Browser matrix Firefox/Safari | not done | Chromium only (Playwright in the cloud sandbox) |

## Known limitations

- Schematic connectivity is inferred only; never shown as verified.
- Board parsing runs on the main thread (637 ms task at 50k pins); big-net search ~580 ms.
- Power analysis works from net names and wiring only; it never states expected voltages, enable levels or timing.
- The assistant answers from fixed rules; it cannot read datasheets or repair cases yet.
- Tested in Chromium only.

## Deployment and rollback

- The site deploys `main` through Cloudflare Workers (git integration). Every PR was squash-merged, so rollback of one feature is `git revert <merge commit>` on a branch + PR: #352 (Assist), #351 (Log), #347 (Power), #346 (workbench), #345 (KiCad), #343/#311/#310 (schematic), #307 (M0).
- Data is only in the user's browser (IndexedDB `shubietah-pcb-workbench`, localStorage notes); nothing server-side to migrate.
- Public repo: after each merge run `python3 tools/standalone/export.py <clone>`, `bash scripts/test.sh`, push `main`; apps are built by the owner with Actions → release → Run workflow.

## Owner demo (5 minutes)

1. Open www.shubietah.com/boardview and drop a `.kicad_pcb` (for example the open OLIMEX ESP32-PoE board).
2. Power tab: click `+3V3`: source U7 (switching regulator via L2), input `+5V`, ordered checks.
3. Search `+3V3`, Log tab: add a reference 3.3 V, 5 %, source schematic; add your reading; see "within / outside tolerance". Save; reload; open the board again: the project comes back.
4. Assist tab: "why no +3V3", then "What to check next", then "Repair report" → download.
5. Switch to Arabic and light theme; try a phone-width window.
6. www.shubietah.com/pcb-workbench: open the schematic PDF on the left and the board on the right; click a part on either side.
