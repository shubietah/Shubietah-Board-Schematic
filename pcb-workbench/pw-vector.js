/* Shubietah PCB Workbench: vector geometry from a PDF page (pdf.js 6 operator list).
   Turns the drawing operations of a schematic page into plain geometry in page
   viewport units (scale 1, y down, page rotation applied):
     segments: straight stroked lines  {x1,y1,x2,y2,w,c,closed,shape}
     dots:     small filled round shapes (junction dots)  {x,y,r}
     shapes:   closed outlines (rectangles, polygons, circles) {bbox,n,kind}
   No guessing happens here; wire / connectivity decisions are in pw-connect.js.
   Browser: window.PWVector.  Node: require(). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PWVector = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // pdf.js 6 DrawOPS codes inside constructPath data
  const D_MOVE = 0, D_LINE = 1, D_CURVE = 2, D_QUAD = 3, D_CLOSE = 4;
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  /* opList: {fnArray, argsArray} from page.getOperatorList(); OPS: pdfjsLib.OPS;
     vt: viewport transform (page.getViewport({scale:1}).transform).
     opts.maxOps: stop after this many operations (limits); returns {segments, dots, shapes, truncated, stats}. */
  function extract(opList, OPS, vt, opts) {
    opts = opts || {};
    const maxOps = opts.maxOps || 4e6, maxSeg = opts.maxSegments || 1.5e6;
    const fn = opList.fnArray, args = opList.argsArray, n = Math.min(fn.length, maxOps);
    let ctm = vt.slice(), lw = 1, col = "#000000", fillCol = "#000000";
    const stack = [];
    const segments = [], dots = [], shapes = [];
    const stats = { paths: 0, strokes: 0, fills: 0, curves: 0, forms: 0, ops: n };
    // line width in viewport units: scale of the CTM
    const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    for (let i = 0; i < n; i++) {
      const f = fn[i], a = args[i];
      switch (f) {
        case OPS.save: stack.push([ctm, lw, col, fillCol]); break;
        case OPS.restore: if (stack.length) [ctm, lw, col, fillCol] = stack.pop(); break;
        case OPS.transform: ctm = mul(ctm, a); break;
        case OPS.paintFormXObjectBegin: stack.push([ctm, lw, col, fillCol]); if (a && a[0]) ctm = mul(ctm, a[0]); stats.forms++; break;
        case OPS.paintFormXObjectEnd: if (stack.length) [ctm, lw, col, fillCol] = stack.pop(); break;
        case OPS.setLineWidth: lw = a[0]; break;
        case OPS.setStrokeRGBColor: col = typeof a[0] === "string" ? a[0] : "rgb(" + Array.from(a).join(",") + ")"; break;
        case OPS.setFillRGBColor: fillCol = typeof a[0] === "string" ? a[0] : "rgb(" + Array.from(a).join(",") + ")"; break;
        case OPS.setStrokeGray: col = "g" + a[0]; break;
        case OPS.constructPath: {
          if (segments.length >= maxSeg) break;
          stats.paths++;
          const paint = a[0], data = a[1] && a[1][0];
          if (!data) break;
          const stroke = paint === OPS.stroke || paint === OPS.closeStroke || paint === OPS.fillStroke || paint === OPS.closeFillStroke || paint === OPS.eoFillStroke || paint === OPS.closeEOFillStroke;
          const fill = paint === OPS.fill || paint === OPS.eoFill || paint === OPS.fillStroke || paint === OPS.closeFillStroke || paint === OPS.eoFillStroke || paint === OPS.closeEOFillStroke;
          if (!stroke && !fill) break; // endPath / clip only
          if (stroke) stats.strokes++; if (fill) stats.fills++;
          const w = lw * scaleOf(ctm);
          // walk sub-paths
          let sub = [], hasCurve = false, closedSub = false;
          const subs = [];
          const flush = () => { if (sub.length) subs.push({ pts: sub, curve: hasCurve, closed: closedSub }); sub = []; hasCurve = false; closedSub = false; };
          for (let k = 0; k < data.length;) {
            const op = data[k++];
            if (op === D_MOVE) { flush(); sub.push(app(ctm, data[k], data[k + 1])); k += 2; }
            else if (op === D_LINE) { sub.push(app(ctm, data[k], data[k + 1])); k += 2; }
            else if (op === D_CURVE) { // keep the end point; mark as curve
              hasCurve = true; stats.curves++;
              sub.push(app(ctm, data[k + 4], data[k + 5])); k += 6;
            } else if (op === D_QUAD) { hasCurve = true; stats.curves++; sub.push(app(ctm, data[k + 2], data[k + 3])); k += 4; }
            else if (op === D_CLOSE) { if (sub.length) { closedSub = true; sub.push(sub[0].slice()); } }
            else break; // unknown code: stop reading this path
          }
          flush();
          const closePaint = paint === OPS.closeStroke || paint === OPS.closeFillStroke || paint === OPS.closeEOFillStroke;
          for (const s of subs) {
            const P = s.pts;
            if (closePaint && P.length > 2 && (P[0][0] !== P[P.length - 1][0] || P[0][1] !== P[P.length - 1][1])) { P.push(P[0].slice()); s.closed = true; }
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
            const bw = x1 - x0, bh = y1 - y0;
            const closed = s.closed || (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1e-6);
            // junction dot: small filled closed round/square blob
            if (fill && closed && bw > 0 && bh > 0 && Math.max(bw, bh) < (opts.dotMax || 8) && Math.abs(bw - bh) < 0.35 * Math.max(bw, bh) && (s.curve || P.length >= 5)) {
              dots.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: (bw + bh) / 4, c: fillCol });
              continue;
            }
            if (closed && P.length >= 4) shapes.push({ bbox: [x0, y0, x1, y1], n: P.length - 1, kind: s.curve ? "round" : (P.length === 5 && isRect(P) ? "rect" : "poly"), fill, w });
            if (!stroke) continue;
            const shapeId = closed ? shapes.length - 1 : -1;
            for (let j = 0; j + 1 < P.length; j++) {
              const p = P[j], q = P[j + 1];
              if (p[0] === q[0] && p[1] === q[1]) continue;
              // curved strokes (arcs, coils, circles) are kept as chords marked curve:1 (never wires)
              segments.push({ x1: p[0], y1: p[1], x2: q[0], y2: q[1], w, c: col, shape: shapeId, poly: P.length > 2 ? 1 : 0, curve: s.curve ? 1 : 0 });
            }
          }
          break;
        }
        default: break;
      }
    }
    return { segments, dots, shapes, truncated: fn.length > maxOps || segments.length >= maxSeg, stats };
  }
  function isRect(P) {
    for (let j = 0; j < 4; j++) { const p = P[j], q = P[j + 1]; if (Math.abs(p[0] - q[0]) > 1e-3 && Math.abs(p[1] - q[1]) > 1e-3) return false; }
    return true;
  }
  // pdf.js page -> extracted geometry (async helper for browser and Node)
  async function fromPage(page, OPS, opts) {
    const vp = page.getViewport({ scale: 1 });
    const ol = await page.getOperatorList();
    const r = extract(ol, OPS, vp.transform, opts);
    r.width = vp.width; r.height = vp.height;
    return r;
  }
  return { extract, fromPage };
});
