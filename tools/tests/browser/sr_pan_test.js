// Schematic Reader: hand tool. Dragging the page with the mouse scrolls it (owner 12 Dec 2026: "can i use hand grab
// to move pdf"). Also in the Workbench's embedded reader. A made-up one-page PDF (tools/tests/lib/mini-pdf.js).
// Run: node tools/tests/browser/sr_pan_test.js   (OLD_CHROME=/path/to/chrome runs it in an old Chromium too)
"use strict";
const path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
async function check(page, label, mouse) {
  const pdf = new MiniPDF(), pg = pdf.page(600, 400);
  for (let i = 0; i < 12; i++) pg.text(20 + (i % 4) * 140, 360 - Math.floor(i / 4) * 120, "R" + (i + 1), { size: 8 }).text(20 + (i % 4) * 140, 350 - Math.floor(i / 4) * 120, "10K", { size: 7 });
  await page.setInputFiles("#file", { name: "pan.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) });
  await page.waitForFunction(() => document.getElementById("res").style.display === "flex", null, { timeout: 60000 });
  await page.waitForFunction(() => document.getElementById("pvin").style.display === "block", null, { timeout: 20000 });
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("pv")).cursor) === "grab", label + ": hand cursor over the page");
  for (let i = 0; i < 3; i++) await page.click("#pvIn");
  await page.waitForTimeout(300);
  await page.locator("#pv").scrollIntoViewIfNeeded();  // in the Workbench pane the page view sits below the lists
  const box = await page.locator("#pv").boundingBox();
  const s0 = await page.evaluate(() => { const b = document.getElementById("pv"); b.scrollLeft = 200; b.scrollTop = 200; return [b.scrollLeft, b.scrollTop]; });
  const cx = box.x + box.width / 2, cy = box.y + Math.min(box.height / 2, 150);
  await mouse.move(cx, cy); await mouse.down();
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("pv")).cursor) === "grabbing", label + ": grabbing cursor while dragging");
  await mouse.move(cx - 60, cy - 40, { steps: 5 }); await mouse.move(cx - 120, cy - 80, { steps: 5 }); await mouse.up();
  const s1 = await page.evaluate(() => [document.getElementById("pv").scrollLeft, document.getElementById("pv").scrollTop]);
  ok(Math.abs(s1[0] - s0[0] - 120) <= 2 && Math.abs(s1[1] - s0[1] - 80) <= 2, label + ": drag left/up 120/80 px moves the page by the same amount (" + s0 + " -> " + s1 + ")");
  await mouse.move(cx - 200, cy - 100);
  const s2 = await page.evaluate(() => [document.getElementById("pv").scrollLeft, document.getElementById("pv").scrollTop]);
  ok(s2[0] === s1[0] && s2[1] === s1[1], label + ": moving after release does not scroll");
  ok(await page.evaluate(() => !String(getSelection()).length), label + ": no text selected by the drag");
}
(async () => {
  const exe = process.env.OLD_CHROME;
  const browser = await chromium.launch(exe ? { executablePath: exe, args: ["--no-sandbox"] } : {});
  console.log("Chromium", browser.version());
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/schematic.html");
  await check(page, "Schematic Reader", page.mouse);
  // the same reader inside the Workbench (left pane)
  await page.evaluate(() => localStorage.setItem("pw_intro_seen", "1"));  // first-visit dialog: pw_intro_test.js
  await page.goto(ORIGIN + "/pcb-workbench.html");
  await page.waitForFunction(() => { const f = document.getElementById("fSch"); return f && f.contentWindow && f.contentWindow.SRApp; }, null, { timeout: 30000 });
  await check(page.frame({ url: /schematic/ }), "Workbench", page.mouse);
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
