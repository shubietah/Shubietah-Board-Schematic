// M4 browser checks for the Boardview "Log" tab: readings vs references (pw-measure.js), projects saved in this
// browser (pw-store.js, IndexedDB), reopen by board hash, export/import with checksum, CSV, two-step delete,
// one language at a time, nothing sent anywhere.
// Run: node tools/tests/browser/m4_log_test.js   (needs Playwright + Chromium)
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), os = require("os"), path = require("path");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const SHOTS = process.env.PW_SHOTS || "";
function kicad(parts) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, val, nets], i) => {
    L.push(`(footprint "X" (layer "F.Cu") (at ${10 + (i % 4) * 6} ${10 + Math.floor(i / 4) * 6}) (property "Reference" "${ref}") (property "Value" "${val}")`);
    nets.forEach((nn, j) => L.push(`  (pad "${j + 1}" smd rect (at ${j * 0.8} 0) (size 0.5 0.5) (layers "F.Cu") (net "${nn}"))`));
    L.push(")");
  });
  L.push(")");
  return { name: "log.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const BOARD = kicad([["U1", "LDO", ["+3V3", "GND", "+5V"]], ["C1", "10uF", ["+3V3", "GND"]], ["R1", "10k", ["+3V3", "EN"]]]);
const OTHER = kicad([["U1", "LDO", ["+3V3", "GND", "VIN"]]]); OTHER.name = "other.kicad_pcb";

async function open(page, file) {
  await page.setInputFiles("#fBoard", file);
  await page.waitForFunction((nm) => window.BVApp.state.board && window.BVApp.state.board.fileName === nm && window.BVApp.state.boardSha, file.name, { timeout: 30000 });
}
async function pickPin(page, name) {
  await page.locator("#q").fill(name); await page.locator("#q").press("Enter"); await page.waitForTimeout(200);
  await page.click('.tabs button[data-tab="log"]');
}
async function add(page, o) {
  const L = page.locator("#pane-log");
  await L.locator('[data-lf="role"]').selectOption(o.role || "reading");
  await L.locator('[data-lf="mode"]').selectOption(o.mode || "voltage");
  if (o.unit) await L.locator('[data-lf="unit"]').selectOption(o.unit);
  await L.locator('[data-lf="powerState"]').selectOption(o.state || "s0");
  await L.locator('[data-lf="value"]').fill(o.value);
  if (o.tol != null) await L.locator('[data-lf="tolerance"]').fill(o.tol);
  if (o.source) await L.locator('[data-lf="source"]').selectOption(o.source);
  await L.locator('[data-lga="add"]').click();
}
const chips = (page) => page.locator("#pane-log #lgTable [data-st]").evaluateAll((a) => a.map((x) => x.dataset.st));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en"));
  await page.reload();
  await open(page, BOARD);
  ok(await page.locator("#nLog").innerText() === "–", "Log tab shows no readings before anything is added");
  await page.click('.tabs button[data-tab="log"]');
  ok(await page.locator('#pane-log [data-lga="add"]').isDisabled(), "Add is disabled until a pin or net is picked");
  await pickPin(page, "U1.1");
  ok(/U1\.1/.test(await page.locator("#pane-log").innerText()) && /\+3V3/.test(await page.locator("#pane-log").innerText()), "target shows pin U1.1 and its net +3V3");

  await add(page, { value: "3.30" });
  ok(JSON.stringify(await chips(page)) === '["pending"]', "reading with no reference: pending");
  await add(page, { role: "reference", value: "3.30", tol: "", source: "schematic" });
  let c = await chips(page);
  ok(c.length === 1 && c[0] === "pending", "reference without tolerance: still pending (no built-in tolerance)");
  await add(page, { role: "reference", value: "3.30", tol: "5%", source: "known-good" });
  await add(page, { value: "3.60" });
  await add(page, { value: "3300", unit: "mV" });
  await add(page, { value: "3.3", state: "standby" });
  c = await chips(page);   // newest first
  ok(JSON.stringify(c) === '["incompatible","match","outlier","match"]', "standby: incompatible, 3300 mV: match, 3.60 V: outlier, 3.30 V: match -> " + JSON.stringify(c));
  ok(await page.locator("#nLog").innerText() === "6", "tab counts 6 entries");
  const t1 = await page.locator("#pane-log").innerText();
  ok(/Known-good board/i.test(t1) && /±5%/.test(t1), "reference shows its source and tolerance");

  // delete + undo
  const first = page.locator('#pane-log #lgTable [data-lga="del"]').first();
  await first.click();
  ok(await page.locator("#nLog").innerText() === "5", "delete removes one entry");
  await page.click('#pane-log [data-lga="undo"]');
  ok(await page.locator("#nLog").innerText() === "6", "undo puts it back");

  // net reading: select net from the table link keeps the Log tab open
  await page.locator("#pane-log #lgTable a[data-lgpin]").first().click();
  ok(await page.locator("#pane-log").evaluate((x) => x.classList.contains("act")), "clicking a pin link keeps the Log tab open");

  // project details + save
  await page.locator('#pane-log [data-lg="model"]').fill("TestBoard");
  await page.locator('#pane-log [data-lg="revision"]').fill("rev B");
  await page.click('#pane-log [data-lga="save"]');
  await page.waitForFunction(() => window.BVApp.state.projSaved, null, { timeout: 5000 });
  ok(/Saved/.test(await page.locator("#lgState").innerText()), "saved state shown");

  // CSV + export downloads
  let [d] = await Promise.all([page.waitForEvent("download"), page.click('#pane-log [data-lga="csv"]')]);
  const csvTxt = fs.readFileSync(await d.path(), "utf8");
  ok(/^﻿"at","role"/.test(csvTxt) && csvTxt.split("\r\n").length === 7 && /"outlier"/.test(csvTxt) && /"incompatible"/.test(csvTxt), "CSV has a header, 6 rows and the status column");
  [d] = await Promise.all([page.waitForEvent("download"), page.click('#pane-log [data-lga="export"]')]);
  const expPath = path.join(os.tmpdir(), "m4-export.json"); fs.copyFileSync(await d.path(), expPath);
  const exp = JSON.parse(fs.readFileSync(expPath, "utf8"));
  ok(exp.format === "shubietah-pcb-project" && /^[0-9a-f]{64}$/.test(exp.manifest.sha256) && exp.project.measurements.length === 6 && exp.project.board.model === "TestBoard", "export file has the manifest hash, 6 readings and the model");
  ok(!JSON.stringify(exp).includes("kicad_pcb (version"), "export does not contain the board file itself");

  // reload: the project is found again by the board's hash
  await page.reload();
  await open(page, BOARD);
  await page.waitForFunction(() => window.BVApp.state.proj && window.BVApp.state.proj.measurements.length === 6, null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => window.BVApp.state.proj && window.BVApp.state.proj.measurements.length) === 6, "after reload, opening the same board reopens the saved project");
  ok(await page.locator("#nLog").innerText() === "6", "count shown on the tab after reload");

  // another board: nothing auto-opened; opening the saved project shows the other-board warning
  await open(page, OTHER);
  await page.click('.tabs button[data-tab="log"]');
  ok(await page.evaluate(() => window.BVApp.state.proj) === null, "a different board does not open the project");
  await page.waitForSelector("#lgSavedList [data-lgopen]");
  await page.click("#lgSavedList [data-lgopen]");
  await page.waitForTimeout(200);
  ok(/different board/i.test(await page.locator("#pane-log").innerText()), "opening a project saved for another board warns");

  // import: good file opens, edited file refused
  await open(page, BOARD);
  await page.click('.tabs button[data-tab="log"]');
  const bad = JSON.parse(JSON.stringify(exp)); bad.project.measurements[0].value = "9.99";
  const badPath = path.join(os.tmpdir(), "m4-bad.json"); fs.writeFileSync(badPath, JSON.stringify(bad));
  await page.evaluate(() => { window.BVApp.state.proj = null; });
  await page.click('#pane-log [data-lga="import"]'); await page.setInputFiles("#fProj", badPath); await page.waitForTimeout(400);
  ok(await page.evaluate(() => window.BVApp.state.proj) === null && /checksum/.test(await page.locator("body").innerText()), "edited project file refused (checksum)");
  await page.click('#pane-log [data-lga="import"]'); await page.setInputFiles("#fProj", expPath); await page.waitForTimeout(400);
  ok(await page.evaluate(() => window.BVApp.state.proj && window.BVApp.state.proj.measurements.length) === 6, "exported file imports back with 6 readings");

  // Arabic: one language at a time
  await page.click("#bLang"); await page.waitForTimeout(300);
  const ar = await page.locator("#pane-log").innerText();
  ok(/[؀-ۿ]/.test(ar) && !/Save|Export|reading|Reference|Pending|Within|Outside/.test(ar) && /U1\.1/.test(ar), "Arabic: Log tab fully Arabic, pin names kept");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "m4-log-ar.png") });
  await page.click("#bLang"); await page.waitForTimeout(200);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "m4-log-en.png") });

  // two-step delete
  await page.click('#pane-log [data-lga="save"]'); await page.waitForTimeout(200);
  await page.click('#pane-log [data-lga="delete"]');
  ok(await page.evaluate(() => window.PWStore.list().then((l) => l.length)) === 1, "first press of Delete only asks to confirm");
  await page.click('#pane-log [data-lga="delete"]'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.PWStore.list().then((l) => l.length)) === 0, "second press deletes the saved project");

  // phone width: the form wraps without horizontal scroll
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300);
  const wide = await page.evaluate(() => { const w = innerWidth; return [document.documentElement.scrollWidth, [...document.querySelectorAll("#pane-log *")].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 4).map((e) => e.tagName + "." + e.className)]; });
  ok(wide[0] <= 391 && !wide[1].length, "no sideways scroll on a phone " + JSON.stringify(wide));

  ok(log.external.length === 0 && log.posts.length === 0, "nothing left the site " + JSON.stringify(log.external.concat(log.posts).slice(0, 3)));
  ok(log.errors.length === 0, "no page errors " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
