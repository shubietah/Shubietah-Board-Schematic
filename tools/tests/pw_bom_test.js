// PCB Workbench M6: BOM from the board file (pcb-workbench/pw-bom.js). Demo board (no values in a .brd), a
// synthetic KiCad board, and the real ESP32-PoE KiCad file if fetched.  Run: node tools/tests/pw_bom_test.js
"use strict";
const fs = require("fs"), path = require("path");
const R = path.join(__dirname, "../..");
globalThis.fflate = require(path.join(R, "boardview/fflate/fflate.min.js"));
require(path.join(R, "boardview/bv-formats.js")); require(path.join(R, "boardview/bv-tvw.js")); require(path.join(R, "boardview/bv-demo.js"));
const F = globalThis.BVFormats, B = require(path.join(R, "pcb-workbench/pw-bom.js"));
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const kind = (nm) => (/^C\d/.test(nm) ? "cap" : /^R\d/.test(nm) ? "res" : /^U\d/.test(nm) ? "ic" : "oth");
// synthetic KiCad: values and footprints
const fp = (ref, val, lib, x) => `(footprint "${lib}" (layer "F.Cu") (at ${x} 0) (property "Reference" "${ref}") (property "Value" "${val}") (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu") (net "N${x}")) (pad "2" smd rect (at 2 0) (size 1 1) (layers "F.Cu") (net "GND")))`;
const txt = ["(kicad_pcb (version 20240108)", fp("C10", "100nF", "C_0402", 0), fp("C2", "100nF", "C_0402", 5), fp("C3", "100nF", "C_0603", 10), fp("R1", "10k", "R_0402", 15), fp("C1", "100nF", "C_0402", 20), fp("U1", "=SUM(1;2)", "SOIC8", 25), ")"].join("\n");
const b = F.load([{ name: "t.kicad_pcb", data: new TextEncoder().encode(txt) }]), bom = B.build(b, kind);
const g = bom.rows.find((x) => x.value === "100nF" && x.device === "C_0402");
ok(g && g.qty === 3 && g.refs.join(",") === "C1,C2,C10", "same value + footprint grouped: 3× 100nF C_0402 (C1, C2, C10 in natural order)");
ok(bom.rows.some((x) => x.value === "100nF" && x.device === "C_0603" && x.qty === 1), "same value, other footprint: its own line");
ok(bom.rows.length === 4 && bom.withData === 6, "4 lines for 6 parts, all with data from the file");
const csv = B.csv(bom, "t.kicad_pcb");
ok(/^Qty,References,Value,Part number,Device \/ footprint,Type,Side,Source\r\n/.test(csv) && /3,C1 C2 C10,100nF,,C_0402,cap,T,board file t\.kicad_pcb/.test(csv), "CSV header and grouped row");
ok(/,"'=SUM\(1;2\)",/.test(csv) && !/,=SUM/.test(csv), "spreadsheet formula in a value is neutralised in the CSV");
// demo .brd: no values in the file -> one line per type, marked not in the file
{
  const D = globalThis.BVDemo, d = F.load([{ name: "d.brd", data: new TextEncoder().encode(D.brdText(D.model())) }]), r = B.build(d, kind);
  ok(r.withData === 0 && r.rows.every((x) => !x.known) && r.rows.reduce((a, x) => a + x.qty, 0) === d.parts.length, "board with no values: every part listed once, lines marked 'not in the file'");
  ok(/not in the file/.test(B.csv(r)), "CSV says 'not in the file' for those lines");
}
// real file
{
  const p = path.join(process.env.PW_FIXTURES || "/tmp/pw-fixtures", "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
  if (fs.existsSync(p)) {
    const e = F.load([{ name: "x.kicad_pcb", data: new Uint8Array(fs.readFileSync(p)) }]), r = B.build(e, kind);
    const c = r.rows.find((x) => /^100nF/.test(x.value) && /0402/.test(x.device));
    ok(r.withData === e.parts.length && r.rows.reduce((a, x) => a + x.qty, 0) === e.parts.length && c && c.qty >= 5, "ESP32-PoE: all " + e.parts.length + " parts in " + r.rows.length + " lines; " + (c ? c.qty + "× " + c.value : "no 100nF line"));
  } else console.log("skip ESP32-PoE (run tools/tests/fixtures/fetch_open_fixtures.sh)");
}
console.log(fails ? fails + " of " + n + " FAILED" : "pw_bom_test: all " + n + " passed");
process.exit(fails ? 1 : 0);
