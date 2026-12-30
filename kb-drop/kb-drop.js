/* kb-drop.js: drag-and-drop for every "Choose file" box on shubietah.com.
   Drop a file onto the box around any <input type="file"> and it is put into that
   input exactly as if it had been chosen with the picker (the input's own change
   handler runs). Nothing is uploaded: the file stays in the browser like before.

   - Works for inputs that exist at load and ones a tool draws later.
   - Buttons that open a picker from code (no file input on the page until they are
     pressed, e.g. BIOS-ME "Choose image B...") take drops too: see isPickerButton.
   - Tools that already have their own drop area (BIOS-ME, ECU Toolkit, Boardview,
     Schematic Reader, EC decoder) keep it: their handler runs first and calls
     preventDefault, and this helper then stays out of the way.
   - A file dropped outside any box is ignored instead of the browser opening it
     and leaving the page.
   - Mark a box with data-kbdrop-zone to choose the drop area yourself, mark a
     button with data-kbdrop-btn, or put data-kbdrop="off" on an input or button to
     leave it out.
   Loaded on index.html (kb-addons/apply_all_kb_addons.py step kb-drop) and on the
   tool pages (biosme, ecu, boardview, schematic, pcb-workbench, troubleshoot).
   Test: node tools/tests/browser/drop_test.js */
(function () {
  "use strict";
  if (typeof window === "undefined" || window.KBDrop) return;

  var SEL = 'input[type="file"]:not([data-kbdrop="off"])';
  var STOP = { BODY: 1, HTML: 1, MAIN: 1 };
  var zones = [];          // [{zone, input} | {zone, button}]
  var dragging = false, overZone = null;

  function ar() {
    var d = document.documentElement;
    return (d.lang || "").toLowerCase().indexOf("ar") === 0 || d.dir === "rtl";
  }

  var css = ".kbdrop-on{outline:2px dashed var(--accent,#3b82f6)!important;outline-offset:3px;border-radius:6px}" +
    ".kbdrop-over{outline-style:solid!important;background-color:color-mix(in srgb,var(--accent,#3b82f6) 14%,transparent)!important}" +
    ".kbdrop-hint{font-size:12px;opacity:.7;margin-inline-start:6px;white-space:nowrap}" +
    "@media print{.kbdrop-hint{display:none}}";
  function addCss() {
    if (document.getElementById("kbdrop-css")) return;
    var s = document.createElement("style");
    s.id = "kbdrop-css"; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  function countInputs(el) { return el.querySelectorAll(SEL).length; }
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }

  /* The drop area of an input: a marked box, else the biggest nearby box (up to 4
     levels) that holds no other file input. A hidden input opened by a styled
     label uses that label. Other hidden inputs belong to a tool's own drop area. */
  function zoneFor(input) {
    var marked = input.closest("[data-kbdrop-zone]");
    if (marked) return marked;
    if (!visible(input)) {
      var lab = input.closest("label") || (input.id && document.querySelector('label[for="' + input.id + '"]'));
      return lab && visible(lab) ? lab : null;
    }
    var z = input.parentElement || input, up = 0;
    while (z.parentElement && !STOP[z.parentElement.tagName] && up < 4 &&
           countInputs(z.parentElement) === 1) { z = z.parentElement; up++; }
    if (STOP[z.tagName]) return null;
    return visible(z) ? z : null;
  }

  /* A button opens a picker if its click code (or a function it calls) makes a
     file input or calls BP.pick / EP.pick. Only such buttons are pressed on a drop. */
  var PICK_RE = /\.type\s*=\s*["']file["']|\b(?:BP|EP)\.pick\s*\(/;
  var srcCache = {};
  function fnSrc(name) {
    var o = window, parts = name.split(".");
    for (var i = 0; i < parts.length && o != null; i++) { try { o = o[parts[i]]; } catch (e) { return ""; } }
    return typeof o === "function" ? String(o) : "";
  }
  function opensPicker(src) {
    if (!src) return false;
    if (Object.prototype.hasOwnProperty.call(srcCache, src)) return srcCache[src];
    var yes = PICK_RE.test(src), m, n = 0, re = /([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\(/g;
    while (!yes && (m = re.exec(src)) && n++ < 12) {
      var f = fnSrc(m[1]);
      if (f && f !== src && f.length < 20000 && PICK_RE.test(f)) yes = true;
    }
    return (srcCache[src] = yes);
  }
  function isPickerButton(el) {
    if (el.disabled || el.getAttribute("data-kbdrop") === "off") return false;
    if (el.hasAttribute("data-kbdrop-btn")) return true;
    if (el.tagName === "INPUT" && el.type === "file") return false;
    var src = el.getAttribute("onclick") || (typeof el.onclick === "function" ? String(el.onclick) : "");
    return opensPicker(src);
  }

  function scan() {
    clearMarks();
    zones = [];
    var seen = [], i, list = document.querySelectorAll(SEL);
    for (i = 0; i < list.length; i++) {
      var inp = list[i];
      if (inp.disabled) continue;
      var z = zoneFor(inp);
      if (z && seen.indexOf(z) < 0) { seen.push(z); zones.push({ zone: z, input: inp }); }
    }
    var btns = document.querySelectorAll("button,[onclick],input[type=button],[data-kbdrop-btn]");
    for (i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (seen.indexOf(b) >= 0 || !isPickerButton(b) || !visible(b)) continue;
      seen.push(b); zones.push({ zone: b, button: b });
    }
  }

  function clearMarks() {
    for (var i = 0; i < zones.length; i++) zones[i].zone.classList.remove("kbdrop-on", "kbdrop-over");
  }

  function hit(target) {
    var best = null;
    for (var i = 0; i < zones.length; i++) {
      var z = zones[i].zone;
      if (z === target || z.contains(target)) {
        if (!best || best.zone.contains(z)) best = zones[i]; // innermost wins
      }
    }
    return best;
  }

  function hasFiles(e) {
    var t = e.dataTransfer && e.dataTransfer.types;
    if (!t) return false;
    for (var i = 0; i < t.length; i++) if (t[i] === "Files") return true;
    return false;
  }

  function setOver(z) {
    if (overZone === z) return;
    if (overZone) overZone.zone.classList.remove("kbdrop-over");
    overZone = z;
    if (z) z.zone.classList.add("kbdrop-over");
  }

  function start() {
    if (dragging) return;
    dragging = true; scan();
    for (var i = 0; i < zones.length; i++) zones[i].zone.classList.add("kbdrop-on");
  }
  function end() { dragging = false; setOver(null); clearMarks(); }

  /* Put the files into the input and fire its handlers, as the picker would. */
  function put(input, files) {
    if (!files || !files.length) return false;
    try {
      var dt = new DataTransfer();
      var n = input.multiple ? files.length : 1;
      for (var i = 0; i < n; i++) dt.items.add(files[i]);
      input.files = dt.files;
    } catch (err) { return false; }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  /* Press a picker button with the picker caught: the file input it opens gets the
     dropped files instead of showing the dialog. */
  var IP = HTMLInputElement.prototype, origClick = IP.click, origShow = IP.showPicker;
  var catcher = null;
  function caught(inp) {
    if (!catcher || inp.type !== "file") return false;
    var c = catcher; catcher = null;
    clearTimeout(c.timer);
    put(inp, c.files);
    return true;
  }
  IP.click = function () { if (caught(this)) return; return origClick.apply(this, arguments); };
  if (origShow) IP.showPicker = function () { if (caught(this)) return; return origShow.apply(this, arguments); };
  function press(btn, files) {
    catcher = { files: files, timer: setTimeout(function () { catcher = null; }, 1500) };
    btn.click();
  }

  function deliver(z, files) {
    if (z.input) put(z.input, files); else if (z.button) press(z.button, files);
  }

  // Listen on window (bubble) so every tool's own element/document handler runs first.
  window.addEventListener("dragenter", function (e) {
    if (hasFiles(e)) start();
  });
  window.addEventListener("dragover", function (e) {
    if (!hasFiles(e)) return;
    start();
    if (e.defaultPrevented) { setOver(null); return; } // the tool handles this spot itself
    e.preventDefault(); // stop the browser from opening the file
    var z = hit(e.target);
    setOver(z);
    e.dataTransfer.dropEffect = z ? "copy" : "none";
  });
  window.addEventListener("dragleave", function (e) {
    if (!dragging) return;
    // relatedTarget is null when the pointer leaves the window
    if (!e.relatedTarget || e.clientX <= 0 || e.clientY <= 0 ||
        e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) end();
  });
  window.addEventListener("drop", function (e) {
    var handled = e.defaultPrevented;
    if (!hasFiles(e)) { end(); return; }
    e.preventDefault();
    if (!handled) {
      if (!zones.length) scan();
      var z = hit(e.target);
      if (z) deliver(z, e.dataTransfer.files);
    }
    end();
  });
  window.addEventListener("dragend", end);

  /* Small "or drop the file here" note after each visible picker. */
  function hints() {
    var list = document.querySelectorAll(SEL + ":not([data-kbdrop-h])");
    for (var i = 0; i < list.length; i++) {
      var inp = list[i];
      if (!visible(inp)) continue; // hidden inputs sit behind a tool's own button or box
      inp.setAttribute("data-kbdrop-h", "1");
      var s = document.createElement("span");
      s.className = "kbdrop-hint";
      s.textContent = ar() ? "أو اسحب الملف وأفلته هنا" : "or drop the file here";
      inp.insertAdjacentElement("afterend", s);
    }
  }
  var pend = false;
  function later() {
    if (pend) return; pend = true;
    setTimeout(function () { pend = false; hints(); }, 60);
  }

  function boot() {
    addCss(); hints();
    if (window.MutationObserver) new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.KBDrop = { put: put, scan: scan, zoneFor: zoneFor, isPickerButton: isPickerButton,
    zones: function () { return zones; } };
})();
