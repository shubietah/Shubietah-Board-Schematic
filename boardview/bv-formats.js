/* Shubietah Boardview: file format readers.
 *
 * The readers for BRD (Test_Link, plain and encoded), BRD2 (BRDOUT), BDV (Honhan),
 * ASC (format/pins/nails.asc), BVR (BVRAW_FORMAT_1), BVR3 (BVRAW_FORMAT_3) and CAD
 * (C_PIN / N_VIA) are JavaScript ports of the readers in OpenBoardView
 * (src/openboardview/FileFormats/*.cpp).
 *
 * The Teboview .tvw reader (bv-tvw.js) is a port of TRACE Boardviewer (MIT).
 * The KiCad .kicad_pcb reader was written for this viewer from the public KiCad file format description.
 *
 * OpenBoardView is MIT licensed.
 * Copyright (c) 2016 Chloridite and OpenBoardView contributors.
 * Full licence text: boardview/LICENSE-OpenBoardView.txt
 *
 * Everything runs in the browser. Files are read with FileReader and never sent anywhere.
 *
 * Output (one shape for every format):
 *   { format, parts:[{name, side:'T'|'B'|'O', th, pins:[pinIdx], p1, p2}],
 *     pins:[{x, y, r, part, side, net, num, name, probe}],
 *     nails:[{x, y, side, net, probe}], outline:[[x,y],...] }
 *   Coordinates are in mils (1/1000 inch), y grows upwards like the board files.
 */
(function (G) {
  "use strict";

  /* ---------- bytes and text ---------- */
  function decodeText(u8) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(u8); }
    catch (e) { return new TextDecoder("windows-1252").decode(u8); }
  }
  function hasStr(u8, s) {
    // search an ASCII string in raw bytes (like OBV find_str_in_buf)
    const n = s.length, a = [];
    for (let i = 0; i < n; i++) a.push(s.charCodeAt(i));
    const last = u8.length - n;
    outer: for (let i = 0; i <= last; i++) {
      if (u8[i] !== a[0]) continue;
      for (let j = 1; j < n; j++) if (u8[i + j] !== a[j]) continue outer;
      return true;
    }
    return false;
  }
  // stb.h stringfile(): split on \r, \n, \r\n (one blank line at most per break)
  function splitLines(t) { return t.split(/\r\n|\n\r|\r|\n/); }

  // A cursor over one line, behaving like the OBV READ_* macros
  function Cur(line) { this.s = line; this.p = 0; }
  Cur.prototype.ws = function () { const s = this.s; while (this.p < s.length && /\s/.test(s[this.p])) this.p++; };
  Cur.prototype.str = function () {
    this.ws(); const s = this.s, a = this.p;
    while (this.p < s.length && !/\s/.test(s[this.p])) this.p++;
    const r = s.slice(a, this.p); this.p++; return r;
  };
  // ASC READ_STR2: a name may hold single spaces, it ends at two spaces
  Cur.prototype.str2 = function () {
    this.ws(); const s = this.s, a = this.p;
    while (this.p + 1 < s.length && (!/\s/.test(s[this.p]) || !/\s/.test(s[this.p + 1]))) this.p++;
    const r = s.slice(a, this.p).trim(); this.p++; return r;
  };
  Cur.prototype.num = function () {
    // strtod / strtol: skip spaces, read the longest number prefix
    this.ws(); const m = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(this.s.slice(this.p));
    if (!m) return 0; this.p += m[0].length; return parseFloat(m[0]);
  };
  Cur.prototype.int = function () {
    this.ws(); const m = /^[+-]?\d+/.exec(this.s.slice(this.p));
    if (!m) return 0; this.p += m[0].length; return parseInt(m[0], 10);
  };
  Cur.prototype.skip = function (n) { this.p += n; };

  function newBoard(format) { return { format: format, parts: [], pins: [], nails: [], outline: [] }; }

  /* ---------- BRD (Test_Link) ---------- */
  const BRD_SIG = [0x23, 0xe2, 0x63, 0x28];
  function isEncodedBRD(u8) { return u8.length > 4 && BRD_SIG.every((b, i) => u8[i] === b); }
  function decodeBRD(u8) {
    const o = new Uint8Array(u8.length);
    for (let i = 0; i < u8.length; i++) {
      const x = u8[i];
      o[i] = (x === 13 || x === 10 || x === 0) ? x : (~(((x >> 6) & 3) | (x << 2))) & 0xff;
    }
    return o;
  }
  function parseBRD(u8) {
    const enc = isEncodedBRD(u8);
    const text = decodeText(enc ? decodeBRD(u8) : u8);
    const b = newBoard(enc ? "BRD (Test_Link, encoded)" : "BRD (Test_Link)");
    let block = 0, nf = 0, np = 0, nn = 0, nnail = 0;
    const rawParts = [], rawPins = [];
    for (let line of splitLines(text)) {
      line = line.replace(/^\s+/, ""); if (!line) continue;
      const L = line.replace(/\s+$/, "");
      if (L === "str_length:") { block = 1; continue; }
      if (L === "var_data:") { block = 2; continue; }
      if (L === "Format:" || L === "format:") { block = 3; continue; }
      if (L === "Parts:" || L === "Pins1:") { block = 4; continue; }
      if (L === "Pins:" || L === "Pins2:") { block = 5; continue; }
      if (L === "Nails:") { block = 6; continue; }
      const c = new Cur(line);
      if (block === 2) { nf = c.int(); np = c.int(); nn = c.int(); nnail = c.int(); }
      else if (block === 3) { if (b.outline.length < nf) b.outline.push([c.int(), c.int()]); }
      else if (block === 4) {
        if (rawParts.length >= np) continue;
        const name = c.str(), t = c.int(), eop = c.int();
        let side = "B";
        if (t === 1 || (t >= 4 && t < 8)) side = "T";
        if (t === 2 || t >= 8) side = "B";
        rawParts.push({ name: name, side: side, th: !(t & 0xc), eop: eop });
      } else if (block === 5) {
        if (rawPins.length >= nn) continue;
        const x = c.int(), y = c.int(), probe = c.int(), part = c.int(), net = c.str();
        rawPins.push({ x: x, y: y, probe: probe, part: part, net: net });
      } else if (block === 6) {
        if (b.nails.length >= nnail) continue;
        const probe = c.int(), x = c.int(), y = c.int(), side = c.int() === 1 ? "T" : "B", net = c.str();
        b.nails.push({ probe: probe, x: x, y: y, side: side, net: net });
      }
    }
    if (!block) throw new Error("No BRD sections found");
    // Lenovo variant: the net is only on the nail with the same probe number
    const nailNet = {}; b.nails.forEach(n => { nailNet[n.probe] = n.net; });
    rawParts.forEach(p => b.parts.push({ name: p.name, side: p.side, th: p.th, pins: [] }));
    rawPins.forEach(p => {
      let pi = p.part - 1;
      if (pi < 0 || pi >= b.parts.length) {
        // part index missing: fall back to the end_of_pins ranges
        const k = b.pins.length; pi = rawParts.findIndex(q => k < q.eop);
      }
      const part = b.parts[pi];
      b.pins.push({ x: p.x, y: p.y, part: pi, side: part ? part.side : "O",
        net: p.net || nailNet[p.probe] || "", probe: p.probe });
    });
    return b;
  }

  /* ---------- BRD2 (BRDOUT / NETS / PARTS / PINS / NAILS) ---------- */
  function parseBRD2(u8) {
    const b = newBoard("BRD2 (BRDOUT)");
    const nets = {}; let block = 0, max = [0, 0];
    const parts = [];
    for (let line of splitLines(decodeText(u8))) {
      line = line.replace(/^\s+/, ""); if (!line) continue;
      const c = new Cur(line);
      if (line.indexOf("BRDOUT:") === 0) { block = 1; c.skip(7); c.int(); max = [c.int(), c.int()]; continue; }
      if (line.indexOf("NETS:") === 0) { block = 2; continue; }
      if (line.indexOf("PARTS:") === 0) { block = 3; continue; }
      if (line.indexOf("PINS:") === 0) { block = 4; continue; }
      if (line.indexOf("NAILS:") === 0) { block = 5; continue; }
      if (block === 1) b.outline.push([c.int(), c.int()]);
      else if (block === 2) { const id = c.int(); nets[id] = c.str(); }
      else if (block === 3) {
        const name = c.str(), p1 = [c.int(), c.int()], p2 = [c.int(), c.int()], first = c.int(), s = c.int();
        parts.push({ name: name, p1: p1, p2: p2, first: first, side: s === 1 ? "T" : s === 2 ? "B" : "O" });
      } else if (block === 4) {
        const x = c.int(), y = c.int(), id = c.int(), s = c.int();
        b.pins.push({ x: x, y: y, net: nets[id] || "", side: s === 1 ? "T" : s === 2 ? "B" : "O", probe: 1, part: -1 });
      } else if (block === 5) {
        const probe = c.int(), x = c.int(); let y = c.int(); const id = c.int(), top = c.int() === 1;
        if (!top) y = max[1] - y;
        b.nails.push({ probe: probe, x: x, y: y, net: nets[id] || "UNCONNECTED", side: top ? "T" : "B" });
      }
    }
    if (!block) throw new Error("No BRD2 sections found");
    let cpi = 0;
    parts.forEach((p, i) => {
      if (p.side === "B") { p.p1[1] = max[1] - p.p1[1]; p.p2[1] = max[1] - p.p2[1]; }
      const pei = i === parts.length - 1 ? b.pins.length : parts[i + 1].first;
      let dip = true; const part = { name: p.name, side: p.side, th: false, pins: [], p1: p.p1, p2: p.p2 };
      while (cpi < pei && cpi < b.pins.length) {
        const pin = b.pins[cpi]; pin.part = i;
        if (pin.side !== "T") pin.y = max[1] - pin.y;
        if ((pin.side === "T" && p.side === "T") || (pin.side === "B" && p.side === "B")) dip = false;
        cpi++;
      }
      if (dip) { part.th = true; part.side = "O"; }
      b.parts.push(part);
    });
    return b;
  }

  /* ---------- BDV (Honhan, line-key cipher) and ASC ---------- */
  function decodeBDV(u8) {
    const o = new Uint8Array(u8);
    let count = 0xa0;
    for (let i = 0; i < o.length; i++) {
      if (o[i] === 13 && o[i + 1] === 10) count++;
      const x = o[i];
      if (!(x === 13 || x === 10 || x === 0)) o[i] = (count - x) & 0xff;
      if (count > 285) count = 159;
    }
    return o;
  }
  function ascPart(b, c) {
    c.skip(4); const name = c.str(), loc = c.str();
    b.parts.push({ name: name, side: loc === "(T)" ? "T" : "B", th: false, pins: [] });
  }
  function ascPin(b, c, nameFn) {
    if (!b.parts.length) return;
    c.int(); const nm = nameFn(c);
    const x = c.num() * 1000, y = c.num() * 1000; c.int();
    const net = c.str(), probe = c.int();
    const pi = b.parts.length - 1;
    b.pins.push({ x: x, y: y, part: pi, side: b.parts[pi].side, net: net, probe: probe, name: nm });
  }
  function ascNail(b, c) {
    c.skip(1); const probe = c.int(), x = c.num() * 1000, y = c.num() * 1000; c.int(); c.str();
    const loc = c.str(); c.str(); const net = c.str();
    b.nails.push({ probe: probe, x: x, y: y, side: loc === "(T)" ? "T" : "B", net: net });
  }
  function parseBDV(u8) {
    // OBV always decodes; a few BDV files are already plain text, so keep those as they are
    const plain = hasStr(u8, "<<pins.asc>>");
    const b = newBoard(plain ? "BDV (plain)" : "BDV (Honhan)");
    const lines = splitLines(decodeText(plain ? u8 : decodeBDV(u8)));
    let block = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/^\s+/, ""); if (!line) continue;
      const L = line.replace(/\s+$/, "");
      if (L === "<<format.asc>>") { block = 1; i += 8; continue; }
      if (L === "<<pins.asc>>") { block = 2; i += 8; continue; }
      if (L === "<<nails.asc>>") { block = 3; i += 7; continue; }
      const c = new Cur(line);
      if (block === 1) b.outline.push([c.num() * 1000, c.num() * 1000]);
      else if (block === 2) { if (line.indexOf("Part") === 0) ascPart(b, c); else ascPin(b, c, x => x.str()); }
      else if (block === 3) ascNail(b, c);
    }
    if (!block) throw new Error("No BDV sections found");
    return b;
  }
  // ASC: three files picked together (format.asc, pins.asc, nails.asc)
  function parseASC(files) {
    const b = newBoard("ASC (format / pins / nails .asc)");
    const get = n => files.find(f => f.name.toLowerCase() === n);
    const run = (f, skip, fn) => {
      if (!f) return false;
      const lines = splitLines(decodeText(f.data)); let first = true;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].replace(/^\s+/, ""); if (!line) continue;
        if (first) { first = false; i += skip; continue; }
        fn(line, new Cur(line));
      }
      return true;
    };
    const okF = run(get("format.asc"), 7, (l, c) => b.outline.push([c.num() * 1000, c.num() * 1000]));
    const okP = run(get("pins.asc"), 7, (l, c) => { if (l.indexOf("Part") === 0) ascPart(b, c); else ascPin(b, c, x => x.str2()); });
    run(get("nails.asc"), 6, (l, c) => ascNail(b, c));
    if (!okP) throw new Error("ASC boards need pins.asc (and format.asc, nails.asc). Pick all of them together.");
    if (!okF) b.outline = [];
    return b;
  }

  /* ---------- BVR (BVRAW_FORMAT_1, tab separated) ---------- */
  function parseBVR(u8) {
    const b = newBoard("BVR (BVRAW 1)");
    const lines = splitLines(decodeText(u8));
    let block = 0, ppn = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/^\s+/, ""); if (!line) continue;
      const L = line.replace(/\s+$/, "");
      if (L === "<<Layout>>") { block = 1; i += 1; continue; }
      if (L === "<<Pin>>") { block = 2; i += 1; continue; }
      if (L === "<<Nail>>") { block = 3; i += 1; continue; }
      const c = new Cur(line);
      if (block === 1) {
        const x = Math.trunc(c.num() * 1000); if (c.s[c.p] === ",") c.p++;
        b.outline.push([x, Math.trunc(c.num() * 1000)]);
      } else if (block === 2) {
        const name = c.str(), loc = c.str(), side = loc === "(T)" ? "T" : "B";
        if (name !== ppn) { b.parts.push({ name: name, side: side, th: false, pins: [] }); ppn = name; }
        c.int(); const pn = c.str();
        const x = Math.trunc(c.num() * 1000), y = Math.trunc(c.num() * 1000); c.int();
        const net = c.str();
        b.pins.push({ x: x, y: y, part: b.parts.length - 1, side: side, net: net, name: pn, num: pn });
      } else if (block === 3) {
        const t = line.indexOf("\t"); c.p = t < 0 ? line.length : t + 1;
        const x = Math.trunc(c.num() * 1000), y = Math.trunc(c.num() * 1000); c.int(); c.str();
        const loc = c.str(); c.str(); const net = c.str();
        b.nails.push({ x: x, y: y, side: loc === "(T)" ? "T" : "B", net: net, probe: b.nails.length + 1 });
      }
    }
    if (!block) throw new Error("No BVR sections found");
    return b;
  }

  /* ---------- BVR3 (BVRAW_FORMAT_3, keyword per line) ---------- */
  function parseBVR3(u8) {
    const b = newBoard("BVR3 (BVRAW 3)");
    let part = { pins: [] }, pin = {}, segs = [];
    const S = s => s === "T" ? "T" : s === "B" ? "B" : "O";
    for (let line of splitLines(decodeText(u8))) {
      line = line.replace(/^\s+/, "").replace(/\s+$/, ""); if (!line) continue;
      const sp = line.indexOf(" "), k = sp < 0 ? line : line.slice(0, sp), c = new Cur(sp < 0 ? "" : line.slice(sp + 1));
      switch (k) {
        case "PART_NAME": part.name = c.str(); break;
        case "PART_SIDE": part.side = S(c.str()); break;
        case "PART_ORIGIN": part.ox = Math.trunc(c.num()); part.oy = Math.trunc(c.num()); break;
        case "PART_MOUNT": part.th = c.str() !== "SMD"; break;
        case "PIN_NUMBER": pin.num = c.str(); break;
        case "PIN_NAME": pin.name = c.str(); break;
        case "PIN_SIDE": pin.side = S(c.str()); break;
        case "PIN_ORIGIN": pin.x = Math.trunc(c.num()) + (part.ox || 0); pin.y = Math.trunc(c.num()) + (part.oy || 0); break;
        case "PIN_RADIUS": pin.r = c.num(); break;
        case "PIN_NET": pin.net = c.str(); break;
        case "PIN_END":
          pin.part = b.parts.length; if (!pin.side) pin.side = part.side || "O";
          pin.x = pin.x || 0; pin.y = pin.y || 0; pin.net = pin.net || "";
          b.pins.push(pin); pin = {}; break;
        case "PART_END":
          b.parts.push({ name: part.name || "?", side: part.side || "O", th: !!part.th, pins: [] }); part = { pins: [] }; break;
        case "OUTLINE_POINTS": {
          let v = []; while (c.p < c.s.length) { const p0 = c.p, n = c.num(); if (c.p === p0) break; v.push(Math.trunc(n)); }
          for (let i = 0; i + 1 < v.length; i += 2) b.outline.push([v[i], v[i + 1]]); break; }
        case "OUTLINE_SEGMENTED": {
          let v = []; while (c.p < c.s.length) { const p0 = c.p, n = c.num(); if (c.p === p0) break; v.push(Math.trunc(n)); }
          for (let i = 0; i + 3 < v.length; i += 4) segs.push([[v[i], v[i + 1]], [v[i + 2], v[i + 3]]]); break; }
      }
    }
    if (segs.length) chainSegments(segs, b.outline);
    if (!b.parts.length && !b.outline.length) throw new Error("No BVR3 parts found");
    return b;
  }
  // join loose outline segments into a path (same idea as OBV BVR3File)
  function chainSegments(segs, out) {
    const md = (a, c) => Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]);
    const eq = (a, c) => a[0] === c[0] && a[1] === c[1];
    const first = segs.shift(); out.push(first[0], first[1]);
    let start = first[0], end = first[1];
    while (!eq(start, end) && segs.length) {
      let k = segs.findIndex(s => eq(end, s[0]) || eq(end, s[1]));
      if (k >= 0) { const s = segs.splice(k, 1)[0]; end = eq(end, s[0]) ? s[1] : s[0]; out.push(end); continue; }
      let best = 0, bd = Infinity;
      segs.forEach((s, i) => { const d = Math.min(md(end, s[0]), md(end, s[1])); if (d < bd) { bd = d; best = i; } });
      const s = segs[best], ds = md(end, start), d0 = md(end, s[0]), d1 = md(end, s[1]);
      if (ds <= d0 && ds <= d1) { out.push(start); break; }
      segs.splice(best, 1);
      if (d0 <= d1) { out.push(s[0], s[1]); end = s[1]; } else { out.push(s[1], s[0]); end = s[0]; }
    }
  }

  /* ---------- CAD (COMP / C_PIN / NET / N_VIA) ---------- */
  /* Mentor Boardstation neutral file (.cad / .neu): COMP + C_PIN records (OpenBoardView's CAD reader),
   * plus B_UNITS (inches, mils or mm; inches when missing), the pin side field, $NONE$ for no net,
   * part number / device from COMP, and the side of an unplaced COMP taken from its pins (as TRACE does). */
  function mnTokens(line) {
    const out = [], re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m;
    while ((m = re.exec(line))) out.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
    return out;
  }
  function parseCAD(u8) {
    const b = newBoard("Mentor Neutral (C_PIN)");
    const ids = {}; let net = "", any = false, unit = 1000, cur = -1;
    const MN_UNITS = { INCHES: 1000, INCH: 1000, MILS: 1, MIL: 1, MM: 1 / 0.0254 };
    const pending = []; // pins are scaled at the end, B_UNITS can come late
    for (let line of splitLines(decodeText(u8))) {
      line = line.replace(/^\s+/, ""); if (!line || line[0] === "#") continue;
      const f = mnTokens(line), k = f[0];
      if (k === "B_UNITS") { const u = MN_UNITS[String(f[1] || "").replace(/\.$/, "").toUpperCase()]; if (u) unit = u; }
      else if (k === "COMP") {
        any = true; const name = f[1]; if (!name) continue;
        const placed = f.length >= 9, side = placed ? (f[7] === "1" ? "T" : f[7] === "2" ? "B" : "") : "";
        b.parts.push({ name: name, side: side || "T", sideUnknown: !side, th: false, pins: [], pn: f[2] || "", device: f[3] || "" });
        cur = ids[name] = b.parts.length - 1;
      } else if (k === "C_PIN") {
        any = true; let pn = f[1] || ""; const dash = pn.indexOf("-");
        const num = dash >= 0 ? pn.slice(dash + 1) : ""; if (dash >= 0) pn = pn.slice(0, dash);
        let pi = ids[pn]; if (pi === undefined) pi = cur; if (pi < 0 || pi === undefined) continue;
        const part = b.parts[pi];
        const ps = f[5] === "1" ? "T" : f[5] === "2" ? "B" : "";
        if (ps && part.sideUnknown) { part.side = ps; part.sideUnknown = false; }
        let n = f.length >= 9 ? f[8] : f[f.length - 1] || ""; if (n.indexOf("/") === 0) n = n.slice(1); if (n === "$NONE$") n = "";
        pending.push({ x: parseFloat(f[2]), y: parseFloat(f[3]), part: pi, side: ps || part.side, net: n, num: num });
      } else if (k === "NET") {
        let n = f[1] || ""; if (n.indexOf("/") === 0) n = n.slice(1); net = n;
      } else if (k === "N_VIA") {
        pending.push({ via: true, x: parseFloat(f[1]), y: parseFloat(f[2]), side: f[4] === "1" ? "T" : "B", net: net });
      }
    }
    if (!any) throw new Error("No CAD parts found");
    pending.forEach(p => {
      p.x *= unit; p.y *= unit;
      if (p.via) { delete p.via; p.probe = b.nails.length + 1; b.nails.push(p); } else b.pins.push(p);
    });
    b.parts.forEach(p => { delete p.sideUnknown; });
    if (b.pins.length) { // outline = pin bounds + margin (OBV gen_outline)
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      b.pins.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
      x0 -= 20; y0 -= 20; x1 += 20; y1 += 20;
      b.outline = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
    }
    return b;
  }

  /* ---------- GenCAD 1.4 (.cad) ----------
   * Same rules as OpenBoardView's GenCADFile.cpp (units, shape pins placed with the component's
   * rotation / MIRRORX / MIRRORY / FLIP, padstack sides, nets from $SIGNALS, vias from $ROUTES),
   * written as a line reader instead of OBV's grammar parser. */
  function gcTokens(line) {
    const out = []; const re = /"((?:[^"\\]|\\.)*)"|(\S+)/g; let m;
    while ((m = re.exec(line))) out.push(m[1] !== undefined ? m[1] : m[2]);
    return out;
  }
  function parseGenCAD(u8) {
    const b = newBoard("GenCAD");
    let unit = "THOU", userUnit = 1, sec = "";
    const pads = {}, padstacks = {}, shapes = {}, comps = [], sig = {}, vias = [], segs = [];
    let curPad = null, curStack = null, curShape = null, curComp = null, curSig = null, curRoute = null;
    const lines = splitLines(decodeText(u8));
    const conv = v => {
      v = parseFloat(v); if (!isFinite(v)) return NaN;
      switch (unit) {
        case "INCH": return v * 1000; case "MM": return v * 100 / 2.54; case "MM100": return v / 2.54;
        case "USER": return userUnit * v / 1000; case "USERCM": return userUnit * v * 10 / 2.54; case "USERMM": return userUnit * v / 2.54;
        default: return v;
      }
    };
    for (let raw of lines) {
      const line = raw.trim(); if (!line) continue;
      if (line[0] === "$") { const k = line.toUpperCase().split(/\s+/)[0]; sec = k.startsWith("$END") ? "" : k.slice(1); curPad = curStack = curShape = curComp = curSig = curRoute = null; continue; }
      const T = gcTokens(line), K = (T[0] || "").toUpperCase();
      if (sec === "HEADER") {
        if (K === "UNITS") {
          const u = (T[1] || "").toUpperCase();
          if (u === "USERM") { unit = "USERCM"; userUnit = parseFloat(T[2]) || 1; }
          else if (u === "USER" || u === "USERMM") { unit = u; userUnit = parseFloat(T[2]) || 1; }
          else unit = u;
        }
      } else if (sec === "BOARD") {
        if (K === "LINE") segs.push([[conv(T[1]), conv(T[2])], [conv(T[3]), conv(T[4])]]);
        else if (K === "RECTANGLE") { const x = conv(T[1]), y = conv(T[2]), w = conv(T[3]), h = conv(T[4]); segs.push([[x, y], [x, y + h]], [[x, y + h], [x + w, y + h]], [[x + w, y + h], [x + w, y]], [[x + w, y], [x, y]]); }
        else if (K === "ARC") arcSegs([conv(T[1]), conv(T[2])], [conv(T[3]), conv(T[4])], [conv(T[5]), conv(T[6])], segs);
        else if (K === "CIRCLE") { const c = [conv(T[1]), conv(T[2])], r = conv(T[3]); for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI, a2 = (i + 1) / 48 * 2 * Math.PI; segs.push([[c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], [c[0] + r * Math.cos(a2), c[1] + r * Math.sin(a2)]]); } }
      } else if (sec === "PADS") {
        if (K === "PAD") { curPad = pads[T[1]] = { r: 0 }; }
        else if (curPad && K === "CIRCLE") curPad.r = Math.max(curPad.r, conv(T[3]));
        else if (curPad && K === "RECTANGLE") curPad.r = Math.max(curPad.r, Math.min(conv(T[3]), conv(T[4])) / 2);
        else if (curPad && K === "LINE") { const w = Math.hypot(conv(T[3]) - conv(T[1]), conv(T[4]) - conv(T[2])); if (!curPad.r) curPad.r = w / 4; }
      } else if (sec === "PADSTACKS") {
        if (K === "PADSTACK") curStack = padstacks[T[1]] = { drill: parseFloat(T[2]) > 0, top: false, bot: false, r: 0 };
        else if (curStack && K === "PAD") { const L = (T[2] || "").toUpperCase(); if (L === "TOP") curStack.top = true; if (L === "BOTTOM") curStack.bot = true; const pd = pads[T[1]]; if (pd && pd.r > curStack.r) curStack.r = pd.r; }
      } else if (sec === "SHAPES") {
        if (K === "SHAPE") curShape = shapes[T[1]] = { pins: [] };
        else if (curShape && K === "PIN") curShape.pins.push({ name: T[1], pad: T[2], x: conv(T[3]), y: conv(T[4]) });
      } else if (sec === "COMPONENTS") {
        if (K === "COMPONENT") { curComp = { name: T[1], x: 0, y: 0, rot: 0, side: "T", shape: null, mx: false, my: false, flip: false }; comps.push(curComp); }
        else if (curComp && K === "PLACE") { curComp.x = conv(T[1]); curComp.y = conv(T[2]); }
        else if (curComp && K === "LAYER") { const L = (T[1] || "").toUpperCase(); if (L === "BOTTOM") curComp.side = "B"; else if (L === "TOP") curComp.side = "T"; }
        else if (curComp && K === "ROTATION") curComp.rot = parseFloat(T[1]) || 0;
        else if (curComp && K === "DEVICE") curComp.device = T.slice(1).join(" ");
        else if (curComp && K === "SHAPE") { curComp.shape = T[1]; const f = T.slice(2).map(x => x.toUpperCase()); curComp.mx = f.includes("MIRRORX"); curComp.my = f.includes("MIRRORY"); curComp.flip = f.includes("FLIP"); }
      } else if (sec === "SIGNALS") {
        if (K === "SIGNAL") curSig = line.replace(/^\S+\s+/, "").replace(/^"(.*)"$/, "$1");
        else if (curSig && K === "NODE") sig[T[1] + "\u0000" + T[2]] = curSig;
      } else if (sec === "ROUTES") {
        if (K === "ROUTE") curRoute = line.replace(/^\S+\s+/, "").replace(/^"(.*)"$/, "$1");
        else if (curRoute && K === "VIA") { const x = conv(T[2]), y = conv(T[3]); if (isFinite(x) && isFinite(y)) vias.push({ x: x, y: y, net: curRoute }); }
      }
    }
    if (!comps.length) throw new Error("GenCAD file has no $COMPONENTS");
    const seen = new Set();
    comps.forEach(c => {
      const sh = c.shape && shapes[c.shape];
      const key = c.side + "|" + Math.round(c.x) + "|" + Math.round(c.y) + "|" + c.shape;
      if (sh && seen.has(key)) return; seen.add(key);
      const part = { name: c.name, side: c.side, th: false, pins: [], device: c.device };
      const pi = b.parts.length; b.parts.push(part);
      if (!sh) return;
      part.th = sh.pins.some(p => padstacks[p.pad] && padstacks[p.pad].drill);
      if (part.th) part.side = "O";
      let a = c.rot * Math.PI / 180; const sx = c.mx ? -1 : 1, sy = c.my ? -1 : 1;
      if (sx * sy === -1) a = Math.PI - a;
      const co = Math.cos(a), si = Math.sin(a);
      sh.pins.forEach(sp => {
        const ps = padstacks[sp.pad];
        let side = ps ? (ps.top && ps.bot ? "O" : ps.top ? "T" : ps.bot ? "B" : "O") : part.side;
        if (c.flip) side = side === "T" ? "B" : side === "B" ? "T" : side;
        const r = ps && ps.r ? ps.r : pads[sp.pad] && pads[sp.pad].r ? pads[sp.pad].r : 0;
        b.pins.push({ x: c.x + sx * (sp.x * co - sp.y * si), y: c.y + sy * (sp.x * si + sp.y * co), part: pi, side: side,
          net: sig[c.name + "\u0000" + sp.name] || "", num: sp.name, r: r > 0.5 ? r : 0 });
      });
    });
    vias.forEach((v, i) => b.nails.push({ x: v.x, y: v.y, side: "O", net: v.net, probe: i + 1, via: true }));
    if (segs.length) b.loopsPre = chainAll(segs);
    return b;
  }
  function arcSegs(p1, p2, pc, out) {
    const r = Math.hypot(p1[0] - pc[0], p1[1] - pc[1]);
    let a0 = Math.atan2(p1[1] - pc[1], p1[0] - pc[0]), a1 = Math.atan2(p2[1] - pc[1], p2[0] - pc[0]);
    if (a1 <= a0) a1 += 2 * Math.PI;
    let prev = p1; for (let a = a0 + 0.1; a < a1; a += 0.1) { const q = [pc[0] + r * Math.cos(a), pc[1] + r * Math.sin(a)]; out.push([prev, q]); prev = q; }
    out.push([prev, p2]);
  }
  // join loose segments into as many closed paths as they make
  function chainAll(segs) {
    const loops = [], near = (a, c) => Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) < 0.6;
    segs = segs.filter(s => isFinite(s[0][0]) && isFinite(s[1][0]));
    while (segs.length) {
      const f = segs.shift(), L = [f[0], f[1]]; let end = f[1], grew = true;
      while (grew && !near(end, L[0])) {
        grew = false;
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (near(end, s[0])) { end = s[1]; } else if (near(end, s[1])) { end = s[0]; } else continue;
          L.push(end); segs.splice(i, 1); grew = true; break;
        }
      }
      loops.push(L);
    }
    return loops;
  }


  /* ---------- Fabmaster FATF (.cad / .fab): Allegro extract rows A! (columns), J! (units), S! (data) ----------
   * Port of the Fabmaster reader in TRACE Boardviewer (MIT, boardview/LICENSE-TRACE.txt), which follows the
   * public KiCad developer description of the format. Columns are found by name; units per section from the
   * J row (mils when missing). Pads: first copper record of the padstack, a drill record makes it through-hole. */
  const FAB_UNIT = { MILS: 1, MIL: 1, THOU: 1, INCHES: 1000, INCH: 1000, MILLIMETERS: 1 / 0.0254, MILLIMETER: 1 / 0.0254, MM: 1 / 0.0254, MICRONS: 0.001 / 0.0254, MICRON: 0.001 / 0.0254, CENTIMETERS: 10 / 0.0254, CENTIMETER: 10 / 0.0254, CM: 10 / 0.0254 };
  const fabUnit = w => FAB_UNIT[String(w).trim().toUpperCase()];
  const fabNorm = n => n.replace(/[\s_]+/g, "").toUpperCase();
  function fabKind(names) {
    const has = (...c) => c.every(x => names.has(x));
    if (has("PINX", "PINY")) return "pins";
    if (has("PADNAME", "LAYER")) return "padstacks";
    if (has("PADSHAPENAME", "GRAPHICDATANAME")) return "padshapes";
    if (has("GRAPHICDATANAME", "SUBCLASS")) return "graphics";
    if (has("VIAX", "VIAY")) return "vias";
    if (has("NETNAME", "REFDES") && (names.has("PINNUMBER") || names.has("PINNAME"))) return "nets";
    if (names.has("REFDES") && !names.has("NETNAME") && (names.has("SYMX") || names.has("COMPCLASS") || names.has("SYMNAME") || names.has("SYMMIRROR"))) return "components";
    return "other";
  }
  function fabFields(line) {
    const out = [], n = line.length; let at = 0;
    for (;;) {
      let v, next;
      if (line[at] === '"' && line.indexOf('"', at + 1) >= 0) {
        let i = at + 1, acc = "";
        for (;;) {
          const q = line.indexOf('"', i);
          if (q < 0) { acc += line.slice(i); i = n; break; }
          acc += line.slice(i, q);
          if (line[q + 1] === '"') { acc += '"'; i = q + 2; continue; }
          i = q + 1; break;
        }
        const bang = line.indexOf("!", i); acc += bang < 0 ? line.slice(i) : line.slice(i, bang);
        v = acc; next = bang < 0 ? -1 : bang + 1;
      } else {
        if (line[at] === '"') at++;
        const bang = line.indexOf("!", at); v = bang < 0 ? line.slice(at) : line.slice(at, bang); next = bang < 0 ? -1 : bang + 1;
      }
      out.push(v);
      if (next < 0 || next >= n) break;
      at = next;
    }
    return out;
  }
  const FAB_ROW = /^[ \t]*[AJSajs]!/;
  function isFabmaster(u8) {
    if (u8.length < 6) return false;
    const head = decodeText(u8.subarray(0, 16384));
    if (head.slice(0, 1024).indexOf("\0") >= 0) return false;
    let first = true, sig = 0, units = false, after = false, banner = 0;
    for (const line of splitLines(head)) {
      if (!line.trim()) continue;
      if (!FAB_ROW.test(line)) { if (first && ++banner > 8) return false; after = false; continue; }
      const t = line.trimStart()[0].toUpperCase();
      if (first && t !== "A") return false;
      first = false;
      if (t === "A") { if (fabKind(new Set(fabFields(line.trimStart()).slice(1).map(fabNorm))) !== "other") sig++; after = true; }
      else if (t === "J" && after) { units = true; after = false; }
      else after = false;
    }
    return sig > 0 && units;
  }
  function parseFabmaster(u8) {
    const text = decodeText(u8);
    const comps = new Map(), pins = [], netOf = new Map(), stacks = new Map(), shapes = new Map(), vias = [];
    const outline = { OUTLINE: [], DESIGNOUTLINE: [] };
    let fileUnit, sec = null;
    const unitFor = c => sec.colUnit.has(c) ? sec.colUnit.get(c) : sec.unit != null ? sec.unit : fileUnit != null ? fileUnit : 1;
    const cell = (f, c) => c === undefined ? "" : (f[c + 1] || "").trim();
    const num = (f, c) => { const v = cell(f, c); if (!v) return undefined; const x = Number(v); return isFinite(x) ? x : undefined; };
    const len = (f, c) => { const v = num(f, c); return v === undefined ? undefined : v * unitFor(c); };
    for (const raw of splitLines(text)) {
      if (!raw.trim()) continue;
      if (!FAB_ROW.test(raw)) { const m = /^\s*UNIT:\s*(\w+)/i.exec(raw); if (m && fabUnit(m[1])) fileUnit = fabUnit(m[1]); continue; }
      const f = fabFields(raw.trimStart()), t = f[0].toUpperCase();
      if (t === "A") {
        const index = new Map(); f.slice(1).forEach((n, c) => { const k = fabNorm(n); if (k && !index.has(k)) index.set(k, c); });
        sec = { kind: fabKind(new Set(index.keys())), index, colUnit: new Map(), unit: null };
        continue;
      }
      if (!sec) continue;
      if (t === "J") { f.slice(1).forEach((w, c) => { const u = fabUnit(w); if (u) { sec.colUnit.set(c, u); if (sec.unit == null) sec.unit = u; } }); continue; }
      const col = n => sec.index.get(n);
      if (sec.kind === "components") {
        const ref = cell(f, col("REFDES")); if (!ref || comps.has(ref)) continue;
        comps.set(ref, { ref, symbol: cell(f, col("SYMNAME")), side: cell(f, col("SYMMIRROR")).toUpperCase() === "YES" ? "B" : "T",
          value: cell(f, col("COMPVALUE")), pn: cell(f, col("COMPPARTNUMBER")) || cell(f, col("COMPDEVICELABEL")), type: cell(f, col("SYMTYPE")).toUpperCase() });
      } else if (sec.kind === "pins") {
        const x = len(f, col("PINX")), y = len(f, col("PINY")); if (x === undefined || y === undefined) continue;
        const name = cell(f, col("PINNAME")), number = cell(f, col("PINNUMBER"));
        pins.push({ ref: cell(f, col("REFDES")), symbol: cell(f, col("SYMNAME")), mirror: col("SYMMIRROR") === undefined ? undefined : cell(f, col("SYMMIRROR")).toUpperCase() === "YES",
          num: number || name, name: name || number, x, y, stack: cell(f, col("PADSTACKNAME")), net: cell(f, col("NETNAME")) });
      } else if (sec.kind === "nets") {
        const net = cell(f, col("NETNAME")), ref = cell(f, col("REFDES")), pin = cell(f, col("PINNUMBER")) || cell(f, col("PINNAME"));
        if (net && ref && !netOf.has(ref + "\0" + pin)) netOf.set(ref + "\0" + pin, net);
      } else if (sec.kind === "padstacks") {
        const name = cell(f, col("PADNAME")); if (!name) continue;
        let st = stacks.get(name); if (!st) stacks.set(name, st = []);
        if (st.length > 4096) continue;
        const layer = cell(f, col("LAYER")), shape = cell(f, col("PADSHAPE1")).toUpperCase();
        const w = len(f, col("PADWIDTH")) || 0, h = len(f, col("PADHGHT")) || 0;
        let drill = 0;
        if (layer.toUpperCase() === "~DRILL") drill = w > 0 ? w : (isFinite(Number(shape)) && shape ? Number(shape) * unitFor(col("PADSHAPE1")) : 0);
        st.push({ layer, shape, w, h, shapeName: cell(f, col("PADSHAPENAME")).toUpperCase(), drill });
      } else if (sec.kind === "padshapes") {
        const name = cell(f, col("PADSHAPENAME")).toUpperCase(), prim = cell(f, col("GRAPHICDATANAME")).toUpperCase(); if (!name) continue;
        const v = i => len(f, col("GRAPHICDATA" + i)); const pts = [];
        if (prim === "LINE" || prim === "RECTANGLE") { const a = [v(1), v(2), v(3), v(4)]; if (a.every(q => q !== undefined)) pts.push([a[0], a[1]], [a[2], a[3]]); }
        else if (prim === "CIRCLE") { const cx = v(1), cy = v(2), d = v(3); if (cx !== undefined && cy !== undefined && d !== undefined) pts.push([cx - d / 2, cy - d / 2], [cx + d / 2, cy + d / 2]); }
        else if (prim === "FIG_RECTANGLE" || prim === "SQUARE") { const cx = v(1), cy = v(2), w = v(3), h = v(4); if ([cx, cy, w, h].every(q => q !== undefined)) pts.push([cx - w / 2, cy - h / 2], [cx + w / 2, cy + h / 2]); }
        if (!pts.length) continue;
        let bb = shapes.get(name); if (!bb) shapes.set(name, bb = [Infinity, Infinity, -Infinity, -Infinity]);
        pts.forEach(q => { bb[0] = Math.min(bb[0], q[0]); bb[1] = Math.min(bb[1], q[1]); bb[2] = Math.max(bb[2], q[0]); bb[3] = Math.max(bb[3], q[1]); });
      } else if (sec.kind === "graphics") {
        const key = cell(f, col("SUBCLASS")).toUpperCase().replace(/[^A-Z0-9]/g, ""), bucket = outline[key]; if (!bucket) continue;
        const klass = cell(f, col("CLASS")).toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (cell(f, col("REFDES")) || (klass && klass !== "BOARDGEOMETRY")) continue;
        const name = cell(f, col("GRAPHICDATANAME")).toUpperCase(), n = name === "ARC" ? 6 : name === "LINE" || name === "RECTANGLE" ? 4 : name === "CIRCLE" ? 3 : 0;
        if (!n) continue;
        const vals = []; for (let i = 1; i <= n; i++) { const q = len(f, col("GRAPHICDATA" + i)); vals.push(q === undefined ? NaN : q); }
        bucket.push({ name, v: vals, dir: cell(f, col("GRAPHICDATA9")).toUpperCase() });
      } else if (sec.kind === "vias") {
        const x = len(f, col("VIAX")), y = len(f, col("VIAY")); if (x === undefined || y === undefined) continue;
        vias.push({ x, y, net: cell(f, col("NETNAME")) });
      }
    }
    if (!pins.length) throw new Error("Fabmaster: no pin section with PIN_X/PIN_Y columns was found, so no pad has a position.");
    const b = newBoard("Fabmaster (FATF)"), partIdx = new Map(), bySym = new Map();
    comps.forEach(c => { const l = bySym.get(c.symbol); if (l) l.push(c); else bySym.set(c.symbol, [c]); });
    const partFor = row => {
      let c = row.ref ? comps.get(row.ref) : undefined;
      if (!c && !row.ref && row.symbol) { const l = bySym.get(row.symbol); if (l && l.length === 1) c = l[0]; }
      const key = c ? c.ref : (row.ref || row.symbol || "(unnamed)");
      if (!partIdx.has(key)) {
        partIdx.set(key, b.parts.length);
        b.parts.push({ name: key, side: c ? c.side : row.mirror ? "B" : "T", th: false, pins: [], device: c ? (c.value || c.symbol) : row.symbol, pn: c ? c.pn : "" });
      }
      return partIdx.get(key);
    };
    pins.forEach(row => {
      const pi = partFor(row), part = b.parts[pi], st = row.stack ? stacks.get(row.stack) : undefined;
      const copper = st ? st.filter(q => q.layer[0] !== "~") : [], through = !!st && st.some(q => q.drill > 0);
      const outer = new Set(copper.map(q => q.layer.trim().toUpperCase()).filter(l => l === "TOP" || l === "BOTTOM"));
      const stackSide = outer.size === 1 ? [...outer][0] : undefined, mirrored = part.side === "B";
      const side = through ? "O" : stackSide ? ((mirrored === (stackSide === "BOTTOM")) ? "T" : "B") : part.side;
      const sized = q => q.w > 0 || q.h > 0 || q.shapeName;
      const prim = (stackSide ? copper.find(q => q.layer.trim().toUpperCase() === stackSide && sized(q)) : undefined) || copper.find(sized) || copper[0];
      let r = 0;
      if (prim) {
        let w = prim.w, h = prim.h;
        if (prim.shape === "SHAPE") { const bb = shapes.get(prim.shapeName); if (bb && bb[2] >= bb[0]) { w = bb[2] - bb[0]; h = bb[3] - bb[1]; } }
        else if (prim.shape === "CIRCLE" || prim.shape === "ROUND" || prim.shape === "SQUARE") { w = h = w > 0 ? w : h; }
        if (w > 0 && h > 0) r = Math.min(w, h) / 2;
      }
      if (through) part.th = true;
      b.pins.push({ x: row.x, y: row.y, r: r, part: pi, side: side, net: row.net || netOf.get(part.name + "\0" + row.num) || "", num: row.num, name: row.name !== row.num ? row.name : "", probe: 0 });
    });
    vias.forEach((v, i) => b.nails.push({ x: v.x, y: v.y, side: "O", net: v.net, probe: i + 1, via: true }));
    const prims = outline.OUTLINE.length ? outline.OUTLINE : outline.DESIGNOUTLINE, segs = [];
    prims.forEach(p => {
      const v = p.v, ok = n => v.slice(0, n).every(isFinite);
      if (p.name === "LINE" && ok(4)) segs.push([[v[0], v[1]], [v[2], v[3]]]);
      else if (p.name === "ARC" && ok(6)) {
        const ccw = p.dir === "COUNTERCLOCKWISE" || p.dir === "CCW";
        if (ccw) arcSegs([v[0], v[1]], [v[2], v[3]], [v[4], v[5]], segs); else arcSegs([v[2], v[3]], [v[0], v[1]], [v[4], v[5]], segs);
      } else if (p.name === "RECTANGLE" && ok(4)) segs.push([[v[0], v[1]], [v[2], v[1]]], [[v[2], v[1]], [v[2], v[3]]], [[v[2], v[3]], [v[0], v[3]]], [[v[0], v[3]], [v[0], v[1]]]);
      else if (p.name === "CIRCLE" && ok(3) && v[2] > 0) { const c = [v[0], v[1]], rr = v[2] / 2; arcSegs([c[0] + rr, c[1]], [c[0] + rr, c[1] - 1e-9], c, segs); }
    });
    if (segs.length) b.loopsPre = chainAll(segs);
    else {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      b.pins.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
      x0 -= 40; y0 -= 40; x1 += 40; y1 += 40; b.outline = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
    }
    return b;
  }

  /* ---------- ASUS .fz (and plain zlib .fz) ----------
   * Port of OpenBoardView's FZFile.cpp: RC6-based stream decode, two zlib parts (board data and
   * parts list), '!' separated records. Like OpenBoardView, no decryption key is shipped:
   * encrypted files need a key that the user enters (kept in their browser only). */
  const FZ_PARITY = [0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1];
  function parseFzKey(text) {
    const w = String(text || "").match(/(0x)?[0-9a-f]{1,8}/gi) || [];
    if (w.length !== 44) return null;
    const k = w.map(x => parseInt(x.replace(/^0x/i, ""), 16) >>> 0);
    return fzKeyOk(k) ? k : null;
  }
  function fzKeyOk(k) {
    if (!k || k.length !== 44) return false;
    for (let i = 0; i < 44; i++) { let t = k[i] >>> 0; t ^= t >>> 16; t ^= t >>> 8; t ^= t >>> 4; t ^= t >>> 2; t ^= t >>> 1; if (((~t) & 1) !== FZ_PARITY[i]) return false; }
    return true;
  }
  const rotl = (x, n) => { n &= 31; return ((x << n) | (x >>> (32 - n))) >>> 0; };
  function fzDecode(src, key) {
    const out = new Uint8Array(src.length), ib = new Uint8Array(16), r = 20;
    let A = 0, B = 0, C = 0, D = 0;
    for (let pos = 0; pos < src.length; pos++) {
      B = (B + key[0]) >>> 0; D = (D + key[1]) >>> 0;
      for (let i = 1; i <= r; i++) {
        const t = rotl(Math.imul(B, (2 * B + 1) >>> 0) >>> 0, 5), u = rotl(Math.imul(D, (2 * D + 1) >>> 0) >>> 0, 5);
        const a = (rotl((A ^ t) >>> 0, u) + key[2 * i]) >>> 0, c = (rotl((C ^ u) >>> 0, t) + key[2 * i + 1]) >>> 0;
        A = B; B = c; C = D; D = a;
      }
      A = (A + key[2 * r + 2]) >>> 0;
      const cur = src[pos]; out[pos] = cur ^ (A & 0xff);
      ib.copyWithin(0, 1); ib[15] = cur;
      A = (ib[0] | ib[1] << 8 | ib[2] << 16 | ib[3] << 24) >>> 0; B = (ib[4] | ib[5] << 8 | ib[6] << 16 | ib[7] << 24) >>> 0;
      C = (ib[8] | ib[9] << 8 | ib[10] << 16 | ib[11] << 24) >>> 0; D = (ib[12] | ib[13] << 8 | ib[14] << 16 | ib[15] << 24) >>> 0;
    }
    return out;
  }
  function inflate(u8) {
    const F = G.fflate; if (!F) throw new Error("The unzip helper did not load.");
    // PWLimits (pcb-workbench/pw-limits.js) stops zip bombs; fall back to plain unzip if it is not loaded
    return G.PWLimits ? G.PWLimits.inflateCapped(F, u8) : F.unzlibSync(u8);
  }
  const isZlib = (a, b) => a === 0x78 && (b === 0x9c || b === 0xda || b === 0x01 || b === 0x5e);
  function parseFZ(u8, opts) {
    let buf = u8, enc = false;
    if (!isZlib(u8[4], u8[5])) {
      const key = opts && opts.fzKey;
      if (!fzKeyOk(key)) { const e = new Error("This .fz file is encrypted. OpenBoardView and this viewer need the ASUS FZ key to open it; this site does not ship that key. Paste the 44-number key below if you have it; it is checked and kept only in this browser."); e.needKey = true; throw e; }
      buf = fzDecode(u8, key); enc = true;
      if (!isZlib(buf[4], buf[5])) throw new Error("The key did not open this .fz file (wrong key or a different FZ variant).");
    }
    const n = buf.length, dlen = (buf[n - 1] << 24 | buf[n - 2] << 16 | buf[n - 3] << 8 | buf[n - 4]) >>> 0;
    if (dlen > n) throw new Error("This .fz file looks damaged (bad length).");
    const cEnd = n - dlen + 4;
    let content, descr = null;
    try { content = decodeText(inflate(buf.subarray(4, cEnd))); } catch (e) { throw new Error("This .fz file could not be unpacked (" + e.message + ")."); }
    try { descr = decodeText(inflate(buf.subarray(cEnd, n))); } catch (e) { descr = null; }
    const b = newBoard(enc ? "FZ (ASUS, encrypted)" : "FZ (ASUS)");
    let mult = 1, block = 0; const ids = {};
    for (let line of splitLines(content.replace(/,/g, "."))) {
      line = line.trim(); if (!line) continue;
      if (line === "UNIT:millimeters") { mult = 1 / 0.0254; continue; }
      if (line[0] === "A") {
        const h = line.slice(2);
        block = h.startsWith("REFDES") ? 1 : h.startsWith("NET_NAME") ? 2 : h.startsWith("TESTVIA") ? 3 : -1; continue;
      }
      if (line[0] !== "S") continue;
      const f = line.slice(2).split("!");
      if (block === 1) {
        const name = f[0].trim(); if (!name) continue;
        b.parts.push({ name: name, side: f[3] === "YES" ? "B" : "T", th: false, pins: [] }); ids[name] = b.parts.length - 1;
      } else if (block === 2) {
        const pi = ids[f[1]]; if (pi === undefined) continue;
        const snum = f[2] || "", num = snum.length <= 1 && (snum === "" || snum === "0") ? f[3] : snum;
        let r = parseFloat(f[7]) / 100; if (!(r >= 0.5)) r = 0.5;
        b.pins.push({ x: parseFloat(f[4]) * mult, y: parseFloat(f[5]) * mult, part: pi, side: b.parts[pi].side, net: f[0], num: num, name: f[3], probe: parseInt(f[6], 10) || 0, r: r * mult });
      } else if (block === 3) {
        const g = f.slice(1); // skip "Y"
        b.nails.push({ net: g[0], x: parseFloat(g[4]) * mult, y: parseFloat(g[5]) * mult, side: g[6] === "T" ? "T" : "B", probe: b.nails.length + 1 });
      }
    }
    // parts list: part number and description per location (shown in the part panel)
    if (descr) splitLines(descr).slice(2).forEach(line => {
      if (!line.trim() || line[0] === "s") return;
      const f = line.split("\t"); const locs = (f[3] || "").split(/[,\s]+/);
      locs.forEach(l => { const i = ids[l]; if (i !== undefined) { b.parts[i].device = (f[1] || "").trim(); b.parts[i].pn = (f[0] || "").trim(); } });
    });
    if (b.pins.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      b.pins.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
      x0 -= 20; y0 -= 20; x1 += 20; y1 += 20; b.outline = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
    }
    return b;
  }

  /* ---------- KiCad .kicad_pcb (KiCad 4/5 "module" and KiCad 6+ "footprint") ----------
   * Written for this viewer from the public KiCad file format description (S-expressions).
   * Millimetres, y down in the file -> mils, y up here. Pad positions are in the footprint frame and are
   * turned by the footprint angle (KiCad: x' = x cos a + y sin a, y' = -x sin a + y cos a, y down).
   * Copper pads become pins (net names and pin functions as written in the file), vias become probe
   * points (via: true), Edge.Cuts drawings become the outline. Nothing is guessed: a pad with no net keeps none. */
  function kicadTokens(t) {
    const out = []; let i = 0; const n = t.length;
    while (i < n) {
      const c = t.charCodeAt(i);
      if (c === 40 || c === 41) { out.push(c === 40 ? "(" : ")"); i++; continue; }
      if (c === 32 || c === 10 || c === 13 || c === 9) { i++; continue; }
      if (c === 34) {
        let j = i + 1, s = "";
        while (j < n && t.charCodeAt(j) !== 34) { if (t.charCodeAt(j) === 92 && j + 1 < n) { s += t[j + 1]; j += 2; } else s += t[j++]; }
        out.push({ q: s }); i = j + 1; continue;
      }
      let j = i; while (j < n) { const d = t.charCodeAt(j); if (d === 32 || d === 10 || d === 13 || d === 9 || d === 40 || d === 41) break; j++; }
      out.push(t.slice(i, j)); i = j;
    }
    return out;
  }
  function kicadTree(text) {
    const t = kicadTokens(text); let i = 0, depth = 0;
    function node() {
      if (t[i] !== "(") { const v = t[i++]; return typeof v === "object" ? v.q : v; }
      i++; if (++depth > 200) throw new Error("KiCad file is nested too deeply.");
      const a = [];
      while (i < t.length && t[i] !== ")") a.push(node());
      i++; depth--; return a;
    }
    while (i < t.length && t[i] !== "(") i++;
    return node();
  }
  function parseKiCad(u8) {
    const MIL = 1000 / 25.4;
    const root = kicadTree(decodeText(u8));
    if (!Array.isArray(root) || root[0] !== "kicad_pcb") throw new Error("This is not a KiCad board file.");
    const kid = (a, name) => { for (let k = 1; k < a.length; k++) { const x = a[k]; if (Array.isArray(x) && x[0] === name) return x; } return null; };
    const kids = (a, name) => a.filter(x => Array.isArray(x) && x[0] === name);
    const netNames = {};
    kids(root, "net").forEach(x => { netNames[x[1]] = x[2]; });
    const netOf = (a) => {
      const ne = kid(a, "net"); if (!ne) return "";
      if (ne.length >= 3) return ne[2] || "";
      const v = ne[1]; return netNames[v] != null ? netNames[v] : (/^\d+$/.test(v) ? "" : v || "");
    };
    const X = x => +x * MIL, Y = y => -(+y) * MIL;
    const b = { format: "KiCad", parts: [], pins: [], nails: [], outline: [] };
    const fps = root.filter(x => Array.isArray(x) && (x[0] === "module" || x[0] === "footprint"));
    fps.forEach(m => {
      const at = kid(m, "at") || ["at", 0, 0, 0];
      const fx = +at[1] || 0, fy = +at[2] || 0, a = (+at[3] || 0) * Math.PI / 180;
      const co = Math.cos(a), si = Math.sin(a);
      const layer = (kid(m, "layer") || [])[1] || "F.Cu";
      let ref = null;
      const ft = kids(m, "fp_text").find(x => x[1] === "reference"); if (ft) ref = ft[2];
      if (ref == null) { const pr = kids(m, "property").find(x => x[1] === "Reference"); if (pr) ref = pr[2]; }
      const pads = kids(m, "pad").filter(p => p[2] !== "np_thru_hole");
      if (!pads.length) return;
      const part = { name: ref || "?", side: layer === "B.Cu" ? "B" : "T", th: pads.some(p => p[2] === "thru_hole"), pins: [] };
      const val = kids(m, "fp_text").find(x => x[1] === "value") || kids(m, "property").find(x => x[1] === "Value");
      if (val) part.value = val[2];
      part.device = typeof m[1] === "string" ? m[1] : "";
      if (part.th) part.side = "O";
      const pi = b.parts.length; b.parts.push(part);
      pads.forEach(p => {
        const pa = kid(p, "at") || ["at", 0, 0], sz = kid(p, "size") || ["size", 0, 0];
        const px = +pa[1] || 0, py = +pa[2] || 0;
        const x = fx + px * co + py * si, y = fy - px * si + py * co;
        const ly = (kid(p, "layers") || []).slice(1).join(" ");
        const top = /\bF\.Cu\b|\*\.Cu/.test(ly), bot = /\bB\.Cu\b|\*\.Cu/.test(ly);
        const side = top && bot ? "O" : bot ? "B" : top ? "T" : part.side;
        const fn = kid(p, "pinfunction");
        const w = +sz[1] || 0, h = +sz[2] || w;
        b.pins.push({ x: X(x), y: Y(y), part: pi, side: side, net: netOf(p), num: String(p[1] == null ? "" : p[1]),
          name: fn && fn[1] && !/^unconnected/i.test(fn[1]) ? fn[1] : undefined, r: Math.min(w, h) / 2 * MIL || 0 });
      });
    });
    kids(root, "via").forEach((v, i) => {
      const at = kid(v, "at"); if (!at) return;
      const sz = kid(v, "size");
      b.nails.push({ x: X(at[1]), y: Y(at[2]), side: "O", net: netOf(v), probe: i + 1, via: true, r: sz ? +sz[1] / 2 * MIL : 0 });
    });
    // board outline from Edge.Cuts drawings
    const segs = [];
    const P = (q) => [X(q[1]), Y(q[2])];
    const arcPts = (cx, cy, r, a0, a1) => { const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 24))), pts = []; for (let k = 0; k <= n; k++) { const t = a0 + (a1 - a0) * k / n; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return pts; };
    const addPath = (pts) => { for (let k = 1; k < pts.length; k++) segs.push([pts[k - 1], pts[k]]); };
    root.forEach(g => {
      if (!Array.isArray(g) || !/^gr_(line|arc|rect|circle|poly)$/.test(g[0])) return;
      if ((kid(g, "layer") || [])[1] !== "Edge.Cuts") return;
      const s = kid(g, "start"), e = kid(g, "end");
      if (g[0] === "gr_line" && s && e) segs.push([P(s), P(e)]);
      else if (g[0] === "gr_rect" && s && e) { const p = P(s), q = P(e); addPath([p, [q[0], p[1]], q, [p[0], q[1]], p]); }
      else if (g[0] === "gr_circle") { const c = kid(g, "center") || s, en = e || kid(g, "end"); if (c && en) { const cc = P(c), ee = P(en), r = Math.hypot(ee[0] - cc[0], ee[1] - cc[1]); addPath(arcPts(cc[0], cc[1], r, 0, 2 * Math.PI)); } }
      else if (g[0] === "gr_poly") { const pts = kid(g, "pts"); if (pts) { const L = kids(pts, "xy").map(P); if (L.length > 1) addPath(L.concat([L[0]])); } }
      else if (g[0] === "gr_arc" && s && e) {
        const mid = kid(g, "mid");
        if (mid) { // KiCad 6+: start, mid, end on the arc
          const A = P(s), M = P(mid), B = P(e);
          const d = 2 * (A[0] * (M[1] - B[1]) + M[0] * (B[1] - A[1]) + B[0] * (A[1] - M[1]));
          if (Math.abs(d) < 1e-9) { segs.push([A, B]); return; }
          const ux = ((A[0] ** 2 + A[1] ** 2) * (M[1] - B[1]) + (M[0] ** 2 + M[1] ** 2) * (B[1] - A[1]) + (B[0] ** 2 + B[1] ** 2) * (A[1] - M[1])) / d;
          const uy = ((A[0] ** 2 + A[1] ** 2) * (B[0] - M[0]) + (M[0] ** 2 + M[1] ** 2) * (A[0] - B[0]) + (B[0] ** 2 + B[1] ** 2) * (M[0] - A[0])) / d;
          const r = Math.hypot(A[0] - ux, A[1] - uy), an = q => Math.atan2(q[1] - uy, q[0] - ux);
          let a0 = an(A), am = an(M), a1 = an(B);
          const norm = v => { while (v < a0) v += 2 * Math.PI; return v; };
          am = norm(am); a1 = norm(a1);
          if (am > a1) a1 -= 2 * Math.PI; // the arc goes the other way round
          addPath(arcPts(ux, uy, r, a0, a1));
        } else { // KiCad 4/5: start = centre, end = first point, angle in degrees (clockwise on screen, y down)
          const ang = +((kid(g, "angle") || [])[1] || 0);
          const C = P(s), E = P(e), r = Math.hypot(E[0] - C[0], E[1] - C[1]), a0 = Math.atan2(E[1] - C[1], E[0] - C[0]);
          addPath(arcPts(C[0], C[1], r, a0, a0 - ang * Math.PI / 180));
        }
      }
    });
    if (segs.length) b.loopsPre = chainAll(segs);
    return b;
  }

  /* ---------- formats we recognise but cannot open ---------- */
  function xzzCheck(u8) {
    if (u8.length < 0x20) return false;
    const plain = String.fromCharCode.apply(null, u8.slice(0, 6));
    if (plain === "XZZPCB") return true;
    const k = u8[0x10]; let s = ""; for (let i = 0; i < 6; i++) s += String.fromCharCode(u8[i] ^ k);
    return s === "XZZPCB";
  }
  const UNSUPPORTED = [
    { test: (u8, ext) => ext === "cae", msg: "ASRock .cae boards are encrypted. This viewer does not open them." },
    { test: (u8) => xzzCheck(u8), msg: "XZZ .pcb boards are DES-encrypted and need a key. This viewer does not open them." },
    { test: (u8, ext) => ext === "fbv" || ext === "flexbv", msg: "FlexBV's own files are proprietary. Open the original board file instead." },
    { test: (u8) => hasStr(u8, "<eagle"), msg: "EAGLE boards are not supported yet (planned for a later part)." },
    { test: (u8, ext) => ext === "brd" && isBinary(u8), msg: "This looks like a binary .brd (for example Cadence Allegro). Only the text boardview .brd formats are supported." },
  ];
  function isBinary(u8) {
    let bad = 0; const n = Math.min(u8.length, 4096);
    for (let i = 0; i < n; i++) { const c = u8[i]; if (c === 0 || (c < 9) || (c > 13 && c < 32)) bad++; }
    return bad > n * 0.1;
  }

  /* ---------- detection, like OBV: by content, not by extension ---------- */
  function detect(u8) {
    if (isKiCad(u8)) return "KICAD";
    if (isFabmaster(u8)) return "FAB";
    if (isEncodedBRD(u8) || (hasStr(u8, "str_length:") && hasStr(u8, "var_data:"))) return "BRD";
    if (hasStr(u8, "BRDOUT:") && hasStr(u8, "NETS:")) return "BRD2";
    if (hasStr(u8, "BVRAW_FORMAT_3")) return "BVR3";
    if (hasStr(u8, "BVRAW_FORMAT_1")) return "BVR";
    if (hasStr(u8, "<<format.asc>>") && hasStr(u8, "<<pins.asc>>")) return "BDV";
    if ((hasStr(u8, "###Panel Added") || /^\s*BOARD\s+\S+\s+OFFSET/m.test(decodeText(u8.subarray(0, 4096)))) && hasStr(u8, "C_PIN")) return "CAD";
    if (hasStr(u8, "$HEADER") && (hasStr(u8, "GENCAD") || hasStr(u8, "$COMPONENTS"))) return "GENCAD";
    // encoded BDV: try the line-key cipher on the first few KB
    const head = decodeBDV(u8.slice(0, 65536));
    if (hasStr(head, "<<format.asc>>") || hasStr(head, "dd:1.3?,r?-=bb") || hasStr(head, "<<pins.asc>>")) return "BDV";
    if (hasStr(u8, "C_PIN") && hasStr(u8, "COMP")) return "CAD";
    return null;
  }
  function isKiCad(u8) { const h = decodeText(u8.subarray(0, 256)).replace(/^\uFEFF/, "").trimStart(); return /^\(kicad_pcb[\s)]/.test(h); }
  const PARSERS = { KICAD: parseKiCad, FAB: parseFabmaster, GENCAD: parseGenCAD, BRD: parseBRD, BRD2: parseBRD2, BVR: parseBVR, BVR3: parseBVR3, BDV: parseBDV, CAD: parseCAD };

  /* ---------- after parsing: link pins to parts, sizes, nets ---------- */
  function finish(b) {
    if (G.PWLimits) { G.PWLimits.checkCount("pins", b.pins.length); G.PWLimits.checkCount("parts", b.parts.length); }
    b.pins = b.pins.filter(p => isFinite(p.x) && isFinite(p.y));
    b.parts.forEach(p => { p.pins = []; });
    b.pins.forEach((p, i) => {
      if (p.part >= 0 && b.parts[p.part]) {
        const part = b.parts[p.part]; part.pins.push(i);
        if (part.side === "O") p.side = "O";
      } else p.part = -1;
    });
    b.parts.forEach(part => part.pins.forEach((pi, k) => { const p = b.pins[pi]; if (p.num == null || p.num === "") p.num = String(k + 1); }));
    // pin size: 40% of the nearest pin of the same part, within limits
    b.parts.forEach(part => {
      const P = part.pins.map(i => b.pins[i]); const n = P.length;
      if (!n) return;
      let mind = Infinity;
      if (n > 1) {
        const lim = n > 600 ? 600 : n; // big BGAs: sample
        for (let i = 0; i < lim; i++) for (let j = i + 1; j < n; j++) {
          const d = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y); if (d > 0 && d < mind) mind = d;
        }
      }
      let r = isFinite(mind) ? mind * 0.38 : 12;
      if (n === 2 && isFinite(mind)) r = Math.min(r, mind * 0.3);
      r = Math.max(2, Math.min(r, 30));
      P.forEach(p => { if (!(p.r >= 1)) p.r = r; }); // no size in the file (or OBV's 0.5 default)
      part.r = r;
    });
    b.pins.forEach(p => { if (!(p.r > 0)) p.r = 8; });
    // part outline (OBV draws a box around the pins; 2-pin parts get a box along the pin line)
    b.parts.forEach(part => {
      if (part.p1 && part.p2 && (part.p1[0] !== part.p2[0] || part.p1[1] !== part.p2[1])) {
        const x0 = Math.min(part.p1[0], part.p2[0]), x1 = Math.max(part.p1[0], part.p2[0]);
        const y0 = Math.min(part.p1[1], part.p2[1]), y1 = Math.max(part.p1[1], part.p2[1]);
        part.poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      } else part.poly = partPoly(part.pins.map(i => b.pins[i]), part.r || 8);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      (part.poly || []).forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
      part.bb = [x0, y0, x1, y1];
      part.cx = (x0 + x1) / 2; part.cy = (y0 + y1) / 2;
    });
    // nets
    b.nets = new Map();
    const add = (net, ref) => { if (!net) return; let a = b.nets.get(net); if (!a) b.nets.set(net, a = { pins: [], nails: [] }); ref(a); };
    b.pins.forEach((p, i) => add(p.net, a => a.pins.push(i)));
    b.nails.forEach((n, i) => { if (!(n.r > 0)) n.r = 10; add(n.net, a => a.nails.push(i)); });
    // board bounds
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (x, y) => { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; };
    b.outline.forEach(q => grow(q[0], q[1])); (b.loopsPre || []).forEach(L => L.forEach(q => grow(q[0], q[1]))); b.pins.forEach(p => grow(p.x, p.y)); b.nails.forEach(n => grow(n.x, n.y));
    if (!isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 1000; }
    b.bb = [x0, y0, x1, y1];
    // outline: split into closed loops where the path returns to its start (OBV drawing rule)
    b.loops = [];
    if (b.loopsPre) { b.loops = b.loopsPre.filter(L => L.length > 1); b.loopsPre = null; return b; }
    let cur = [];
    b.outline.forEach(q => {
      if (cur.length > 1 && q[0] === cur[0][0] && q[1] === cur[0][1]) { cur.push(q); b.loops.push(cur); cur = []; }
      else cur.push(q);
    });
    if (cur.length > 1) b.loops.push(cur);
    if (!b.loops.length) b.loops.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]);
    return b;
  }

  function partPoly(P, r) {
    const pad = r * 1.6;
    if (!P.length) return null;
    if (P.length === 1) { const p = P[0], s = r * 2.2; return [[p.x - s, p.y - s], [p.x + s, p.y - s], [p.x + s, p.y + s], [p.x - s, p.y + s]]; }
    if (P.length === 2) {
      const a = P[0], c = P[1], dx = c.x - a.x, dy = c.y - a.y, L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L, vx = -uy, vy = ux, e = r * 1.7, w = r * 1.7;
      return [[a.x - ux * e + vx * w, a.y - uy * e + vy * w], [c.x + ux * e + vx * w, c.y + uy * e + vy * w],
              [c.x + ux * e - vx * w, c.y + uy * e - vy * w], [a.x - ux * e - vx * w, a.y - uy * e - vy * w]];
    }
    // axis aligned box or 45 degree box, whichever is smaller
    const box = (rot) => {
      const c = Math.cos(rot), s = Math.sin(rot);
      let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
      P.forEach(p => { const u = p.x * c + p.y * s, v = -p.x * s + p.y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
      u0 -= pad; v0 -= pad; u1 += pad; v1 += pad;
      const back = (u, v) => [u * c - v * s, u * s + v * c];
      return { area: (u1 - u0) * (v1 - v0), poly: [back(u0, v0), back(u1, v0), back(u1, v1), back(u0, v1)] };
    };
    const a = box(0), d = box(Math.PI / 4);
    return d.area < a.area * 0.8 ? d.poly : a.poly;
  }

  /* ---------- signal tracing: follow a net through series parts ----------
   * From one net, cross every two-net part that passes a signal straight through (resistor, coil, ferrite bead,
   * fuse, jumper, short), breadth first. Ground and unconnected nets are never entered; a power rail (opts.stop)
   * is shown as the end of the path but not crossed. Returns [{net, depth, via: partIndex, from: net}]. */
  const SERIES = /^P?(R|RA|L|FL|FB|BD|F|XW|JP|SJ|SH|NT)\d/i;
  function traceSignal(b, net, opts) {
    opts = opts || {};
    const stop = opts.stop || (() => false), skip = opts.skip || (() => false);
    const maxNets = opts.maxNets || 40, maxDepth = opts.maxDepth || 6;
    const out = [{ net: net, depth: 0, via: -1, from: null }], seen = new Set([net]);
    let frontier = [net];
    for (let d = 1; d <= maxDepth && frontier.length && out.length < maxNets; d++) {
      const next = [];
      for (const n of frontier) {
        if (d > 1 && stop(n)) continue;
        const a = b.nets.get(n); if (!a) continue;
        const parts = new Set(); a.pins.forEach(i => { const pp = b.pins[i].part; if (pp >= 0) parts.add(pp); });
        for (const pi of parts) {
          const part = b.parts[pi]; if (!(opts.cross ? opts.cross(part) : SERIES.test(part.name))) continue;
          const nets = new Set(part.pins.map(i => b.pins[i].net).filter(Boolean));
          if (nets.size !== 2 || part.pins.length > 4) continue;
          for (const o of nets) {
            if (o === n || seen.has(o) || skip(o)) continue;
            seen.add(o); out.push({ net: o, depth: d, via: pi, from: n }); next.push(o);
            if (out.length >= maxNets) break;
          }
          if (out.length >= maxNets) break;
        }
      }
      frontier = next;
    }
    return out;
  }

  /* ---------- public ---------- */
  // files: [{name, data:Uint8Array}] -> board (throws Error with a plain message)
  function load(files, opts) {
    const L = G.PWLimits;
    if (L) L.checkBytes("board", files.reduce((n, f) => n + (f.data ? f.data.length : 0), 0), opts && opts.lang);
    const asc = files.filter(f => /\.asc$/i.test(f.name));
    if (asc.length && asc.some(f => /^(pins|format|nails)\.asc$/i.test(f.name))) return finish(parseASC(asc));
    const f = files.find(x => !/\.(pdf)$/i.test(x.name)) || files[0];
    const u8 = f.data, ext = (f.name.split(".").pop() || "").toLowerCase();
    if (ext === "fz") { const b = parseFZ(u8, opts); b.fileName = f.name; if (!b.pins.length) throw new Error("The .fz file opened but has no pins."); return finish(b); }
    const TV = G.BVTvw;
    if (TV && (ext === "tvw" || (isBinary(u8) && TV.isTVW(u8.subarray(0, Math.min(u8.length, 1 << 22)))))) {
      const b = TV.parse(u8); b.fileName = f.name; return finish(b);
    }
    const kind = detect(u8);
    if (kind) {
      const b = PARSERS[kind](u8);
      if (!b.pins.length && !b.parts.length) throw new Error("The file was recognised as " + b.format + " but has no parts or pins.");
      b.fileName = f.name;
      return finish(b);
    }
    for (const u of UNSUPPORTED) if (u.test(u8, ext)) { const e = new Error(u.msg); e.unsupported = true; throw e; }
    const e = new Error("This file is not a boardview format this viewer knows."); e.unknown = true; throw e;
  }
  function report(file) {
    const u8 = file.data, n = Math.min(32, u8.length); let hex = [];
    for (let i = 0; i < n; i++) hex.push(u8[i].toString(16).padStart(2, "0"));
    return { name: file.name, size: u8.length, binary: isBinary(u8), head: hex.join(" ") };
  }

  G.BVFormats = { traceSignal: traceSignal, parseFzKey: parseFzKey, _fzDecode: fzDecode, _fzKeyOk: fzKeyOk, load: load, report: report, detect: detect, _decodeBRD: decodeBRD, _decodeBDV: decodeBDV };
})(typeof window !== "undefined" ? window : globalThis);
