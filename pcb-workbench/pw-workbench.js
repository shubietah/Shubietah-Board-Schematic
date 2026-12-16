/* PCB Workbench page (/pcb-workbench): Schematic Reader and Boardview side by side, linked.
 * Each pane is the normal page in an iframe ("?embed=1"); they talk through pw-bridge.js (same origin only).
 * Cross-probe uses exact references and exact net names; anything not found is said so, never guessed. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = {
    en: {
      brand: "PCB Workbench", beta: "BETA", betaTip: "Early version. Check every result against the drawing and the board.",
      schematic: "Schematic", board: "Board", notOpen: "not open", check: "Check", link: "Link", linkTip: "Click a part or net in one pane to find it in the other",
      langBtn: "العربية", theme: "Light / dark", about: "About", introOk: "Start",
      hint: "Open a schematic PDF in the Schematic pane and its board file in the Board pane. Files stay on your computer.",
      capSchT: "Schematic Reader", capSch: "Your schematic PDF. Left: parts, rails and nets read from it. Right: the page; drag it to move, + / − to zoom.",
      capBoardT: "Boardview", capBoard: "Your board file (.brd, .bvr, .kicad_pcb and more). Click a part or pin to find it in the schematic.",
      larger: "⤢ Larger", both: "⤡ Show both",
      netNote: "Schematic nets are read from the drawn wires, so they are inferred, not verified. Board nets come from the board file. A net is checked only through pins whose reference and pin number both exist on the board.",
      showDiff: "Differs", showAll: "All", csv: "Export CSV",
      thStatus: "Check", thSch: "Schematic net (inferred)", thBoard: "Board net (file)", thPins: "Pins compared", thPage: "Page",
      cmpWait: "Open both files to compare them.",
      readWires: "Read schematic wires", needWires: "The schematic wires have not been read yet.",
      matched: (m, s, b) => `${m} of ${s} schematic parts found on the board (board has ${b})`,
      matchChip: (m, s) => `matched ${m}/${s}`,
      schOnly: "Only in schematic", boardOnly: "Only on board", dupBoard: "Repeated on board",
      revWarn: (p) => `Only ${p}% of the parts match. These may be different boards or revisions, so linking is paused.`,
      revGo: "Link anyway", revOk: "You chose to link these files.",
      agrees: "agrees", differs: "differs", unchecked: "not checked", nameDiff: "name differs",
      sumNets: (a, d, u) => `${a} agree · ${d} differ · ${u} not checked`,
      noRows: "Nothing to show.", noName: "(no name)", noNet: "(no net)",
      fromSch: "Schematic", fromBoard: "Board",
      found: (src, what, name) => `${src}: ${what} ${name} shown in the other pane.`,
      notOnBoard: (n) => `${n} is not on the board file (exact reference).`,
      notInSch: (n) => `${n} was not found in the schematic reading.`,
      viaPins: (n, m) => `Unnamed schematic net: its pins land on board net ${n} (through ${m}). Inferred.`,
      noLink: "Unnamed schematic net and none of its pins are on the board.",
      part: "part", net: "net", pin: "pin", paused: "Linking is off.",
      tabSch: "Schematic", tabBoard: "Board",
      sample: "Load sample", sampleTip: "Open a free sample: a schematic and its matching board file",
      sampleBusy: "Opening the sample…", sampleFail: "The sample could not be opened.",
      sampleOk: "Sample open: OLIMEX ESP32-PoE Rev C, schematic and KiCad board (Apache-2.0, © OLIMEX Ltd.).", sampleLic: "Licence and source",
    },
    ar: {
      brand: "منضدة PCB", beta: "تجريبي", betaTip: "نسخة أولى. طابق كل نتيجة مع المخطط والبوردة.",
      schematic: "المخطط", board: "البوردة", notOpen: "غير مفتوح", check: "فحص", link: "ربط", linkTip: "اضغط قطعة أو خطًا في جهة لتجده في الجهة الأخرى",
      langBtn: "English", theme: "فاتح / داكن", about: "حول", introOk: "ابدأ",
      hint: "افتح ملف المخطط PDF في جهة المخطط وملف البوردة في جهة البوردة. الملفات تبقى على جهازك.",
      capSchT: "قارئ المخططات", capSch: "ملف المخطط PDF. يسارًا: القطع وخطوط التغذية والخطوط المقروءة منه. يمينًا: الصفحة؛ اسحبها لتحريكها، و + / − للتكبير.",
      capBoardT: "عارض البوردة", capBoard: "ملف البوردة (‎.brd و ‎.bvr و ‎.kicad_pcb وغيرها). اضغط قطعة أو رجلًا لتجدها في المخطط.",
      larger: "⤢ تكبير", both: "⤡ عرض الاثنين",
      netNote: "خطوط المخطط مقروءة من الأسلاك المرسومة، لذلك هي استنتاج وليست مؤكدة. خطوط البوردة من ملف البوردة. يُفحص الخط فقط عبر الأرجل التي يوجد رمز قطعتها ورقم رجلها في ملف البوردة.",
      showDiff: "مختلف", showAll: "الكل", csv: "تصدير CSV",
      thStatus: "الفحص", thSch: "خط المخطط (استنتاج)", thBoard: "خط البوردة (من الملف)", thPins: "الأرجل المقارنة", thPage: "الصفحة",
      cmpWait: "افتح الملفين لمقارنتهما.",
      readWires: "اقرأ أسلاك المخطط", needWires: "لم تُقرأ أسلاك المخطط بعد.",
      matched: (m, s, b) => `${m} من ${s} قطعة في المخطط موجودة في البوردة (في البوردة ${b})`,
      matchChip: (m, s) => `متطابق ${m}/${s}`,
      schOnly: "في المخطط فقط", boardOnly: "في البوردة فقط", dupBoard: "مكرر في البوردة",
      revWarn: (p) => `فقط ${p}% من القطع متطابقة. قد تكون بوردات أو إصدارات مختلفة، لذلك أُوقف الربط.`,
      revGo: "اربط رغم ذلك", revOk: "اخترت ربط هذين الملفين.",
      agrees: "متطابق", differs: "مختلف", unchecked: "لم يُفحص", nameDiff: "الاسم مختلف",
      sumNets: (a, d, u) => `${a} متطابق · ${d} مختلف · ${u} لم يُفحص`,
      noRows: "لا شيء للعرض.", noName: "(بدون اسم)", noNet: "(بدون خط)",
      fromSch: "المخطط", fromBoard: "البوردة",
      found: (src, what, name) => `${src}: عُرض ${what} ${name} في الجهة الأخرى.`,
      notOnBoard: (n) => `${n} غير موجود في ملف البوردة (رمز مطابق تمامًا).`,
      notInSch: (n) => `${n} لم يوجد في قراءة المخطط.`,
      viaPins: (n, m) => `خط بدون اسم في المخطط: أرجله تقع على خط البوردة ${n} (عبر ${m}). استنتاج.`,
      noLink: "خط بدون اسم في المخطط ولا توجد أي من أرجله في البوردة.",
      part: "القطعة", net: "الخط", pin: "الرجل", paused: "الربط متوقف.",
      tabSch: "المخطط", tabBoard: "البوردة",
      sample: "افتح مثالًا", sampleTip: "افتح مثالًا مجانيًا: مخطط وملف البوردة المطابق له",
      sampleBusy: "جارٍ فتح المثال…", sampleFail: "تعذّر فتح المثال.",
      sampleOk: "المثال مفتوح: OLIMEX ESP32-PoE الإصدار C، المخطط وبوردة KiCad (رخصة Apache-2.0، ‏© OLIMEX Ltd.).", sampleLic: "الرخصة والمصدر",
    },
  };
  let lang = "en", light = false;
  try { lang = localStorage.getItem("kb_lang") === "ar" ? "ar" : "en"; light = localStorage.getItem("kbtheme") === "light"; } catch (e) { /* private mode */ }
  const t = (k, ...a) => { const v = (T[lang] && T[lang][k] != null ? T[lang] : T.en)[k]; return typeof v === "function" ? v(...a) : v; };
  const mono = (s) => '<bdi class="mono">' + esc(s) + "</bdi>"; // keeps +3V3 as +3V3 in Arabic

  const S = { sch: null, board: null, link: true, revOk: false, cmp: null, show: "differs", sent: null, idx: null };
  const frames = { schematic: $("fSch"), board: $("fBoard") };

  function applyLang() {
    document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((e) => { e.textContent = t(e.dataset.i18n); });
    document.querySelectorAll("[data-i18n-title]").forEach((e) => { e.title = t(e.dataset.i18nTitle); });
    if (typeof maxLabel === "function") try { maxLabel(); } catch (e) { /* before the buttons are wired */ }
    document.body.classList.toggle("light", light);
    for (const k in frames) look(frames[k]);
    renderChips(); renderCheck();
  }
  // about / start dialog: shown once on the first visit, then from the About button
  const dlg = $("intro");
  function openIntro() {
    if (!dlg || typeof dlg.showModal !== "function" || dlg.open) return;
    dlg.showModal();
    try { localStorage.setItem("pw_intro_seen", "1"); } catch (e) { /* private mode */ } // shown once: set now, not on close (a reload can come first)
  }
  if (dlg) {
    $("bIntro").onclick = openIntro;
    $("bIntroOk").onclick = () => dlg.close();
    dlg.addEventListener("keydown", (e) => { if (e.key === "Escape" && dlg.open) { e.preventDefault(); dlg.close(); } }); // some browsers ignore Esc on a dialog opened without a click
    let seen = false; try { seen = localStorage.getItem("pw_intro_seen") === "1"; } catch (e) { /* private mode */ }
    if (!seen && !/[?&]nointro\b/.test(location.search)) setTimeout(openIntro, 0);
  }
  function look(f) { try { f.contentWindow.postMessage({ pw: 1, type: "look", lang, light }, location.origin); } catch (e) { /* not loaded */ } }
  function send(to, m) { m.pw = 1; try { frames[to].contentWindow.postMessage(m, location.origin); } catch (e) { /* not loaded */ } }
  function say(html, warn) { const m = $("msg"); m.innerHTML = html; m.classList.toggle("warn", !!warn); }

  // ---------- messages from the panes ----------
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin) return;
    const src = e.source === frames.schematic.contentWindow ? "schematic" : e.source === frames.board.contentWindow ? "board" : null;
    const m = e.data; if (!src || !m || m.pw !== 1 || m.src !== src) return;
    if (m.type === "hello") { look(e.source); return; }
    if (m.type === "board") {
      if (src === "schematic") S.sch = m.summary; else { S.board = m.summary; S.idx = null; }
      S.revOk = false; compute(); renderChips(); renderCheck(); return;
    }
    if (m.type === "select") probe(src, m);
  });

  function blocked() { return S.sch && S.board && S.cmp && S.cmp.parts.ratio < 0.6 && S.cmp.parts.schCount >= 5 && S.cmp.parts.boardCount >= 5 && !S.revOk; }

  // a translated sentence with names kept as left-to-right code (plain strings in {txt:...} stay text)
  function fmt(key, ...args) {
    const ph = args.map((_, i) => "\u0001" + i + "\u0002");
    let h = esc(t(key, ...ph));
    args.forEach((a, i) => { h = h.replace(ph[i], a && a.txt != null ? esc(a.txt) : mono(a)); });
    return h;
  }
  function probe(src, m) {
    if (!S.link) return;
    // the other pane echoing what we just sent it: ignore (second guard after the bridge's own)
    if (S.sent && S.sent.to === src && S.sent.name === m.name && Date.now() - S.sent.at < 800) return;
    if (blocked()) { say(esc(t("paused")) + " " + esc(t("revWarn", Math.round(S.cmp.parts.ratio * 100))), true); openDrawer(true); return; }
    const to = src === "schematic" ? "board" : "schematic", from = { txt: t(src === "schematic" ? "fromSch" : "fromBoard") };
    let kind = m.kind, name = m.name;
    if (src === "schematic" && kind === "part" && S.board && !S.board.parts.some((p) => p.toUpperCase() === name.toUpperCase())) { say(fmt("notOnBoard", name), true); return; }
    if (src === "schematic" && kind === "net") {
      const bn = S.board ? PWCompare.boardNetFor(m.members || [], S.board.pins, idx()) : null;
      const onBoard = name && S.board && S.board.pins.some((p) => p[2].toUpperCase() === name.toUpperCase());
      if (!name || (S.board && !onBoard)) {
        if (!bn) { say(name ? fmt("notOnBoard", name) : esc(t("noLink")), true); return; }
        say(fmt("viaPins", bn, { txt: (m.members || []).slice(0, 3).join(", ") }));
        S.sent = { to, name: bn, at: Date.now() }; send(to, { type: "probe", kind: "net", name: bn }); return;
      }
    }
    if (src === "board" && kind === "pin") { kind = "part"; name = m.ref || name.split(".")[0]; }
    if (src === "board" && kind === "part" && S.sch && !S.sch.parts.some((p) => p.toUpperCase() === name.toUpperCase())) say(fmt("notInSch", name), true);
    else say(fmt("found", from, { txt: t(kind) }, name));
    S.sent = { to, name, at: Date.now() };
    send(to, { type: "probe", kind, name });
  }
  const idx = () => S.idx || (S.idx = S.board ? PWCompare.pinIndex(S.board.pins) : new Map());

  // ---------- compare ----------
  function compute() {
    S.cmp = null; if (!S.sch || !S.board) return;
    S.cmp = { parts: PWCompare.matchParts(S.sch.parts, S.board.parts), nets: S.sch.nets ? PWCompare.compareNets(S.sch.nets, S.board.pins) : null };
  }
  function renderChips() {
    const chip = (el, label, s, extra) => { el.innerHTML = esc(t(label)) + ": " + (s ? "<b>" + esc(s.file || "") + "</b>" + (extra || "") : '<span class="dim">' + esc(t("notOpen")) + "</span>"); el.title = s ? s.file || "" : ""; };
    chip($("cSch"), "schematic", S.sch); chip($("cBoard"), "board", S.board, S.board ? ' <span class="dim">' + esc(S.board.format || "") + "</span>" : "");
    const c = $("cMatch");
    if (S.cmp) { c.hidden = false; c.textContent = t("matchChip", S.cmp.parts.matched.length, S.cmp.parts.schCount); c.className = "chip " + (blocked() ? "warn" : "ok"); }
    else c.hidden = true;
  }
  function renderCheck() {
    const P = S.cmp && S.cmp.parts;
    $("warnRev").innerHTML = blocked() ? '<div class="warnbox" role="alert"><span>⚠ ' + esc(t("revWarn", Math.round(P.ratio * 100))) + '</span><button id="bRev">' + esc(t("revGo")) + "</button></div>" : S.revOk ? '<div class="note">' + esc(t("revOk")) + "</div>" : "";
    const br = $("bRev"); if (br) br.onclick = () => { S.revOk = true; renderChips(); renderCheck(); say(esc(t("revOk"))); };
    if (!P) { $("sumParts").innerHTML = ""; $("sumNets").innerHTML = ""; $("tCmp").innerHTML = '<tr><td colspan="5" class="dim">' + esc(t("cmpWait")) + "</td></tr>"; return; }
    const list = (label, a) => a.length ? '<details><summary class="chip">' + esc(t(label)) + " · " + a.length + "</summary><div class=\"note\">" + a.slice(0, 400).map(mono).join(", ") + (a.length > 400 ? " …" : "") + "</div></details>" : "";
    $("sumParts").innerHTML = '<span class="chip">' + esc(t("matched", P.matched.length, P.schCount, P.boardCount)) + "</span>" + list("schOnly", P.schOnly) + list("boardOnly", P.boardOnly) + list("dupBoard", P.duplicatesOnBoard);
    const N = S.cmp.nets;
    if (!N) {
      $("sumNets").innerHTML = '<span class="dim">' + esc(t("needWires")) + '</span> <button id="bWires">' + esc(t("readWires")) + "</button>";
      $("bWires").onclick = () => send("schematic", { type: "cmd", cmd: "readNets" });
      $("tCmp").innerHTML = ""; return;
    }
    const tt = N.totals;
    $("sumNets").innerHTML = '<span class="chip">' + esc(t("sumNets", tt.agrees, tt.differs, tt.unchecked)) + "</span>";
    const rows = N.rows.map((r, i) => [r, i]).filter(([r]) => S.show === "all" || r.status === "differs" || r.nameCheck === "different");
    $("tCmp").innerHTML = rows.slice(0, 600).map(([r, i]) =>
      '<tr data-i="' + i + '"><td><span class="st ' + r.status + '">' + (r.status === "agrees" ? "✓ " : r.status === "differs" ? "✗ " : "? ") + esc(t(r.status)) + "</span>" + (r.nameCheck === "different" ? ' <span class="st">' + esc(t("nameDiff")) + "</span>" : "") + "</td>" +
      "<td>" + (r.names.length ? r.names.map(mono).join(" / ") : '<span class="dim">' + esc(t("noName")) + "</span>") + ' <span class="st inf">' + esc(r.schStatus) + "</span></td>" +
      "<td>" + (r.boardNets.length ? r.boardNets.map((n) => n ? mono(n) : esc(t("noNet"))).join(" / ") : "—") + "</td>" +
      '<td class="mono" style="font-size:12px">' + r.found.map((f) => esc(f.member) + "→" + esc(f.net || "∅")).join(", ") + "</td><td>" + esc(r.page) + "</td></tr>").join("") ||
      '<tr><td colspan="5" class="dim">' + esc(t("noRows")) + "</td></tr>";
  }
  $("tCmp").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-i]"); if (!tr || !S.cmp || !S.cmp.nets) return;
    const r = S.cmp.nets.rows[+tr.dataset.i];
    if (r.names[0]) { S.sent = { to: "schematic", name: r.names[0], at: Date.now() }; send("schematic", { type: "probe", kind: "net", name: r.names[0] }); }
    const bn = r.boardNets.find(Boolean); if (bn) { S.sent = { to: "board", name: bn, at: Date.now() }; send("board", { type: "probe", kind: "net", name: bn }); }
  });
  ["bShow", "bShowAll"].forEach((id) => { $(id).onclick = () => { S.show = $(id).dataset.v; $("bShow").classList.toggle("on", S.show === "differs"); $("bShowAll").classList.toggle("on", S.show === "all"); renderCheck(); }; });
  $("bCsv").onclick = () => {
    if (!S.cmp || !S.cmp.nets) return;
    const blob = new Blob(["﻿" + PWCompare.csv(S.cmp.nets)], { type: "text/csv" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "net-check.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  // ---------- header, drawer, panes ----------
  function openDrawer(open) { $("drawer").classList.toggle("closed", !open); $("bDrawer").setAttribute("aria-expanded", String(open)); }
  $("bDrawer").onclick = () => openDrawer($("drawer").classList.contains("closed"));
  $("bLink").onclick = () => { S.link = !S.link; $("bLink").classList.toggle("on", S.link); $("bLink").setAttribute("aria-pressed", String(S.link)); if (!S.link) say(esc(t("paused"))); };
  $("bLang").onclick = () => { lang = lang === "ar" ? "en" : "ar"; try { localStorage.setItem("kb_lang", lang); } catch (e) { /* ignore */ } applyLang(); };
  $("bTheme").onclick = () => { light = !light; try { localStorage.setItem("kbtheme", light ? "light" : "dark"); } catch (e) { /* ignore */ } applyLang(); };
  $("tabsM").onclick = (e) => {
    const b = e.target.closest("button[data-v]"); if (!b) return;
    document.querySelectorAll("#tabsM button").forEach((x) => x.classList.toggle("on", x === b));
    $("pSch").classList.toggle("act", b.dataset.v === "sch"); $("pBoard").classList.toggle("act", b.dataset.v === "board");
    document.body.classList.toggle("m-check", b.dataset.v === "check"); if (b.dataset.v === "check") openDrawer(true);
  };
  // "Larger": one pane takes the full width, the button again shows both (owner 12 Dec 2026)
  function maxLabel() { document.querySelectorAll(".bMax").forEach((b) => { const on = document.body.classList.contains("max-" + b.dataset.p); b.setAttribute("aria-pressed", String(on)); b.textContent = t(on ? "both" : "larger"); }); }
  document.querySelectorAll(".bMax").forEach((b) => (b.onclick = () => {
    const k = "max-" + b.dataset.p, on = !document.body.classList.contains(k);
    document.body.classList.remove("max-sch", "max-board"); if (on) document.body.classList.add(k);
    maxLabel();
  }));
  // draggable splitter (pointer + keyboard)
  (function () {
    const sp = $("split"), a = $("pSch"); let drag = false;
    const set = (frac) => { frac = Math.max(0.15, Math.min(0.85, frac)); a.style.flex = "0 0 " + (frac * 100).toFixed(1) + "%"; };
    sp.addEventListener("pointerdown", (e) => { drag = true; sp.classList.add("drag"); sp.setPointerCapture(e.pointerId); document.querySelectorAll("iframe").forEach((f) => (f.style.pointerEvents = "none")); });
    sp.addEventListener("pointermove", (e) => { if (!drag) return; const r = sp.parentElement.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; set(document.documentElement.dir === "rtl" ? 1 - x : x); });
    const end = () => { drag = false; sp.classList.remove("drag"); document.querySelectorAll("iframe").forEach((f) => (f.style.pointerEvents = "")); };
    sp.addEventListener("pointerup", end); sp.addEventListener("pointercancel", end);
    sp.addEventListener("keydown", (e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; const r = sp.parentElement.getBoundingClientRect(); const cur = a.getBoundingClientRect().width / r.width; set(cur + ((e.key === "ArrowRight") !== (document.documentElement.dir === "rtl") ? 0.05 : -0.05)); });
  })();
  // "Load sample" (owner 16 Dec 2026): an open-licence schematic + board pair, fed to each pane's own file input,
  // exactly as if the user had picked the files. Site only: the free app's export removes the button (no samples there).
  const SAMPLE = { dir: "pcb-workbench/samples/olimex-esp32-poe-rev-c/", sch: "ESP32-PoE_Rev_C.pdf", board: "ESP32-PoE_Rev_C.kicad_pcb", type: { sch: "application/pdf", board: "" } };
  const bS = $("bSample");
  if (bS && typeof DataTransfer !== "function") bS.hidden = true;  // very old browsers cannot hand files to an input
  else if (bS) {
    const input = (frame, sel) => new Promise((res, rej) => {
      let n = 0;
      (function poll() {
        let el = null; try { el = frame.contentDocument && frame.contentDocument.querySelector(sel); } catch (e) { /* not same origin */ }
        if (el && frame.contentWindow.document.readyState === "complete") return res(el);
        if (++n > 100) return rej(new Error("pane not ready")); setTimeout(poll, 100);
      })();
    });
    const give = (el, file) => { const dt = new DataTransfer(); dt.items.add(file); el.files = dt.files; el.dispatchEvent(new Event("change", { bubbles: true })); };
    const get = (k) => fetch(SAMPLE.dir + SAMPLE[k]).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => new File([b], SAMPLE[k], { type: SAMPLE.type[k] }));
    bS.onclick = () => {
      bS.disabled = true; say(esc(t("sampleBusy")));
      Promise.all([get("sch"), get("board"), input(frames.schematic, 'input[type="file"]#file'), input(frames.board, "#fBoard")])
        .then(([fs, fb, is, ib]) => { give(is, fs); give(ib, fb); say(esc(t("sampleOk")) + ' <a href="' + SAMPLE.dir + 'NOTICE.txt" target="_blank" rel="noopener">' + esc(t("sampleLic")) + "</a>"); })
        .catch(() => say(esc(t("sampleFail"))))
        .finally(() => { bS.disabled = false; });
    };
    // /pcb-workbench?demo opens the sample straight away ("Try the demo" on the site's schematic tools page)
    if (/(^|[?&])demo(=|&|$)/.test(location.search.slice(1))) bS.click();
  }
  for (const k in frames) frames[k].addEventListener("load", () => look(frames[k]));
  applyLang();
  window.PWWorkbench = { state: S }; // for automated checks
})();
