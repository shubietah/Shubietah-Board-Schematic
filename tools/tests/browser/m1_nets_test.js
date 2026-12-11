// M1 browser checks for the Nets tab of /schematic: wires are followed in the browser only
// when the tab is opened, nothing leaves the site, the selected net is drawn on the page,
// conflicts are labelled, works in light/dark and on a phone-sized screen.
// Run: node tools/tests/browser/m1_nets_test.js   (needs Playwright + Chromium)
// Real file: $SR_REAL or the open ESP32-PoE PDF fetched by tools/tests/fixtures/fetch_open_fixtures.sh
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const SHOTS = process.env.PW_SHOTS || "";
(async () => {
  const browser = await chromium.launch();
  const open = async (page, file) => {
    await page.evaluate(() => { document.getElementById("res").style.display = "none"; });
    await page.setInputFiles("#file", file);
    await page.waitForFunction(() => document.getElementById("res").style.display === "flex", null, { timeout: 60000 });
  };
  const nets = async (page) => {
    await page.click('#tabs [data-t="nets"]');
    await page.waitForFunction(() => SRApp.state.conn && SRApp.state.conn.done, null, { timeout: 90000 });
    return page.evaluate(() => ({ rows: SRApp.state.conn.rows, pages: SRApp.state.conn.pages.map((p) => ({ n: p.n, skipped: p.skipped || null })), badge: document.getElementById("nNets").textContent }));
  };
  // 1. synthetic sheet: two resistors joined by a wire, a labelled net, a conflicting net, hostile label
  {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const log = await servePage(page); watchErrors(page, log);
    await page.goto(ORIGIN + "/schematic.html");
    const pdf = new MiniPDF(), pg = pdf.page(400, 300);
    const res = (ref, x, y) => pg.rect(x + 10, y - 4, 20, 8).line(x, y, x + 10, y).line(x + 30, y, x + 40, y).text(x + 12, y + 8, ref, { size: 6 }).text(x + 12, y - 12, "10K", { size: 6 });
    res("R1", 20, 250); res("R2", 140, 250); pg.line(60, 250, 140, 250);
    res("R3", 20, 150); pg.line(60, 150, 120, 150).text(70, 151.5, "SDA", { size: 6 });
    res("R4", 220, 150); pg.line(180, 150, 220, 150).text(185, 151.5, "SDA", { size: 6 });
    res("R5", 20, 60); res("R6", 220, 60); pg.line(60, 60, 220, 60).text(80, 61.5, "NETA", { size: 6 }).text(150, 61.5, "NETB<img/src=x/onerror=window.__xss=1>", { size: 6 });
    // with many words on the page (a real sheet has a text layer)
    for (let i = 0; i < 25; i++) pg.text(300, 280 - i * 8, "note" + i, { size: 5 });
    await open(page, { name: "nets.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) });
    ok(await page.evaluate(() => SRApp.state.conn === null), "nets are not read until the tab is opened");
    const r = await nets(page);
    const has = (a, b) => r.rows.some((x) => x.members.includes(a) && x.members.includes(b));
    ok(has("R1", "R2"), "wire R1-R2 listed as one net");
    ok(r.rows.some((x) => x.names.includes("SDA") && x.members.includes("R3") && x.members.includes("R4") && x.byName), "SDA joins R3 and R4 by name");
    ok(r.rows.some((x) => x.status === "conflict" && x.members.includes("R5")), "net with two names is marked conflict");
    ok(r.rows.every((x) => x.status === "inferred" || x.status === "conflict"), "no net is ever 'verified'");
    ok(await page.evaluate(() => window.__xss) === undefined, "hostile net name did not run script");
    // click the SDA net: overlay drawn
    await page.click('#tNets tr[data-np]:has-text("SDA")');
    await page.waitForTimeout(400);
    const ov = await page.evaluate(() => ({ lines: document.querySelectorAll("#pvov line.netw").length, dots: document.querySelectorAll("#pvov circle.netc").length }));
    ok(ov.lines >= 2 && ov.dots >= 2, "selected net drawn on the page " + JSON.stringify(ov));
    // CSV/JSON exports include the nets
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#bJson")]);
    const j = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
    ok(j.nets && j.nets.list.length === r.rows.length && /inferred/.test(j.nets.note), "JSON export carries the nets with the inferred note");
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#bCsv")]);
    ok(/net_names,parts_and_pins,page,evidence/.test(fs.readFileSync(await dl2.path(), "utf8")), "CSV export has a nets section");
    ok(log.external.length === 0 && log.posts.length === 0, "nothing left the site " + JSON.stringify(log.external.concat(log.posts)));
    ok(log.errors.length === 0, "no page errors " + JSON.stringify(log.errors.slice(0, 3)));
    await page.close();
  }
  // 1b. one language at a time (owner, 11 Dec): English or Arabic, chosen with the language button
  {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const log = await servePage(page); watchErrors(page, log);
    await page.goto(ORIGIN + "/schematic.html");
    const vis = () => page.evaluate(() => [...document.querySelectorAll(".about,.howit")].filter((e) => e.offsetParent !== null).map((e) => e.lang));
    ok(JSON.stringify(await vis()) === '["en","en"]', "English page shows only the English text blocks " + JSON.stringify(await vis()));
    await page.click("#bLang");
    ok(await page.evaluate(() => document.documentElement.dir === "rtl" && document.documentElement.lang === "ar"), "language button switches the page to Arabic, right to left");
    ok(JSON.stringify(await vis()) === '["ar","ar"]', "Arabic page shows only the Arabic text blocks " + JSON.stringify(await vis()));
    ok(/اقرأ/.test(await page.textContent("h1")) && /العربية|English/.test(await page.textContent("#bLang")), "headings and buttons are in Arabic");
    const pdf = new MiniPDF(), pg = pdf.page(400, 300);
    pg.text(40, 200, "R1", { size: 8 }).text(40, 190, "10K", { size: 8 }).text(120, 200, "C1", { size: 8 }).text(120, 190, "100nF", { size: 8 }).text(200, 100, "+3V3", { size: 8 });
    await open(page, { name: "ar.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) });
    const row = await page.textContent("#tParts tr");
    ok(/مقاومة|مكثف/.test(row) && /R1|C1/.test(row) && /10K|10k|100nF/i.test(row), "parts table in Arabic, references and values unchanged: " + row.trim());
    await page.reload();
    ok(await page.evaluate(() => document.documentElement.lang) === "ar", "the choice is remembered");
    await page.click("#bLang");
    ok(await page.evaluate(() => document.documentElement.lang) === "en" && /Read a schematic/.test(await page.textContent("h1")), "and switches back to English");
    if (SHOTS) { await page.click("#bLang"); await page.screenshot({ path: path.join(SHOTS, "schematic-ar.png") }); await page.click("#bLang"); }
    ok(log.errors.length === 0, "language switch: no page errors " + JSON.stringify(log.errors.slice(0, 3)));
    await page.close();
  }
  // 2. real open-licence schematic
  const real = process.env.SR_REAL || ["/tmp/pw-fixtures/esp32poe/ESP32-PoE_Rev_C.pdf", "/tmp/pw-fixtures/esp32poe/ESP32-PoE_Rev_C.pdf"].find((f) => fs.existsSync(f));
  if (real) {
    for (const [vw, vh, light, name] of [[1300, 850, false, "desktop-dark"], [1300, 850, true, "desktop-light"], [390, 844, false, "phone-dark"]]) {
      const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: SHOTS ? 2 : 1 });
      const log = await servePage(page); watchErrors(page, log);
      await page.goto(ORIGIN + "/schematic.html");
      if (light) await page.click("#bTheme");
      await open(page, real);
      if (name === "desktop-dark") {
        // Stop: reading can be cancelled and started again
        await page.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(e.duration))).observe({ type: "longtask" }); });
        await page.click('#tabs [data-t="nets"]');
        await page.waitForSelector("#progStop", { state: "visible", timeout: 10000 });
        await page.click("#progStop");
        await page.waitForFunction(() => SRApp.state.conn && SRApp.state.conn.done, null, { timeout: 30000 });
        ok(await page.evaluate(() => SRApp.state.conn.cancelled === true && !!document.getElementById("netResume")), "Stop cancels wire reading and offers to read again");
        await page.click("#netResume");
        await page.click('#tabs [data-t="parts"]');
      }
      const t0 = Date.now(); const r = await nets(page); const ms = Date.now() - t0;
      if (name === "desktop-dark") {
        const lt = await page.evaluate(() => Math.max(0, ...window.__lt));
        ok(lt < 400, "wire reading runs in a worker: longest main-thread task " + Math.round(lt) + " ms");
      }
      if (name === "desktop-dark") {
        ok(r.rows.length > 100, "ESP32-PoE: " + r.rows.length + " nets listed in " + ms + " ms");
        ok(r.rows.some((x) => x.names.includes("GND") && x.members.length > 10), "ESP32-PoE: a GND net with many parts");
        ok(ms < 20000, "ESP32-PoE: nets read in under 20 s (" + ms + " ms)");
      } else ok(r.rows.length > 100, name + ": nets listed");
      await page.fill("#flt", "+5V");
      await page.click('#tNets tr[data-np]');
      await page.waitForTimeout(700);
      ok(await page.evaluate(() => document.querySelectorAll("#pvov line.netw").length) > 0, name + ": selected net highlighted");
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "m1-nets-" + name + ".png") });
      ok(log.external.length === 0 && log.posts.length === 0, name + ": nothing left the site");
      ok(log.errors.length === 0, name + ": no page errors " + JSON.stringify(log.errors.slice(0, 3)));
      await page.close();
    }
  } else console.log("skip  real schematic (run tools/tests/fixtures/fetch_open_fixtures.sh)");
  await browser.close();
  console.log(`m1_nets_test: ${n - fails} of ${n} passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
