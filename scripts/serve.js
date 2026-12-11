// Run the tools in your own browser without installing anything:  node scripts/serve.js
// Serves this folder on http://127.0.0.1:8787 (this computer only). Files you open in the
// tools are read by the browser itself; this server never receives them.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), PORT = +process.env.PORT || 8787;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".wasm": "application/wasm", ".gz": "application/gzip", ".bcmap": "application/octet-stream", ".pfb": "application/octet-stream", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8" };
http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.normalize(path.join(ROOT, p));
  if (!f.startsWith(ROOT + path.sep) || /[\\/](\.git|node_modules|src-tauri|tools|scripts)([\\/]|$)/.test(f.slice(ROOT.length))) { res.writeHead(404); return res.end("not found"); }
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "x-content-type-options": "nosniff" });
    fs.createReadStream(f).pipe(res);
  });
}).listen(PORT, "127.0.0.1", () => console.log("Shubietah Board & Schematic: open http://127.0.0.1:" + PORT + "/  (Ctrl+C to stop)"));
