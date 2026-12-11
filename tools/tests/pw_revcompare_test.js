// PCB Workbench M6: compare two board files by reference / pin / net (pcb-workbench/pw-revcompare.js).
// Run: node tools/tests/pw_revcompare_test.js
"use strict";
const path = require("path"), fs = require("fs");
require("../../pcb-workbench/pw-limits.js");
require("../../boardview/bv-formats.js");
const R = require("../../pcb-workbench/pw-revcompare.js");
const F = globalThis.BVFormats;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
function kicad(parts, name) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, val, nets], i) => {
    L.push(`(footprint "X" (layer "F.Cu") (at ${i * 5} 0) (property "Reference" "${ref}") (property "Value" "${val}")`);
    nets.forEach((n, j) => L.push(`  (pad "${j + 1}" smd rect (at 0 ${j}) (size 0.5 0.5) (layers "F.Cu") (net "${n}"))`));
    L.push(")");
  });
  L.push(")");
  return F.load([{ name: name || "t.kicad_pcb", data: new TextEncoder().encode(L.join("\n")) }]);
}
const A = kicad([["U1", "MCU", ["VCC", "GND", "SDA", "SCL"]], ["R1", "4k7", ["SDA", "VCC"]], ["R2", "4k7", ["SCL", "VCC"]], ["C1", "100n", ["VCC", "GND"]], ["C9", "1u", ["VCC", "GND"]]]);
const B = kicad([["U1", "MCU", ["+3V3", "GND", "I2C_SDA", "SCL", "INT"]], ["R1", "4k7", ["I2C_SDA", "+3V3"]], ["R2", "4k7", ["SCL", "GND"]], ["C1", "100n", ["+3V3", "GND"]], ["Q1", "X", ["INT", "GND", "+3V3"]]]);
const r = R.compare(A, B);
ok(r.parts.onlyA.join() === "C9" && r.parts.onlyB.join() === "Q1", "parts only in one file: C9 (A), Q1 (B)");
const u1 = r.parts.changed.find((c) => c.ref === "U1");
ok(u1 && u1.pins.some((d) => d.num === "5" && d.a === null && d.b === "INT"), "U1 pin 5 added in B (on INT)");
const r2 = r.parts.changed.find((c) => c.ref === "R2");
ok(r2 && r2.pins.length === 1 && r2.pins[0].a === "VCC" && r2.pins[0].b === "GND", "R2 pin 2 moved from VCC to GND");
ok(r.nets.renamed.some((x) => x.a === "SDA" && x.b === "I2C_SDA" && x.how === "exact"), "SDA renamed to I2C_SDA (same endpoints)");
ok(!r.nets.renamed.some((x) => x.a === "VCC"), "VCC -> +3V3 not claimed as a rename: endpoints differ (R2, C9, Q1)");
ok(r.nets.onlyA.includes("VCC") && r.nets.onlyB.includes("+3V3") && r.nets.onlyB.includes("INT"), "nets only in one file listed");
ok(R.compare(A, A).parts.changed.length === 0 && R.compare(A, A).nets.renamed.length === 0 && R.compare(A, A).parts.same === 5, "a file compared with itself: no differences");
const csv = R.csv(r, "a.kicad_pcb", "b.kicad_pcb");
ok(/"pin net changed","R2","2","VCC","GND"/.test(csv) && /"net renamed \(exact\)","SDA -> I2C_SDA"/.test(csv), "CSV rows");
// real boards: KiCad demos pic_programmer vs itself and ESP32-PoE vs pic_programmer (unrelated) when fetched
const FX = process.env.PW_FIXTURES || "/tmp/pw-fixtures";
const esp = path.join(FX, "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
if (fs.existsSync(esp)) {
  const e = F.load([{ name: "e.kicad_pcb", data: fs.readFileSync(esp) }]);
  const t0 = Date.now(), s = R.compare(e, e);
  ok(s.parts.changed.length === 0 && s.nets.onlyA.length === 0, "ESP32-PoE with itself: identical (" + (Date.now() - t0) + " ms)");
} else console.log("skip real boards (not fetched)");
// two real revisions of the same board: OLIMEX ESP32-PoE Rev C vs Rev D (Apache-2.0, fetch script)
const espD = path.join(FX, "esp32poe/ESP32-PoE_Rev_D.kicad_pcb");
if (fs.existsSync(esp) && fs.existsSync(espD)) {
  const c = F.load([{ name: "c.kicad_pcb", data: fs.readFileSync(esp) }]), d = F.load([{ name: "d.kicad_pcb", data: fs.readFileSync(espD) }]);
  const t0 = Date.now(), x = R.compare(c, d), ms = Date.now() - t0;
  ok(x.parts.onlyA.join() === "R7" && ["C19", "D6", "D7", "R16", "R17", "R22"].every((p) => x.parts.onlyB.includes(p)), "Rev C -> D: R7 removed; C19, D6, D7, R16, R17, R22 added (" + ms + " ms)");
  ok(x.nets.renamed.length >= 15 && x.nets.renamed.every((y) => y.how === "exact") && x.nets.renamed.some((y) => y.a === "/GPIO5/SPI_CS" && y.b === "/GPIO5\\SPI_CS"), "Rev C -> D: '/' -> '\\' net names found as exact renames (" + x.nets.renamed.length + ")");
  const u1 = x.parts.changed.find((y) => y.ref === "U1");
  ok(u1 && u1.pins.some((p) => p.num === "20" && p.a === "GND" && p.b === "Net-(U1-Pad20)"), "Rev C -> D: U1 pin 20 moved off GND");
  ok(x.parts.changed.length === 21 && x.parts.same === 95, "parts whose nets were only renamed count as the same: 95 same, 21 changed (38 without rename matching)");
} else console.log("skip Rev C vs Rev D (not fetched)");
console.log(fails ? fails + " FAILED" : "pw_revcompare_test: all passed");
process.exit(fails ? 1 : 0);
