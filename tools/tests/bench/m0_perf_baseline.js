// Performance baseline for the current Boardview on a synthetic 50,000-pin board and the
// Schematic Reader on a real PDF. Prints JSON. Measured, not asserted (spec section 5).
// node tools/tests/bench/m0_perf_baseline.js [pins] [schematic.pdf]
"use strict";
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), os = require("os");
const { servePage, ORIGIN, ROOT } = require("../browser/serve.js");
const { bigModel } = require("./big_board.js");
const pins = +process.argv[2] || 50000, sch = process.argv[3] || "(private test folder, not published)";
(async () => {
  const out = { date: new Date().toISOString(), node: process.version, cpu: os.cpus()[0].model, cores: os.cpus().length, pins };
  const browser = await chromium.launch(); out.browser = "Chromium " + browser.version();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await servePage(page);
  await page.addInitScript(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ type: "longtask", buffered: true }); });
  await page.goto(ORIGIN + "/boardview.html");
  const f = path.join(os.tmpdir(), "bench_big.brd"); fs.writeFileSync(f, globalThis.BVDemo.brdText(bigModel(pins)));
  out.boardFileBytes = fs.statSync(f).size;
  await page.evaluate(() => { window.__lt = []; });
  let t0 = Date.now();
  await page.setInputFiles("#fBoard", f);
  await page.waitForFunction(() => /pins/.test(document.getElementById("stat").textContent), null, { timeout: 120000 });
  out.boardLoadMs = Date.now() - t0;
  out.boardLoadLongTasksMs = await page.evaluate(() => window.__lt.slice());
  // pan/zoom: 60 wheel steps, frame intervals measured with rAF in the page
  await page.evaluate(() => { window.__fr = []; let last = performance.now(); const tick = (t) => { window.__fr.push(t - last); last = t; if (window.__fr.length < 400) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const box = await page.$("#cv") || await page.$("canvas");
  const bb = await box.boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(16); }
  for (let i = 0; i < 30; i++) { await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2 + (i % 2 ? 80 : -80), bb.y + bb.height / 2, { steps: 4 }); await page.mouse.up(); }
  const fr = (await page.evaluate(() => window.__fr)).slice(2).sort((a, b) => a - b);
  const pct = (a, p) => a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1) : null;
  out.frameMs = { n: fr.length, p50: pct(fr, 0.5), p95: pct(fr, 0.95), max: pct(fr, 1) };
  // search
  const st = [];
  for (const q of ["U1000", "NET_77", "PR100", "GND", "C1999"]) { t0 = Date.now(); await page.fill("#q", q); await page.waitForFunction(() => document.getElementById("sugg").children.length > 0 || true); await page.keyboard.press("Enter"); await page.waitForTimeout(0); st.push(Date.now() - t0); }
  out.searchMs = st;
  out.heapMB = await page.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
  fs.unlinkSync(f);
  // schematic reader on a real PDF
  if (fs.existsSync(sch)) {
    const p2 = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await servePage(p2);
    await p2.addInitScript(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ type: "longtask", buffered: true }); });
    await p2.goto(ORIGIN + "/schematic.html"); await p2.evaluate(() => { window.__lt = []; });
    t0 = Date.now(); await p2.setInputFiles("#file", sch);
    await p2.waitForFunction(() => document.getElementById("res").style.display === "flex", null, { timeout: 300000 });
    out.schematic = { file: path.basename(sch), bytes: fs.statSync(sch).size, totalMs: Date.now() - t0, stats: await p2.evaluate(() => SRApp.state.res.stats), longTasks: (await p2.evaluate(() => window.__lt)).map(x => Math.round(x)), heapMB: await p2.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null) };
  }
  out.boardLoadLongTasksMs = out.boardLoadLongTasksMs.map(Math.round);
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
