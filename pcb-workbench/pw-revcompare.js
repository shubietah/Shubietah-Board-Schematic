/* PCB Workbench M6: compare two board files (for example two revisions of the same board) by reference,
 * pin number and net, from the files only. Browser: window.PWRevCompare; Node: require().
 *   parts: only in A / only in B / same pins+nets / changed (pins whose net differs, pins added or removed;
 *          a pin on a net that was only renamed counts as the same)
 *   nets:  only in A / only in B / renamed (same set of ref.pin endpoints under another name: exact, or ≥ 90 %
 *          of the endpoints of both when each has 3+ endpoints, marked "partial")
 * Positions are not compared: two revisions can use other origins or units, so a moved part is not reported. */
(function (G) {
  "use strict";
  const up = (s) => String(s == null ? "" : s).trim().toUpperCase();
  function index(b) {
    const parts = new Map(), nets = new Map();
    b.parts.forEach((p) => {
      const pins = new Map();
      p.pins.forEach((i) => { const q = b.pins[i]; pins.set(up(q.num), q.net || ""); });
      parts.set(up(p.name), { name: p.name, pins });
    });
    for (const [n, e] of b.nets) {
      const set = new Set();
      e.pins.forEach((i) => { const q = b.pins[i]; if (q.part >= 0) set.add(up(b.parts[q.part].name) + "." + up(q.num)); });
      nets.set(n, set);
    }
    return { parts, nets };
  }
  function compare(A, B) {
    const a = index(A), b = index(B);
    // nets: by name, then renamed by endpoint set
    const netOnlyA = [], netOnlyB = [], renamed = [], usedB = new Set();
    for (const n of a.nets.keys()) if (!b.nets.has(n)) netOnlyA.push(n);
    for (const n of b.nets.keys()) if (!a.nets.has(n)) netOnlyB.push(n);
    const byEndpoint = new Map(); // endpoint -> B nets only-in-B
    for (const n of netOnlyB) for (const e of b.nets.get(n)) { let l = byEndpoint.get(e); if (!l) byEndpoint.set(e, l = []); l.push(n); }
    const keepA = [];
    for (const n of netOnlyA) {
      const sa = a.nets.get(n); const votes = new Map();
      for (const e of sa) for (const m of byEndpoint.get(e) || []) votes.set(m, (votes.get(m) || 0) + 1);
      let best = null, bv = 0; for (const [m, v] of votes) if (v > bv && !usedB.has(m)) { best = m; bv = v; }
      const sb = best ? b.nets.get(best) : null;
      if (best && sa.size >= 1 && bv === sa.size && bv === sb.size) { renamed.push({ a: n, b: best, endpoints: bv, how: "exact" }); usedB.add(best); continue; }
      if (best && sa.size >= 3 && sb.size >= 3 && bv / sa.size >= 0.9 && bv / sb.size >= 0.9) { renamed.push({ a: n, b: best, endpoints: bv, how: "partial", of: [sa.size, sb.size] }); usedB.add(best); continue; }
      keepA.push(n);
    }
    // parts: a pin whose net only changed name (a rename found above) is not a change
    const ren = new Map(renamed.map((x) => [x.a, x.b]));
    const onlyA = [], onlyB = [], changed = []; let same = 0;
    for (const [k, pa] of a.parts) {
      const pb = b.parts.get(k); if (!pb) { onlyA.push(pa.name); continue; }
      const diffs = [];
      for (const [num, na] of pa.pins) { if (!pb.pins.has(num)) diffs.push({ num, a: na, b: null }); else if (pb.pins.get(num) !== na && ren.get(na) !== pb.pins.get(num)) diffs.push({ num, a: na, b: pb.pins.get(num) }); }
      for (const [num, nb] of pb.pins) if (!pa.pins.has(num)) diffs.push({ num, a: null, b: nb });
      if (diffs.length) changed.push({ ref: pa.name, pins: diffs }); else same++;
    }
    for (const [k, pb] of b.parts) if (!a.parts.has(k)) onlyB.push(pb.name);
    const coll = new Intl.Collator(undefined, { numeric: true }), srt = (l) => l.sort(coll.compare);
    changed.sort((x, y) => coll.compare(x.ref, y.ref));
    return {
      parts: { onlyA: srt(onlyA), onlyB: srt(onlyB), changed, same, totalA: a.parts.size, totalB: b.parts.size },
      nets: { onlyA: srt(keepA), onlyB: srt(netOnlyB.filter((n) => !usedB.has(n))), renamed, totalA: a.nets.size, totalB: b.nets.size },
    };
  }
  function csv(r, nameA, nameB) {
    const q = (v) => { let t = String(v == null ? "" : v); if (/^[=+@\t\r]/.test(t) || /^-(?![\d.])/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const L = [["kind", "item", "pin", "in " + nameA, "in " + nameB].map(q).join(",")];
    r.parts.onlyA.forEach((p) => L.push(["part only in A", p, "", "yes", ""].map(q).join(",")));
    r.parts.onlyB.forEach((p) => L.push(["part only in B", p, "", "", "yes"].map(q).join(",")));
    r.parts.changed.forEach((c) => c.pins.forEach((d) => L.push(["pin net changed", c.ref, d.num, d.a == null ? "(no pin)" : d.a, d.b == null ? "(no pin)" : d.b].map(q).join(","))));
    r.nets.renamed.forEach((x) => L.push(["net renamed (" + x.how + ")", x.a + " -> " + x.b, "", x.a, x.b].map(q).join(",")));
    r.nets.onlyA.forEach((n) => L.push(["net only in A", n, "", "yes", ""].map(q).join(",")));
    r.nets.onlyB.forEach((n) => L.push(["net only in B", n, "", "", "yes"].map(q).join(",")));
    return L.join("\r\n");
  }
  const api = { compare, csv };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWRevCompare = api;
})(typeof window !== "undefined" ? window : globalThis);
