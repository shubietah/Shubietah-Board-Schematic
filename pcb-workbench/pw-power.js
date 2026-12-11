/* PCB Workbench M3: power rails and where they come from, read from the board netlist.
 *
 * Input: a board from BVFormats (parts, pins with nets). Connections come from the board file, so they are
 * facts; what a part DOES is inferred from its reference, its value text (when the file has one) and how it
 * is wired. Every finding carries its evidence and a confidence word; nothing is invented:
 *   - a rail is a net whose NAME looks like a power rail; the voltage in the name is shown as "from the name";
 *   - a "switching regulator" candidate is an IC pin on the far side of an inductor whose other side is the rail;
 *   - a "linear regulator or load switch" candidate is a small IC (<= 8 pins) on two rails, no inductor;
 *   - a "power switch" candidate is a transistor (Q) with pins on two different rails;
 *   - a "series part" is a 2-pin R / L / F / FB / jumper joining the rail to another rail.
 * No expected voltages, timings, enable levels or power states are produced: those need the datasheet or the
 * schematic, and the missing-rail steps say so. Works in the browser (window.PWPower) and in Node. */
(function (G) {
  "use strict";
  const lastSeg = (n) => { const s = String(n || ""); const i = s.lastIndexOf("/"); return i >= 0 && i < s.length - 1 ? s.slice(i + 1) : s; };
  const RE_GND = /^(GND|GROUND|VSS|AGND|DGND|PGND|SGND|EARTH|CHASSIS(_?GND)?|SHIELD|GND_.*|.*_GND|M?GND\d*)$/i;
  const RE_RAIL = /^(\+.{2,}|P{1,2}\d+V\d*.*|\d+V\d*.*|\d+(\.\d+)?V(_.*)?|V(CC|DD|IN|BAT|BUS|SYS|CORE|IO|REF|PP|DDQ|TT|CCIO|CCSA|CCGT|NN|CHG|ADP|MAIN|LED|BL|LCD|DC|SUP|PWR|PA)[A-Z0-9_.+\-]*|PP[A-Z][A-Z0-9_]*|DCIN|DC_IN|ADP_IN|ADAPTER|B\+|BATT\+|VBATT)$/i;
  const RE_CTRL_NAME = /(^|_)(EN|ENABLE|ON|PG|PGOOD|PWRGD|PWROK|POK|OK|GOOD|SHDN|RUN)(_|$|#|N$)|_EN\d*$|EN_|PWRGD|PGOOD/i;
  function defKind(n) {
    const s = lastSeg(n);
    if (!s || /^(NC|N\/C|UNCONNECTED.*|NC_.*|.*_NC)$/i.test(s)) return "nc";
    if (RE_GND.test(s)) return "gnd";
    if (RE_CTRL_NAME.test(s)) return "sig"; // P5V_EN_L, VCC_ON, PP3V3_PGOOD: control signals named after a rail
    if (RE_RAIL.test(s) && !/(_EN|_ON|_OK|_PG|_GOOD|_DET|_SENSE|_SNS|_FB|_SW|_CTRL|_CTL)$/i.test(s) && !/(PHASE|_LX|_SW\d|_BST|_BOOT|_UG|_LG|_HG|_DRV|_DH|_DL)/i.test(s)) return "rail";
    return "sig";
  }
  function voltsFromName(n) {
    const s = lastSeg(n).replace(/^\+/, "");
    let m = /^P{0,2}(\d+)V(\d+)/i.exec(s); if (m) return +(m[1] + "." + m[2]);
    m = /^P{0,2}(\d+(?:\.\d+)?)V/i.exec(s); if (m) return +m[1];
    m = /[_\-](\d+)V(\d+)/i.exec(s); if (m) return +(m[1] + "." + m[2]);
    m = /[_\-](\d+(?:\.\d+)?)V(?![A-Z])/i.exec(s); if (m) return +m[1];
    return null;
  }
  const bare = (name) => String(name).toUpperCase().replace(/^P(?=[A-Z])(?!(AD|AT|OW))/, ""); // PU7000 -> U7000 (Apple/Quanta power prefix)
  const isIC = (p) => /^(U|IC)\d/.test(bare(p.name));
  const isQ = (p) => /^(Q|FET|MOS)\d/.test(bare(p.name));
  function coilKind(p) {
    const n = bare(p.name), v = String(p.value || "");
    if (/^FB\d|^FL\d/.test(n)) return "bead";
    if (!/^L\d/.test(n)) return null;
    if (/\d(\.\d+)?\s*[uµμn]H|\d+[uµμn]\d*H/i.test(v)) return "inductor"; // 2.2uH/1.5A/DCR<0.1R
    if (/\bFB|bead|\d+R\/|\d+\s*ohm\s*@|600R|120R|220R|1K@/i.test(v)) return "bead";
    return "coil?"; // no value in the file: inductor or ferrite bead
  }
  const SERIES = (p) => /^(R|L|F|FB|FL|XW|JP|SJ|NT)\d/.test(bare(p.name));

  function analyze(b, opts) {
    opts = opts || {};
    const kind = opts.kind || defKind;
    const netKindCache = new Map();
    const K = (n) => { if (!n) return "nc"; let k = netKindCache.get(n); if (!k) netKindCache.set(n, k = kind(n)); return k; };
    const pnCache = new Map(), ponCache = new Map();
    const partNets = (pi) => { let r = pnCache.get(pi); if (!r) pnCache.set(pi, r = b.parts[pi].pins.map((i) => b.pins[i].net || "")); return r; };
    const pinsOn = (pi, net) => b.parts[pi].pins.filter((i) => b.pins[i].net === net).map((i) => String(b.pins[i].num));
    // rails that reach an unnamed IC net through one diode, fuse, resistor, coil or transistor (power path)
    const feedCache = new Map();
    const feeds = (net, self) => {
      if (!net || K(net) !== "sig") return [];
      let c = feedCache.get(net); if (!c) feedCache.set(net, c = feedsRaw(net));
      return c.filter((f) => f.q !== self);
    };
    const feedsRaw = (net) => {
      const out = [];
      for (const q of partsOnNet(net)) {
        // not resistors: a pull-up from a rail to a pin is not a power path
        const Q = b.parts[q]; if (Q.pins.length > 3 || !/^(D|F|L|FB|FL|Q|FET|MOS|XW|JP)\d/.test(bare(Q.name))) continue;
        for (const n of new Set(partNets(q))) if (n !== net && K(n) === "rail") out.push({ rail: n, via: Q.name, net, q });
      }
      return out;
    };
    const ioCache = new Map();
    const inputsOf = (q, exclude) => { const k = q + "\u0000" + exclude; let r = ioCache.get(k); if (!r) ioCache.set(k, r = inputsRaw(q, exclude)); return r; };
    const inputsRaw = (q, exclude) => {
      const qn = partNets(q), direct = [...new Set(qn.filter((n) => n !== exclude && K(n) === "rail"))], via = [];
      for (const n of new Set(qn)) for (const f of feeds(n, q)) if (f.rail !== exclude && !direct.includes(f.rail) && !via.some((v) => v.rail === f.rail && v.via === f.via)) via.push(f);
      return { inputs: [...new Set(direct.concat(via.map((v) => v.rail)))], via };
    };
    const partsOnNet = (net) => {
      let r = ponCache.get(net); if (r) return r;
      const a = b.nets.get(net); if (!a) return [];
      const s = new Set(); a.pins.forEach((i) => { if (b.pins[i].part >= 0) s.add(b.pins[i].part); });
      ponCache.set(net, r = [...s]); return r;
    };

    const rails = new Map();
    for (const [net, a] of b.nets) {
      if (K(net) !== "rail") continue;
      const parts = partsOnNet(net);
      rails.set(net, { net, volts: voltsFromName(net), voltsFrom: voltsFromName(net) != null ? "name" : null, pins: a.pins.length, parts: parts.length,
        testPoints: a.nails.map((i) => b.nails[i]).filter((x) => !x.via).length, vias: a.nails.map((i) => b.nails[i]).filter((x) => x.via).length,
        sources: [], series: [], filters: [], loads: 0 });
    }
    const addSource = (rail, s) => { const r = rails.get(rail); if (r && !r.sources.some((x) => x.part === s.part && x.kind === s.kind)) r.sources.push(s); };

    b.parts.forEach((p, pi) => {
      const nets = partNets(pi);
      // 1. coil from the rail to a switch node driven by an IC
      const ck = coilKind(p);
      if (ck && p.pins.length === 2 && nets[0] !== nets[1]) {
        for (let side = 0; side < 2; side++) {
          const rail = nets[side], sw = nets[1 - side];
          if (K(rail) !== "rail" || K(sw) === "rail" || K(sw) === "gnd" || !sw) continue;
          if (ck === "bead") continue; // a bead in series is handled as a series part below
          // a capacitor from the far side to ground makes it a filtered supply (LC filter feeding a chip), not a switch node
          const capToGnd = partsOnNet(sw).some((q) => /^C\d/.test(bare(b.parts[q].name)) && b.parts[q].pins.length === 2 && partNets(q).some((n) => K(n) === "gnd"));
          if (capToGnd) { const r = rails.get(rail); if (r) r.filters.push({ part: p.name, partIndex: pi, value: p.value || null, node: sw }); continue; }
          // a switch node meets a few pins of the regulator; a chip with many pins there is being supplied, not switching
          const drivers = partsOnNet(sw).filter((q) => q !== pi && (isIC(b.parts[q]) || isQ(b.parts[q])) && pinsOn(q, sw).length <= 4);
          const ics = drivers.filter((q) => isIC(b.parts[q]));
          for (const q of (ics.length ? ics : drivers)) {
            const Q = b.parts[q], qn = partNets(q);
            const io = inputsOf(q, rail), inputs = io.inputs;
            const ctrl = [...new Set(qn.filter((n) => n && K(n) === "sig" && RE_CTRL_NAME.test(lastSeg(n))))];
            addSource(rail, {
              kind: isIC(Q) ? "switcher" : "switcher-fet", part: Q.name, partIndex: q, rail, coil: p.name, coilValue: p.value || null, coilNoValue: ck === "coil?", swNet: sw,
              swPins: pinsOn(q, sw), inputs, inputVia: io.via, controls: ctrl,
              confidence: ck === "inductor" && isIC(Q) ? "medium" : "low",
              evidence: `${p.name}${p.value ? " (" + p.value + ")" : ""} joins ${rail} to ${sw}; ${Q.name} pin ${pinsOn(q, sw).join(",")} is on ${sw}` +
                io.via.map((v) => `; ${v.rail} reaches ${Q.name} (${v.net}) through ${v.via}`).join("") + (ck === "coil?" ? "; the board file has no value for " + p.name + ", so it may be a ferrite bead" : ""),
            });
          }
        }
      }
      // 2. small IC on two rails, no coil: linear regulator or load switch
      if (isIC(p) && p.pins.length <= 8) {
        const rs = [...new Set(nets.filter((n) => K(n) === "rail"))];
        const hasGnd = nets.some((n) => K(n) === "gnd");
        if (rs.length === 2 && hasGnd) {
          const ctrl = [...new Set(nets.filter((n) => n && K(n) === "sig" && RE_CTRL_NAME.test(lastSeg(n))))];
          for (const r of rs) {
            const other = rs.find((x) => x !== r);
            addSource(r, { kind: "linear-or-switch", part: p.name, partIndex: pi, rail: r, rails: rs, pinCount: p.pins.length, inputs: [other], controls: ctrl, confidence: "low",
              evidence: `${p.name} (${p.pins.length} pins) has pins on ${rs.join(" and ")} and ground; which side is the input is not known from the board file` });
          }
        }
      }
      // 3. transistor between two rails: power switch
      if (isQ(p) && p.pins.length >= 3 && p.pins.length <= 8) {
        const rs = [...new Set(nets.filter((n) => K(n) === "rail"))];
        if (rs.length === 2) {
          const gate = [...new Set(nets.filter((n) => n && K(n) === "sig"))];
          for (const r of rs) addSource(r, { kind: "power-switch", part: p.name, partIndex: pi, rail: r, rails: rs, inputs: [rs.find((x) => x !== r)], controls: gate, confidence: "low",
            evidence: `${p.name} has pins on ${rs.join(" and ")}; direction and gate drive need the schematic` });
        }
      }
      // 4. two-pin series part joining two rails (fuse, bead, 0R, sense resistor)
      if (SERIES(p) && p.pins.length === 2 && nets[0] !== nets[1] && K(nets[0]) === "rail" && K(nets[1]) === "rail") {
        for (let side = 0; side < 2; side++) {
          const r = rails.get(nets[side]); if (!r) continue;
          r.series.push({ part: p.name, partIndex: pi, value: p.value || null, other: nets[1 - side], kind: ck === "bead" ? "bead" : /^F\d/.test(bare(p.name)) ? "fuse" : ck ? "coil" : /^R\d/.test(bare(p.name)) ? "resistor" : "link" });
        }
      }
    });
    for (const r of rails.values()) r.loads = Math.max(0, r.parts - r.sources.length - r.series.length - r.filters.length);
    const list = [...rails.values()].sort((a, b2) => (b2.volts != null) - (a.volts != null) || (b2.volts || 0) - (a.volts || 0) || b2.pins - a.pins);
    return { rails: list, byNet: rails };
  }

  // upstream rails reached through sources and series parts (breadth first, cycles allowed and reported)
  function upstream(res, net, maxDepth) {
    maxDepth = maxDepth || 6;
    const out = [], seen = new Set([net]); let front = [net];
    for (let d = 1; d <= maxDepth && front.length; d++) {
      const next = [];
      for (const n of front) {
        const r = res.byNet.get(n); if (!r) continue;
        const ups = [];
        r.sources.forEach((s) => s.inputs.forEach((i) => ups.push({ net: i, via: s.part, how: s.kind })));
        r.series.forEach((s) => ups.push({ net: s.other, via: s.part, how: "series-" + s.kind }));
        for (const u of ups) {
          if (seen.has(u.net)) { if (u.net !== net) continue; out.push({ net: u.net, from: n, via: u.via, how: u.how, depth: d, cycle: true }); continue; }
          seen.add(u.net); out.push({ net: u.net, from: n, via: u.via, how: u.how, depth: d }); next.push(u.net);
        }
      }
      front = next;
    }
    return out;
  }

  // ordered checks for a rail that is missing; step texts are keys the page translates
  function missingRailSteps(res, net) {
    const r = res.byNet.get(net); if (!r) return [];
    const steps = [{ key: "short", net, powered: false }];
    r.series.forEach((s) => steps.push({ key: "series", net, part: s.part, kind: s.kind, other: s.other, powered: false }));
    for (const s of r.sources) {
      // a switcher's input side is known from the coil; for a linear part or a transistor it is not
      s.inputs.forEach((i) => steps.push({ key: /^switcher/.test(s.kind) ? "input" : "inputMaybe", net: i, part: s.part, powered: true }));
      s.controls.forEach((c) => steps.push({ key: "control", net: c, part: s.part, powered: true }));
      if (s.kind === "switcher" || s.kind === "switcher-fet") steps.push({ key: "switchNode", net: s.swNet, part: s.part, coil: s.coil, powered: true });
    }
    if (!r.sources.length && !r.series.length) steps.push({ key: "noSource", net });
    steps.push({ key: "datasheet", net });
    return steps;
  }

  const api = { analyze, upstream, missingRailSteps, voltsFromName, defKind, lastSeg, coilKind };
  if (typeof module === "object" && module.exports) module.exports = api;
  G.PWPower = api;
})(typeof window !== "undefined" ? window : globalThis);
