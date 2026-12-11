// Boardview: part and net lists show every entry (no 600/800 cap) through a virtual list that keeps only the
// visible rows in the page. Run: node tools/tests/browser/bv_lists_test.js   (needs Playwright + Chromium)
"use strict";
const { chromium } = require("playwright");
const path = require("path");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const BIG = require("child_process").execFileSync(process.execPath, [path.join(__dirname, "../bench/big_board.js"), "50000"], { maxBuffer: 1 << 28 });
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en"));
  await page.setInputFiles("#fBoard", { name: "big.brd", mimeType: "application/octet-stream", buffer: BIG });
  await page.waitForFunction(() => window.BVApp.state.board && window.BVApp.state.board.pins.length > 40000, null, { timeout: 60000 });
  const nParts = await page.evaluate(() => BVApp.state.board.parts.length), nNets = await page.evaluate(() => BVApp.state.board.nets.size);
  await page.click('.tabs button[data-tab="parts"]'); await page.waitForTimeout(200);
  let rows = await page.locator("#lstParts [data-part]").count();
  ok(nParts > 600 && rows > 10 && rows < 200, `parts: ${nParts} parts, only ${rows} rows in the page`);
  // last part reachable by scrolling
  const last = await page.evaluate(() => { const b = BVApp.state.board, C = new Intl.Collator(undefined, { numeric: true }); return b.parts.map((p) => p.name).sort(C.compare).pop(); });
  await page.evaluate(() => { const p = document.getElementById("pane-parts"); p.scrollTop = p.scrollHeight; });
  await page.waitForTimeout(300);
  ok(await page.locator(`#lstParts [data-part]`, { hasText: last }).count() >= 1, "scrolling to the end shows the last part " + last);
  // click a row selects it
  const row = page.locator("#lstParts [data-part]").last(); const i = +(await row.getAttribute("data-part"));
  await row.click();
  ok(await page.evaluate((i) => BVApp.state.sel && BVApp.state.sel.kind === "part" && BVApp.state.sel.i === i, i), "clicking a row selects that part");
  // filter
  await page.click('.tabs button[data-tab="parts"]');
  await page.fill("#fltParts", "U100"); await page.waitForTimeout(300);
  const f = await page.locator("#lstParts [data-part]").allInnerTexts();
  ok(f.length >= 1 && f.every((x) => /U100/.test(x)), "filter keeps working (" + f.length + " rows)");
  await page.fill("#fltParts", ""); await page.waitForTimeout(200);
  // nets
  await page.click('.tabs button[data-tab="nets"]'); await page.waitForTimeout(200);
  rows = await page.locator("#lstNets [data-net]").count();
  ok(nNets > 800 && rows > 10 && rows < 200, `nets: ${nNets} nets, only ${rows} rows in the page`);
  await page.evaluate(() => { const p = document.getElementById("pane-nets"); p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(300);
  const lastNet = await page.evaluate(() => { const C = new Intl.Collator(undefined, { numeric: true }); return [...BVApp.state.board.nets.keys()].sort(C.compare).pop(); });
  ok(await page.locator("#lstNets [data-net]", { hasText: lastNet }).count() >= 1, "scrolling to the end shows the last net " + lastNet);
  ok(log.errors.length === 0, "no page errors " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
