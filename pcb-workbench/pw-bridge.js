/* PCB Workbench bridge: lets /schematic and /boardview talk to the /pcb-workbench page that shows them side by side.
 *
 * Only active when the page is opened inside the workbench (iframe, same origin, "?embed=1").
 * Messages go to the parent window only, with the exact origin; nothing leaves the browser.
 *   page -> workbench: {pw:1, type:"select", src, kind:"part"|"net"|"pin", name, ref?, pin?}
 *                      {pw:1, type:"board", src, summary}  (what the open file holds, for matching)
 *   workbench -> page: {pw:1, type:"probe", kind, name}     (select this, do not echo it back)
 *                      {pw:1, type:"look", lang, light}     (language and theme of the workbench)
 *                      {pw:1, type:"cmd", cmd:"readNets"}   (schematic: read the drawn wires now)
 * A probe is applied with echo turned off, so a selection never bounces between the two panes. */
(function (G) {
  "use strict";
  const embedded = (function () {
    try { return G.parent && G.parent !== G && G.parent.location.origin === G.location.origin && /(^|[?&])embed=1(&|$)/.test(G.location.search.slice(1)); }
    catch (e) { return false; }
  })();
  let src = "", onProbe = null, onLook = null, onCmd = null, quiet = 0;
  function post(msg) { if (!embedded) return; msg.pw = 1; msg.src = src; try { G.parent.postMessage(msg, G.location.origin); } catch (e) { /* closed */ } }
  function init(name, handlers) {
    src = name; onProbe = handlers.probe; onLook = handlers.look; onCmd = handlers.cmd;
    if (!embedded) return false;
    document.documentElement.classList.add("pw-embed");
    const st = document.createElement("style");
    st.textContent = ".pw-embed #bLang,.pw-embed #bTheme,.pw-embed .about,.pw-embed footer,.pw-embed .brand small,.pw-embed .proto{display:none!important}" +
      "@media (min-width:901px){.pw-embed #right{width:58%}.pw-embed aside:not(.wide){width:300px;min-width:220px}}";  // drawing gets more room inside the workbench
    document.head.appendChild(st);
    G.addEventListener("message", function (e) {
      if (e.source !== G.parent || e.origin !== G.location.origin) return;
      const m = e.data; if (!m || m.pw !== 1) return;
      if (m.type === "probe" && onProbe && typeof m.name === "string" && /^[\w+\-./#()\[\]:~ ]{1,64}$/.test(m.name)) {
        quiet++; try { onProbe(m.kind, m.name); } finally { quiet--; }
      } else if (m.type === "look" && onLook) onLook(m.lang === "ar" ? "ar" : "en", !!m.light);
      else if (m.type === "cmd" && onCmd && typeof m.cmd === "string") onCmd(m.cmd);
    });
    post({ type: "hello" });
    return true;
  }
  // a user selection in this pane (ignored while a probe from the other pane is being applied)
  function select(kind, name, extra) {
    if (!embedded || quiet || !name) return;
    const m = { type: "select", kind: kind, name: String(name) };
    if (extra) for (const k in extra) m[k] = extra[k];
    post(m);
  }
  function summary(s) { post({ type: "board", summary: s }); }
  G.PWBridge = { embedded: embedded, init: init, select: select, summary: summary, isQuiet: () => quiet > 0 };
})(typeof window !== "undefined" ? window : globalThis);
