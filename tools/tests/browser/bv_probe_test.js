// Boardview M6: test-point finder ("Where to probe") on net and pin views.
// Run: node tools/tests/browser/bv_probe_test.js   (needs Playwright + Chromium; real board when fetched)
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
function kicad(parts) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, layer, nets], i) => {
    L.push(`(footprint "X" (layer "${layer}") (at ${10 + (i % 4) * 8} ${10 + Math.floor(i / 4) * 8}) (property "Reference" "${ref}") (property "Value" "x")`);
    nets.forEach((nn, j) => L.push(`  (pad "${j + 1}" smd rect (at ${j * 1.2} 0) (size ${ref.startsWith("U") ? 0.4 : 1} ${ref.startsWith("U") ? 0.4 : 1}) (layers "${layer}") (net "${nn}"))`));
    L.push(")");
  });
  L.push(")");
  return { name: "probe.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const BOARD = kicad([["U1", "F.Cu", ["SIG", "GND", "VCC", "X"]], ["R5", "F.Cu", ["SIG", "VCC"]], ["C7", "B.Cu", ["GND", "SIG"]], ["TP9", "B.Cu", ["SIG"]], ["J1", "F.Cu", ["SIG", "GND", "VCC"]]]);
const probes = (page) => page.locator("#probeBox [data-probe]").evaluateAll((a) => a.map((x) => x.textContent));
const kinds = (page) => page.locator("#probeBox [data-pk]").evaluateAll((a) => a.map((x) => x.dataset.pk));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD);
  await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
  await page.evaluate(() => BV.select({ kind: "net", net: "SIG" }));
  await page.waitForTimeout(150);
  ok(/Where to probe/.test(await page.locator("#pane-info").innerText()), "net view: 'Where to probe' section");
  const p = await probes(page), k = await kinds(page);
  ok(p[0] === "TP9.1" && k[0] === "testpad", "test pad first: " + p.join(", "));
  ok(p.indexOf("R5.1") < p.indexOf("C7.2") && k[p.indexOf("R5.1")] === "passive", "two-pin passives next, the top side (viewed) first");
  ok(k[p.indexOf("J1.1")] === "connector" && k[p.length - 1] === "pin" && p[p.length - 1] === "U1.1", "connector pins, then the IC pin last");
  await page.click('#pane-info [data-probe]:has-text("R5.1")');
  ok(await page.evaluate(() => BV.S.sel && BV.S.sel.kind === "pin" && BV.S.board.parts[BV.S.board.pins[BV.S.sel.i].part].name === "R5"), "click a place: that pad is selected and zoomed");
  ok(await page.locator("#probeBox [data-probe]").count() > 0 && await page.locator("#probeBox [data-probe]").count() <= 4, "pin view keeps a short list (4)");
  await page.click("#vB"); await page.evaluate(() => BV.select({ kind: "net", net: "SIG" })); await page.waitForTimeout(150);
  const pb = await probes(page);
  ok(pb.indexOf("C7.2") < pb.indexOf("R5.1"), "bottom viewed: bottom passive first");
  await page.click("#bLang"); await page.waitForTimeout(250);
  const ar = await page.locator("#probeBox").innerText();
  ok(/أين تقيس/.test(ar) && /نقطة فحص/.test(ar) && !/Where to probe|test pad/.test(ar), "Arabic: probe list in Arabic only");
  await page.click("#bLang"); await page.waitForTimeout(150);
  const FX = process.env.PW_FIXTURES || "/tmp/pw-fixtures", esp = path.join(FX, "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
  if (fs.existsSync(esp)) {
    await page.setInputFiles("#fBoard", esp); await page.waitForFunction(() => /ESP32/.test(window.BVApp.state.board.fileName), null, { timeout: 30000 });
    await page.evaluate(() => BV.select({ kind: "net", net: "GND" })); await page.waitForTimeout(200);
    const g = await probes(page);
    ok(g.length === 8 && /more places on this net/.test(await page.locator("#probeBox").innerText()) && !g.some((x) => /^U\d/.test(x)), "ESP32-PoE GND: 8 best places, no IC pin among them: " + g.slice(0, 4).join(", "));
  } else console.log("skip real board (run tools/tests/fixtures/fetch_open_fixtures.sh)");
  ok(log.errors.length === 0 && log.external.length === 0, "no page errors, nothing sent " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
