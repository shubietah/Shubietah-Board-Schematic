// Load the site's bundled pdf.js (boardview/pdfjs, ES module) in Node for tests and benchmarks.
//   const pdfjs = await require("./pdfjs-node.js")();  then pdfjs.getDocument(pdfjs.opts(bytes))
"use strict";
const path = require("path"), { pathToFileURL } = require("url");
const DIR = path.join(__dirname, "../../../boardview/pdfjs/");
let p = null;
module.exports = function load() {
  if (!p) p = import(pathToFileURL(DIR + "pdf.min.mjs").href).then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = pathToFileURL(DIR + "pdf.worker.min.mjs").href;
    const opts = (data) => ({ data, isEvalSupported: false, enableScripting: false, verbosity: 0,
      wasmUrl: DIR + "wasm/", cMapUrl: DIR + "cmaps/", cMapPacked: true, standardFontDataUrl: DIR + "standard_fonts/" });
    return Object.assign({}, lib, { opts, getDocument: lib.getDocument, OPS: lib.OPS, Util: lib.Util });
  });
  return p;
};
