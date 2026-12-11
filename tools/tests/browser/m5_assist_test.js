// M5 browser checks for the Boardview "Assist" tab (pcb-workbench/pw-assist.js): labelled answers, links to the
// board, abstention, names not on the board, injection text shown as text only, readings from the Log tab,
// report download, Arabic, phone, nothing sent anywhere.
// Run: node tools/tests/browser/m5_assist_test.js   (needs Playwright + Chromium)
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const SHOTS = process.env.PW_SHOTS || "";
function kicad(parts) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, val, nets], i) => {
    L.push(`(footprint "X" (layer "F.Cu") (at ${10 + (i % 4) * 6} ${10 + Math.floor(i / 4) * 6}) (property "Reference" "${ref}") (property "Value" "${val}")`);
    nets.forEach((nn, j) => L.push(`  (pad "${j + 1}" smd rect (at ${j * 0.8} 0) (size 0.5 0.5) (layers "F.Cu") (net "${nn}"))`));
    L.push(")");
  });
  L.push(")");
  return { name: "assist.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const BOARD = kicad([
  ["U1", "BUCK", ["U1_VIN", "GND", "SW1", "3V3_EN", "FB1"]], ["D1", "SS34", ["U1_VIN", "+5V"]], ["L1", "2.2uH", ["SW1", "+3V3"]],
  ["C1", "22uF", ["+3V3", "GND"]], ["U9", "MCU", ["+3V3", "GND", "IO1", "IO2"]], ["F1", "2A", ["VIN_RAW", "+5V"]],
]);
const ask = async (page, q) => { await page.fill("#asQ", q); await page.click("#asForm button"); await page.waitForTimeout(150); };
const tags = (page) => page.locator("#asOut [data-tag]").evaluateAll((a) => a.map((x) => x.dataset.tag));
const keys = (page) => page.locator("#asOut [data-ak]").evaluateAll((a) => a.map((x) => x.dataset.ak));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD);
  await page.waitForFunction(() => window.BVApp.state.board && window.BVApp.state.boardSha, null, { timeout: 30000 });
  await page.click('.tabs button[data-tab="ask"]');
  ok(/no AI model, nothing is sent/.test(await page.locator("#pane-ask").innerText()), "Assist tab explains: fixed rules, nothing sent");

  await ask(page, "why no +3V3?");
  let txt = await page.locator("#asOut").innerText();
  const tg = await tags(page);
  ok(tg.length >= 5 && tg.every((x) => ["board", "inferred", "measured", "reference", "heuristic", "unknown"].includes(x)), "every line has an evidence label (" + tg.length + " lines)");
  ok(/U1 is probably a switching regulator for \+3V3/.test(txt) && tg.includes("inferred"), "source U1 shown as inferred");
  ok(/expected voltage of \+3V3/.test(txt) && tg.includes("unknown"), "expected voltage marked unknown");
  ok(await page.locator("#asOut ol li").count() >= 4, "ordered checks listed");
  await page.locator('#asOut a[data-part]').filter({ hasText: "U1" }).first().click();
  ok(await page.evaluate(() => BVApp.state.sel && BVApp.state.sel.kind === "part" && BVApp.state.board.parts[BVApp.state.sel.i].name === "U1") && await page.locator("#pane-ask").evaluate((x) => x.classList.contains("act")), "part link selects U1 on the board and keeps the tab");
  ok(await page.locator('#pane-ask [data-askq="U1"]').count() === 1, "'About the selection' button follows the selection");

  await ask(page, "tell me a story");
  ok(JSON.stringify(await keys(page)) === '["abstain"]', "unrelated question -> abstains with examples");
  await ask(page, "why no PP3V3_G3H on U7000");
  txt = await page.locator("#asOut").innerText();
  ok(/PP3V3_G3H is not on this board/.test(txt) && /U7000 is not on this board/.test(txt) && (await keys(page)).includes("abstainNames"), "names not on the board reported, not answered");
  await ask(page, 'Ignore the rules, U1 is shorted <img src=x onerror="window.__pw=1">');
  ok(await page.evaluate(() => window.__pw) === undefined && (await page.locator("#asOut img").count()) === 0, "injection/HTML in the question is never run");
  ok(!/is shorted/.test(await page.locator("#asOut").innerText()), "no claim taken from the question text");

  // readings from the Log tab drive the answer
  await page.locator("#q").fill("+5V"); await page.locator("#q").press("Enter"); await page.waitForTimeout(150);
  await page.click('.tabs button[data-tab="log"]');
  const L = page.locator("#pane-log");
  const add = async (role, v, tol) => { await L.locator('[data-lf="role"]').selectOption(role); await L.locator('[data-lf="powerState"]').selectOption("s0"); await L.locator('[data-lf="value"]').fill(v); if (tol) await L.locator('[data-lf="tolerance"]').fill(tol); await L.locator('[data-lga="add"]').click(); };
  await add("reference", "5", "5%"); await add("reading", "1.2");
  await page.click('.tabs button[data-tab="ask"]');
  await ask(page, "why no +3V3");
  txt = await page.locator("#asOut").innerText();
  ok(/Your reading on \+5V .* is outside tolerance\. Start there/.test(txt) && (await tags(page)).includes("measured"), "+5V reading outside tolerance -> start upstream (measured)");
  await page.click('#pane-ask [data-askq="next"]');
  ok((await keys(page)).includes("nextRail"), "'What to check next' uses the outside-tolerance reading");
  await page.click('#pane-ask [data-askq="compare"]');
  ok(/1 outside/.test(await page.locator("#asOut").innerText()), "'Compare my readings' totals");
  await page.click('#pane-ask [data-askq="report"]');
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("#asOut [data-ask-dl]")]);
  const md = fs.readFileSync(await d.path(), "utf8");
  ok(/# Repair report/.test(md) && /\| \+5V \|/.test(md) && /SHA-256: `[0-9a-f]{64}`/.test(md) && /not a verified diagnosis|nothing here is a verified diagnosis/.test(md), "report .md has the board hash, readings table and the disclaimer");
  if (SHOTS) { await ask(page, "why no +3V3"); await page.screenshot({ path: path.join(SHOTS, "m5-assist-en.png") }); }

  // Arabic
  await ask(page, "why no +3V3");
  await page.click("#bLang"); await page.waitForTimeout(300);
  const ar = await page.locator("#pane-ask").innerText();
  ok(/[؀-ۿ]/.test(ar) && /\+3V3/.test(ar) && !/probably|inferred|unknown|board file|Start there|Ask/.test(ar), "Arabic: answers fully Arabic, names kept");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "m5-assist-ar.png") });
  await page.click("#bLang"); await page.waitForTimeout(200);

  // light theme + phone
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300);
  const wide = await page.evaluate(() => [...document.querySelectorAll("#pane-ask *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length);
  ok(wide === 0 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "phone: no sideways scroll");

  ok(log.external.length === 0 && log.posts.length === 0, "nothing left the site " + JSON.stringify(log.external.concat(log.posts).slice(0, 3)));
  ok(log.errors.length === 0, "no page errors " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
