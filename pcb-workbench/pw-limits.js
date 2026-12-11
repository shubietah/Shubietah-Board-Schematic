/* Shubietah PCB Workbench: resource limits shared by the schematic reader, the
   boardview viewer and the workbench. Every file is checked before it is parsed
   so a damaged, hostile or huge file gives a plain error instead of freezing the
   tab. Works in the browser (window.PWLimits) and in Node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PWLimits = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MB = 1024 * 1024;
  // Chosen from the largest real files we know of (laptop PDFs 30-60 MB,
  // 200-page sheets, ASUS .fz unpacking to ~80 MB) with room to spare.
  const LIMITS = {
    pdfBytes: 250 * MB,      // schematic PDF
    imageBytes: 60 * MB,     // PNG/JPG scan
    boardBytes: 200 * MB,    // any boardview file (all files of one board together)
    pdfPages: 600,           // pages read for text / connectivity
    imagePixels: 120e6,      // decoded image (about 11000 x 11000)
    ocrPagePixels: 80e6,     // one rendered page sent to OCR
    inflatedBytes: 512 * MB, // unpacked size of a compressed board (zip-bomb guard)
    boardPins: 3e6,
    boardParts: 1e6,
    pageVectorOps: 4e6,      // drawing operations read from one PDF page for wires
    textItems: 2e6,
  };
  const MSG = {
    en: {
      tooBig: (what, size, max) => `This ${what} is ${fmtBytes(size)}, larger than the ${fmtBytes(max)} this tool reads. Split the file or open a smaller one.`,
      tooMany: (what, n, max) => `This file has ${n.toLocaleString()} ${what}, more than the ${max.toLocaleString()} this tool reads.`,
      empty: "The file is empty.",
    },
    ar: {
      tooBig: (what, size, max) => `حجم هذا ${what} ${fmtBytes(size)}، أكبر من الحد ${fmtBytes(max)}. قسّم الملف أو افتح ملفاً أصغر.`,
      tooMany: (what, n, max) => `يحتوي الملف على ${n.toLocaleString()} ${what}، أكثر من الحد ${max.toLocaleString()}.`,
      empty: "الملف فارغ.",
    },
  };
  const WHAT = {
    en: { pdf: "PDF", image: "image", board: "board file", pages: "pages", pixels: "pixels", pins: "pins", parts: "parts", inflated: "unpacked board" },
    ar: { pdf: "ملف PDF", image: "الصورة", board: "ملف اللوحة", pages: "صفحة", pixels: "بكسل", pins: "طرف", parts: "قطعة", inflated: "الملف بعد فك الضغط" },
  };
  function fmtBytes(n) { return n >= MB ? (n / MB).toFixed(n >= 10 * MB ? 0 : 1) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " B"; }
  function limitError(code, message) { const e = new Error(message); e.limit = code; return e; }
  const lang = (l) => (l === "ar" ? "ar" : "en");
  // Throws an Error with .limit set when a size is over the limit.
  function checkBytes(kind, size, l) {
    l = lang(l);
    const max = LIMITS[kind + "Bytes"];
    if (!(size > 0)) throw limitError("empty", MSG[l].empty);
    if (max && size > max) throw limitError(kind + "Bytes", MSG[l].tooBig(WHAT[l][kind] || kind, size, max));
  }
  function checkCount(kind, n, l) {
    l = lang(l);
    const key = { pages: "pdfPages", pixels: "imagePixels", pins: "boardPins", parts: "boardParts" }[kind] || kind;
    const max = LIMITS[key];
    if (max && n > max) throw limitError(key, MSG[l].tooMany(WHAT[l][kind] || kind, n, max));
  }
  // Inflate zlib data with fflate's streaming decoder and stop as soon as the
  // output passes the limit, so a few KB cannot expand to gigabytes.
  function inflateCapped(fflate, u8, max) {
    max = max || LIMITS.inflatedBytes;
    if (!fflate || !fflate.Unzlib) return fflate.unzlibSync(u8);
    const chunks = []; let total = 0;
    const z = new fflate.Unzlib((d) => {
      total += d.length;
      if (total > max) throw limitError("inflatedBytes", MSG.en.tooBig(WHAT.en.inflated, total, max));
      chunks.push(d);
    });
    const STEP = 4096; // zlib expands at most ~1000x, so one push adds at most ~4 MB
    for (let o = 0; o < u8.length; o += STEP) z.push(u8.subarray(o, Math.min(u8.length, o + STEP)), o + STEP >= u8.length);
    const out = new Uint8Array(total); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
  return { LIMITS, checkBytes, checkCount, inflateCapped, fmtBytes, limitError };
});
