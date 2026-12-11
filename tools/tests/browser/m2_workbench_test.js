// M2 browser checks for /pcb-workbench: Schematic Reader and Boardview side by side, linked.
// Synthetic files (always) + the open ESP32-PoE Rev C PDF and .kicad_pcb when fetched by
// tools/tests/fixtures/fetch_open_fixtures.sh (never committed).
// Run: node tools/tests/browser/m2_workbench_test.js   (needs Playwright + Chromium)
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { servePage, watchErrors, ORIGIN, ROOT } = require("./serve.js");
const MiniPDF = require(path.join(ROOT, "tools/tests/lib/mini-pdf.js"));
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const SHOTS = process.env.PW_SHOTS || "";
const FIX = process.env.PW_FIXTURES || "/tmp/pw-fixtures";

// a small sheet: six resistors with values, two named nets
function sheet() {
  const pdf = new MiniPDF(), pg = pdf.page(400, 300);
  const res = (ref, x, y) => pg.rect(x + 10, y - 4, 20, 8).line(x, y, x + 10, y).line(x + 30, y, x + 40, y).text(x + 12, y + 8, ref, { size: 6 }).text(x + 12, y - 12, "10K", { size: 6 });
  res("R1", 20, 250); res("R2", 140, 250); pg.line(60, 250, 140, 250);
  res("R3", 20, 150); res("R4", 220, 150); pg.line(60, 150, 220, 150).text(100, 151.5, "SDA", { size: 6 });
  res("R5", 20, 60); res("R6", 220, 60);
  for (let i = 0; i < 45; i++) pg.text(300 + (i % 2) * 40, 280 - (i >> 1) * 8, "note" + i, { size: 5 }); // a text page, not a scan
  return { name: "sheet.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.bytes()) };
}
// a KiCad board with the same references (or others, for the wrong-board check)
function board(refs, name) {
  const L = ['(kicad_pcb (version 20240108)'];
  refs.forEach((r, i) => {
    L.push(`  (footprint "R_0603" (layer "F.Cu") (at ${10 + (i % 3) * 8} ${10 + Math.floor(i / 3) * 6}) (property "Reference" "${r}")`);
    L.push(`    (pad "1" smd rect (at -0.8 0) (size 0.8 0.9) (layers "F.Cu") (net "${i < 2 ? "N1" : i < 4 ? "SDA" : "N" + i}"))`);
    L.push(`    (pad "2" smd rect (at 0.8 0) (size 0.8 0.9) (layers "F.Cu") (net "GND")))`);
  });
  L.push(")");
  return { name: name || "board.kicad_pcb", mimeType: "application/octet-stream", buffer: Buffer.from(L.join("\n")) };
}

(async () => {
  const browser = await chromium.launch();
  const setup = async (vp) => {
    const page = await browser.newPage({ viewport: vp || { width: 1500, height: 900 } });
    const log = await servePage(page); watchErrors(page, log);
    await page.addInitScript(() => { try { localStorage.setItem("pw_intro_seen", "1"); } catch (e) { /* about:blank */ } }); // the first-visit dialog is tested in pw_intro_test.js
    await page.goto(ORIGIN + "/pcb-workbench.html");
    await page.evaluate(() => { window.__msgs = []; window.addEventListener("message", (e) => { if (e.data && e.data.type === "select") window.__msgs.push(e.data.src + ":" + e.data.name); }); });
    return { page, log, sch: page.frameLocator("#fSch"), bd: page.frameLocator("#fBoard") };
  };
  const loadBoth = async (W, pdf, brd) => {
    await W.page.evaluate(() => { PWWorkbench.state.sch = null; PWWorkbench.state.board = null; });
    await W.sch.locator("#file").setInputFiles(pdf);
    await W.bd.locator("#fBoard").setInputFiles(brd);
    await W.page.waitForFunction(() => PWWorkbench.state.sch && PWWorkbench.state.board, null, { timeout: 60000 });
  };
  const boardSel = (page) => page.evaluate(() => { const S = document.getElementById("fBoard").contentWindow.BVApp.state; return !S.sel ? null : S.sel.kind === "part" ? "part:" + S.board.parts[S.sel.i].name : S.sel.kind + ":" + (S.sel.net || ""); });
  // click a part row in the schematic pane (parts tab, filter cleared)
  const schClick = async (W, ref) => {
    await W.sch.locator('#tabs [data-t="parts"]').click();
    await W.sch.locator("#flt").fill("");
    await W.sch.locator('#tParts tr[data-ref="' + ref + '"] td').first().click();
  };
  const schSel = (page) => page.evaluate(() => document.getElementById("fSch").contentWindow.SRApp.state.sel);

  // 1. synthetic: cross-probe both ways, no loops, nothing leaves the site
  {
    const W = await setup(), { page } = W;
    ok(await page.evaluate(() => document.querySelector('meta[name="robots"]').content.includes("noindex")), "workbench is beta: noindex");
    ok(await page.evaluate(() => [...document.querySelectorAll("iframe")].every((f) => f.contentWindow.document.documentElement.classList.contains("pw-embed"))), "both panes know they are inside the workbench");
    await loadBoth(W, sheet(), board(["R1", "R2", "R3", "R4", "R5", "R6"]));
    ok(await page.locator("#cMatch").innerText() === "matched 6/6", "match chip: " + await page.locator("#cMatch").innerText());
    await page.evaluate(() => { window.__msgs = []; });
    await schClick(W, "R4");
    await page.waitForTimeout(600);
    ok(await boardSel(page) === "part:R4", "schematic part R4 -> board selects R4");
    ok(JSON.stringify(await page.evaluate(() => window.__msgs)) === '["schematic:R4"]', "one message, no echo back from the board " + JSON.stringify(await page.evaluate(() => window.__msgs)));
    await page.evaluate(() => { window.__msgs = []; });
    await W.bd.locator("#q").fill("R2"); await W.bd.locator("#q").press("Enter");
    await page.waitForTimeout(600);
    ok(await schSel(page) === "R2", "board part R2 -> schematic selects R2");
    ok(JSON.stringify(await page.evaluate(() => window.__msgs)) === '["board:R2"]', "one message, no echo back from the schematic");
    // net from the board: SDA is a named net in the schematic once the wires are read
    await page.click("#bDrawer"); await page.click("#bWires");
    await page.waitForFunction(() => PWWorkbench.state.sch.nets, null, { timeout: 60000 });
    await W.bd.locator("#q").fill("SDA"); await W.bd.locator("#q").press("Enter");
    await page.waitForTimeout(600);
    const sn = await page.evaluate(() => { const S = document.getElementById("fSch").contentWindow.SRApp.state; const r = S.selNet && S.conn.rows.find((x) => x.page === S.selNet.page && x.id === S.selNet.id); return r ? r.names.join() : null; });
    ok(sn === "SDA", "board net SDA -> schematic selects its SDA net (" + sn + ")");
    // part on the board but not in the schematic: said so
    await W.page.evaluate(() => { PWWorkbench.state.sch.parts = PWWorkbench.state.sch.parts.filter((p) => p !== "R6"); });
    await W.bd.locator("#q").fill("R6"); await W.bd.locator("#q").press("Enter"); await page.waitForTimeout(400);
    ok(/R6/.test(await page.locator("#msg").innerText()) && await page.locator("#msg.warn").count() === 1, "part missing from the schematic is reported: " + await page.locator("#msg").innerText());
    // link off: nothing is sent
    await page.click("#bLink"); await page.evaluate(() => { window.__msgs = []; });
    await schClick(W, "R1"); await page.waitForTimeout(400);
    ok(await boardSel(page) !== "part:R1", "Link off: selecting R1 in the schematic leaves the board alone");
    await page.click("#bLink");
    ok(W.log.external.length === 0 && W.log.posts.length === 0, "nothing left the site " + JSON.stringify(W.log.external.concat(W.log.posts)));
    ok(W.log.errors.length === 0, "no page errors " + JSON.stringify(W.log.errors.slice(0, 3)));
    // 2. wrong board: linking paused until the user says so
    await loadBoth(W, sheet(), board(["Q1", "Q2", "Q3", "Q4", "Q5", "R1"], "other.kicad_pcb"));
    ok(await page.locator("#cMatch.warn").count() === 1 && await page.locator("#warnRev .warnbox").count() === 1, "few parts match: warning shown");
    await schClick(W, "R1"); await page.waitForTimeout(500);
    ok(await boardSel(page) !== "part:R1", "linking paused on a board that does not match");
    await page.click("#bRev");
    await schClick(W, "R1"); await page.waitForTimeout(500);
    ok(await boardSel(page) === "part:R1", "after 'Link anyway' the exact reference R1 is shown");
    await page.close();
  }
  // 3. Arabic, light theme, phone size: one language, theme passed to both panes, tabs instead of two panes
  {
    const W = await setup({ width: 390, height: 844 }), { page } = W;
    await page.click("#bLang"); await page.click("#bTheme"); await page.waitForTimeout(400);
    const st = await page.evaluate(() => {
      const f = (id) => document.getElementById(id).contentWindow.document;
      return { dir: document.documentElement.dir, light: document.body.classList.contains("light"),
        sch: f("fSch").documentElement.lang + "/" + f("fSch").body.classList.contains("light"), bd: f("fBoard").documentElement.lang + "/" + f("fBoard").body.classList.contains("light"),
        panes: [...document.querySelectorAll("main .pane")].filter((p) => p.offsetParent !== null).length, tabs: getComputedStyle(document.getElementById("tabsM")).display };
    });
    ok(st.dir === "rtl" && st.light, "workbench switches to Arabic (rtl) and light");
    ok(st.sch === "ar/true" && st.bd === "ar/true", "both panes follow the language and theme " + st.sch + " " + st.bd);
    ok(st.panes === 1 && st.tabs === "flex", "phone: one pane at a time with tabs");
    await page.click('#tabsM button[data-v="board"]');
    ok(await page.evaluate(() => document.getElementById("pBoard").offsetParent !== null && document.getElementById("pSch").offsetParent === null), "phone: Board tab shows the board pane");
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= 392), "phone: no sideways scrolling");
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "m2-workbench-phone-ar-light.png") });
    await page.close();
  }
  // 4. real open board: ESP32-PoE schematic PDF + its KiCad board
  const pdfF = path.join(FIX, "esp32poe/ESP32-PoE_Rev_C.pdf"), brdF = path.join(FIX, "esp32poe/ESP32-PoE_Rev_C.kicad_pcb");
  if (fs.existsSync(pdfF) && fs.existsSync(brdF)) {
    const W = await setup(), { page } = W;
    await loadBoth(W, pdfF, brdF);
    const P = await page.evaluate(() => PWWorkbench.state.cmp.parts);
    ok(P.matched.length >= 100 && P.ratio > 0.9, `ESP32-PoE: ${P.matched.length} of ${P.schCount} schematic parts found on the board`);
    await schClick(W, "U4"); await page.waitForTimeout(600);
    ok(await boardSel(page) === "part:U4", "ESP32-PoE: schematic U4 (LAN8710) -> board U4");
    await page.click("#bDrawer"); await page.click("#bWires");
    await page.waitForFunction(() => PWWorkbench.state.cmp && PWWorkbench.state.cmp.nets, null, { timeout: 90000 });
    const T = await page.evaluate(() => PWWorkbench.state.cmp.nets.totals);
    ok(T.agrees > 0 && T.agrees + T.differs + T.unchecked > 50, "ESP32-PoE net check ran: " + JSON.stringify(T));
    ok(T.differs >= 1, "ESP32-PoE: the check finds schematic readings that the board contradicts (" + T.differs + ")");
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "m2-workbench-esp32poe.png") });
    ok(W.log.external.length === 0 && W.log.posts.length === 0 && W.log.errors.length === 0, "ESP32-PoE: no network, no errors");
    await page.close();
  } else console.log("skip real files (run tools/tests/fixtures/fetch_open_fixtures.sh)");
  // 5. the standalone pages are unchanged when opened on their own
  {
    const page = await browser.newPage(); const log = await servePage(page); watchErrors(page, log);
    await page.goto(ORIGIN + "/boardview.html");
    ok(await page.evaluate(() => !document.documentElement.classList.contains("pw-embed") && document.getElementById("bLang").offsetParent !== null), "/boardview on its own keeps its own language button");
    await page.goto(ORIGIN + "/schematic.html");
    ok(await page.evaluate(() => !document.documentElement.classList.contains("pw-embed") && !window.PWBridge.embedded), "/schematic on its own is not in workbench mode");
    await page.close();
  }
  await browser.close();
  console.log(`m2_workbench_test: ${n - fails} of ${n} passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
