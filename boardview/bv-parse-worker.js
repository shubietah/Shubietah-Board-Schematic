/* Shubietah Boardview: reads a board file in a background worker so the page stays responsive,
   and so a new file (or Stop) can end a slow read by terminating the worker. Same parsers as the
   page (bv-formats.js, bv-tvw.js); nothing leaves the browser. */
/* global BVFormats */
"use strict";
importScripts("fflate/fflate.min.js", "../pcb-workbench/pw-limits.js", "bv-formats.js", "bv-tvw.js", "bv-pack.js", "../pcb-workbench/pw-power.js");
self.onmessage = (e) => {
  const m = e.data || {};
  try {
    const t0 = Date.now();
    const b = BVFormats.load(m.files, m.opts || {});
    // the Power analysis (netlist only) is done here too, so the page does not spend ~150 ms on it
    let power = null; try { power = self.PWPower ? self.PWPower.analyze(b) : null; } catch (e) { power = null; }
    const msg = self.BVPack ? self.BVPack.pack(b) : { board: b };
    self.postMessage({ id: m.id, ok: true, board: msg, power, ms: Date.now() - t0 }, self.BVPack ? self.BVPack.transfers(msg) : []);
  } catch (err) {
    const o = { message: String((err && err.message) || err) };
    for (const k of ["unsupported", "unknown", "needKey", "limit", "code"]) if (err && err[k] != null) o[k] = err[k];
    self.postMessage({ id: m.id, ok: false, error: o });
  }
};
