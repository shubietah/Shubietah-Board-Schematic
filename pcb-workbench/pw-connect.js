/* Shubietah PCB Workbench: electrical connectivity from schematic vector geometry.
   Input: geometry of one page (pw-vector.js) and the page's text items (same
   units, from SRParse.itemFromPdfjs).  Output: nets (groups of wire segments),
   the labels on them, the pin contacts where wires end at a symbol, and the
   evidence for every join, so nothing is a silent guess.

   Rules (stated so a reviewer can check them):
   - Only straight, axis-aligned, open strokes can be wires. Closed outlines
     (symbol bodies), curves (arcs, coils, circles) and diagonal strokes
     (transistor/diode graphics) never carry a connection.
   - Strokes that lie completely inside a text box are lettering, not wires.
   - Two wire ends that meet join ("end").  A wire end that lands on the middle
     of another wire joins it ("T-junction", conventional, slightly lower
     confidence).  Two wires that cross join ONLY if a junction dot is drawn
     on the crossing ("dot"); a bare crossing is recorded as "crossing, not
     connected".
   - A wire end that touches a symbol outline or ends with nothing else there
     is a pin contact.  It is given to a part only when one part reference is
     clearly the closest; otherwise the contact is listed as ambiguous.
   - A net name comes only from a label printed on that net. Two different
     names on one net are reported as a conflict, not merged silently.
   Browser: window.PWConnect.  Node: require(). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PWConnect = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- small spatial grid ---------- */
  function Grid(cell) { this.c = cell; this.m = new Map(); }
  Grid.prototype.key = function (i, j) { return i * 73856093 ^ j * 19349663; };
  Grid.prototype.addBox = function (x0, y0, x1, y1, v) {
    const c = this.c, i0 = Math.floor(x0 / c), i1 = Math.floor(x1 / c), j0 = Math.floor(y0 / c), j1 = Math.floor(y1 / c);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4000) { (this.big = this.big || []).push(v); return; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.key(i, j); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(v); }
  };
  Grid.prototype.query = function (x0, y0, x1, y1, out) {
    const c = this.c, i0 = Math.floor(x0 / c), i1 = Math.floor(x1 / c), j0 = Math.floor(y0 / c), j1 = Math.floor(y1 / c);
    const seen = out || new Set();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.m.get(this.key(i, j)); if (a) for (const v of a) seen.add(v); }
    if (this.big) for (const v of this.big) seen.add(v);
    return seen;
  };
  /* ---------- union find ---------- */
  function UF(n) { this.p = new Int32Array(n); for (let i = 0; i < n; i++) this.p[i] = i; }
  UF.prototype.find = function (x) { const p = this.p; while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
  UF.prototype.union = function (a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.p[a] = b; return a !== b; };

  function segCross(a, b) {
    const d = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const A = [a.x1, a.y1], B = [a.x2, a.y2], Cc = [b.x1, b.y1], Dd = [b.x2, b.y2];
    return d(A, B, Cc) * d(A, B, Dd) < 0 && d(Cc, Dd, A) * d(Cc, Dd, B) < 0;
  }
  const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  // distance from point to segment, and the parameter t along it
  function ptSeg(px, py, s) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy || 1e-12;
    let t = ((px - s.x1) * dx + (py - s.y1) * dy) / L2; t = Math.max(0, Math.min(1, t));
    const x = s.x1 + t * dx, y = s.y1 + t * dy;
    return { d: Math.hypot(px - x, py - y), t, len: Math.sqrt(L2) };
  }

  /* text helpers: which words can be a net label, a pin number, a part reference */
  // flags that CAD tools draw like power symbols but that are not net names
  const NOT_NET = /^(PWR_FLAG|PWR-FLAG|NC|NO_CONNECT|DNP|DNI)$/i;
  const NUMERIC_PIN = /^([A-Z]{0,2}\d{1,3})$/;

  /* Main entry.
     geom: {segments, dots, shapes} for one page; items: text items of the page
     [{s,x,y,w,h,vertical}]; refs: part references found on the page
     [{ref, x,y,w,h}] (from SRParse); opts.isNetLabel(word) -> bool. */
  // What kind of page this is, before any wire reading. Wires are only read from pages that
  // carry a real text layer: on a page whose lettering is drawn as outlines (or a scan) the
  // references and labels cannot be read, and the strokes of the letters would swamp the wires.
  const MAX_SEGMENTS = 400000;
  function classify(geom, items) {
    const segs = (geom && geom.segments) ? geom.segments.length : 0;
    const words = (items || []).filter((it) => String(it.s || "").trim()).length;
    if (!segs && !words) return { kind: "image", segments: segs, words, reason: "no vector drawing and no text layer (scanned or image page): use OCR; wires are not read" };
    if (words < 20 && segs > 2000) return { kind: "outlined", segments: segs, words, reason: "text is drawn as outlines (no text layer): references and labels cannot be read, so wires are not read" };
    if (segs > MAX_SEGMENTS) return { kind: "too-complex", segments: segs, words, reason: "more than " + MAX_SEGMENTS + " drawn segments on one page: wire reading skipped to keep the browser responsive" };
    if (!segs) return { kind: "text-only", segments: 0, words, reason: "no drawn lines on this page" };
    return { kind: "vector", segments: segs, words, reason: "" };
  }
  function emptyResult(page) {
    return { page, tol: 0, wires: [], wireNet: new Int32Array(0), groups: [], nets: [], contacts: [], ports: [], crossings: [], dots: 0, joins: {}, removed: {}, clusters: [],
      stats: { skipped: page.kind, symbols: 0, symbolsWithRef: 0, wires: 0, nets: 0, named: 0, contacts: 0, ports: 0, assigned: 0, withPin: 0, joinedByName: 0, conflicts: 0 } };
  }
  function connect(geom, items, refs, opts) {
    opts = opts || {};
    geom = geom || {};
    const page = classify(geom, items);
    if (page.kind !== "vector" && !opts.force) return emptyResult(page);
    const segsIn = geom.segments || [], dots = geom.dots || [], shapes = geom.shapes || [];
    const widths = segsIn.map((s) => s.w).filter((w) => w > 0);
    const wMed = median(widths) || 0.5;
    const tol = opts.tol || Math.max(0.35, wMed * 1.25);
    const axisEps = Math.max(0.05, tol * 0.2);
    const ev = { textInside: 0, diagonal: 0, curveOrClosed: 0 };

    // 1. text boxes (for lettering removal and labels)
    const words = [];
    for (const it of items || []) {
      const parts = String(it.s || "").split(/\s+/).filter(Boolean);
      if (parts.length !== 1 || !(it.w > 0) || !(it.h > 0)) { if (it.w > 0 && it.h > 0) words.push({ s: String(it.s).trim(), x: it.x, y: it.y, w: it.w, h: it.h, v: !!it.vertical, multi: true }); continue; }
      words.push({ s: parts[0], x: it.x, y: it.y, w: it.w, h: it.h, v: !!it.vertical });
    }
    const tgrid = new Grid(20);
    words.forEach((t, i) => tgrid.addBox(t.x, t.y, t.x + t.w, t.y + t.h, i));
    const insideText = (s) => {
      const x0 = Math.min(s.x1, s.x2), x1 = Math.max(s.x1, s.x2), y0 = Math.min(s.y1, s.y2), y1 = Math.max(s.y1, s.y2);
      for (const i of tgrid.query(x0, y0, x1, y1)) {
        const t = words[i], fs = t.v ? t.w : t.h, m = (opts.textMargin != null ? opts.textMargin : 0.12) * fs;
        if (x0 >= t.x - m && x1 <= t.x + t.w + m && y0 >= t.y - m && y1 <= t.y + t.h + m) return true;
      }
      return false;
    };

    // 2. candidate wires
    const wires = [], graphic = [];
    const fsAll = median(words.map((t) => (t.v ? t.w : t.h))) || 6;
    // shortest wire piece: shorter strokes are lettering or arc pieces (curves drawn as many tiny lines)
    const minLen = opts.minLen || Math.max(3 * tol, 0.3 * fsAll);
    ev.short = 0;
    for (const s of segsIn) {
      const ax = Math.abs(s.x1 - s.x2) <= axisEps, ay = Math.abs(s.y1 - s.y2) <= axisEps;
      if (s.shape >= 0 || s.curve) { ev.curveOrClosed++; if (!insideText(s)) graphic.push(Object.assign({ body: 1 }, s)); continue; }
      if (!ax && !ay) { ev.diagonal++; if (!insideText(s)) graphic.push(Object.assign({ body: 1 }, s)); continue; }
      if (Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < minLen) { ev.short++; if (!insideText(s)) graphic.push(Object.assign({ body: 1 }, s)); continue; }
      if (insideText(s)) { ev.textInside++; continue; }
      // snap to the axis so tiny float differences do not matter
      const w = ax ? { x1: (s.x1 + s.x2) / 2, x2: (s.x1 + s.x2) / 2, y1: Math.min(s.y1, s.y2), y2: Math.max(s.y1, s.y2), h: false }
        : { y1: (s.y1 + s.y2) / 2, y2: (s.y1 + s.y2) / 2, x1: Math.min(s.x1, s.x2), x2: Math.max(s.x1, s.x2), h: true };
      w.w = s.w; w.poly = s.poly;
      wires.push(w);
    }
    // merge exact duplicates (some PDFs draw a wire twice)
    const seen = new Set(), W0 = [];
    for (const w of wires) { const k = [w.x1, w.y1, w.x2, w.y2].map((v) => Math.round(v * 20)).join(","); if (!seen.has(k)) { seen.add(k); W0.push(w); } }
    // capacitor plates: two short parallel strokes facing each other, each with a lead that
    // ends at its middle. They are part of the symbol, not wires (else C1's two sides would
    // look like wires that stop in mid-air).
    const plateMax = 3 * fsAll, plateGap = 1.6 * fsAll;
    const pg0 = new Grid(Math.max(8, plateMax)); W0.forEach((w, i) => pg0.addBox(w.x1 - plateGap, w.y1 - plateGap, w.x2 + plateGap, w.y2 + plateGap, i));
    const isPlate = new Uint8Array(W0.length);
    const len = (w) => (w.h ? w.x2 - w.x1 : w.y2 - w.y1);
    const leadAtMiddle = (p) => { // a perpendicular stroke ending at p's middle
      const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2;
      for (const j of pg0.query(mx - tol, my - tol, mx + tol, my + tol)) { const q = W0[j]; if (q.h === p.h) continue; if (Math.hypot(q.x1 - mx, q.y1 - my) <= tol || Math.hypot(q.x2 - mx, q.y2 - my) <= tol) return true; }
      return false;
    };
    W0.forEach((p, i) => {
      const L = len(p); if (L > plateMax || L < 0.4 * fsAll) return;
      for (const j of pg0.query(p.x1 - plateGap, p.y1 - plateGap, p.x2 + plateGap, p.y2 + plateGap)) {
        if (j === i) continue; const q = W0[j]; if (q.h !== p.h) continue;
        const Lq = len(q); if (Math.abs(Lq - L) > 0.35 * L) continue;
        const gap = p.h ? Math.abs(q.y1 - p.y1) : Math.abs(q.x1 - p.x1); if (gap < 0.1 * fsAll || gap > plateGap) continue;
        const ov = p.h ? Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) : Math.min(p.y2, q.y2) - Math.max(p.y1, q.y1);
        if (ov < 0.7 * Math.min(L, Lq)) continue;
        if (leadAtMiddle(p) && leadAtMiddle(q)) { isPlate[i] = 1; isPlate[j] = 1; }
      }
    });
    // symbol boxes drawn as four separate strokes (some CAD tools draw module/connector bodies
    // this way): four axis-aligned strokes meeting corner to corner around words or drawings.
    // They are outlines, not a ring of wire (else every pin wire ending on the box would join).
    const ekey = (x, y) => Math.round(x / tol) + ":" + Math.round(y / tol);
    const endsAt = new Map();
    const addEnd = (x, y, i) => { for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const k = (Math.round(x / tol) + dx) + ":" + (Math.round(y / tol) + dy); let a = endsAt.get(k); if (!a) endsAt.set(k, a = []); a.push(i); } };
    W0.forEach((w, i) => { if (!isPlate[i]) { addEnd(w.x1, w.y1, i); addEnd(w.x2, w.y2, i); } });
    const at = (x, y) => endsAt.get(ekey(x, y)) || [];
    const near = (a, b) => Math.abs(a - b) <= 1.5 * tol;
    const minBox = 2 * fsAll;
    W0.forEach((top, i) => {
      if (isPlate[i] || !top.h || len(top) < minBox) return;
      const L = at(top.x1, top.y1).find((j) => !W0[j].h && near(W0[j].x1, top.x1) && near(W0[j].y1, top.y1) && len(W0[j]) >= minBox);
      const Rr = at(top.x2, top.y1).find((j) => !W0[j].h && near(W0[j].x1, top.x2) && near(W0[j].y1, top.y1) && near(len(W0[j]), L != null ? len(W0[L]) : -1));
      if (L == null || Rr == null) return;
      const yb = W0[L].y2, B = at(top.x1, yb).find((j) => W0[j].h && near(W0[j].x1, top.x1) && near(W0[j].x2, top.x2) && near(W0[j].y1, yb));
      if (B == null) return;
      // something must be drawn or written inside (a real wire loop is empty)
      const bx = [top.x1, top.y1, top.x2, yb];
      let inside = 0; for (const k of tgrid.query(bx[0], bx[1], bx[2], bx[3])) { const t = words[k]; if (t.x > bx[0] && t.x + t.w < bx[2] && t.y > bx[1] && t.y + t.h < bx[3]) { inside++; break; } }
      if (!inside) return;
      for (const j of [i, L, Rr, B]) { if (!isPlate[j]) { isPlate[j] = 2; } }
    });
    const W = [];
    W0.forEach((w, i) => { if (isPlate[i] === 2) { ev.boxEdges = (ev.boxEdges || 0) + 1; graphic.push({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, w: w.w, shape: -1, body: 1 }); return; }
      if (isPlate[i]) { ev.plates = (ev.plates || 0) + 1; graphic.push({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, w: w.w, shape: -1, body: 1, plate: 1 }); } else W.push(w); });
    const n = W.length;
    const grid = new Grid(Math.max(8, tol * 20));
    W.forEach((w, i) => grid.addBox(w.x1 - tol, w.y1 - tol, w.x2 + tol, w.y2 + tol, i));
    const dgrid = new Grid(10); dots.forEach((d, i) => dgrid.addBox(d.x - d.r, d.y - d.r, d.x + d.r, d.y + d.r, i));
    const dotNear = (x, y) => { for (const i of dgrid.query(x - tol, y - tol, x + tol, y + tol)) if (Math.hypot(dots[i].x - x, dots[i].y - y) <= dots[i].r + tol) return i; return -1; };

    // 3. joins
    const uf = new UF(n);
    const joins = { end: 0, tee: 0, dot: 0, crossingNoDot: 0 };
    const crossings = [];
    const endDeg = new Map(); // "i:0|1" -> number of other wires at that end
    const bump = (i, e) => { const k = i + ":" + e; endDeg.set(k, (endDeg.get(k) || 0) + 1); };
    for (let i = 0; i < n; i++) {
      const a = W[i];
      for (const j of grid.query(a.x1 - tol, a.y1 - tol, a.x2 + tol, a.y2 + tol)) {
        if (j <= i) continue;
        const b = W[j];
        // ends of a against b and ends of b against a
        let joined = false;
        const ends = [[a, i, b, j], [b, j, a, i]];
        for (const [p, pi, q, qi] of ends) {
          for (let e = 0; e < 2; e++) {
            const px = e ? p.x2 : p.x1, py = e ? p.y2 : p.y1;
            const r = ptSeg(px, py, q);
            if (r.d > tol) continue;
            const atEnd = r.t * r.len <= tol || (1 - r.t) * r.len <= tol;
            if (atEnd) { joins.end += uf.union(pi, qi) ? 1 : 0; bump(pi, e); joined = true; }
            else { joins.tee += uf.union(pi, qi) ? 1 : 0; bump(pi, e); joined = true; if (dotNear(px, py) < 0) (p.tees = p.tees || []).push([px, py]); }
          }
        }
        if (joined) continue;
        // perpendicular crossing in the middles
        if (a.h !== b.h) {
          const H = a.h ? a : b, V = a.h ? b : a;
          if (V.x1 > H.x1 + tol && V.x1 < H.x2 - tol && H.y1 > V.y1 + tol && H.y1 < V.y2 - tol) {
            if (dotNear(V.x1, H.y1) >= 0) { joins.dot += uf.union(i, j) ? 1 : 0; }
            else { joins.crossingNoDot++; if (crossings.length < 5000) crossings.push([V.x1, H.y1]); }
          }
        }
      }
    }
    // collinear overlapping wires (drawn in pieces) join too
    // (covered by the end test when pieces touch; overlaps inside each other count as T)

    // 4. nets
    const roots = new Map(); const netOf = new Int32Array(n);
    for (let i = 0; i < n; i++) { const r = uf.find(i); if (!roots.has(r)) roots.set(r, roots.size); netOf[i] = roots.get(r); }
    let nets = Array.from({ length: roots.size }, (_, k) => ({ id: k, segs: [], labels: [], contacts: [], bbox: [Infinity, Infinity, -Infinity, -Infinity], length: 0 }));
    W.forEach((w, i) => { const N = nets[netOf[i]]; N.segs.push(i); N.length += Math.hypot(w.x2 - w.x1, w.y2 - w.y1); N.bbox[0] = Math.min(N.bbox[0], w.x1); N.bbox[1] = Math.min(N.bbox[1], w.y1); N.bbox[2] = Math.max(N.bbox[2], w.x2); N.bbox[3] = Math.max(N.bbox[3], w.y2); });

    // 6. symbols: graphic strokes (outlines, curves, diagonals, short strokes) that touch
    //    each other form one symbol drawing. Each drawing is given to the part reference
    //    printed closest to it (one reference per drawing, closest pairs first).
    const G = graphic.length, guf = new UF(G + shapes.length);
    const ggrid = new Grid(Math.max(8, tol * 20));
    graphic.forEach((g, i) => ggrid.addBox(Math.min(g.x1, g.x2) - tol, Math.min(g.y1, g.y2) - tol, Math.max(g.x1, g.x2) + tol, Math.max(g.y1, g.y2) + tol, i));
    const segTouch = (a, b) => ptSeg(a.x1, a.y1, b).d <= tol || ptSeg(a.x2, a.y2, b).d <= tol || ptSeg(b.x1, b.y1, a).d <= tol || ptSeg(b.x2, b.y2, a).d <= tol || segCross(a, b);
    for (let i = 0; i < G; i++) {
      const a = graphic[i];
      if (!a.body) continue; // lettering-like strokes never join two symbols together
      if (a.shape >= 0) guf.union(i, G + a.shape);
      for (const j of ggrid.query(Math.min(a.x1, a.x2) - tol, Math.min(a.y1, a.y2) - tol, Math.max(a.x1, a.x2) + tol, Math.max(a.y1, a.y2) + tol)) if (j !== i && graphic[j].body && segTouch(a, graphic[j])) guf.union(i, j);
    }
    const cl = new Map(); // root -> {bbox, n}
    const grow = (r, x0, y0, x1, y1) => { let c = cl.get(r); if (!c) cl.set(r, c = { bbox: [x0, y0, x1, y1], n: 0 }); c.bbox[0] = Math.min(c.bbox[0], x0); c.bbox[1] = Math.min(c.bbox[1], y0); c.bbox[2] = Math.max(c.bbox[2], x1); c.bbox[3] = Math.max(c.bbox[3], y1); c.n++; };
    graphic.forEach((g, i) => { if (g.body) grow(guf.find(i), Math.min(g.x1, g.x2), Math.min(g.y1, g.y2), Math.max(g.x1, g.x2), Math.max(g.y1, g.y2)); });
    const fsMed = fsAll;
    const clusters = [...cl.entries()].filter(([, c]) => c.n >= 2 || (c.bbox[2] - c.bbox[0]) + (c.bbox[3] - c.bbox[1]) > fsMed).map(([r, c]) => ({ root: r, bbox: c.bbox, n: c.n, ref: -1 }));
    // drawn lettering (text plotted as strokes) forms clusters that sit on a text box: not symbols
    const overlapText = (b) => {
      const area = Math.max(1e-6, (b[2] - b[0]) * (b[3] - b[1]));
      let best = 0;
      for (const i of tgrid.query(b[0], b[1], b[2], b[3])) {
        const t = words[i], fs = t.v ? t.w : t.h, m = 0.25 * fs;
        const ox = Math.min(b[2], t.x + t.w + m) - Math.max(b[0], t.x - m), oy = Math.min(b[3], t.y + t.h + m) - Math.max(b[1], t.y - m);
        if (ox > 0 && oy > 0) best = Math.max(best, (ox * oy) / area);
      }
      return best;
    };
    const hasShape = new Set(); graphic.forEach((g, i) => { if (g.shape >= 0) hasShape.add(guf.find(i)); });
    for (const c of clusters) c.text = !hasShape.has(c.root) && overlapText(c.bbox) > 0.85;
    // the sheet frame / title block is one huge outline: never a part symbol
    const PW = geom.width || 1e9, PH = geom.height || 1e9;
    for (const c of clusters) if ((c.bbox[2] - c.bbox[0]) > 0.35 * PW || (c.bbox[3] - c.bbox[1]) > 0.35 * PH) c.frame = true;
    const clusterOf = new Map(); clusters.forEach((c, k) => clusterOf.set(c.root, k));
    const boxDist = (b, c) => Math.hypot(Math.max(0, b[0] - c[2], c[0] - b[2]), Math.max(0, b[1] - c[3], c[1] - b[3]));
    const rbox = (r) => [r.x, r.y, r.x + r.w, r.y + r.h];
    const R = refs || [];
    const cgrid = new Grid(40); clusters.forEach((c, k) => cgrid.addBox(c.bbox[0], c.bbox[1], c.bbox[2], c.bbox[3], k));
    const pairs = [];
    R.forEach((r, ri) => {
      const lim = 6 * (r.vertical ? r.w : r.h || fsMed), b = rbox(r);
      const ra = Math.max(1e-6, r.w * r.h);
      for (const k of cgrid.query(b[0] - lim, b[1] - lim, b[2] + lim, b[3] + lim)) {
        const c = clusters[k]; if (c.text || c.frame) continue;
        let d = boxDist(b, c.bbox); if (d > lim) continue;
        // a "reference" printed INSIDE a large symbol body is usually a pin name (XTAL2, LED1 ...
        // inside an IC): it may only take that body if no reference outside it wants it
        const cb = c.bbox, inside = b[0] > cb[0] && b[2] < cb[2] && b[1] > cb[1] && b[3] < cb[3];
        if (inside && (cb[2] - cb[0]) * (cb[3] - cb[1]) > 12 * ra) d = lim + 1;
        pairs.push([d, ri, k]);
      }
    });
    pairs.sort((a, b) => a[0] - b[0]);
    const refTaken = new Set();
    for (const [d, ri, k] of pairs) { if (refTaken.has(ri) || clusters[k].ref >= 0) continue; clusters[k].ref = ri; clusters[k].refDist = d; refTaken.add(ri); }

    // 5. labels: a word printed on (or at the end of) a wire names that wire's net
    const isLabel = opts.isNetLabel || ((s) => /^[A-Z+\-_/#0-9.]{2,40}$/i.test(s) && /[A-Z]/i.test(s));
    const usedWord = new Set();
    words.forEach((t, wi) => {
      if (t.multi || !isLabel(t.s) || NOT_NET.test(t.s)) return;
      const fs = t.v ? t.w : t.h;
      // words inside a part's symbol outline are pin names, not net labels
      const cx0 = t.x + t.w / 2, cy0 = t.y + t.h / 2;
      //   (also inside an outline with no reference found: a body much larger than the word is a
      //   symbol, while a global-label outline hugs its text)
      const wa = Math.max(1e-6, t.w * t.h);
      for (const k of cgrid.query(cx0, cy0, cx0, cy0)) {
        const b = clusters[k].bbox, c = clusters[k];
        if (c.frame || c.text || !(cx0 > b[0] && cx0 < b[2] && cy0 > b[1] && cy0 < b[3])) continue;
        if (c.ref >= 0 || (hasShape.has(c.root) && (b[2] - b[0]) * (b[3] - b[1]) > 6 * wa)) return;
      }
      let best = -1, bd = Infinity;
      for (const i of grid.query(t.x - fs, t.y - fs, t.x + t.w + fs, t.y + t.h + fs)) {
        const w = W[i];
        let d;
        if (!t.v && w.h) { // horizontal text sitting on a horizontal wire: baseline (bottom) close to the wire, overlapping in x
          const ov = Math.min(w.x2, t.x + t.w) - Math.max(w.x1, t.x);
          d = ov > -0.3 * fs ? Math.abs(t.y + t.h - w.y1) : Infinity;
          if (d > 0.45 * fs) d = Infinity;
        } else if (t.v && !w.h) {
          const ov = Math.min(w.y2, t.y + t.h) - Math.max(w.y1, t.y);
          d = ov > -0.3 * fs ? Math.min(Math.abs(t.x + t.w - w.x1), Math.abs(t.x - w.x1)) : Infinity;
          if (d > 0.45 * fs) d = Infinity;
        } else d = Infinity;
        // label at a wire end (power symbols, global labels with an outline)
        const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
        for (const [ex, ey] of [[w.x1, w.y1], [w.x2, w.y2]]) {
          const dx = Math.max(0, t.x - ex, ex - (t.x + t.w)), dy = Math.max(0, t.y - ey, ey - (t.y + t.h));
          const de = Math.hypot(dx, dy);
          if (de <= 0.6 * fs && de + 0.5 * fs < d) d = de + 0.5 * fs;
        }
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) { nets[netOf[best]].labels.push({ kind: "label", name: t.s, x: t.x, y: t.y, w: t.w, h: t.h, dist: bd / fs }); usedWord.add(wi); }
    });

    // 7. pin contacts: a wire end with no other wire there that touches a symbol drawing.
    const contacts = [];
    const touchCluster = (x, y) => {
      let best = -1, bd = Infinity;
      for (const gi of ggrid.query(x - tol, y - tol, x + tol, y + tol)) { if (!graphic[gi].body) continue; const d = ptSeg(x, y, graphic[gi]).d; if (d <= tol && d < bd) { bd = d; best = gi; } }
      return best < 0 ? -1 : (clusterOf.has(guf.find(best)) ? clusterOf.get(guf.find(best)) : -1);
    };
    for (let i = 0; i < n; i++) for (let e = 0; e < 2; e++) {
      if (endDeg.get(i + ":" + e)) continue;
      const w = W[i], x = e ? w.x2 : w.x1, y = e ? w.y2 : w.y1;
      const k = touchCluster(x, y);
      if (k < 0) continue; // loose end: label, off-page connector or open wire (not a pin)
      const c = { net: netOf[i], seg: i, end: e, x, y, horizontal: w.h, cluster: k, ref: null, pin: null, how: "", conf: 0 };
      const cr = clusters[k];
      if (cr.ref >= 0) { c.ref = R[cr.ref].ref; c.how = "wire ends on the symbol drawn next to " + c.ref; c.conf = 0.8; }
      else c.how = "wire ends on a symbol with no part reference next to it";
      contacts.push(c);
    }
    // 8. pin number: short word printed beside the pin line, near this pin (not a part reference)
    const refWords = new Set(R.map((r) => r.ref));
    for (const c of contacts) {
      if (!c.ref) continue;
      const w = W[c.seg], L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), lim = Math.max(L, fsMed * 2);
      let best = null, bd = Infinity, second = Infinity;
      for (const wi of tgrid.query(c.x - lim, c.y - lim, c.x + lim, c.y + lim)) {
        const t = words[wi]; if (t.multi || usedWord.has(wi) || !NUMERIC_PIN.test(t.s) || refWords.has(t.s)) continue;
        const tx = t.x + t.w / 2, ty = t.y + t.h / 2, r = ptSeg(tx, ty, w), fs = t.v ? t.w : t.h;
        if (r.d > 1.1 * fs || r.t <= 0 || r.t >= 1) continue; // beside the pin line, within its length
        const d = r.d; if (d < bd) { second = bd; bd = d; best = t.s; } else if (d < second) second = d;
      }
      if (best != null && (second === Infinity || second > bd + 0.2 * fsMed)) { c.pin = best; c.pinHow = "number beside the pin line"; continue; }
      // CAD convention (KiCad, Altium, OrCAD): the pin number is printed just ABOVE a horizontal
      // pin line, or just LEFT of a vertical one, over the middle of the line. A number below the
      // line belongs to the next pin. Only one candidate may be in that band.
      const cands = [];
      for (const wi of tgrid.query(Math.min(w.x1, w.x2) - fsMed, Math.min(w.y1, w.y2) - 2 * fsMed, Math.max(w.x1, w.x2) + fsMed, Math.max(w.y1, w.y2) + fsMed)) {
        const t = words[wi]; if (t.multi || usedWord.has(wi) || !NUMERIC_PIN.test(t.s) || refWords.has(t.s)) continue;
        const fs = t.v ? t.w : t.h, cx = t.x + t.w / 2, cy = t.y + t.h / 2;
        if (w.h && !t.v) {
          if (cx <= Math.min(w.x1, w.x2) || cx >= Math.max(w.x1, w.x2)) continue;
          const gap = w.y1 - (t.y + t.h); if (gap >= -0.3 * fs && gap <= 0.7 * fs) cands.push(t.s);
        } else if (!w.h && t.v) {
          if (cy <= Math.min(w.y1, w.y2) || cy >= Math.max(w.y1, w.y2)) continue;
          const gap = w.x1 - (t.x + t.w); if (gap >= -0.3 * fs && gap <= 0.7 * fs) cands.push(t.s);
        }
      }
      if (cands.length === 1) { c.pin = cands[0]; c.pinHow = "number above/left of the pin line (CAD convention)"; }
    }
    // 9. power / ground symbols: a wire ending on a symbol that has no part reference but a
    //    name printed right next to it (GND, +3V3, VBUS ...) gives that name to the net.
    // only power / ground style names are accepted on a reference-less symbol (a value such as
    // "P-MOS" printed next to a transistor is not a power port).
    const isPower = opts.isPowerName || ((s) => /^(\+|-)?[0-9.]+V[0-9A-Z_.]*$|^\+[A-Z0-9_.]{2,}$|^(GND|AGND|DGND|PGND|VSS|VCC|VDD|VBUS|VBAT|VIN)[A-Z0-9_]*$/i.test(s));
    const pins = [];
    for (const c of contacts) {
      if (c.ref) { pins.push(c); continue; }
      const cr = clusters[c.cluster]; if (cr.frame || cr.text) continue;
      const b = cr.bbox, lim = 1.3 * fsMed;
      if (b[2] - b[0] > 4 * fsMed || b[3] - b[1] > 4 * fsMed) { pins.push(c); continue; } // too big for a power symbol
      let best = -1, bd = Infinity;
      for (const wi of tgrid.query(b[0] - lim, b[1] - lim, b[2] + lim, b[3] + lim)) {
        const t = words[wi]; if (t.multi || !isLabel(t.s) || NOT_NET.test(t.s) || !isPower(t.s)) continue;
        if (usedWord.has(wi) && !nets[c.net].labels.some((l) => l.name === t.s)) continue; // already names another wire
        const d = boxDist([t.x, t.y, t.x + t.w, t.y + t.h], b); if (d <= lim && d < bd) { bd = d; best = wi; }
      }
      if (best >= 0) { const t = words[best]; nets[c.net].labels.push({ kind: "power symbol", name: t.s, x: t.x, y: t.y, w: t.w, h: t.h, dist: bd / fsMed }); usedWord.add(best); c.port = t.s; }
      else pins.push(c); // a symbol with neither a reference nor a name: kept, unassigned
    }
    // 10. same name = same net on this page (net labels and power symbols connect by name).
    const nuf = new UF(nets.length), byName = new Map();
    //     A wire group that carries two different names is a conflict: it is never used to join
    //     other groups by name (one wrong label would otherwise chain unrelated nets together).
    nets.forEach((N) => { N.names = [...new Set(N.labels.map((l) => l.name.toUpperCase()))]; });
    nets.forEach((N, k) => { if (N.names.length !== 1) return; const key = N.names[0]; if (byName.has(key)) nuf.union(k, byName.get(key)); else byName.set(key, k); });
    const mergedId = new Map(), merged = [];
    nets.forEach((N, k) => {
      const r = nuf.find(k); if (!mergedId.has(r)) { mergedId.set(r, merged.length); merged.push({ id: merged.length, parts: [], segs: [], labels: [], contacts: [], length: 0, bbox: [Infinity, Infinity, -Infinity, -Infinity] }); }
      const M = merged[mergedId.get(r)]; M.parts.push(k); M.segs.push(...N.segs); M.labels.push(...N.labels); M.length += N.length;
      for (let q = 0; q < 4; q++) M.bbox[q] = q < 2 ? Math.min(M.bbox[q], N.bbox[q]) : Math.max(M.bbox[q], N.bbox[q]);
    });
    for (const c of pins) { c.wireGroup = c.net; c.net = mergedId.get(nuf.find(c.net)); merged[c.net].contacts.push(c); }
    merged.forEach((N) => { N.names = [...new Set(N.labels.map((l) => l.name))]; N.conflict = new Set(N.names.map((x) => x.toUpperCase())).size > 1; N.joinedByName = N.parts.length > 1; });
    // Evidence level of each pin contact. Everything read from drawn wires is "inferred" (never
    // "verified": that needs a netlist/boardview or the user). A net whose wires carry two
    // different names is a "conflict": its members are shown but not claimed as connected.
    for (const c of pins) c.status = merged[c.net].conflict ? "conflict" : (c.ref ? "inferred" : "unknown");
    const wireNet = new Int32Array(n); merged.forEach((M) => M.segs.forEach((i) => { wireNet[i] = M.id; }));
    const groups = nets; // wire-connected groups before name merging
    nets = merged;
    return {
      page, tol, wires: W, wireNet, groups, nets, contacts: pins, ports: contacts.filter((c) => c.port), crossings, dots: dots.length, joins, removed: ev,
      clusters, stats: { symbols: clusters.length, symbolsWithRef: clusters.filter((c) => c.ref >= 0).length, wires: n, nets: nets.length, named: nets.filter((x) => x.names.length).length, contacts: pins.length, ports: contacts.filter((c) => c.port).length, assigned: pins.filter((c) => c.ref).length, withPin: pins.filter((c) => c.pin).length, joinedByName: nets.filter((x) => x.joinedByName).length, conflicts: nets.filter((x) => x.conflict).length },
    };
  }
  return { connect, classify, Grid, UF, MAX_SEGMENTS };
});
