// PCB Workbench M6: thermal image overlay engine (pcb-workbench/pw-thermal.js). Synthetic images only
// (made here with known hot spots); no real camera data is read by the engine.  Run: node tools/tests/pw_thermal_test.js
"use strict";
const path = require("path");
const T = require(path.join(__dirname, "../../pcb-workbench/pw-thermal.js"));
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
// colour of a heat level on a palette (linear between stops), to paint test images
function colour(pal, h) { const P = T._PAL[pal], s = h * (P.length - 1), i = Math.min(P.length - 2, Math.floor(s)), u = s - i; return P[i].map((v, k) => Math.round(v + u * (P[i + 1][k] - v))); }
function image(W, H, pal, heatAt, extra) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = colour(pal, heatAt(x, y)), i = (y * W + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }
  if (extra) extra(data, W, H);
  return { width: W, height: H, data };
}
const blob = (cx, cy, r, h) => (x, y) => h * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r));
for (const pal of T.PALETTES) {
  // heat read back from the palette colours, in order
  let mono = true, prev = -1, maxErr = 0;
  for (let k = 0; k <= 20; k++) { const h = k / 20, c = colour(pal, h), q = T.heatOf(c[0], c[1], c[2], pal); maxErr = Math.max(maxErr, Math.abs(q.heat - h)); if (q.heat < prev - 1e-9) mono = false; prev = q.heat; }
  ok(mono && maxErr < 0.02, pal + ": palette colours read back in order (largest error " + maxErr.toFixed(3) + ")");
  const f1 = blob(150, 60, 10, 0.75), f2 = blob(50, 140, 14, 0.45);
  const img = image(240, 180, pal, (x, y) => Math.min(1, 0.15 + f1(x, y) + f2(x, y)));
  const map = T.heatMap(img, pal, { step: 2 }), hs = T.hotSpots(map, { max: 3, top: 0.05 });
  const s0 = hs.spots[0], s1 = hs.spots[1];
  ok(s0 && Math.hypot(s0.u - 150, s0.v - 60) < 6, pal + ": hottest spot found where it is (" + (s0 && [Math.round(s0.u), Math.round(s0.v)]) + ")");
  ok(s1 && Math.hypot(s1.u - 50, s1.v - 140) < 8 && s1.heat < s0.heat, pal + ": second spot found and cooler");
}
// off-palette pixels are left out (pure green on the iron palette)
{ const q = T.heatOf(0, 255, 0, "iron"); ok(q.dist > 60, "pure green is not on the iron palette (distance " + Math.round(q.dist) + ")"); }
{ const img = image(100, 100, "iron", () => 0.3, (d, W) => { for (let y = 10; y < 40; y++) for (let x = 10; x < 40; x++) { const i = (y * W + x) * 4; d[i] = 0; d[i + 1] = 255; d[i + 2] = 0; } });
  const map = T.heatMap(img, "iron", { step: 1 }); ok(map.used === 100 * 100 - 900, "green box left out of the heat map (" + map.used + " pixels used)"); }
// uniform image: no false hot spot above the rest
{ const img = image(80, 60, "iron", () => 0.4), hs = T.hotSpots(T.heatMap(img, "iron"), {}); ok(hs.spots.length === 0, "flat image: no hot spot reported (nothing stands out)"); }
// one-pixel white lines (camera text strokes, crosshair) on the Iron palette are not reported as hot spots
{ const f = blob(60, 60, 8, 0.6), img = image(200, 150, "iron", (x, y) => 0.2 + f(x, y), (d, W) => { for (const yy of [20]) for (let x = 120; x < 190; x++) { const i = (yy * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; } for (let y = 100; y < 140; y++) { const i = (y * W + 170) * 4; d[i] = d[i + 1] = d[i + 2] = 255; } });
  const hs = T.hotSpots(T.heatMap(img, "iron", { step: 1 }), {}); ok(hs.spots.length === 1 && Math.hypot(hs.spots[0].u - 60, hs.spots[0].v - 60) < 4, "white lines left out: only the real spot (" + hs.spots.length + ")"); }
// bold white camera text (3-pixel strokes) over a cold area is not a hot spot
{ const f = blob(50, 80, 9, 0.6), img = image(300, 200, "iron", (x, y) => 0.2 + f(x, y), (d, W) => {
    const box = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; } };
    for (let k = 0; k < 6; k++) { box(180 + k * 18, 10, 3, 22); box(180 + k * 18, 10, 12, 3); box(180 + k * 18, 20, 12, 3); } }); // "EEEEEE"
  const hs = T.hotSpots(T.heatMap(img, "iron", { step: 1 }), {}); ok(hs.spots.length === 1 && Math.hypot(hs.spots[0].u - 50, hs.spots[0].v - 80) < 4, "bold white text left out: only the real spot (" + hs.spots.map((q) => Math.round(q.u) + "," + Math.round(q.v)).join(" ") + ")"); }
// wrong palette: most pixels off the palette, so no spots at all
{ const f = blob(60, 60, 10, 0.7), img = image(160, 120, "iron", (x, y) => 0.2 + f(x, y)), hs = T.hotSpots(T.heatMap(img, "rainbow"), {});
  ok(hs.offPalette && hs.spots.length === 0 && hs.cover < 0.3, "Iron image read as Rainbow: off-palette (" + Math.round(hs.cover * 100) + " % on palette), no spots"); }
// temperatures only from the user's scale
ok(T.tempOf(0.5, null) === null && T.tempOf(0.5, { min: 30, max: 30 }) === null, "no scale (or a bad one): no temperature");
ok(T.tempOf(0.5, { min: 20, max: 80 }) === 50 && T.tempOf(1, { min: 20, max: 80 }) === 80, "scale 20-80 °C: middle level reads 50 °C");
// parts under a point
const board = { parts: [{ name: "U1", side: "T", bb: [0, 0, 100, 100] }, { name: "C1", side: "T", bb: [40, 40, 60, 60] }, { name: "R9", side: "B", bb: [40, 40, 60, 60] }, { name: "R2", side: "T", bb: [130, 0, 150, 20] }] };
{ const P = T.partsAt(board, 50, 50, "T", 40); ok(P[0].name === "C1" && P[1].name === "U1" && !P.some((x) => x.name === "R9"), "point on top: smallest part containing it first, bottom part left out"); }
{ const P = T.partsAt(board, 120, 10, "T", 40); ok(P.length === 2 && P.every((x) => !x.inside) && P[0].name === "R2", "point between parts: nearest first, marked as near"); }
console.log(fails ? fails + " of " + n + " FAILED" : "pw_thermal_test: all " + n + " passed");
process.exit(fails ? 1 : 0);
