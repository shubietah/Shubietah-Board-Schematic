// PCB Workbench M6: BGA ball map (pcb-workbench/pw-bga.js). Synthetic KiCad boards (tools/tests/lib/bga-board.js),
// the demo board, and the real KiCad fixtures if fetched (no ball map may appear on QFP, PLCC, headers).
// Run: node tools/tests/pw_bga_test.js
"use strict";
const fs = require("fs"), path = require("path");
const R = path.join(__dirname, "../..");
globalThis.fflate = require(path.join(R, "boardview/fflate/fflate.min.js"));
require(path.join(R, "boardview/bv-formats.js")); require(path.join(R, "boardview/bv-tvw.js")); require(path.join(R, "boardview/bv-demo.js"));
const F = globalThis.BVFormats, B = require(path.join(R, "pcb-workbench/pw-bga.js")), L = require("./lib/bga-board.js");
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const load = (txt) => F.load([{ name: "t.kicad_pcb", data: new TextEncoder().encode(txt) }]);
const kind = (net) => !net ? "nc" : net === "GND" ? "gnd" : /^PP/.test(net) ? "rail" : "sig";
const part = (b, ref) => b.parts.findIndex((p) => p.name === ref);
const cellOf = (m, name) => m.cells.findIndex((x) => x && x.num === name);

ok(B.rowIndex("A") === 0 && B.rowIndex("H") === 7 && B.rowIndex("J") === 8 && B.rowIndex("Y") === 19 && B.rowIndex("AA") === 20 && B.rowIndex("I") === -1 && B.rowIndex("AO") === -1, "JEDEC rows: A..H, J (no I), Y, AA; I and O are not rows");
ok(B.rowLabel(8) === "J" && B.rowLabel(20) === "AA" && B.rowLabel(21) === "AB", "row labels back from the index");

// 1. named balls, 23 x 23 with an empty 5 x 5 centre, 0.8 mm pitch
{
  const b = load(L.board([L.bga({ ref: "U1", rows: 23, cols: 23, pitch: 0.8, named: true, hole: 5, at: [50, 50] })]));
  const m = B.analyze(b, part(b, "U1"), kind);
  ok(m.ok && m.names === "file" && m.rows === 23 && m.cols === 23 && m.balls === 23 * 23 - 25, "named BGA: 23 x 23 from the file names, " + (m.balls) + " balls");
  ok(m.rowLabels[0] === "A" && m.rowLabels[8] === "J" && m.rowLabels[20] === "AA" && m.colLabels[22] === "23", "row labels A..J..AA, columns 1..23");
  ok(m.cells[0].num === "A1" && m.cells[m.cols * 8 + 4].num === "J5" && m.counts.empty === 25, "A1 top left, J5 in row 9, empty centre counted");
  ok(Math.abs(m.pitch * 0.0254 - 0.8) < 0.01, "pitch 0.8 mm measured (" + (m.pitch * 0.0254).toFixed(3) + " mm)");
  ok(m.counts.gnd > 50 && m.counts.rail > 10 && m.counts.nc > 5 && m.counts.sig > 200, "balls counted by net kind " + JSON.stringify(m.counts));
}
// 2. numbered pins on a grid, turned 30 degrees: laid out from positions, rows/columns only numbered
{
  const b = load(L.board([L.bga({ ref: "U2", rows: 12, cols: 16, pitch: 0.65, named: false, rot: 30, at: [20, 20] })]));
  const m = B.analyze(b, part(b, "U2"), kind);
  ok(m.ok && m.names === "position" && ((m.rows === 12 && m.cols === 16) || (m.rows === 16 && m.cols === 12)) && m.balls === 192 && m.clash === 0, "numbered, turned 30°: grid found from positions (" + m.rows + " x " + m.cols + ", turned " + m.turned + "°)");
  ok(m.rowLabels[0] === "1" && !m.rowLabels.some((x) => /[A-Z]/.test(x)), "position grid: rows only numbered (no made-up ball letters)");
}
// 3. a bottom-side part is mirrored like the bottom view
{
  const txt = L.board([L.bga({ ref: "U3", rows: 6, cols: 8, pitch: 1, named: false, at: [10, 10] })]);
  const b = load(txt), i = part(b, "U3"), m0 = B.analyze(b, i, kind), m1 = B.analyze(b, i, kind, { mirror: true });
  const first = m0.cells[0].num; ok(m1.ok && m1.mirror && m1.cells[m1.cols - 1].num === first, "mirror: the top-left ball moves to the top right");
}
// 4. not ball grids
{
  const b = load(L.board([L.qfp("U4", [0, 0], 25, 0.5), L.header("J1", [40, 0], 2, 20), L.header("J2", [80, 0], 3, 3)]));
  ["U4", "J1", "J2"].forEach((r) => { const m = B.analyze(b, part(b, r), kind); ok(!m.ok, r + ": no ball map (" + m.reason + ")"); });
}
// 5. demo board: U1000 (196 pins on a 14 x 14 grid)
{
  const D = globalThis.BVDemo, b = F.load([{ name: "d.brd", data: new TextEncoder().encode(D.brdText(D.model())) }]);
  const m = B.analyze(b, part(b, "U1000"), kind); ok(m.ok && m.rows === 14 && m.cols === 14 && m.balls === 196, "demo board U1000: 14 x 14 map");
  const others = b.parts.filter((p, i) => p.name !== "U1000" && B.analyze(b, i, kind).ok).map((p) => p.name); ok(others.length === 0, "demo board: no other part gets a map " + others.join(","));
}
// 6. real KiCad files (QFP, PLCC sockets, DIP, SOIC, PCI edge connector): no ball maps
{
  const FX = process.env.PW_FIXTURES || "/tmp/pw-fixtures";
  for (const f of ["kicad8/video.kicad_pcb", "kicad8/pic_programmer.kicad_pcb", "esp32poe/ESP32-PoE_Rev_C.kicad_pcb"]) {
    const p = path.join(FX, f); if (!fs.existsSync(p)) { console.log("skip " + f); continue; }
    const b = F.load([{ name: "x.kicad_pcb", data: new Uint8Array(fs.readFileSync(p)) }]);
    const hits = b.parts.filter((q, i) => B.analyze(b, i, kind).ok).map((q) => q.name);
    ok(hits.length === 0, f + ": no ball map on any of its " + b.parts.length + " parts " + hits.join(","));
  }
}
console.log(fails ? fails + " of " + n + " FAILED" : "pw_bga_test: all " + n + " passed");
process.exit(fails ? 1 : 0);
