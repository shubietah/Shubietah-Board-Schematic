/* Shubietah PCB Workbench: canonical project model (schema version 1).
   One project joins what was read from a schematic (PDF/image) and from a board
   file, plus the user's measurements, notes and corrections. Every fact carries
   evidence with a status, so the UI can always say whether something is
   verified (read directly from a source), inferred (worked out by a rule),
   historical (from a repair case), user-confirmed, or unknown.
   Source facts are never overwritten: corrections are stored as overrides that
   can be listed and undone.  Browser: window.PWSchema.  Node: require(). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PWSchema = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const SCHEMA_VERSION = 1;
  const STATUS = ["verified", "inferred", "historical", "user-confirmed", "unknown"];
  const FITTED = ["fitted", "dni", "unknown"];
  const NET_SCOPE = ["global", "page", "hierarchical", "unknown"];
  const NET_ROLE = ["ground", "power", "signal", "nc", "unknown"];
  const EDGE = ["same-net", "passive", "functional", "hypothesis"];
  const PIN_TYPE = ["power-in", "power-out", "input", "output", "bidir", "passive", "nc", "unknown"];
  const MEAS_MODE = ["voltage", "resistance", "diode", "continuity", "frequency", "scope", "current", "other"];
  const POWER_STATE = ["unpowered", "off", "standby", "s0", "charging", "battery", "adapter", "unknown"];

  /* ---------- ids ---------- */
  let seq = 0;
  function uid(prefix) {
    seq = (seq + 1) % 1e6;
    const r = Math.floor(Math.random() * 1e9).toString(36);
    return (prefix || "id") + "_" + Date.now().toString(36) + seq.toString(36) + r;
  }
  // Stable id for a component: the normalised reference (one board has one R101).
  function normRef(ref) { return String(ref == null ? "" : ref).trim().toUpperCase().replace(/\s+/g, ""); }
  function normNet(name) { return String(name == null ? "" : name).trim().toUpperCase(); }
  const componentId = (ref) => "c:" + normRef(ref);
  const pinId = (ref, num) => "p:" + normRef(ref) + "." + String(num).trim().toUpperCase();
  const netId = (name, scope, page) => "n:" + (scope === "page" ? "p" + page + ":" : "") + normNet(name);

  /* ---------- hashing ---------- */
  async function sha256(bytes) {
    const c = (typeof crypto !== "undefined" && crypto.subtle) ? crypto : (typeof require === "function" ? require("crypto").webcrypto : null);
    if (!c || !c.subtle) throw new Error("SHA-256 is not available in this browser.");
    const h = await c.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(h)).map((x) => x.toString(16).padStart(2, "0")).join("");
  }

  /* ---------- factories ---------- */
  function newProject(o) {
    o = o || {};
    return {
      schemaVersion: SCHEMA_VERSION,
      projectId: o.projectId || uid("prj"),
      created: o.created || new Date().toISOString(),
      board: { model: o.model || null, revision: o.revision || null, boardNumber: o.boardNumber || null },
      sources: [],       // {id, kind: schematic|board|image|datasheet, fileName, sha256, bytes, parser, parserVersion, units, transform, pages}
      components: {},    // id -> component
      pins: {},          // id -> pin
      nets: {},          // id -> net
      geometry: [],      // {id, type, coords, page, layer, side, unit, source}
      pages: [],         // {source, n, w, h, rotation, how: text|ocr|mixed}
      evidence: {},      // id -> evidence
      measurements: [],
      annotations: [],
      links: [],         // {type: schematic-board|kb-case|datasheet|circuit, from, to, evidence}
      overrides: [],     // auditable corrections, newest last
    };
  }
  function addSource(P, s) {
    const src = Object.assign({ id: uid("src"), kind: "unknown", fileName: "", sha256: null, bytes: 0, parser: "", parserVersion: "", units: null, transform: null, pages: 0 }, s);
    P.sources.push(src);
    return src;
  }
  // Evidence: where a fact comes from and how sure we are.
  function addEvidence(P, e) {
    const ev = Object.assign({ id: uid("ev"), source: null, page: null, bbox: null, boardXY: null, method: "", confidence: null, rationale: "", status: "unknown" }, e);
    if (!STATUS.includes(ev.status)) throw new Error("bad evidence status " + ev.status);
    P.evidence[ev.id] = ev;
    return ev.id;
  }
  function upsertComponent(P, c) {
    const id = componentId(c.ref);
    const cur = P.components[id];
    if (cur) {
      // Merge without overwriting facts: new aliases/evidence are added, a
      // different value read elsewhere is kept as a conflict for the user.
      for (const a of c.aliases || []) if (!cur.aliases.includes(a)) cur.aliases.push(a);
      for (const e of c.evidence || []) if (!cur.evidence.includes(e)) cur.evidence.push(e);
      for (const p of c.pins || []) if (!cur.pins.includes(p)) cur.pins.push(p);
      if (c.value && c.value.raw != null) {
        if (!cur.value || cur.value.raw == null) cur.value = c.value;
        else if (cur.value.normalized !== c.value.normalized) (cur.conflicts = cur.conflicts || []).push({ field: "value", value: c.value });
      }
      for (const k of ["mpn", "package", "board", "page", "bbox", "type"]) if (cur[k] == null && c[k] != null) cur[k] = c[k];
      return cur;
    }
    const comp = {
      id, ref: normRef(c.ref), refRaw: c.refRaw || c.ref, aliases: c.aliases || [],
      type: c.type || null, value: c.value || { raw: null, normalized: null, unit: null, num: null },
      mpn: c.mpn || null, package: c.package || null, fitted: FITTED.includes(c.fitted) ? c.fitted : "unknown",
      page: c.page || null, bbox: c.bbox || null, board: c.board || null, // board: {x, y, side, rot}
      pins: c.pins || [], evidence: c.evidence || [], conflicts: [],
    };
    P.components[id] = comp;
    return comp;
  }
  function upsertPin(P, p) {
    const id = pinId(p.ref, p.number);
    const cur = P.pins[id];
    if (cur) {
      if (cur.net == null && p.net != null) cur.net = p.net;
      else if (p.net != null && cur.net !== p.net) (cur.conflicts = cur.conflicts || []).push({ field: "net", value: p.net, evidence: p.evidence || [] });
      for (const e of p.evidence || []) if (!cur.evidence.includes(e)) cur.evidence.push(e);
      if (cur.name == null && p.name != null) cur.name = p.name;
      if (cur.board == null && p.board) cur.board = p.board;
      if (cur.sch == null && p.sch) cur.sch = p.sch;
      return cur;
    }
    const pin = {
      id, component: componentId(p.ref), number: String(p.number), name: p.name == null ? null : String(p.name),
      net: p.net == null ? null : p.net, // net id, or null = not known (NOT the same as no-connect)
      nc: !!p.nc,                       // explicitly marked no-connect in a source
      type: PIN_TYPE.includes(p.type) ? p.type : "unknown",
      board: p.board || null, sch: p.sch || null, evidence: p.evidence || [], conflicts: [],
    };
    P.pins[id] = pin;
    const c = P.components[pin.component];
    if (c && !c.pins.includes(id)) c.pins.push(id);
    return pin;
  }
  function upsertNet(P, n) {
    const scope = NET_SCOPE.includes(n.scope) ? n.scope : "global";
    const id = n.id || netId(n.name, scope, n.page);
    const cur = P.nets[id];
    if (cur) {
      for (const a of n.aliases || []) if (!cur.aliases.includes(a)) cur.aliases.push(a);
      for (const e of n.evidence || []) if (!cur.evidence.includes(e)) cur.evidence.push(e);
      for (const p of n.pins || []) if (!cur.pins.includes(p)) cur.pins.push(p);
      if (cur.role === "unknown" && n.role) cur.role = n.role;
      return cur;
    }
    const net = {
      id, name: n.name == null ? null : String(n.name), aliases: n.aliases || [], scope, page: scope === "page" ? n.page : null,
      role: NET_ROLE.includes(n.role) ? n.role : "unknown", pins: n.pins || [], labels: n.labels || [], segments: n.segments || [],
      evidence: n.evidence || [],
    };
    P.nets[id] = net;
    return net;
  }

  /* ---------- overrides: corrections never replace the source fact ---------- */
  // target: {kind: component|pin|net, id}, field e.g. "value.normalized" or "net".
  function getPath(o, path) { return path.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o); }
  function setPath(o, path, v) { const ks = path.split("."); let a = o; for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = {}; a = a[ks[i]]; } a[ks[ks.length - 1]] = v; }
  const TABLE = { component: "components", pin: "pins", net: "nets" };
  function addOverride(P, o) {
    const t = P[TABLE[o.kind]]; if (!t || !t[o.id]) throw new Error("override target not found: " + o.kind + " " + o.id);
    const ov = { id: uid("ov"), kind: o.kind, target: o.id, field: o.field, from: getPath(t[o.id], o.field), to: o.to,
      reason: o.reason || "", by: o.by || "user", at: o.at || new Date().toISOString(), evidence: o.evidence || [], active: true };
    P.overrides.push(ov);
    return ov;
  }
  function revertOverride(P, id) { const ov = P.overrides.find((x) => x.id === id); if (ov) ov.active = false; return ov; }
  // A view of an entity with active overrides applied (the stored entity is untouched).
  function effective(P, kind, id) {
    const base = P[TABLE[kind]][id]; if (!base) return null;
    const ovs = P.overrides.filter((o) => o.active && o.kind === kind && o.target === id);
    if (!ovs.length) return base;
    const copy = JSON.parse(JSON.stringify(base));
    for (const o of ovs) setPath(copy, o.field, o.to);
    copy.overridden = ovs.map((o) => o.id);
    return copy;
  }

  /* ---------- validation ---------- */
  function validate(P) {
    const errors = [];
    const err = (m) => { if (errors.length < 200) errors.push(m); };
    if (!P || typeof P !== "object") return { ok: false, errors: ["project is not an object"] };
    if (P.schemaVersion !== SCHEMA_VERSION) err("schemaVersion must be " + SCHEMA_VERSION);
    if (typeof P.projectId !== "string" || !P.projectId) err("projectId missing");
    for (const k of ["components", "pins", "nets", "evidence"]) if (!P[k] || typeof P[k] !== "object" || Array.isArray(P[k])) err(k + " must be an object map");
    for (const k of ["sources", "geometry", "pages", "measurements", "annotations", "links", "overrides"]) if (!Array.isArray(P[k])) err(k + " must be an array");
    if (errors.length) return { ok: false, errors };
    for (const s of P.sources) if (s.sha256 != null && !/^[0-9a-f]{64}$/.test(s.sha256)) err("source " + s.id + " sha256 is not 64 hex chars");
    for (const [id, c] of Object.entries(P.components)) {
      if (c.id !== id) err("component key/id mismatch " + id);
      if (!c.ref) err("component " + id + " has no ref");
      if (!FITTED.includes(c.fitted)) err("component " + id + " fitted must be one of " + FITTED.join("/"));
      for (const p of c.pins || []) if (!P.pins[p]) err("component " + id + " lists missing pin " + p);
      for (const e of c.evidence || []) if (!P.evidence[e]) err("component " + id + " cites missing evidence " + e);
    }
    for (const [id, p] of Object.entries(P.pins)) {
      if (p.id !== id) err("pin key/id mismatch " + id);
      if (!P.components[p.component]) err("pin " + id + " belongs to missing component " + p.component);
      if (p.net != null && !P.nets[p.net]) err("pin " + id + " is on missing net " + p.net);
      if (p.nc && p.net != null) err("pin " + id + " is marked no-connect but has a net");
      if (!PIN_TYPE.includes(p.type)) err("pin " + id + " bad type " + p.type);
    }
    for (const [id, n] of Object.entries(P.nets)) {
      if (n.id !== id) err("net key/id mismatch " + id);
      if (!NET_SCOPE.includes(n.scope)) err("net " + id + " bad scope");
      if (!NET_ROLE.includes(n.role)) err("net " + id + " bad role");
      for (const p of n.pins || []) if (!P.pins[p]) err("net " + id + " lists missing pin " + p);
    }
    for (const [id, e] of Object.entries(P.evidence)) {
      if (!STATUS.includes(e.status)) err("evidence " + id + " bad status " + e.status);
      if (e.confidence != null && !(e.confidence >= 0 && e.confidence <= 1)) err("evidence " + id + " confidence must be 0..1");
    }
    for (const m of P.measurements) {
      if (!MEAS_MODE.includes(m.mode)) err("measurement " + m.id + " bad mode " + m.mode);
      if (m.powerState != null && !POWER_STATE.includes(m.powerState)) err("measurement " + m.id + " bad power state " + m.powerState);
    }
    for (const o of P.overrides) if (!TABLE[o.kind]) err("override " + o.id + " bad kind");
    return { ok: errors.length === 0, errors };
  }

  /* ---------- import / migration ---------- */
  // Accepts: a current project, or the Schematic Reader 0.1 JSON export
  // ({tool:"Shubietah Schematic Reader", parts:[...], rails:[...]}).
  function migrate(obj) {
    if (!obj || typeof obj !== "object") throw new Error("Not a project file.");
    if (obj.schemaVersion === SCHEMA_VERSION) return obj;
    if (typeof obj.schemaVersion === "number" && obj.schemaVersion > SCHEMA_VERSION) throw new Error("This project was saved by a newer version (schema " + obj.schemaVersion + "). Update the page.");
    if (Array.isArray(obj.parts) && !obj.schemaVersion) {
      const P = newProject({});
      const src = addSource(P, { kind: "schematic", fileName: obj.file || obj.name || "", parser: "Schematic Reader", parserVersion: obj.version || "0.1" });
      for (const p of obj.parts) {
        if (!p || !p.ref) continue;
        const ocr = p.how === "ocr";
        const ev = addEvidence(P, { source: src.id, page: (p.pages && p.pages[0]) || null, method: ocr ? "ocr" : "pdf-text", status: p.how === "you" ? "user-confirmed" : "inferred",
          confidence: p.conf != null ? Math.max(0, Math.min(1, p.conf / 100)) : null, rationale: "imported from Schematic Reader export" });
        const val = p.value && p.value !== "unknown" ? { raw: p.valueRaw || p.value, normalized: p.value, unit: null, num: null } : undefined;
        upsertComponent(P, { ref: p.ref, type: p.meaning || null, value: val, page: (p.pages && p.pages[0]) || null, evidence: [ev] });
      }
      // values the user typed for unknown parts become reversible overrides
      for (const [ref, val] of Object.entries(obj.userValues || {})) {
        const id = componentId(ref);
        if (P.components[id] && typeof val === "string" && val.trim()) addOverride(P, { kind: "component", id, field: "value.normalized", to: val.trim().slice(0, 80), reason: "typed in Schematic Reader", by: "user" });
      }
      for (const r of obj.rails || []) if (r && r.name) upsertNet(P, { name: r.name, role: r.kind === "gnd" ? "ground" : "power" });
      return P;
    }
    throw new Error("Unknown project format.");
  }
  function fromJSON(text) {
    let obj; try { obj = JSON.parse(text); } catch (e) { throw new Error("The project file is not valid JSON."); }
    const P = migrate(obj);
    const v = validate(P);
    if (!v.ok) { const e = new Error("The project file failed validation: " + v.errors.slice(0, 5).join("; ")); e.errors = v.errors; throw e; }
    return P;
  }

  return { SCHEMA_VERSION, STATUS, FITTED, NET_SCOPE, NET_ROLE, EDGE, PIN_TYPE, MEAS_MODE, POWER_STATE,
    uid, normRef, normNet, componentId, pinId, netId, sha256, newProject, addSource, addEvidence,
    upsertComponent, upsertPin, upsertNet, addOverride, revertOverride, effective, validate, migrate, fromJSON };
});
