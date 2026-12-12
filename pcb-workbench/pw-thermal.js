/* PCB Workbench M6: thermal image overlay. A thermal camera picture (ordinary JPEG/PNG) of one side of the
 * board is put under the drawing with the photo overlay and lined up by the user (pw-photo.js). This file
 * reads a relative heat level from each pixel's COLOUR, using the palette the user picks, finds the hottest
 * spots and lists the board parts under them.
 * What it does not know: the real temperature. The camera's own data is not read; a temperature is only shown
 * when the user types the scale printed on the image (lowest and highest °C), and is then an estimate from
 * the colour. Pixels whose colour is not on the palette (text, scale bar, crosshair) are left out.
 * Browser: window.PWThermal; Node: require(). */
(function (G) {
  "use strict";
  // palettes as colour stops from cold (0) to hot (1)
  const PAL = {
    iron: [[0, 0, 0], [32, 0, 96], [128, 0, 144], [200, 30, 100], [240, 80, 20], [255, 160, 0], [255, 230, 80], [255, 255, 255]],
    rainbow: [[0, 0, 128], [0, 0, 255], [0, 200, 255], [0, 255, 100], [200, 255, 0], [255, 200, 0], [255, 60, 0], [255, 0, 0]],
    white: [[0, 0, 0], [255, 255, 255]],
    black: [[255, 255, 255], [0, 0, 0]],
  };
  const PALETTES = Object.keys(PAL);
  // nearest point on the palette polyline: heat 0..1 and the colour distance (0..441)
  function heatOf(r, g, b, pal) {
    const P = PAL[pal] || PAL.iron; let best = Infinity, bt = 0;
    const segs = P.length - 1;
    for (let i = 0; i < segs; i++) {
      const A = P[i], B = P[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = dx * dx + dy * dy + dz * dz;
      let u = L ? ((r - A[0]) * dx + (g - A[1]) * dy + (b - A[2]) * dz) / L : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const ex = A[0] + u * dx - r, ey = A[1] + u * dy - g, ez = A[2] + u * dz - b, d = ex * ex + ey * ey + ez * ez;
      if (d < best) { best = d; bt = (i + u) / segs; }
    }
    return { heat: bt, dist: Math.sqrt(best) };
  }
  // heat grid from RGBA pixels (ImageData-like), sampled every `step` pixels; NaN where the colour is off-palette
  function heatMap(img, pal, opts) {
    opts = opts || {};
    const W = img.width, H = img.height, d = img.data;
    const step = Math.max(1, opts.step || Math.ceil(Math.max(W, H) / 256)), maxDist = opts.maxDist == null ? 60 : opts.maxDist;
    const w = Math.ceil(W / step), h = Math.ceil(H / step), heat = new Float32Array(w * h);
    let used = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((y * step) * W + x * step) * 4, q = heatOf(d[i], d[i + 1], d[i + 2], pal);
      if (q.dist <= maxDist) { heat[y * w + x] = q.heat; used++; } else heat[y * w + x] = NaN;
    }
    return { w, h, step, heat, used, total: w * h, palette: pal };
  }
  // hottest spots: local maxima of a median-filtered map, at or above the `top` share of pixels, kept apart
  function hotSpots(map, opts) {
    opts = opts || {};
    // most of the picture off the palette: wrong palette (or not a thermal image), so nothing is said
    const cover = map.total ? map.used / map.total : 0;
    if (cover < (opts.minCover == null ? 0.3 : opts.minCover)) return { spots: [], level: null, median: null, coldest: null, hottest: null, cover, offPalette: true };
    const { w, h } = map, max = opts.max || 5, top = opts.top || 0.03, sep = opts.sep || Math.max(3, Math.round(Math.max(w, h) / 20));
    // camera overlays (white text, scale bar, crosshair) are drawn sharp on top of a blurred thermal picture: a very
    // hot cell with a much colder cell within 2 cells is taken as overlay and left out with its neighbours
    const heat = map.heat.slice();
    if (opts.overlay !== false) {
      const mark = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = map.heat[y * w + x]; if (!(v >= 0.85)) continue;
        out: for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const u = map.heat[Y * w + X]; if (u === u && u <= v - 0.45) { mark[y * w + x] = 1; break out; } }
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mark[y * w + x]) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) heat[Y * w + X] = NaN; }
    }
    // median filter: thin lines (camera text, crosshair, scale ticks) drop out, real warm areas stay. 3x3 on
    // small maps, 5x5 when the map is 150 cells or more across (text strokes are then up to 2 cells wide)
    const rad = opts.radius || (Math.min(w, h) >= 150 ? 2 : 1), need = rad === 1 ? 5 : 13;
    const sm = new Float32Array(w * h), nb = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      nb.length = 0;
      for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const v = heat[Y * w + X]; if (v === v) nb.push(v); }
      if (nb.length < need) { sm[y * w + x] = NaN; continue; }
      nb.sort((a, b) => a - b); sm[y * w + x] = nb[nb.length >> 1];
    }
    const vals = []; for (const v of sm) if (v === v) vals.push(v);
    if (!vals.length) return { spots: [], level: null, median: null, coldest: null, hottest: null };
    vals.sort((a, b) => a - b);
    // a spot must stand out from the typical (median) level by `contrast`, so a flat image gives none
    // and, when one spot is much hotter, by a quarter of the way from the median to it (minor bumps are not listed)
    const median = vals[vals.length >> 1], contrast = Math.max(opts.contrast == null ? 0.05 : opts.contrast, 0.25 * (vals[vals.length - 1] - median));
    const level = Math.max(vals[Math.min(vals.length - 1, Math.floor(vals.length * (1 - top)))], median + contrast), cand = [];
    // only true local peaks (highest in their 5x5 neighbourhood), so the warm edge of one spot is not a second spot
    const peak = (x, y, v) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if ((i || j) && X >= 0 && Y >= 0 && X < w && Y < h && sm[Y * w + X] > v) return false; } return true; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = sm[y * w + x]; if (v === v && v >= level && peak(x, y, v)) cand.push([v, x, y]); }
    cand.sort((a, b) => b[0] - a[0]);
    const spots = [];
    for (const [v, x, y] of cand) {
      if (spots.some((s) => Math.abs(s.gx - x) < sep && Math.abs(s.gy - y) < sep)) continue;
      // size of the warm area around it (cells at or above the level, within the separation box)
      let area = 0; for (let j = -sep; j <= sep; j++) for (let i = -sep; i <= sep; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h && sm[Y * w + X] >= level) area++; }
      spots.push({ gx: x, gy: y, u: (x + 0.5) * map.step, v: (y + 0.5) * map.step, heat: v, area: area * map.step * map.step });
      if (spots.length >= max) break;
    }
    return { spots, level, median, coldest: vals[0], hottest: vals[vals.length - 1], cover };
  }
  // temperature only from the user's scale (lowest/highest °C printed on the image); otherwise null
  function tempOf(heat, scale) {
    if (!scale || !isFinite(scale.min) || !isFinite(scale.max) || scale.max <= scale.min) return null;
    return Math.round((scale.min + heat * (scale.max - scale.min)) * 10) / 10;
  }
  // board parts at a board point on one side: parts whose box contains it (smallest first), then the nearest
  // within `near` board units; each with its distance
  function partsAt(board, x, y, side, near) {
    const out = [];
    board.parts.forEach((p, i) => {
      if (!p.bb || (side && p.side !== side && p.side !== "O")) return;
      const dx = Math.max(p.bb[0] - x, 0, x - p.bb[2]), dy = Math.max(p.bb[1] - y, 0, y - p.bb[3]), d = Math.hypot(dx, dy);
      if (d <= (near || 0)) out.push({ i, name: p.name, d, inside: d === 0, area: (p.bb[2] - p.bb[0]) * (p.bb[3] - p.bb[1]) });
    });
    out.sort((a, b) => (b.inside - a.inside) || (a.inside ? a.area - b.area : a.d - b.d));
    return out;
  }
  const api = { PALETTES, heatOf, heatMap, hotSpots, tempOf, partsAt, _PAL: PAL };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWThermal = api;
})(typeof window !== "undefined" ? window : globalThis);
