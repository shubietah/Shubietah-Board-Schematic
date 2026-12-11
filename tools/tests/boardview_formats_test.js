// Checks the boardview readers: builds the made-up demo board in every supported text format,
// reads each one back and compares counts.  Run: node tools/tests/boardview_formats_test.js
"use strict";
const path = require("path");
globalThis.fflate = require(path.join(__dirname, "../../boardview/fflate/fflate.min.js"));
require(path.join(__dirname, "../../boardview/bv-formats.js"));
require(path.join(__dirname, "../../boardview/bv-tvw.js"));
require(path.join(__dirname, "../../boardview/bv-demo.js"));
const F = globalThis.BVFormats, D = globalThis.BVDemo;
const m = D.model();
const enc = s => new TextEncoder().encode(s);
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log("FAIL", msg); } else console.log("ok  ", msg); };

// BV_CORPUS_OUT=dir writes every generated fixture there (used by boardview_fuzz_test.js)
const corpusOut = process.env.BV_CORPUS_OUT;
function check(label, files, expectParts, expectPins, extra) {
  if (corpusOut) files.forEach((f, i) => require("fs").writeFileSync(path.join(corpusOut, label.replace(/\W+/g, "_") + "__" + i + "__" + f.name), f.data));
  let b;
  try { b = F.load(files); } catch (e) { ok(false, label + ": " + e.message); return; }
  ok(b.parts.length >= expectParts && b.pins.length === expectPins, `${label}: ${b.format} parts=${b.parts.length} pins=${b.pins.length} nets=${b.nets.size} nails=${b.nails.length}`);
  ok(b.nets.has("PP3V3_S5") && b.nets.get("GND").pins.length > 50, label + ": nets found");
  const u = b.parts.find(p => p.name === "U1000"); ok(u && u.pins.length === 196 && u.side === "T", label + ": U1000 has 196 pins on top");
  const pc = b.parts.find(p => p.name.startsWith("PC") || p.name.startsWith("PR")); ok(pc && pc.side === "B", label + ": bottom parts on bottom");
  if (extra) extra(b);
}
const mils = v => (v / 1000).toFixed(3);

// 1. BRD plain
const brd = D.brdText(m);
check("BRD", [{ name: "demo.brd", data: enc(brd) }], m.parts.length, m.pins.length, b => ok(b.nails.length === 8, "BRD nails"));
// 2. BRD encoded (inverse of OBV decode: x = rotr2(~d))
const plain = enc(brd), e = new Uint8Array(plain.length);
for (let i = 0; i < plain.length; i++) { const d = plain[i]; if (d === 13 || d === 10 || d === 0) { e[i] = d; continue; } const n = (~d) & 0xff; e[i] = ((n >> 2) | (n << 6)) & 0xff; }
e.set([0x23, 0xe2, 0x63, 0x28], 0); // real encoded files start with this header (first line is "str_length:")
const dec = F._decodeBRD(e); ok(String.fromCharCode(...dec.slice(4, 11)) === "length:", "BRD decode is the inverse of the encoder");
{ // the header bytes replace "str_" so build a file that starts with an encoded "str_"
  const head = Array.from(enc("str_")).map(d => { const n = (~d) & 0xff; return ((n >> 2) | (n << 6)) & 0xff; });
  ok(head.join() === [0x23, 0xe2, 0x63, 0x28].join(), "encoded 'str_' equals the OBV signature");
  check("BRD encoded", [{ name: "enc.brd", data: e }], m.parts.length, m.pins.length);
}
// 3. BRD2
{
  const L = [`BRDOUT: ${m.outline.length} 3100 2050`]; m.outline.forEach(p => L.push(p.join(" ")));
  const nets = [...new Set(m.pins.map(p => p.net).concat(m.nails.map(n => n.net)))];
  L.push(`NETS: ${nets.length}`); nets.forEach((n, i) => L.push(`${i + 1} ${n}`));
  L.push(`PARTS: ${m.parts.length}`); let first = 0;
  m.parts.forEach(p => { L.push(`${p.name} 0 0 0 0 ${first} ${p.side === "T" ? 1 : 2}`); first += p.n; });
  L.push(`PINS: ${m.pins.length}`);
  m.pins.forEach(p => { const s = m.parts[p.part - 1].side; L.push(`${p.x} ${s === "T" ? p.y : 2050 - p.y} ${nets.indexOf(p.net) + 1} ${s === "T" ? 1 : 2}`); });
  L.push(`NAILS: ${m.nails.length}`); m.nails.forEach(n => L.push(`${n.probe} ${n.x} ${n.side === 1 ? n.y : 2050 - n.y} ${nets.indexOf(n.net) + 1} ${n.side}`));
  check("BRD2", [{ name: "b2.brd", data: enc(L.join("\n")) }], m.parts.length, m.pins.length, b => {
    const p = b.pins[b.parts.find(x => x.name === "U5110").pins[0]]; ok(p.y === 1700, "BRD2 bottom y flipped back");
  });
}
// 4. BDV (plain text first, then line-key cipher) and ASC
function ascPins(nameQuoted) {
  const L = []; let k = 0;
  m.parts.forEach((p, pi) => { L.push(`Part ${p.name} (${p.side})`);
    for (let j = 0; j < p.n; j++, k++) { const q = m.pins[k]; L.push(`${k + 1} ${nameQuoted ? "PIN " + (j + 1) + "  " : j + 1 + " "}${mils(q.x)} ${mils(q.y)} 1 ${q.net} ${k + 1}`); } });
  return L;
}
const hdr = n => Array.from({ length: n }, (_, i) => "header " + i);
const fmt = m.outline.map(p => `${mils(p[0])} ${mils(p[1])}`);
const nl = m.nails.map(n => `T${n.probe} ${mils(n.x)} ${mils(n.y)} 1 A1 (${n.side === 1 ? "T" : "B"}) ${n.probe} ${n.net}`);
const bdvPlain = ["<<format.asc>>", ...hdr(8), ...fmt, "<<pins.asc>>", ...hdr(8), ...ascPins(false), "<<nails.asc>>", ...hdr(7), ...nl].join("\r\n") + "\r\n";
check("BDV plain", [{ name: "p.bdv", data: enc(bdvPlain) }], m.parts.length, m.pins.length, b => ok(b.nails.length === 8, "BDV nails"));
check("BDV encoded", [{ name: "e.bdv", data: F._decodeBDV(enc(bdvPlain)) }], m.parts.length, m.pins.length);
check("ASC trio", [
  { name: "format.asc", data: enc(["first", ...hdr(7), ...fmt].join("\n")) },
  { name: "pins.asc", data: enc(["first", ...hdr(7), ...ascPins(true)].join("\n")) },
  { name: "nails.asc", data: enc(["first", ...hdr(6), ...nl].join("\n")) }], m.parts.length, m.pins.length,
  b => ok(b.pins[0].name === "PIN 1", "ASC pin names with a space"));
// 5. BVR (BVRAW_FORMAT_1)
{
  const L = ["BVRAW_FORMAT_1", "<<Layout>>", "x,y", ...m.outline.map(p => `${mils(p[0])},${mils(p[1])}`), "<<Pin>>", "header"]; let k = 0;
  m.parts.forEach(p => { for (let j = 0; j < p.n; j++, k++) { const q = m.pins[k]; L.push([p.name, `(${p.side})`, k + 1, j + 1, mils(q.x), mils(q.y), 1, q.net].join("\t")); } });
  L.push("<<Nail>>", "header"); m.nails.forEach(n => L.push([`T${n.probe}`, mils(n.x), mils(n.y), 1, "A1", n.side === 1 ? "(T)" : "(B)", n.probe, n.net].join("\t")));
  check("BVR", [{ name: "x.bvr", data: enc(L.join("\n")) }], m.parts.length, m.pins.length);
}
// 6. BVR3
{
  const L = ["BVRAW_FORMAT_3"]; let k = 0;
  m.parts.forEach(p => { L.push(`PART_NAME ${p.name}`, `PART_SIDE ${p.side}`, "PART_ORIGIN 0 0", "PART_MOUNT SMD");
    for (let j = 0; j < p.n; j++, k++) { const q = m.pins[k]; L.push(`PIN_NUMBER ${j + 1}`, `PIN_SIDE ${p.side}`, `PIN_ORIGIN ${q.x} ${q.y}`, `PIN_NET ${q.net}`, "PIN_END"); }
    L.push("PART_END"); });
  const segs = []; for (let i = 0; i + 1 < m.outline.length; i++) segs.push(m.outline[i].concat(m.outline[i + 1]).join(" "));
  L.push("OUTLINE_SEGMENTED " + segs.reverse().join(" "));
  check("BVR3", [{ name: "x.bvr", data: enc(L.join("\n")) }], m.parts.length, m.pins.length, b => ok(b.outline.length >= m.outline.length - 1, "BVR3 outline chained: " + b.outline.length));
}
// 7. CAD
{
  const L = ["###Panel Added"]; let k = 0;
  m.parts.forEach(p => L.push(`COMP ${p.name} X 0 0 0 0 ${p.side === "T" ? 1 : 2} 0`));
  m.parts.forEach(p => { for (let j = 0; j < p.n; j++, k++) { const q = m.pins[k]; L.push(`C_PIN ${p.name}-${j + 1} ${mils(q.x)} ${mils(q.y)} 0 0 0 X /${q.net}`); } });
  check("CAD", [{ name: "x.cad", data: enc(L.join("\n")) }], m.parts.length, m.pins.length);
}
// 7a. Mentor Neutral without the panel banner: BOARD header, B_UNITS mils, quoted device, unplaced COMP, $NONE$
{
  const L = ["BOARD demo OFFSET x: 0 y: 0 ORIENTATION 0", "B_UNITS Mils"]; let k = 0;
  m.parts.forEach((p, i) => L.push(i === 0 ? `COMP ${p.name} PN-${i} "SOME DEVICE" SHAPE` : `COMP ${p.name} PN-${i} "SOME DEVICE" SHAPE 0 0 ${p.side === "T" ? 1 : 2} 0`));
  m.parts.forEach(p => { for (let j = 0; j < p.n; j++, k++) { const q = m.pins[k]; L.push(`C_PIN ${p.name}-${j + 1} ${q.x} ${q.y} 1 ${p.side === "T" ? 1 : 2} 0 PAD ${k === 0 ? "$NONE$" : q.net}`); } });
  check("Mentor", [{ name: "x.neu", data: enc(L.join("\n")) }], m.parts.length, m.pins.length, b => {
    const q = b.pins[1]; ok(Math.abs(q.x - m.pins[1].x) < 1e-6 && Math.abs(q.y - m.pins[1].y) < 1e-6, "Mentor: B_UNITS mils kept as mils");
    ok(b.pins[0].net === "", "Mentor: $NONE$ means no net");
    ok(b.parts[0].side === (m.parts[0].side) && b.parts[0].device === "SOME DEVICE" && b.parts[0].pn === "PN-0", "Mentor: unplaced part side from its pins, device and part number read");
  });
}
// 7a2. Fabmaster FATF: millimetre units, padstacks (SMD + drilled), nets section, vias, board outline with an arc
{
  const mm = v => (v * 0.0254).toFixed(4);
  const L = ["A!REFDES!COMP_CLASS!COMP_PART_NUMBER!COMP_VALUE!SYM_NAME!SYM_MIRROR!SYM_X!SYM_Y!", "J!demo!MILLIMETERS!"];
  m.parts.forEach(p => L.push(`S!${p.name}!IC!PN-${p.name}!${/^U/.test(p.name) ? "SOC" : "10K"}!SYM${p.name}!${p.side === "B" ? "YES" : "NO"}!0!0!`));
  L.push("A!PAD_NAME!REC_NUMBER!LAYER!FIXFLAG!VIAFLAG!PAD_SHAPE1!PAD_WIDTH!PAD_HGHT!", "J!demo!MILLIMETERS!");
  L.push(`S!SMD20!1!TOP!!!RECTANGLE!${mm(20)}!${mm(30)}!`, `S!TH40!1!TOP!!!CIRCLE!${mm(40)}!${mm(40)}!`, `S!TH40!2!~DRILL!!!CIRCLE!${mm(25)}!${mm(25)}!`);
  L.push("A!REFDES!PIN_NUMBER!PIN_NAME!PIN_X!PIN_Y!PAD_STACK_NAME!", "J!demo!MILLIMETERS!");
  let k = 0, th = null;
  m.parts.forEach(p => { const stack = p.name === "J4500" ? "TH40" : "SMD20"; if (stack === "TH40") th = p.name; for (let j = 0; j < p.n; j++, k++) { const q = m.pins[k]; L.push(`S!${p.name}!${j + 1}!P${j + 1}!${mm(q.x)}!${mm(q.y)}!${stack}!`); } });
  L.push("A!NET_NAME!REFDES!PIN_NUMBER!", "J!demo!");
  k = 0; m.parts.forEach(p => { for (let j = 0; j < p.n; j++, k++) L.push(`S!${m.pins[k].net}!${p.name}!${j + 1}!`); });
  L.push("A!VIA_X!VIA_Y!NET_NAME!", "J!demo!MILLIMETERS!", `S!${mm(500)}!${mm(500)}!GND!`, `S!${mm(600)}!${mm(500)}!GND!`);
  L.push("A!CLASS!SUBCLASS!GRAPHIC_DATA_NAME!GRAPHIC_DATA_1!GRAPHIC_DATA_2!GRAPHIC_DATA_3!GRAPHIC_DATA_4!GRAPHIC_DATA_5!GRAPHIC_DATA_6!GRAPHIC_DATA_7!GRAPHIC_DATA_8!GRAPHIC_DATA_9!REFDES!", "J!demo!MILLIMETERS!");
  const W = 3100, H = 2050, R = 100;
  L.push(`S!BOARD GEOMETRY!OUTLINE!LINE!${mm(R)}!${mm(0)}!${mm(W)}!${mm(0)}!!!!!!!`,
    `S!BOARD GEOMETRY!OUTLINE!LINE!${mm(W)}!${mm(0)}!${mm(W)}!${mm(H)}!!!!!!!`,
    `S!BOARD GEOMETRY!OUTLINE!LINE!${mm(W)}!${mm(H)}!${mm(0)}!${mm(H)}!!!!!!!`,
    `S!BOARD GEOMETRY!OUTLINE!LINE!${mm(0)}!${mm(H)}!${mm(0)}!${mm(R)}!!!!!!!`,
    `S!BOARD GEOMETRY!OUTLINE!ARC!${mm(0)}!${mm(R)}!${mm(R)}!${mm(0)}!${mm(R)}!${mm(R)}!!!COUNTERCLOCKWISE!!`,
    `S!BOARD GEOMETRY!SILKSCREEN_TOP!LINE!0!0!1!1!!!!!!!`);
  const t = enc(L.join("\r\n"));
  if (process.env.BV_DUMP) require("fs").writeFileSync(process.env.BV_DUMP + "/demo-fabmaster.cad", t);
  check("Fabmaster", [{ name: "fab.cad", data: t }], m.parts.length, m.pins.length, b => {
    ok(/Fabmaster/.test(b.format), "Fabmaster: detected as " + b.format);
    const q = b.pins[0]; ok(Math.abs(q.x - m.pins[0].x) < 0.01 && Math.abs(q.y - m.pins[0].y) < 0.01 && q.net === m.pins[0].net, "Fabmaster: mm converted back to mils, net from the nets section");
    ok(Math.abs(q.r - 10) < 0.01, "Fabmaster: pad radius from the padstack (20x30 mil rect)");
    const j = b.parts.find(x => x.name === th); ok(j && j.th && b.pins[j.pins[0]].side === "O", "Fabmaster: drilled padstack is through-hole");
    ok(b.nails.filter(n => n.via).length === 2, "Fabmaster: vias read");
    ok(b.loops.length === 1 && b.loops[0].length > 8, "Fabmaster: outline chained with the arc, points=" + (b.loops[0] || []).length);
    ok(b.parts.find(x => x.name === "U1000").device === "SOC", "Fabmaster: part value read");
  });
}

// 7b. GenCAD 1.4 (THOU and MM units, rotated components, vias, board arcs)
for (const unit of ["THOU", "MM"]) {
  const f = v => unit === "MM" ? (v * 0.0254).toFixed(5) : String(v);
  const L = ["$HEADER", "GENCAD 1.4", `UNITS ${unit}`, "$ENDHEADER", "$BOARD"];
  for (let i = 0; i + 1 < m.outline.length; i++) { const a = m.outline[i], c = m.outline[i + 1]; L.push(`LINE ${f(a[0])} ${f(a[1])} ${f(c[0])} ${f(c[1])}`); }
  L.push("$ENDBOARD", "$PADS", "PAD P1 ROUND -1", `CIRCLE 0 0 ${f(8)}`, "PAD P2 ROUND 20", `CIRCLE 0 0 ${f(20)}`, "$ENDPADS",
    "$PADSTACKS", "PADSTACK SMDT 0", "PAD P1 TOP 0 0", "PADSTACK SMDB 0", "PAD P1 BOTTOM 0 0", "PADSTACK TH 0.8", "PAD P2 TOP 0 0", "PAD P2 BOTTOM 0 0", "$ENDPADSTACKS", "$SHAPES");
  const comps = ["$COMPONENTS"], sigs = {}; let k = 0;
  m.parts.forEach((p, pi) => {
    const P = m.pins.slice(k, k + p.n); k += p.n;
    const cx = Math.round(P.reduce((a, q) => a + q.x, 0) / P.length), cy = Math.round(P.reduce((a, q) => a + q.y, 0) / P.length);
    const rot = pi % 3 === 0 ? 90 : 0, th = p.name.startsWith("J");
    L.push(`SHAPE "SH_${p.name}"`);
    P.forEach((q, j) => { let dx = q.x - cx, dy = q.y - cy; if (rot === 90) [dx, dy] = [dy, -dx]; // inverse of +90
      L.push(`PIN ${j + 1} ${th ? "TH" : p.side === "T" ? "SMDT" : "SMDB"} ${f(dx)} ${f(dy)} TOP 0 0`);
      (sigs[q.net] = sigs[q.net] || []).push(`NODE ${p.name} ${j + 1}`); });
    comps.push(`COMPONENT ${p.name}`, `PLACE ${f(cx)} ${f(cy)}`, `LAYER ${p.side === "T" ? "TOP" : "BOTTOM"}`, `ROTATION ${rot}`, `SHAPE "SH_${p.name}" 0 0`, `DEVICE DEV_${p.name}`);
  });
  L.push("$ENDSHAPES", ...comps, "$ENDCOMPONENTS", "$SIGNALS");
  Object.keys(sigs).forEach(n => L.push(`SIGNAL ${n}`, ...sigs[n]));
  L.push("$ENDSIGNALS", "$ROUTES", "ROUTE PP3V3_S5", `VIA V1 ${f(1000)} ${f(1000)} ALL -1`, "$ENDROUTES");
  check("GenCAD " + unit, [{ name: "x.cad", data: enc(L.join("\r\n")) }], m.parts.length, m.pins.length, b => {
    const u = b.parts.find(x => x.name === "U3401"), q = b.pins[u.pins[0]];
    ok(Math.abs(q.x - m.pins[0].x) < 1.5 && Math.abs(q.y - m.pins[0].y) < 1.5, `GenCAD ${unit}: rotated pin lands in place (${q.x.toFixed(1)},${q.y.toFixed(1)} vs ${m.pins[0].x},${m.pins[0].y})`);
    ok(b.parts.find(x => x.name === "J6950").side === "O", "GenCAD: through-hole part on both sides");
    ok(b.nails.length === 1 && b.nails[0].via, "GenCAD: via read");
    ok(b.loops.length === 1 && b.loops[0].length >= 9, "GenCAD: outline chained " + b.loops.map(l => l.length));
    ok(Math.abs(b.pins[0].r - 8) < 0.5, "GenCAD: pad size used for pin size " + b.pins[0].r.toFixed(2));
  });
}

// 7c. ASUS .fz: plain zlib container, then the same file RC6-encoded with a made-up key (parity-valid)
{
  const Z = globalThis.fflate;
  const L = ["A!REFDES!COMP_INSERTION_CODE!SYM_NAME!SYM_MIRROR!SYM_ROTATE!"]; let k = 0;
  m.parts.forEach(p => L.push(`S!${p.name}!X!SYM!${p.side === "B" ? "YES" : "NO"}!0!`));
  L.push("A!NET_NAME!REFDES!PIN_NUMBER!PIN_NAME!PIN_X!PIN_Y!TEST_POINT!RADIUS!");
  m.parts.forEach(p => { for (let j = 0; j < p.n; j++, k++) { const q = m.pins[k]; L.push(`S!${q.net}!${p.name}!${j + 1}!P${j + 1}!${q.x},5!${q.y}!!600!`); } });
  L.push("A!TESTVIA!REFDES!PIN_NUMBER!PIN_NAME!VIA_X!VIA_Y!TEST_POINT!RADIUS!");
  m.nails.forEach(n => L.push(`S!Y!${n.net}!TP${n.probe}!1!1!${n.x}!${n.y}!${n.side === 1 ? "T" : "B"}!10!`));
  const content = Z.zlibSync(enc(L.join("\r\n")));
  const descr = Z.zlibSync(enc("BOARD X\r\nPARTNUMBER\tDESCRIPTION\tQTY\tLOCATION\tPN2\r\n60-NB0XX\tISL95338HRTZ\t1\tPU7000\tx\r\n"));
  const len = descr.length; // last 4 bytes = length of the descr part counted as OBV does (descr + 4)
  const out = new Uint8Array(4 + content.length + descr.length + 4);
  out.set([0, 0, 0, 0], 0); out.set(content, 4); out.set(descr, 4 + content.length);
  const dl = len + 8; out.set([dl & 255, (dl >> 8) & 255, (dl >> 16) & 255, (dl >>> 24) & 255], out.length - 4);
  check("FZ plain", [{ name: "x.fz", data: out }], m.parts.length, m.pins.length, b => {
    ok(b.parts.find(x => x.name === "PU7000").device === "ISL95338HRTZ", "FZ: part number from the parts list");
    ok(Math.abs(b.pins[0].x - (m.pins[0].x + 0.5)) < 1e-6, "FZ: comma decimal separator read");
    ok(b.nails.length === 8, "FZ: test vias read");
  });
  // made-up key: random words with the low bit fixed so each word has the parity OBV checks
  const PAR = [0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1];
  let seed = 7; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0);
  const par = w => { let t = w; t ^= t >>> 16; t ^= t >>> 8; t ^= t >>> 4; t ^= t >>> 2; t ^= t >>> 1; return (~t) & 1; };
  const key = PAR.map(p => { let w = rnd(); if (par(w) !== p) w = (w ^ 1) >>> 0; return w; });
  ok(F._fzKeyOk(key), "FZ: made-up key passes the parity check");
  const keyText = key.map(w => "0x" + w.toString(16).padStart(8, "0")).join(" ");
  ok(F.parseFzKey(keyText) !== null, "FZ: key text is parsed");
  // encrypt: the cipher feeds back ciphertext, so run the keystream with c = p ^ A
  function encFz(src) { const o = new Uint8Array(src.length), ib = new Uint8Array(16); let A = 0, B = 0, C = 0, D = 0; const rotl = (x, n) => { n &= 31; return ((x << n) | (x >>> (32 - n))) >>> 0; };
    for (let pos = 0; pos < src.length; pos++) { B = (B + key[0]) >>> 0; D = (D + key[1]) >>> 0;
      for (let i = 1; i <= 20; i++) { const t = rotl(Math.imul(B, (2 * B + 1) >>> 0) >>> 0, 5), u = rotl(Math.imul(D, (2 * D + 1) >>> 0) >>> 0, 5); const a = (rotl((A ^ t) >>> 0, u) + key[2 * i]) >>> 0, c = (rotl((C ^ u) >>> 0, t) + key[2 * i + 1]) >>> 0; A = B; B = c; C = D; D = a; }
      A = (A + key[42]) >>> 0; const cb = src[pos] ^ (A & 255); o[pos] = cb; ib.copyWithin(0, 1); ib[15] = cb;
      A = (ib[0] | ib[1] << 8 | ib[2] << 16 | ib[3] << 24) >>> 0; B = (ib[4] | ib[5] << 8 | ib[6] << 16 | ib[7] << 24) >>> 0; C = (ib[8] | ib[9] << 8 | ib[10] << 16 | ib[11] << 24) >>> 0; D = (ib[12] | ib[13] << 8 | ib[14] << 16 | ib[15] << 24) >>> 0; }
    return o; }
  const encd = encFz(out);
  if (process.env.BV_DUMP) { const fs = require("fs"); fs.writeFileSync(process.env.BV_DUMP + "/demo-plain.fz", out); fs.writeFileSync(process.env.BV_DUMP + "/demo-encrypted.fz", encd); fs.writeFileSync(process.env.BV_DUMP + "/demo-key.txt", keyText); }
  ok(F._fzDecode(encd, key).every((v, i) => v === out[i]), "FZ: decode reverses the encoder");
  try { F.load([{ name: "e.fz", data: encd }]); ok(false, "encrypted FZ without key must ask for a key"); } catch (e) { ok(e.needKey, "FZ: encrypted file without key asks for the key"); }
  try { const b = F.load([{ name: "e.fz", data: encd }], { fzKey: key }); ok(b.pins.length === m.pins.length && /encrypted/.test(b.format), "FZ encrypted: opened with the key, pins=" + b.pins.length); } catch (e) { ok(false, "FZ encrypted: " + e.message); }
}
// 7b. Teboview .tvw: a byte-level file built from the record layout (made-up board)
function tvwFile(m, opts) {
  opts = opts || {};
  const B = []; const u8 = v => B.push(v & 255), u32 = v => { for (let i = 0; i < 4; i++) B.push((v >>> (8 * i)) & 255); };
  const txt = s => { u8(s.length); for (const c of s) B.push(c.charCodeAt(0)); };
  const cm = v => Math.round(v * 100); // mils -> centimils
  const nets = [...new Set(m.pins.map(p => p.net))];
  // pads per side, one D-code (round, 20 mil)
  const side = { T: [], B: [] };
  const uid = new Map();
  m.pins.forEach((p, i) => { const s = m.parts[p.part - 1].side; uid.set(i, side[s].length * 8); side[s].push(p); });
  const header = (prefix, name, type, count) => { u32(0); u32(prefix); u32(2); u32(1); txt(name); txt(name.slice(0, 1)); txt(""); u32(type); u32(0); u32(0); u32(count); };
  header(1, "SILK", 3, 0);                       // layer 0: silkscreen, counted but not read
  for (const [name, type, list] of [["TOP", 1, side.T], ["BOTTOM", 2, side.B]]) {
    header(1, name, type, 11);                    // one D-code
    u32(1); u32(2000); u32(2000); u32(0); u32(0); u32(0);
    u32(1); u32(0); u32(1);
    u32(list.length); u32(2);
    list.forEach(p => { u32(nets.indexOf(p.net)); u32(10); u32(cm(p.y)); u32(cm(p.x)); u8(0); u8(0); u8(0); });
    u32(1); u32(0);                               // one copper line
    u32(0); u32(10); u32(0); u32(0); u32(cm(100)); u32(cm(100));
  }
  // 69-byte prefix: the words 7 and 4 sit 56 and 44 bytes before the net count
  const pre = B.length; for (let i = 0; i < 69; i++) u8(0);
  B[pre + 13] = 7; B[pre + 25] = 4;
  u32(nets.length); u32(nets.length); nets.forEach(txt);
  u32(0); u32(0); u32(4); txt("ProbeDB"); u32(100); u32(1);
  // component table
  const parts = m.parts.map((part, k) => ({ part, pins: m.pins.map((p, i) => [p, i]).filter(([p]) => p.part === k + 1) }));
  u32(parts.length); u32(12);
  parts.forEach(({ part, pins }) => {
    txt(part.name);
    const xs = pins.map(([p]) => cm(p.x)), ys = pins.map(([p]) => cm(p.y));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    u32(y0); u32(x0); u32(y1); u32(x1); u32((y0 + y1) >> 1); u32((x0 + x1) >> 1);
    u32(0); u32(0); u32(1);                       // rotation, master index, classification
    for (let i = 0; i < 12; i++) u8(0);
    u8(1); txt(/^U/.test(part.name) ? "SOC" : "10K"); u8(0); u8(0); txt("PKG" + pins.length); u8(0);
    const kind = opts.kind != null ? opts.kind : part.side === "T" ? 1 : 2;
    u32(0); u32(pins.length); u32(kind);
    pins.forEach(([p, i], n) => { u32(uid.get(i)); u32(0); u32(n + 1); txt(String(n + 1)); u32(0); });
  });
  return new Uint8Array(B);
}
{
  const t = tvwFile(m);
  if (process.env.BV_DUMP) require("fs").writeFileSync(process.env.BV_DUMP + "/demo.tvw", t);
  ok(globalThis.BVTvw.isTVW(t), "TVW: net table detected");
  check("TVW", [{ name: "demo.tvw", data: t }], m.parts.length, m.pins.length, b => {
    const p0 = m.pins[0], q = b.pins[0];
    ok(Math.abs(q.x - p0.x) < 0.01 && Math.abs(q.y - p0.y) < 0.01 && q.net === p0.net, "TVW: first pin at the right place and net");
    ok(Math.abs(q.r - 10) < 0.01, "TVW: pad radius from the D-code (20 mil round)");
    ok(b.parts.find(x => x.name === "U1000").device === "SOC", "TVW: part value read");
  });
  check("TVW without extension", [{ name: "board.bin", data: t }], m.parts.length, m.pins.length);
  try { F.load([{ name: "x.tvw", data: tvwFile(m, { kind: 0 }) }]); ok(false, "TVW pin list on the silk layer must be refused"); }
  catch (e) { ok(/layer/.test(e.message), "TVW: unsupported layer reference refused: " + e.message); }
}
// 7c. signal tracing through series parts
{
  const L = ["###Panel Added"], comp = (n, s) => L.push(`COMP ${n} X 0 0 0 0 ${s} 0`);
  const parts = [["U1", ["SIG_A", "SIG_X", "GND", "PP3V3"]], ["R1", ["SIG_A", "SIG_B"]], ["L1", ["SIG_B", "PP3V3"]], ["C1", ["SIG_A", "GND"]],
    ["R2", ["SIG_B", "GND"]], ["R3", ["PP3V3", "SIG_FAR"]], ["U2", ["SIG_B", "GND"]]];
  parts.forEach(([n]) => comp(n, 1));
  parts.forEach(([n, nets], i) => nets.forEach((net, j) => L.push(`C_PIN ${n}-${j + 1} ${i * 0.1} ${j * 0.05} 0 0 0 X /${net}`)));
  const b = F.load([{ name: "t.cad", data: enc(L.join("\n")) }]);
  const tr = F.traceSignal(b, "SIG_A", { stop: n => /^PP/.test(n), skip: n => n === "GND" });
  const got = tr.map(x => x.net + (x.via >= 0 ? "<" + b.parts[x.via].name : "")).join(",");
  ok(got === "SIG_A,SIG_B<R1,PP3V3<L1", "trace: SIG_A -> R1 -> SIG_B -> L1 -> PP3V3, stops at the rail, skips GND and caps: " + got);
  const tr2 = F.traceSignal(b, "SIG_A", { stop: n => /^PP/.test(n), skip: n => n === "GND", cross: p => /^L\d/.test(p.name) });
  ok(tr2.length === 1, "trace with a cross rule: R1 is not crossed when the rule allows only coils");
}
// 7d. KiCad .kicad_pcb, KiCad 8 ("footprint", quoted pad numbers, net names) and KiCad 5 ("module", net table)
{
  const mm = v => (v * 0.0254).toFixed(4), q = s => JSON.stringify(s);
  const kicad = (legacy) => {
    const L = ["(kicad_pcb (version " + (legacy ? "20171130" : "20240108") + ")"], netIdx = new Map();
    m.pins.forEach(p => { if (p.net && !netIdx.has(p.net)) netIdx.set(p.net, netIdx.size + 1); });
    if (legacy) { L.push('  (net 0 "")'); netIdx.forEach((i, n) => L.push(`  (net ${i} ${q(n)})`)); }
    const pinsOf = m.parts.map(() => []); m.pins.forEach(p => pinsOf[p.part - 1].push(p));
    m.parts.forEach((part, k) => {
      const layer = part.side === "B" ? "B.Cu" : "F.Cu";
      L.push(legacy ? `  (module X:${part.name} (layer ${layer}) (at 0 0)` : `  (footprint "X:${part.name}" (layer "${layer}") (at 0 0)`);
      L.push(legacy ? `    (fp_text reference ${part.name} (at 0 0) (layer F.SilkS))` : `    (property "Reference" ${q(part.name)} (at 0 0 0) (layer "F.SilkS"))`);
      pinsOf[k].forEach((p, j) => {
        const net = p.net ? (legacy ? `(net ${netIdx.get(p.net)} ${q(p.net)})` : `(net ${q(p.net)})`) : "";
        L.push(`    (pad ${legacy ? j + 1 : q(String(j + 1))} smd rect (at ${mm(p.x)} ${mm(-p.y)}) (size 0.3 0.3) (layers ${layer}) ${net})`);
      });
      L.push("  )");
    });
    for (let i = 1; i < m.outline.length; i++) { const a = m.outline[i - 1], c = m.outline[i]; L.push(`  (gr_line (start ${mm(a[0])} ${mm(-a[1])}) (end ${mm(c[0])} ${mm(-c[1])}) (layer Edge.Cuts) (width 0.1))`); }
    L.push(")"); return L.join("\n");
  };
  for (const legacy of [false, true]) {
    const label = legacy ? "KiCad 5" : "KiCad 8";
    check(label, [{ name: "demo.kicad_pcb", data: enc(kicad(legacy)) }], m.parts.length, m.pins.length, b => {
      ok(b.format === "KiCad", label + ": recognised as KiCad");
      const p0 = m.pins[0], g = b.pins.find(p => Math.abs(p.x - p0.x) < 0.5 && Math.abs(p.y - p0.y) < 0.5);
      ok(g && g.net === p0.net, label + ": a pad lands on the same spot (mils, y up) with its net");
      ok(b.loops.length >= 1 && Math.abs(b.bb[2] - 3100) < 1, label + ": Edge.Cuts outline read");
    });
  }
  // rotation, bottom side, pin function, through-hole, vias, KiCad 6 arc
  const t = `(kicad_pcb (version 20221018)
  (footprint "R_0603" (layer "F.Cu") (at 10 20 90) (property "Reference" "R1") (property "Value" "10k")
    (pad "1" smd rect (at -1 0 90) (size 0.8 0.9) (layers "F.Cu") (net 1 "VIN") (pinfunction "A"))
    (pad "2" smd rect (at 1 0 90) (size 0.8 0.9) (layers "F.Cu") (net 2 "VOUT")))
  (footprint "Conn" (layer "B.Cu") (at 30 20) (property "Reference" "J1")
    (pad "1" thru_hole circle (at 0 0) (size 1.7 1.7) (drill 1) (layers "*.Cu" "*.Mask") (net 3 "GND"))
    (pad "" np_thru_hole circle (at 3 0) (size 2 2) (drill 2) (layers "*.Cu")))
  (via (at 15 25) (size 0.6) (drill 0.3) (layers "F.Cu" "B.Cu") (net 3 "GND"))
  (gr_arc (start 0 10) (mid 2.929 2.929) (end 10 0) (layer "Edge.Cuts") (width 0.1))
)`;
  const b = F.load([{ name: "t.kicad_pcb", data: enc(t) }]);
  const pin = (r, n) => { const P = b.parts.find(p => p.name === r); return P && P.pins.map(i => b.pins[i]).find(p => p.num === n); };
  const r1 = pin("R1", "1"), M = 1000 / 25.4;
  // footprint turned 90 deg: local (-1, 0) -> board (10, 21) mm (y down) -> (393.7, -826.8) mils
  ok(r1 && Math.abs(r1.x - 10 * M) < 0.5 && Math.abs(r1.y + 21 * M) < 0.5, "KiCad: pad turned with its footprint (" + (r1 && [r1.x.toFixed(1), r1.y.toFixed(1)]) + ")");
  ok(r1 && r1.name === "A" && r1.net === "VIN" && pin("R1", "2").net === "VOUT", "KiCad: pin function and nets kept");
  const j1 = b.parts.find(p => p.name === "J1");
  ok(j1 && j1.th && j1.pins.length === 1, "KiCad: through-hole part, mounting hole without a number skipped");
  ok(b.nails.length === 1 && b.nails[0].via && b.nails[0].net === "GND", "KiCad: via kept as a probe point on its net");
  const L0 = b.loops[0] || [];
  const onArc = L0.length > 4 && L0.every(p => Math.abs(Math.hypot(p[0] - 10 * M, p[1] + 10 * M) - 10 * M) < 1);
  ok(onArc, "KiCad: start/mid/end arc drawn on its circle (" + L0.length + " points)");
  // real open boards, when fetched by tools/tests/fixtures/fetch_open_fixtures.sh (never committed)
  const fs = require("fs"), D2 = process.env.PW_FIXTURES || "/tmp/pw-fixtures";
  const real = [["esp32poe/ESP32-PoE_Rev_C.kicad_pcb", 117, 457], ["kicad8/pic_programmer.kicad_pcb", 57, 240], ["kicad8/video.kicad_pcb", 189, 2118]];
  for (const [f, parts, pins] of real) {
    const p = path.join(D2, f); if (!fs.existsSync(p)) { console.log("skip", f, "(run fetch_open_fixtures.sh)"); continue; }
    const rb = F.load([{ name: path.basename(p), data: new Uint8Array(fs.readFileSync(p)) }]);
    ok(rb.format === "KiCad" && rb.parts.length === parts && rb.pins.length === pins, `real ${f}: parts=${rb.parts.length} pins=${rb.pins.length} nets=${rb.nets.size} vias=${rb.nails.length}`);
  }
}
// 8. refused formats give a clear message
for (const [n, d] of [ ["b.tvw", new Uint8Array(100)], ["c.brd", new Uint8Array(5000)], ["d.txt", enc("hello world")]]) {
  try { F.load([{ name: n, data: d }]); ok(false, n + " should be refused"); } catch (e) { ok(/not|encrypted|binary/.test(e.message), n + " refused: " + e.message); }
}
console.log(fails ? `${fails} FAILED` : "all boardview format checks passed");
process.exit(fails ? 1 : 0);
