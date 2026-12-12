// Boardview M6: BOM view of the Parts tab (pcb-workbench/pw-bom.js). Real ESP32-PoE KiCad file if fetched
// (tools/tests/fixtures/fetch_open_fixtures.sh), else skips that part; the demo .brd (no values) always.
// Run: node tools/tests/browser/bv_bom_test.js
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const ESP = path.join(process.env.PW_FIXTURES || "/tmp/pw-fixtures", "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  if (fs.existsSync(ESP)) {
    await page.setInputFiles("#fBoard", ESP);
    await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
    await page.click('.tabs [data-tab="parts"]');
    ok(await page.locator("#bBom").isVisible() && !(await page.locator("#bBomCsv").isVisible()), "Parts tab has a BOM button; CSV button hidden until BOM view");
    await page.click("#bBom");
    ok(await page.locator("#bBom").getAttribute("aria-pressed") === "true" && await page.locator("#bBomCsv").isVisible(), "BOM view on, CSV button shown");
    const rows = await page.locator("#lstParts [data-bom]").count();
    const first = await page.locator("#lstParts [data-bom]").first().innerText();
    ok(rows > 10 && /^\d+× /.test(first), "BOM lines listed (" + rows + " in view), e.g. " + first.replace(/\n/g, " "));
    await page.fill("#fltParts", "100nF"); await page.waitForTimeout(100);
    const f = await page.locator("#lstParts [data-bom]").allInnerTexts();
    ok(f.length >= 1 && f.every((x) => /100nF/i.test(x)), "filter works on values: " + f.length + " lines with 100nF");
    const line = page.locator("#lstParts [data-bom]", { hasText: "C0402" }).first();
    const qty = +((await line.innerText()).match(/^(\d+)×/) || [0, 0])[1];
    await line.click(); await page.waitForTimeout(150);
    const info = await page.locator("#pane-info").innerText();
    ok(/from the board file/.test(info) && new RegExp("Parts \\(" + qty + "\\)").test(info) && await page.locator("#pane-info a[data-part]").count() === qty, "clicking a line shows its " + qty + " parts as links, labelled from the board file");
    ok(await page.evaluate(() => BV.S.bomSel != null && BV.S.sel === null), "line chosen (its parts are outlined on the board)");
    const [dlEv] = await Promise.all([page.waitForEvent("download"), page.click('.tabs [data-tab="parts"]').then(() => page.click("#bBomCsv"))]);
    const csv = fs.readFileSync(await dlEv.path(), "utf8");
    ok(/\.bom\.csv$/.test(dlEv.suggestedFilename()) && /Qty,References,Value,Part number,Device \/ footprint,Type,Side,Source/.test(csv) && csv.split("\r\n").length > 40, "CSV downloaded (" + (csv.split("\r\n").length - 2) + " lines)");
    await page.click("#pane-parts").catch(() => {});
    await page.locator("#lstParts [data-bom]").first().click(); await page.waitForTimeout(100);
    await page.locator("#pane-info a[data-part]").first().click(); await page.waitForTimeout(100);
    ok(await page.evaluate(() => BV.S.sel && BV.S.sel.kind === "part" && BV.S.bomSel === null), "clicking a part in the line selects it (line cleared)");
    await page.click('.tabs [data-tab="parts"]'); await page.fill("#fltParts", ""); await page.click("#bBom"); await page.waitForTimeout(100);
    ok(await page.locator("#lstParts [data-part]").count() > 10 && await page.locator("#lstParts [data-bom]").count() === 0, "BOM off: part list as before");
  } else console.log("skip ESP32-PoE part (run tools/tests/fixtures/fetch_open_fixtures.sh)");
  // demo board: no values in the file
  await page.evaluate(() => localStorage.setItem("kb_lang", "ar")); await page.reload();
  await page.evaluate(() => { document.getElementById("bDemo") ? document.getElementById("bDemo").click() : null; });
  if (!(await page.evaluate(() => !!BVApp.state.board))) {
    const D = await page.evaluate(() => BVDemo.brdText(BVDemo.model()));
    await page.setInputFiles("#fBoard", { name: "demo.brd", mimeType: "application/octet-stream", buffer: Buffer.from(D) });
  }
  await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
  await page.click('.tabs [data-tab="parts"]'); await page.click("#bBom"); await page.waitForTimeout(100);
  const ar = await page.locator("#pane-parts").innerText();
  ok(/غير موجود في الملف/.test(ar) && /قائمة القطع/.test(ar), "Arabic, board with no values: lines say 'not in the file'");
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
