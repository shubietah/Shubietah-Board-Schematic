// Boardview: board files are read in a background worker (boardview/bv-parse-worker.js) with Stop,
// and a new file ends the previous read. Measures the longest main-thread task while a 50k-pin
// board is read. Run: node tools/tests/browser/bv_worker_test.js   (needs Playwright + Chromium)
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
  // long tasks on the main thread while the big board is read
  // (only tasks after the file input fires: the test tool's own file hand-over is a long task of its own)
  await page.evaluate(() => { window.__lt = []; window.__t0 = 0; document.getElementById("fBoard").addEventListener("change", () => { window.__t0 = performance.now(); }, true);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (window.__t0 && e.startTime >= window.__t0) window.__lt.push(e.duration); })).observe({ type: "longtask", buffered: false }); });
  const t0 = Date.now();
  await page.setInputFiles("#fBoard", { name: "big.brd", mimeType: "application/octet-stream", buffer: BIG });
  await page.waitForFunction(() => window.BVApp.state.board && window.BVApp.state.board.pins.length > 40000, null, { timeout: 60000 });
  await page.waitForTimeout(1500); // first paint and the Power tab count
  const ms = Date.now() - t0 - 1500;
  ok(log.served.includes("/boardview/bv-parse-worker.js") && log.served.includes("/boardview/bv-formats.js"), "board read in the background worker");
  const lt = await page.evaluate(() => window.__lt.slice().sort((a, b) => b - a).slice(0, 3).map(Math.round));
  console.log("     50k-pin board ready in " + ms + " ms; longest main-thread tasks (ms): " + JSON.stringify(lt));
  // shared CI runners are about 2x slower than a desktop, so the limit there is wider (env CI is set by GitHub Actions)
  const LIM = process.env.CI ? 200 : 100;
  ok((lt[0] || 0) < LIM, "longest main-thread task on the 50k-pin board under " + LIM + " ms (was ~700 ms, then ~260 ms)");
  const pins = await page.evaluate(() => window.BVApp.state.board.pins.length);
  ok(pins > 40000 && await page.evaluate(() => window.BVApp.state.board.nets instanceof Map), "board arrives whole (" + pins + " pins, nets map)");
  // search still works on a board that came from the worker
  await page.fill("#q", "PP3V3_S5"); await page.press("#q", "Enter"); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.BVApp.state.sel && window.BVApp.state.sel.net === "PP3V3_S5"), "search works on the worker-read board");

  // Stop: end a read in progress
  await page.setInputFiles("#fBoard", { name: "big2.brd", mimeType: "application/octet-stream", buffer: BIG });
  await page.waitForSelector("#bStopParse", { timeout: 5000 }).catch(() => {});
  const hadStop = await page.locator("#bStopParse").count();
  if (hadStop) { await page.click("#bStopParse"); await page.waitForTimeout(200); }
  ok(hadStop === 1, "a Stop button is shown while reading");
  // a new file replaces a read in progress
  await page.setInputFiles("#fBoard", { name: "big3.brd", mimeType: "application/octet-stream", buffer: BIG });
  await page.waitForTimeout(50);
  await page.evaluate(() => document.getElementById("bDemo") && document.getElementById("bDemo").click());
  await page.waitForFunction(() => window.BVApp.state.board && window.BVApp.state.board.pins.length < 5000, null, { timeout: 30000 });
  await page.waitForTimeout(3000);
  ok(await page.evaluate(() => window.BVApp.state.board.pins.length < 5000), "a newer file wins; the older read never replaces it");
  // a bad file still gives the plain error from the worker
  await page.setInputFiles("#fBoard", { name: "x.brd", mimeType: "application/octet-stream", buffer: Buffer.from("hello, not a board") });
  await page.waitForSelector("#err .err", { timeout: 10000 });
  ok(/not a boardview format/.test(await page.locator("#err").innerText()), "unknown file: plain error message from the worker");
  ok(log.external.length === 0 && log.posts.length === 0, "nothing left the site");
  ok(log.errors.length === 0, "no page errors " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
