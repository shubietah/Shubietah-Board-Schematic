// PCB Workbench M6: board photo alignment maths (pcb-workbench/pw-photo.js). Run: node tools/tests/pw_photo_test.js
"use strict";
const P = require("../../pcb-workbench/pw-photo.js");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const near = (a, b, e) => Math.abs(a - b) <= e;
// a known transform: rotate 30 deg, scale 2.5 mils/px, flip y (photo v down), shift
const th = Math.PI / 6, s = 2.5, T = [s * Math.cos(th), -s * Math.sin(th), s * Math.sin(th), -s * Math.cos(th), 1000, 4000];
const pts = [[100, 120], [1800, 200], [900, 1400], [300, 1100], [1500, 900], [60, 60]];
const pairs = pts.map((p) => ({ p, b: P.apply(T, p[0], p[1]) }));
ok(!P.fit(pairs.slice(0, 2)).ok && P.fit(pairs.slice(0, 2)).reason === "few", "fewer than 3 points: no alignment");
const f3 = P.fit(pairs.slice(0, 3));
ok(f3.ok && !f3.measured && f3.rms < 1e-6, "3 points fit exactly and say the error is not measured yet");
const f = P.fit(pairs);
ok(f.ok && f.measured && f.m.every((v, i) => near(v, T[i], 1e-6)), "6 exact points recover the transform");
// noisy clicks: +-4 px of error at 2.5 mils/px is about 10 mils; rms must show it, not hide it
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const noisy = pairs.map((q) => ({ p: [q.p[0] + rnd() * 8, q.p[1] + rnd() * 8], b: q.b }));
const g = P.fit(noisy);
ok(g.ok && g.rms > 1 && g.rms < 15 && g.residuals.length === 6, "noisy clicks: residual reported (" + g.rms.toFixed(2) + " mils rms)");
// one wrong pair stands out
const bad = pairs.map((q, i) => (i === 4 ? { p: [q.p[0] + 300, q.p[1]], b: q.b } : q));
const h = P.fit(bad);
ok(h.ok && h.residuals.indexOf(h.max) === 4, "a wrongly clicked point has the largest residual");
ok(P.fit([{ p: [0, 0], b: [0, 0] }, { p: [10, 10], b: [10, 10] }, { p: [20, 20], b: [20, 20] }]).reason === "collinear", "points on one line are refused (collinear)");
// mirrored photo (bottom side seen from below) is still an affine: fitted, not refused
const M = [-2, 0, 0, -2, 5000, 3000], mp = pts.map((p) => ({ p, b: P.apply(M, p[0], p[1]) }));
ok(P.fit(mp).ok && P.fit(mp).m.every((v, i) => near(v, M[i], 1e-6)), "mirrored photo fitted");
const I = P.initial(2000, 1000, [0, 0, 4000, 4000]);
const tl = P.apply(I, 0, 0), br = P.apply(I, 2000, 1000);
ok(near(tl[0], 0, 1e-9) && near(br[0], 4000, 1e-9) && tl[1] > br[1] && near((tl[1] + br[1]) / 2, 2000, 1e-9), "first placement: photo fits the board box, top at the top");
const iv = P.invert(T), back = P.apply(iv, ...P.apply(T, 321, 654));
ok(near(back[0], 321, 1e-6) && near(back[1], 654, 1e-6), "invert");
console.log(fails ? fails + " FAILED" : "pw_photo_test: all passed");
process.exit(fails ? 1 : 0);
