// Boardview M6: board photo overlay with manual multi-point alignment and residual error (Info tab).
// The "photo" is made in the test: dots at the pins of a synthetic board under a known rotation + scale,
// so the right alignment is known. Run: node tools/tests/browser/bv_photo_test.js (Playwright + Chromium)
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
  return { name: "photo.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}
const BOARD = kicad([["U1", [10, 10], ["A", "B"]], ["U2", [60, 12], ["C", "D"]], ["U3", [12, 45], ["E", "F"]], ["U4", [58, 48], ["G", "H"]], ["R1", [35, 30], ["A", "C"]]]);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const log = await servePage(page); watchErrors(page, log);
  await page.goto(ORIGIN + "/boardview.html");
  await page.evaluate(() => localStorage.setItem("kb_lang", "en")); await page.reload();
  await page.setInputFiles("#fBoard", BOARD);
  await page.waitForFunction(() => window.BVApp.state.board, null, { timeout: 30000 });
  ok(/Put a photo of this side/.test(await page.locator("#phBox").innerText()) && /stays on this device/.test(await page.locator("#phBox").innerText()), "Info tab offers a board photo for the side shown, kept on the device");
  // the photo: board -> photo pixels = rotate 90 deg, 0.12 px per board unit, offset; v grows downwards
  const png = await page.evaluate(() => {
    const b = BV.S.board, k = 0.12, T = (x, y) => [80 + (y - b.bb[1]) * k, 60 + (x - b.bb[0]) * k];
    const c = document.createElement("canvas"); c.width = 900; c.height = 700; const g = c.getContext("2d");
    g.fillStyle = "#123"; g.fillRect(0, 0, 900, 700); g.fillStyle = "#fd0";
    b.pins.forEach((q) => { const [u, v] = T(q.x, q.y); g.beginPath(); g.arc(u, v, 6, 0, 7); g.fill(); });
    window.__T = T; return c.toDataURL("image/png").split(",")[1];
  });
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#bPhOpen")]);
  await fc.setFiles({ name: "board-top.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.waitForFunction(() => BV.S.photos.T && BV.S.photos.T.img.naturalWidth > 0);
  ok(/Not aligned yet/.test(await page.locator("#phStatus").innerText()), "before points: says it is only fitted to the outline, not aligned");
  const box = await page.locator("#cv").boundingBox();
  const screenOfBoard = (i) => page.evaluate((i) => { const q = BV.S.board.pins[i], m = BV.passes()[0].m; return [m[0] * q.x + m[2] * q.y + m[4], m[1] * q.x + m[3] * q.y + m[5]]; }, i);
  const screenOfPhoto = (i) => page.evaluate((i) => {
    const q = BV.S.board.pins[i], ph = BV.S.photos.T, A = ph.fit && ph.fit.ok ? ph.fit.m : ph.m0, [u, v] = window.__T(q.x, q.y);
    const w = [A[0] * u + A[2] * v + A[4], A[1] * u + A[3] * v + A[5]], m = BV.passes()[0].m;
    return [m[0] * w[0] + m[2] * w[1] + m[4], m[1] * w[0] + m[3] * w[1] + m[5]];
  }, i);
  const pinOf = (ref, num) => page.evaluate(([r, nn]) => { const b = BV.S.board, p = b.parts.find((x) => x.name === r); return p.pins.find((i) => b.pins[i].num === nn); }, [ref, num]);
  await page.click("#bPhAlign");
  ok(/Point 1: click a pin/.test(await page.locator("#alignbar").innerText()), "pick mode: the bar says what to click");
  const picks = [await pinOf("U1", "1"), await pinOf("U2", "2"), await pinOf("U3", "1"), await pinOf("U4", "2")];
  for (let k = 0; k < picks.length; k++) {
    const sb = await screenOfBoard(picks[k]); await page.mouse.click(box.x + sb[0], box.y + sb[1]); await page.waitForTimeout(60);
    if (k === 0) ok(/click the same spot on the photo/.test(await page.locator("#alignbar").innerText()), "after the board point, the bar asks for the photo point");
    const sp = await screenOfPhoto(picks[k]); await page.mouse.click(box.x + sp[0], box.y + sp[1]); await page.waitForTimeout(60);
    if (k === 2) ok(/3 points always fit exactly/.test(await page.locator("#phStatus").innerText()), "3 points: aligned, but says the error is not known yet");
  }
  const st = await page.locator("#phStatus").innerText();
  const rms = +(st.match(/error ([\d.]+) mm rms/) || [0, 99])[1];
  ok(/Aligned with 4 points by you/.test(st) && rms < 0.3, "4 points: error measured and shown (" + st + ")");
  ok(await page.locator("#phRes div").count() === 4, "each point's error listed");
  // the fitted photo now lies on the board: a pin that was not picked lands within 0.5 mm
  const chk = await page.evaluate(() => { const b = BV.S.board, p = b.parts.find((x) => x.name === "R1"), q = b.pins[p.pins[0]], A = BV.S.photos.T.fit.m, [u, v] = window.__T(q.x, q.y); return Math.hypot(A[0] * u + A[2] * v + A[4] - q.x, A[1] * u + A[3] * v + A[5] - q.y) * 0.0254; });
  ok(chk < 0.5, "a pin not used for alignment lands " + chk.toFixed(3) + " mm from its place on the photo");
  await page.keyboard.press("Escape"); await page.waitForTimeout(80);
  ok(await page.evaluate(() => BV.S.align) === null && !(await page.locator("#alignbar").isVisible()), "Esc ends pick mode");
  await page.fill("#phOp", "30").catch(async () => { await page.locator("#phOp").evaluate((e) => { e.value = "30"; e.dispatchEvent(new Event("input", { bubbles: true })); }); });
  ok(Math.abs(await page.evaluate(() => BV.S.photos.T.op) - 0.3) < 1e-9, "opacity slider");
  await page.click("#bPhUndo"); ok(/3 points always fit exactly/.test(await page.locator("#phStatus").innerText()), "Undo last point");
  // the same photo opened again for this board restores its points
  await page.click("#bPhRemove"); ok(await page.locator("#bPhOpen").count() === 1, "Remove photo");
  const [fc2] = await Promise.all([page.waitForEvent("filechooser"), page.click("#bPhOpen")]);
  await fc2.setFiles({ name: "board-top.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.waitForFunction(() => BV.S.photos.T && BV.S.photos.T.img.naturalWidth > 0);
  ok(await page.evaluate(() => BV.S.photos.T.pairs.length) === 3, "the same photo opened again keeps its points (saved on this device)");
  await page.click("#vB"); await page.waitForTimeout(100);
  ok(await page.locator("#bPhOpen").count() === 1 && /bottom/.test(await page.locator("#bPhOpen").innerText()), "the bottom side has its own photo");
  await page.click("#vBoth"); await page.waitForTimeout(100);
  ok(/Show the top or the bottom/.test(await page.locator("#phBox").innerText()), "both sides shown: asks to pick one side");
  await page.click("#vT"); await page.click("#bLang"); await page.waitForTimeout(250);
  const ar = await page.locator("#phBox").innerText();
  ok(/صورة اللوحة/.test(ar) && /ثلاث نقاط/.test(ar) && !/Board photo|Remove photo/.test(ar), "Arabic: photo box in Arabic only");
  await page.click("#bLang"); await page.waitForTimeout(150);
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "phone width: no sideways scroll");
  ok(log.errors.length === 0 && log.external.length === 0, "no page errors, nothing sent " + JSON.stringify(log.errors.slice(0, 3)));
  await browser.close();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
