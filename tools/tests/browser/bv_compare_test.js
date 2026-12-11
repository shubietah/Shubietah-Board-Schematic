// Boardview M6: compare with another revision (Info tab). Two files, parsed locally, matched by reference,
// pin number and net; links go to parts and nets of the open board; CSV; EN/AR; nothing sent.
// Run: node tools/tests/browser/bv_compare_test.js   (needs Playwright + Chromium; real boards when fetched)
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
function kicad(name, parts) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, nets], i) => {
    L.push(`(footprint "X" (layer "F.Cu") (at ${10 + (i % 4) * 6} ${10 + Math.floor(i / 4) * 6}) (property "Reference" "${ref}") (property "Value" "x")`);
    nets.forEach((nn, j) => L.push(`  (pad "${j + 1}" smd rect (at ${j * 0.8} 0) (size 0.5 0.5) (layers "F.Cu") (net "${nn}"))`));
    L.push(")");
  });
  L.push(")");
  return { name, mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const A = kicad("rev1.kicad_pcb", [["U1", ["SDA", "GND", "VCC", "SCL"]], ["R1", ["SDA", "VCC"]], ["R2", ["SCL", "VCC"]], ["C9", ["VCC", "GND"]]]);
const B = kicad("rev2.kicad_pcb", [["U1", ["I2C_SDA", "GND", "VCC", "SCL", "INT"]], ["R1", ["I2C_SDA", "VCC"]], ["R2", ["SCL", "GND"]], ["Q1", ["INT", "GND", "VCC"]]]);
async function compareWith(page, file) {
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#bCmp")]);
  await fc.setFiles(file);
  await page.waitForSelector("#cmpCounts", { timeout: 30000 });
}
const cnt = (page, k) => page.locator(`#cmpCounts [data-n="${k}"]`).innerText().then((s) => +s.replace(/\D/g, ""));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", A);
  await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
  ok(await page.locator("#cmpBox #bCmp").count() === 1 && /Both files stay on this device/.test(await page.locator("#cmpBox").innerText()), "Info tab offers 'Compare with another revision' and says files stay local");
  await compareWith(page, B);
  ok(await cnt(page, "onlyA") === 1 && await cnt(page, "onlyB") === 1 && await cnt(page, "changed") === 2 && await cnt(page, "renamed") === 1, "counts: C9 removed, Q1 added, U1 + R2 changed, SDA renamed");
  const txt = await page.locator("#cmpBox").innerText();
  ok(/SDA → I2C_SDA/.test(txt) && /same endpoints/.test(txt), "rename shown with its evidence (same endpoints)");
  ok(/R2: 2 VCC → GND/.test(txt) && /U1: 5 no pin → INT/.test(txt), "pin changes listed per part: " + (txt.match(/R2:[^\n]*/) || [""])[0]);
  ok(await page.locator('#cmpBox [data-cmp="cmpPartsOnlyB"] a').count() === 0, "parts only in the other file are not links (they are not on this board)");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#bCmpCsv")]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  ok(dl.suggestedFilename().endsWith(".compare.csv") && /"pin net changed","R2","2","VCC","GND"/.test(csv), "CSV download has every difference");
  await page.click('#cmpBox [data-cmp="cmpPartsOnlyA"] a[data-part]');
  ok(await page.evaluate(() => BV.S.sel && BV.S.sel.kind === "part" && BV.S.board.parts[BV.S.sel.i].name === "C9"), "click a part only in this file: it is selected on the board");
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  await page.click("#bLang"); await page.waitForTimeout(250);
  const ar = await page.locator("#cmpBox").innerText();
  ok(/مقارنة مع إصدار آخر/.test(ar) && /خطوط تغيّر اسمها/.test(ar) && !/Compare with another revision|Nets renamed/.test(ar), "Arabic: compare box in Arabic only");
  await page.click("#bLang"); await page.waitForTimeout(150);
  await page.click("#bCmpClear");
  ok(await page.locator("#cmpCounts").count() === 0 && await page.locator("#bCmp").count() === 1, "Close comparison");
  await page.setInputFiles("#fBoard", B); await page.waitForFunction(() => window.BVApp.state.board && window.BVApp.state.board.fileName === "rev2.kicad_pcb");
  ok(await page.evaluate(() => BV.S.cmp) === null, "a new board clears the old comparison");
  // real revisions of one board
  const FX = process.env.PW_FIXTURES || "/tmp/pw-fixtures", c = path.join(FX, "esp32poe/ESP32-PoE_Rev_C.kicad_pcb"), d = path.join(FX, "esp32poe/ESP32-PoE_Rev_D.kicad_pcb");
  if (fs.existsSync(c) && fs.existsSync(d)) {
    await page.setInputFiles("#fBoard", c); await page.waitForFunction(() => /Rev_C/.test(window.BVApp.state.board.fileName), null, { timeout: 30000 });
    await compareWith(page, d);
    ok(await cnt(page, "onlyA") === 1 && await cnt(page, "onlyB") === 7 && await cnt(page, "changed") === 21 && await cnt(page, "renamed") === 19, "ESP32-PoE Rev C vs Rev D: 1 removed, 7 added, 21 changed, 19 renamed");
  } else console.log("skip real revisions (run tools/tests/fixtures/fetch_open_fixtures.sh)");
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "phone width: no sideways scroll");
  ok(log.errors.length === 0 && log.external.length === 0, "no page errors, nothing sent " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
