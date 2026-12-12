// Boardview M6: BGA ball map in the part panel. Synthetic KiCad board (tools/tests/lib/bga-board.js) with a named
// 23 x 23 BGA, a numbered bottom-side grid part and a QFP. Run: node tools/tests/browser/bv_bga_test.js
"use strict";
const path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
const L = require(path.join(__dirname, "../lib/bga-board.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const BOARD = { name: "bga.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.board([
  L.bga({ ref: "U1", rows: 23, cols: 23, pitch: 0.8, named: true, hole: 5, at: [50, 50] }),
  L.bga({ ref: "U7", rows: 8, cols: 10, pitch: 0.5, named: false, at: [90, 50], side: "B" }),
  L.qfp("U4", [20, 20], 25, 0.5)])) };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD);
  await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
  const sel = (ref) => page.evaluate((r) => BV.select({ kind: "part", i: BV.S.board.parts.findIndex((p) => p.name === r) }), ref);
  await sel("U1"); await page.waitForSelector("#bgaBox");
  const t1 = await page.locator("#bgaBox").innerText();
  ok(/Ball map/.test(t1) && /23 × 23 · 504 balls · pitch 0\.80 mm/.test(t1), "U1: ball map 23 × 23, 504 balls, 0.80 mm pitch");
  ok(/Ball names from the board file/.test(t1) && /Ground 100/.test(t1) && /empty places 25/.test(t1), "names from the file, counts by kind shown");
  ok(await page.locator("#bgaBox rect[data-pin]").count() === 504 && await page.locator("#bgaBox text", { hasText: "AA" }).count() >= 1, "one ball per pin, row labels include AA");
  // click ball J5: selects that pin, its net highlighted in the map
  const pinJ5 = await page.evaluate(() => { const b = BV.S.board, p = b.parts.find((x) => x.name === "U1"); return p.pins.find((i) => b.pins[i].num === "J5"); });
  await page.locator(`#bgaBox rect[data-pin="${pinJ5}"]`).click();
  await page.waitForTimeout(150);
  ok(await page.evaluate((i) => BV.S.sel && BV.S.sel.kind === "pin" && BV.S.sel.i === i, pinJ5), "clicking ball J5 selects pin U1.J5");
  ok(await page.locator("#bgaBox").count() === 1 && await page.locator(`#bgaBox rect[data-pin="${pinJ5}"][stroke]`).count() === 1, "map still shown for the pin, J5 marked");
  // GND ball: all ground balls highlighted as the selected net
  const gnd = await page.evaluate(() => { const b = BV.S.board, p = b.parts.find((x) => x.name === "U1"); return p.pins.find((i) => b.pins[i].net === "GND"); });
  await page.locator(`#bgaBox rect[data-pin="${gnd}"]`).click(); await page.waitForTimeout(150);
  ok(await page.locator("#bgaBox rect[stroke]").count() === 100, "selecting a ground ball marks all 100 ground balls of the part");
  // numbered bottom part: position grid, mirrored note
  await sel("U7"); await page.waitForSelector("#bgaBox");
  const t7 = await page.locator("#bgaBox").innerText();
  ok(/8 × 10|10 × 8/.test(t7) && /no ball names, so rows and columns are only numbered/.test(t7) && /on the bottom: shown mirrored/.test(t7), "U7: position grid, says names unknown and mirrored (bottom)");
  await sel("U4"); await page.waitForTimeout(150);
  ok(await page.locator("#bgaBox").count() === 0, "QFP U4: no ball map");
  // Arabic
  await page.evaluate(() => localStorage.setItem("kb_lang", "ar")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD); await page.waitForFunction(() => window.BVApp.state.board);
  await sel("U1"); await page.waitForSelector("#bgaBox");
  const ta = await page.locator("#bgaBox").innerText();
  ok(/خريطة الكرات/.test(ta) && /أسماء الكرات من ملف اللوحة/.test(ta) && !/Ball map/.test(ta), "Arabic: map texts in Arabic only");
  // phone width: the map fits the panel
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300);
  const fits = await page.evaluate(() => { const s = document.querySelector("#bgaBox svg"); if (!s) return null; const r = s.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.width > 100; });
  ok(fits !== false, "phone width: map fits the screen (" + fits + ")");
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
