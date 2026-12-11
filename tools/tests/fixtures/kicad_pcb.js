// Minimal reader for KiCad .kicad_pcb files (legacy "module" and KiCad 6+ "footprint"):
// returns {parts:[{ref, layer, at:[x,y,rot], pads:[{num, net, at:[x,y], size:[w,h], shape}]}], nets:[names]}.
// Used as independent ground truth (pad -> net) and by the KiCad boardview adapter tests.
"use strict";
function tokenize(src) {
  const out = []; let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === "(" || c === ")") { out.push(c); i++; continue; }
    if (c === " " || c === "\n" || c === "\r" || c === "\t") { i++; continue; }
    if (c === '"') { let j = i + 1, s = ""; while (j < n && src[j] !== '"') { if (src[j] === "\\" && j + 1 < n) { s += src[j + 1]; j += 2; } else s += src[j++]; } out.push({ q: s }); i = j + 1; continue; }
    let j = i; while (j < n && !" \n\r\t()".includes(src[j])) j++; out.push(src.slice(i, j)); i = j;
  }
  return out;
}
function parseSexpr(src) {
  const t = tokenize(src); let i = 0;
  function node() {
    if (t[i] !== "(") { const v = t[i++]; return typeof v === "object" ? v.q : v; }
    i++; const a = [];
    while (i < t.length && t[i] !== ")") a.push(node());
    i++; return a;
  }
  return node();
}
const find = (a, name) => a.find((x) => Array.isArray(x) && x[0] === name);
const all = (a, name) => a.filter((x) => Array.isArray(x) && x[0] === name);
function read(src) {
  const root = parseSexpr(src);
  const nets = all(root, "net").map((x) => x[2]);
  const parts = [];
  for (const m of all(root, "module").concat(all(root, "footprint"))) {
    const at = (find(m, "at") || []).slice(1).map(Number);
    const layer = (find(m, "layer") || [])[1];
    let ref = null;
    const fr = all(m, "fp_text").find((x) => x[1] === "reference"); if (fr) ref = fr[2];
    const pr = all(m, "property").find((x) => x[1] === "Reference"); if (!ref && pr) ref = pr[2];
    const pads = all(m, "pad").map((p) => { const ne = find(p, "net"); const pa = (find(p, "at") || []).slice(1).map(Number); const sz = (find(p, "size") || []).slice(1).map(Number); return { num: String(p[1]), type: p[2], shape: p[3], net: ne ? ne[2] : null, at: pa, size: sz }; });
    parts.push({ ref, layer, at, pads, lib: m[1] });
  }
  const outline = [];
  for (const g of all(root, "gr_line")) { if ((find(g, "layer") || [])[1] !== "Edge.Cuts") continue; const s = find(g, "start"), e = find(g, "end"); outline.push([+s[1], +s[2], +e[1], +e[2]]); }
  return { parts, nets, outline };
}
module.exports = { read, parseSexpr };
