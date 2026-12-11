/* PCB Workbench M4: measurement log and comparison (browser: window.PWMeasure, Node: require()).
 *
 * A reading belongs to a pin or a net of one board. It is compared only with a REFERENCE reading
 * (from a known-good board, the schematic, a datasheet or a repair case) of the same target, the same
 * mode and the same power state, using the tolerance written on that reference. There is no built-in
 * tolerance (no universal ±5 %): a reference without a tolerance gives "pending", never a verdict.
 *   status: "pending"      nothing comparable yet, or no tolerance on the reference
 *           "match"        within the reference's tolerance
 *           "outlier"      outside it (a hint to look closer, not a diagnosis)
 *           "incompatible" references exist for the target but none with the same mode / power state / unit
 */
(function (G) {
  "use strict";
  const S = (typeof module === "object" && module.exports) ? require("./pw-schema.js") : G.PWSchema;
  const MODES = S.MEAS_MODE, STATES = S.POWER_STATE;
  const REF_SOURCES = ["known-good", "schematic", "datasheet", "case", "other"];
  const UNIT = { voltage: ["V", "mV"], resistance: ["Ω", "kΩ", "MΩ"], diode: ["V", "mV"], continuity: ["beep", "Ω"], frequency: ["Hz", "kHz", "MHz"], current: ["A", "mA"], scope: [], other: [] };
  const SCALE = { mV: 1e-3, V: 1, "Ω": 1, "kΩ": 1e3, "MΩ": 1e6, Hz: 1, kHz: 1e3, MHz: 1e6, A: 1, mA: 1e-3 };
  const BASE = { mV: "V", V: "V", "Ω": "Ω", "kΩ": "Ω", "MΩ": "Ω", Hz: "Hz", kHz: "Hz", MHz: "Hz", A: "A", mA: "A" };

  function num(v) { if (v == null || v === "") return null; const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : null; }
  function toBase(value, unit) { const n = num(value); return n == null || SCALE[unit] == null ? null : n * SCALE[unit]; }

  // tolerance text: "5%", "±5 %", "0.05", "±0.05 V", "50 mV"  ->  {pct} or {abs (base unit)}
  function parseTol(t, unit) {
    if (t == null || String(t).trim() === "") return null;
    const s = String(t).replace(/[±+\s]/g, "").replace(",", ".");
    let m = /^(\d+(?:\.\d+)?)%$/.exec(s); if (m) return { pct: +m[1] };
    m = /^(\d+(?:\.\d+)?)(mV|V|Ω|kΩ|MΩ|ohm|kohm|Hz|kHz|MHz|A|mA)?$/i.exec(s);
    if (!m) return null;
    const u = (m[2] || unit || "").replace(/^ohm$/i, "Ω").replace(/^kohm$/i, "kΩ");
    const k = SCALE[u] != null ? SCALE[u] : SCALE[unit];
    return k == null ? null : { abs: +m[1] * k };
  }

  function newReading(o) {
    o = o || {};
    if (!MODES.includes(o.mode)) throw new Error("bad measurement mode " + o.mode);
    const target = o.pin ? { pin: S.normRef(o.ref) + "." + String(o.pin).trim().toUpperCase(), net: o.net || null } : { pin: null, net: o.net || null };
    if (!target.pin && !target.net) throw new Error("a reading needs a pin or a net");
    return {
      id: o.id || S.uid("m"), at: o.at || new Date().toISOString(),
      target, mode: o.mode, value: o.value == null || o.value === "" ? null : String(o.value), unit: o.unit || (UNIT[o.mode] || [])[0] || "",
      range: o.range || "", powerState: STATES.includes(o.powerState) ? o.powerState : "unknown",
      polarity: o.polarity || "", probeRef: o.probeRef || "", instrument: o.instrument || "", context: o.context || "",
      // role: "reading" = measured on this board; "reference" = what it should be, with where that came from
      role: o.role === "reference" ? "reference" : "reading",
      source: o.role === "reference" ? (REF_SOURCES.includes(o.source) ? o.source : "other") : "measured",
      sourceNote: o.sourceNote || "", tolerance: o.role === "reference" ? (o.tolerance || "") : "",
      verified: !!o.verified, notes: o.notes || "", repaired: o.repaired || "",
    };
  }
  const sameTarget = (a, b) => (a.target.pin && b.target.pin ? a.target.pin === b.target.pin : !!a.target.net && a.target.net === b.target.net);

  // compare one reading with the references in the list
  function compare(reading, all) {
    const refs = all.filter((r) => r.role === "reference" && r.id !== reading.id && sameTarget(r, reading));
    if (!refs.length) return { status: "pending", why: "noRef" };
    const ok = refs.filter((r) => r.mode === reading.mode && r.powerState === reading.powerState && BASE[r.unit] === BASE[reading.unit] && reading.powerState !== "unknown");
    if (!ok.length) return { status: "incompatible", why: reading.powerState === "unknown" ? "stateUnknown" : "condition", refs: refs.map((r) => r.id) };
    if (reading.mode === "continuity" && reading.unit === "beep") {
      const r = ok[0]; const a = /^(y|yes|1|beep|true|نعم)$/i.test(String(reading.value || "")), b = /^(y|yes|1|beep|true|نعم)$/i.test(String(r.value || ""));
      return { status: a === b ? "match" : "outlier", ref: r.id };
    }
    const v = toBase(reading.value, reading.unit);
    if (v == null) return { status: "pending", why: "noValue" };
    let best = null;
    for (const r of ok) {
      const rv = toBase(r.value, r.unit), tol = parseTol(r.tolerance, r.unit);
      if (rv == null) continue;
      if (!tol) { best = best || { status: "pending", why: "noTol", ref: r.id }; continue; }
      const lim = tol.pct != null ? Math.abs(rv) * tol.pct / 100 : tol.abs;
      const res = { status: Math.abs(v - rv) <= lim + 1e-12 ? "match" : "outlier", ref: r.id, expect: rv, lim, delta: v - rv };
      if (res.status === "match") return res;
      best = best && best.status === "outlier" ? best : res;
    }
    return best || { status: "pending", why: "noValue" };
  }

  function csv(list) {
    // a cell starting with = + @ (or - not followed by a number) would run as a spreadsheet formula: prefix '
    const q = (v) => { let t = String(v == null ? "" : v); if (/^[=+@\t\r]/.test(t) || /^-(?![\d.])/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const cols = ["at", "role", "source", "pin", "net", "mode", "value", "unit", "tolerance", "powerState", "probeRef", "polarity", "instrument", "status", "verified", "repaired", "notes", "sourceNote"];
    const L = [cols.map(q).join(",")];
    for (const m of list) {
      const st = m.role === "reading" ? compare(m, list).status : "";
      L.push([m.at, m.role, m.source, m.target.pin || "", m.target.net || "", m.mode, m.value, m.unit, m.tolerance, m.powerState, m.probeRef, m.polarity, m.instrument, st, m.verified ? "yes" : "", m.repaired, m.notes, m.sourceNote].map(q).join(","));
    }
    return L.join("\r\n");
  }

  const api = { MODES, STATES, REF_SOURCES, UNIT, newReading, compare, parseTol, toBase, csv, sameTarget };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWMeasure = api;
})(typeof window !== "undefined" ? window : globalThis);
