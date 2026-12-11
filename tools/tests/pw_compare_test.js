// PCB Workbench: schematic vs board comparison (pcb-workbench/pw-compare.js). Run: node tools/tests/pw_compare_test.js
"use strict";
require("../../pcb-workbench/pw-compare.js");
const C = globalThis.PWCompare;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

// parts: exact reference only (case ignored), duplicates and one-side-only parts listed
const p = C.matchParts(["R1", "r2", "U7", "U7", "C9"], ["R1", "R2", "U7", "Q1", "Q1"]);
ok(p.matched.length === 3 && p.schOnly.join() === "C9" && p.boardOnly.join() === "Q1", "parts matched by exact reference: " + JSON.stringify(p.matched));
ok(p.duplicatesOnBoard.join() === "Q1", "repeated board reference reported");
ok(Math.abs(p.ratio - 3 / 4) < 1e-9 && p.schCount === 4 && p.boardCount === 4, "match ratio over the smaller side");
ok(C.matchParts(["U7000"], ["U700"]).matched.length === 0, "no fuzzy match: U7000 is not U700");

// nets
const board = [["R1", "1", "VIN"], ["R1", "2", "MID"], ["R2", "1", "MID"], ["R2", "2", "GND"], ["U1", "3", "/Power/+3V3"], ["U2", "5", "/Power/+3V3"], ["C1", "1", ""], ["C1", "2", "GND"]];
const sch = [
  { page: 1, names: ["MID"], members: ["R1.2", "R2.1"], status: "inferred" },          // agrees, same name
  { page: 1, names: ["VMID"], members: ["R1.2", "R2.1"], status: "inferred" },         // agrees, name differs
  { page: 1, names: [], members: ["R1.1", "R2.2"], status: "inferred" },               // differs (VIN vs GND)
  { page: 2, names: ["+3V3"], members: ["U1.3", "U2.5"], status: "inferred" },         // agrees, hierarchical name
  { page: 2, names: ["X"], members: ["R9.1", "R1.1"], status: "inferred" },            // R9 not on board: unchecked
  { page: 2, names: ["Y"], members: ["R1", "R2"], status: "inferred" },                // no pin numbers: unchecked
];
const r = C.compareNets(sch, board);
ok(r.totals.agrees === 3 && r.totals.differs === 1 && r.totals.unchecked === 2, "totals " + JSON.stringify(r.totals));
ok(r.rows[0].status === "differs" && r.rows[0].boardNets.sort().join() === "GND,VIN", "differing net listed first with both board nets");
const byName = (n) => r.rows.find((x) => x.names[0] === n);
ok(byName("MID").nameCheck === "same" && byName("VMID").nameCheck === "different", "name check: same / different");
ok(byName("+3V3").nameCheck === "same", "hierarchical board name /Power/+3V3 equals +3V3");
ok(byName("X").missing.join() === "R9.1" && byName("X").status === "unchecked", "pins not on the board are listed, not guessed");
ok(byName("Y").found.length === 0, "a part without a pin number is never compared");
ok(C.compareNets(sch, board).rows.every((x) => x.schStatus === "inferred"), "schematic side keeps its 'inferred' label");

// board net of an unnamed schematic net, through its pins; a tie gives no answer
ok(C.boardNetFor(["R1.2", "R2.1", "C1.2"], board) === "MID", "board net found through the pins (majority)");
ok(C.boardNetFor(["R1.1", "R2.2"], board) === null, "tie between two board nets: no answer");
ok(C.boardNetFor(["Z1.1"], board) === null, "no pins on the board: no answer");

// CSV is quoted (names can hold commas or quotes)
const csv = C.csv(C.compareNets([{ page: 1, names: ['A,"B'], members: ["R1.2", "R2.1"], status: "inferred" }], board));
ok(csv.split("\r\n")[1].startsWith('"agrees","A,""B"'), "CSV quotes names");
console.log(fails ? fails + " FAILED" : "pw_compare_test: all passed");
process.exit(fails ? 1 : 0);
