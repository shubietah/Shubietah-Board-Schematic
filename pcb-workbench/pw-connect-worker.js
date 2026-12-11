/* Shubietah PCB Workbench: background worker for wire reading (pw-vector + pw-connect).
   Receives one page's pdf.js operator list, text items and part references; returns the
   nets. Runs off the main thread so the page stays responsive, and can be stopped by
   terminating the worker. Nothing leaves the browser. */
/* global PWVector, PWConnect, SRParse */
"use strict";
importScripts("pw-vector.js", "pw-connect.js", "../schematic/sr-parse.js");
const netLabelOk = (w, valueWords) => SRParse.isNetLabelWord(w, valueWords);
self.onmessage = (e) => {
  const m = e.data || {};
  try {
    const geom = PWVector.extract({ fnArray: m.fnArray, argsArray: m.argsArray }, m.OPS, m.vt, {});
    geom.width = m.width; geom.height = m.height;
    const valueWords = new Set(m.valueWords || []);
    const out = PWConnect.connect(geom, m.items || [], m.refs || [], {
      isNetLabel: (w) => netLabelOk(w, valueWords),
      isPowerName: (w) => { const k = SRParse.railKind(w); return k === "rail" || k === "gnd"; },
    });
    // send only what the page needs (no Grid/UF objects)
    const nets = out.nets.map((N) => ({ id: N.id, segs: N.segs, names: N.names, conflict: N.conflict, joinedByName: N.joinedByName, bbox: N.bbox,
      labels: N.labels.map((l) => ({ name: l.name, kind: l.kind, x: l.x, y: l.y, w: l.w, h: l.h })),
      contacts: N.contacts.map((c) => ({ ref: c.ref, pin: c.pin, x: c.x, y: c.y, status: c.status })) }));
    const wires = out.wires.map((w) => [w.x1, w.y1, w.x2, w.y2]);
    self.postMessage({ id: m.id, ok: true, page: out.page, stats: out.stats, truncated: !!geom.truncated, nets, wires });
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, error: String(err && err.message || err) });
  }
};
