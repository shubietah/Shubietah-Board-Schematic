// Scores schematic wire connectivity (pw-vector + pw-connect) against an independent
// netlist: the design's own KiCad board file (pad -> net).
// node tools/tests/bench/connectivity_eval.js <schematic.pdf> <board.kicad_pcb> [--json out.json] [--verbose]
"use strict";
const fs = require("fs"), path = require("path");
const R = path.join(__dirname, "../../..");
const SR = require(R + "/schematic/sr-parse.js"), V = require(R + "/pcb-workbench/pw-vector.js"), C = require(R + "/pcb-workbench/pw-connect.js");
const K = require(R + "/tools/tests/fixtures/kicad_pcb.js");
async function extractPdf(file) {
  const L = await require(R + "/tools/tests/lib/pdfjs-node.js")();
  const doc = await L.getDocument(L.opts(new Uint8Array(fs.readFileSync(file)))).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pg = await doc.getPage(p), vp = pg.getViewport({ scale: 1 });
    const tc = await pg.getTextContent(), items = [];
    for (const it of tc.items) if (it.str && it.str.trim()) items.push(SR.itemFromPdfjs(it.str, L.Util.transform(vp.transform, it.transform), it.width, 1, p));
    const geom = await V.fromPage(pg, L.OPS);
    pages.push({ p, items, geom });
  }
  return pages;
}
function isNetLabel(s) { return SR.isNetLabelWord(s); }
async function run(pdf, pcb, opts) {
  const pages = await extractPdf(pdf);
  const board = K.read(fs.readFileSync(pcb, "utf8"));
  const padNet = new Map(); const refNets = new Map(); let totalPads = 0;
  for (const part of board.parts) { if (!part.ref) continue; const s = new Set(); for (const pd of part.pads) { if (!pd.net) continue; padNet.set(part.ref + "." + pd.num, pd.net); s.add(pd.net); totalPads++; } refNets.set(part.ref, s); }
  const res = { file: path.basename(pdf), pages: [], totals: {} };
  const all = [];
  for (const pg of pages) {
    const parsed = SR.parse(pg.items);
    const refs = [];
    for (const p of parsed.parts) for (const a of p.at) if (a.page === pg.p) refs.push({ ref: p.ref, x: a.x, y: a.y, w: a.w, h: a.h });
    const t0 = Date.now();
    // words the parser already used as a part value are not net labels
    const valueWords = new Set(parsed.parts.map((p) => p.valueRaw).filter(Boolean));
    const out = C.connect(pg.geom, pg.items, refs, { isNetLabel: (w) => isNetLabel(w) && !valueWords.has(w), isPowerName: (w) => { const k = SR.railKind(w); return k === "rail" || k === "gnd"; } });
    res.pages.push({ page: pg.p, ms: Date.now() - t0, segments: pg.geom.segments.length, dots: pg.geom.dots.length, ...out.stats, joins: out.joins, removed: out.removed });
    for (const N of out.nets) all.push({ page: pg.p, N });
  }
  // Score. A net is tested only when it has contacts on 2+ different parts (otherwise nothing about
  // the wiring is being claimed). For each contact, the expected net is the board net that the OTHER
  // contacts agree on (leave-one-out vote), so a contact cannot vote for itself.
  let pinTotal = 0, pinOk = 0, refTotal = 0, refOk = 0, nameTotal = 0, nameOk = 0, mergedNets = 0, netsScored = 0, singles = 0, withheld = 0;
  const wrong = [];
  const covered = new Set();
  const cand = (c) => { if (c.pin && padNet.has(c.ref + "." + c.pin)) return [padNet.get(c.ref + "." + c.pin)]; return [...(refNets.get(c.ref) || [])]; };
  for (const { N } of all) {
    if (N.conflict) { withheld += N.contacts.filter((c) => c.ref).length; continue; } // not claimed
    const dd = new Set(); const cs = N.contacts.filter((c) => { if (!c.ref || !refNets.has(c.ref)) return false; const k = c.ref + '.' + (c.pin || ''); if (dd.has(k)) return false; dd.add(k); return true; });
    if (new Set(cs.map((c) => c.ref)).size < 2) { if (cs.length) singles++; continue; }
    netsScored++;
    let bad = 0;
    const votes = cs.map((c) => { const cn = cand(c); const m = new Map(); cn.forEach((n) => m.set(n, 1 / cn.length)); return m; });
    const tot = new Map(); votes.forEach((m) => m.forEach((v, k) => tot.set(k, (tot.get(k) || 0) + v)));
    let best = null, bv = -1; tot.forEach((v, k) => { if (v > bv) { bv = v; best = k; } });
    cs.forEach((c, i) => {
      // leave-one-out expected net
      const t = new Map(tot); votes[i].forEach((v, k) => t.set(k, t.get(k) - v));
      // leave-one-out: the nets the other members most agree on (ties kept: a part-level member
      // such as a resistor array votes equally for each of its nets)
      let exp = null, ev = 0; t.forEach((v, k) => { if (v > ev + 1e-9) { ev = v; exp = k; } });
      const top = new Set(); t.forEach((v, k) => { if (ev > 0 && v >= ev - 1e-9) top.add(k); });
      const cn = cand(c);
      const hit = cn.find((k) => top.has(k));
      if (hit) exp = hit;
      const okc = exp != null && cn.includes(exp);
      if (c.pin && padNet.has(c.ref + "." + c.pin)) { pinTotal++; if (okc) { pinOk++; covered.add(c.ref + "." + c.pin); } }
      else { refTotal++; if (okc) { refOk++; for (const [k, v] of padNet) if (v === exp && k.startsWith(c.ref + ".")) covered.add(k); } }
      if (!okc) { bad++; wrong.push(`${c.ref}${c.pin ? "." + c.pin : ""} expected ${exp} (pcb: ${cn.join("|")})`); }
    });
    if (bad) mergedNets++;
    for (const name of N.names) { nameTotal++; const norm = (s) => s.toUpperCase().replace(/^\//, ""); if (norm(best) === norm(name) || norm(best).split("/").includes(norm(name))) nameOk++; else if (opts.verbose) console.log("name?", name, "vs", best); }
  }
  const contactsAll = res.pages.reduce((n, p) => n + p.contacts, 0), assigned = res.pages.reduce((n, p) => n + p.assigned, 0);
  res.totals = {
    wires: res.pages.reduce((n, p) => n + p.wires, 0), nets: res.pages.reduce((n, p) => n + p.nets, 0),
    contacts: contactsAll, contactsAssignedToPart: assigned,
    pinLevel: { total: pinTotal, correct: pinOk, precision: pinTotal ? +(pinOk / pinTotal).toFixed(4) : null },
    partLevel: { total: refTotal, correct: refOk, precision: refTotal ? +(refOk / refTotal).toFixed(4) : null },
    combinedPrecision: (pinTotal + refTotal) ? +((pinOk + refOk) / (pinTotal + refTotal)).toFixed(4) : null,
    padCoverage: { boardPadsWithNet: totalPads, coveredCorrect: covered.size, coverage: +(covered.size / totalPads).toFixed(4) },
    netNames: { total: nameTotal, matchBoard: nameOk, precision: nameTotal ? +(nameOk / nameTotal).toFixed(4) : null },
    netsScored, netsWithAWrongMember: mergedNets, netsWithOnePartOnly: singles, contactsWithheldConflict: withheld,
  };
  if (opts.verbose) console.log(wrong.slice(0, 40).join("\n"));
  return res;
}
if (require.main === module) {
  const a = process.argv.slice(2), files = a.filter((x) => !x.startsWith("--"));
  run(files[0], files[1], { verbose: a.includes("--verbose") }).then((r) => {
    const j = a.indexOf("--json"); if (j >= 0) fs.writeFileSync(a[j + 1], JSON.stringify(r, null, 1));
    console.log(JSON.stringify(r.totals, null, 1)); console.log(JSON.stringify(r.pages));
  }).catch((e) => { console.error(e); process.exit(1); });
}
module.exports = { run, extractPdf, isNetLabel };
