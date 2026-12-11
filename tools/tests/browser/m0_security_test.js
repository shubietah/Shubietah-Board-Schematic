// M0 browser checks: hostile names are shown as text (no script runs), files are
// read locally (no request leaves the site, no POST), limits give plain errors.
// Run: node tools/tests/browser/m0_security_test.js   (needs Playwright + Chromium)
"use strict";
const { chromium } = require("playwright");
const path = require("path");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
require(path.join(ROOT, "boardview/bv-demo.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const XSS = "<svg/onload=window.__xss=1>";
(async () => {
  const browser = await chromium.launch();
  // 1. boardview with a hostile part and net name
  {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const log = await servePage(page); watchErrors(page, log);
    await page.goto(ORIGIN + "/boardview.html");
    const D = globalThis.BVDemo, m = D.model();
    let txt = D.brdText(m).replace(/\bU1000\b/g, XSS).replace(/\bPP3V3_S5\b/g, "<img/src=x/onerror=window.__xss=2>");
    await page.setInputFiles("#fBoard", { name: "evil.brd", mimeType: "application/octet-stream", buffer: Buffer.from(txt) });
    await page.waitForFunction(() => /parts/.test(document.getElementById("stat").textContent), null, { timeout: 20000 });
    await page.fill("#q", "svg"); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    // open the Parts tab and Nets tab so the names are rendered into lists
    for (const sel of ['[data-tab="parts"]', '[data-tab="nets"]']) { const b = await page.$(sel); if (b) { await b.click(); await page.waitForTimeout(200); } }
    ok(await page.evaluate(() => document.body.textContent.includes("<svg/onload")), "boardview: hostile name is shown as plain text");
    const xss = await page.evaluate(() => window.__xss);
    ok(xss === undefined, "boardview: hostile part/net names did not run script");
    ok(log.external.length === 0, "boardview: no request left the site " + JSON.stringify(log.external));
    ok(log.posts.length === 0, "boardview: no upload (POST/PUT) " + JSON.stringify(log.posts));
    // oversized file: limit message, no crash (251 MB buffer)
    const big = require("path").join(require("os").tmpdir(), "pw_huge.brd"); require("fs").writeFileSync(big, Buffer.alloc(201 * 1024 * 1024, 32));
    await page.setInputFiles("#fBoard", big); require("fs").unlinkSync(big);
    await page.waitForFunction(() => /larger than/.test(document.getElementById("err").textContent), null, { timeout: 60000 }).catch(() => {});
    ok(/larger than/.test(await page.textContent("#err")), "boardview: oversized file gives the size-limit message");
    // schematic PDF panel renders with pdf.js 6
    const pdf0 = new MiniPDF(), g0 = pdf0.page(600, 400); g0.text(50, 300, "U1000 PP3V3_S5", { size: 20 }); g0.line(50, 280, 400, 280);
    await page.setInputFiles("#fPdf", { name: "s.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf0.bytes()) });
    await page.waitForFunction(() => document.querySelector("#pages canvas"), null, { timeout: 30000 }).catch(() => {});
    ok(await page.evaluate(() => !!document.querySelector("#pages canvas")), "boardview: schematic PDF page rendered by pdf.js 6");
    ok(log.errors.length === 0, "boardview: no page errors " + JSON.stringify(log.errors.slice(0, 3)));
    await page.close();
  }
  // 2. schematic reader with hostile text in the PDF
  {
    const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
    const log = await servePage(page); watchErrors(page, log);
    await page.goto(ORIGIN + "/schematic.html");
    const pdf = new MiniPDF(), pg = pdf.page(842, 595);
    for (let i = 0; i < 30; i++) { pg.text(40 + (i % 6) * 120, 500 - Math.floor(i / 6) * 80, "R" + (i + 1), { size: 8 }); pg.text(40 + (i % 6) * 120, 490 - Math.floor(i / 6) * 80, (i + 1) + "K", { size: 8 }); }
    pg.text(100, 60, "+3V3_<img/src=x/onerror=window.__xss=3>", { size: 8 }); pg.text(300, 60, "XYZ12", { size: 8 }); pg.text(400, 60, "<svg/onload=window.__xss=4>", { size: 8 });
    await page.setInputFiles("#file", { name: "evil<b>.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) });
    await page.waitForFunction(() => document.getElementById("res").style.display === "flex" || document.querySelector("#dropErr .err"), null, { timeout: 30000 });
    const st = await page.evaluate(() => SRApp.state.res && SRApp.state.res.stats);
    ok(st && st.parts === 30 && st.withValue === 30, "schematic: synthetic sheet read, 30 parts with values " + JSON.stringify(st));
    for (const t of ["rails", "unk"]) { const b = await page.$(`#tabs [data-t="${t}"]`); if (b) { await b.click(); await page.waitForTimeout(150); } }
    ok(await page.evaluate(() => window.__xss) === undefined, "schematic: hostile labels and file name did not run script");
    ok(log.external.length === 0, "schematic: no request left the site " + JSON.stringify(log.external));
    ok(log.posts.length === 0, "schematic: no upload " + JSON.stringify(log.posts));
    // real open-licence schematic (kept outside git): result must match the 0.1.0 baseline (110 parts, 76 with a value)
    const real = process.env.SR_REAL || "/tmp/pw-fixtures/esp32poe/ESP32-PoE_Rev_C.pdf";
    if (require("fs").existsSync(real)) {
      await page.evaluate(() => { document.getElementById("res").style.display = "none"; });
      await page.setInputFiles("#file", real);
      await page.waitForFunction(() => document.getElementById("res").style.display === "flex", null, { timeout: 60000 });
      const r = await page.evaluate(() => SRApp.state.res.stats);
      ok(r.parts === 110 && r.withValue === 76 && r.rails === 16 && r.grounds === 4, "schematic: esp32poe.pdf with pdf.js 6 equals the 3.11 baseline (110/76/16/4): " + JSON.stringify(r));
      const ink = () => { const c = document.getElementById("pvc"); if (!c || !c.width) return 0; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] + d[i + 1] + d[i + 2] < 600) n++; return n; };
      await page.waitForFunction(ink, null, { timeout: 20000 }).catch(() => {});
      const drawn = await page.evaluate(ink);
      ok(drawn > 1000, "schematic: page preview is drawn (" + drawn + " dark pixels)");
    } else console.log("skip  real schematic (not present)");
    ok(log.errors.length === 0, "schematic: no page errors " + JSON.stringify(log.errors.slice(0, 3)));
    // OCR path under the Content-Security-Policy: an image of labels is read by the bundled Tesseract
    const shotPage = await browser.newPage({ viewport: { width: 900, height: 400 } });
    await shotPage.setContent('<body style="margin:0;background:#fff;font:bold 28px Arial">' + Array.from({ length: 8 }, (_, i) => `<span style="position:absolute;left:${40 + (i % 4) * 210}px;top:${60 + Math.floor(i / 4) * 160}px">R${i + 11}<br>${i + 1}0K</span>`).join("") + "</body>");
    const png = await shotPage.screenshot(); await shotPage.close();
    await page.evaluate(() => { document.getElementById("res").style.display = "none"; });
    await page.setInputFiles("#file", { name: "labels.png", mimeType: "image/png", buffer: png });
    await page.waitForFunction(() => document.getElementById("res").style.display === "flex" || document.querySelector("#dropErr .err"), null, { timeout: 180000 });
    const o = await page.evaluate(() => SRApp.state.res && SRApp.state.res.stats);
    ok(o && o.parts >= 6, "schematic: OCR (Tesseract wasm + worker) works under the CSP, read " + JSON.stringify(o));
    ok(log.external.length === 0 && log.posts.length === 0, "schematic: OCR sent nothing off-site");
    ok(log.errors.length === 0, "schematic: no CSP violations or page errors after OCR " + JSON.stringify(log.errors.slice(0, 3)));
    await page.close();
  }
  // 3. the inline theme script is allowed by its CSP hash (light theme applies)
  {
    const page = await browser.newPage(); const log = await servePage(page); watchErrors(page, log);
    await page.addInitScript(() => { try { localStorage.setItem("kbtheme", "light"); } catch (e) {} });
    await page.goto(ORIGIN + "/boardview.html");
    ok(await page.evaluate(() => document.body.classList.contains("light")), "boardview: inline theme script runs under the CSP (hash allowed)");
    ok(log.errors.length === 0, "boardview: no CSP violation on load " + JSON.stringify(log.errors.slice(0, 3)));
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} of ${n} FAILED` : `${n} browser checks passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
