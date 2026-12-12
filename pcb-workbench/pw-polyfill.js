/* Small polyfills for older browsers (Chrome 109 is the last on Windows 7/8.1), loaded before pdf.js on the
   page (pw-pdf.js) and in the pdf.js worker (pw-pdf-worker.mjs). pdf.js 6.x calls these without checking;
   its bundled core-js does not add them. Each one is only set when the browser does not have it. */
(function (G) {
  "use strict";
  if (typeof Promise.withResolvers !== "function") {
    Promise.withResolvers = function () { let resolve, reject; const promise = new this((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
  }
  if (typeof Promise.try !== "function") {
    Promise.try = function (fn, ...args) { return new this((resolve) => resolve(fn(...args))); };
  }
  if (typeof G.URL === "function") {
    if (typeof URL.parse !== "function") URL.parse = function (u, base) { try { return base === undefined ? new URL(u) : new URL(u, base); } catch (e) { return null; } };
    if (typeof URL.canParse !== "function") URL.canParse = function (u, base) { return URL.parse(u, base) !== null; };
  }
  if (typeof Math.sumPrecise !== "function") { // core-js normally adds it; plain sum as a last resort
    Math.sumPrecise = function (it) { let s = 0; for (const v of it) s += v; return s; };
  }
})(typeof globalThis !== "undefined" ? globalThis : self);
