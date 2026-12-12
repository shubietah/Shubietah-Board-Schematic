/* Shubietah PCB Workbench: one place that loads pdf.js (boardview/pdfjs, 6.5.438
   legacy build, an ES module) for the Schematic Reader, Boardview and the
   Workbench, with safe options: no eval, no PDF JavaScript, local wasm/cmaps/
   fonts only.  window.PWPdf = { load(), open(bytes, extra) }. */
(function () {
  "use strict";
  let p = null;
  // Folder of pdf.js, from this script's own URL so pages in any folder work.
  const me = document.currentScript && document.currentScript.src;
  const base = new URL("../boardview/pdfjs/", me || location.href).href;
  const here = new URL("./", me || new URL("pcb-workbench/", location.href).href).href;
  function load() {
    // polyfills for older browsers (Chrome 109 on Windows 7) first, here and in the worker (pw-pdf-worker.mjs)
    if (!p) p = import(here + "pw-polyfill.js").then(() => import(base + "pdf.min.mjs")).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = here + "pw-pdf-worker.mjs";
      window.pdfjsLib = lib; // the existing readers use the global name
      return lib;
    }).catch((e) => { p = null; throw new Error("The PDF reader could not load (" + (e && e.message || e) + ")."); });
    return p;
  }
  function options(data, extra) {
    return Object.assign({
      data,
      isEvalSupported: false,       // CVE-2024-4367 defence, kept after the upgrade
      enableScripting: false,
      wasmUrl: base + "wasm/",
      cMapUrl: base + "cmaps/", cMapPacked: true,
      standardFontDataUrl: base + "standard_fonts/",
      verbosity: 0,
    }, extra || {});
  }
  async function open(data, extra) { const lib = await load(); return lib.getDocument(options(data, extra)); }
  window.PWPdf = { load, open, options, base };
})();
