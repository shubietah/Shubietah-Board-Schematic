/* Shubietah Boardview: packs a parsed board into columns (typed arrays and short string tables) so the
   worker can hand a 50,000-pin board to the page without a long structured-clone pause, and unpacks it
   on the page in small time slices. The unpacked board is the same as the parsed one (same keys, values
   and order); anything the packer does not recognise is passed through unchanged.
   Works in the page (window.BVPack), in the parse worker (importScripts) and in Node (require). */
(function (G) {
  "use strict";
  const isNum = (v) => typeof v === "number";
  const isPlain = (o) => o !== null && typeof o === "object" && Object.getPrototypeOf(o) === Object.prototype;

  // one column of an array of objects
  function packCol(vals) {
    const isPair = (e) => Array.isArray(e) && e.length === 2 && isNum(e[0]) && isNum(e[1]);
    const kindOf = (v) => isNum(v) ? "n" : typeof v === "string" ? "s" : typeof v === "boolean" ? "b"
      : Array.isArray(v) ? (!v.length ? "e" : v.every(isNum) ? "na" : v.every(isPair) ? "pa" : "x") : "x";
    let kind = null;
    for (const v of vals) {
      if (v === undefined) continue;
      const k = kindOf(v);
      if (kind === null || kind === "e") { if (kind === "e" && k !== "e" && k !== "na" && k !== "pa") { kind = "x"; break; } kind = k; }
      else if (k === "e" && (kind === "na" || kind === "pa")) continue;
      else if (k !== kind) { kind = "x"; break; }
    }
    if (kind === "e") kind = "na";
    const n = vals.length;
    if (kind === null) return { t: "u" };
    if (kind === "n") { const a = new Float64Array(n); vals.forEach((v, i) => { a[i] = v; }); return { t: "n", a }; }
    if (kind === "b") { const a = new Uint8Array(n); vals.forEach((v, i) => { a[i] = v ? 1 : 0; }); return { t: "b", a }; }
    if (kind === "s") {
      const dict = new Map(), list = [], a = new Uint32Array(n);
      vals.forEach((v, i) => { if (v === undefined) return; let j = dict.get(v); if (j === undefined) { dict.set(v, j = list.length); list.push(v); } a[i] = j; });
      return { t: "s", a, list };
    }
    if (kind === "na" || kind === "pa") {
      const w = kind === "pa" ? 2 : 1, off = new Uint32Array(n + 1); let tot = 0;
      vals.forEach((v, i) => { off[i] = tot; if (v !== undefined) tot += v.length * w; }); off[n] = tot;
      const a = new Float64Array(tot);
      vals.forEach((v, i) => { if (v === undefined) return; let o = off[i]; if (w === 1) for (const e of v) a[o++] = e; else for (const e of v) { a[o++] = e[0]; a[o++] = e[1]; } });
      return { t: kind, a, off };
    }
    return { t: "x", a: vals };
  }

  // array of plain objects -> columns; null when it is not that (then it is sent as it is)
  function packRows(rows) {
    if (!Array.isArray(rows) || rows.length < 64 || !rows.every(isPlain)) return null;
    const keys = [], seen = new Set();
    for (const r of rows) for (const k in r) if (!seen.has(k)) { seen.add(k); keys.push(k); }
    const cols = {}, has = {};
    for (const k of keys) {
      const vals = new Array(rows.length); let missing = null;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (Object.prototype.hasOwnProperty.call(r, k)) vals[i] = r[k]; else { if (!missing) missing = new Uint8Array(rows.length).fill(1); missing[i] = 0; vals[i] = undefined; }
        // undefined that was set on purpose: keep the key
      }
      // a present key whose value is undefined: column "u" pieces handle it through the mask below
      const und = vals.some((v, i) => v === undefined && (!missing || missing[i]));
      cols[k] = und ? { t: "x", a: vals } : packCol(vals);
      if (missing) has[k] = missing;
    }
    // key order per row must match the parsed board; rows with another key order are rare, so check
    for (const r of rows) { let j = 0; for (const k in r) { while (j < keys.length && !Object.prototype.hasOwnProperty.call(r, keys[j])) j++; if (keys[j] !== k) return null; j++; } }
    return { __cols: 1, n: rows.length, keys, cols, has };
  }

  function pack(b) {
    if (!isPlain(b)) return { board: b };
    const out = {}; let used = false;
    for (const k of Object.keys(b)) {
      const v = b[k];
      if (Array.isArray(v)) { const p = packRows(v); if (p) { out[k] = p; used = true; continue; } }
      if (v instanceof Map && v.size >= 64 && [...v.values()].every(isPlain)) {
        const p = packRows([...v.values()]);
        if (p) { out[k] = { __map: 1, keys: [...v.keys()], rows: p }; used = true; continue; }
      }
      out[k] = v;
    }
    return used ? { packed: out, keys: Object.keys(b) } : { board: b };
  }

  // transferable buffers of a packed board (so they are moved, not copied)
  function transfers(msg) {
    const t = [], add = (c) => { if (c && c.a && c.a.buffer && ArrayBuffer.isView(c.a)) t.push(c.a.buffer); if (c && c.off) t.push(c.off.buffer); };
    const walk = (p) => { if (!p) return; Object.values(p.cols).forEach(add); Object.values(p.has).forEach((m) => t.push(m.buffer)); };
    if (msg && msg.packed) for (const v of Object.values(msg.packed)) { if (v && v.__cols) walk(v); else if (v && v.__map) walk(v.rows); }
    return t;
  }

  function getter(c, i) {
    switch (c.t) {
      case "n": return c.a[i];
      case "b": return c.a[i] === 1;
      case "s": return c.list[c.a[i]];
      case "na": { const r = []; for (let o = c.off[i], e = c.off[i + 1]; o < e; o++) r.push(c.a[o]); return r; }
      case "pa": { const r = []; for (let o = c.off[i], e = c.off[i + 1]; o < e; o += 2) r.push([c.a[o], c.a[o + 1]]); return r; }
      case "u": return undefined;
      default: return c.a[i];
    }
  }

  // unpack in slices of about `budget` ms; `yieldFn` waits between slices (setTimeout on the page)
  async function unpackRows(p, budget, yieldFn) {
    const rows = new Array(p.n), keys = p.keys, cols = keys.map((k) => p.cols[k]), has = keys.map((k) => p.has[k] || null);
    let i = 0;
    while (i < p.n) {
      const t0 = Date.now();
      for (; i < p.n; i++) {
        const r = {};
        for (let j = 0; j < keys.length; j++) { if (has[j] && !has[j][i]) continue; r[keys[j]] = getter(cols[j], i); }
        rows[i] = r;
        if ((i & 255) === 255 && Date.now() - t0 > budget) { i++; break; }
      }
      if (i < p.n && yieldFn) await yieldFn();
    }
    return rows;
  }

  async function unpack(msg, opts) {
    if (!msg || !msg.packed) return msg && msg.board;
    opts = opts || {};
    const budget = opts.budget || 30, yieldFn = opts.yieldFn || null, b = {};
    for (const k of msg.keys) {
      const v = msg.packed[k];
      if (v && v.__cols) b[k] = await unpackRows(v, budget, yieldFn);
      else if (v && v.__map) { const rows = await unpackRows(v.rows, budget, yieldFn); const m = new Map(); v.keys.forEach((key, i) => m.set(key, rows[i])); b[k] = m; }
      else b[k] = v;
    }
    return b;
  }

  const api = { pack, unpack, transfers };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.BVPack = api;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : globalThis);
