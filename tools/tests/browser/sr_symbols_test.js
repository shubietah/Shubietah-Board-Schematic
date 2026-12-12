// Schematic Reader: Symbols tab (symbol library). A made-up PDF with R, C, Q and U parts (tools/tests/lib/mini-pdf.js),
// and the real ESP32-PoE PDF if fetched. Run: node tools/tests/browser/sr_symbols_test.js
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const ESP = path.join(process.env.PW_FIXTURES || "/tmp/pw-fixtures", "esp32poe/ESP32-PoE_Rev_C.pdf");
async function open(page, file) {
  await page.setInputFiles("#file", file);
  await page.waitForFunction(() => document.getElementById("res").style.display === "flex", null, { timeout: 60000 });
}
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/schematic.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  const pdf = new MiniPDF(), pg = pdf.page(400, 300);
  [["R1", "10K"], ["R2", "4.7K"], ["R3", "1K"], ["C1", "100nF"], ["C2", "10uF"], ["Q1", "AO3401"], ["U1", "TPS54331"]].forEach(([r, v], i) => pg.text(20 + (i % 4) * 90, 250 - Math.floor(i / 4) * 60, r, { size: 7 }).text(20 + (i % 4) * 90, 240 - Math.floor(i / 4) * 60, v, { size: 6 }));
  await open(page, { name: "sym.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) });
  ok(await page.locator('#tabs button[data-t="sym"]').count() === 1, "Symbols tab present");
  await page.click('#tabs button[data-t="sym"]');
  const rows = await page.locator("#tSym tr").allInnerTexts();
  ok(await page.locator("#nSym").innerText() === "4" && rows.length === 4, "4 letter groups in this file: " + rows.map((x) => x.replace(/\s+/g, " ").trim()).join(" | "));
  ok(/^\s*R\s+Resistor\s+3\b/.test(rows[0]) && rows.some((x) => /Q\s+Transistor \/ MOSFET\s+1/.test(x)), "R first (3 parts), Q is transistor / MOSFET");
  ok(await page.locator("#tSym tr svg").count() === 4, "each line has its symbol drawing");
  ok(/check the legend page of your schematic/.test(await page.locator("#symNote").innerText()), "says these are the usual letters, not read from the file's legend");
  await page.click("#pane-sym summary");
  ok(await page.locator("#tSymAll tr").count() > 40, "all known letters listed (" + await page.locator("#tSymAll tr").count() + ")");
  await page.locator("#tSym tr", { hasText: "Capacitor" }).click();
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.getElementById("pane-parts").classList.contains("act")) && await page.locator("#tParts tr").count() === 2, "clicking Capacitor lists the 2 capacitors in the Parts tab");
  // Arabic
  await page.click("#bLang"); await page.click('#tabs button[data-t="sym"]');
  const ar = await page.locator("#pane-sym").innerText();
  ok(/مقاومة/.test(ar) && /راجع صفحة دليل الرموز/.test(ar) && !/Resistor/.test(ar), "Arabic: one language only");
  await page.click("#bLang");
  if (fs.existsSync(ESP)) {
    await page.reload(); await open(page, ESP); await page.click('#tabs button[data-t="sym"]');
    const k = +(await page.locator("#nSym").innerText()), tot = await page.evaluate(() => SRApp.state.res.parts.length);
    const sum = await page.evaluate(() => [...document.querySelectorAll("#tSym tr td:nth-child(4) b")].reduce((a, b) => a + +b.textContent, 0));
    ok(k >= 5 && sum === tot, "ESP32-PoE: " + k + " letter groups covering all " + tot + " parts");
  } else console.log("skip ESP32-PoE (run tools/tests/fixtures/fetch_open_fixtures.sh)");
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
