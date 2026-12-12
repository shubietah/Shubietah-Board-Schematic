/* Shubietah Schematic Reader: page logic. Reads a schematic PDF or image in the
   browser (pdf.js text layer, Tesseract OCR for pages with no text), hands the
   words to SRParse and shows parts, rails, grounds and unknown labels.
   Nothing is uploaded; no AI or outside service is used. */
(function () {
  "use strict";
  const VERSION = "0.3.2";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  $("ver").textContent = VERSION;
  const I = window.SRI18N || { t: (k) => k, apply() {}, set() {}, lang: "en", meaning: (m) => m };
  const t = I.t;
  I.apply();

  const S = { name: "", key: "", doc: null, img: null, pages: [], items: [], res: null, tab: "parts", sort: { k: "ref", d: 1 }, sel: null, pv: { page: 1, zoom: 0 }, conn: null, selNet: null };
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const userPrefixes = () => LS.get("sr_prefixes", {});
  const userVals = () => LS.get("sr_vals:" + S.key, {});
  const userUnk = () => LS.get("sr_unk:" + S.key, {});

  // ---------- theme ----------
  if (LS.get("sr_light", false)) document.body.classList.add("light");
  $("bLang").onclick = () => { I.set(I.lang === "ar" ? "en" : "ar"); if (S.res) { parseAndShowLabels(); renderAll(); renderNets(); showPage(S.pv.page, curPart()); } };
  $("bTheme").onclick = () => { document.body.classList.toggle("light"); LS.set("sr_light", document.body.classList.contains("light")); };

  // ---------- open ----------
  $("bOpen").onclick = () => $("file").click();
  $("bOpen2").onclick = () => $("file").click();
  $("file").onchange = (e) => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ""; };
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("hot"); }));
  ["dragleave", "drop"].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("hot"); }));
  document.addEventListener("drop", (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) openFile(f); });

  function prog(text, frac, canStop) {
    $("prog").style.display = "block";
    $("progStop").style.display = canStop ? "" : "none";
    $("progT").textContent = text;
    if (frac != null) $("progB").style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + "%";
  }
  function progDone() { $("prog").style.display = "none"; }
  $("progStop").onclick = () => { if (S.cancel) S.cancel(); };
  function showErr(msg) { $("dropErr").innerHTML = '<div class="err">' + esc(msg) + "</div>"; }

  async function openFile(f) {
    $("dropErr").innerHTML = "";
    S.name = f.name; S.key = f.name + ":" + f.size; S.doc = null; S.img = null; S.pages = []; S.items = []; S.sel = null; S.conn = null; S.selNet = null; if (S.cancel) S.cancel(); stopNets();
    $("nNets").textContent = "…"; $("tNets").innerHTML = "";
    const isPdf = /\.pdf$/i.test(f.name) || f.type === "application/pdf";
    const isImg = /^image\//.test(f.type) || /\.(png|jpe?g|webp|bmp)$/i.test(f.name);
    if (!isPdf && !isImg) { showErr(t("errType")); return; }
    try { if (window.PWLimits) PWLimits.checkBytes(isPdf ? "pdf" : "image", f.size); } catch (e) { showErr(e.message); return; }
    $("drop").style.display = "none"; $("res").style.display = "none";
    try {
      if (isPdf) await readPdf(f); else await readImage(f);
      parseAndShow();
    } catch (e) {
      console.error(e);
      progDone(); $("drop").style.display = "flex";
      showErr(t("errRead") + (e && e.message ? e.message : e));
    }
  }

  // ---------- PDF ----------
  async function readPdf(f) {
    prog(t("opening", f.name), 0.02);
    const data = new Uint8Array(await f.arrayBuffer());
    const doc = await (await PWPdf.open(data)).promise; // pcb-workbench/pw-pdf.js: pdf.js 6, no eval, no PDF scripts
    S.doc = doc;
    if (window.PWLimits) PWLimits.checkCount("pages", doc.numPages);
    const mode = $("ocrMode").value, n = doc.numPages, need = [];
    for (let p = 1; p <= n; p++) {
      prog(t("readingText", p, n), 0.05 + 0.25 * (p / n));
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      S.pages.push({ n: p, w: vp.width, h: vp.height, how: "text" });
      const tc = await page.getTextContent();
      let words = 0;
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const tx = pdfjsLib.Util.transform(vp.transform, it.transform);
        S.items.push(SRParse.itemFromPdfjs(it.str, tx, it.width, 1, p));
        words += it.str.trim().split(/\s+/).length;
      }
      // A page with almost no text is a scan or has its letters drawn as lines.
      if (mode === "always" || (mode === "auto" && words < 40)) need.push(p);
    }
    if (need.length) {
      if (mode === "always") S.items = S.items.filter((i) => !need.includes(i.page));
      await ocrPdfPages(need);
    }
    progDone();
  }

  // ---------- image ----------
  async function readImage(f) {
    prog(t("loadingImg"), 0.05);
    const url = URL.createObjectURL(f);
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("not a readable image")); i.src = url; });
    URL.revokeObjectURL(url);
    if (window.PWLimits) PWLimits.checkCount("pixels", img.naturalWidth * img.naturalHeight);
    S.img = img;
    S.pages = [{ n: 1, w: img.naturalWidth, h: img.naturalHeight, how: "ocr" }];
    if ($("ocrMode").value === "never") { progDone(); return; }
    // Small pictures are enlarged so letters are big enough for OCR.
    const up = Math.max(1, Math.min(3, 2400 / Math.max(img.naturalWidth, img.naturalHeight)));
    const W = Math.round(img.naturalWidth * up), H = Math.round(img.naturalHeight * up);
    await ocrTiles(1, W, H, up, (ctx, x, y) => { ctx.drawImage(img, -x, -y, W, H); }, 0.1, 0.95);
    progDone();
  }

  // ---------- OCR ----------
  let worker = null;
  function loadScript(src) { return new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => bad(new Error("could not load " + src)); document.head.appendChild(s); }); }
  async function getWorker() {
    if (worker) return worker;
    prog(t("loadingOcr"));
    if (!window.Tesseract) await loadScript("schematic/ocr/tesseract.min.js");
    const base = new URL("schematic/ocr/", location.href).href;
    worker = await Tesseract.createWorker("eng", 1, {
      workerPath: base + "worker.min.js", corePath: base + "core", langPath: base + "lang", gzip: true, workerBlobURL: false,
    });
    await worker.setParameters({ tessedit_pageseg_mode: "11" }); // sparse text: labels scattered over a drawing
    return worker;
  }
  async function ocrPdfPages(list) {
    const dpi = +$("ocrDpi").value || 300, scale = dpi / 72;
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      const page = await S.doc.getPage(p);
      // keep one rendered page under the OCR pixel limit (huge sheets at 600 dpi)
      const vp1 = page.getViewport({ scale: 1 }), maxPx = window.PWLimits ? PWLimits.LIMITS.ocrPagePixels : 80e6;
      const sc = Math.min(scale, Math.sqrt(maxPx / (vp1.width * vp1.height)));
      const vp = page.getViewport({ scale: sc });
      S.pages[p - 1].how = "ocr";
      const a = 0.3 + 0.7 * (k / list.length), b = 0.3 + 0.7 * ((k + 1) / list.length);
      await ocrTiles(p, Math.ceil(vp.width), Math.ceil(vp.height), sc, async (ctx, x, y) => {
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, transform: [1, 0, 0, 1, -x, -y] }).promise;
      }, a, b, t("ocrPageOf", p, S.pages.length));
    }
  }
  // Cut the page into tiles (so big sheets fit in memory, also on phones), read
  // each tile upright and turned a quarter (for vertical labels), map the words
  // back to page units (page px / scale).
  async function ocrTiles(pageNo, W, H, scale, draw, a, b, label) {
    const w = await getWorker();
    const T = 2000, OV = 160, tiles = [];
    for (let y = 0; y < H; y += T - OV) for (let x = 0; x < W; x += T - OV) tiles.push([x, y, Math.min(T, W - x), Math.min(T, H - y)]);
    const raw = [];
    const cv = document.createElement("canvas"), ctx = cv.getContext("2d", { willReadFrequently: true });
    const rc = document.createElement("canvas"), rctx = rc.getContext("2d");
    for (let t = 0; t < tiles.length; t++) {
      const [x, y, tw, th] = tiles[t];
      prog(I.t("ocrPart", label || "", t + 1, tiles.length), a + (b - a) * (t / tiles.length));
      cv.width = tw; cv.height = th;
      await draw(ctx, x, y);
      if (blank(ctx, tw, th)) continue;
      const r0 = await w.recognize(cv, {}, { blocks: true });
      collect(r0, (b0) => ({ x: (x + b0.x0) / scale, y: (y + b0.y0) / scale, w: (b0.x1 - b0.x0) / scale, h: (b0.y1 - b0.y0) / scale, fs: (b0.y1 - b0.y0) / scale }));
      // turned a quarter clockwise: labels that read upwards become level
      rc.width = th; rc.height = tw;
      rctx.save(); rctx.translate(th, 0); rctx.rotate(Math.PI / 2); rctx.drawImage(cv, 0, 0); rctx.restore();
      const r1 = await w.recognize(rc, {}, { blocks: true });
      collect(r1, (b1) => ({ x: (x + b1.y0) / scale, y: (y + th - b1.x1) / scale, w: (b1.y1 - b1.y0) / scale, h: (b1.x1 - b1.x0) / scale, fs: (b1.y1 - b1.y0) / scale, vertical: true, dir: -1 }));
    }
    function collect(r, map) {
      for (const bl of (r.data.blocks || [])) for (const pa of bl.paragraphs) for (const li of pa.lines) for (const wd of li.words) {
        if (!wd.text || !wd.text.trim()) continue;
        raw.push(Object.assign({ s: wd.text, page: pageNo, src: "ocr", conf: Math.round(wd.confidence) }, map(wd.bbox)));
      }
    }
    // the same word read twice where tiles overlap
    const seen = new Set();
    for (const it of raw) {
      const cx = Math.round((it.x + it.w / 2) / 2), cy = Math.round((it.y + it.h / 2) / 2), v = it.vertical ? 1 : 0;
      let dup = false;
      for (let dx = -1; dx <= 1 && !dup; dx++) for (let dy = -1; dy <= 1; dy++) if (seen.has(it.s + "|" + v + "|" + (cx + dx) + "|" + (cy + dy))) { dup = true; break; }
      if (dup) continue;
      seen.add(it.s + "|" + v + "|" + cx + "|" + cy);
      S.items.push(it);
    }
  }
  function blank(ctx, w, h) {
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < d.length; i += 4 * 97) if (d[i] < 140) return false;
    return true;
  }

  // ---------- parse + show ----------
  function parseAndShow() {
    S.res = SRParse.parse(S.items, { extraPrefixes: userPrefixes() });
    // labels the user named for this file only become parts too
    const un = userUnk();
    for (const u of S.res.unknown) if (un[u.label]) {
      S.res.parts.push({ ref: u.label, prefix: u.label.replace(/\d.*$/, ""), meaning: un[u.label], sym: "ic", value: "unknown", detail: "", pages: u.pages, how: "you", howLabel: t("youNamed"), conf: null, at: [], user: true });
    }
    $("drop").style.display = "none"; $("res").style.display = "flex"; $("bOpen2").style.display = "";
    const st = S.res.stats, ocrPages = S.pages.filter((p) => p.how === "ocr").length;
    parseAndShowLabels();
    $("nParts").textContent = S.res.parts.length;
    $("nRails").textContent = S.res.rails.filter((r) => r.kind === "rail").length;
    $("nGnd").textContent = S.res.rails.filter((r) => r.kind === "gnd").length;
    $("nUnk").textContent = S.res.unknown.length;
    renderAll();
    showPage(1);
    applyHint();
    sendSummary();
  }
  function parseAndShowLabels() {
    const st = S.res.stats, ocrPages = S.pages.filter((p) => p.how === "ocr").length;
    $("sum").innerHTML =
      '<span class="dim" style="font-weight:600">' + esc(S.name) + "</span>" +
      stat(st.parts, t("sParts")) + stat(st.withValue, t("sWithValue")) + stat(st.parts - st.withValue, t("sValUnk")) +
      stat(st.rails, t("sRails")) + stat(st.grounds, t("sGrounds")) + stat(st.unknown, t("sUnk")) +
      '<span class="stat">' + esc(S.pages.length === 1 ? t("sPage1") : t("sPages", S.pages.length)) + esc(ocrPages ? t("sOcrPages", ocrPages) : t("sPdfText")) + "</span>" +
      (!S.items.length ? '<span class="stat" style="color:var(--warn)">' + esc(t("noText")) + "</span>" : "");
    const types = [...new Set(S.res.parts.map((p) => p.meaning))].sort(), cur = $("fType").value;
    $("fType").innerHTML = '<option value="">' + esc(t("allTypes")) + "</option>" + types.map((m) => '<option value="' + esc(m) + '"' + (m === cur ? " selected" : "") + ">" + esc(I.meaning(m)) + "</option>").join("");
  }
  const stat = (n, label) => '<span class="stat"><b>' + n + "</b>" + esc(label) + "</span>";
  const howText = (how, label, conf) => how === "you" ? label : how === "ocr" ? (conf != null ? t("ocrConf", conf) : t("ocr")) : how === "mixed" ? (conf != null ? t("mixed", conf) : t("mixedNoConf")) : t("pdfText");
  const howTag = (how, label) => '<span class="how ' + how + '">' + esc(label) + "</span>";
  const sym = (k) => (window.KBVIS ? KBVIS.svg(k || "ic", 18) : "");

  function renderAll() { renderParts(); renderRails(); renderUnk(); renderSyms(); }
  // symbol library: the reference letters found in this file with their usual symbol and meaning, and every
  // letter the reader knows (general convention, not read from the file's own legend)
  function renderSyms() {
    const R = S.res; if (!$("tSym")) return;
    const by = new Map();
    (R ? R.parts : []).forEach((p) => { let g = by.get(p.prefix); if (!g) by.set(p.prefix, g = { prefix: p.prefix, meaning: p.meaning.replace(/ \(zone .*$/, ""), sym: p.sym, refs: [] }); g.refs.push(p.ref); });
    const G = [...by.values()].sort((a, b) => b.refs.length - a.refs.length || a.prefix.localeCompare(b.prefix));
    $("nSym").textContent = G.length;
    $("tSym").innerHTML = G.map((g) => '<tr data-sym="' + esc(g.meaning) + '" style="cursor:pointer"><td>' + (window.KBVIS ? KBVIS.svg(g.sym || "ic", 28) : "") + '</td><td class="mono">' + esc(g.prefix) + "</td><td>" + esc(I.meaning(g.meaning)) + '</td><td><b>' + g.refs.length + '</b> <span class="dim mono" style="font-size:11px">' + esc(g.refs.slice(0, 8).join(" ") + (g.refs.length > 8 ? " …" : "")) + "</span></td></tr>").join("") ||
      '<tr><td colspan="4" class="dim">' + esc(t("noneSym")) + "</td></tr>";
    {
      const A = Object.entries(SRParse.PREFIX).sort((a, b) => (a[1].sym || "").localeCompare(b[1].sym || "") || a[0].localeCompare(b[0]));
      $("tSymAll").innerHTML = A.map(([k, v]) => "<tr><td>" + (window.KBVIS ? KBVIS.svg(v.sym || "ic", 22) : "") + '</td><td class="mono">' + esc(k) + "</td><td>" + esc(I.meaning(v.m)) + "</td></tr>").join("");
    }
  }
  function matches(p, q) {
    if (!q) return true;
    return (p.ref + " " + p.meaning + " " + p.value + " " + p.valueRaw + " " + p.detail).toLowerCase().includes(q);
  }
  function renderParts() {
    const q = $("flt").value.trim().toLowerCase(), ty = $("fType").value, onlyUnk = $("fUnk").checked, uv = userVals();
    let list = S.res.parts.filter((p) => matches(p, q) && (!ty || p.meaning === ty));
    list = list.map((p) => (uv[p.ref] && p.value === "unknown" ? Object.assign({}, p, { value: uv[p.ref], how: "you", howLabel: t("youTyped") }) : p));
    if (onlyUnk) list = list.filter((p) => p.value === "unknown");
    const { k, d } = S.sort;
    const num = (r) => parseInt(String(r).replace(/^\D+/, "")) || 0;
    list.sort((a, b) => (k === "ref" ? a.prefix.localeCompare(b.prefix) || num(a.ref) - num(b.ref) : String(a[k]).localeCompare(String(b[k]), undefined, { numeric: true })) * d);
    $("tParts").innerHTML = list.map((p) => {
      const val = p.value === "unknown"
        ? '<input data-ref="' + esc(p.ref) + '" placeholder="' + esc(t("typeValue")) + '" class="uval">'
        : esc(p.value) + (p.how !== "text" && p.conf != null && p.conf < 60 ? ' <span class="chk" title="' + esc(t("unsureTip")) + '">' + esc(t("unsure")) + "</span>" : "") + (p.conflicts && p.conflicts.length ? ' <span class="chk" title="' + esc(t("alsoTip") + p.conflicts.join(", ")) + '">⚠ ' + esc(t("also")) + " " + esc(p.conflicts.join(", ")) + "</span>" : "");
      return '<tr data-ref="' + esc(p.ref) + '"' + (S.sel === p.ref ? ' class="sel"' : "") + "><td class=mono>" + sym(p.sym) + esc(p.ref) + (p.units ? '<span class="dim" style="font-size:11px"> (' + esc(p.units) + ")</span>" : "") + "</td><td>" + esc(I.meaning(p.meaning)) +
        (p.check ? '<span class="chk" title="' + esc(t("checkTip")) + '">' + esc(t("check")) + "</span>" : "") + "</td><td>" + val + '</td><td class="dim">' + esc(p.detail || "") + "</td><td>" + esc((p.pages || []).join(", ")) + "</td><td>" + howTag(p.how, howText(p.how, p.howLabel, p.conf)) + "</td></tr>";
    }).join("") || '<tr><td colspan="6" class="dim">' + esc(t("nothing")) + "</td></tr>";
  }
  function renderRails() {
    const q = $("flt").value.trim().toLowerCase();
    const row = (r, cls) => '<tr data-net="' + esc(r.name) + '"><td class="mono ' + cls + '">' + esc(r.name) + "</td>" + (cls === "rail" ? "<td>" + (r.voltage != null ? r.voltage + " V" : '<span class="unk">' + esc(t("notInName")) + "</span>") + "</td>" : "") +
      "<td>" + r.count + "</td><td>" + esc(r.pages.join(", ")) + "</td><td>" + howTag(r.how, howText(r.how, r.howLabel, r.conf)) + "</td></tr>";
    $("tRails").innerHTML = S.res.rails.filter((r) => r.kind === "rail" && (!q || r.name.toLowerCase().includes(q))).map((r) => row(r, "rail")).join("") || '<tr><td colspan="5" class="dim">' + esc(t("noRails")) + "</td></tr>";
    $("tGnd").innerHTML = S.res.rails.filter((r) => r.kind === "gnd" && (!q || r.name.toLowerCase().includes(q))).map((r) => row(r, "gnd")).join("") || '<tr><td colspan="4" class="dim">' + esc(t("noGnd")) + "</td></tr>";
  }
  function renderUnk() {
    const q = $("flt").value.trim().toLowerCase(), un = userUnk();
    $("tUnk").innerHTML = S.res.unknown.filter((u) => !q || u.label.toLowerCase().includes(q)).map((u) =>
      '<tr><td class="mono">' + esc(u.label) + "</td><td>" + u.count + "</td><td>" + esc(u.pages.join(", ")) + "</td><td>" + howTag(u.how, u.how === "ocr" ? t("ocr") : t("pdfText")) + "</td>" +
      '<td><div class="lbl"><input class="ulab" data-l="' + esc(u.label) + '" value="' + esc(un[u.label] || "") + '" placeholder="' + esc(t("egButton")) + '" list="srTypes"><label title="' + esc(t("allPrefixTip", u.label.replace(/\d.*$/, ""))) + '"><input type="checkbox" class="uall" data-l="' + esc(u.label) + '"> ' + esc(t("all")) + " " + esc(u.label.replace(/\d.*$/, "")) + "…</label></div></td></tr>"
    ).join("") || '<tr><td colspan="5" class="dim">' + esc(t("noneUnk")) + "</td></tr>";
    if (!$("srTypes")) {
      const dl = document.createElement("datalist"); dl.id = "srTypes";
      dl.innerHTML = [...new Set(Object.values(SRParse.PREFIX).map((p) => p.m.replace(/ \(.*$/, "")))].map((m) => "<option>" + esc(m) + "</option>").join("");
      document.body.appendChild(dl);
    }
  }

  // ---------- events ----------
  $("tabs").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    S.tab = b.dataset.t;
    document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("act", x === b));
    document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("act", p.id === "pane-" + S.tab));
    if (S.tab === "nets") readNets();
  };
  $("tSym").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-sym]"); if (!tr) return;
    const sel = $("fType"); if ([...sel.options].some((o) => o.value === tr.dataset.sym)) sel.value = tr.dataset.sym; $("flt").value = "";
    document.querySelector('#tabs button[data-t="parts"]').click(); renderAll();
  });
  ["flt", "fType", "fUnk"].forEach((id) => $(id).addEventListener("input", () => { renderAll(); renderNets(); }));
  document.querySelector("#pane-parts thead").onclick = (e) => {
    const th = e.target.closest("th"); if (!th) return;
    const k = th.dataset.k; S.sort = { k, d: S.sort.k === k ? -S.sort.d : 1 }; renderParts();
  };
  $("tParts").addEventListener("change", (e) => {
    if (!e.target.classList.contains("uval")) return;
    const uv = userVals(), v = e.target.value.trim();
    if (v) uv[e.target.dataset.ref] = v; else delete uv[e.target.dataset.ref];
    LS.set("sr_vals:" + S.key, uv); renderParts();
  });
  $("tParts").addEventListener("click", (e) => {
    if (e.target.tagName === "INPUT") return;
    const tr = e.target.closest("tr[data-ref]"); if (!tr) return;
    S.sel = tr.dataset.ref; S.selNet = null; renderParts();
    if (window.PWBridge) PWBridge.select("part", S.sel);
    const p = S.res.parts.find((x) => x.ref === S.sel);
    if (p && p.at && p.at.length) {
      // zoom in far enough to read the label
      const pg = S.pages[p.at[0].page - 1], box = $("pv");
      const want = 14 / Math.max(1, p.at[0].h, p.at[0].w < p.at[0].h ? p.at[0].w : 0);
      const fit = Math.min((box.clientWidth - 16) / pg.w, (box.clientHeight - 16) / pg.h);
      if (!S.pv.zoom || S.pv.zoom < want) { S.pv.zoom = Math.max(fit, Math.min(want, 8)); S.pv.auto = false; }
      showPage(p.at[0].page, p);
    }
  });
  $("tUnk").addEventListener("change", (e) => {
    const t = e.target;
    if (!t.classList.contains("ulab") && !t.classList.contains("uall")) return;
    const tr = t.closest("tr"), lab = tr.querySelector(".ulab"), all = tr.querySelector(".uall");
    const label = lab.dataset.l, m = lab.value.trim();
    if (all.checked && m) {
      const pre = userPrefixes(); pre[label.replace(/\d.*$/, "")] = m; LS.set("sr_prefixes", pre);
    } else {
      const un = userUnk(); if (m) un[label] = m; else delete un[label]; LS.set("sr_unk:" + S.key, un);
    }
    if (m) parseAndShow();
  });
  $("bCsv").onclick = () => {
    const uv = userVals();
    const rows = [["ref", "what_it_is", "value", "details", "pages", "how_read", "ocr_confidence"]];
    for (const p of S.res.parts) rows.push([p.ref, p.meaning, p.value === "unknown" && uv[p.ref] ? uv[p.ref] + " (typed)" : p.value, p.detail || "", (p.pages || []).join(" "), p.howLabel, p.conf == null ? "" : p.conf]);
    rows.push([]); rows.push(["rail_or_ground", "kind", "voltage_in_name", "count", "pages", "how_read"]);
    for (const r of S.res.rails) rows.push([r.name, r.kind === "gnd" ? "ground" : "rail", r.voltage == null ? "" : r.voltage, r.count, r.pages.join(" "), r.howLabel]);
    if (S.conn && S.conn.done) {
      rows.push([]); rows.push(["net_names", "parts_and_pins", "page", "evidence"]);
      for (const r of S.conn.rows) rows.push([r.names.join(" / "), r.members.join(" "), r.page, r.status + (r.byName ? " (joined by name)" : "")]);
    }
    const csv = rows.map((r) => r.map((c) => { c = String(c == null ? "" : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(",")).join("\n");
    download(S.name.replace(/\.[^.]+$/, "") + "_parts.csv", "text/csv", "﻿" + csv);
  };
  $("bJson").onclick = () => {
    const out = { tool: "Shubietah Schematic Reader", version: VERSION, file: S.name, pages: S.pages, parts: S.res.parts, rails: S.res.rails, unknown: S.res.unknown, userValues: userVals(), userLabels: userUnk(), userPrefixes: userPrefixes(), stats: S.res.stats };
    if (S.conn && S.conn.done) out.nets = { note: "Read from drawn wires: inferred, not verified.", pages: S.conn.pages.map((p) => ({ page: p.n, skipped: p.skipped || null, stats: p.out ? p.out.stats : null })), list: S.conn.rows.map((r) => ({ page: r.page, names: r.names, members: r.members, evidence: r.status, joinedByName: r.byName })) };
    download(S.name.replace(/\.[^.]+$/, "") + "_schematic.json", "application/json", JSON.stringify(out, null, 1));
  };
  function download(name, type, text) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- nets (PCB Workbench M1: wires read from the PDF drawing) ----------
  // Runs only when the Nets tab is opened, page by page, on PDF pages that have a text layer.
  // Every connection found this way is "inferred" (never "verified").
  let netWorker = null, netJob = 0;
  function stopNets() { if (netWorker) { netWorker.terminate(); netWorker = null; } }
  function runInWorker(msg) {
    if (!netWorker) netWorker = new Worker(new URL("pcb-workbench/pw-connect-worker.js", location.href));
    const id = ++netJob, w = netWorker;
    return new Promise((ok, bad) => {
      const done = (e) => { if (!e.data || e.data.id !== id) return; w.removeEventListener("message", done); w.removeEventListener("error", fail); e.data.ok ? ok(e.data) : bad(new Error(e.data.error)); };
      const fail = (e) => { w.removeEventListener("message", done); w.removeEventListener("error", fail); bad(new Error(e.message || "worker failed")); };
      w.addEventListener("message", done); w.addEventListener("error", fail);
      msg.id = id; w.postMessage(msg);
    });
  }
  async function readNets() {
    if (S.conn || !S.res) return;
    const key = S.key, conn = S.conn = { pages: [], rows: [], done: false };
    if (!S.doc || typeof Worker === "undefined") { conn.done = true; $("netNote").textContent = t("netsOnlyPdf"); $("nNets").textContent = "0"; renderNets(); return; }
    const valueWords = [...new Set(S.res.parts.map((p) => p.valueRaw).filter(Boolean))];
    const OPS = Object.assign({}, pdfjsLib.OPS);
    S.cancel = () => { stopNets(); conn.cancelled = true; };
    try {
      for (const pg of S.pages) {
        if (S.key !== key || conn.cancelled) break; // another file was opened or the user pressed Stop
        prog(t("following", pg.n, S.pages.length), pg.n / S.pages.length, true);
        if (pg.how !== "text") { conn.pages.push({ n: pg.n, skipped: "ocr" }); continue; }
        const page = await S.doc.getPage(pg.n), vp = page.getViewport({ scale: 1 });
        const ol = await page.getOperatorList();
        const items = S.items.filter((i) => i.page === pg.n), refs = [];
        for (const p of S.res.parts) for (const a of p.at || []) if (a.page === pg.n) refs.push({ ref: p.ref, x: a.x, y: a.y, w: a.w, h: a.h });
        let out;
        try { out = await runInWorker({ fnArray: ol.fnArray, argsArray: ol.argsArray, OPS, vt: vp.transform, width: vp.width, height: vp.height, items, refs, valueWords }); }
        catch (e) { if (conn.cancelled) break; throw e; }
        if (out.page.kind !== "vector") { conn.pages.push({ n: pg.n, skipped: out.page.kind, reason: out.page.reason }); continue; }
        conn.pages.push({ n: pg.n, out, truncated: out.truncated });
        for (const N of out.nets) {
          const seen = new Set(), members = [];
          for (const c of N.contacts) { if (!c.ref) continue; const k = c.ref + (c.pin ? "." + c.pin : ""); if (!seen.has(k)) { seen.add(k); members.push(k); } }
          if (!members.length && !N.names.length) continue;
          if (!N.names.length && members.length < 2) continue; // a lone pin on an unnamed wire says nothing
          conn.rows.push({ page: pg.n, id: N.id, names: N.names, members, status: N.conflict ? "conflict" : "inferred", byName: N.joinedByName });
        }
      }
    } catch (e) { console.error(e); conn.error = String(e && e.message || e); }
    S.cancel = null;
    if (S.key !== key) return;
    progDone(); conn.done = true;
    conn.rows.sort((a, b) => (b.names.length ? 1 : 0) - (a.names.length ? 1 : 0) || b.members.length - a.members.length || a.page - b.page);
    const skipped = conn.pages.filter((p) => p.skipped), cut = conn.pages.filter((p) => p.truncated);
    renderNetNote();
    $("nNets").textContent = conn.rows.length;
    renderNets();
    sendSummary();
  }
  const skipText = (k) => t(k === "ocr" ? "skipOcr" : "skip_" + String(k).replace("-", ""));
  function renderNetNote() {
    const conn = S.conn; if (!conn || !conn.done || !conn.pages) return;
    const skipped = conn.pages.filter((p) => p.skipped), cut = conn.pages.filter((p) => p.truncated);
    $("netNote").innerHTML = esc(t("netsSummary", conn.rows.length, conn.pages.length - skipped.length)) +
      (conn.cancelled ? " " + esc(t("stoppedByYou", conn.pages.length, S.pages.length)) + ' <button id="netResume">' + esc(t("readAgain")) + "</button>" : "") +
      (skipped.length ? " " + esc(t("notRead") + skipped.map((p) => t("pageN", p.n) + " (" + skipText(p.skipped) + ")").join("; ")) : "") +
      (cut.length ? " " + esc(t("bigPage", cut.map((p) => p.n).join(", "))) : "") +
      (conn.error ? ' <span style="color:var(--fail)">' + esc(t("stoppedErr") + conn.error) + "</span>" : "");
    const rb = $("netResume"); if (rb) rb.onclick = () => { S.conn = null; readNets(); };
  }
  function renderNets() {
    if (!S.conn || !S.conn.done) return;
    renderNetNote();
    const q = $("flt").value.trim().toLowerCase();
    const list = S.conn.rows.filter((r) => !q || (r.names.join(" ") + " " + r.members.join(" ")).toLowerCase().includes(q));
    const shown = list.slice(0, 500);
    $("tNets").innerHTML = shown.map((r, i) => {
      const sel = S.selNet && S.selNet.page === r.page && S.selNet.id === r.id;
      const nm = r.names.length ? r.names.map((n) => '<span class="mono ' + (SRParse.railKind(n) === "gnd" ? "gnd" : SRParse.railKind(n) === "rail" ? "rail" : "") + '">' + esc(n) + "</span>").join(" / ") : '<span class="unk">' + esc(t("noName")) + "</span>";
      return '<tr data-np="' + r.page + '" data-ni="' + r.id + '"' + (sel ? ' class="sel"' : "") + "><td>" + nm + '</td><td class="mono" style="font-size:12px">' + esc(r.members.join(", ") || "—") + "</td><td>" + r.page + "</td><td>" +
        (r.status === "conflict" ? '<span class="how ocr" title="' + esc(t("conflictTip")) + '">' + esc(t("conflict")) + "</span>" : '<span class="how mixed" title="' + esc(t("inferredTip")) + '">' + esc(t("inferred")) + "</span>") +
        (r.byName ? ' <span class="dim" style="font-size:11px" title="' + esc(t("byNameTip")) + '">' + esc(t("byName")) + "</span>" : "") + "</td></tr>";
    }).join("") + (list.length > shown.length ? '<tr><td colspan="4" class="dim">' + esc(t("more", list.length - shown.length)) + "</td></tr>" : "") ||
      '<tr><td colspan="4" class="dim">' + esc(S.conn.rows.length ? t("nothing") : t("noNets")) + "</td></tr>";
  }
  $("tNets").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-np]"); if (!tr) return;
    S.selNet = { page: +tr.dataset.np, id: +tr.dataset.ni }; S.sel = null;
    renderNets(); showPage(S.selNet.page);
    const row = S.conn.rows.find((r) => r.page === S.selNet.page && r.id === S.selNet.id);
    if (window.PWBridge && row) PWBridge.select("net", row.names[0] || "", { members: row.members });
  });
  function drawNet(n, z) {
    const ov = $("pvov"); ov.innerHTML = "";
    const pg = S.pages[n - 1]; ov.setAttribute("viewBox", "0 0 " + pg.w + " " + pg.h); ov.setAttribute("preserveAspectRatio", "none");
    if (!S.selNet || S.selNet.page !== n || !S.conn) return null;
    const pr = S.conn.pages.find((p) => p.n === n && p.out); if (!pr) return null;
    const N = pr.out.nets[S.selNet.id]; if (!N) return null;
    const W = pr.out.wires; let svg = "";
    for (const i of N.segs) { const w = W[i]; svg += '<line class="netw" x1="' + w[0] + '" y1="' + w[1] + '" x2="' + w[2] + '" y2="' + w[3] + '"/>'; }
    for (const c of N.contacts) svg += '<circle class="netc" cx="' + c.x + '" cy="' + c.y + '" r="' + (3 / z) + '"/>';
    for (const l of N.labels) svg += '<rect class="netl" x="' + l.x + '" y="' + l.y + '" width="' + l.w + '" height="' + l.h + '"/>';
    ov.innerHTML = svg;
    return N.bbox;
  }

  // ---------- deep-link hint: #find=NET or #part=REF (e.g. from /troubleshoot) ----------
  // Only says what to look for once the user's own file is open; nothing is loaded or sent.
  function readHint() {
    const h = new Map(); // not URLSearchParams: "+" in rail names (+3V3) must stay "+"
    for (const kv of String(location.hash || "").replace(/^#/, "").split("&")) { const i = kv.indexOf("="); if (i > 0) { try { h.set(kv.slice(0, i), decodeURIComponent(kv.slice(i + 1))); } catch (e) {} } }
    const part = (h.get("part") || "").trim().slice(0, 64), find = (h.get("find") || "").trim().slice(0, 64);
    const ok = (v) => /^[\w+\-./#()\[\]:]+$/.test(v);
    return { part: ok(part) ? part : "", find: ok(find) ? find : "" };
  }
  function applyHint() {
    const h = readHint(), v = h.part || h.find; if (!v) return;
    showName(v);
  }
  // select a part, a named net, a rail or a ground by its exact name (case ignored); else filter by it
  function showName(v, kind) {
    $("flt").value = v;
    if (!S.res) return false;
    const V = v.toUpperCase();
    if (kind === "net" && S.conn && S.conn.done) {
      const r = S.conn.rows.find((x) => x.names.some((n) => n.toUpperCase() === V));
      if (r) {
        $("flt").value = "";
        const b = document.querySelector('#tabs [data-t="nets"]'); if (b) b.click();
        renderNets();
        const tr = $("tNets").querySelector('tr[data-np="' + r.page + '"][data-ni="' + r.id + '"]'); if (tr) tr.click();
        return true;
      }
    }
    const p = kind === "net" ? null : S.res.parts.find((x) => x.ref.toUpperCase() === V);
    const tab = p ? "parts" : S.res.rails.some((r) => r.name.toUpperCase() === v.toUpperCase()) ? (S.res.rails.find((r) => r.name.toUpperCase() === v.toUpperCase()).kind === "gnd" ? "gnd" : "rails") : "nets";
    renderAll(); renderNets();
    const b = document.querySelector('#tabs [data-t="' + tab + '"]'); if (b) b.click();
    if (p) { const tr = $("tParts").querySelector('tr[data-ref="' + CSS.escape(p.ref) + '"]'); if (tr) tr.click(); }
    return !!p || S.res.rails.some((r) => r.name.toUpperCase() === V);
  }

  // ---------- PCB Workbench: side by side with the board (only inside /pcb-workbench) ----------
  function sendSummary() {
    if (!window.PWBridge || !PWBridge.embedded || !S.res) return;
    PWBridge.summary({
      file: S.name, parts: S.res.parts.filter((p) => !p.user).map((p) => p.ref),
      rails: S.res.rails.map((r) => r.name),
      nets: S.conn && S.conn.done ? S.conn.rows.map((r) => ({ page: r.page, names: r.names, members: r.members, status: r.status })) : null,
    });
  }
  if (window.PWBridge) PWBridge.init("schematic", {
    probe: (kind, name) => {
      if (kind === "pin") { const i = name.lastIndexOf("."); name = i > 0 ? name.slice(0, i) : name; kind = "part"; }
      showName(name, kind);
    },
    cmd: (c) => { if (c === "readNets" && S.res) { const b = document.querySelector('#tabs [data-t="nets"]'); if (b) b.click(); } },
    look: (lang, light) => {
      if (I.lang !== lang) $("bLang").click();
      if (document.body.classList.contains("light") !== light) $("bTheme").click();
    },
  });
  window.addEventListener("hashchange", applyHint);
  applyHint();

  // ---------- preview ----------
  let renderTask = null;
  async function showPage(n, part) {
    if (!S.pages.length) return;
    n = Math.max(1, Math.min(S.pages.length, n));
    const changed = n !== S.pv.page || !$("pvin").dataset.ready;
    S.pv.page = n;
    $("pvPg").textContent = t("pageOf", n, S.pages.length) + (S.pages[n - 1].how === "ocr" ? t("ocrTag") : "");
    $("pvEmpty").style.display = "none"; $("pvin").style.display = "block";
    const pg = S.pages[n - 1], box = $("pv");
    const fit = Math.min((box.clientWidth - 16) / pg.w, (box.clientHeight - 16) / pg.h) || 1;
    if (!S.pv.zoom) { S.pv.zoom = fit; S.pv.auto = true; }
    const z = S.pv.zoom;
    const inner = $("pvin");
    inner.style.width = pg.w * z + "px"; inner.style.height = pg.h * z + "px";
    if (changed || inner.dataset.z !== String(z)) {
      inner.dataset.z = String(z); inner.dataset.ready = "1";
      const c = $("pvc"), dpr = Math.min(2, window.devicePixelRatio || 1);
      const cap = 16e6 / (pg.w * pg.h * dpr * dpr);  // stay under phone canvas limits
      const sc = Math.min(z * dpr, Math.sqrt(cap));
      c.width = Math.round(pg.w * sc); c.height = Math.round(pg.h * sc);
      const ctx = c.getContext("2d");
      if (S.doc) {
        if (renderTask) try { renderTask.cancel(); } catch (e) {}
        const page = await S.doc.getPage(n);
        renderTask = page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: sc }) });
        try { await renderTask.promise; } catch (e) { /* replaced by a newer render */ }
      } else if (S.img) { ctx.drawImage(S.img, 0, 0, c.width, c.height); }
    }
    inner.querySelectorAll(".hl").forEach((h) => h.remove());
    const nb = drawNet(n, z);
    if (nb && !part && isFinite(nb[0])) box.scrollTo({ left: ((nb[0] + nb[2]) / 2) * z + inner.offsetLeft - box.clientWidth / 2, top: ((nb[1] + nb[3]) / 2) * z + inner.offsetTop - box.clientHeight / 2, behavior: "smooth" });
    if (part && part.at) {
      let first = null;
      for (const a of part.at) if (a.page === n) {
        const d = document.createElement("div"); d.className = "hl cur";
        const pad = 3;
        d.style.left = a.x * z - pad + "px"; d.style.top = a.y * z - pad + "px"; d.style.width = a.w * z + 2 * pad + "px"; d.style.height = a.h * z + 2 * pad + "px";
        inner.appendChild(d); if (!first) first = d;
      }
      if (first) box.scrollTo({ left: first.offsetLeft - box.clientWidth / 2, top: first.offsetTop - box.clientHeight / 2, behavior: "smooth" });
    }
  }
  const curPart = () => S.sel && S.res ? S.res.parts.find((x) => x.ref === S.sel) : null;
  $("pvPrev").onclick = () => showPage(S.pv.page - 1, curPart());
  $("pvNext").onclick = () => showPage(S.pv.page + 1, curPart());
  $("pvIn").onclick = () => { S.pv.zoom = (S.pv.zoom || 1) * 1.5; S.pv.auto = false; showPage(S.pv.page, curPart()); };
  $("pvOut").onclick = () => { S.pv.zoom = (S.pv.zoom || 1) / 1.5; S.pv.auto = false; showPage(S.pv.page, curPart()); };
  $("pvFit").onclick = () => { S.pv.zoom = 0; showPage(S.pv.page, curPart()); };
  // a fitted page stays fitted when the view changes size (e.g. "Larger" in the Workbench)
  let fitT = 0;
  window.addEventListener("resize", () => { clearTimeout(fitT); fitT = setTimeout(() => { if (S.pv.auto && S.pages.length) { S.pv.zoom = 0; showPage(S.pv.page, null); } }, 150); });
  // hand tool: drag the page with the mouse (touch already scrolls natively)
  (function () {
    const box = $("pv"); let drag = null;
    box.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.pointerType === "touch" || $("pvin").style.display !== "block") return;
      const r = box.getBoundingClientRect();
      if (e.clientX - r.left >= box.clientWidth || e.clientY - r.top >= box.clientHeight) return;  // on a scrollbar
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop };
      try { box.setPointerCapture(e.pointerId); } catch (err) {}
      box.classList.add("drag"); e.preventDefault();
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      box.scrollLeft = drag.l - (e.clientX - drag.x); box.scrollTop = drag.t - (e.clientY - drag.y);
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) { drag = null; box.classList.remove("drag"); } };
    box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end); box.addEventListener("lostpointercapture", end);
  })();

  // for automated checks
  window.SRApp = { state: S, version: VERSION, openFile, readNets, stop: () => S.cancel && S.cancel() };
})();
