/* PCB Workbench: compare what the schematic says with what the board file says.
 * Pure functions (browser and Node). Nothing is guessed:
 *  - parts are matched by exact reference (case ignored); everything else is listed as unmatched;
 *  - a schematic net (read from drawn wires, so INFERRED) is checked only through its pins that have a
 *    reference AND a pin number that both exist on the board; the board net of each such pin is from the file.
 *    one board net -> "agrees"; two or more -> "differs" (the drawing reading or the files disagree);
 *    fewer than two pins found -> "unchecked". */
(function (G) {
  "use strict";
  const up = (s) => String(s || "").trim().toUpperCase();
  // KiCad and some CAD tools write hierarchical names (/Power/+3V3); compare the last part
  const netKey = (s) => { const u = up(s); const i = u.lastIndexOf("/"); return i >= 0 && i < u.length - 1 ? u.slice(i + 1) : u; };

  function matchParts(schRefs, boardRefs) {
    const B = new Map(); const dupB = new Set();
    for (const r of boardRefs || []) { const k = up(r); if (!k) continue; if (B.has(k)) dupB.add(k); else B.set(k, r); }
    const seen = new Set(), matched = [], schOnly = [];
    for (const r of schRefs || []) {
      const k = up(r); if (!k || seen.has(k)) continue; seen.add(k);
      if (B.has(k)) matched.push(B.get(k)); else schOnly.push(r);
    }
    const boardOnly = []; for (const [k, r] of B) if (!seen.has(k)) boardOnly.push(r);
    const base = Math.min(seen.size, B.size);
    return { matched, schOnly, boardOnly, duplicatesOnBoard: [...dupB], ratio: base ? matched.length / base : 0, schCount: seen.size, boardCount: B.size };
  }

  function pinIndex(boardPins) {
    const m = new Map();
    for (const p of boardPins || []) m.set(up(p[0]) + "." + up(p[1]), p[2] || "");
    return m;
  }

  function compareNets(schNets, boardPins) {
    const idx = pinIndex(boardPins), rows = [];
    const tot = { agrees: 0, differs: 0, unchecked: 0, nameDiffers: 0 };
    for (const n of schNets || []) {
      const found = [], missing = [];
      for (const m of n.members || []) {
        const i = m.lastIndexOf("."); if (i <= 0) continue; // a part without a pin number cannot be checked
        const k = up(m.slice(0, i)) + "." + up(m.slice(i + 1));
        if (idx.has(k)) found.push({ member: m, net: idx.get(k) }); else missing.push(m);
      }
      const nets = [...new Set(found.map((f) => f.net))];
      let status = found.length < 2 ? "unchecked" : nets.length === 1 ? "agrees" : "differs";
      let nameCheck = null;
      if (status === "agrees" && n.names && n.names.length && nets[0]) {
        nameCheck = n.names.some((x) => netKey(x) === netKey(nets[0])) ? "same" : "different";
        if (nameCheck === "different") tot.nameDiffers++;
      }
      tot[status]++;
      rows.push({ page: n.page, names: n.names || [], schStatus: n.status, status, boardNets: nets, found, missing, nameCheck });
    }
    const order = { differs: 0, agrees: 1, unchecked: 2 };
    rows.sort((a, b) => order[a.status] - order[b.status] || b.found.length - a.found.length);
    return { rows, totals: tot };
  }

  // board net that a schematic net lands on, through its pins (majority, ties -> null)
  function boardNetFor(members, boardPins, idx) {
    idx = idx || pinIndex(boardPins);
    const c = new Map();
    for (const m of members || []) { const i = m.lastIndexOf("."); if (i <= 0) continue; const k = up(m.slice(0, i)) + "." + up(m.slice(i + 1)); if (idx.has(k)) { const n = idx.get(k); if (n) c.set(n, (c.get(n) || 0) + 1); } }
    let best = null, bn = 0, tie = false;
    for (const [n, k] of c) { if (k > bn) { best = n; bn = k; tie = false; } else if (k === bn) tie = true; }
    return tie ? null : best;
  }

  function csv(result) {
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const L = [["status", "schematic names", "schematic reading", "board nets", "pins found on board", "pins not on board", "page", "name check"].map(q).join(",")];
    for (const r of result.rows) L.push([r.status, r.names.join(" / "), r.schStatus, r.boardNets.join(" / "), r.found.map((f) => f.member + "=" + (f.net || "(no net)")).join(" "), r.missing.join(" "), r.page, r.nameCheck || ""].map(q).join(","));
    return L.join("\r\n");
  }

  G.PWCompare = { matchParts, compareNets, boardNetFor, pinIndex, csv, netKey };
})(typeof window !== "undefined" ? window : globalThis);
