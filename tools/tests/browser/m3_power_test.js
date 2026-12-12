// M3 browser checks for the Boardview "Power" tab (pcb-workbench/pw-power.js): rails, sources with evidence,
// missing-rail checks, one language at a time, nothing sent anywhere.
// Run: node tools/tests/browser/m3_power_test.js   (needs Playwright + Chromium)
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
  return { name: "power.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const BOARD = kicad([
  ["U1", "BUCK", ["U1_VIN", "GND", "SW1", "3V3_EN", "FB1"]], ["D1", "SS34", ["U1_VIN", "+5V"]], ["L1", "2.2uH", ["SW1", "+3V3"]],
  ["C1", "22uF", ["+3V3", "GND"]], ["U9", "MCU", ["+3V3", "GND", "IO1", "IO2"]], ["F1", "2A", ["VIN_RAW", "+5V"]],
]);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en"));
  await page.setInputFiles("#fBoard", BOARD);
  await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
  await page.waitForFunction(() => /\d/.test(document.getElementById("nPower").textContent), null, { timeout: 10000 }).catch(() => {});  // the count fills in after the board unpacks
  ok(await page.locator("#nPower").innerText() === "3", "Power tab counts 3 rails (+5V, +3V3, VIN_RAW): " + await page.locator("#nPower").innerText());
  await page.click('.tabs button[data-tab="power"]');
  await page.click('#pane-power [data-rail="+3V3"]');
  await page.waitForTimeout(300);
  const txt = await page.locator("#pane-power").innerText();
  ok(/U1/.test(txt) && /switching regulator/.test(txt) && /medium confidence/.test(txt), "+3V3: U1 shown as a switching regulator candidate, medium confidence");
  ok(/L1 \(2\.2uH\) joins \+3V3 to SW1/.test(txt) && /through D1/.test(txt), "evidence names the coil, the switch node and the diode path");
  ok(/3\.3 V \(from the name\)/.test(txt), "voltage shown only as 'from the name'");
  const steps = await page.locator("#pane-power ol li").allInnerTexts();
  ok(steps.length >= 4 && /resistance from \+3V3 to ground/.test(steps[0]) && /datasheet/.test(steps[steps.length - 1]), "missing-rail checks: short check first, datasheet last (" + steps.length + " steps)");
  ok(/\+5V/.test(steps.join(" ")) && /3V3_EN/.test(steps.join(" ")), "checks include the input +5V and the enable 3V3_EN");
  ok(/Never bridge a fuse/.test(txt), "safety note shown");
  ok(await page.evaluate(() => { const s = BVApp.state.sel; return s && s.kind === "net" && s.net === "+3V3"; }), "clicking the rail highlights it on the board");
  await page.click('#pane-power a[data-net="+5V"]');
  ok(await page.evaluate(() => BVApp.state.sel && BVApp.state.sel.net === "+5V"), "rail links in the card select that net");
  // Arabic: the whole card is Arabic, names stay as written
  await page.click('#pane-power [data-rail="+3V3"]');
  await page.click("#bLang"); await page.waitForTimeout(300);
  const ar = await page.locator("#pane-power").innerText();
  ok(/منظم تبديلي/.test(ar) && /\+3V3/.test(ar) && !/joins|through|switching regulator|datasheet/.test(ar), "Arabic: card fully Arabic, net names kept");
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "m3-power-ar.png") });
  await page.click("#bLang");
  ok(log.external.length === 0 && log.posts.length === 0, "nothing left the site");
  ok(log.errors.length === 0, "no page errors " + JSON.stringify(log.errors.slice(0, 3)));
  // real board
  const real = path.join(process.env.PW_FIXTURES || "/tmp/pw-fixtures", "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
  if (fs.existsSync(real)) {
    const p2 = await browser.newPage({ viewport: { width: 1400, height: 900 } }); await servePage(p2);
    await p2.goto(ORIGIN + "/boardview.html"); await p2.evaluate(() => localStorage.setItem("kb_lang", "en"));
    await p2.setInputFiles("#fBoard", real); await p2.waitForFunction(() => window.BVApp.state.board);
    await p2.click('.tabs button[data-tab="power"]'); await p2.click('#pane-power [data-rail="+3V3"]');
    const t2 = await p2.locator("#pane-power").innerText();
    ok(/U7/.test(t2) && /L2/.test(t2) && /FET3/.test(t2), "ESP32-PoE: +3V3 from U7 via L2; FET3 switches +3.3VLAN");
    if (SHOTS) await p2.screenshot({ path: path.join(SHOTS, "m3-power-esp32poe.png") });
    await p2.close();
  } else console.log("skip ESP32-PoE (run fetch_open_fixtures.sh)");
  await browser.close();
  console.log(`m3_power_test: ${n - fails} of ${n} passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
