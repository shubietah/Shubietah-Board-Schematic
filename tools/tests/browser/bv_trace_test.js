// Boardview trace modes (spec §7): same net / through links (jumper, fuse, bead, 0 Ω) / through passives.
// Every hop names the part it crosses; capacitors are never crossed; rails end the path.
// Run: node tools/tests/browser/bv_trace_test.js   (needs Playwright + Chromium)
"use strict";
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
function kicad(parts) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, val, nets], i) => {
    L.push(`(footprint "X" (layer "F.Cu") (at ${10 + (i % 4) * 6} ${10 + Math.floor(i / 4) * 6}) (property "Reference" "${ref}") (property "Value" "${val}")`);
    nets.forEach((nn, j) => L.push(`  (pad "${j + 1}" smd rect (at ${j * 0.8} 0) (size 0.5 0.5) (layers "F.Cu") (net "${nn}"))`));
    L.push(")");
  });
  L.push(")");
  return { name: "trace.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const BOARD = kicad([
  ["U1", "MCU", ["SIG_A", "GND", "+3V3", "SIG_X"]], ["R1", "10k", ["SIG_A", "SIG_B"]], ["R2", "0R", ["SIG_A", "SIG_C"]],
  ["FB1", "600R", ["SIG_C", "SIG_D"]], ["C1", "100nF", ["SIG_A", "SIG_E"]], ["L1", "10uH", ["SIG_B", "+3V3"]], ["U2", "X", ["SIG_B", "SIG_D", "SIG_E", "GND"]],
]);
const hops = (page) => page.locator("#pane-info [data-hop]").evaluateAll((a) => a.map((x) => x.dataset.hop));
const traced = (page) => page.evaluate(() => [...BV.S.trace.nets].sort().join(","));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD);
  await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
  await page.fill("#q", "SIG_A"); await page.press("#q", "Enter"); await page.waitForTimeout(200);
  await page.click('#pane-info [data-act="trace"]'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => BV.S.trace.mode) === "passive", "Trace button keeps the old behaviour (through passives)");
  ok(await traced(page) === "+3V3,SIG_A,SIG_B,SIG_C,SIG_D", "passives: R1, R2, FB1, L1 crossed; C1 never; +3V3 ends the path -> " + await traced(page));
  const h = await hops(page);
  ok(h.includes("resistor") && h.includes("zeroR") && h.includes("bead") && h.includes("coil"), "every hop names the part kind: " + h.join(","));
  ok(/different net, not the same signal/.test(await page.locator("#pane-info").innerText()), "passive note: crossing a part gives a different net");
  await page.click('#pane-info [data-act="tracemode"][data-v="links"]'); await page.waitForTimeout(150);
  ok(await traced(page) === "SIG_A,SIG_C,SIG_D", "links: only R2 (0R) and FB1 crossed, not R1 (10k) -> " + await traced(page));
  await page.click('#pane-info [data-act="tracemode"][data-v="same"]'); await page.waitForTimeout(150);
  ok(await traced(page) === "SIG_A" && (await hops(page)).length === 0, "same net: no part crossed");
  ok(/joined by copper/.test(await page.locator("#pane-info").innerText()), "same-net note shown");
  ok(await page.locator('#pane-info [data-act="tracemode"][aria-pressed="true"]').getAttribute("data-v") === "same", "mode buttons show which mode is on");
  await page.click("#bLang"); await page.waitForTimeout(250);
  const ar = await page.locator("#pane-info").innerText();
  ok(/نفس الخط/.test(ar) && /عبر الوصلات/.test(ar) && !/Same net|Through links|joined by copper/.test(ar), "Arabic: mode buttons and note in Arabic");
  await page.click("#bLang"); await page.waitForTimeout(150);
  await page.click('#pane-info [data-act="trace"]'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => BV.S.trace) === null, "Stop tracing still turns it off");
  ok(log.errors.length === 0 && log.external.length === 0, "no page errors, nothing sent " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
