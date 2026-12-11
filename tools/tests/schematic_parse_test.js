// Tests for the Schematic Reader parser (schematic/sr-parse.js).
// Run: node tools/tests/schematic_parse_test.js
// Uses made-up text items only; no third-party schematic is stored in the repo.
"use strict";
const assert = require("assert");
const P = require("../../schematic/sr-parse.js");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const H = (s, x, y, fs = 5, page = 1) => ({ s, x, y, w: s.length * fs * 0.6, h: fs, fs, page, src: "text" });
const V = (s, x, y, fs = 5, page = 1) => ({ s, x, y, w: fs, h: s.length * fs * 0.6, fs, page, src: "text", vertical: true, dir: -1 });

t("values are normalised", () => {
  const v = (s) => (P.parseValue(s) || {}).norm;
  assert.strictEqual(v("10K"), "10kΩ");
  assert.strictEqual(v("4K7"), "4.7kΩ");
  assert.strictEqual(v("0R"), "0Ω");
  assert.strictEqual(v("47k/R0402"), "47kΩ");
  assert.strictEqual(v("0.1uF"), "100nF");
  assert.strictEqual(v("100n"), "100nF");
  assert.strictEqual(v("4u7"), "4.7µF");
  assert.strictEqual(v("0.1U_0402_16V7K"), "100nF");
  assert.strictEqual(v("10K_0402_1%"), "10kΩ");
  assert.strictEqual(v("100R,1%"), "100Ω");
  assert.strictEqual(v("4.7uH"), "4.7µH");
  assert.strictEqual(v("32.768KHz"), "32.768kHz");
  assert.strictEqual(v("120R@100MHz"), "120Ω@100MHz");
  assert.strictEqual(v("2N7002KW_SOT323-3"), "2N7002KW");
  assert.strictEqual(P.parseValue("NC").kind, "dnp");
  assert.strictEqual(P.parseValue("TXD1"), null);       // a signal, not a part number
  assert.strictEqual(P.parseValue("SOT23-5"), null);    // a package, not a part number
});

t("designators and look-alikes", () => {
  const r = (s) => (P.parseRef(s) || {}).base || null;
  assert.strictEqual(r("R12"), "R12");
  assert.strictEqual(r("U1A"), "U1");
  assert.strictEqual(r("PR123"), "PR123");
  assert.strictEqual(r("JUSBC1"), "JUSBC1");
  assert.strictEqual(r("DDR4"), null);
  assert.strictEqual(r("GPIO5"), null);
  assert.strictEqual(r("C0603"), null);  // package code
  assert.strictEqual(r("R0"), null);
});

t("rails and grounds", () => {
  for (const s of ["+3V3", "+5VALW", "VCC_CORE", "PP3V3_S5", "P1V05", "VBUS", "3.3V"]) assert.strictEqual(P.railKind(s), "rail", s);
  for (const s of ["GND", "AGND", "PGND", "GND_EP", "VSS"]) assert.strictEqual(P.railKind(s), "gnd", s);
  for (const s of ["16V", "50V"]) assert.strictEqual(P.railKind(s), "rating", s);
  for (const s of ["+4", "VCC_EN", "pe"]) assert.strictEqual(P.railKind(s), null, s);
  assert.strictEqual(P.railVoltage("+3V3"), 3.3);
  assert.strictEqual(P.railVoltage("PP1V05_S0"), 1.05);
  assert.strictEqual(P.railVoltage("+5VALW"), 5);
});

t("ref gets the nearest value of the right kind, never another kind", () => {
  const items = [H("R1", 100, 100), H("10k", 100, 107), H("C1", 160, 100), H("100nF", 160, 107), H("+3V3", 130, 80), H("GND", 130, 130)];
  const r = P.parse(items);
  const m = Object.fromEntries(r.parts.map((p) => [p.ref, p.value]));
  assert.deepStrictEqual(m, { C1: "100nF", R1: "10kΩ" });
  assert.deepStrictEqual(r.rails.map((x) => x.name), ["+3V3", "GND"]);
  assert.strictEqual(r.parts[0].how, "text");
});

t("a part with no printed value stays unknown", () => {
  const r = P.parse([H("R5", 100, 100), H("C9", 400, 100)]);
  assert.ok(r.parts.every((p) => p.value === "unknown"));
});

t("row of rotated parts: offsets learned from the document", () => {
  // KiCad style: ref, then its value one step to the right; next ref right after.
  const items = [];
  const vals = ["22uF", "100nF", "100nF", "2.2uF", "100nF", "10uF", "1uF", "47nF", "22pF", "1nF"];
  vals.forEach((v, i) => { items.push(V("C" + (10 + i), 100 + i * 14, 100)); items.push(V(v, 100 + i * 14 + 10, 96)); });
  // and some lone pairs elsewhere so the offset can be learned
  for (let i = 0; i < 10; i++) { items.push(V("R" + (50 + i), 100 + i * 60, 400)); items.push(V("1k", 100 + i * 60 + 10, 396)); }
  const r = P.parse(items);
  const m = Object.fromEntries(r.parts.map((p) => [p.ref, p.value]));
  vals.forEach((v, i) => assert.strictEqual(m["C" + (10 + i)], P.parseValue(v).norm, "C" + (10 + i)));
});

t("BGA ball names in a pin column are not parts", () => {
  const items = [];
  ["R1", "R2", "R3", "R4", "T1", "T2"].forEach((b, i) => { items.push(H(b, 300, 100 + i * 4, 3.5)); items.push(H("DDR_A" + i, 312, 100 + i * 4, 3.5)); });
  const r = P.parse(items);
  assert.strictEqual(r.parts.length, 0);
});

t("stacked series resistors with values are kept", () => {
  const items = [];
  for (let i = 0; i < 5; i++) { items.push(H("R" + (38 + i), 100, 200 + i * 5.5)); items.push(H("33R,5%", 127, 200 + i * 5.5)); }
  const r = P.parse(items);
  assert.strictEqual(r.parts.length, 5);
  assert.ok(r.parts.every((p) => p.value === "33Ω"));
});

t("refs inside notes are ignored; page references are not parts", () => {
  const items = [H("1. Changed R45 to 22 Ohms on rev B.", 50, 50), H("R45", 300, 300), H("22R", 300, 307)];
  for (let i = 0; i < 7; i++) items.push(H("P" + (40 + i), 100 + i * 40, 600, 5, 2));
  const r = P.parse(items);
  assert.deepStrictEqual(r.parts.map((p) => p.ref + "=" + p.value), ["R45=22Ω"]);
});

t("laptop zone codes are read when the document uses them", () => {
  const items = [];
  const zr = ["RC204", "RV917", "RE12", "RK327", "RW3", "CV20", "CW4", "CC193", "CX2"];
  zr.forEach((z, i) => { items.push(H(z, 100 + i * 80, 100)); items.push(H(z[0] === "R" ? "10K_0402_5%" : "0.1U_0201_10V6K", 100 + i * 80, 107)); });
  const r = P.parse(items);
  assert.strictEqual(r.parts.length, zr.length);
  assert.ok(r.parts.every((p) => p.check), "zone parts are marked check");
  // a board without zone style does not turn signal names into parts
  const r2 = P.parse([H("DQ0", 10, 10), H("DQ1", 10, 20), H("DQ2", 10, 30), H("USR0", 50, 10)]);
  assert.strictEqual(r2.parts.length, 0);
});

t("user-taught prefixes", () => {
  const items = [H("BTN1", 100, 100), H("KMR231G", 100, 107)];
  assert.strictEqual(P.parse(items).parts.length, 0);
  assert.ok(P.parse(items).unknown.some((u) => u.label === "BTN1"));
  const r = P.parse(items, { extraPrefixes: { BTN: "Push button" } });
  assert.strictEqual(r.parts[0].meaning, "Push button");
  assert.strictEqual(r.parts[0].value, "KMR231G");
});

t("OCR words carry their confidence", () => {
  const items = [Object.assign(H("R7", 10, 10), { src: "ocr", conf: 81 }), Object.assign(H("4.7k", 10, 17), { src: "ocr", conf: 64 })];
  const p = P.parse(items).parts[0];
  assert.strictEqual(p.how, "ocr");
  assert.strictEqual(p.conf, 64);
  assert.match(p.howLabel, /OCR \(64% confidence\)/);
});

t("pdf.js item geometry", () => {
  // horizontal text at baseline (100, 200), size 6, width 20
  const a = P.itemFromPdfjs("R1", [6, 0, 0, 6, 100, 200], 20, 1, 1);
  assert.deepStrictEqual([a.x, a.y, a.w, a.h, !!a.vertical], [100, 194, 20, 6, false]);
  // text turned to read upwards
  const b = P.itemFromPdfjs("C1", [0, -6, 6, 0, 100, 200], 20, 1, 1);
  assert.deepStrictEqual([b.x, b.y, b.w, b.h, b.vertical, b.dir], [94, 180, 6, 20, true, -1]);
});

console.log(n + " tests passed");
