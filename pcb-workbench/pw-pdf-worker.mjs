// pdf.js worker with the polyfills for older browsers loaded first (imports run in this order).
import "./pw-polyfill.js";
import "../boardview/pdfjs/pdf.worker.min.mjs";
