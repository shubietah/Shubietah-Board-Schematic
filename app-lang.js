// One language at a time (English or Arabic); same choice as the two tools (localStorage kb_lang).
(function () {
  "use strict";
  let lang = "en"; try { lang = localStorage.getItem("kb_lang") === "ar" ? "ar" : "en"; } catch (e) { /* private mode */ }
  const b = document.getElementById("bLang");
  function apply() { document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"; b.textContent = lang === "ar" ? "English" : "العربية"; }
  b.onclick = () => { lang = lang === "ar" ? "en" : "ar"; try { localStorage.setItem("kb_lang", lang); } catch (e) { /* ignore */ } apply(); };
  apply();
})();
