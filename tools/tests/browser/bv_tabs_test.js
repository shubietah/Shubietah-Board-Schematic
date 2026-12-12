// Boardview M6: several boards open as tabs. Two synthetic KiCad boards; each tab keeps its own selection,
// view side, notes and Log; closing tabs; a file that fails to open does not lose the open boards; the Workbench
// (embedded Boardview) has no tabs. Run: node tools/tests/browser/bv_tabs_test.js
"use strict";
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const fp = (ref, x, net) => `(footprint "X" (layer "F.Cu") (at ${x} 0) (property "Reference" "${ref}") (property "Value" "x") (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu") (net "${net}")) (pad "2" smd rect (at 2 0) (size 1 1) (layers "F.Cu") (net "GND")))`;
const board = (name, refs) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(["(kicad_pcb (version 20240108)"].concat(refs.map((r, i) => fp(r, i * 6, "N_" + r)), [")"]).join("\n")) });
const A = board("alpha.kicad_pcb", ["R1", "R2", "C1"]), B = board("beta.kicad_pcb", ["U9", "Q3", "C7", "C8"]);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  const open = async (f) => { await page.setInputFiles("#fBoard", f); await page.waitForFunction((nm) => BV.S.board && BV.S.board.fileName === nm, f.name, { timeout: 8000 }).catch(async (e) => { console.log("DBG", await page.evaluate(() => [BV.S.board && BV.S.board.fileName, document.getElementById("err").innerText, document.getElementById("busy").innerText])); console.log(log.errors); throw e; }); await page.waitForTimeout(100); };
  const tabs = () => page.locator("#btabs [data-btab]").allInnerTexts();
  await open(A);
  ok(!(await page.locator("#btabs").isVisible()), "one board: no tab bar");
  await page.evaluate(() => BV.select({ kind: "part", i: BV.S.board.parts.findIndex((p) => p.name === "R2") }));
  await page.fill('#pane-info textarea[data-partnote="R2"]', "R2 note on alpha");
  await page.click("#vB"); await page.waitForTimeout(50);
  await open(B);
  ok(JSON.stringify(await tabs()) === JSON.stringify(["alpha.kicad_pcb", "beta.kicad_pcb"]) && await page.locator("#btabs .btab.on").innerText().then((x) => /beta/.test(x)), "second board opens in a new tab; both tabs shown, beta active");
  ok(await page.evaluate(() => BV.S.sel === null && BV.S.view.side === "T" && BV.S.board.parts.length === 4), "beta starts fresh: no selection, top side");
  await page.evaluate(() => BV.select({ kind: "part", i: BV.S.board.parts.findIndex((p) => p.name === "Q3") }));
  await page.click('#btabs [data-btab="0"]'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => BV.S.board.fileName === "alpha.kicad_pcb" && BV.S.sel && BV.S.board.parts[BV.S.sel.i].name === "R2" && BV.S.view.side === "B"), "back to alpha: its selection (R2) and bottom side kept");
  ok(await page.locator('#pane-info textarea[data-partnote="R2"]').inputValue() === "R2 note on alpha" && /alpha/.test(await page.title()), "alpha's note kept, title follows the tab");
  ok(await page.evaluate(() => BV.S.board.parts.length === 3 && !BV.S.board.parts.some((p) => p.name === "Q3")), "board data is alpha's (3 parts)");
  await page.click('#btabs [data-btab="1"]'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => BV.S.board.fileName === "beta.kicad_pcb" && BV.S.board.parts[BV.S.sel.i].name === "Q3"), "beta again: Q3 still selected");
  // search works on the tab on screen
  await page.fill("#q", "U9"); await page.press("#q", "Enter"); await page.waitForTimeout(150);
  ok(await page.evaluate(() => BV.S.sel && BV.S.board.parts[BV.S.sel.i] && BV.S.board.parts[BV.S.sel.i].name === "U9"), "search finds U9 on beta");
  // a file that cannot be read: the open boards stay in their tabs
  await page.setInputFiles("#fBoard", { name: "junk.brd", mimeType: "application/octet-stream", buffer: Buffer.from("not a board file at all\n") });
  await page.waitForFunction(() => /err/.test(document.getElementById("err").innerHTML), null, { timeout: 15000 }).catch(() => {});
  ok(await page.locator("#btabs [data-btab]").count() === 2 && await page.locator("#btabs .btab.on").count() === 0, "unreadable file: error shown, both boards still in tabs");
  await page.click('#btabs [data-btab="1"]'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => BV.S.board && BV.S.board.fileName === "beta.kicad_pcb") && !(await page.locator("#drop").isVisible()), "click a tab: back to beta");
  // close beta (on screen): alpha shown, bar hidden
  await page.click('#btabs [data-bclose="1"]'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => BV.S.board.fileName === "alpha.kicad_pcb") && !(await page.locator("#btabs").isVisible()), "close the tab on screen: alpha shown, one board left so no bar");
  // Arabic close label
  await open(B); await page.click("#bLang"); await page.waitForTimeout(50);
  ok(/إغلاق/.test(await page.locator('#btabs [data-bclose="0"]').getAttribute("title")), "Arabic: close button label");
  // Workbench: no tabs inside the embedded Boardview
  await page.goto(ORIGIN + "/pcb-workbench.html?nointro"); await page.waitForTimeout(1500);
  const fr = page.frameLocator("#fBoard");
  await fr.locator("#fBoard").setInputFiles(A); await page.waitForTimeout(1500);
  await fr.locator("#fBoard").setInputFiles(B); await page.waitForTimeout(1500);
  const bvf = page.frames().find((f) => /boardview\.html/.test(f.url()));
  ok(await bvf.evaluate(() => BV.S.board && BV.S.board.fileName === "beta.kicad_pcb" && document.getElementById("btabs").style.display !== "flex"), "embedded (Workbench): a second board replaces the first, no tabs");
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
