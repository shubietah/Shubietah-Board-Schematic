// Firefox: the Schematic Reader, Boardview and the Workbench in a stock Firefox (e.g. 115 ESR, the last on
// Windows 7/8.1, and a current one) through geckodriver and a local http server.
// Needs: FIREFOX=/path/to/firefox, geckodriver on PATH or GECKODRIVER=..., and selenium-webdriver (not a repo
// dependency: npm i selenium-webdriver in any folder and set NODE_PATH to its node_modules). Skips otherwise.
// Real files from tools/tests/fixtures/fetch_open_fixtures.sh (PW_FIXTURES); OCR_IMAGE=<png> adds an OCR check.
// Run: FIREFOX=... node tools/tests/browser/firefox_test.js
"use strict";
const fs = require("fs"), path = require("path"), net = require("net");
let sel; try { sel = require("selenium-webdriver"); } catch (e) { sel = null; }
const BIN = process.env.FIREFOX;
if (!sel || !BIN || !fs.existsSync(BIN)) { console.log("skip: set FIREFOX and install selenium-webdriver to run the Firefox check"); process.exit(0); }
const { Builder, By } = sel;
const firefox = require("selenium-webdriver/firefox");
const { spawn } = require("child_process");
const ROOT = path.join(__dirname, "../../..");
const FX = path.join(process.env.PW_FIXTURES || "/tmp/pw-fixtures", "esp32poe") + "/";
if (!fs.existsSync(FX + "ESP32-PoE_Rev_C.pdf")) { console.log("skip: run tools/tests/fixtures/fetch_open_fixtures.sh first"); process.exit(0); }
const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const PORT = await freePort(), O = "http://127.0.0.1:" + PORT;
  const srv = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
  await sleep(1500);
  const opts = new firefox.Options().setBinary(BIN).addArguments("-headless");
  const svc = new firefox.ServiceBuilder(process.env.GECKODRIVER || undefined);
  const d = await new Builder().forBrowser("firefox").setFirefoxOptions(opts).setFirefoxService(svc).build();
  const js = (s, ...a) => d.executeScript(s, ...a);
  const waitJs = async (s, ms) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await js("return !!(" + s + ")")) return true; } catch (e) {} await sleep(300); } return false; };
  const hook = () => js("window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)));addEventListener('unhandledrejection',e=>__errs.push('rej '+(e.reason&&e.reason.message||e.reason)));");
  try {
    const caps = await d.getCapabilities(); console.log("Firefox", caps.get("browserVersion"));
    // Schematic Reader
    await d.get(O + "/schematic.html"); await hook();
    await d.findElement(By.id("file")).sendKeys(FX + "ESP32-PoE_Rev_C.pdf");
    const got = await waitJs("document.getElementById('res').style.display==='flex' || /Could not read/.test(document.body.innerText)", 60000);
    const err = await js("return (document.body.innerText.match(/Could not read[^\\n]*/)||[''])[0]");
    ok(got && !err, "Schematic Reader opens the ESP32-PoE PDF " + err);
    ok(await js("return document.querySelectorAll('tbody tr').length") > 50, "parts listed: " + await js("return document.querySelectorAll('tbody tr').length"));
    ok(await waitJs("[...document.querySelectorAll('canvas')].some(c=>c.width>100&&c.height>100)", 20000), "page drawn (pdf.js worker)");
    // hand tool: drag the page with the mouse
    await js("document.getElementById('pvIn').click();document.getElementById('pvIn').click();");
    await sleep(800);
    const pv = await d.findElement(By.id("pv"));
    const s0 = await js("const b=document.getElementById('pv');b.scrollIntoView();b.scrollLeft=150;b.scrollTop=150;return [b.scrollLeft,b.scrollTop]");
    await d.actions({ async: true }).move({ origin: pv, x: 0, y: -40 }).press().move({ origin: pv, x: -100, y: -100, duration: 200 }).release().perform();
    const s1 = await js("const b=document.getElementById('pv');return [b.scrollLeft,b.scrollTop]");
    ok(Math.abs(s1[0] - s0[0] - 100) <= 3 && Math.abs(s1[1] - s0[1] - 60) <= 3, "hand tool: dragging the page scrolls it (" + s0 + " -> " + s1 + ")");
    await d.findElement(By.css('#tabs [data-t="nets"]')).click();
    { const ops = await d.executeAsyncScript("const done=arguments[arguments.length-1]; SRApp.state.doc.getPage(1).then(p=>p.getOperatorList()).then(o=>done(o.fnArray.length), e=>done(-1))");
      ok(ops > 10000, "page 1 drawing commands in full (" + ops + ", 35785 expected)"); }
    ok(await waitJs("SRApp.state.conn && SRApp.state.conn.done", 120000), "Nets tab: wires read in the worker");
    ok((await js("return __errs")).length === 0, "no script errors " + JSON.stringify(await js("return __errs")));
    if (process.env.OCR_IMAGE) { // OCR on an image that shows the text R12
      await d.get(O + "/schematic.html"); await hook();
      await d.findElement(By.id("file")).sendKeys(path.resolve(process.env.OCR_IMAGE));
      await waitJs("document.getElementById('res').style.display==='flex' || /Could not read/.test(document.body.innerText)", 120000);
      ok(/R12/.test(await js("return document.body.innerText")) && (await js("return __errs")).length === 0, "OCR reads a scanned image (R12 found)");
    }
    // Boardview
    await d.get(O + "/boardview.html"); await hook();
    await d.findElement(By.id("fBoard")).sendKeys(FX + "ESP32-PoE_Rev_C.kicad_pcb");
    ok(await waitJs("window.BVApp && BVApp.state.board", 60000), "Boardview opens the board (worker)");
    ok(await js("return BV.S.board.parts.length") > 100, "board parts: " + await js("return BV.S.board.parts.length"));
    await d.findElement(By.id("fPdf")).sendKeys(FX + "ESP32-PoE_Rev_C.pdf");
    { const r = await waitJs("BV.PDF && BV.PDF.doc", 60000); ok(r, "Boardview opens the schematic PDF " + (r ? "" : JSON.stringify(await js("return [document.getElementById('pages').innerText.slice(0,300), document.getElementById('toast').innerText, __errs]")))); }
    await js("BV.select({kind:'net',net:'+3V3'})"); await sleep(400);
    ok(/Where to probe/.test(await js("return document.getElementById('pane-info').innerText")), "net view with Where to probe");
    await js("BV.setTrace(true,'passive')"); await sleep(300);
    ok(await js("return !!(BV.S.trace && BV.S.trace.nets.size)"), "trace works");
    await js("BV.select(null)"); await sleep(200);
    ok(await js("return !!document.getElementById('cmpBox') && !!document.getElementById('phBox')"), "compare and photo boxes shown");
    ok((await js("return __errs")).length === 0, "no script errors " + JSON.stringify(await js("return __errs")));
    // Workbench
    await d.get(O + "/pcb-workbench.html?nointro"); await hook();
    await sleep(2000);
    await d.switchTo().frame(d.findElement(By.id("fSch"))); await d.findElement(By.id("file")).sendKeys(FX + "ESP32-PoE_Rev_C.pdf"); await d.switchTo().defaultContent();
    await d.switchTo().frame(d.findElement(By.id("fBoard"))); await d.findElement(By.id("fBoard")).sendKeys(FX + "ESP32-PoE_Rev_C.kicad_pcb"); await d.switchTo().defaultContent();
    ok(await waitJs("PWWorkbench.state.sch && PWWorkbench.state.board", 90000), "Workbench: both panes loaded and linked");
    ok((await js("return __errs")).length === 0, "no script errors " + JSON.stringify(await js("return __errs")));
  } catch (e) { fails++; console.log("FAIL exception", e.message); }
  await d.quit(); srv.kill();
  console.log(fails ? fails + " of " + n + " FAILED" : "all " + n + " passed");
  process.exit(fails ? 1 : 0);
})();
