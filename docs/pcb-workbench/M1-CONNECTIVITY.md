# M1 part 1 — PDF vector connectivity (engine + benchmark)

Status: engine and benchmark done (part 1, PR #310); **shown in /schematic as the Nets tab** (part 2, Schematic Reader 0.2.0). Nothing in this
part changes a live page. All processing stays in the browser / Node; no file is uploaded.

## What it does

| Step | File | Notes |
|---|---|---|
| Read drawn paths | `pcb-workbench/pw-vector.js` | pdf.js 6 operator list, CTM through save/restore/transform/form XObjects, line width, colour. Lines, polylines, curves (as chords, marked), closed outlines → shapes, small filled round blobs → junction dots. Caps: `maxOps` 4M, `maxSegments` 1.5M (`truncated` flag). |
| Page type | `PWConnect.classify` | `vector` (read), `outlined` (lettering drawn as outlines, no text layer — e.g. LIME2), `image` (scan), `too-complex` (> 400k segments), `text-only`. Non-vector pages are skipped with a reason (OCR path instead). |
| Wires | `PWConnect.connect` | axis-aligned open strokes, not inside a text box, not curves/outlines/diagonals, longer than `max(3·tol, 0.3·font)`. Capacitor plates (parallel short pair with centre leads) are moved to symbol graphics. |
| Joins | | shared end, T (end on a wire's middle), crossing **only with a dot**. A crossing without a dot is never a connection. |
| Symbols | | touching body strokes + outlines form a drawing; each drawing gets the nearest part reference (one-to-one, closest first). Text-like clusters and the sheet frame are excluded. |
| Pin contacts | | a free wire end touching a symbol drawing; pin number only when one numeric word sits unambiguously beside the pin line. |
| Net labels | | a word on / at the end of a wire. Words inside a symbol body (pin names) and the parser's value words are excluded; `NC`, `DNP`, `PWR_FLAG` are never names. |
| Power ports | | a symbol with no reference + a power/ground name (`SRParse.railKind` rail/gnd) next to it. Value words such as `P-MOS` are rejected. |
| Name joins | | wire groups with the **same single** name are joined. A group carrying two different names is a **conflict**: it never joins anything by name. |
| Evidence | | every contact read from drawn wires is `inferred` (never `verified`: that needs a netlist, boardview or the user). Contacts on conflict nets are `conflict` and not claimed. Reference-less contacts are `unknown`. |

## Benchmark (independent ground truth)

Ground truth is the design's own KiCad board (`.kicad_pcb` pad → net), not the PDF.
`bash tools/tests/fixtures/fetch_open_fixtures.sh` downloads OLIMEX ESP32-PoE Rev C (Apache-2.0, pinned commit) to `/tmp/pw-fixtures` (never committed), then:

```
node tools/tests/bench/connectivity_eval.js /tmp/pw-fixtures/esp32poe/ESP32-PoE_Rev_C.pdf /tmp/pw-fixtures/esp32poe/ESP32-PoE_Rev_C.kicad_pcb --verbose
```

Scoring: a net is tested only when it has contacts on 2+ parts. Each contact's expected net is the board net the *other* members agree on (leave-one-out), so a contact never votes for itself. Pin-level = contact with a read pin number; part-level = ref only (the part must have the voted net on some pad).

| ESP32-PoE Rev C (11 Dec 2026) | Start of M1 | Now |
|---|---|---|
| True `.sch` wires found (529) | — | 529 / 529, no true wire group split |
| Pin-level precision | — | **24 / 25 (96.0%)** |
| Part-level precision | 100 / 125 (80.0%) | **101 / 112 (90.2%)** |
| Combined | 81.7% | **91.2%** |
| Pads covered correctly | 27.6% | 27.6% (123 / 446) |
| Contacts withheld (conflict) | — | 11 |
| Net names matching the board | 27.9% | 66.7% (14 / 21) |
| Time (1 page, 79k segments) | — | ~250 ms in Node |

Other files (no netlist, smoke only): BeagleBone Black 11 pages 147 ms total; Framework 13 sample 10 pages 105 ms; LIME2 (outlined text, 730k segments) skipped in 1 ms as `outlined` (was 165 s before the page classifier).

**Honest status:** the spec target (≥ 99 % verified pin→net) is **not met**. Wire tracing itself is
reliable; the remaining errors are (a) which symbol a pin contact belongs to when parts are packed
tightly, (b) 2-pin parts whose two pads are on two candidate nets (partly a scoring limit), (c) pin
numbers are read for only 69 of 936 contacts. Until these improve, the UI must show connectivity as
**inferred** with this measured precision, never as verified, and must disclose coverage.
Remaining name mismatches are mostly real printed labels that the board renames (`+3.3V` printed,
`+3V3` on the board; `Vpos`/`Vss` local labels).

## Tests

`node tools/tests/pw_connect_test.js` — 21 synthetic checks (MiniPDF → pdf.js → engine): plain wire,
crossing without/with dot, T-junction, same label joins, different labels stay apart, conflicting names
(marked + not chained), GND power symbol vs `P-MOS` value, rotated page, pin name inside an IC body,
empty page, outlined/image/too-complex page classes.

## Next (M1 part 2)

Overlay + net list + CSV/JSON export in /schematic (Beta, inferred labels, coverage shown); pin
numbers from pin-number text above pin lines; symbol-boundary value matching in sr-parse; OCR
preprocessing (adaptive scale, deskew/contrast, ref/value whitelist, low-confidence retry); worker with
cancel; more open KiCad boards for the corpus.

## In the page (part 2)

/schematic → **Nets (wires)** tab. Wires are followed only when the tab is opened, page by page, on PDF
pages with a text layer (OCR / outlined / huge pages are listed as not read, with the reason). Each row:
net name(s), parts/pins on it, page, evidence (`inferred` or `conflict`, `by name` when separate wires
were joined by a shared label). Clicking a row draws the net's wires, pin contacts and labels on the
page. English + Arabic notice states that the connections are inferred and the measured precision.
CSV and JSON exports carry the nets section (JSON with the inferred note). Nothing is uploaded.
Browser test: `node tools/tests/browser/m1_nets_test.js` (25 checks: synthetic sheet, ESP32-PoE in
dark, light and phone views; ~0.9 s to read the ESP32-PoE nets in Chromium; no requests off-site).
Still on the main thread (worker with cancel is pending).

## M1 finish (11 Dec, Schematic Reader 0.3.0)

- Wire reading runs in `pcb-workbench/pw-connect-worker.js` (Web Worker). The page only fetches
  the pdf.js operator list; longest main-thread task while reading ESP32-PoE: ~80 ms (was ~250 ms+).
  A **Stop** button cancels (terminates the worker); "Read the rest again" restarts.
- Pin numbers: CAD convention added (number just above a horizontal pin line / left of a vertical one,
  single candidate only). Contacts with a pin number on ESP32-PoE: 69 → 155.
- Module/connector bodies drawn as four separate strokes are recognised as outlines (they had joined
  every pin wire ending on them into one net).
- A reference-like word inside a large symbol body (e.g. `XTAL2` pin name inside the PHY) no longer
  takes that symbol when a reference outside it is near (LAN8710 is now U4, not "XTAL2").
- `SRParse.isNetLabelWord` is shared by the page worker, benchmark and tests; values with a note
  (`0R(board_mounted)`) are not net labels.
- Scoring fix: in the leave-one-out vote, ties among the other members' nets are kept (a resistor array
  votes equally for each of its nets); before, an arbitrary tied net was picked.

| ESP32-PoE Rev C | M1 part 1 | M1 finish |
|---|---|---|
| Contacts scored (pin / part level) | 25 / 112 | 85 / 104 |
| Pin-level precision | 96.0 % | 92.9 % (79/85) |
| Part-level precision | 90.2 % | 92.3 % |
| Combined | 91.2 % | 92.6 % |
| Pads covered correctly | 27.6 % | **40.4 %** (180/446) |
| Net names matching the board | 66.7 % | 85.2 % |
| Nets scored | 36 | 57 |

Pin-level precision is lower because 3.4× more pins are now checked strictly by number; the remaining
wrong ones are the PHY's TX/RX pairs (U4.28–31) joined to the wrong termination resistor and two
symbol/reference mix-ups near RM2/RM3/C3. Still **inferred**, target ≥ 99 % not met.

Tests: `pw_connect_test.js` 27 checks (adds 4-stroke box, pin numbers above lines, value-with-note,
pin name inside IC body); `m1_nets_test.js` 35 checks (adds Stop/restart, main-thread long task,
English/Arabic switch).

## One language at a time (owner, 11 Dec 13:43)

/schematic shows English **or** Arabic, never both: language button in the header (shared choice with
/boardview, `localStorage kb_lang`), full RTL layout, translated interface, tables, notices and part
types (`schematic/sr-i18n.js`). Net names, references and values are never translated. /boardview's
about block now follows its language switch too (both blocks were visible).
