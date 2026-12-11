// Tiny PDF writer for synthetic test schematics (lines, dots, rectangles, text).
// Coordinates are PDF points with y UP (PDF convention). No dependencies.
//   const pdf = new MiniPDF(); const pg = pdf.page(842, 595);
//   pg.line(x1,y1,x2,y2); pg.dot(x,y,r); pg.rect(x,y,w,h); pg.text(x,y,"R1",{size:8,rot:90});
//   fs.writeFileSync("a.pdf", pdf.bytes());
"use strict";
class Page {
  constructor(w, h, rotate) { this.w = w; this.h = h; this.rotate = rotate || 0; this.ops = ["1 w 0 0 0 RG 0 0 0 rg"]; }
  raw(s) { this.ops.push(s); return this; }
  width(w) { this.ops.push(w + " w"); return this; }
  line(x1, y1, x2, y2) { this.ops.push(`${x1} ${y1} m ${x2} ${y2} l S`); return this; }
  poly(pts) { this.ops.push(pts.map((p, i) => `${p[0]} ${p[1]} ${i ? "l" : "m"}`).join(" ") + " S"); return this; }
  rect(x, y, w, h) { this.ops.push(`${x} ${y} ${w} ${h} re S`); return this; }
  dot(x, y, r) { // filled circle from 4 beziers
    r = r || 2; const k = 0.5523 * r;
    this.ops.push(`${x + r} ${y} m ${x + r} ${y + k} ${x + k} ${y + r} ${x} ${y + r} c ${x - k} ${y + r} ${x - r} ${y + k} ${x - r} ${y} c ${x - r} ${y - k} ${x - k} ${y - r} ${x} ${y - r} c ${x + k} ${y - r} ${x + r} ${y - k} ${x + r} ${y} c f`);
    return this;
  }
  text(x, y, s, o) {
    o = o || {}; const size = o.size || 8, a = (o.rot || 0) * Math.PI / 180;
    const c = Math.cos(a).toFixed(6), sn = Math.sin(a).toFixed(6);
    const esc = String(s).replace(/[\\()]/g, ch => "\\" + ch);
    this.ops.push(`BT /F1 ${size} Tf ${c} ${sn} ${-sn} ${c} ${x} ${y} Tm (${esc}) Tj ET`);
    return this;
  }
}
class MiniPDF {
  constructor() { this.pages = []; }
  page(w, h, rotate) { const p = new Page(w || 842, h || 595, rotate); this.pages.push(p); return p; }
  bytes() {
    const objs = []; // index = obj number - 1
    const add = (s) => { objs.push(s); return objs.length; };
    const catalog = add(null), pagesObj = add(null), font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const kids = [];
    for (const p of this.pages) {
      const stream = p.ops.join("\n");
      const content = add(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Rotate ${p.rotate} /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
    }
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
    objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"; const offs = [];
    objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = Buffer.byteLength(out, "latin1");
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return new Uint8Array(Buffer.from(out, "latin1"));
  }
}
module.exports = MiniPDF;
