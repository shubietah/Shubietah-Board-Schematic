/* PCB Workbench M6: BGA ball map. For a part whose pins sit on a regular grid, lays the balls out as rows and
 * columns with each ball's net. Ball names come from the board file when every pin is named like A1 / AB12
 * (JEDEC rows: letters without I O Q S X Z); otherwise the grid is worked out from the pin positions and the
 * rows/columns are only numbered (the datasheet ball names are not known then, and none are made up).
 * Browser: window.PWBga; Node: require(). */
(function (G) {
  "use strict";
  const JEDEC = "ABCDEFGHJKLMNPRTUVWY";
  // row label -> index (A=0 … Y=19, AA=20 … YY), or -1 when not a JEDEC row name
  function rowIndex(s) {
    if (!/^[A-Z]{1,2}$/.test(s)) return -1;
    if (s.length === 1) return JEDEC.indexOf(s);
    const a = JEDEC.indexOf(s[0]), b = JEDEC.indexOf(s[1]);
    return a < 0 || b < 0 ? -1 : JEDEC.length * (a + 1) + b;
  }
  function rowLabel(i) { return i < JEDEC.length ? JEDEC[i] : JEDEC[Math.floor(i / JEDEC.length) - 1] + JEDEC[i % JEDEC.length]; }
  const median = (a) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  // 1-D clustering of sorted values with a gap tolerance
  function clusters(vals, tol) {
    const s = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), out = [], of = new Array(vals.length);
    for (const [v, i] of s) { const c = out[out.length - 1]; if (c && v - c.last <= tol) { c.sum += v; c.n++; c.last = v; } else out.push({ sum: v, n: 1, last: v }); of[i] = out.length - 1; }
    return { centres: out.map((c) => c.sum / c.n), of };
  }
  // analyse one part. kind(net) -> "gnd" | "rail" | "nc" | "sig" (optional)
  function analyze(board, pi, kind, opts) {
    opts = opts || {};
    const p = board.parts[pi]; if (!p) return { ok: false, reason: "nopart" };
    const pins = p.pins.map((i) => ({ i, q: board.pins[i] }));
    if (pins.length < 16) return { ok: false, reason: "few" };
    if (pins.length > 6000) return { ok: false, reason: "many" };
    const K = kind || (() => "sig");
    const ballOf = (o) => ({ pin: o.i, num: String(o.q.num), net: o.q.net || "", kind: K(o.q.net || "") });
    // 1. names from the file (every pin like A1, AB12)
    const named = pins.map((o) => { const m = /^([A-Z]{1,2})(\d{1,3})$/.exec(String(o.q.num).trim().toUpperCase()); return m && rowIndex(m[1]) >= 0 && +m[2] > 0 ? { r: rowIndex(m[1]), c: +m[2] - 1 } : null; });
    if (named.every(Boolean)) {
      const R = Math.max(...named.map((x) => x.r)) + 1, C = Math.max(...named.map((x) => x.c)) + 1, seen = new Set();
      if (R * C <= 10000 && named.every((x) => !seen.has(x.r * C + x.c) && seen.add(x.r * C + x.c))) {
        const cells = new Array(R * C).fill(null); named.forEach((x, k) => { cells[x.r * C + x.c] = ballOf(pins[k]); });
        return finish({ names: "file", rows: R, cols: C, cells, rowLabels: Array.from({ length: R }, (_, i) => rowLabel(i)), colLabels: Array.from({ length: C }, (_, i) => String(i + 1)), pitch: pitchOf(pins) });
      }
    }
    // 2. grid from positions: turn by the main direction of neighbouring pins, then cluster x and y
    const pitch = pitchOf(pins); if (!(pitch > 0)) return { ok: false, reason: "grid" };
    const ang = median(pins.map((o) => { let best = Infinity, a = 0; for (const t of pins) { if (t === o) continue; const dx = t.q.x - o.q.x, dy = t.q.y - o.q.y, d = dx * dx + dy * dy; if (d > 0 && d < best) { best = d; a = Math.atan2(dy, dx); } } return ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); }));
    const turn = ang > Math.PI / 4 ? ang - Math.PI / 2 : ang, cs = Math.cos(-turn), sn = Math.sin(-turn);
    const U = pins.map((o) => o.q.x * cs - o.q.y * sn), V = pins.map((o) => o.q.x * sn + o.q.y * cs);
    const cx = clusters(U, pitch * 0.3), cy = clusters(V, pitch * 0.3);
    const C = cx.centres.length, R = cy.centres.length;
    if (R < 4 || C < 4 || R * C > 10000) return { ok: false, reason: "grid" };
    // columns and rows must sit on the pitch (allowing empty rows/columns between)
    const regular = (cen) => cen.every((v, k) => k === 0 || Math.abs((v - cen[k - 1]) / pitch - Math.round((v - cen[k - 1]) / pitch)) < 0.2);
    if (!regular(cx.centres) || !regular(cy.centres)) return { ok: false, reason: "grid" };
    // put the empty rows/columns back so the map keeps the real spacing
    const slots = (cen) => { const idx = [0]; for (let k = 1; k < cen.length; k++) idx.push(idx[k - 1] + Math.max(1, Math.round((cen[k] - cen[k - 1]) / pitch))); return idx; };
    const sx = slots(cx.centres), sy = slots(cy.centres), CC = sx[C - 1] + 1, RR = sy[R - 1] + 1;
    if (RR * CC > 10000) return { ok: false, reason: "grid" };
    // rows from the top of the drawing (larger y is up in board files), columns from the left (from the right when
    // mirrored: a bottom part as Boardview shows the bottom)
    const cells = new Array(RR * CC).fill(null); let clash = 0;
    pins.forEach((o, k) => { const r = RR - 1 - sy[cy.of[k]], c = opts.mirror ? CC - 1 - sx[cx.of[k]] : sx[cx.of[k]], j = r * CC + c; if (cells[j]) clash++; else cells[j] = ballOf(o); });
    if (clash > pins.length * 0.02) return { ok: false, reason: "grid" };
    if (pins.length / (RR * CC) < 0.25) return { ok: false, reason: "sparse" };
    return finish({ names: "position", rows: RR, cols: CC, cells, rowLabels: Array.from({ length: RR }, (_, i) => String(i + 1)), colLabels: Array.from({ length: CC }, (_, i) => String(i + 1)), pitch, mirror: !!opts.mirror, turned: Math.round(turn * 1800 / Math.PI) / 10, clash });
  }
  function pitchOf(pins) {
    const d = pins.map((o) => { let best = Infinity; for (const t of pins) { if (t === o) continue; const v = Math.hypot(t.q.x - o.q.x, t.q.y - o.q.y); if (v > 0 && v < best) best = v; } return best; }).filter(isFinite);
    return median(d);
  }
  function finish(m) {
    // a ball grid has balls inside the outer ring: parts with pins only round the edge (QFP, QFN, PLCC) or in
    // one or two rows (connectors) are not shown as ball maps
    if (m.rows < 4 || m.cols < 4) return { ok: false, reason: "grid" };
    // (a PLCC socket has two rings of pins, so on grids of 7 or more the balls must reach the third ring)
    const big = Math.min(m.rows, m.cols) >= 7, deep = big ? 2 : 1;
    let inner = 0, all = 0;
    m.cells.forEach((c, j) => { if (!c) return; all++; const r = Math.floor(j / m.cols), k = j % m.cols; if (Math.min(r, k, m.rows - 1 - r, m.cols - 1 - k) >= deep) inner++; });
    if (inner < (big ? Math.max(4, all * 0.1) : Math.max(2, all * 0.2))) return { ok: false, reason: "edge" };
    if (all / m.cells.length < 0.25) return { ok: false, reason: "sparse" };
    const counts = { gnd: 0, rail: 0, sig: 0, nc: 0, empty: 0 };
    m.cells.forEach((c) => { if (!c) counts.empty++; else counts[c.kind] = (counts[c.kind] || 0) + 1; });
    m.counts = counts; m.balls = m.cells.length - counts.empty; m.ok = true;
    return m;
  }
  const api = { analyze, rowIndex, rowLabel, JEDEC };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWBga = api;
})(typeof window !== "undefined" ? window : globalThis);
