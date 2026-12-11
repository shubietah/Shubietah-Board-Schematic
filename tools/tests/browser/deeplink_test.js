// Deep-link hints from /troubleshoot: /boardview#find=NET|#part=REF and /schematic#find=..|#part=..
// select or filter once a file is open; nothing is loaded or sent because of the hint.
// Run: node tools/tests/browser/deeplink_test.js
"use strict";
const { chromium } = require("playwright");
const path = require("path");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const browser = await chromium.launch();
  {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const log = await servePage(page); watchErrors(page, log);
    await page.goto(ORIGIN + "/boardview.html#find=GND");
    ok(await page.inputValue("#q") === "GND", "boardview: hint shown in the search box before a file is open");
    ok(log.served.every((p) => !/\.(brd|bvr|cad|tvw)$/i.test(p)), "boardview: hint loads no board file");
    await page.click("#bDemo");
    await page.waitForFunction(() => BVApp.state.board, null, { timeout: 20000 });
    await page.waitForTimeout(300);
    const sel = await page.evaluate(() => BVApp.state.sel);
    ok(sel && sel.kind === "net" && sel.net === "GND", "boardview: after the demo board opens, net GND is selected " + JSON.stringify(sel));
    await page.evaluate(() => { location.hash = "part=<img src=x onerror=window.__x=1>"; });
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__x) === undefined && await page.inputValue("#q") !== "<img src=x onerror=window.__x=1>", "boardview: unsafe hint ignored");
    ok(log.external.length === 0 && log.posts.length === 0, "boardview: nothing left the site");
    ok(log.errors.length === 0, "boardview: no page errors " + JSON.stringify(log.errors.slice(0, 3)));
    await page.close();
  }
  {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const log = await servePage(page); watchErrors(page, log);
    await page.goto(ORIGIN + "/schematic.html#part=R2");
    ok(await page.inputValue("#flt") === "R2", "schematic: hint put in the filter before a file is open");
    const pdf = new MiniPDF(), pg = pdf.page(842, 595);
    for (let i = 0; i < 6; i++) { pg.text(40 + i * 120, 500, "R" + (i + 1), { size: 8 }); pg.text(40 + i * 120, 490, (i + 1) + "K", { size: 8 }); }
    pg.text(100, 60, "+3V3", { size: 8 });
    await page.setInputFiles("#file", { name: "h.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) });
    await page.waitForFunction(() => document.getElementById("res").style.display === "flex", null, { timeout: 30000 });
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => SRApp.state.sel) === "R2", "schematic: #part=R2 selects R2 in the parts list");
    await page.evaluate(() => { location.hash = "find=+3V3"; });
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.querySelector("#tabs button.act").dataset.t) === "rails", "schematic: #find=+3V3 opens the rails tab");
    await page.evaluate(() => { location.hash = "find=NOT_THERE"; });
    await page.waitForFunction(() => SRApp.state.conn && SRApp.state.conn.done, null, { timeout: 30000 });
    ok(await page.evaluate(() => document.querySelector("#tabs button.act").dataset.t) === "nets" && await page.inputValue("#flt") === "NOT_THERE", "schematic: other names search the Nets tab");
    ok(log.external.length === 0 && log.posts.length === 0, "schematic: nothing left the site");
    ok(log.errors.length === 0, "schematic: no page errors " + JSON.stringify(log.errors.slice(0, 3)));
    await page.close();
  }
  await browser.close();
  console.log(`deeplink_test: ${n - fails} of ${n} passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
