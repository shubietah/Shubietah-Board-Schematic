// /pcb-workbench start page: an About dialog on the first visit (one language at a time), links to the tools,
// remembered once closed, reopened from About. Run: node tools/tests/browser/pw_intro_test.js
"use strict";
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/pcb-workbench.html");
  await page.waitForTimeout(300);
  ok(await page.locator("#intro").evaluate((d) => d.open), "first visit: the About dialog opens");
  const vis = await page.locator("#intro").innerText();
  ok(/Start in three steps/.test(vis) && /never uploaded/.test(vis) && !/ابدأ بثلاث خطوات/.test(vis), "English only, says files are never uploaded");
  const hrefs = await page.locator('#intro .in[lang="en"] .tools a').evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  ok(hrefs.some((h) => /^\/?boardview(\.html)?$/.test(h)) && hrefs.some((h) => /^\/?schematic(\.html)?$/.test(h)) && /* the free app copy links boardview.html */ hrefs.some((h) => /Shubietah-Board-Schematic/.test(h)), "links to Boardview, Schematic Reader and the free app: " + hrefs.join(" "));
  ok(/nothing is guessed/.test(vis) && /inferred/.test(vis), "explains the evidence labels");
  await page.click("#bIntroOk");
  ok(!(await page.locator("#intro").evaluate((d) => d.open)), "Start closes it");
  await page.reload(); await page.waitForTimeout(300);
  ok(!(await page.locator("#intro").evaluate((d) => d.open)), "not shown again after the first visit");
  if (await page.locator("#intro").evaluate((d) => d.open)) await page.evaluate(() => document.getElementById("intro").close());
  await page.click("#bLang"); await page.waitForTimeout(150); await page.click("#bIntro");
  const ar = await page.locator("#intro").innerText();
  ok(await page.locator("#intro").evaluate((d) => d.open) && /ابدأ بثلاث خطوات/.test(ar) && !/Start in three steps/.test(ar), "About reopens it; Arabic only in Arabic");
  await page.locator("#bIntroOk").focus(); await page.keyboard.press("Escape");
  const escOk = await page.waitForFunction(() => !document.getElementById("intro").open, null, { timeout: 3000 }).then(() => true, () => false);
  ok(escOk, "Esc closes it");
  if (!escOk) await page.evaluate(() => document.getElementById("intro").close());
  await page.click("#bLang");
  await page.setViewportSize({ width: 390, height: 800 }); await page.click("#bIntro"); await page.waitForTimeout(150);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1) && await page.locator("#bIntroOk").isVisible(), "phone: fits, Start button reachable");
  ok(log.errors.length === 0 && log.external.length === 0, "no page errors, nothing sent " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
