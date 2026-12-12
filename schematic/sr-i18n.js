/* Shubietah Schematic Reader: interface text in English and Arabic. One language is shown at
   a time; the choice is shared with the Boardview viewer (localStorage "kb_lang").
   Static page text uses data-i18n="key" (text), data-i18n-ph (placeholder), data-i18n-title,
   and blocks marked lang="en" / lang="ar" (only the active one is shown).
   Net names, part references and values are never translated. */
(function () {
  "use strict";
  const T = {
    en: {
      title: "Online Schematic Reader (Beta): parts list and power rails from a schematic PDF | Shubietah",
      brand: "Schematic Reader", brandSub: "Shubietah repair KB", beta: "BETA", betaTip: "Early version. Check every result against the drawing.",
      openAnother: "Open another file", theme: "Light / dark", langBtn: "العربية", langTip: "عرض الصفحة بالعربية",
      h1: "Read a schematic", lead: "Open a schematic PDF or a picture of one. You get the parts list (reference, value, what the symbol is), the power rails and the ground nets.",
      open: "Open PDF or image", ocrLabel: "Scanned pages (OCR):", ocrAuto: "Auto: only pages with no text", ocrAlways: "Always run OCR", ocrNever: "Never (text only)",
      dpiTip: "OCR resolution", dpi300: "Normal (300 dpi)", dpi600: "Fine print (600 dpi, slower)",
      dropNote: "Runs in your browser. The file is not uploaded and no AI is used. Drop a file anywhere on this box.",
      working: "Working…", stop: "Stop",
      tSym: "Symbols", hSym: "Symbol", hPrefix: "Letters", hInDoc: "In this file", symNote: "Symbols and meanings follow the usual reference letters (R resistor, C capacitor, Q transistor …). A maker can use its own letters: check the legend page of your schematic. Click a line to list those parts.", symAll: "All reference letters the reader knows", noneSym: "No parts read yet.", tParts: "Parts", tRails: "Power rails", tGnd: "Grounds", tUnk: "Unknown labels", tNets: "Nets (wires)",
      fltPh: "Filter: R12, 100nF, capacitor, +3V3…", allTypes: "All types", onlyUnk: "only unknown value", csv: "Export CSV", json: "Export JSON",
      hRef: "Ref", hWhat: "What it is", hValue: "Value", hDetails: "Details", hPage: "Page", hHow: "How read", hRail: "Rail", hVolt: "Voltage in name", hSeen: "Seen", hPages: "Pages",
      hGnd: "Ground net", hLabel: "Label", hWhatIs: "What is it?", hNet: "Net", hMembers: "Parts / pins on it", hEvidence: "Evidence",
      fit: "Fit", pvNoFile: "No file", pvEmpty: "The page appears here. Click a row to find that part on the drawing.",
      footer: "Shubietah Schematic Reader", footBeta: "beta", footLic: "OCR: Tesseract (tesseract.js, Apache-2.0). PDF: pdf.js (Apache-2.0).", footHost: "This site does not host schematics: open your own.",
      netNoteStart: "Nets are read from the wires drawn in the PDF when you open this tab.",
      // dynamic
      errType: "Open a PDF or an image (PNG, JPG, WebP, BMP).", errRead: "Could not read this file: ",
      opening: "Opening {0}…", readingText: "Reading text on page {0} of {1}…", loadingImg: "Loading image…", loadingOcr: "Loading the OCR engine (about 7 MB, only the first time)…",
      ocrPart: "OCR {0}: part {1} of {2}…", ocrPageOf: "page {0} of {1}",
      sParts: "parts", sWithValue: "with a value", sValUnk: "value unknown", sRails: "rails", sGrounds: "grounds", sUnk: "unknown labels",
      sPage1: "1 page", sPages: "{0} pages", sOcrPages: ", {0} read by OCR", sPdfText: ", PDF text", noText: "No text was found. Try “Always run OCR” or “Fine print”.",
      unknown: "unknown", typeValue: "unknown: type value", unsure: "unsure", unsureTip: "OCR was not sure about this reading. Check it on the drawing.", alsoTip: "Other values read for this ref: ", also: "also",
      check: "check", checkTip: "This letter code can mean other things. Check it on the drawing.", nothing: "Nothing matches.",
      notInName: "not in the name", noRails: "No power rail names found.", noGnd: "No ground names found.", egButton: "e.g. Push button", allPrefixTip: "Use for every label that starts with {0}", all: "all",
      noneUnk: "None. Every part label was recognised.", youTyped: "You typed it", youNamed: "You named it", pdfText: "PDF text", ocr: "OCR", ocrConf: "OCR ({0}% confidence)", mixed: "PDF text + OCR ({0}%)", mixedNoConf: "PDF text + OCR",
      pageOf: "Page {0} of {1}", ocrTag: " (OCR)",
      netsOnlyPdf: "Nets can only be read from a PDF with drawn wires (not from images or OCR).", following: "Following wires on page {0} of {1}…",
      skipOcr: "read by OCR: wires are not followed on scanned pages", netsSummary: "{0} nets with parts or names on {1} page(s).", stoppedByYou: "Stopped by you after {0} of {1} pages.",
      readAgain: "Read the rest again", notRead: "Not read: ", pageN: "page {0}", bigPage: "Very large drawing on page {0}: only part of it was read.", stoppedErr: "Stopped: ",
      noName: "no name", conflict: "conflict", conflictTip: "The wires of this net carry two different names. It is shown but not claimed as one net.", inferred: "inferred", inferredTip: "Read from the drawn wires. Not verified.",
      byName: "by name", byNameTip: "Separate wires joined because they carry the same name", more: "{0} more: use the filter.", noNets: "No nets found.",
      skip_outlined: "text is drawn as outlines (no text layer): references and labels cannot be read, so wires are not read",
      skip_image: "no vector drawing and no text layer (scanned or image page): use OCR; wires are not read",
      skip_toocomplex: "too many drawn lines on one page: wire reading skipped to keep the browser responsive", skip_textonly: "no drawn lines on this page",
    },
    ar: {
      title: "قارئ المخططات أونلاين (تجريبي): قائمة القطع وخطوط الجهد من ملف المخطط | Shubietah",
      brand: "قارئ المخططات", brandSub: "قاعدة Shubietah للصيانة", beta: "تجريبي", betaTip: "نسخة مبكرة. تحقّق من كل نتيجة على المخطط.",
      openAnother: "فتح ملف آخر", theme: "فاتح / داكن", langBtn: "English", langTip: "Show this page in English",
      h1: "اقرأ مخططًا", lead: "افتح ملف PDF لمخطط أو صورة له. ستحصل على قائمة القطع (الرمز المرجعي والقيمة ونوع القطعة) وخطوط الجهد وشبكات الأرضي.",
      open: "فتح PDF أو صورة", ocrLabel: "الصفحات الممسوحة (OCR):", ocrAuto: "تلقائي: فقط الصفحات التي بلا نص", ocrAlways: "تشغيل OCR دائمًا", ocrNever: "أبدًا (النص فقط)",
      dpiTip: "دقة التعرف الضوئي", dpi300: "عادي (300 نقطة/إنش)", dpi600: "خط صغير (600 نقطة/إنش، أبطأ)",
      dropNote: "يعمل داخل متصفحك. لا يُرفع الملف ولا يُستخدم الذكاء الاصطناعي. اسحب الملف وأفلته في أي مكان من هذا المربع.",
      working: "جارٍ العمل…", stop: "إيقاف",
      tSym: "الرموز", hSym: "الرمز", hPrefix: "الحروف", hInDoc: "في هذا الملف", symNote: "الرموز والمعاني تتبع حروف الترميز المعتادة (R مقاومة، C مكثف، Q ترانزستور …). قد تستخدم الشركة حروفاً خاصة بها: راجع صفحة دليل الرموز في مخططك. انقر سطراً لعرض تلك القطع.", symAll: "كل حروف الترميز التي يعرفها القارئ", noneSym: "لم تُقرأ قطع بعد.", tParts: "القطع", tRails: "خطوط الجهد", tGnd: "الأرضي", tUnk: "رموز غير معروفة", tNets: "الشبكات (الأسلاك)",
      fltPh: "تصفية: R12 أو 100nF أو مكثف أو ‎+3V3…", allTypes: "كل الأنواع", onlyUnk: "فقط مجهولة القيمة", csv: "تصدير CSV", json: "تصدير JSON",
      hRef: "الرمز", hWhat: "نوع القطعة", hValue: "القيمة", hDetails: "تفاصيل", hPage: "الصفحة", hHow: "طريقة القراءة", hRail: "خط الجهد", hVolt: "الجهد في الاسم", hSeen: "مرات الظهور", hPages: "الصفحات",
      hGnd: "شبكة الأرضي", hLabel: "الرمز", hWhatIs: "ما هي؟", hNet: "الشبكة", hMembers: "القطع / الأرجل عليها", hEvidence: "الدليل",
      fit: "ملاءمة", pvNoFile: "لا يوجد ملف", pvEmpty: "تظهر الصفحة هنا. اضغط على صف لتجد تلك القطعة على المخطط.",
      footer: "قارئ المخططات من Shubietah", footBeta: "تجريبي", footLic: "التعرف الضوئي: Tesseract ‏(tesseract.js، Apache-2.0). PDF: ‏pdf.js ‏(Apache-2.0).", footHost: "هذا الموقع لا يستضيف مخططات: افتح ملفك أنت.",
      netNoteStart: "تُقرأ الشبكات من الأسلاك المرسومة في ملف PDF عند فتح هذا التبويب.",
      errType: "افتح ملف PDF أو صورة (PNG أو JPG أو WebP أو BMP).", errRead: "تعذّرت قراءة هذا الملف: ",
      opening: "جارٍ فتح {0}…", readingText: "قراءة النص في الصفحة {0} من {1}…", loadingImg: "جارٍ تحميل الصورة…", loadingOcr: "تحميل محرك التعرف الضوئي (نحو 7 ميغابايت، أول مرة فقط)…",
      ocrPart: "التعرف الضوئي {0}: الجزء {1} من {2}…", ocrPageOf: "الصفحة {0} من {1}",
      sParts: "قطعة", sWithValue: "لها قيمة", sValUnk: "قيمة مجهولة", sRails: "خط جهد", sGrounds: "أرضي", sUnk: "رمز غير معروف",
      sPage1: "صفحة واحدة", sPages: "{0} صفحات", sOcrPages: "، {0} قُرئت بالتعرف الضوئي", sPdfText: "، نص PDF", noText: "لم يُعثر على نص. جرّب «تشغيل OCR دائمًا» أو «خط صغير».",
      unknown: "مجهولة", typeValue: "مجهولة: اكتب القيمة", unsure: "غير مؤكد", unsureTip: "التعرف الضوئي لم يكن متأكدًا من هذه القراءة. تحقّق منها على المخطط.", alsoTip: "قيم أخرى قُرئت لهذا الرمز: ", also: "أيضًا",
      check: "تحقّق", checkTip: "هذه الحروف قد تعني أشياء أخرى. تحقّق على المخطط.", nothing: "لا توجد نتائج مطابقة.",
      notInName: "غير مذكور في الاسم", noRails: "لم يُعثر على أسماء خطوط جهد.", noGnd: "لم يُعثر على أسماء أرضي.", egButton: "مثال: زر ضغط", allPrefixTip: "استخدمها لكل رمز يبدأ بـ {0}", all: "الكل",
      noneUnk: "لا شيء. تم التعرف على كل رموز القطع.", youTyped: "أنت كتبتها", youNamed: "أنت سمّيتها", pdfText: "نص PDF", ocr: "OCR", ocrConf: "OCR (ثقة {0}%)", mixed: "نص PDF + OCR ‏({0}%)", mixedNoConf: "نص PDF + OCR",
      pageOf: "الصفحة {0} من {1}", ocrTag: " (OCR)",
      netsOnlyPdf: "لا تُقرأ الشبكات إلا من ملف PDF فيه أسلاك مرسومة (وليس من الصور أو التعرف الضوئي).", following: "تتبع الأسلاك في الصفحة {0} من {1}…",
      skipOcr: "قُرئت بالتعرف الضوئي: لا تُتتبع الأسلاك في الصفحات الممسوحة", netsSummary: "{0} شبكة فيها قطع أو أسماء في {1} صفحة.", stoppedByYou: "أوقفتَ القراءة بعد {0} من {1} صفحات.",
      readAgain: "اقرأ الباقي من جديد", notRead: "لم تُقرأ: ", pageN: "الصفحة {0}", bigPage: "رسم كبير جدًا في الصفحة {0}: قُرئ جزء منه فقط.", stoppedErr: "توقف: ",
      noName: "بلا اسم", conflict: "تعارض", conflictTip: "أسلاك هذه الشبكة تحمل اسمين مختلفين. تُعرض ولكن لا يُعتمد أنها شبكة واحدة.", inferred: "استنتاج", inferredTip: "مقروءة من الأسلاك المرسومة. غير مؤكدة.",
      byName: "بالاسم", byNameTip: "أسلاك منفصلة رُبطت لأنها تحمل الاسم نفسه", more: "{0} أخرى: استخدم التصفية.", noNets: "لم يُعثر على شبكات.",
      skip_outlined: "النص مرسوم كخطوط (بلا طبقة نص): لا يمكن قراءة الرموز والأسماء، لذلك لا تُقرأ الأسلاك",
      skip_image: "لا يوجد رسم متجهي ولا طبقة نص (صفحة ممسوحة أو صورة): استخدم OCR؛ لا تُقرأ الأسلاك",
      skip_toocomplex: "عدد كبير جدًا من الخطوط في صفحة واحدة: تخطّينا قراءة الأسلاك حتى يبقى المتصفح سريعًا", skip_textonly: "لا توجد خطوط مرسومة في هذه الصفحة",
    },
  };
  // part types (SRParse meanings) in Arabic; anything not listed stays in English
  const MEANING_AR = {
    "Resistor": "مقاومة", "Resistor (power section)": "مقاومة (قسم الطاقة)", "Resistor network": "شبكة مقاومات", "Resistor array": "مصفوفة مقاومات", "Variable resistor / trimmer": "مقاومة متغيرة / تريمر",
    "Thermistor": "ثرمستور", "NTC thermistor": "ثرمستور NTC", "PTC resettable fuse / thermistor": "فيوز PTC قابل لإعادة الضبط / ثرمستور", "Varistor (surge protector)": "فاريستور (حماية من الارتفاع المفاجئ)",
    "Capacitor": "مكثف", "Capacitor (power section)": "مكثف (قسم الطاقة)", "Electrolytic capacitor": "مكثف إلكتروليتي", "Inductor / coil": "ملف / كويل", "Inductor (power section)": "ملف (قسم الطاقة)", "Ferrite bead": "خرزة فيرايت",
    "Diode": "دايود", "Diode (power section)": "دايود (قسم الطاقة)", "Zener diode": "دايود زينر", "LED": "ليد", "Transistor / MOSFET": "ترانزستور / موسفت", "MOSFET / transistor (power section)": "موسفت / ترانزستور (قسم الطاقة)",
    "IC (integrated circuit)": "آي سي (دائرة متكاملة)", "IC (power section)": "آي سي (قسم الطاقة)", "Connector / jack": "موصل / مقبس", "Connector / jumper (power section)": "موصل / جمبر (قسم الطاقة)", "Connector": "موصل",
    "Connector / header (check: P can also be a page number)": "موصل / هيدر (تحقّق: P قد تكون رقم صفحة)", "Jumper / solder bridge": "جمبر / جسر لحام", "Fuse": "فيوز", "Fuse (power section)": "فيوز (قسم الطاقة)",
    "Crystal / resonator": "كريستالة / رنّان", "Crystal / oscillator": "كريستالة / مذبذب", "Crystal": "كريستالة", "Oscillator": "مذبذب", "Transformer": "محوّل", "Relay": "ريليه", "Switch / button": "مفتاح / زر",
    "Test point": "نقطة اختبار", "Battery / coin cell": "بطارية / بطارية زر", "Battery": "بطارية", "Speaker": "سماعة", "Buzzer": "صفّارة", "Microphone": "ميكروفون", "Antenna": "هوائي", "Mounting hole": "فتحة تثبيت",
    "Fiducial (board marker)": "علامة محاذاة (فيدوشال)", "Motor / module": "محرك / موديول", "Power supply module": "موديول تغذية", "MOSFET": "موسفت", "Push button": "زر ضغط",
  };
  let lang = "en";
  try { lang = localStorage.getItem("kb_lang") === "ar" ? "ar" : "en"; } catch (e) { /* private mode */ }
  const t = (k, ...a) => { let s = (T[lang] && T[lang][k]) || T.en[k] || k; a.forEach((v, i) => { s = s.split("{" + i + "}").join(String(v)); }); return s; };
  function apply() {
    const h = document.documentElement; h.lang = lang; h.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    document.title = t("title");
  }
  function set(l) { lang = l === "ar" ? "ar" : "en"; try { localStorage.setItem("kb_lang", lang); } catch (e) { /* ignore */ } apply(); }
  window.SRI18N = { t, apply, set, get lang() { return lang; }, meaning: (m) => (lang === "ar" && MEANING_AR[m]) || m, T };
})();
