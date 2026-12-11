// PCB Workbench M4: measurement comparison + project file (pcb-workbench/pw-measure.js, pw-store.js).
// Run: node tools/tests/pw_measure_test.js
"use strict";
const M = require("../../pcb-workbench/pw-measure.js");
const PS = require("../../pcb-workbench/pw-schema.js");
const ST = require("../../pcb-workbench/pw-store.js");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const R = (o) => M.newReading(Object.assign({ ref: "U1", pin: "1", mode: "voltage", powerState: "s0" }, o));

(async () => {
  const a = R({ value: "3.3" });
  ok(a.target.pin === "U1.1" && a.role === "reading" && a.source === "measured" && a.tolerance === "", "reading on pin U1.1, no tolerance on a reading");
  ok(M.compare(a, [a]).status === "pending" && M.compare(a, [a]).why === "noRef", "no reference -> pending (noRef)");
  const refNoTol = R({ value: "3.3", role: "reference", source: "schematic" });
  let c = M.compare(a, [a, refNoTol]);
  ok(c.status === "pending" && c.why === "noTol", "reference without tolerance -> pending, never a verdict");
  const ref5 = R({ value: "3.30", role: "reference", source: "known-good", tolerance: "5%" });
  ok(M.compare(R({ value: "3.40" }), [ref5]).status === "match", "3.40 V within 5% of 3.30 V");
  ok(M.compare(R({ value: "3.50" }), [ref5]).status === "outlier", "3.50 V outside 5% of 3.30 V");
  const refAbs = R({ value: "1.8", role: "reference", source: "datasheet", tolerance: "±0.05 V" });
  ok(M.compare(R({ value: "1.84" }), [refAbs]).status === "match" && M.compare(R({ value: "1.9" }), [refAbs]).status === "outlier", "absolute tolerance 0.05 V");
  ok(M.compare(R({ value: "3350", unit: "mV" }), [ref5]).status === "match", "mV reading compared with V reference");
  ok(M.compare(R({ value: "50", unit: "mV" }), [R({ value: "0", role: "reference", tolerance: "60 mV" })]).status === "match", "tolerance in mV around 0 V");
  c = M.compare(R({ value: "3.3", powerState: "standby" }), [ref5]);
  ok(c.status === "incompatible" && c.why === "condition", "different power state -> incompatible");
  c = M.compare(R({ value: "3.3", powerState: "nope" }), [R({ value: "3.3", powerState: "unknown", role: "reference", tolerance: "5%" })]);
  ok(c.status === "incompatible" && c.why === "stateUnknown", "unknown power state never compared");
  ok(M.compare(R({ value: "3.3", mode: "diode" }), [ref5]).status === "incompatible", "different mode -> incompatible");
  ok(M.compare(R({ value: "" }), [ref5]).why === "noValue", "empty value -> pending (noValue)");
  ok(M.compare(R({ pin: "2", value: "3.3" }), [ref5]).why === "noRef", "reference on another pin is not used");
  const nr = M.newReading({ net: "PP3V3", mode: "voltage", value: "3.3", powerState: "s0" });
  ok(M.compare(nr, [M.newReading({ net: "PP3V3", mode: "voltage", value: "3.3", powerState: "s0", role: "reference", tolerance: "2%" })]).status === "match", "net reading vs net reference");
  const beep = R({ mode: "continuity", unit: "beep", powerState: "unpowered", value: "yes" });
  ok(M.compare(beep, [R({ mode: "continuity", unit: "beep", powerState: "unpowered", value: "no", role: "reference" })]).status === "outlier", "continuity beep vs no beep -> outlier");
  ok(M.parseTol("5 %").pct === 5 && Math.abs(M.parseTol("50mV").abs - 0.05) < 1e-12 && M.parseTol("2", "kΩ").abs === 2000 && M.parseTol("1 kohm").abs === 1000 && M.parseTol("abc") === null, "tolerance parsing");
  let threw = false; try { M.newReading({ mode: "x", ref: "U1", pin: 1 }); } catch (e) { threw = true; } ok(threw, "bad mode rejected");
  threw = false; try { M.newReading({ mode: "voltage" }); } catch (e) { threw = true; } ok(threw, "reading without pin or net rejected");

  const csv = M.csv([ref5, R({ value: "3.5", notes: 'say "hi", ok', context: "x" }), R({ value: "1", notes: "=HYPERLINK(1)" }), R({ value: "-0.2" })]);
  const lines = csv.split("\r\n");
  ok(lines.length === 5 && lines[2].includes('"say ""hi"", ok"') && lines[2].includes('"outlier"'), "CSV quoting and status column");
  ok(lines[3].includes(`"'=HYPERLINK(1)"`) && lines[4].includes('"-0.2"'), "CSV formula guard keeps negative numbers");

  // project file round trip
  const P = PS.newProject({}); P.name = "Test";
  PS.addSource(P, { kind: "board", fileName: "b.kicad_pcb", sha256: "a".repeat(64) });
  P.measurements.push(ref5, a);
  ok(PS.validate(P).ok, "project with readings validates: " + PS.validate(P).errors.join("; "));
  const text = await ST.exportText(P, "test");
  const back = await ST.importText(text);
  ok(back.measurements.length === 2 && back.measurements[0].tolerance === "5%" && back.name === "Test", "export/import round trip");
  const o = JSON.parse(text); o.project.measurements[0].value = "9.9";
  let bad = null; try { await ST.importText(JSON.stringify(o)); } catch (e) { bad = e; }
  ok(bad && bad.badHash, "edited project file -> checksum error");
  bad = null; try { await ST.importText("{nope"); } catch (e) { bad = e; } ok(!!bad, "not JSON -> error");
  console.log(fails ? fails + " FAILED" : "all passed");
  process.exit(fails ? 1 : 0);
})();
