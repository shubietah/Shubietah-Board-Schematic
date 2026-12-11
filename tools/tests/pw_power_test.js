// PCB Workbench M3: power rails from the board netlist (pcb-workbench/pw-power.js). Run: node tools/tests/pw_power_test.js
// Synthetic KiCad boards (always) + the open ESP32-PoE Rev C board when fetched by tools/tests/fixtures/fetch_open_fixtures.sh.
"use strict";
const path = require("path"), fs = require("fs");
require("../../pcb-workbench/pw-limits.js");
require("../../boardview/bv-formats.js");
const P = require("../../pcb-workbench/pw-power.js");
const F = globalThis.BVFormats;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

// parts: [ref, value, [net of pad 1, pad 2, ...]]
function kicad(parts) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, val, nets], i) => {
    L.push(`(footprint "X" (layer "F.Cu") (at ${i * 5} 0) (property "Reference" "${ref}") (property "Value" "${val}")`);
    nets.forEach((n, j) => L.push(`  (pad "${j + 1}" smd rect (at 0 ${j}) (size 0.5 0.5) (layers "F.Cu") (net "${n}"))`));
    L.push(")");
  });
  L.push(")");
  return F.load([{ name: "t.kicad_pcb", data: new TextEncoder().encode(L.join("\n")) }]);
}
const b = kicad([
  ["U1", "BUCK", ["U1_VIN", "GND", "SW1", "3V3_EN", "FB1"]],      // buck: VIN through D1 from +5V, SW pin 3
  ["D1", "SS34", ["U1_VIN", "+5V"]],
  ["L1", "2.2uH", ["SW1", "+3V3"]],
  ["C1", "22uF", ["+3V3", "GND"]],
  ["R1", "100k", ["+3V3", "3V3_EN"]],                              // pull-up: not a power path
  ["L2", "22uH", ["+5V", "AVCC_NODE"]],                            // LC filter feeding a chip
  ["C2", "100nF", ["AVCC_NODE", "GND"]],
  ["U9", "ADC", ["AVCC_NODE", "GND", "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7"]],
  ["L3", "", ["SW3", "+1V2"]],                                      // coil without a value
  ["U3", "PMIC", ["SW3", "GND", "+3V3", "PG_1V2"]],
  ["U2", "LDO", ["+3V3", "GND", "+1V8", "LDO_EN", "NC1"]],         // small IC on two rails
  ["Q1", "AON7403", ["PP5V_S5", "PPBUS_G3H", "P5V_EN_L"]],        // transistor between two rails
  ["F1", "5A", ["PPDCIN", "PPBUS_G3H"]],                           // fuse between two rails
  ["U4", "CPU", ["VCORE_PHASE1", "GND", "GPIO1", "+1V8"]],
]);
const R = P.analyze(b), rail = (n) => R.byNet.get(n);
ok(rail("+3V3") && rail("+3V3").volts === 3.3 && rail("+3V3").voltsFrom === "name", "+3V3 is a rail, 3.3 V from the name");
ok(!rail("VCORE_PHASE1") && !rail("GPIO1") && !rail("3V3_EN") && !rail("AVCC_NODE"), "phase node, GPIO, enable and filter nodes are not rails");
const s1 = rail("+3V3").sources.find((s) => s.part === "U1");
ok(s1 && s1.kind === "switcher" && s1.confidence === "medium" && s1.coil === "L1" && s1.swPins.join() === "3", "U1 drives +3V3 through L1 (switch pin 3)");
ok(s1 && s1.inputs.join() === "+5V" && s1.inputVia[0].via === "D1", "U1 input +5V found through diode D1");
ok(s1 && s1.controls.join() === "3V3_EN", "U1 enable net found by name");
ok(!rail("+3V3").sources.some((s) => s.inputs.includes("3V3_EN")) && !(s1.inputVia || []).some((v) => v.via === "R1"), "pull-up R1 is not taken as a power path");
ok(rail("+5V").sources.length === 0 && rail("+5V").filters.some((f) => f.part === "L2" && f.node === "AVCC_NODE"), "L2 with a capacitor to ground is a filter feeding U9, not a regulator");
const s3 = rail("+1V2").sources.find((s) => s.part === "U3");
ok(s3 && s3.confidence === "low" && s3.coilNoValue && s3.controls.join() === "PG_1V2", "coil with no value: candidate kept at low confidence, may be a bead");
ok(rail("+1V8").sources.some((s) => s.part === "U2" && s.kind === "linear-or-switch" && s.confidence === "low"), "small IC on two rails: linear regulator or load switch (low)");
ok(rail("PP5V_S5").sources.some((s) => s.part === "Q1" && s.kind === "power-switch" && s.controls.includes("P5V_EN_L")), "transistor between two rails: power switch with its gate net");
ok(rail("PPBUS_G3H").series.some((s) => s.part === "F1" && s.kind === "fuse" && s.other === "PPDCIN"), "fuse F1 joins PPBUS_G3H and PPDCIN");
const up = P.upstream(R, "PP5V_S5").map((u) => u.net);
ok(up.includes("PPBUS_G3H") && up.includes("PPDCIN"), "upstream of PP5V_S5: PPBUS_G3H then PPDCIN " + JSON.stringify(up));
const st = P.missingRailSteps(R, "+3V3").map((x) => x.key);
ok(st[0] === "short" && st[st.length - 1] === "datasheet" && st.includes("input") && st.includes("control") && st.includes("switchNode"), "missing-rail steps: short check first, datasheet last " + st.join(","));
ok(P.missingRailSteps(R, "PP5V_S5").some((x) => x.key === "inputMaybe"), "transistor: input side marked as not known");
ok(JSON.stringify(R).indexOf("expected") < 0, "no expected voltage or level is produced");
ok(P.voltsFromName("PP1V8_S3") === 1.8 && P.voltsFromName("+3V3") === 3.3 && P.voltsFromName("5V") === 5 && P.voltsFromName("/Power/+12V") === 12 && P.voltsFromName("VCC") === null, "voltage only from names that say it");
ok(P.defKind("/Power/+5V") === "rail" && P.defKind("GND") === "gnd" && P.defKind("PPBUS_G3H") === "rail" && P.defKind("PP3V3_S5_EN") === "sig", "rail names (KiCad sheet paths, Apple PP names, enable nets)");

// real open board
const real = path.join(process.env.PW_FIXTURES || "/tmp/pw-fixtures", "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
if (fs.existsSync(real)) {
  const rb = F.load([{ name: "e.kicad_pcb", data: new Uint8Array(fs.readFileSync(real)) }]);
  const rr = P.analyze(rb), v = rr.byNet.get("+3V3");
  const u7 = v && v.sources.find((s) => s.part === "U7");
  ok(u7 && u7.kind === "switcher" && u7.coil === "L2" && u7.inputs.includes("+5V"), "ESP32-PoE: +3V3 from U7 (SY8089 buck) through L2, input +5V");
  ok(rr.byNet.get("+3.3VLAN").sources.some((s) => s.part === "FET3" && s.kind === "power-switch"), "ESP32-PoE: +3.3VLAN switched from +3V3 by FET3");
} else console.log("skip ESP32-PoE (run fetch_open_fixtures.sh)");
console.log(fails ? fails + " FAILED" : "pw_power_test: all passed");
process.exit(fails ? 1 : 0);
