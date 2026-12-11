/* PCB Workbench M5: repair assistant that runs in the browser with fixed rules (no AI model, no network, no key).
 *
 * It answers short questions about THIS board ("why no +3V3", "U7", "U7.3", "next checks", "compare readings",
 * "report") from three kinds of evidence and labels every statement with where it came from:
 *   board     a fact read from the board file (part, pin, net, which pins share a net)
 *   inferred  a rule-based guess from names and wiring (pw-power.js), with its evidence and confidence
 *   measured  the user's own reading, compared only with a user reference (pw-measure.js)
 *   reference a value the user entered with its source and tolerance
 *   heuristic a general repair habit, not specific to this board
 *   unknown   something the board file cannot tell (pin function, expected voltage, timing) - never guessed
 * Names in the question that are not on the board are reported as "not on this board"; a question with no
 * board name and no known request gets an abstention with examples. The question text is only matched
 * against board names and a short word list: it is never run, and notes typed by the user are only shown.
 * Output is data (keys + parameters); the page translates and escapes it. Browser: window.PWAssist; Node: require(). */
(function (G) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const PWPower = node ? require("./pw-power.js") : G.PWPower;
  const PWMeasure = node ? require("./pw-measure.js") : G.PWMeasure;

  const W = {
    missing: /\b(why|missing|no|dead|absent|zero|0\s?v|low|not|lost|without|gone)\b|لماذا|ليش|مفقود|لا يوجد|ما في|ميت|منخفض|غير موجود|صفر/i,
    compare: /\b(compare|comparison|readings?|measured|measurements?|results?)\b|قراءات|قراءة|مقارنة|قارن|نتائج/i,
    next: /\b(next|what (to|should i) (check|do|measure)|check|checks|start|where)\b|التالي|افحص|فحص|ماذا|ابدأ|أين/i,
    report: /\b(report|summary|summarise|summarize)\b|تقرير|ملخص/i,
    help: /\b(help|how)\b|مساعدة|كيف/i,
  };
  // a word that looks like a reference designator, pin or net name (so it can be reported as "not on this board")
  const LOOKS_NAME = /^(\+[A-Z0-9_.]{2,}|[A-Z]{1,4}\d{1,5}([.\-:][A-Z0-9]{1,4})?|P{1,2}\d+V\d*[A-Z0-9_]*|\d+(\.\d+)?V\d*[A-Z0-9_]*|[A-Z0-9]+_[A-Z0-9_]+|V(CC|DD|IN|BAT|BUS|SYS|CORE)[A-Z0-9_]*)$/i;
  const STOP = /^(0V|5V|3V|12V|V|A|I|IS|IT|THE|AND|OR|ON|IN|AT|TO|OF)$/i;

  function index(b) {
    if (b.__assistIdx) return b.__assistIdx;
    const parts = new Map(), nets = new Map();
    b.parts.forEach((p, i) => parts.set(String(p.name).toUpperCase(), i));
    for (const k of b.nets.keys()) nets.set(String(k).toUpperCase(), k);
    const idx = { parts, nets };
    Object.defineProperty(b, "__assistIdx", { value: idx, enumerable: false, configurable: true });
    return idx;
  }
  function pinIndex(b, ref, num) {
    const pi = index(b).parts.get(String(ref).toUpperCase()); if (pi == null) return -1;
    const N = String(num).toUpperCase();
    const hit = b.parts[pi].pins.find((i) => String(b.pins[i].num).toUpperCase() === N);
    return hit == null ? -1 : hit;
  }
  function lookup(b, tok) {
    const I = index(b), T = tok.toUpperCase();
    if (I.parts.has(T)) return { kind: "part", i: I.parts.get(T), name: b.parts[I.parts.get(T)].name };
    if (I.nets.has(T)) return { kind: "net", net: I.nets.get(T), name: I.nets.get(T) };
    // KiCad sheet paths: "+3V3" matches "/Power/+3V3" when only one net ends that way
    const ends = []; for (const [K, v] of I.nets) if (K.endsWith("/" + T)) ends.push(v);
    if (ends.length === 1) return { kind: "net", net: ends[0], name: ends[0] };
    const m = /^(.+?)[.\-:]([A-Z0-9]{1,5})$/i.exec(tok);
    if (m) { const i = pinIndex(b, m[1], m[2]); if (i >= 0) return { kind: "pin", i, name: b.parts[b.pins[i].part].name + "." + b.pins[i].num }; }
    return null;
  }
  function parse(b, q) {
    const text = String(q || "").slice(0, 300);
    const toks = text.split(/[\s,;?!()"'«»،؟]+/).map((x) => x.replace(/^[.:]+|[.:]+$/g, "")).filter(Boolean);
    const found = [], notFound = [];
    for (const t of toks) {
      const f = lookup(b, t);
      if (f) { if (!found.some((x) => x.kind === f.kind && x.name === f.name)) found.push(f); continue; }
      if (LOOKS_NAME.test(t) && !STOP.test(t) && /\d|_|\+/.test(t) && !notFound.includes(t)) notFound.push(t);
    }
    const intent = W.report.test(text) ? "report" : W.compare.test(text) && !found.length ? "compare" : W.next.test(text) && !found.length ? "next"
      : found.length ? (found[0].kind === "net" && W.missing.test(text) ? "missing" : found[0].kind) : W.help.test(text) ? "help" : null;
    return { text, found, notFound, intent };
  }

  // ---- readings on this board ----
  function readingsFor(ctx) {
    const b = ctx.board, all = (ctx.readings || []).slice();
    const onBoard = [], offBoard = [];
    for (const m of all) {
      if (m.target.pin) {
        const k = m.target.pin.lastIndexOf("."); const i = k > 0 ? pinIndex(b, m.target.pin.slice(0, k), m.target.pin.slice(k + 1)) : -1;
        if (i < 0) { offBoard.push(m); continue; }
        onBoard.push({ m, pin: i, net: b.pins[i].net || m.target.net || null });
      } else if (m.target.net) {
        if (!b.nets.has(m.target.net)) { offBoard.push(m); continue; }
        onBoard.push({ m, pin: -1, net: m.target.net });
      }
    }
    const list = onBoard.map((x) => x.m);
    onBoard.forEach((x) => { x.c = x.m.role === "reading" ? PWMeasure.compare(x.m, list) : null; });
    return { onBoard, offBoard };
  }
  const tgt = (m) => m.target.pin || m.target.net;
  const readingItem = (x) => ({ key: x.m.role === "reference" ? "refOn" : "readOn", tag: x.m.role === "reference" ? "reference" : "measured",
    p: { target: tgt(x.m), value: x.m.value == null ? "—" : x.m.value, unit: x.m.unit, mode: x.m.mode, state: x.m.powerState, status: x.c ? x.c.status : "", why: x.c && x.c.why ? x.c.why : "", source: x.m.source, tol: x.m.tolerance || "" },
    cite: [x.pin >= 0 ? { kind: "pin", i: x.pin } : { kind: "net", net: x.net }] });

  function power(ctx) { if (!ctx.power) ctx.power = PWPower.analyze(ctx.board); return ctx.power; }
  const partsOnNet = (b, net) => {
    const e = b.nets.get(net); if (!e) return [];
    const by = new Map();
    for (const i of e.pins) { const p = b.pins[i]; if (p.part < 0) continue; let a = by.get(p.part); if (!a) by.set(p.part, a = []); a.push(String(p.num)); }
    return [...by.entries()].map(([pi, pins]) => ({ part: b.parts[pi].name, partIndex: pi, pins, pinCount: b.parts[pi].pins.length }));
  };
  const isCap = (name) => /^C(A)?\d/i.test(String(name).replace(/^P(?=[A-Z])/i, ""));

  // ---- answers ----
  function netFacts(ctx, net, out) {
    const b = ctx.board, e = b.nets.get(net), on = partsOnNet(b, net);
    out.push({ key: "netFacts", tag: "board", p: { net, pins: e.pins.length, parts: on.length, tp: e.nails.length }, cite: [{ kind: "net", net }] });
    const kind = PWPower.defKind(net), v = PWPower.voltsFromName(net);
    if (kind === "gnd") out.push({ key: "netGnd", tag: "inferred", p: { net } });
    else if (kind === "rail") out.push({ key: v != null ? "netRailV" : "netRail", tag: "inferred", p: { net, v } });
    else out.push({ key: "netSig", tag: "unknown", p: { net } });
    const show = on.slice().sort((a, c) => c.pinCount - a.pinCount).slice(0, 12);
    if (show.length) out.push({ key: "netParts", tag: "board", p: { net, list: show.map((x) => x.part + "." + x.pins.join("/")).join(", "), more: Math.max(0, on.length - show.length) }, cite: show.map((x) => ({ kind: "part", i: x.partIndex })) });
    return on;
  }
  function railFacts(ctx, net, out) {
    const R = power(ctx), r = R.byNet.get(net); if (!r) return null;
    for (const s of r.sources) out.push({ key: "src_" + (/^switcher/.test(s.kind) ? "sw" : s.kind === "linear-or-switch" ? "lin" : "q"), tag: "inferred",
      p: { net, part: s.part, conf: s.confidence, coil: s.coil || "", inputs: s.inputs.join(", "), controls: s.controls.join(", ") }, cite: [{ kind: "part", i: s.partIndex }] });
    for (const s of r.series) out.push({ key: "series", tag: "board", p: { net, part: s.part, other: s.other, kind: s.kind }, cite: [{ kind: "part", i: s.partIndex }, { kind: "net", net: s.other }] });
    if (!r.sources.length && !r.series.length) out.push({ key: "noSrc", tag: "unknown", p: { net } });
    return r;
  }
  function explainNet(ctx, net, out, R) {
    netFacts(ctx, net, out);
    if (PWPower.defKind(net) === "rail") railFacts(ctx, net, out);
    R.onBoard.filter((x) => x.net === net).forEach((x) => out.push(readingItem(x)));
    out.push({ key: "unkExpected", tag: "unknown", p: { net } });
  }
  function missing(ctx, net, out, R) {
    if (PWPower.defKind(net) !== "rail") { out.push({ key: "notRail", tag: "inferred", p: { net } }); return explainNet(ctx, net, out, R); }
    const P = power(ctx);
    netFacts(ctx, net, out);
    railFacts(ctx, net, out);
    const mine = R.onBoard.filter((x) => x.net === net);
    mine.forEach((x) => out.push(readingItem(x)));
    // short to ground: a resistance reading below its reference
    const lowRes = mine.find((x) => x.m.mode === "resistance" && x.c && x.c.status === "outlier" && x.c.delta < 0);
    if (lowRes) {
      const caps = partsOnNet(ctx.board, net).filter((x) => isCap(x.part)).slice(0, 10);
      out.push({ key: "shortHint", tag: "heuristic", p: { net, caps: caps.map((x) => x.part).join(", ") || "—" }, cite: caps.map((x) => ({ kind: "part", i: x.partIndex })) });
    }
    // upstream rails: first one measured outside tolerance, or not measured yet
    const ups = PWPower.upstream(P, net, 4).filter((u) => !u.cycle);
    let firstBad = null; const notMeasured = [], okUp = [];
    for (const u of ups) {
      const rs = R.onBoard.filter((x) => x.net === u.net && x.m.role === "reading" && x.m.mode === "voltage");
      if (!rs.length) { notMeasured.push(u.net); continue; }
      if (rs.some((x) => x.c && x.c.status === "outlier")) { if (!firstBad) firstBad = u; } else if (rs.some((x) => x.c && x.c.status === "match")) okUp.push(u.net);
    }
    if (firstBad) out.push({ key: "upBad", tag: "measured", p: { net, up: firstBad.net, via: firstBad.via }, cite: [{ kind: "net", net: firstBad.net }] });
    else if (okUp.length) out.push({ key: "upOk", tag: "measured", p: { net, ups: okUp.join(", ") }, cite: okUp.map((n) => ({ kind: "net", net: n })) });
    if (notMeasured.length) out.push({ key: "upTodo", tag: "inferred", p: { ups: notMeasured.slice(0, 8).join(", ") }, cite: notMeasured.slice(0, 8).map((n) => ({ kind: "net", net: n })) });
    // ordered checks from the power rules, marked when a reading already covers the step's net
    const steps = PWPower.missingRailSteps(P, net).map((s) => {
      const done = s.net && R.onBoard.some((x) => x.net === s.net && x.m.role === "reading");
      return Object.assign({}, s, { done });
    });
    out.push({ key: "steps", tag: "inferred", p: { net }, steps });
    out.push({ key: "unkExpected", tag: "unknown", p: { net } });
  }
  function explainPin(ctx, i, out, R) {
    const b = ctx.board, p = b.pins[i], part = b.parts[p.part], net = p.net || "";
    out.push({ key: net ? "pinFacts" : "pinNoNet", tag: "board", p: { pin: part.name + "." + p.num, part: part.name, net, others: net ? b.nets.get(net).pins.length - 1 : 0 }, cite: [{ kind: "pin", i }].concat(net ? [{ kind: "net", net }] : []) });
    if (net) { const k = PWPower.defKind(net); out.push({ key: k === "gnd" ? "netGnd" : k === "rail" ? "netRail" : "netSig", tag: k === "sig" ? "unknown" : "inferred", p: { net } }); }
    R.onBoard.filter((x) => x.pin === i || (x.pin < 0 && net && x.net === net)).forEach((x) => out.push(readingItem(x)));
    out.push({ key: "unkPinFn", tag: "unknown", p: { part: part.name } });
  }
  function explainPart(ctx, pi, out, R) {
    const b = ctx.board, part = b.parts[pi];
    const desc = [part.value, part.device, part.pn].filter(Boolean).join(" · ");
    out.push({ key: "partFacts", tag: "board", p: { part: part.name, pins: part.pins.length, side: part.side, desc }, cite: [{ kind: "part", i: pi }] });
    const rows = part.pins.slice(0, 16).map((i) => b.pins[i].num + "→" + (b.pins[i].net || "–"));
    out.push({ key: "partPins", tag: "board", p: { part: part.name, list: rows.join(", "), more: Math.max(0, part.pins.length - rows.length) } });
    const P = power(ctx);
    for (const r of P.rails) {
      r.sources.filter((s) => s.partIndex === pi).forEach((s) => out.push({ key: "partSrc", tag: "inferred", p: { part: part.name, net: r.net, kind: s.kind, conf: s.confidence }, cite: [{ kind: "net", net: r.net }] }));
      r.series.filter((s) => s.partIndex === pi).forEach((s) => out.push({ key: "partSeries", tag: "board", p: { part: part.name, net: r.net, other: s.other }, cite: [{ kind: "net", net: r.net }] }));
      r.filters.filter((s) => s.partIndex === pi).forEach(() => out.push({ key: "partFilter", tag: "inferred", p: { part: part.name, net: r.net }, cite: [{ kind: "net", net: r.net }] }));
    }
    R.onBoard.filter((x) => x.pin >= 0 && b.pins[x.pin].part === pi).forEach((x) => out.push(readingItem(x)));
    out.push({ key: desc ? "unkPartFn" : "unkPart", tag: "unknown", p: { part: part.name } });
  }
  function compareAll(ctx, out, R) {
    const reads = R.onBoard.filter((x) => x.m.role === "reading");
    if (!reads.length) { out.push({ key: "noReadings", tag: "unknown", p: {} }); return; }
    const n = { match: 0, outlier: 0, pending: 0, incompatible: 0 }; reads.forEach((x) => { n[x.c.status]++; });
    out.push({ key: "cmpTotals", tag: "measured", p: n });
    const order = { outlier: 0, incompatible: 1, pending: 2, match: 3 };
    reads.slice().sort((a, c) => order[a.c.status] - order[c.c.status]).slice(0, 30).forEach((x) => out.push(readingItem(x)));
  }
  function nextChecks(ctx, out, R) {
    const reads = R.onBoard.filter((x) => x.m.role === "reading");
    const bad = reads.filter((x) => x.c.status === "outlier");
    const seen = new Set();
    for (const x of bad) {
      if (!x.net || seen.has(x.net)) continue; seen.add(x.net);
      if (PWPower.defKind(x.net) === "rail" && power(ctx).byNet.get(x.net)) {
        const st = PWPower.missingRailSteps(power(ctx), x.net).slice(0, 4);
        out.push({ key: "nextRail", tag: "inferred", p: { net: x.net, target: tgt(x.m) }, steps: st, cite: [{ kind: "net", net: x.net }] });
      } else {
        const on = partsOnNet(ctx.board, x.net);
        out.push({ key: "nextNet", tag: "board", p: { net: x.net, target: tgt(x.m), list: on.slice(0, 10).map((y) => y.part).join(", "), more: Math.max(0, on.length - 10) }, cite: [{ kind: "net", net: x.net }] });
      }
    }
    const noRef = reads.filter((x) => x.c.status === "pending" && x.c.why !== "noValue");
    if (noRef.length) out.push({ key: "nextRef", tag: "unknown", p: { n: noRef.length, list: [...new Set(noRef.map((x) => tgt(x.m)))].slice(0, 8).join(", ") } });
    const inc = reads.filter((x) => x.c.status === "incompatible");
    if (inc.length) out.push({ key: "nextCond", tag: "measured", p: { n: inc.length, list: [...new Set(inc.map((x) => tgt(x.m)))].slice(0, 8).join(", ") } });
    if (!bad.length) {
      const P = power(ctx), measured = new Set(reads.map((x) => x.net));
      const todo = P.rails.filter((r) => r.sources.length && !measured.has(r.net)).slice(0, 8);
      if (todo.length) out.push({ key: "nextRails", tag: "inferred", p: { list: todo.map((r) => r.net).join(", ") }, cite: todo.map((r) => ({ kind: "net", net: r.net })) });
      out.push({ key: "nextHabit", tag: "heuristic", p: {} });
    }
  }
  function report(ctx, R) {
    const b = ctx.board, P = ctx.project || null;
    const rows = R.onBoard.map((x) => ({ target: tgt(x.m), role: x.m.role, mode: x.m.mode, value: x.m.value, unit: x.m.unit, state: x.m.powerState, tol: x.m.tolerance, source: x.m.source,
      status: x.c ? x.c.status : "", notes: x.m.notes || "", repaired: x.m.repaired || "", at: x.m.at }));
    const n = { match: 0, outlier: 0, pending: 0, incompatible: 0 }; rows.forEach((r) => { if (r.status) n[r.status]++; });
    return { board: { file: b.fileName || "", format: b.format || "", parts: b.parts.length, pins: b.pins.length, nets: b.nets.size, sha: ctx.boardSha || "" },
      project: P ? { name: P.name || "", model: (P.board && P.board.model) || "", revision: (P.board && P.board.revision) || "" } : null,
      rows, totals: n, offBoard: R.offBoard.map(tgt) };
  }

  function ask(ctx, q) {
    if (!ctx || !ctx.board) return { intent: null, items: [{ key: "noBoard", tag: "unknown", p: {} }] };
    const Q = parse(ctx.board, q), out = [], R = readingsFor(ctx);
    if (ctx.projOther) out.push({ key: "otherBoard", tag: "unknown", p: {} });
    if (R.offBoard.length) out.push({ key: "offBoard", tag: "unknown", p: { n: R.offBoard.length, list: R.offBoard.slice(0, 6).map(tgt).join(", ") } });
    for (const t of Q.notFound) out.push({ key: "notOnBoard", tag: "board", p: { name: t } });
    const f = Q.found[0];
    switch (Q.intent) {
      case "missing": missing(ctx, f.net, out, R); break;
      case "net": explainNet(ctx, f.net, out, R); break;
      case "pin": explainPin(ctx, f.i, out, R); break;
      case "part": explainPart(ctx, f.i, out, R); break;
      case "compare": compareAll(ctx, out, R); break;
      case "next": nextChecks(ctx, out, R); break;
      case "report": { const rp = report(ctx, R); rp.board.number = ctx.boardNumber || ""; return { intent: "report", items: out, report: rp, query: Q }; }
      default: out.push({ key: Q.notFound.length ? "abstainNames" : "abstain", tag: "unknown", p: { examples: examples(ctx).join(", ") } });
    }
    // knowledge-base board match: only from the board number in the file name (exact number first; never a guess)
    if (ctx.boardNumber && ["missing", "next", "part", "net"].includes(Q.intent)) out.push({ key: ctx.kbPage ? "kbBoard" : "kbBoardNoPage", tag: "inferred", p: { bn: ctx.boardNumber, page: ctx.kbPage || "" } });
    if (Q.found.length > 1) out.push({ key: "alsoFound", tag: "board", p: { list: Q.found.slice(1, 6).map((x) => x.name).join(", ") } });
    return { intent: Q.intent || "abstain", items: out, query: Q };
  }
  function examples(ctx) {
    const P = power(ctx), b = ctx.board, ex = [];
    const r = P.rails.find((x) => x.sources.length) || P.rails[0]; if (r) ex.push(r.net);
    const ic = b.parts.find((p) => /^U\d/i.test(p.name) && p.pins.length > 2); if (ic) { ex.push(ic.name); ex.push(ic.name + "." + b.pins[ic.pins[0]].num); }
    return ex;
  }

  const api = { ask, parse, readingsFor, report, TAGS: ["board", "inferred", "measured", "reference", "heuristic", "unknown"] };
  if (node) module.exports = api;
  G.PWAssist = api;
})(typeof window !== "undefined" ? window : globalThis);
