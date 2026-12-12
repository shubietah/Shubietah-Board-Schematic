// Older browsers: the Schematic Reader, Boardview and the Workbench on Chrome 109 (the last Chrome for
// Windows 7/8.1). pdf.js 6 needs Promise.withResolvers, Promise.try, URL.parse and ArrayBuffer.transferToFixedLength there (pcb-workbench/pw-polyfill.js).
// Needs an old Chromium: OLD_CHROME=/path/to/chrome (e.g. Chromium snapshot 1070081 = 109.0.5414) or
// /tmp/oldchrome/chrome-linux/chrome. Skips when none is found.
// Run: node tools/tests/browser/old_browser_test.js
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const EXE = process.env.OLD_CHROME || "/tmp/oldchrome/chrome-linux/chrome";
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  if (!fs.existsSync(EXE)) { console.log("skip: no old Chromium at " + EXE + " (set OLD_CHROME)"); return; }
  const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
  const FX = process.env.PW_FIXTURES || "/tmp/pw-fixtures", espPdf = path.join(FX, "esp32poe/ESP32-PoE_Rev_C.pdf"), espBrd = path.join(FX, "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
  const pdf = fs.existsSync(espPdf) ? espPdf : null;
  const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/schematic.html");
  const ver = await page.evaluate(() => (navigator.userAgent.match(/Chrome\/(\d+)/) || [0, 0])[1] | 0);
  ok(ver > 0 && ver < 119, "running an old Chrome (" + ver + ") without Promise.withResolvers: " + await page.evaluate(() => typeof Promise.withResolvers === "undefined" || "patched"));
  // Schematic Reader: a CAD PDF (real if fetched, else a generated one)
  const file = pdf || { name: "mini.pdf", mimeType: "application/pdf", buffer: Buffer.from(MiniPDF.build ? MiniPDF.build() : "") };
  await page.setInputFiles("#file", file);
  await page.waitForFunction(() => document.getElementById("res").style.display === "flex" || /Could not read/.test(document.body.innerText), null, { timeout: 60000 });
  const body = await page.evaluate(() => document.body.innerText);
  ok(!/Could not read this file/.test(body), "Schematic Reader opens the PDF " + ((body.match(/Could not read[^\n]*/) || [""])[0]));
  if (pdf) ok(await page.evaluate(() => SRApp.state.parts ? SRApp.state.parts.length : document.querySelectorAll("#tParts tr, tbody tr").length) > 50, "parts read from the ESP32-PoE PDF");
  const drawn = await page.evaluate(() => [...document.querySelectorAll("canvas")].some((c) => c.width > 100 && c.height > 100));
  ok(drawn, "the page is drawn (pdf.js worker runs)");
  if (pdf) { // the drawing itself, not only the canvas: a missing API inside the worker leaves the page blank
    const ops = await page.evaluate(async () => { const doc = SRApp.state.doc; return (await (await doc.getPage(1)).getOperatorList()).fnArray.length; }).catch((e) => "error " + e.message);
    ok(ops > 10000, "page 1 drawing commands in full (" + ops + ", 35785 expected)");
  }
  if (pdf) {
    await page.click('#tabs [data-t="nets"]');
    const conn = await page.waitForFunction(() => SRApp.state.conn && SRApp.state.conn.done, null, { timeout: 90000 }).then(() => true, () => false);
    ok(conn, "Nets tab: wires read in the worker");
  }
  // Boardview: a board, then the schematic PDF beside it
  await page.goto(ORIGIN + "/boardview.html");
  if (fs.existsSync(espBrd)) {
    await page.setInputFiles("#fBoard", espBrd);
    await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 60000 });
    ok(await page.evaluate(() => BV.S.board.parts.length) > 100, "Boardview opens a board file (worker)");
    if (pdf) {
      await page.setInputFiles("#fPdf", pdf);
      const ready = await page.waitForFunction(() => BV.PDF && BV.PDF.doc, null, { timeout: 60000 }).then(() => true, () => false);
      ok(ready, "Boardview opens the schematic PDF");
    }
  } else console.log("skip boardview real files (run tools/tests/fixtures/fetch_open_fixtures.sh)");
  await page.goto(ORIGIN + "/pcb-workbench.html?nointro");
  await page.waitForTimeout(1500);
  ok(await page.locator("#fSch").count() === 1, "Workbench page loads");
  ok(log.errors.length === 0 && log.external.length === 0, "no page errors, nothing sent " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
