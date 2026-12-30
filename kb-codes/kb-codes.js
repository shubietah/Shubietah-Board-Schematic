/* kb-codes.js: SMD code decoders on Calculators & codes (#tools), with letter codes.
   Replaces the resistor, capacitor and inductor code boxes of views.tools and adds a
   "Tantalum / electrolytic code" box and a fold-out "Code tables" card:
   - resistors: 3 / 4 digit codes, R or E as the decimal point (4R7, 4E7), K / M (2K2, 1M0),
     L for milliohms (1L5), EIA-96 (01C) with every multiplier letter (Z Y R X S A B H C D E F)
   - capacitors: 3 digit pF code (104, 339), p / n / u as the decimal point (2p2, 4n7, 1u0),
     the 2 character letter + digit code (J3, E4, N2; lower case a b d e f m n t y are different values)
     and a tolerance or voltage letter after the code (104K, 107C)
   - tantalum / electrolytic: value code + voltage letter (107C, A106), the 2 character voltage
     code (1C, 0J, 1H), polarity note
   - each result: big value, how it was read, and every other reading when the code is ambiguous
   - EN / AR (one language at a time), dark + light, phone layout
   Inlined by kb-addons/apply_all_kb_addons.py (step kb-codes, after kb-common), so
   home_publish.sh and the weekly updater keep it. Without this file the old boxes are used. */
(function () {
  // already wired into the Calculators page: nothing to do. Without that page (Boardview) only kbCodes.decode is set up.
  if (typeof views === "object" && views && typeof views.tools === "function" && views.tools.__kbc) return;

  function isAr() { try { return !!(window.kbI18n && window.kbI18n.lang() === "ar"); } catch (e) { return false; } }
  function L(en, ar) { return isAr() ? ar : en; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var SUP = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
  function pow(n) { return "10" + String(n).split("").map(function (c) { return SUP[c] || c; }).join(""); }
  function num(v) { return (+(+v).toPrecision(6)).toLocaleString("en-US", { maximumFractionDigits: 6 }); }
  function dp(a, b) { return (a || "0") + (b ? "." + b : ""); }   // "4","7" -> 4.7 ; "47","" -> 47
  var PRE = [[1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
  function fmt(v, u, min) {
    if (!isFinite(v)) return "—";
    if (v === 0) return "0 " + u;
    for (var i = 0; i < PRE.length; i++) {
      if (PRE[i][0] < (min || 0)) break;
      if (Math.abs(v) >= PRE[i][0] * 0.9999999) return num(v / PRE[i][0]) + " " + PRE[i][1] + u;
    }
    var p = PRE[PRE.length - 1]; return num(v / p[0]) + " " + p[1] + u;
  }
  function ohm(v) { return v === 0 ? L("0 Ω (jumper / link)", "0 Ω (جمبر / وصلة)") : fmt(v, "Ω", 1e-3); }
  function farad(pf) { return fmt(pf * 1e-12, "F", 1e-12); }
  function capAlso(pf) {          // the same value in the other units people use
    var out = [], u = [[1e-6, "µF"], [1e-3, "nF"], [1, "pF"]];
    u.forEach(function (x) { var v = pf * x[0]; if (v >= 0.001 && v < 1e7) out.push(num(v) + " " + x[1]); });
    return out.join(" = ");
  }

  /* ---------- tables ---------- */
  var E96 = [100,102,105,107,110,113,115,118,121,124,127,130,133,137,140,143,147,150,154,158,162,165,169,174,178,182,187,191,196,200,205,210,215,221,226,232,237,243,249,255,261,267,274,280,287,294,301,309,316,324,332,340,348,357,365,374,383,392,402,412,422,432,442,453,464,475,487,499,511,523,536,549,562,576,590,604,619,634,649,665,681,698,715,732,750,768,787,806,825,845,866,887,909,931,953,976];
  var M96 = { Z: 1e-3, Y: 1e-2, R: 1e-2, X: 1e-1, S: 1e-1, A: 1, B: 10, H: 10, C: 100, D: 1e3, E: 1e4, F: 1e5 };
  // EIA-198 capacitor letter code: letter = first two significant figures, digit = power of ten in pF
  var CAPL = { A: 1.0, B: 1.1, C: 1.2, D: 1.3, E: 1.5, F: 1.6, G: 1.8, H: 2.0, J: 2.2, K: 2.4, a: 2.5, L: 2.7, M: 3.0, N: 3.3,
    b: 3.5, P: 3.6, Q: 3.9, d: 4.0, R: 4.3, e: 4.5, S: 4.7, f: 5.0, T: 5.1, U: 5.6, m: 6.0, V: 6.2, W: 6.8, n: 7.0,
    X: 7.5, t: 8.0, Y: 8.2, y: 9.0, Z: 9.1 };
  var CAPLOW = "abdefmnty";
  // capacitor tolerance letters (B C D are in pF and only used below 10 pF)
  // [below 10 pF, 10 pF and up]
  var TOL = { B: ["±0.1 pF", "±0.1%"], C: ["±0.25 pF", "±0.25%"], D: ["±0.5 pF", "±0.5%"], F: ["±1 pF", "±1%"], G: ["±2 pF", "±2%"],
    J: [null, "±5%"], K: [null, "±10%"], M: [null, "±20%"], Z: [null, "+80 / −20%"] };
  function tolFor(ch, pf) { var x = TOL[ch]; return x ? (pf < 10 && x[0]) || x[1] : null; }
  // tantalum / polymer chip capacitor rated-voltage letter (EIA / AVX, Kemet, Vishay)
  var VOLT = { e: 2.5, G: 4, J: 6.3, A: 10, C: 16, D: 20, E: 25, V: 35, H: 50, T: 50 };
  // 2 character voltage code (digit = power of ten, letter = value): 1C = 16 V, 0J = 6.3 V
  // VMAP: letter -> value; was named VCODE and overwritten by the VCODE table array below (var hoisting), so 1C / 0J never decoded
  var VMAP = { A: 1.0, Q: 1.1, B: 1.25, C: 1.6, Z: 1.8, D: 2.0, P: 2.2, E: 2.5, F: 3.15, V: 3.5, G: 4.0, W: 4.5, H: 5.0, L: 5.5, J: 6.3, M: 7.0, U: 7.5, K: 8.0 };

  /* ---------- result shape: {v, also, how:[], alt:[{v, why}], note, bad} ---------- */
  function bad(en, ar) { return { bad: true, v: L(en, ar) }; }

  function decRes(raw) {
    var s = raw.replace(/\s|Ω|ohms?/gi, ""), u = s.toUpperCase(), m, r;
    if (!s) return null;
    if (/^0+$/.test(u)) return { v: ohm(0), how: [L("All zeros: a zero-ohm link (jumper), used instead of a wire.", "كلها أصفار: مقاومة صفر أوم (جمبر) تُستخدم بدل السلك.")] };
    // letter as the decimal point: R or E = ohms, K = kilo-ohms, M = mega-ohms, L = milli-ohms
    if ((m = u.match(/^(\d*)([REKML])(\d*)$/)) && (m[1] || m[3])) {
      var unit = { R: 1, E: 1, K: 1e3, M: 1e6, L: 1e-3 }[m[2]];
      var v = parseFloat(dp(m[1], m[3])) * unit;
      var name = { R: L("ohms", "أوم"), E: L("ohms", "أوم"), K: L("kilo-ohms (kΩ)", "كيلو أوم (kΩ)"), M: L("mega-ohms (MΩ)", "ميجا أوم (MΩ)"), L: L("milli-ohms (mΩ)", "ملّي أوم (mΩ)") }[m[2]];
      r = { v: ohm(v), how: [L("The letter " + m[2] + " is the decimal point and the unit: " + dp(m[1], m[3]) + " " + name + ".",
        "الحرف " + m[2] + " هو الفاصلة العشرية والوحدة: " + dp(m[1], m[3]) + " " + name + ".")],
        short: m[2] + "=point" };
      if (m[2] === "E") r.how.push(L("E instead of R is not in the IEC 60062 standard but is seen on some resistors (4E7 = 4R7 = 4.7 Ω).", "كتابة E بدل R ليست في معيار IEC 60062 لكنها تظهر على بعض المقاومات (4E7 = 4R7 = 4.7 Ω)."));
      if (m[2] === "L") r.how.push(L("L for milliohms is the IEC 60062 code, seen on current-sense resistors.", "حرف L للملّي أوم من معيار IEC 60062 ويظهر على مقاومات قياس التيار."));
      // two digits + R / E is also a valid EIA-96 code (R = ×0.01, E = ×10 000)
      if (/^\d\d$/.test(m[1]) && !m[3] && (m[2] === "R" || m[2] === "E") && +m[1] >= 1 && +m[1] <= 96) {
        var ev = E96[+m[1] - 1] * M96[m[2]];
        r.alt = [{ v: ohm(ev) + " ±1%", why: L("EIA-96 reading: " + m[1] + " = " + E96[+m[1] - 1] + ", letter " + m[2] + " = ×" + num(M96[m[2]]) + ". Use this one on small 0402 / 0603 chips with 3 characters.",
          "قراءة EIA-96: " + m[1] + " = " + E96[+m[1] - 1] + "، الحرف " + m[2] + " = ×" + num(M96[m[2]]) + ". هذه هي الأرجح على القطع الصغيرة 0402 / 0603 ذات 3 رموز.") }];
        r.note = L("Two readings are possible. Measure the part to be sure.", "هناك قراءتان محتملتان. قِس القطعة للتأكد.");
      }
      return r;
    }
    // EIA-96: two digits (01-96) + multiplier letter
    if ((m = u.match(/^(\d\d)([ZYXSABHCDF])$/))) {
      if (+m[1] < 1 || +m[1] > 96) return bad("EIA-96 codes run from 01 to 96.", "أكواد EIA-96 من 01 إلى 96.");
      var b = E96[+m[1] - 1];
      return { v: ohm(b * M96[m[2]]) + " ±1%", short: "EIA-96", how: [
        L("EIA-96 code (1% resistors): the number " + m[1] + " is the value " + b + " in the EIA-96 table.", "كود EIA-96 (مقاومات 1%): الرقم " + m[1] + " يعني القيمة " + b + " في جدول EIA-96."),
        L("The letter " + m[2] + " is the multiplier ×" + num(M96[m[2]]) + ": " + b + " × " + num(M96[m[2]]) + " = " + num(b * M96[m[2]]) + " Ω.", "الحرف " + m[2] + " هو المضاعف ×" + num(M96[m[2]]) + ": " + b + " × " + num(M96[m[2]]) + " = " + num(b * M96[m[2]]) + " Ω.")] };
    }
    if ((m = u.match(/^(\d\d)(\d)$/))) {
      var v3 = +m[1] * Math.pow(10, +m[2]);
      r = { v: ohm(v3), short: +m[1] + " × " + pow(m[2]), how: [L("3-digit code (usually 5%): the first two digits are " + m[1] + ", the last digit " + m[2] + " is the number of zeros: " + m[1] + " × " + pow(m[2]) + " = " + num(v3) + " Ω.",
        "كود من 3 أرقام (غالبًا 5%): أول رقمين " + m[1] + " والرقم الأخير " + m[2] + " هو عدد الأصفار: " + m[1] + " × " + pow(m[2]) + " = " + num(v3) + " Ω.")] };
      if (m[2] === "0") r.how.push(L("A last digit 0 means no zeros: " + u + " is " + +m[1] + " Ω, not " + +u + " Ω.", "الرقم الأخير 0 يعني بدون أصفار: " + u + " تساوي " + +m[1] + " Ω وليس " + +u + " Ω."));
      if (+m[2] > 7) r.note = L("A last digit of 8 or 9 is unusual on resistors. Check the reading.", "الرقم الأخير 8 أو 9 غير معتاد على المقاومات. تأكد من القراءة.");
      return r;
    }
    if ((m = u.match(/^(\d\d\d)(\d)$/))) {
      var v4 = +m[1] * Math.pow(10, +m[2]);
      return { v: ohm(v4) + " ±1%", short: +m[1] + " × " + pow(m[2]), how: [L("4-digit code (1%): the first three digits are " + m[1] + ", the last digit " + m[2] + " is the number of zeros: " + m[1] + " × " + pow(m[2]) + " = " + num(v4) + " Ω.",
        "كود من 4 أرقام (1%): أول ثلاثة أرقام " + m[1] + " والرقم الأخير " + m[2] + " هو عدد الأصفار: " + m[1] + " × " + pow(m[2]) + " = " + num(v4) + " Ω.")] };
    }
    if (/^\d\d$/.test(u)) return bad("Two digits alone is not a resistor code. An EIA-96 code has a letter after it (e.g. 01C).", "رقمان وحدهما ليسا كود مقاومة. كود EIA-96 يأتي بعده حرف (مثل 01C).");
    return bad("Not a recognised resistor code", "ليس كود مقاومة معروفًا");
  }

  function capLetter(ch, d, typed) {
    var sig = CAPL[ch], mul = d === "9" ? 0.1 : Math.pow(10, +d), pf = sig * mul;
    return { pf: pf, txt: L("Letter " + ch + " = " + sig.toFixed(1) + ", digit " + d + " = ×" + num(mul) + " pF" + (d === "9" ? " (9 means ×0.1)" : "") + ": " + sig.toFixed(1) + " × " + num(mul) + " = " + num(pf) + " pF.",
      "الحرف " + ch + " = " + sig.toFixed(1) + "، الرقم " + d + " = ×" + num(mul) + " pF" + (d === "9" ? " (9 تعني ×0.1)" : "") + ": " + sig.toFixed(1) + " × " + num(mul) + " = " + num(pf) + " pF.") };
  }

  function suffix(letter, pf) {   // a letter after a capacitor value code: tolerance or rated voltage
    var out = [], tol = tolFor(letter.toUpperCase(), pf), vt = pf >= 1e5 && (VOLT[letter] || (letter !== "e" && VOLT[letter.toUpperCase()]));
    if (tol) out.push(["tol", tol]);
    if (vt) out.push(["volt", vt + " V"]);
    return out;
  }

  function decCap(raw) {
    var s = raw.replace(/\s/g, "").replace(/µ|μ/g, "u"), m, r, pf;
    if (!s) return null;
    // EIA-198 letter + digit (case matters for a b d e f m n t y); optional maker letter in front
    if ((m = s.match(/^([A-Za-z]?)([A-Za-z])(\d)$/)) && (CAPL[m[2]] || CAPL[m[2].toUpperCase()])) {
      var ch = m[2], lowOwn = CAPLOW.indexOf(ch) >= 0, use = CAPL[ch] ? ch : ch.toUpperCase();
      var a = capLetter(use, m[3]);
      r = { v: farad(a.pf), also: capAlso(a.pf), short: a.pf + " pF", how: [L("2-character SMD capacitor code (EIA-198): a letter and a digit.", "كود مكثف SMD من حرفين (EIA-198): حرف ورقم."), a.txt] };
      if (m[1]) r.how.unshift(L("The first letter " + m[1] + " is read as a maker or series mark; the value is in the last two characters.", "الحرف الأول " + m[1] + " يُقرأ كعلامة الشركة أو السلسلة؛ القيمة في آخر رمزين."));
      if (lowOwn) {
        var up = capLetter(ch.toUpperCase(), m[3]);
        r.alt = [{ v: farad(up.pf), why: L("If the letter on the part is a capital " + ch.toUpperCase() + ": " + up.txt, "إذا كان الحرف على القطعة كبيرًا " + ch.toUpperCase() + ": " + up.txt) }];
        r.note = L("Small and capital letters are different values in this code. Check the part with a magnifier.", "الحروف الصغيرة والكبيرة قيم مختلفة في هذا الكود. افحص القطعة بالعدسة.");
      } else if (ch !== use) {
        r.how.push(L("Small " + ch + " has no own value, so it was read as capital " + use + ".", "الحرف الصغير " + ch + " ليس له قيمة خاصة، فقُرئ كحرف كبير " + use + "."));
      } else if (CAPLOW.indexOf(ch.toLowerCase()) >= 0) {
        var lo = capLetter(ch.toLowerCase(), m[3]);
        r.alt = [{ v: farad(lo.pf), why: L("If the letter on the part is a small " + ch.toLowerCase() + ": " + lo.txt, "إذا كان الحرف على القطعة صغيرًا " + ch.toLowerCase() + ": " + lo.txt) }];
      }
      return r;
    }
    // value with p / n / u as the decimal point: 2p2, 4n7, n47, 1u0, 2R2
    if ((m = s.match(/^(\d*)([pPnNuUrR])(\d*)$/)) && (m[1] || m[3])) {
      var x = parseFloat(dp(m[1], m[3])), k = m[2].toLowerCase();
      if (k === "r") {
        r = { v: farad(x), also: capAlso(x), short: x + " pF", how: [L("R is the decimal point. On ceramic capacitors the unit is pF: " + x + " pF.", "R هو الفاصلة العشرية. على المكثفات السيراميكية الوحدة pF: " + x + " pF.")],
          alt: [{ v: num(x) + " µF", why: L("On electrolytic and tantalum capacitors R values are in µF: " + x + " µF.", "على المكثفات الإلكتروليتية والتنتالوم قيم R بالميكروفاراد: " + x + " µF.") }] };
        return r;
      }
      pf = x * { p: 1, n: 1e3, u: 1e6 }[k];
      return { v: farad(pf), also: capAlso(pf), short: x + " " + { p: "pF", n: "nF", u: "µF" }[k], how: [L("The letter " + m[2] + " is the decimal point and the unit (" + { p: "pico", n: "nano", u: "micro" }[k] + "farad): " + x + " " + { p: "pF", n: "nF", u: "µF" }[k] + ".",
        "الحرف " + m[2] + " هو الفاصلة العشرية والوحدة (" + { p: "بيكو", n: "نانو", u: "مايكرو" }[k] + " فاراد): " + x + " " + { p: "pF", n: "nF", u: "µF" }[k] + ".")] };
    }
    // 3-digit pF code, optional tolerance / voltage letter: 104, 104K, 339, 107C
    if ((m = s.match(/^(\d\d)(\d)([A-Za-z]?)$/))) {
      var mul = m[2] === "9" ? 0.1 : m[2] === "8" ? 0.01 : Math.pow(10, +m[2]);
      pf = +m[1] * mul;
      r = { v: farad(pf), also: capAlso(pf), short: +m[1] + " × " + (m[2] > 7 ? num(mul) : pow(m[2])) + " pF", how: [L("3-digit code in pF: " + m[1] + " followed by " + (m[2] > 7 ? "×" + num(mul) + " (" + m[2] + " means ×" + num(mul) + ")" : m[2] + (m[2] === "1" ? " zero" : " zeros")) + ": " + num(pf) + " pF.",
        "كود من 3 أرقام بالبيكوفاراد: " + m[1] + " ثم " + (m[2] > 7 ? "×" + num(mul) + " (" + m[2] + " تعني ×" + num(mul) + ")" : m[2] + " أصفار") + ": " + num(pf) + " pF.")] };
      if (m[3]) {
        var sf = suffix(m[3], pf);
        if (!sf.length) { r.note = L("The letter " + m[3] + " after the code is not a standard tolerance or voltage letter.", "الحرف " + m[3] + " بعد الكود ليس حرف سماحية أو جهد معياريًا."); return r; }
        // on a tantalum (1 µF and up) a voltage letter is more likely than a tolerance
        if (sf.length > 1 && pf >= 1e6) sf.reverse();
        var lbl = function (x) { return x[0] === "tol" ? L("Tolerance " + x[1], "السماحية " + x[1]) : L("Rated voltage " + x[1], "الجهد المقنن " + x[1]); };
        r.v += "  ·  " + sf[0][1];
        r.how.push(L("The letter " + m[3] + " after the code = ", "الحرف " + m[3] + " بعد الكود = ") + lbl(sf[0]) + (sf[0][0] === "volt" ? L(" (tantalum voltage letter).", " (حرف جهد التنتالوم).") : "."));
        if (sf[1]) { r.alt = [{ v: farad(pf) + "  ·  " + sf[1][1], why: L("The letter " + m[3] + " can also mean ", "الحرف " + m[3] + " قد يعني أيضًا ") + lbl(sf[1]) + "." }];
          r.note = L("On a tantalum (coloured block with a bar) the letter is the voltage; on a ceramic it is the tolerance.", "على مكثف التنتالوم (قطعة ملونة عليها خط) الحرف هو الجهد؛ وعلى السيراميك هو السماحية."); }
      }
      return r;
    }
    if ((m = s.match(/^(\d{1,2})$/))) {
      return { v: farad(+m[1]), short: m[1] + " pF", how: [L("One or two digits: the value in pF on a ceramic capacitor.", "رقم أو رقمان: القيمة بالبيكوفاراد على مكثف سيراميكي.")],
        alt: [{ v: m[1] + " µF", why: L("On an electrolytic (can) capacitor the printed number is in µF.", "على المكثف الإلكتروليتي (العلبة) الرقم المكتوب بالميكروفاراد.") }] };
    }
    return bad("Not a recognised capacitor code", "ليس كود مكثف معروفًا");
  }

  function decInd(raw) {
    var s = raw.replace(/\s/g, "").toUpperCase(), m, v;
    if (!s) return null;
    if ((m = s.match(/^(\d*)R(\d*)$/)) && (m[1] || m[2])) { v = parseFloat(dp(m[1], m[2]));
      return { v: fmt(v * 1e-6, "H", 1e-9), short: v + " µH", how: [L("R is the decimal point, the unit is µH: " + v + " µH.", "R هو الفاصلة العشرية والوحدة µH: " + v + " µH.")] }; }
    if ((m = s.match(/^(\d*)N(\d*)$/)) && (m[1] || m[2])) { v = parseFloat(dp(m[1], m[2]));
      return { v: fmt(v * 1e-9, "H", 1e-9), short: v + " nH", how: [L("N is the decimal point, the unit is nH: " + v + " nH.", "N هو الفاصلة العشرية والوحدة nH: " + v + " nH.")] }; }
    if ((m = s.match(/^(\d\d)(\d)$/))) { v = +m[1] * Math.pow(10, +m[2]);
      return { v: fmt(v * 1e-6, "H", 1e-9), short: +m[1] + " × " + pow(m[2]) + " µH", how: [L("3-digit code in µH: " + m[1] + " followed by " + m[2] + (m[2] === "1" ? " zero" : " zeros") + " = " + num(v) + " µH.", "كود من 3 أرقام بالميكروهنري: " + m[1] + " ثم " + m[2] + " أصفار = " + num(v) + " µH.")] }; }
    return bad("Not a recognised inductor code", "ليس كود ملف معروفًا");
  }

  function decTan(raw) {
    var s = raw.replace(/\s/g, ""), m, r, pf, how, w = raw.trim();
    if (!s) return null;
    // value printed in µF with a voltage: 47 16V, 47uF 16V, 220µF/6.3V, 47u16V
    if ((m = w.match(/^(\d+(?:\.\d+)?)\s*(?:[uµμ]F?)?\s*[\s,\/]\s*(\d+(?:\.\d+)?)\s*V$/i)) || (m = w.match(/^(\d+(?:\.\d+)?)[uµμ]F?(\d+(?:\.\d+)?)V$/i))) {
      return { v: num(m[1]) + " µF  ·  " + num(m[2]) + " V", how: [L("Electrolytic capacitors print the value in µF and the rated voltage in V.", "المكثفات الإلكتروليتية تكتب القيمة بالميكروفاراد والجهد المقنن بالفولت.")] };
    }
    var vname = function (ch) { var v = VOLT[ch] || (ch !== "e" && VOLT[ch.toUpperCase()]); return v ? v : null; };
    // 2 character voltage code on its own: 1C, 0J, 1H, 2A
    if ((m = s.match(/^([0-4])([A-Za-z])$/)) && VMAP[m[2].toUpperCase()]) {
      var vv = VMAP[m[2].toUpperCase()] * Math.pow(10, +m[1]);
      return { v: num(vv) + " V", short: num(vv) + " V", how: [L("2-character voltage code: digit " + m[1] + " = ×" + pow(m[1]) + ", letter " + m[2].toUpperCase() + " = " + VMAP[m[2].toUpperCase()] + ": " + num(vv) + " V rated voltage.",
        "كود جهد من رمزين: الرقم " + m[1] + " = ×" + pow(m[1]) + "، الحرف " + m[2].toUpperCase() + " = " + VMAP[m[2].toUpperCase()] + ": جهد مقنن " + num(vv) + " V.")] };
    }
    // voltage letter alone
    if (/^[A-Za-z]$/.test(s)) {
      var v1 = vname(s);
      return v1 ? { v: v1 + " V", short: v1 + " V", how: [L("Tantalum voltage letter " + s + " = " + v1 + " V rated voltage.", "حرف جهد التنتالوم " + s + " = جهد مقنن " + v1 + " V.")] } : bad("Not a tantalum voltage letter", "ليس حرف جهد تنتالوم");
    }
    // value code with a voltage letter before or after: 107C, A106, 106 A
    if ((m = s.match(/^([A-Za-z]?)(\d\d)(\d)([A-Za-z]?)$/)) && !(m[1] && m[4])) {
      var ch = m[1] || m[4];
      pf = +m[2] * Math.pow(10, +m[3]);
      how = [L("Value code " + m[2] + m[3] + " in pF: " + m[2] + " followed by " + m[3] + (m[3] === "1" ? " zero" : " zeros") + " = " + num(pf) + " pF = " + capAlso(pf) + ".", "كود القيمة " + m[2] + m[3] + " بالبيكوفاراد: " + m[2] + " ثم " + m[3] + " أصفار = " + num(pf) + " pF = " + capAlso(pf) + ".")];
      var vt = ch ? vname(ch) : null;
      r = { v: farad(pf) + (vt ? "  ·  " + vt + " V" : ""), short: farad(pf) + (vt ? " " + vt + "V" : ""), how: how };
      if (ch && vt) how.push(L("Letter " + ch + " = " + vt + " V rated voltage.", "الحرف " + ch + " = جهد مقنن " + vt + " V."));
      else if (ch) r.note = L("The letter " + ch + " is not a standard tantalum voltage letter; it may be a maker or date code.", "الحرف " + ch + " ليس حرف جهد تنتالوم معياريًا؛ قد يكون كود شركة أو تاريخ.");
      if (ch && /^[GJ]$/i.test(ch)) r.note = L("On a ceramic capacitor " + ch.toUpperCase() + " would be a tolerance (" + tolFor(ch.toUpperCase(), pf) + "). On a tantalum it is the voltage.", "على مكثف سيراميكي يكون " + ch.toUpperCase() + " سماحية (" + tolFor(ch.toUpperCase(), pf) + "). على التنتالوم هو الجهد.");
      if (ch === "e") { r.alt = [{ v: farad(pf) + "  ·  25 V", why: L("If the letter is a capital E: 25 V.", "إذا كان الحرف E كبيرًا: 25 V.") }]; }
      else if (ch === "E") { r.alt = [{ v: farad(pf) + "  ·  2.5 V", why: L("If the letter is a small e: 2.5 V.", "إذا كان الحرف e صغيرًا: 2.5 V.") }]; }
      return r;
    }
    return bad("Not a recognised tantalum / electrolytic code", "ليس كود تنتالوم / إلكتروليتي معروفًا");
  }

  var DEC = { r: decRes, c: decCap, l: decInd, t: decTan };

  /* ---------- rendering ---------- */
  function outHtml(r) {
    if (!r) return "";
    if (r.bad) return '<div class="kbc-bad">' + esc(r.v) + "</div>";
    var h = '<div class="kbc-v" dir="ltr">' + esc(r.v) + "</div>";
    if (r.also) h += '<div class="kbc-also" dir="ltr">' + esc(r.also) + "</div>";
    if (r.how && r.how.length) h += '<div class="kbc-how"><b>' + L("How it was read", "كيف قُرئ الكود") + "</b>" + r.how.map(function (x) { return "<div>" + esc(x) + "</div>"; }).join("") + "</div>";
    if (r.alt && r.alt.length) h += '<div class="kbc-alt"><b>' + L("Other possible reading", "قراءة أخرى محتملة") + "</b>" + r.alt.map(function (a) { return '<div><span class="kbc-av" dir="ltr">' + esc(a.v) + "</span> " + esc(a.why) + "</div>"; }).join("") + "</div>";
    if (r.note) h += '<div class="kbc-note">' + esc(r.note) + "</div>";
    return h;
  }
  var DIAG0 = {};   // the diagram's example text, to put back when the box is cleared
  function diag(inp, code, r) {
    var card = inp.closest(".card"), svg = card && card.querySelector(".kdiag"), k = inp.dataset.k;
    if (!svg || k === "t") return;
    var t = svg.querySelectorAll("text");
    if (!DIAG0[k]) DIAG0[k] = [].map.call(t, function (x) { return x.textContent; });
    var d = DIAG0[k], ok = r && !r.bad && r.short;
    var want = !ok ? d : k === "l" ? [code, "= " + r.v, d[2]] : [code, r.short, "= " + r.v.split("  ·  ")[0].replace(/ ±1%$/, "")];
    want.forEach(function (w, i) { if (t[i]) t[i].textContent = w; });
  }
  function run(inp) {
    var k = inp.dataset.k, r = DEC[k](inp.value);
    var o = document.getElementById("kbc-o-" + k);
    if (o) o.innerHTML = outHtml(r);
    diag(inp, inp.value.trim(), r);
  }
  var TVOLT = [["e", "2.5 V"], ["G", "4 V"], ["J", "6.3 V"], ["A", "10 V"], ["C", "16 V"], ["D", "20 V"], ["E", "25 V"], ["V", "35 V"], ["H or T", "50 V"]];
  var VCODE = [["0G", "4 V"], ["0J", "6.3 V"], ["1A", "10 V"], ["1C", "16 V"], ["1E", "25 V"], ["1V", "35 V"], ["1H", "50 V"], ["1J", "63 V"], ["2A", "100 V"], ["2C", "160 V"], ["2D", "200 V"], ["2E", "250 V"], ["2V", "350 V"], ["2G", "400 V"], ["2W", "450 V"], ["2J", "630 V"]];
  // tables are also read by tools/codes/export_codes.js for the static /kb/codes/ pages
  window.kbCodes = { run: run, decode: function (k, s) { return DEC[k](s); }, tables: { E96: E96, CAPL: CAPL, TOL: TOL, TVOLT: TVOLT, VCODE: VCODE } };

  var EX = {
    r: ["e.g. 103, 4E7, 01C", "مثال: 103 أو 4E7 أو 01C",
      "103 → 10 kΩ · 4702 → 47 kΩ · 4R7 / 4E7 → 4.7 Ω · 2K2 → 2.2 kΩ · 1M0 → 1 MΩ · R010 → 10 mΩ · 01C → 10 kΩ (EIA-96)"],
    c: ["e.g. 104, J3, 4n7", "مثال: 104 أو J3 أو 4n7",
      "104 → 100 nF · 4n7 → 4.7 nF · 2p2 → 2.2 pF · J3 → 2.2 nF · E4 → 15 nF · 104K → 100 nF ±10%. Most SMD ceramic capacitors are unmarked: measure them."],
    l: ["e.g. 2R2", "مثال: 2R2", "2R2 → 2.2 µH · R36 → 0.36 µH · 101 → 100 µH · 4N7 → 4.7 nH"],
    t: ["e.g. 107C, A106, 1C", "مثال: 107C أو A106 أو 1C",
      "107C → 100 µF 16 V · A106 → 10 µF 10 V · 226J → 22 µF 6.3 V · 1C → 16 V · 47 16V → 47 µF 16 V"]
  };
  var EXAR = {
    c: "معظم مكثفات SMD السيراميكية بدون كتابة: قِسها. أمثلة: ⁦104 → 100 nF · 4n7 → 4.7 nF · 2p2 → 2.2 pF · J3 → 2.2 nF · E4 → 15 nF · 104K → 100 nF ±10%⁩"
  };
  function box(k) {
    return '<input class="tin kbc-in" id="kbc-i-' + k + '" data-k="' + k + '" autocomplete="off" autocapitalize="off" spellcheck="false" oninput="kbCodes.run(this)" placeholder="' + esc(L(EX[k][0], EX[k][1])) + '">' +
      '<div class="kbc-out" id="kbc-o-' + k + '" aria-live="polite"></div>' +
      '<div class="muted kbc-ex" data-k="' + k + '" style="font-size:12px;margin-top:6px">' + esc(isAr() ? (EXAR[k] || "أمثلة: ⁦" + EX[k][2] + "⁩") : EX[k][2]) + "</div>";
  }

  var TT = {
    tan: ["Tantalum / electrolytic code", "كود مكثف التنتالوم / الإلكتروليتي"],
    tanSub: ["Value code + voltage letter on tantalum chips; the 2-character voltage code on electrolytics.", "كود القيمة + حرف الجهد على مكثفات التنتالوم؛ وكود الجهد من رمزين على الإلكتروليتي."],
    pol: ["Polarity: on a tantalum the bar marks PLUS (+). On an aluminium electrolytic the dark stripe or half-black top marks MINUS (−).", "القطبية: على التنتالوم الخط يدل على الموجب (+). على الإلكتروليتي الألمنيوم الشريط الداكن أو النصف الأسود يدل على السالب (−)."],
    tabs: ["Code tables", "جداول الأكواد"],
    tabsSub: ["Letter tables for SMD resistors and capacitors.", "جداول الحروف لمقاومات ومكثفات SMD."],
    t96: ["EIA-96 resistor code: number → value", "كود مقاومات EIA-96: الرقم ← القيمة"],
    tm96: ["EIA-96 multiplier letters", "حروف المضاعف في EIA-96"],
    trkm: ["Letter as the decimal point (resistors)", "الحرف كفاصلة عشرية (مقاومات)"],
    tcap: ["SMD capacitor letter code (EIA-198): letter = value, digit = ×10ⁿ pF", "كود حروف مكثفات SMD (EIA-198): الحرف = القيمة، الرقم = ×10ⁿ pF"],
    tcapn: ["Digit: 0 = ×1, 1 = ×10, 2 = ×100 … 9 = ×0.1 pF. Small a b d e f m n t y are different from capitals.", "الرقم: 0 = ×1، 1 = ×10، 2 = ×100 … 9 = ×0.1 pF. الحروف الصغيرة a b d e f m n t y تختلف عن الكبيرة."],
    tvolt: ["Tantalum voltage letters", "حروف جهد التنتالوم"],
    tvc: ["2-character voltage code (digit = ×10ⁿ)", "كود الجهد من رمزين (الرقم = ×10ⁿ)"],
    ttol: ["Tolerance letters", "حروف السماحية"],
    letter: ["Letter", "الحرف"], value: ["Value", "القيمة"], code: ["Code", "الكود"], mult: ["Multiplier", "المضاعف"], volt: ["Voltage", "الجهد"], tol: ["Tolerance", "السماحية"],
    tolN: ["Below 10 pF the tolerance of B, C, D, F and G is in pF, not %.", "تحت 10 pF تكون سماحية B و C و D و F و G بالبيكوفاراد وليس بالنسبة المئوية."]
  };
  function t(k) { return L(TT[k][0], TT[k][1]); }
  function sp(k) { return '<span class="kbc-t" data-t="' + k + '">' + esc(t(k)) + "</span>"; }
  function mini(head, rows) {
    return '<table class="kbc-tb"><thead><tr>' + head.map(function (h) { return "<th>" + sp(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c) { return '<td dir="ltr">' + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }
  function tables() {
    var e96 = '<div class="kbc-e96" dir="ltr">' + E96.map(function (v, i) { return "<span><b>" + String(i + 1).padStart(2, "0") + "</b> " + v + "</span>"; }).join("") + "</div>";
    var m96 = mini(["letter", "mult"], [["Z", "×0.001"], ["Y or R", "×0.01"], ["X or S", "×0.1"], ["A", "×1"], ["B or H", "×10"], ["C", "×100"], ["D", "×1 000"], ["E", "×10 000"], ["F", "×100 000"]]);
    var rkm = mini(["letter", "value"], [["R or E", "Ω   4R7 = 4.7 Ω"], ["K", "kΩ   2K2 = 2.2 kΩ"], ["M", "MΩ   1M0 = 1 MΩ"], ["L", "mΩ   1L5 = 1.5 mΩ"]]);
    var keys = Object.keys(CAPL);
    var cap = '<div class="kbc-e96 kbc-cap" dir="ltr">' + keys.map(function (k) { return "<span><b>" + k + "</b> " + CAPL[k].toFixed(1) + "</span>"; }).join("") + "</div>";
    var volt = mini(["letter", "volt"], TVOLT);
    var vc = mini(["code", "volt"], VCODE);
    var tol = mini(["letter", "tol"], Object.keys(TOL).map(function (k) { return [k, TOL[k][1] + (TOL[k][0] ? "   (< 10 pF: " + TOL[k][0] + ")" : "")]; }));
    return '<div class="kbc-tabs">' +
      "<details><summary>" + sp("t96") + "</summary>" + e96 + "</details>" +
      "<details><summary>" + sp("tm96") + "</summary>" + m96 + "</details>" +
      "<details><summary>" + sp("trkm") + "</summary>" + rkm + "</details>" +
      "<details><summary>" + sp("tcap") + "</summary>" + cap + '<div class="muted" style="font-size:12px;margin-top:6px">' + sp("tcapn") + "</div></details>" +
      "<details><summary>" + sp("tvolt") + "</summary>" + volt + "</details>" +
      "<details><summary>" + sp("tvc") + "</summary>" + vc + "</details>" +
      "<details><summary>" + sp("ttol") + "</summary>" + tol + '<div class="muted" style="font-size:12px;margin-top:6px">' + sp("tolN") + "</div></details>" +
      "</div>";
  }
  var TAN_SVG = '<svg class="kdiag kbc-tsvg" viewBox="0 0 220 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="40" y="20" width="110" height="40" rx="3" fill="#c9a227" stroke="#7a6514"/><rect x="40" y="20" width="16" height="40" fill="#6b5410" stroke="none"/><text x="104" y="46" text-anchor="middle" fill="#2a2000" font-size="15" font-family="ui-monospace,Consolas,monospace">107C</text><text x="44" y="14" fill="currentColor" font-size="11" font-family="ui-monospace,Consolas,monospace">+</text><text x="158" y="34" fill="currentColor" font-size="11" font-family="ui-monospace,Consolas,monospace">100 µF</text><text x="158" y="50" fill="currentColor" font-size="11" font-family="ui-monospace,Consolas,monospace">16 V</text></svg>';

  var CSS = [
    ".kbc-out{margin-top:10px;min-height:0}",
    ".kbc-v{font-family:var(--mono);font-weight:800;font-size:30px;line-height:1.15;color:var(--accent);word-break:break-word}",
    ".kbc-also{font-family:var(--mono);font-size:14px;color:var(--text);opacity:.85;margin-top:2px}",
    ".kbc-how,.kbc-alt,.kbc-note{font-size:13px;line-height:1.45;margin-top:8px;padding:8px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--line)}",
    ".kbc-how b,.kbc-alt b{display:block;font-size:11.5px;text-transform:uppercase;letter-spacing:.5px;color:var(--muted);margin-bottom:2px}",
    "html[lang=ar] .kbc-how b,html[lang=ar] .kbc-alt b{text-transform:none;letter-spacing:0;font-size:12.5px}",
    ".kbc-alt{border-color:var(--warn,#d9a400)}",
    ".kbc-av{font-family:var(--mono);font-weight:700;font-size:17px;color:var(--warn,#d9a400);margin-inline-end:6px;white-space:nowrap}",
    ".kbc-note{border-style:dashed;color:var(--muted)}",
    ".kbc-bad{margin-top:10px;font-size:14px;color:var(--red,#e5484d);font-weight:600}",
    ".kbc-in{width:220px!important;max-width:100%;font-size:17px!important}",
    "#cc b{font-size:28px!important;font-weight:800;color:var(--accent)}",
    ".kbc-tabs details{border-top:1px solid var(--line);padding:6px 0}.kbc-tabs details:first-child{border-top:0}",
    ".kbc-tabs summary{display:list-item!important;cursor:pointer;font-weight:600;padding:4px 0}",
    ".kbc-e96{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:3px 10px;font-family:var(--mono);font-size:12.5px;margin-top:6px}",
    ".kbc-e96 b{color:var(--accent)}.kbc-cap{grid-template-columns:repeat(auto-fill,minmax(62px,1fr))}",
    ".kbc-tb{margin-top:6px;font-size:13px}.kbc-tb td{font-family:var(--mono)}",
    "html[dir=rtl] .kbc-v,html[dir=rtl] .kbc-also{text-align:right}",
    "@media(max-width:600px){.kbc-v{font-size:26px}.kbc-in{width:100%!important}}"
  ].join("\n");

  function addCss() {
    if (document.getElementById("kbc-css")) return;
    var st = document.createElement("style"); st.id = "kbc-css"; st.textContent = CSS; document.head.appendChild(st);
  }

  /* ---------- wire into the page ---------- */
  // other pages (Boardview) load this file for kbCodes.decode only: no Calculators page to wire into there
  if (typeof views === "undefined" || !views || typeof views.tools !== "function") return;
  var orig = views.tools;
  views.tools = function () {
    var h = orig.apply(this, arguments);
    if (typeof h !== "string") return h;
    addCss();
    var hit = 0;
    [["rc", "r"], ["cp", "c"], ["lc", "l"]].forEach(function (p) {
      var re = new RegExp('<input class="tin" id="' + p[0] + '"[^>]*>\\s*<b id="' + p[0] + 'o"[^>]*></b><div class="muted"[^>]*>[^<]*</div>');
      h = h.replace(re, function () { hit++; return box(p[1]); });
    });
    if (hit < 3 && window.console) console.warn("kb-codes: " + (3 - hit) + " decoder box(es) not found in views.tools");
    // new boxes go after the capacitor card
    var add = '<div class="card"><b>' + sp("tan") + '</b><div class="muted" style="font-size:12.5px;margin-top:4px">' + sp("tanSub") + "</div>" + TAN_SVG +
      '<div style="margin-top:8px">' + box("t") + '</div><div class="kbc-note" style="margin-top:10px">' + sp("pol") + "</div></div>" +
      '<div class="card"><b>' + sp("tabs") + '</b><div class="muted" style="font-size:12.5px;margin:4px 0 6px">' + sp("tabsSub") + "</div>" + tables() + "</div>";
    var at = h.indexOf('id="kbc-o-c"');
    // the example line, then the box wrapper and the card itself close
    var cardEnd = at < 0 ? -1 : h.indexOf("</div></div></div>", h.indexOf('class="muted kbc-ex" data-k="c"', at));
    if (cardEnd >= 0) { cardEnd += "</div></div></div>".length; h = h.slice(0, cardEnd) + "\n  " + add + h.slice(cardEnd); }
    return h;
  };
  views.tools.__kbc = 1;
  for (var k in orig) if (Object.prototype.hasOwnProperty.call(orig, k)) views.tools[k] = orig[k];

  // the Arabic / English switch does not redraw the page: swap our own text and results
  function sync() {
    document.querySelectorAll(".kbc-t").forEach(function (x) { var k = x.dataset.t; if (TT[k]) x.textContent = t(k); });
    document.querySelectorAll(".kbc-ex").forEach(function (x) { var k = x.dataset.k; x.textContent = isAr() ? (EXAR[k] || "أمثلة: ⁦" + EX[k][2] + "⁩") : EX[k][2]; });
    document.querySelectorAll(".kbc-in").forEach(function (i) { var k = i.dataset.k; i.placeholder = L(EX[k][0], EX[k][1]); if (i.value) run(i); });
  }
  try { new MutationObserver(function () { setTimeout(sync, 0); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] }); } catch (e) {}
})();
