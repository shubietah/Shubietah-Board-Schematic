// Copies the web app (pages + their files) into dist/ for the desktop build (Tauri).
// Tests, docs and build files are not shipped inside the app.
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "dist");
const SHIP = ["index.html", "boardview.html", "schematic.html", "pcb-workbench.html", "app.css", "boardview", "schematic", "pcb-workbench", "kb-visuals/kb-visuals.js", "kb-codes/kb-codes.js", "kb-drop/kb-drop.js", "icons", "LICENSE", "NOTICE"];
fs.rmSync(OUT, { recursive: true, force: true });
for (const rel of SHIP) {
  const src = path.join(ROOT, rel); if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(OUT, rel), { recursive: true });
}
console.log("dist ready:", OUT);
