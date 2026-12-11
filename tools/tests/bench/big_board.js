// Makes a synthetic Test_Link .brd with about N pins (default 50,000) for performance tests.
// node tools/tests/bench/big_board.js 50000 > /tmp/big.brd
"use strict";
const path = require("path");
require(path.join(__dirname, "../../../boardview/bv-demo.js"));
function bigModel(N) {
  const parts = [], pins = [], W = 12000, H = 8000;
  let s = 7; const R = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const nets = []; for (let i = 0; i < Math.max(50, N / 6); i++) nets.push("NET_" + i);
  const rails = ["GND", "GND", "GND", "PP3V3_S5", "PP5V_S5", "PP1V8_S3", "PPVCORE_CPU"];
  const add = (name, side, P) => { parts.push({ name, side, n: P.length }); P.forEach(p => pins.push({ x: Math.round(p[0]), y: Math.round(p[1]), net: p[2], part: parts.length })); };
  // a few BGAs (25% of pins), the rest 2-pin passives and SOICs
  let k = 0;
  const bgaPins = Math.floor(N * 0.25), perBga = 900; let nb = 0;
  while (k < bgaPins) { const cx = 1500 + (nb % 4) * 2800, cy = 1500 + Math.floor(nb / 4) * 2800, P = [];
    for (let r = 0; r < 30 && k < bgaPins; r++) for (let c = 0; c < 30 && k < bgaPins; c++, k++) P.push([cx + c * 40, cy + r * 40, (r + c) % 4 ? nets[(k * 7) % nets.length] : rails[k % rails.length]]);
    add("U" + (1000 + nb++), "T", P); }
  let n2 = 0;
  while (k < N) {
    const x = 200 + R() * (W - 400), y = 200 + R() * (H - 400), side = R() < 0.5 ? "T" : "B";
    if (R() < 0.1) { const P = []; for (let i = 0; i < 8; i++, k++) P.push([x + (i < 4 ? 0 : 220), y + (i % 4) * 50, R() < 0.3 ? rails[i % rails.length] : nets[Math.floor(R() * nets.length)]]); add("U" + (5000 + n2++), side, P); }
    else { const pre = ["R", "C", "L", "PR", "PC"][Math.floor(R() * 5)]; add(pre + (10000 + n2++), side, [[x, y, R() < 0.4 ? rails[Math.floor(R() * rails.length)] : nets[Math.floor(R() * nets.length)]], [x + 60, y, nets[Math.floor(R() * nets.length)]]]); k += 2; }
  }
  return { parts, pins, nails: [], outline: [[0, 0], [W, 0], [W, H], [0, H], [0, 0]] };
}
if (require.main === module) process.stdout.write(globalThis.BVDemo.brdText(bigModel(+process.argv[2] || 50000)));
module.exports = { bigModel };
