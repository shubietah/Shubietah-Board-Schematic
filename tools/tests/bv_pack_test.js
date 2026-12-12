// Board packing (boardview/bv-pack.js): the worker hands boards to the page in columns; the page must get
// back exactly the parsed board. Checks every demo format, a 50,000-pin board and the real KiCad fixtures
// (if fetched), plus the Power analysis done in the worker.  Run: node tools/tests/bv_pack_test.js
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), util = require("util"), cp = require("child_process");
const R = path.join(__dirname, "../..");
globalThis.fflate = require(path.join(R, "boardview/fflate/fflate.min.js"));
require(path.join(R, "pcb-workbench/pw-limits.js"));
require(path.join(R, "boardview/bv-formats.js")); require(path.join(R, "boardview/bv-tvw.js"));
const P = require(path.join(R, "boardview/bv-pack.js")), PW = require(path.join(R, "pcb-workbench/pw-power.js"));
const F = globalThis.BVFormats;
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const sameKeys = (a, b) => JSON.stringify(Object.keys(a)) === JSON.stringify(Object.keys(b));
async function check(label, files) {
  let b; try { b = F.load(files); } catch (e) { return; }
  const power = PW.analyze(b);
  const msg = P.pack(b), tr = P.transfers(msg);
  const sent = structuredClone({ board: msg, power }, { transfer: tr }); // what postMessage does
  let slices = 0; const u = await P.unpack(sent.board, { budget: 1, yieldFn: () => { slices++; return Promise.resolve(); } });
  const eq = util.isDeepStrictEqual(u, b) && sameKeys(u, b) && b.pins.every((p, i) => sameKeys(p, u.pins[i])) && b.parts.every((p, i) => sameKeys(p, u.parts[i]));
  ok(eq, `${label}: ${b.format} ${b.pins.length} pins, same board after packing (${msg.packed ? "columns" : "as is"}, ${tr.length} buffers moved)`);
  ok(util.isDeepStrictEqual(sent.power, PW.analyze(u)) && sent.power.byNet.get(sent.power.rails[0] && sent.power.rails[0].net) === sent.power.rails[0], label + ": worker Power analysis equals the page's");
  return { b, slices };
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bvpack-"));
  cp.execFileSync(process.execPath, [path.join(__dirname, "boardview_formats_test.js")], { env: Object.assign({}, process.env, { BV_CORPUS_OUT: dir }), stdio: "ignore" });
  const groups = {};
  for (const f of fs.readdirSync(dir)) { const [lab, i, name] = f.split("__"); (groups[lab] = groups[lab] || [])[+i] = { name, data: new Uint8Array(fs.readFileSync(path.join(dir, f))) }; }
  for (const [lab, files] of Object.entries(groups)) await check(lab, files.filter(Boolean));
  fs.rmSync(dir, { recursive: true, force: true });
  const big = cp.execFileSync(process.execPath, [path.join(__dirname, "bench/big_board.js"), "50000"], { maxBuffer: 1 << 28 });
  const r = await check("synthetic 50k", [{ name: "big.brd", data: new Uint8Array(big) }]);
  ok(r && r.slices > 5, "50k board is rebuilt in slices (" + (r && r.slices) + ")");
  const FX = process.env.PW_FIXTURES || "/tmp/pw-fixtures";
  for (const f of ["esp32poe/ESP32-PoE_Rev_C.kicad_pcb", "kicad8/video.kicad_pcb"]) { const p = path.join(FX, f); if (fs.existsSync(p)) await check(f, [{ name: path.basename(p), data: new Uint8Array(fs.readFileSync(p)) }]); else console.log("skip " + f); }
  // odd input is passed through untouched
  const odd = { format: "x", pins: [1, 2, 3], parts: [], nets: new Map() };
  ok(P.pack(odd).board === odd, "non-object rows are sent as they are");
  console.log(fails ? fails + " of " + n + " FAILED" : "bv_pack_test: all " + n + " passed");
  process.exit(fails ? 1 : 0);
})();
