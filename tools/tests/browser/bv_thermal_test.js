// Boardview M6: thermal image overlay (Info tab, board photo box). The thermal "camera image" is made in the
// test with the Iron palette: a hot spot on R1, a warm one on U3, white camera text in a corner. It is lined
// up with 4 points (saved alignment), so the parts under the spots are known.
// Run: node tools/tests/browser/bv_thermal_test.js (Playwright + Chromium)
"use strict";
const { chromium } = require("playwright");
const { servePage, watchErrors, ORIGIN } = require("./serve.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
function kicad(parts) {
  const L = ["(kicad_pcb (version 20240108)"];
  parts.forEach(([ref, at, nets]) => {
    L.push(`(footprint "X" (layer "F.Cu") (at ${at[0]} ${at[1]}) (property "Reference" "${ref}") (property "Value" "x")`);
    nets.forEach((nn, j) => L.push(`  (pad "${j + 1}" smd rect (at ${j * 2} 0) (size 1 1) (layers "F.Cu") (net "${nn}"))`));
    L.push(")");
  });
  L.push(")");
  return { name: "thermal.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const BOARD = kicad([["U1", [10, 10], ["A", "B"]], ["U2", [60, 12], ["C", "D"]], ["U3", [12, 45], ["E", "F"]], ["U4", [58, 48], ["G", "H"]], ["R1", [35, 30], ["A", "C"]]]);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD);
  await page.waitForFunction(() => window.BVApp.state.board && BV.S.hash, null, { timeout: 30000 });
  // image: board -> photo pixels (rotated 90 deg, 0.1 px per board unit); heat painted with the Iron palette
  const img = await page.evaluate(() => {
    const b = BV.S.board, k = 0.1, T = (x, y) => [60 + (y - b.bb[1]) * k, 40 + (x - b.bb[0]) * k];
    const P = PWThermal._PAL.iron, col = (h) => { const s = h * (P.length - 1), i = Math.min(P.length - 2, Math.floor(s)), u = s - i; return P[i].map((v, j) => Math.round(v + u * (P[i + 1][j] - v))); };
    const cen = (r) => { const p = b.parts.find((x) => x.name === r); return T(p.cx, p.cy); };
    const hot = cen("R1"), warm = cen("U3"), W = 640, H = 480, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), id = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const h = Math.min(1, 0.2 + 0.7 * Math.exp(-((x - hot[0]) ** 2 + (y - hot[1]) ** 2) / 200) + 0.35 * Math.exp(-((x - warm[0]) ** 2 + (y - warm[1]) ** 2) / 300));
      const q = col(h), i = (y * W + x) * 4; id.data[i] = q[0]; id.data[i + 1] = q[1]; id.data[i + 2] = q[2]; id.data[i + 3] = 255;
    }
    g.putImageData(id, 0, 0); g.fillStyle = "#fff"; g.font = "bold 18px sans-serif"; g.fillText("Max 71.3°C", W - 120, 24); g.fillRect(W - 40, 60, 2, 300); // camera text and scale bar edge
    const pins = b.parts.filter((p) => /^U/.test(p.name)).map((p) => b.pins[p.pins[0]]);
    const pairs = pins.map((q) => ({ p: T(q.x, q.y), b: [q.x, q.y] }));
    return { png: c.toDataURL("image/png").split(",")[1], pairs };
  });
  const buf = Buffer.from(img.png, "base64");
  await page.evaluate(([pairs, size]) => localStorage.setItem("bv_photo:" + BV.S.hash + ":T:thermal.png:" + size, JSON.stringify({ pairs, op: 0.6 })), [img.pairs, buf.length]);
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#bPhOpen")]);
  await fc.setFiles({ name: "thermal.png", mimeType: "image/png", buffer: buf });
  await page.waitForFunction(() => BV.S.photos.T && BV.S.photos.T.fit && BV.S.photos.T.fit.ok);
  ok(/Aligned with 4 points/.test(await page.locator("#phStatus").innerText()), "image lined up with 4 saved points");
  ok(await page.locator("#phTh").count() === 1 && !(await page.locator("#phTh").isChecked()), "photo box offers 'This is a thermal camera image' (off by default)");
  await page.check("#phTh"); await page.waitForSelector("#phPal");
  const box = await page.locator("#phBox").innerText();
  ok(/not from the camera's own data/.test(box) && /from image colours/.test(box), "says heat is read from the colours, not camera data");
  ok(!/≈ [\d.]+ °C/.test(box), "no temperature shown before the scale is typed");
  const lines = box.split("\n").filter((l) => /^\d\. level/.test(l));
  ok(/^1\. level \d+ %.* on R1/.test(lines[0] || ""), "hottest spot is on R1: " + lines[0]);
  ok(lines.some((l) => /on U3|near U3/.test(l)) && lines.length <= 3, "warm spot on U3 listed, no extra spots from the edges of the hot area: " + lines.slice(1).join(" | "));
  ok(await page.locator('#phBox a[data-part]').count() >= 2, "parts under the spots are links");
  await page.fill("#phMin", "25"); await page.press("#phMin", "Tab"); await page.fill("#phMax", "75"); await page.press("#phMax", "Tab");
  await page.waitForFunction(() => /≈ [\d.]+ °C/.test(document.getElementById("phBox").innerText));
  const b2 = await page.locator("#phBox").innerText();
  const tC = +((b2.match(/1\. level \d+ % of the image range · ≈ ([\d.]+) °C/) || [0, 0])[1]);
  ok(tC > 60 && tC <= 75 && /estimate from the colour and your scale/.test(b2), "with the scale 25-75 °C: hottest ≈ " + tC + " °C, labelled an estimate");
  // saved with the alignment
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith("bv_photo:")))));
  ok(saved.th && saved.th.pal === "iron" && saved.th.min === 25 && saved.th.max === 75, "thermal settings saved on this device with the photo");
  await page.click('#phBox a[data-part]'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => BV.S.sel && BV.S.sel.kind === "part"), "clicking a part under a spot selects it");
  // palette change recomputes
  await page.locator("#pane-info").evaluate((el) => el.scrollTop = 0);
  await page.click("#bClr").catch(() => {}); await page.waitForTimeout(100);
  await page.selectOption("#phPal", "rainbow"); await page.waitForTimeout(200);
  ok(await page.evaluate(() => BV.S.photos.T.thMap.palette === "rainbow"), "palette change reads the image again");
  // Arabic
  await page.evaluate(() => localStorage.setItem("kb_lang", "ar"));
  await page.reload(); await page.setInputFiles("#fBoard", BOARD); await page.waitForFunction(() => window.BVApp.state.board && BV.S.hash);
  const [fc2] = await Promise.all([page.waitForEvent("filechooser"), page.click("#bPhOpen")]);
  await fc2.setFiles({ name: "thermal.png", mimeType: "image/png", buffer: buf });
  await page.waitForFunction(() => BV.S.photos.T && BV.S.photos.T.th);
  ok(/فقط من هذه الصورة بألوان هذه اللوحة/.test(await page.locator("#phBox").innerText()) && await page.locator("#phBox", { hasText: "1. " }).count() === 0, "wrong palette (rainbow on an Iron image): says the colours do not match, no made-up spots");
  await page.selectOption("#phPal", "iron"); await page.waitForTimeout(200);
  const ar = await page.locator("#phBox").innerText();
  ok(/صورة كاميرا حرارية/.test(ar) && /أسخن النقاط/.test(ar) && !/Hottest/.test(ar), "Arabic: thermal box in Arabic only");
  ok(log.external.length === 0 && log.errors.length === 0, "nothing sent, no page errors " + JSON.stringify(log.errors.slice(0, 2)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
