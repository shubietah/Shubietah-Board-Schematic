// PCB Workbench project model + limits.  Run: node tools/tests/pw_schema_test.js
"use strict";
const path = require("path");
const S = require(path.join(__dirname, "../../pcb-workbench/pw-schema.js"));
const L = require(path.join(__dirname, "../../pcb-workbench/pw-limits.js"));
const fflate = require(path.join(__dirname, "../../boardview/fflate/fflate.min.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const throws = (f, re, m) => { try { f(); ok(false, m + " (no error)"); } catch (e) { ok(re.test(e.message), m + ": " + e.message); } };

(async () => {
  const P = S.newProject({ model: "Demo", revision: "1.0" });
  const src = S.addSource(P, { kind: "schematic", fileName: "a.pdf", sha256: await S.sha256(new TextEncoder().encode("abc")) });
  ok(src.sha256 === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "sha256 of 'abc' is the standard test vector");
  const ev = S.addEvidence(P, { source: src.id, page: 3, bbox: [1, 2, 3, 4], method: "pdf-text", status: "verified", confidence: 1 });
  S.upsertComponent(P, { ref: "r101", value: { raw: "10K", normalized: "10kΩ", unit: "Ω", num: 1e4 }, evidence: [ev] });
  S.upsertComponent(P, { ref: "R101", value: { raw: "4K7", normalized: "4.7kΩ", unit: "Ω", num: 4700 } });
  const c = P.components["c:R101"];
  ok(c && c.value.normalized === "10kΩ", "second read does not overwrite the first value");
  ok(c.conflicts.length === 1 && c.conflicts[0].value.normalized === "4.7kΩ", "different value is kept as a conflict");
  const net = S.upsertNet(P, { name: "PP3V3_S5", role: "power" });
  S.upsertPin(P, { ref: "R101", number: 1, net: net.id, evidence: [ev] });
  S.upsertPin(P, { ref: "R101", number: 2 });
  ok(P.pins["p:R101.2"].net === null && !P.pins["p:R101.2"].nc, "unknown net is null and not the same as no-connect");
  ok(c.pins.length === 2, "pins attached to component");
  let v = S.validate(P); ok(v.ok, "valid project: " + v.errors.join("; "));
  // overrides
  const ov = S.addOverride(P, { kind: "component", id: "c:R101", field: "value.normalized", to: "4.7kΩ", reason: "read on the board" });
  ok(S.effective(P, "component", "c:R101").value.normalized === "4.7kΩ", "override applies in the effective view");
  ok(P.components["c:R101"].value.normalized === "10kΩ", "source fact is unchanged by an override");
  S.revertOverride(P, ov.id);
  ok(S.effective(P, "component", "c:R101").value.normalized === "10kΩ", "reverted override no longer applies");
  ok(P.overrides.length === 1 && P.overrides[0].from === "10kΩ", "override history keeps from/to");
  // round trip
  const P2 = S.fromJSON(JSON.stringify(P)); ok(Object.keys(P2.pins).length === 2, "JSON round trip");
  // invalid
  const bad = JSON.parse(JSON.stringify(P)); bad.pins["p:R101.1"].net = "n:NOPE"; bad.evidence[ev].status = "probably";
  v = S.validate(bad); ok(!v.ok && v.errors.length === 2, "validation finds missing net and bad status: " + v.errors.join("; "));
  const bad2 = JSON.parse(JSON.stringify(P)); bad2.pins["p:R101.2"].nc = true; bad2.pins["p:R101.2"].net = net.id;
  ok(!S.validate(bad2).ok, "no-connect pin with a net is rejected");
  throws(() => S.fromJSON("{nope"), /not valid JSON/, "garbage JSON refused");
  throws(() => S.fromJSON(JSON.stringify({ schemaVersion: 99 })), /newer version/, "newer schema refused");
  throws(() => S.fromJSON(JSON.stringify({ hello: 1 })), /Unknown project format/, "unknown object refused");
  // migration of Schematic Reader 0.1 export
  const old = { tool: "Shubietah Schematic Reader", version: "0.1.0", file: "x.pdf", parts: [{ ref: "C5", meaning: "Capacitor", value: "100nF", valueRaw: "100n", pages: [2], how: "text" }, { ref: "U1", value: "unknown", pages: [1], how: "ocr", conf: 55 }], userValues: { U1: "TPS51225" }, rails: [{ name: "+3V3", kind: "rail" }, { name: "GND", kind: "gnd" }] };
  const M = S.fromJSON(JSON.stringify(old));
  ok(M.components["c:C5"].value.normalized === "100nF" && M.components["c:U1"].value.raw === null, "Schematic Reader 0.1 export migrates; unknown stays unknown");
  ok(M.evidence[M.components["c:U1"].evidence[0]].confidence === 0.55 && M.nets["n:GND"].role === "ground", "migration keeps OCR confidence and ground role");
  ok(S.effective(M, "component", "c:U1").value.normalized === "TPS51225" && M.components["c:U1"].value.normalized === null, "typed value migrates as an override, source stays unknown");
  // limits
  throws(() => L.checkBytes("pdf", 300 * 1024 * 1024), /larger than/, "oversized PDF refused");
  throws(() => L.checkBytes("board", 0), /empty/, "empty file refused");
  throws(() => L.checkCount("pages", 10000), /more than/, "too many pages refused");
  ok(L.checkBytes("pdf", 1000) === undefined, "normal PDF size accepted");
  const bomb = fflate.zlibSync(new Uint8Array(64 * 1024 * 1024));
  const t0 = Date.now();
  throws(() => L.inflateCapped(fflate, bomb, 8 * 1024 * 1024), /larger than/, `zip bomb (${bomb.length} B -> 64 MB) stopped at the 8 MB cap`);
  ok(Date.now() - t0 < 3000, "zip bomb stop is quick (" + (Date.now() - t0) + " ms)");
  const small = new TextEncoder().encode("A".repeat(10000));
  ok(L.inflateCapped(fflate, fflate.zlibSync(small)).length === 10000, "normal data inflates unchanged");
  console.log(fails ? fails + " of " + n + " FAILED" : n + " checks passed");
  process.exit(fails ? 1 : 0);
})();
