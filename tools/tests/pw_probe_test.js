// PCB Workbench M6: test-point finder ranking (pcb-workbench/pw-probe.js). Run: node tools/tests/pw_probe_test.js
"use strict";
const path = require("path"), fs = require("fs");
require("../../pcb-workbench/pw-limits.js");
require("../../boardview/bv-formats.js");
const F = globalThis.BVFormats, P = require("../../pcb-workbench/pw-probe.js");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
// hand-made board: net SIG on U1.3 (IC), R5.1, C7.2 (bottom), J1.4 (connector, through-hole), TP9, a nail and a via
const b = { parts: [], pins: [], nails: [], nets: new Map() };
const part = (name, side, pins) => { const pi = b.parts.length, p = { name, side, pins: [] }; b.parts.push(p); pins.forEach(([num, net, r]) => { p.pins.push(b.pins.length); b.pins.push({ num, net, part: pi, side, r: r || 10 }); }); };
part("U1", "T", [["1", "VCC"], ["2", "GND"], ["3", "SIG", 6], ["4", "X"]]);
part("R5", "T", [["1", "SIG", 14], ["2", "VCC", 14]]);
part("C7", "B", [["1", "GND", 20], ["2", "SIG", 20]]);
part("J1", "O", [["4", "SIG", 30], ["5", "GND", 30]]);
part("TP9", "B", [["1", "SIG", 25]]);
part("RN1", "T", [["1", "SIG"], ["2", "A"], ["3", "B"], ["4", "C"]]); // resistor array: 4 pins, not a two-pin passive
b.nails.push({ probe: 12, net: "SIG", side: "T", r: 20 }, { probe: 13, net: "SIG", side: "B", via: true, r: 8 });
b.pins.forEach((q, i) => { if (!b.nets.has(q.net)) b.nets.set(q.net, { pins: [], nails: [] }); b.nets.get(q.net).pins.push(i); });
b.nails.forEach((n, i) => b.nets.get(n.net).nails.push(i));
const r = P.find(b, "SIG", { side: "T" }), names = r.map((x) => x.name);
ok(r[0].what === "testpad" && r[0].name === "TP12" && r[1].name === "TP9.1", "test pads first, the viewed side (top) first: " + names.slice(0, 2).join(", "));
ok(names.indexOf("R5.1") < names.indexOf("C7.2") && r.find((x) => x.name === "R5.1").what === "passive", "then two-pin passives, top before bottom");
ok(r.find((x) => x.name === "J1.4").what === "connector" && names.indexOf("J1.4") > names.indexOf("C7.2"), "then connector pins");
ok(r.find((x) => x.name === "VIA13").what === "via" && names.indexOf("VIA13") < names.indexOf("U1.3"), "then vias, IC pins last");
ok(r.find((x) => x.name === "RN1.1").what === "pin", "a 4-pin resistor array is not treated as a two-pin passive");
const rb = P.find(b, "SIG", { side: "B" });
ok(rb[0].name === "TP9.1" && rb.map((x) => x.name).indexOf("C7.2") < rb.map((x) => x.name).indexOf("R5.1"), "bottom viewed: bottom pads first");
ok(P.find(b, "NOPE").length === 0, "unknown net: nothing");
ok(P.defaultKind("PR123") === "res" && P.defaultKind("PC5") === "cap" && P.defaultKind("PAD1") === "oth", "laptop P-prefix refs (PR/PC) read as passives");
// real board
const FX = process.env.PW_FIXTURES || "/tmp/pw-fixtures", esp = path.join(FX, "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
if (fs.existsSync(esp)) {
  const e = F.load([{ name: "e.kicad_pcb", data: fs.readFileSync(esp) }]);
  const t0 = Date.now(), g = P.find(e, "GND", { side: "T" }), ms = Date.now() - t0;
  ok(!g.some((x) => x.ref === "T1" && x.what === "testpad"), "transformer T1 (several pads) is not called a test pad");
  ok(g.length === e.nets.get("GND").pins.length + e.nets.get("GND").nails.length && g[0].group <= 2, "ESP32-PoE GND: every pad listed once, best first: " + g.slice(0, 3).map((x) => x.name).join(", ") + " (" + ms + " ms)");
} else console.log("skip real board (not fetched)");
console.log(fails ? fails + " FAILED" : "pw_probe_test: all passed");
process.exit(fails ? 1 : 0);
