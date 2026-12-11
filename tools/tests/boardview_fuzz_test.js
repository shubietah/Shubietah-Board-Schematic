// Fuzz test for the boardview readers and the schematic rule parser: damaged,
// truncated and random files must give a plain Error (or a valid board), never
// a crash with a non-Error, an endless loop, or NaN geometry.
// Run: node tools/tests/boardview_fuzz_test.js [rounds]
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), cp = require("child_process");
const R = path.join(__dirname, "../..");
globalThis.fflate = require(R + "/boardview/fflate/fflate.min.js");
globalThis.PWLimits = require(R + "/pcb-workbench/pw-limits.js");
require(R + "/boardview/bv-formats.js"); require(R + "/boardview/bv-tvw.js");
const F = globalThis.BVFormats, SR = require(R + "/schematic/sr-parse.js");
const rounds = +process.argv[2] || 40;
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
let fails = 0, n = 0, maxMs = 0, maxName = "";
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } };

// 1. corpus = every fixture the format test builds
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bvcorpus-"));
cp.execFileSync(process.execPath, [path.join(__dirname, "boardview_formats_test.js")], { env: Object.assign({}, process.env, { BV_CORPUS_OUT: dir }), stdio: "ignore" });
const corpus = fs.readdirSync(dir).map(f => ({ name: f.split("__").pop(), data: new Uint8Array(fs.readFileSync(path.join(dir, f))) }));
console.log("corpus:", corpus.length, "fixtures");
ok(corpus.length >= 10, "format test wrote its fixtures");

function mutate(u8) {
  const a = u8.slice(); const kind = Math.floor(rnd() * 6);
  if (kind === 0) return a.subarray(0, Math.floor(rnd() * a.length)); // truncate
  if (kind === 1) { for (let i = 0; i < 1 + rnd() * 50; i++) a[Math.floor(rnd() * a.length)] = Math.floor(rnd() * 256); return a; } // flip bytes
  if (kind === 2) { const t = new TextDecoder().decode(a).replace(/\d+/g, m => rnd() < 0.05 ? (rnd() < 0.5 ? "-" : "") + "9".repeat(1 + Math.floor(rnd() * 30)) : m); return new TextEncoder().encode(t); } // huge numbers
  if (kind === 3) { const t = new TextDecoder().decode(a).replace(/\d+/g, m => rnd() < 0.03 ? "NaN" : m); return new TextEncoder().encode(t); }
  if (kind === 4) { const t = new TextDecoder().decode(a).split("\n"); for (let i = 0; i < 20; i++) t.splice(Math.floor(rnd() * t.length), 1); return new TextEncoder().encode(t.join("\n")); } // drop lines
  const t = new TextDecoder().decode(a).split("\n"); for (let i = 0; i < 10; i++) { const j = Math.floor(rnd() * t.length); t.splice(j, 0, t[j]); } return new TextEncoder().encode(t.join("\n")); // duplicate lines
}
function tryLoad(files, label) {
  const t0 = Date.now(); let b = null, e = null;
  try { b = F.load(files); } catch (x) { e = x; }
  const ms = Date.now() - t0; if (ms > maxMs) { maxMs = ms; maxName = label; }
  if (e) { ok(e instanceof Error && typeof e.message === "string" && e.message.length > 0, label + ": non-Error thrown " + e); return; }
  ok(b && Array.isArray(b.parts) && b.nets instanceof Map, label + ": board shape");
  ok(b.bb.every(Number.isFinite), label + ": finite bounds " + b.bb);
  ok(b.pins.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.r)), label + ": finite pins");
}
for (const f of corpus) for (let r = 0; r < rounds; r++) tryLoad([{ name: f.name, data: mutate(f.data) }], f.name + "#" + r);
// 2. pure noise with each extension
for (const ext of ["brd", "bdv", "bvr", "cad", "fz", "tvw", "asc", "gcd", "txt"]) for (let r = 0; r < rounds; r++) {
  const u = new Uint8Array(Math.floor(rnd() * 20000)); for (let i = 0; i < u.length; i++) u[i] = Math.floor(rnd() * 256);
  tryLoad([{ name: "noise." + ext, data: u }], "noise." + ext + "#" + r);
}
// 3. fz with a zlib header and a bomb inside (unencrypted variant)
{
  const bomb = fflate.zlibSync(new Uint8Array(700 * 1024 * 1024 / 8)); // 87 MB of zeros, under limit: must be read or refused cleanly
  const u = new Uint8Array(4 + bomb.length + 4); u.set(bomb, 4); const dl = 4 + 0; u[u.length - 4] = dl; // descr length 4
  tryLoad([{ name: "zero.fz", data: u }], "fz zeros");
}
// 4. schematic parser on random text items
const TOK = ["R12", "C3", "10K", "4K7", "100nF", "+3V3", "GND", "U1", "TPS51225", "NC", "PP3V3_S5", "A1", "B2", "0.1U_0402_16V7K", "PR123", "Q5", "VCC", "", " ", "x".repeat(300), "∑", "‮", "<img src=x>"];
for (let r = 0; r < rounds * 5; r++) {
  const items = []; const k = Math.floor(rnd() * 400);
  for (let i = 0; i < k; i++) items.push({ s: TOK[Math.floor(rnd() * TOK.length)] + (rnd() < 0.3 ? " " + TOK[Math.floor(rnd() * TOK.length)] : ""), x: rnd() * 1000, y: rnd() * 800, w: rnd() < 0.02 ? NaN : rnd() * 40, h: rnd() < 0.02 ? 0 : 5 + rnd() * 5, page: 1 + Math.floor(rnd() * 3), src: rnd() < 0.5 ? "text" : "ocr", conf: rnd() * 100, vertical: rnd() < 0.2 });
  const t0 = Date.now(); let res;
  try { res = SR.parse(items); } catch (e) { ok(false, "SRParse threw " + e.message); continue; }
  const ms = Date.now() - t0; if (ms > maxMs) { maxMs = ms; maxName = "SRParse#" + r; }
  ok(res && Array.isArray(res.parts) && res.parts.every(p => typeof p.ref === "string"), "SRParse result shape #" + r);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`slowest case ${maxMs} ms (${maxName})`);
ok(maxMs < 5000, "no single fuzz case took more than 5 s");
console.log(fails ? `${fails} of ${n} fuzz checks FAILED` : `${n} fuzz checks passed`);
process.exit(fails ? 1 : 0);
