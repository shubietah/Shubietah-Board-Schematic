// Boardview M6: marking decoder in the part panel (SMD resistor / capacitor / inductor / tantalum codes, using the
// site's kb-codes.js decoders). Synthetic KiCad board. Run: node tools/tests/browser/bv_marking_test.js
"use strict";
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const fp = (ref, x) => `(footprint "X" (layer "F.Cu") (at ${x} 0) (property "Reference" "${ref}") (property "Value" "x") (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu") (net "A${x}")) (pad "2" smd rect (at 2 0) (size 1 1) (layers "F.Cu") (net "GND")))`;
const BOARD = { name: "m.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(["(kicad_pcb (version 20240108)", fp("R1", 0), fp("C1", 10), fp("L1", 20), fp("U1", 30), ")"].join("\n")) };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD); await page.waitForFunction(() => window.BVApp.state.board);
  const sel = (r) => page.evaluate((x) => BV.select({ kind: "part", i: BV.S.board.parts.findIndex((p) => p.name === x) }), r);
  const dec = async (code) => { await page.fill("#decIn", code); await page.waitForTimeout(50); return (await page.locator("#decOut").innerText()).replace(/\s+/g, " ").trim(); };
  await sel("R1");
  ok(await page.locator("#decBox").count() === 1 && /Code on the part/.test(await page.locator("#decBox").innerText()), "resistor: 'Code on the part' box");
  ok(/^10 kΩ/.test(await dec("103")), "103 → 10 kΩ");
  ok(/^4\.7 Ω/.test(await dec("4R7")), "4R7 → 4.7 Ω");
  const e96 = await dec("01C"); ok(/^10 kΩ ±1%/.test(e96) && /How it was read/.test(e96), "01C → 10 kΩ ±1% (EIA-96), with how it was read: " + e96.slice(0, 60));
  ok(/Not a recognised resistor code/.test(await dec("zz")), "nonsense → says it is not a resistor code");
  ok(/not checked against the board file/.test(await page.locator("#decBox").innerText()), "says the code is not checked against the board file");
  await sel("C1");
  ok(/^100 nF/.test(await dec("104")), "capacitor: 104 → 100 nF");
  await page.check("#decTan");
  ok(/100 µF\s*·\s*16 V/.test(await dec("107C")), "tantalum ticked: 107C → 100 µF 16 V");
  await sel("L1"); ok(/^2\.2 µH/.test(await dec("2R2")), "inductor: 2R2 → 2.2 µH");
  await sel("U1"); ok(await page.locator("#decBox").count() === 0 && await page.locator("form[data-mark]").count() === 1, "IC: no code box; the chip marking look-up form instead");
  // Arabic
  await page.click("#bLang"); await sel("R1");
  const ar = await page.locator("#decBox").innerText();
  ok(/الكود المكتوب على القطعة/.test(ar) && !/Code on the part/.test(ar), "Arabic box");
  const ra = await dec("4R7"); ok(/4\.7 Ω/.test(ra) && /كيف قُرئ الكود/.test(ra), "Arabic: result with Arabic explanation");
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
