/* PCB Workbench M6: board photo overlay, manual multi-point affine alignment.
 * Pairs are { p: [u, v] photo pixel, b: [x, y] board units }. fit() solves the least-squares affine
 * photo -> board (canvas matrix order [a, b, c, d, e, f]: x = a*u + c*v + e, y = b*u + d*v + f) and
 * gives each pair's residual in board units. 3 pairs always fit exactly, so the error is only
 * measured from 4 pairs on. Browser: window.PWPhoto; Node: require(). */
(function (G) {
  "use strict";
  function solve3(M, r) { // Cramer, 3x3
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(M); if (!isFinite(D) || Math.abs(D) < 1e-9) return null;
    return [0, 1, 2].map((k) => det(M.map((row, i) => row.map((v, j) => (j === k ? r[i] : v)))) / D);
  }
  // photo pixel spread is used to scale the singularity test, so a tiny photo does not look singular
  function fit(pairs) {
    if (!pairs || pairs.length < 3) return { ok: false, reason: "few", n: pairs ? pairs.length : 0 };
    const us = pairs.map((q) => q.p[0]), vs = pairs.map((q) => q.p[1]);
    const mu = us.reduce((a, b) => a + b, 0) / us.length, mv = vs.reduce((a, b) => a + b, 0) / vs.length;
    const sp = Math.max(1, Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs));
    // centred, normalised coordinates
    const P = pairs.map((q) => [(q.p[0] - mu) / sp, (q.p[1] - mv) / sp]);
    // collinear check: area of the spread (normalised); < 1 % of a unit square counts as a line
    let suu = 0, svv = 0, suv = 0; P.forEach(([u, v]) => { suu += u * u; svv += v * v; suv += u * v; });
    if (suu * svv - suv * suv < 1e-4 * P.length * P.length) return { ok: false, reason: "collinear", n: pairs.length };
    const N = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], rx = [0, 0, 0], ry = [0, 0, 0];
    P.forEach(([u, v], i) => {
      const row = [u, v, 1], x = pairs[i].b[0], y = pairs[i].b[1];
      for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) N[a][b] += row[a] * row[b]; rx[a] += row[a] * x; ry[a] += row[a] * y; }
    });
    const X = solve3(N, rx), Y = solve3(N, ry);
    if (!X || !Y) return { ok: false, reason: "collinear", n: pairs.length };
    // back to raw pixels: u' = (u - mu) / sp
    const a = X[0] / sp, c = X[1] / sp, e = X[2] - a * mu - c * mv;
    const b = Y[0] / sp, d = Y[1] / sp, f = Y[2] - b * mu - d * mv;
    const m = [a, b, c, d, e, f];
    if (Math.abs(a * d - b * c) < 1e-12) return { ok: false, reason: "collinear", n: pairs.length };
    const res = pairs.map((q) => { const x = a * q.p[0] + c * q.p[1] + e, y = b * q.p[0] + d * q.p[1] + f; return Math.hypot(x - q.b[0], y - q.b[1]); });
    const rms = Math.sqrt(res.reduce((s, r) => s + r * r, 0) / res.length);
    return { ok: true, m, residuals: res, rms, max: Math.max(...res), measured: pairs.length >= 4, n: pairs.length };
  }
  // first placement before any pairs: photo fitted into the board box, photo top at the board top
  // (board y grows upwards, photo v grows downwards)
  function initial(imgW, imgH, bb) {
    const bw = bb[2] - bb[0], bh = bb[3] - bb[1], s = Math.min(bw / imgW, bh / imgH) || 1;
    const ox = (bb[0] + bb[2]) / 2 - (imgW * s) / 2, oy = (bb[1] + bb[3]) / 2 + (imgH * s) / 2;
    return [s, 0, 0, -s, ox, oy];
  }
  function invert(m) { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
  function apply(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  const api = { fit, initial, invert, apply };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWPhoto = api;
})(typeof window !== "undefined" ? window : globalThis);
