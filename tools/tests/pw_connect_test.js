// Synthetic connectivity tests for pw-vector + pw-connect (PCB Workbench V2, M1).
// Each case draws a tiny schematic with MiniPDF, reads it back with pdf.js and checks the nets.
// node tools/tests/pw_connect_test.js
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const R = path.join(__dirname, "../..");
const MiniPDF = require(R + "/tools/tests/lib/mini-pdf.js");
const E = require(R + "/tools/tests/bench/connectivity_eval.js");
const C = require(R + "/pcb-workbench/pw-connect.js");
const SR = require(R + "/schematic/sr-parse.js");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };

// a two-pin part drawn as a box with leads; ref printed above. (x,y) = left lead end, y-up.
function res(pg, ref, x, y) { pg.rect(x + 10, y - 4, 20, 8).line(x, y, x + 10, y).line(x + 30, y, x + 40, y).text(x + 12, y + 8, ref, { size: 6 }); return [[x, y], [x + 40, y]]; }
async function run(build, rotate) {
  const doc = new MiniPDF(), pg = doc.page(400, 300, rotate); build(pg);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pwc-")), "t.pdf"); fs.writeFileSync(f, doc.bytes());
  const [p] = await E.extractPdf(f);
  const parsed = SR.parse(p.items), refs = [];
  for (const q of parsed.parts) for (const a of q.at) refs.push({ ref: q.ref, x: a.x, y: a.y, w: a.w, h: a.h });
  return C.connect(p.geom, p.items, refs, { isNetLabel: (w) => SR.isNetLabelWord(w), isPowerName: (w) => { const k = SR.railKind(w); return k === "rail" || k === "gnd"; } });
}
const netOfRef = (o, ref) => o.contacts.filter((c) => c.ref === ref).map((c) => c.net);
const shareNet = (o, a, b) => netOfRef(o, a).some((n) => netOfRef(o, b).includes(n));

(async () => {
  // 1. a plain wire between two parts
  let o = await run((pg) => { const a = res(pg, "R1", 40, 200), b = res(pg, "R2", 160, 200); pg.line(a[1][0], 200, b[0][0], 200); });
  ok(shareNet(o, "R1", "R2"), "wire joins R1 and R2");
  ok(o.contacts.filter((c) => c.ref).every((c) => c.status === "inferred"), "wire-derived contacts are 'inferred', never 'verified'");

  // 2. crossing wires without a dot stay apart; with a dot they join
  const cross = (dot) => (pg) => {
    const a = res(pg, "R1", 20, 150), b = res(pg, "R2", 220, 150), c = res(pg, "R3", 120, 260), d = res(pg, "R4", 120, 40);
    pg.line(a[1][0], 150, b[0][0], 150);           // horizontal R1-R2
    pg.line(160, 260, 190, 260).line(190, 260, 190, 40).line(190, 40, 160, 40); // vertical R3-R4 crossing it at (190,150)
    if (dot) pg.dot(190, 150, 1.5);
  };
  o = await run(cross(false));
  ok(shareNet(o, "R1", "R2") && shareNet(o, "R3", "R4"), "both crossing wires connect their own ends");
  ok(!shareNet(o, "R1", "R3"), "crossing without a dot is NOT a connection");
  o = await run(cross(true));
  ok(shareNet(o, "R1", "R3"), "crossing with a junction dot IS a connection");

  // 3. T-junction (wire end on another wire's middle) joins
  o = await run((pg) => { const a = res(pg, "R1", 20, 150), b = res(pg, "R2", 220, 150), c = res(pg, "R3", 120, 40); pg.line(a[1][0], 150, b[0][0], 150).line(160, 40, 170, 40).line(170, 40, 170, 150); });
  ok(shareNet(o, "R1", "R3") && shareNet(o, "R2", "R3"), "T-junction joins");

  // 4. same net label on two separate wires = one net, named
  const labels = (n1, n2) => (pg) => {
    const a = res(pg, "R1", 20, 200), b = res(pg, "R2", 220, 60);
    pg.line(60, 200, 120, 200).text(70, 201.5, n1, { size: 6 });
    pg.line(200, 60, 220, 60).line(150, 60, 200, 60).text(155, 61.5, n2, { size: 6 });
  };
  o = await run(labels("SDA", "SDA"));
  ok(shareNet(o, "R1", "R2"), "same label joins two wires by name");
  ok(o.nets.some((n) => n.names.includes("SDA") && n.joinedByName), "net is named SDA and marked joined-by-name");
  o = await run(labels("SDA", "SCL"));
  ok(!shareNet(o, "R1", "R2"), "different labels stay apart");

  // 5. one wire carrying two different names: conflict, not claimed, and does not chain other nets
  o = await run((pg) => {
    const a = res(pg, "R1", 20, 200), b = res(pg, "R2", 220, 200), c = res(pg, "R3", 220, 60);
    pg.line(60, 200, 220, 200).text(80, 201.5, "NETA", { size: 6 }).text(150, 201.5, "NETB", { size: 6 });
    pg.line(150, 60, 220, 60).text(160, 61.5, "NETB", { size: 6 });
  });
  ok(o.contacts.some((c) => c.ref === "R1" && c.status === "conflict") && o.contacts.some((c) => c.ref === "R2" && c.status === "conflict"), "contacts on a net with two names are marked 'conflict'");
  ok(!shareNet(o, "R1", "R3"), "a conflicting net is not joined to others by name");

  // 6. power symbol: small outline + GND joins by name; a value word (P-MOS) is not a port name
  const port = (word) => (pg) => {
    const a = res(pg, "R1", 20, 200), b = res(pg, "R2", 220, 200);
    pg.line(60, 200, 80, 200).line(80, 200, 80, 180).raw("74 180 m 86 180 l 80 172 l h S").text(72, 164, word, { size: 6 });
    pg.line(260, 200, 280, 200).line(280, 200, 280, 180).raw("274 180 m 286 180 l 280 172 l h S").text(272, 164, word, { size: 6 });
  };
  o = await run(port("GND"));
  ok(o.ports.length === 2 && shareNet(o, "R1", "R2"), "two GND power symbols join their nets");
  o = await run(port("P-MOS"));
  ok(o.ports.length === 0 && !shareNet(o, "R1", "R2"), "a value word next to a symbol is not a power port");

  // 7. rotated page gives the same connectivity
  o = await run((pg) => { const a = res(pg, "R1", 40, 200), b = res(pg, "R2", 160, 200); pg.line(80, 200, 160, 200); }, 90);
  ok(shareNet(o, "R1", "R2"), "rotated page: wire still joins R1 and R2");

  // 8. a word inside an IC outline is a pin name, never a net label
  o = await run((pg) => {
    pg.rect(150, 80, 80, 120).text(152, 72, "U1", { size: 6 }).text(155, 150, "SDA", { size: 6 });
    pg.line(100, 151, 150, 151);
    const a = res(pg, "R1", 20, 220); pg.line(60, 220, 100, 220).text(64, 221.5, "SDA", { size: 6 });
  });
  ok(!o.nets.some((n) => n.labels.some((l) => l.name === "SDA" && l.x > 150)), "pin name inside an IC body is not a net label");

  // 9. empty page and junk input do not throw
  o = await run(() => {});
  ok(o.nets.length === 0 && o.contacts.length === 0, "empty page: no nets");
  let threw = false; try { C.connect({ segments: [], dots: [], shapes: [], width: 10, height: 10 }, [], [], {}); } catch (e) { threw = true; }
  ok(!threw, "connect() with no geometry does not throw");

  // 11. a module box drawn as four separate strokes is an outline, not a ring of wire
  o = await run((pg) => {
    pg.line(150, 100, 250, 100).line(250, 100, 250, 220).line(250, 220, 150, 220).line(150, 220, 150, 100).text(170, 160, "MODULE", { size: 6 }).text(160, 225, "J5", { size: 6 });
    const a = res(pg, "R1", 20, 200), b = res(pg, "R2", 20, 120);
    pg.line(60, 200, 150, 200).line(60, 120, 150, 120);
  });
  ok(!shareNet(o, "R1", "R2"), "two wires ending on a 4-stroke box outline are NOT joined through it");
  ok(o.contacts.some((c) => c.ref === "J5") || o.removed.boxEdges === 4, "the box edges are treated as a symbol outline (" + o.removed.boxEdges + " edges)");

  // 12. pin numbers printed above each horizontal pin line (CAD convention), 7 units apart
  o = await run((pg) => {
    pg.rect(200, 100, 60, 60).text(205, 165, "U3", { size: 6 });
    for (let k = 0; k < 4; k++) { const y = 150 - k * 7; pg.line(185, y, 200, y).text(189, y + 0.8, String(k + 1), { size: 5 }); const x0 = 10 + k * 42; pg.line(x0 + 40, y, 185, y); res(pg, "R" + (k + 1), x0, y); }
  });
  const pinsOf = o.contacts.filter((c) => c.ref === "U3").map((c) => c.pin).sort().join(",");
  ok(pinsOf === "1,2,3,4", "pin numbers above pin lines read as 1,2,3,4 (got " + pinsOf + ")");
  ok([1, 2, 3, 4].every((k) => o.contacts.some((c) => c.ref === "U3" && c.pin === String(k) && o.contacts.some((d) => d.ref === "R" + k && d.net === c.net))), "each U3 pin joins its own resistor");

  // 13. words that are values with a note are not net labels; a "ref" inside an IC body is a pin name
  ok(!SR.isNetLabelWord("0R(board_mounted)") && SR.isNetLabelWord("GPIO26/EMAC_RXD1(RMII)") && !SR.isNetLabelWord("100nF") && !SR.isNetLabelWord("R12"), "net label word rules");
  o = await run((pg) => { pg.rect(150, 60, 60, 80).text(165, 118, "XTAL2", { size: 6 }).text(150, 145, "U7", { size: 6 }); pg.line(130, 120, 150, 120); res(pg, "R1", 90, 120); });
  ok(o.contacts.some((c) => c.ref === "U7") && !o.contacts.some((c) => c.ref === "XTAL2"), "a reference-like word inside an IC body does not take the IC " + JSON.stringify(o.contacts.map((c) => c.ref)));

  // 10. page classification: outlined lettering / scans / huge pages are not read as wires
  const segs = (n) => Array.from({ length: n }, (_, i) => ({ x1: i % 500, y1: 0, x2: i % 500, y2: 1, w: 0.1, shape: 0 }));
  ok(C.classify({ segments: segs(5000) }, []).kind === "outlined", "no text layer + many strokes = outlined page");
  ok(C.connect({ segments: segs(5000), width: 600, height: 800 }, [], [], {}).stats.skipped === "outlined", "outlined page is skipped with a reason");
  ok(C.classify({ segments: [] }, []).kind === "image", "nothing drawn and no text = image/scan page");
  ok(C.classify({ segments: { length: C.MAX_SEGMENTS + 1 } }, Array.from({ length: 50 }, () => ({ s: "R1" }))).kind === "too-complex", "segment budget enforced");

  console.log(`pw_connect_test: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
