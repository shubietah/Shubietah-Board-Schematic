/* Shubietah Boardview: Teboview .tvw reader.
 *
 * A JavaScript port of the TVW reader in TRACE Boardviewer
 * (src/formats/tvw.ts, tvw-layers.ts, tvw-components.ts).
 * TRACE Boardviewer is MIT licensed. Copyright (c) 2026 TRACE Boardviewer contributors.
 * Its record facts come from the MIT "teboviewformat" description
 * (revision 0dde0a73ab61af81b284b7b1478783a691bbd1a6).
 * Full licence text: boardview/LICENSE-TRACE.txt
 *
 * The file is read in the browser only. Coordinates on disk are centimils in Y/X order;
 * this reader returns mils (value / 100), X/Y, y grows upwards.
 * Board edges and copper traces are not read: the outline is drawn around the pins.
 */
(function (G) {
  "use strict";
  const dec = new TextDecoder("windows-1252");
  const MAX_NETS = 100000, COORD = 2000000;
  const fail = (m) => { const e = new Error("Teboview .tvw: " + m); e.unsupported = true; throw e; };

  function Bytes(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    return {
      d: u8,
      u32: (o) => v.getUint32(o, true),
      i32: (o) => v.getInt32(o, true),
      text(o, empty) {
        const n = u8[o];
        if (n === undefined || (!n && !empty) || o + 1 + n > u8.length) return undefined;
        for (let i = o + 1; i < o + 1 + n; i++) if (u8[i] < 32 || u8[i] === 127) return undefined;
        return { value: dec.decode(u8.subarray(o + 1, o + 1 + n)), end: o + 1 + n };
      },
    };
  }

  /* ---------- net table: count twice, Pascal names, probe registry ---------- */
  const CLOSING = [0x23, 0x17], PREFIX = 69;
  function tableAt(B, q, budget, start) {
    const d = B.d;
    if (q + 9 >= d.length) return undefined;
    const count = B.u32(q);
    if (count > MAX_NETS || B.u32(q + 4) !== count) return undefined;
    let p = q + 8; const names = [];
    for (let i = 0; i < count; i++) {
      const f = B.text(p, true); if (!f) return undefined;
      if (++budget.names > MAX_NETS * 4) { budget.out = true; return undefined; }
      names.push(f.value); p = f.end;
    }
    if (p + 21 > d.length) return undefined;
    if (Math.abs(B.i32(p)) > COORD || Math.abs(B.i32(p + 4)) > COORD || B.u32(p + 8) !== 4) return undefined;
    const probe = B.text(p + 12); if (!probe) return undefined;
    if (probe.end + 8 <= d.length) {
      const size = B.u32(probe.end), packs = B.u32(probe.end + 4);
      if (size > 0 && size <= COORD && packs > 0 && packs <= 4096) return { names, start, end: probe.end + 8 };
    }
    if (B.u32(p) !== 0 || B.u32(p + 4) !== 0 || probe.value !== "ProbeDB" || !CLOSING.includes(d[probe.end])) return undefined;
    if (probe.end + 4 <= d.length && B.u32(probe.end) !== d[probe.end]) return undefined;
    return { names, start, end: p + 21 };
  }
  function netTable(B) {
    const d = B.d, budget = { names: 0, out: false };
    for (let q = PREFIX; q + 9 < d.length; q++) {
      if (d[q - 56] !== 7 || d[q - 44] !== 4 || B.u32(q - 56) !== 7 || B.u32(q - 44) !== 4) continue;
      const t = tableAt(B, q, budget, q - PREFIX); if (t) return t; if (budget.out) return undefined;
    }
    for (let q = 0; q + 9 < d.length; q++) {
      const t = tableAt(B, q, budget, q); if (t) return t; if (budget.out) return undefined;
    }
    return undefined;
  }

  /* ---------- layer headers, D-codes and pads ---------- */
  function Bad() {} function Range() {}
  function Cursor(d, at) {
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const c = {
      at: at, d: d, v: v,
      need(n) { if (c.at + n > d.length) throw new Bad(); },
      u8() { c.need(1); return d[c.at++]; },
      u32() { c.need(4); const r = v.getUint32(c.at, true); c.at += 4; return r; },
      i32() { c.need(4); const r = v.getInt32(c.at, true); c.at += 4; return r; },
      coord() { const r = c.i32(); if (Math.abs(r) > COORD) throw new Range(); return r; },
      dim() { const r = c.coord(); if (r < 0) throw new Range(); return r; },
      point() { const y = c.coord(), x = c.coord(); return { x, y }; },
      text() {
        const n = c.u8(); c.need(n);
        for (let i = c.at; i < c.at + n; i++) if (d[i] < 32 || d[i] === 127) throw new Bad();
        const s = dec.decode(d.subarray(c.at, c.at + n)); c.at += n; return s;
      },
      bounds() {
        const minY = c.coord(), minX = c.coord(), maxY = c.coord(), maxX = c.coord();
        if (minX > maxX || minY > maxY) throw new Bad();
        return { minX, minY, maxX, maxY };
      },
    };
    return c;
  }
  function customDef(c) {
    if (!c.text()) throw new Bad();
    const bb = c.bounds(), count = c.u32();
    if (!count || count > 4096) throw new Bad();
    for (let i = 0; i < count; i++) {
      const type = c.u32();
      if (c.u32() !== 1 || c.u32() !== 0 || c.u32() !== 0) throw new Bad();
      if (type === 2) {
        const edges = c.u32(); if (edges < 3 || edges > 65536) throw new Bad();
        c.need(edges * 8);
        for (let j = 0; j < edges; j++) {
          const p = c.point();
          if (p.x < bb.minX || p.x > bb.maxX || p.y < bb.minY || p.y > bb.maxY) throw new Bad();
        }
      } else if (type === 5) { c.point(); c.point(); c.dim(); }
      else throw new Bad();
    }
  }
  function definitions(c, count) {
    if (count > 250000) fail("too many D-codes.");
    const out = [];
    for (let i = 0; i < count; i++) {
      if (c.u32() !== 1) throw new Bad();
      const height = c.dim(), width = c.dim(), shape = c.u32(), extra = c.u32();
      const empty = !width && !height && shape === 0 && extra === 0;
      if ((!width || !height) && !empty) throw new Bad();
      if (shape <= 3) { const tail = c.u32(); if (empty && tail !== 0) throw new Bad(); }
      else if (shape === 5 && extra === 0) customDef(c);
      else throw new Bad();
      out.push({ width, height, shape });
    }
    if (c.u32() !== 1 || c.u32() !== 0 || c.u32() !== 1) throw new Bad();
    return out;
  }
  function netIdx(c, n) { const v = c.i32(); if (v < -1 || v >= n) throw new Bad(); return v; }
  function dcodeIdx(c, defs) { const v = c.u32(); if (v < 10 || v - 10 >= defs.length) throw new Bad(); return v; }
  function readPads(c, defs, netCount) {
    const count = c.u32();
    if (count > 1000000) fail("too many pads.");
    if (c.u32() !== 2) throw new Bad();
    const pads = [];
    for (let i = 0; i < count; i++) {
      const net = netIdx(c, netCount), dcode = dcodeIdx(c, defs), pt = c.point();
      const def = defs[dcode - 10], flag = c.u8(), details = c.u8();
      if (flag > 1 || details > 1) throw new Bad();
      let width = def.width, height = def.height;
      if (details) {
        const ext = c.u8(); if (ext > 1) throw new Bad();
        if (ext) { c.i32(); c.i32(); c.i32(); }
        const geo = c.u8();
        if (geo === 1) {
          const bb = c.bounds(); width = bb.maxX - bb.minX; height = bb.maxY - bb.minY;
          if (!width || !height) throw new Bad();
          const hole = c.u8(); if (hole > 1) throw new Bad();
          if (hole) { c.point(); c.dim(); c.dim(); }
        } else if (geo === 0 && (flag || c.at + 9 <= c.d.length && c.v.getUint32(c.at, true) === 1 && c.v.getUint32(c.at + 4, true) === 0 && c.d[c.at + 8] === 0)) {
          if (c.u32() !== 1 || c.u32() !== 0 || c.u8() !== 0) throw new Bad();
          height = c.dim() * 2; width = c.dim() * 2;
          if (!width || !height) throw new Bad();
        } else if (geo === 0) {
          const hole = c.u8(); if (hole > 1) throw new Bad();
          if (hole) { c.point(); c.dim(); c.dim(); }
        } else throw new Bad();
      }
      c.u8(); // opaque final flag
      if (!width || !height) throw new Bad();
      pads.push({ x: pt.x, y: pt.y, net, width, height, shape: def.shape });
    }
    return pads;
  }
  function checkLines(c, defs, netCount) {
    const count = c.u32();
    if (count > 1000000) fail("too many lines.");
    if (c.u32() !== 0) throw new Bad();
    c.need(count * 24);
    for (let i = 0; i < count; i++) { netIdx(c, netCount); dcodeIdx(c, defs); c.point(); c.point(); }
  }
  function readLayers(d, netCount) {
    const layers = [], headers = []; let skipped = 0, range = 0;
    for (let p = 0; p + 35 <= d.length; p++) {
      if (d[p] || d[p + 1] || d[p + 2] || d[p + 3] || (d[p + 4] !== 1 && d[p + 4] !== 3) || d[p + 5] || d[p + 6] || d[p + 7]
        || d[p + 8] !== 2 || d[p + 9] || d[p + 10] || d[p + 11] || d[p + 12] !== 1 || d[p + 13] || d[p + 14] || d[p + 15]) continue;
      const c = Cursor(d, p + 16);
      let name, type, count, named;
      try {
        name = c.text(); const initial = c.text(); c.text(); type = c.u32();
        c.u32(); c.u32(); count = c.u32(); named = Boolean(name && initial);
      } catch (e) { continue; }
      if (!named) {
        // empty logical slot: fixed 83-byte record that still takes a layer index
        if (d[p + 4] !== 3 || name !== "" || type !== 0 || count !== 0 || c.at !== p + 35) continue;
        const e = Cursor(d, p + 19);
        const words = [0, 255, 65280, 0, 0, 0, 7, 0, 0, 4, 0, 0, 0, 0, 0, 0];
        let ok = false;
        try { ok = words.every(w => e.u32() === w); } catch (x) { ok = false; }
        if (!ok) {
          if (p + 31 <= d.length && e.v.getUint32(p + 23, true) === 255 && e.v.getUint32(p + 27, true) === 65280) skipped++;
          continue;
        }
        if (headers.length >= 1024) fail("too many layer headers.");
        headers.push({ index: headers.length, name: "", type: 0 });
        p = e.at - 1; continue;
      }
      if (headers.length >= 1024) fail("too many layer headers.");
      if (type !== 1 && type !== 2) { if (type <= 255) headers.push({ index: headers.length, name, type }); continue; }
      if (count < 10) continue;
      const h = { index: headers.length, name, type }; headers.push(h);
      try {
        const side = type === 1 ? "top" : "bottom", defs = definitions(c, count - 10);
        const pads = readPads(c, defs, netCount);
        checkLines(c, defs, netCount);
        h.layer = { name, side, pads }; layers.push(h.layer);
        p = c.at - 1;
      } catch (e) {
        if (!(e instanceof Bad) && !(e instanceof Range)) throw e;
        if (e instanceof Range) range++;
        skipped++;
      }
    }
    return { layers, headers, skipped, range };
  }

  /* ---------- component table ---------- */
  function prefix(B, o) {
    const d = B.d, len = d[o], f = d[o + 1];
    if (!len || len > 64 || !(f === 43 || f === 64 || f >= 48 && f <= 57 || f >= 65 && f <= 90 || f >= 97 && f <= 122)) return undefined;
    const ref = B.text(o);
    if (!ref || !/^[A-Za-z0-9@+][A-Za-z0-9_.()+#:@ /-]*$/.test(ref.value)) return undefined;
    const a = ref.end;
    if (a + 50 > d.length) return undefined;
    const co = [0, 4, 8, 12, 16, 20].map(k => B.i32(a + k));
    if (co.some(v => Math.abs(v) > COORD) || co[1] > co[3] || co[0] > co[2]) return undefined;
    const rot = B.i32(a + 24), cls = B.u32(a + 32);
    if (Math.abs(rot) > 360 || cls > 30 && cls !== 0xffffffff) return undefined;
    return { ref, a, co, rot, cls };
  }
  function componentAt(B, o, budget) {
    const pf = prefix(B, o); if (!pf) return undefined;
    const d = B.d, { ref, a, co, rot, cls } = pf, tp = cls === 18 || cls === 0xffffffff;
    const cands = [];
    for (const fixed of [44, 48]) {
      const flag = d[a + fixed];
      if (flag !== 0 && flag !== 1) continue;
      const tails = [];
      if (flag === 0) { if (tp) tails.push({ value: "", pkg: "", tail: a + fixed + 1 }); }
      else {
        const value = B.text(a + fixed + 1, true); if (!value) continue;
        const e1 = B.text(value.end, true), e2 = e1 && B.text(e1.end, true);
        const offs = new Set([value.end + 2].concat(e2 ? [e2.end] : []));
        for (const po of offs) {
          const pk = B.text(po, cls === 18);
          if (!pk || !/^[\x20-\x7e]*$/.test(pk.value)) continue;
          const serial = B.text(pk.end, true);
          if (serial) tails.push({ value: value.value, pkg: pk.value, tail: serial.end });
        }
      }
      for (const t of tails) {
        const reserved = fixed === 44 ? 4 : 0;
        if (t.tail + 12 + reserved > d.length || B.u32(t.tail) !== 0) continue;
        const count = B.u32(t.tail + 4), kind = B.u32(t.tail + 8);
        if (count > 16384 || reserved && B.u32(t.tail + 12) !== 0) continue;
        if (!budget.accept(kind)) { budget.refused.add(kind); continue; }
        if (!t.pkg && (!tp || count !== 1)) continue;
        const testPoint = count === 1 && (cls === 18 || !t.pkg);
        const pins = [], ords = new Set(), groups = [];
        let p = t.tail + 12 + reserved, gCount = count, gKind = kind, ok = true;
        for (let g = 0; g < 2; g++) {
          if (gCount > 16384) { ok = false; break; }
          if (!budget.accept(gKind)) { budget.refused.add(gKind); ok = false; break; }
          const gp = [];
          for (let i = 0; i < gCount; i++) {
            if (++budget.pins > 4000000) fail("the component table is too large to check.");
            if (p + 13 > d.length || B.u32(p + 4) !== 0) break;
            const ord = B.u32(p + 8), name = B.text(p + 12, testPoint);
            const needWord = i + 1 < gCount || !reserved || g === 0;
            if (!name || ord < 1 || ord > 65536 || ords.has(ord) || name.value.length > 32 || name.end + (needWord ? 4 : 0) > d.length) break;
            const pin = { number: name.value, ordinal: ord, uid: B.u32(p) };
            ords.add(ord); pins.push(pin); gp.push(pin);
            if (i + 1 < gCount || !reserved) {
              if (B.u32(name.end) !== 0) { ok = false; break; }
              p = name.end + 4;
            } else p = name.end;
          }
          if (!ok || gp.length !== gCount) { ok = false; break; }
          groups.push({ kind: gKind, pins: gp });
          if (!reserved || !gCount || g === 1) break;
          gCount = B.u32(p); p += 4;
          if (!gCount) break;
          if (p + 8 > d.length || B.u32(p + 4) !== 0) { ok = false; break; }
          gKind = B.u32(p); p += 8;
        }
        if (!ok) continue;
        const cand = { ref: ref.value, value: t.value, pkg: t.pkg, x: co[5], y: co[4], rot: -rot, pins, groups, end: p, testPoint };
        const same = cands.some(q => q.end === cand.end && q.value === cand.value && q.pkg === cand.pkg && q.pins.length === cand.pins.length
          && q.groups.length === cand.groups.length && q.groups.every((G2, i) => G2.kind === cand.groups[i].kind && G2.pins.length === cand.groups[i].pins.length)
          && q.pins.every((P, i) => P.uid === cand.pins[i].uid && P.ordinal === cand.pins[i].ordinal && P.number === cand.pins[i].number));
        if (!same) cands.push(cand);
        if (cands.length > 1) fail("the component record for " + ref.value + " can be read two ways; this export variant is not supported.");
      }
    }
    return cands[0];
  }
  function readComponents(d, after, accept) {
    const B = Bytes(d), budget = { pins: 0, accept, refused: new Set() };
    const stop = Math.min(d.length - 8, after + 256 * 1024);
    for (let s = after; s <= stop; s++) {
      if (B.u32(s + 4) !== 12 || !prefix(B, s + 8)) continue;
      const count = B.u32(s);
      if (!count || count > 250000) fail("the component count is outside the supported range.");
      const parts = []; let end = s + 8, pinCount = 0;
      for (let i = 0; i < count; i++) {
        budget.refused.clear();
        const part = componentAt(B, end, budget);
        if (!part) {
          const hint = budget.refused.size === 1 ? " One reading of it names layer " + [...budget.refused][0] + ", which is not a top or bottom layer of this file." : "";
          fail("component " + (i + 1) + " of " + count + " (at byte " + end + ") is a record variant this viewer cannot read." + hint);
        }
        parts.push(part); end = part.end; pinCount += part.pins.length;
        if (pinCount > 1000000) fail("too many pins.");
      }
      return parts;
    }
    fail("no component table was found after the net table.");
  }

  /* ---------- board ---------- */
  const LEGACY_TOP = 2, LEGACY_BOTTOM = [5, 7];
  function layerFor(kind, L) {
    const h = L.headers[kind];
    if (h && h.layer) return h.layer;
    const top = L.layers.filter(l => l.side === "top"), bot = L.layers.filter(l => l.side === "bottom");
    const legacy = kind === LEGACY_TOP ? top : LEGACY_BOTTOM.includes(kind) ? bot : undefined;
    if (!h && legacy && legacy.length === 1) return legacy[0];
    if (h) fail("a pin list refers to layer " + kind + " (\"" + h.name.slice(0, 40) + "\", type " + h.type + "), which is not a top or bottom layer; this export variant is not supported.");
    return fail("a pin list refers to layer " + kind + ", but only " + L.headers.length + " layer headers were found; this export variant is not supported.");
  }

  function isTVW(u8) { return u8.length >= 100 && Boolean(netTable(Bytes(u8))); }

  function parse(u8) {
    if (u8.length < 100) fail("the file is too short.");
    const B = Bytes(u8), table = netTable(B);
    if (!table) fail("no net table was found. The file may be from a Teboview version this viewer cannot read.");
    const L = readLayers(u8.subarray(0, table.start), table.names.length);
    if (L.skipped) fail(L.range ? "a top or bottom layer has a coordinate or size outside the supported range." : "a physical layer table is incomplete or uses an unsupported variant.");
    if (!L.layers.length) fail(L.headers.length ? L.headers.length + " layer headers were found, but none is a top or bottom copper layer, so no pads can be placed." : "no top or bottom layer header was found before the net table.");
    const refs = new Set([LEGACY_TOP].concat(LEGACY_BOTTOM).filter(i => !L.headers[i]));
    L.headers.forEach(h => { if (h.layer) refs.add(h.index); });
    const comps = readComponents(u8, table.end, k => refs.has(k));
    const b = { format: "TVW (Teboview)", parts: [], pins: [], nails: [], outline: [] };
    comps.forEach(cp => {
      if (!cp.pins.length) return;
      const pi = b.parts.length, sides = new Set();
      const part = { name: cp.ref, side: "T", th: false, pins: [], device: cp.value || cp.pkg || "", pn: cp.value && cp.pkg ? cp.pkg : "" };
      b.parts.push(part);
      const seen = new Map(); let dup = false;
      cp.groups.forEach(g => {
        const layer = layerFor(g.kind, L), side = layer.side === "top" ? "T" : "B";
        sides.add(side);
        g.pins.forEach(src => {
          if (src.uid % 8 || src.uid / 8 >= layer.pads.length) fail("a pin points outside its layer's pad table.");
          // the same pin listed on the top and bottom pad lists is one through-hole pin
          if (seen.has(src.ordinal)) { dup = true; return; }
          const pad = layer.pads[src.uid / 8];
          const r = Math.max(0.5, Math.min(pad.width, pad.height) / 200);
          seen.set(src.ordinal, b.pins.length);
          b.pins.push({ x: pad.x / 100, y: pad.y / 100, r: r, part: pi, side: side,
            net: pad.net < 0 ? "" : table.names[pad.net], num: src.number || String(src.ordinal), name: src.number || "", probe: 0 });
        });
      });
      if (dup) { part.side = "O"; part.th = true; }
      else part.side = sides.has("T") ? "T" : "B";
      if (cp.testPoint && cp.pins.length === 1) part.tp = true;
    });
    if (!b.pins.length) fail("the component table has no pins.");
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    b.pins.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    x0 -= 40; y0 -= 40; x1 += 40; y1 += 40;
    b.outline = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
    return b;
  }

  G.BVTvw = { parse: parse, isTVW: isTVW };
})(typeof window !== "undefined" ? window : globalThis);
