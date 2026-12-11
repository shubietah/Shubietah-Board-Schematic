// Shared Playwright helper: serves the repository at https://site.test/ through
// request interception (no local server needed) and records every request that
// leaves that origin, so tests can prove that no file content is uploaded.
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "../../..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".gz": "application/gzip", ".json": "application/json", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".pdf": "application/pdf" };
const ORIGIN = "https://site.test";
async function servePage(ctxOrPage, opts) {
  opts = opts || {};
  const log = { external: [], posts: [], served: [], errors: [] };
  await ctxOrPage.route("**/*", (r) => {
    const req = r.request(), u = new URL(req.url());
    if (u.origin !== ORIGIN) { log.external.push(req.method() + " " + req.url()); return r.abort(); }
    if (req.method() !== "GET") { log.posts.push(req.method() + " " + u.pathname); return r.fulfill({ status: 405, body: "" }); }
    let p = decodeURIComponent(u.pathname); if (p.endsWith("/")) p += "index.html";
    let f = path.join(ROOT, p);
    if (!fs.existsSync(f) && fs.existsSync(f + ".html")) f += ".html"; // extensionless routes like Cloudflare
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: "not found" });
    log.served.push(p);
    r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": MIME[path.extname(f)] || "application/octet-stream" } });
  });
  return log;
}
function watchErrors(page, log) {
  page.on("pageerror", (e) => log.errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/service worker|ServiceWorker|sw\.js|unknown error when fetching the script/i.test(m.text())) log.errors.push("console: " + m.text()); });
}
module.exports = { servePage, watchErrors, ORIGIN, ROOT };
