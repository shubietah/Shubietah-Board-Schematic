// PCB Workbench layout (owner 12 Dec 2026: "make both windows larger and add note or label below each"):
// a caption under each pane (EN / AR, one language at a time), a "Larger" button that gives one pane the full
// width and back, and more room for the drawing inside each pane. Run: node tools/tests/browser/pw_layout_test.js
"use strict";
const path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 950 }, deviceScaleFactor: +(process.env.SHOT_SCALE || 1) });
  const log = await servePage(page); watchErrors(page, log);
  await page.addInitScript(() => { try { localStorage.setItem("pw_intro_seen", "1"); } catch (e) { /* about:blank */ } });
  await page.goto(ORIGIN + "/pcb-workbench.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.waitForFunction(() => { const f = document.getElementById("fSch"); return f.contentWindow && f.contentWindow.SRApp; }, null, { timeout: 30000 });
  const cap = async (id) => (await page.locator(id).innerText()).replace(/\s+/g, " ");
  ok(/Schematic Reader/.test(await cap("#capSch")) && /drag it to move/.test(await cap("#capSch")), "caption under the schematic pane: " + await cap("#capSch"));
  ok(/Boardview/.test(await cap("#capBoard")) && /find it in the schematic/.test(await cap("#capBoard")), "caption under the board pane: " + await cap("#capBoard"));
  const below = await page.evaluate(() => ["Sch", "Board"].every((k) => { const f = document.getElementById("f" + k).getBoundingClientRect(), c = document.getElementById("cap" + k).getBoundingClientRect(); return c.top >= f.bottom - 1 && c.height > 10 && c.bottom <= innerHeight; }));
  ok(below, "each caption sits right under its pane and on screen");
  // more room for the drawing
  const sch = page.frame({ url: /schematic/ });
  const pdf = new MiniPDF(); pdf.page(600, 400).text(20, 300, "R1", { size: 8 }).text(20, 290, "10K", { size: 7 });
  await sch.setInputFiles("#file", { name: "l.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) });
  await sch.waitForFunction(() => document.getElementById("res").style.display === "flex", null, { timeout: 30000 });
  const share = await sch.evaluate(() => document.getElementById("right").getBoundingClientRect().width / document.body.clientWidth);
  ok(share > 0.5, "schematic page view takes " + Math.round(share * 100) + "% of its pane (was 44%)");
  const bw = await page.frame({ url: /boardview/ }).evaluate(() => document.getElementById("side").getBoundingClientRect().width);
  ok(bw <= 301, "board side panel " + Math.round(bw) + " px (was 380), so the board drawing is wider");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-both.png" });
  // Larger
  const w0 = await page.evaluate(() => document.getElementById("pSch").getBoundingClientRect().width);
  await page.click('#capSch .bMax');
  const m = await page.evaluate(() => ({ w: document.getElementById("pSch").getBoundingClientRect().width, board: getComputedStyle(document.getElementById("pBoard")).display, txt: document.querySelector("#capSch .bMax").textContent, pr: document.querySelector("#capSch .bMax").getAttribute("aria-pressed") }));
  ok(m.w > w0 * 1.6 && m.w >= 1910 && m.board === "none" && /Show both/.test(m.txt) && m.pr === "true", "Larger: schematic takes the full width (" + Math.round(w0) + " -> " + Math.round(m.w) + " px), button says Show both");
  const z0 = await sch.evaluate(() => SRApp.state.pv.zoom);
  await page.waitForFunction(() => document.getElementById("fSch").contentWindow.SRApp.state.pv.zoom > 0, null, { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
  const z1 = await sch.evaluate(() => SRApp.state.pv.zoom);
  ok(z1 > z0 * 1.2, "a fitted page grows with the pane (zoom " + z0.toFixed(2) + " -> " + z1.toFixed(2) + ")");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-larger.png" });
  await page.click('#capSch .bMax');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("pBoard")).display !== "none" && /Larger/.test(document.querySelector("#capSch .bMax").textContent)), "Show both: both panes back");
  await page.click('#capBoard .bMax');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("pSch")).display === "none" && document.getElementById("pBoard").getBoundingClientRect().width >= 1910), "Larger on the board pane: board takes the full width");
  await page.click('#capBoard .bMax');
  // Arabic: one language
  await page.click("#bLang");
  const ar = await cap("#capSch") + " " + await cap("#capBoard");
  ok(/قارئ المخططات/.test(ar) && /عارض البوردة/.test(ar) && /تكبير/.test(ar) && !/Schematic|Boardview|Larger/.test(ar), "Arabic captions only: " + ar.slice(0, 80));
  await page.click("#bLang");
  // phone: captions stay, Larger hidden (one pane at a time already)
  await page.setViewportSize({ width: 390, height: 800 });
  ok(await page.evaluate(() => getComputedStyle(document.querySelector("#capSch .bMax")).display === "none" && document.getElementById("capSch").getBoundingClientRect().height > 10), "phone: caption shown, no Larger button");
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
