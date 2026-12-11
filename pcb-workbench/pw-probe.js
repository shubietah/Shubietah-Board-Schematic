/* PCB Workbench M6: test-point finder. For one net, ranks the places where a probe can touch it,
 * from the board file only (no guess about values or voltages):
 *   1 test pad (test point / nail, or a TP part)   2 pad of a two-pin passive (R, C, L, bead, fuse, diode)
 *   3 connector pin   4 via   5 other pin (IC, transistor: small, risk of shorting neighbours)
 * Within a group: the side being viewed first, then the larger pad. Browser: window.PWProbe; Node: require(). */
(function (G) {
  "use strict";
  const PASSIVE = new Set(["res", "cap", "ind", "fb", "fuse", "dio"]);
  function defaultKind(name) {
    const n = String(name).toUpperCase().replace(/^P(?=[A-Z])(?!(AD|AT|OW))/, "");
    if (/^(TP|T)\d/.test(n)) return "tp"; if (/^R(N|A)?\d/.test(n)) return "res"; if (/^C(A)?\d/.test(n)) return "cap";
    if (/^(L|FL)\d/.test(n)) return "ind"; if (/^(FB|BD)\d/.test(n)) return "fb"; if (/^F\d/.test(n)) return "fuse";
    if (/^(D|LED|ZD)\d/.test(n)) return "dio"; if (/^(J|CN|CON|P|JP)\d/.test(n)) return "con"; return "oth";
  }
  function find(b, net, opts) {
    opts = opts || {};
    const kind = opts.kind || defaultKind, side = opts.side === "T" || opts.side === "B" ? opts.side : null, e = b.nets.get(net);
    if (!e) return [];
    const out = [];
    e.nails.forEach((i) => { const n = b.nails[i]; out.push({ group: n.via ? 4 : 1, what: n.via ? "via" : "testpad", nail: i, side: n.side, size: n.r || 0, name: (n.via ? "VIA" : "TP") + (n.probe != null ? n.probe : "") }); });
    e.pins.forEach((i) => {
      const q = b.pins[i], p = q.part >= 0 ? b.parts[q.part] : null; if (!p) return;
      const k = kind(p.name);
      let group = 5, what = "pin";
      // "T1" is often a transformer: a T part counts as a test pad only with one pad
      if (k === "tp" && (p.pins.length === 1 || /^P?TP\d/i.test(p.name))) { group = 1; what = "testpad"; }
      else if (PASSIVE.has(k) && p.pins.length === 2) { group = 2; what = "passive"; }
      else if (k === "con") { group = 3; what = "connector"; }
      out.push({ group, what, pin: i, side: q.side || p.side, size: q.r || 0, name: p.name + "." + q.num, ref: p.name });
    });
    const on = (x) => (x.side === side || x.side === "O" ? 0 : 1); // "O" = through-hole, both sides
    const coll = new Intl.Collator(undefined, { numeric: true });
    out.sort((x, y) => x.group - y.group || (side ? on(x) - on(y) : 0) || y.size - x.size || coll.compare(x.name, y.name));
    return out;
  }
  const api = { find, defaultKind };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWProbe = api;
})(typeof window !== "undefined" ? window : globalThis);
