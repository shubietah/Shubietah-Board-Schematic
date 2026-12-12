/* PCB Workbench M6: bill of materials from the board file. Parts are grouped by what the file says about them
 * (value, part number, device/footprint) and their type from the reference prefix. Nothing is looked up or
 * guessed: a part with none of these in the file is listed as "not in the file".
 * Browser: window.PWBom; Node: require(). */
(function (G) {
  "use strict";
  const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  const COLL = typeof Intl !== "undefined" ? new Intl.Collator(undefined, { numeric: true }) : { compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0) };
  // kind(name) -> short type key (e.g. "res", "cap"); optional
  function build(board, kind) {
    const K = kind || (() => "oth"), groups = new Map();
    board.parts.forEach((p, i) => {
      const value = clean(p.value), pn = clean(p.pn), device = clean(p.device), k = K(p.name);
      const key = [k, value.toUpperCase(), pn.toUpperCase(), device.toUpperCase()].join("\u0000");
      let g = groups.get(key);
      if (!g) groups.set(key, g = { kind: k, value, pn, device, refs: [], parts: [], sides: new Set(), known: !!(value || pn || device) });
      g.refs.push(p.name); g.parts.push(i); g.sides.add(p.side || "?");
    });
    const rows = [...groups.values()].map((g) => { const o = g.parts.map((i, j) => [g.refs[j], i]).sort((a, b) => COLL.compare(a[0], b[0])); g.refs = o.map((x) => x[0]); g.parts = o.map((x) => x[1]); g.qty = g.refs.length; g.sides = [...g.sides].sort(); return g; });
    rows.sort((a, b) => (b.known - a.known) || COLL.compare(a.kind, b.kind) || COLL.compare(a.value || a.pn || a.device, b.value || b.pn || b.device) || COLL.compare(a.refs[0], b.refs[0]));
    const withData = board.parts.filter((p) => clean(p.value) || clean(p.pn) || clean(p.device)).length;
    return { rows, parts: board.parts.length, withData, fields: { value: board.parts.some((p) => clean(p.value)), pn: board.parts.some((p) => clean(p.pn)), device: board.parts.some((p) => clean(p.device)) } };
  }
  const q = (s) => { s = String(s); return /[",\n\r]/.test(s) || /^[=+\-@\t]/.test(s) ? '"' + s.replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""') + '"' : s; };
  // CSV: one row per group; spreadsheet formulas are neutralised
  function csv(bom, file) {
    const L = [["Qty", "References", "Value", "Part number", "Device / footprint", "Type", "Side", "Source"].join(",")];
    bom.rows.forEach((g) => L.push([g.qty, g.refs.join(" "), g.value, g.pn, g.device, g.kind, g.sides.join(" "), g.known ? "board file" + (file ? " " + file : "") : "not in the file"].map(q).join(",")));
    return L.join("\r\n") + "\r\n";
  }
  const api = { build, csv };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWBom = api;
})(typeof window !== "undefined" ? window : globalThis);
