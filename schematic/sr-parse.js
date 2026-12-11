/* Shubietah Schematic Reader: rule-based parser (no AI, no network).
   Input: text items read from a schematic (PDF text layer or OCR words), each
   {s, x, y, w, h, page, src:"text"|"ocr", conf}. x/y are the top-left corner of
   the item in page units (y grows downward), h is the text height.
   Output: parts (ref, value, meaning, how it was read), power rails, ground nets
   and unknown designator-like labels. Nothing is guessed: a part whose value is
   not printed next to it gets value "unknown"; a label whose prefix is not in
   the table below goes to "unknown" for the user to label.
   Works in the browser (window.SRParse) and in Node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SRParse = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Designator prefixes. Longest prefix wins. sym = kb-visuals symbol key.
  // valueKinds = which printed values may belong to this part.
  const PREFIX = {
    R:   { m: "Resistor", sym: "res", v: ["ohm"] },
    PR:  { m: "Resistor (power section)", sym: "res", v: ["ohm"] },
    RN:  { m: "Resistor network", sym: "res", v: ["ohm", "pn"] },
    RP:  { m: "Resistor network", sym: "res", v: ["ohm", "pn"] },
    RA:  { m: "Resistor array", sym: "res", v: ["ohm", "pn"] },
    RM:  { m: "Resistor array", sym: "res", v: ["ohm", "pn"] },
    VR:  { m: "Variable resistor / trimmer", sym: "res", v: ["ohm", "pn"] },
    RT:  { m: "Thermistor", sym: "res", v: ["ohm", "pn"] },
    NTC: { m: "NTC thermistor", sym: "res", v: ["ohm", "pn"] },
    PTC: { m: "PTC resettable fuse / thermistor", sym: "fuse", v: ["amp", "ohm", "pn"] },
    MOV: { m: "Varistor (surge protector)", sym: "res", v: ["volt", "pn"] },
    C:   { m: "Capacitor", sym: "cap", v: ["farad"] },
    PC:  { m: "Capacitor (power section)", sym: "cap", v: ["farad"] },
    CE:  { m: "Electrolytic capacitor", sym: "capel", v: ["farad"] },
    L:   { m: "Inductor / coil", sym: "ind", v: ["henry", "pn"] },
    PL:  { m: "Inductor (power section)", sym: "ind", v: ["henry", "pn"] },
    FB:  { m: "Ferrite bead", sym: "ind", v: ["bead", "ohm", "pn"] },
    D:   { m: "Diode", sym: "diode", v: ["pn"] },
    PD:  { m: "Diode (power section)", sym: "diode", v: ["pn"] },
    ZD:  { m: "Zener diode", sym: "diode", v: ["pn", "volt"] },
    DZ:  { m: "Zener diode", sym: "diode", v: ["pn", "volt"] },
    LED: { m: "LED", sym: "diode", v: ["pn"] },
    Q:   { m: "Transistor / MOSFET", sym: "mosfet", v: ["pn"] },
    PQ:  { m: "MOSFET / transistor (power section)", sym: "mosfet", v: ["pn"] },
    U:   { m: "IC (integrated circuit)", sym: "ic", v: ["pn"] },
    PU:  { m: "IC (power section)", sym: "ic", v: ["pn"] },
    IC:  { m: "IC (integrated circuit)", sym: "ic", v: ["pn"] },
    J:   { m: "Connector / jack", sym: "conn", v: ["pn"] },
    PJ:  { m: "Connector / jumper (power section)", sym: "conn", v: ["pn"] },
    CN:  { m: "Connector", sym: "conn", v: ["pn"] },
    CON: { m: "Connector", sym: "conn", v: ["pn"] },
    P:   { m: "Connector / header (check: P can also be a page number)", sym: "conn", v: ["pn"], weak: true },
    JP:  { m: "Jumper / solder bridge", sym: "conn", v: ["pn"] },
    F:   { m: "Fuse", sym: "fuse", v: ["amp", "pn"] },
    PF:  { m: "Fuse (power section)", sym: "fuse", v: ["amp", "pn"] },
    Y:   { m: "Crystal / resonator", sym: "ic", v: ["hz", "pn"] },
    X:   { m: "Crystal / oscillator", sym: "ic", v: ["hz", "pn"] },
    XTAL:{ m: "Crystal", sym: "ic", v: ["hz", "pn"] },
    OSC: { m: "Oscillator", sym: "ic", v: ["hz", "pn"] },
    T:   { m: "Transformer", sym: "ind", v: ["pn"] },
    TR:  { m: "Transformer", sym: "ind", v: ["pn"] },
    K:   { m: "Relay", sym: "ic", v: ["pn"] },
    RLY: { m: "Relay", sym: "ic", v: ["pn"] },
    SW:  { m: "Switch / button", sym: "conn", v: ["pn"] },
    S:   { m: "Switch / button", sym: "conn", v: ["pn"], weak: true },
    TP:  { m: "Test point", sym: "conn", v: [] },
    BT:  { m: "Battery / coin cell", sym: "batt", v: ["volt", "pn"] },
    BAT: { m: "Battery", sym: "batt", v: ["volt", "pn"] },
    LS:  { m: "Speaker", sym: "conn", v: ["pn"] },
    BZ:  { m: "Buzzer", sym: "conn", v: ["pn"] },
    SP:  { m: "Speaker", sym: "conn", v: ["pn"] },
    MIC: { m: "Microphone", sym: "conn", v: ["pn"] },
    ANT: { m: "Antenna", sym: "conn", v: ["pn"] },
    H:   { m: "Mounting hole", sym: "conn", v: [], weak: true },
    MH:  { m: "Mounting hole", sym: "conn", v: [] },
    FID: { m: "Fiducial (board marker)", sym: "conn", v: [] },
    M:   { m: "Motor / module", sym: "ic", v: ["pn"], weak: true },
    PS:  { m: "Power supply module", sym: "ic", v: ["pn"] },
    LD:  { m: "LED", sym: "diode", v: ["pn"] },
    FET: { m: "MOSFET", sym: "mosfet", v: ["pn"] },
    BUT: { m: "Push button", sym: "conn", v: ["pn"] },
    FUSE:{ m: "Fuse", sym: "fuse", v: ["amp", "pn"] },
  };
  // J + letters + digits (JUSBC1, JDIMM1, JLVDS1) is a common laptop connector style.
  const J_WORD = /^J[A-Z]{2,6}\d{1,3}$/;
  let PREFIXES = Object.keys(PREFIX).sort((a, b) => b.length - a.length);
  // User-taught prefixes (from the page's "label" boxes): {BUT: "Push button"}.
  let EXTRA = {};
  function setExtra(extra) {
    EXTRA = {};
    for (const [k, m] of Object.entries(extra || {})) if (/^[A-Z]{1,5}$/.test(k) && !PREFIX[k]) EXTRA[k] = { m: String(m).slice(0, 60), sym: "ic", v: ["ohm", "farad", "henry", "pn", "hz", "amp", "volt"], user: true };
    PREFIXES = Object.keys(PREFIX).concat(Object.keys(EXTRA)).sort((a, b) => b.length - a.length);
  }
  const PX = (p) => PREFIX[p] || EXTRA[p];
  const REF_RE = /^([A-Z]{1,4})(\d{1,4})([A-H])?$/;
  // Things shaped like refs that are not parts.
  const NOT_REF = /^(DDR\d|LPDDR\d|USB\d|PCIE\d|SATA\d|HDMI\d|GPIO\d+|ADC\d+|PWM\d+|UART\d|SPI\d|I2C\d|CH\d+|AIN\d+|PA\d+|PB\d+|PC\d+|PD\d+|PE\d+|PF\d+|PG\d+|PH\d+|PI\d+|SD\d|TX\d|RX\d|PIN\d+|REV[A-Z0-9]*|V\d+|A\d+|B\d+|E\d+|G\d+|N\d+|O\d+|W\d+|Z\d+)$/;

  const RATING_V = new Set(["2.5", "4", "6.3", "10", "16", "20", "25", "35", "50", "63", "100", "160", "200", "250", "400", "450", "500", "630", "1000", "1KV", "2KV"]);

  function prefixOf(code) {
    for (const p of PREFIXES) if (code === p) return p;
    return null;
  }

  // Laptop schematics (Compal, Quanta, Wistron, Framework) often add a zone
  // letter or two after the type letter: RC204, UT9, QK3, PUX1. These are only
  // accepted when the document uses that style a lot (see detectZones).
  const ZONE_RE = /^(P?[RCLQUDJF])([A-Z]{1,2})(\d{1,4})([A-H])?$/;
  const ZONE_STOP = /^(USB|CLK|CLKOUT|CS|CK|DQ|DM|LDO|LED|LCD|CEC|CAN|CPU|COM|DP|DDR|DDC|DC|DMIC|JTAG|RST|RX|TX|UART|SCL|SDA|SPI|SMB|QSPI|UBS|RCLK|CA|CB|CD|CE|CH|CN|CON|FB|JP|LS|RN|RP|RA|RM|RT|PR|PC|PL|PQ|PU|PD|PJ|PF|UV|UL)$/;
  function detectZones(words) {
    // type letter -> zone code -> labels. Signal names (DQ0..DQ63, USR0..3) use one
    // code each; real zoned boards use many codes (RC, RV, RE, RW, RG...).
    const seen = new Map();
    for (const w of words) {
      const m = ZONE_RE.exec(w.s);
      if (!m || prefixOf(m[1] + m[2]) || ZONE_STOP.test(m[2]) || ZONE_STOP.test(m[1] + m[2])) continue;
      if (!seen.has(m[1])) seen.set(m[1], new Map());
      const z = seen.get(m[1]);
      if (!z.has(m[2])) z.set(m[2], new Set());
      z.get(m[2]).add(w.s);
    }
    const on = new Set();
    for (const [k, z] of seen) {
      const codes = [...z.values()].filter((v) => v.size >= 1).length;
      const total = [...z.values()].reduce((n, v) => n + v.size, 0);
      if (codes >= 3 && total >= 4) on.add(k);
    }
    if (!on.has("R") && !on.has("C")) on.clear();
    return on;
  }
  // Is this token a reference designator? Returns {ref, base, unit, prefix} or null.
  function parseRef(tok, zones) {
    const t = tok.replace(/[,;:]$/, "");
    if (zones && zones.size) {
      const z = ZONE_RE.exec(t);
      if (z && zones.has(z[1]) && !prefixOf(z[1] + z[2]) && !ZONE_STOP.test(z[1] + z[2]) && !ZONE_STOP.test(z[2]))
        return { ref: t, base: z[1] + z[2] + z[3], unit: z[4] || "", prefix: z[1], zone: z[2] };
    }
    if (J_WORD.test(t) && !/^J(TAG|UMP)/.test(t)) return { ref: t, base: t, unit: "", prefix: "J" };
    const m = REF_RE.exec(t);
    if (!m) return null;
    const p = prefixOf(m[1]);
    if (!p) return null;
    // PC/PD/PE... port pins collide with laptop power prefixes: needs 3+ digits
    // for the P-prefixed two-letter codes (PR123, PC456) as laptop boards use.
    if (/^P[A-Z]$/.test(p) && m[2].length < 2) return null;
    if (NOT_REF.test(m[1] + m[2]) && !/^(R|C|L|D|Q|U|J|F|PR|PC|PL|PQ|PU|PD|PJ|PF)$/.test(p)) return null;
    if (m[2] === "0" || /^0\d/.test(m[2])) return null;
    // package codes printed after a value (C0603, R0402, C1206) are not parts
    if (/^(R|C|L)$/.test(p) && /^(0201|0402|0603|0805|1206|1210|1812|2010|2512)$/.test(m[2]) && !m[3]) return null;
    return { ref: t, base: m[1] + m[2], unit: m[3] || "", prefix: p };
  }
  // A designator-shaped word with a prefix we do not know (for the "unknown" list).
  // Common signal and pin names that look like labels but are not parts.
  const SIGNAL = /^(GPI|GPO|TXD|RXD|TX|RX|VSS|VDD|VCC|IO|CS|EN|INT|SDA|SCL|CLK|DAT|DQ|DQS|BA|AD|ADC|DAC|PWM|SPI|SMB|SML|LED|IN|OUT|NC|MA|SA|SD|DM|ODT|CKE|CK|RAS|CAS|WE|BL|HS|VS|DP|DN|CH|AIN|COM|SEG|SW|KSI|KSO|LAD|LPC|PCIE|PERP|PERN|PETP|PETN|USB|HDMI|EDP|DDI|PH|PA|PB|PC|PD|PE|PF|PG|PI|PJ|PK|PL|PM|PN|PO|PP|PQ|SDQ|SDR|SDE|AA|AB|AC|AD|AE|AF|AG|AH|AJ|AK|AL|AM|AN|AP|AR|AT|AU|AV|AW|AY|BB|BC|BD|BE|BF|BG|BH|BJ|BK|BL|BM|BN|BP|BR|BT|BU|BV|BW|BY)$/;
  function looksLikeUnknownRef(tok) {
    const m = /^([A-Z]{1,3})(\d{1,4})$/.exec(tok);
    if (!m || prefixOf(m[1])) return false;
    if (NOT_REF.test(tok) || SIGNAL.test(m[1])) return false;
    return true;
  }

  // ---- values ----
  const MULT = { p: 1e-12, n: 1e-9, u: 1e-6, "µ": 1e-6, "μ": 1e-6, m: 1e-3, "": 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };
  function num(s) { return parseFloat(s.replace(",", ".")); }
  function fmt(v, unit) {
    if (!isFinite(v)) return "";
    if (v === 0) return "0" + unit;
    const steps = unit === "Ω" ? [[1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"]]
      : [[1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
    for (const [f, p] of steps) if (Math.abs(v) >= f * 0.9999 || f === steps[steps.length - 1][0]) {
      const n = +(v / f).toPrecision(4);
      return n + p + unit;
    }
    return v + unit;
  }
  // Classify a single word as a value. Returns {kind, norm, num, detail} or null.
  function parseValue(raw) {
    let t = raw.trim().replace(/[,;]$/, "");
    if (!t || t.length > 40) return null;
    const up = t.toUpperCase();
    if (/^(NC|DNP|DNI|NF|NM|N\/A|NOPOP|NOSTUFF|@?NC)$/.test(up)) return { kind: "dnp", norm: "not fitted (" + t + ")", num: NaN, detail: "" };
    // split main value from tolerance / package / voltage details
    const parts = t.split(/[\/_\s,]+/).filter(Boolean);
    let main = parts[0], detail = parts.slice(1).join(" ");
    // Compal style 0.1U_0402_16V7K / 10K_0402_1%
    let m;
    // bead 120R@100MHz, 600R/100MHz
    if ((m = /^(\d+(?:[.,]\d+)?)\s*(R|Ω|OHM)?\s*@\s*(\d+)\s*MHZ$/i.exec(t)) || (m = /^(\d+(?:[.,]\d+)?)(R|Ω)[\/_](\d+)MHZ$/i.exec(t)))
      return { kind: "bead", norm: num(m[1]) + "Ω@" + m[3] + "MHz", num: num(m[1]), detail: "" };
    // resistor 4K7 / 2R2 / 0R / 100R / 10K / 1M / 4.7k / 0.03R / 10Ω / 10 ohm
    if ((m = /^(\d+)([RKM])(\d+)$/i.exec(main))) {
      const mul = m[2].toUpperCase() === "R" ? 1 : m[2].toUpperCase() === "K" ? 1e3 : 1e6;
      const v = num(m[1] + "." + m[3]) * mul;
      return { kind: "ohm", norm: fmt(v, "Ω"), num: v, detail };
    }
    if ((m = /^(\d+(?:[.,]\d+)?)\s*(R|K|M|MEG|Ω|OHMS?|KΩ|MΩ|KOHMS?|MOHMS?)$/i.exec(main))) {
      const u = m[2].toUpperCase();
      // "M" alone could be milli; on schematics resistor "1M" means mega.
      const mul = /^K/.test(u) ? 1e3 : /^(M|MEG|MΩ|MOHM)/.test(u) ? 1e6 : 1;
      const v = num(m[1]) * mul;
      return { kind: "ohm", norm: fmt(v, "Ω"), num: v, detail };
    }
    // capacitor 100nF / 0.1uF / 10u / 4u7 / 22pF / 0.1U / 1000uF
    if ((m = /^(\d+)([PNUµμ])(\d+)F?$/i.exec(main))) {
      const v = num(m[1] + "." + m[3]) * MULT[m[2].toLowerCase()];
      return { kind: "farad", norm: fmt(v, "F"), num: v, detail };
    }
    if ((m = /^(\d+(?:[.,]\d+)?)\s*([PNUµμ])F?$/i.exec(main)) || (m = /^(\d+(?:[.,]\d+)?)\s*(m)F$/.exec(main))) {
      const v = num(m[1]) * MULT[m[2] === "m" ? "m" : m[2].toLowerCase()];
      return { kind: "farad", norm: fmt(v, "F"), num: v, detail };
    }
    if ((m = /^(\d+(?:[.,]\d+)?)\s*F$/.exec(main)) && num(m[1]) <= 10) {
      return { kind: "farad", norm: num(m[1]) + "F", num: num(m[1]), detail };
    }
    // inductor 4.7uH / 10UH / 1u5H / 100nH
    if ((m = /^(\d+(?:[.,]\d+)?)\s*([NUµμm])H$/i.exec(main)) || (m = /^(\d+)([NUµμ])(\d+)H$/i.exec(main))) {
      const v = (m[3] ? num(m[1] + "." + m[3]) : num(m[1])) * MULT[m[2] === "m" ? "m" : m[2].toLowerCase()];
      return { kind: "henry", norm: fmt(v, "H"), num: v, detail };
    }
    // frequency 32.768KHz / 24MHz / 25.000MHZ
    if ((m = /^(\d+(?:[.,]\d+)?)\s*(K|M|G)?HZ$/i.exec(main))) {
      const v = num(m[1]) * MULT[(m[2] || "").toUpperCase() === "K" ? "k" : (m[2] || "").toUpperCase()];
      return { kind: "hz", norm: (m[2] ? num(m[1]) + m[2].toUpperCase().replace("K", "k") : num(m[1])) + "Hz", num: v, detail };
    }
    // current 2A / 500mA / 1.5A
    if ((m = /^(\d+(?:[.,]\d+)?)\s*(m)?A$/i.exec(main))) {
      const v = num(m[1]) * (m[2] ? 1e-3 : 1);
      return { kind: "amp", norm: (m[2] ? num(m[1]) + "mA" : num(m[1]) + "A"), num: v, detail };
    }
    // voltage 5.1V (zener) / 16V rating
    if ((m = /^(\d+(?:[.,]\d+)?)V$/i.exec(main))) return { kind: "volt", norm: num(m[1]) + "V", num: num(m[1]), detail };
    // part number: letters and digits, at least 4 chars, at least one digit and one letter
    const seg = t.split(/[\/(_]/)[0];
    if (/^[A-Z0-9][A-Z0-9][A-Z0-9\-\.\/#+,*()_]{2,}$/i.test(t) && seg.length >= 5 && (seg.match(/\d/g) || []).length >= 2 && (seg.match(/[A-Z]/gi) || []).length >= 2
        && !/^(PIN|NET|PAGE|SHEET|REV|GPIO|ADC|DATA|ADDR|PORT|SOT|SOD|SOIC|SOP|SSOP|TSSOP|MSOP|QFN|DFN|BGA|LGA|QFP|LQFP|TQFP|WSON|SON|TO\d|DPAK|SMA|SMB|SMC|CASE)/i.test(t)
        && !/,/.test(t) && !parseRef(seg) && !/^[A-Z]{1,4}\d{1,4}$/.test(seg) && !/^(VSS|VDD|VCC|NC|GND|DNC|RSVD)/i.test(seg) && !/^\d+(\.\d+)?[A-Z]?$/i.test(seg) && !/^0X[0-9A-F]/i.test(seg))
      return { kind: "pn", norm: seg.length < t.length && /_/.test(t) ? seg : t, num: NaN, detail: seg.length < t.length && /_/.test(t) ? t.slice(seg.length + 1).replace(/_/g, " ") : "" };
    return null;
  }

  // ---- nets ----
  const GND_RE = /^(GND|AGND|DGND|PGND|SGND|CGND|GNDA|GNDD|GNDPWR|GND_[A-Z0-9_]+|[A-Z0-9]+_GND|VSS|VSSA|VSS_[A-Z0-9_]+|EARTH|CHASSIS|PE|SHIELD|GND\d)$/i;
  function railKind(tok) {
    const t = tok.replace(/[,;]$/, "");
    if (t.length < 2 || t.length > 32) return null;
    if (t === "pe" || t === "Pe") return null;
    if (GND_RE.test(t)) return "gnd";
    // +5V, +3V3_ALW, +VCC_CORE; not "+4" or "+BU" (OCR noise, signs on test points)
    if (/^\+[A-Z0-9][A-Z0-9_.\-]*$/i.test(t) && /^\+(\d+(\.\d+)?V|\d+V\d|V[A-Z]{1,}|[A-Z0-9_.\-]{4,})/i.test(t) && !/^\+\d+$/.test(t)) return "rail";
    if (/^\+/.test(t)) return null;
    if (/^(\d+V\d+|\d+(\.\d+)?V)[_A-Z0-9]*$/i.test(t)) {
      // bare 16V / 50V with no rail suffix: usually a capacitor rating
      const bare = /^(\d+(?:\.\d+)?)V$/i.exec(t);
      if (bare && RATING_V.has(bare[1])) return "rating";
      return "rail";
    }
    if (/^P{1,2}\d+V\d*[_A-Z0-9]*$/i.test(t)) return "rail";
    if (/^V(CC|DD|IN|BAT|BUS|SYS|CORE|IO|REF|PP|DDQ|TT|CCIO|CCSA|CCGT|NN|CHG|ADP|MAIN|LED|BL|LCD|DC|SUP|PWR|PA)[A-Z0-9_.\-]*$/i.test(t) && !/(_EN|_ON|_OK|_PG|_GOOD|_DET|_SENSE|_SNS|_FB|_SW)$/i.test(t)) return "rail";
    if (/^(DCIN|DC_IN|ADP_IN|ADAPTER|B\+|BATT\+|VBATT)$/i.test(t)) return "rail";
    return null;
  }

  // ---- words ----
  // Split multi-word items into words with estimated positions.
  function toWords(items) {
    const out = [];
    for (const it of items) {
      const s = String(it.s || "");
      if (!s.trim()) continue;
      const len = s.length || 1;
      const fs = it.fs || (it.vertical ? it.w : it.h) || 6;
      // Notes and revision history ("Changed R45 to 22 Ohms") mention parts in
      // sentences; those are not symbols on the drawing.
      const prose = (s.match(/\S+/g) || []).length >= 5;
      const re = /\S+/g; let m;
      while ((m = re.exec(s))) {
        const a = m.index / len, b = (m.index + m[0].length) / len;
        const w = { ...it, s: m[0], fs, prose };
        if (it.vertical) {
          // text runs up the page (dir -1, the usual CAD rotation) or down (dir 1)
          w.y = it.dir === 1 ? it.y + a * it.h : it.y + (1 - b) * it.h;
          w.h = it.h * (b - a);
        } else { w.x = it.x + a * it.w; w.w = it.w * (b - a); }
        out.push(w);
      }
    }
    return out;
  }
  function center(w) { return [w.x + w.w / 2, w.y + w.h / 2]; }

  // pdf.js text content -> items in viewport units (y down). tx = Util.transform(viewport.transform, item.transform)
  function itemFromPdfjs(str, tx, width, scale, page) {
    const a = tx[0], b = tx[1], c = tx[2], d = tx[3], e = tx[4], f = tx[5];
    const fs = Math.hypot(c, d) || Math.hypot(a, b);
    const len = (width || 0) * scale;
    const ang = Math.atan2(b, a) * 180 / Math.PI;
    if (Math.abs(ang) < 30 || Math.abs(ang) > 150) {
      return { s: str, x: Math.abs(ang) > 150 ? e - len : e, y: f - fs, w: len, h: fs, fs, page, src: "text" };
    }
    // viewport y grows down: ang -90 means text runs up the page
    if (ang < 0) return { s: str, x: e - fs, y: f - len, w: fs, h: len, fs, page, src: "text", vertical: true, dir: -1 };
    return { s: str, x: e, y: f, w: fs, h: len, fs, page, src: "text", vertical: true, dir: 1 };
  }

  // BGA ball names (A1, R2, T14...) and pin-number lists are printed as tight
  // stacks of short letter+number labels inside IC symbols. A real designator
  // is never packed that tightly against two others in the same column.
  function markPinColumns(words) {
    const out = new Set();
    const idx = [];
    words.forEach((w, i) => { if (/^[A-Z]{1,2}\d{1,2}$/.test(w.s)) idx.push(i); });
    // Labels in a column share their left edge, right edge or centre (text
    // alignment varies by CAD program), so group by each of the three.
    const keys = (w) => w.vertical
      ? ["vt" + Math.round(w.y), "vb" + Math.round(w.y + w.h), "vc" + Math.round(w.y + w.h / 2)]
      : ["hl" + Math.round(w.x), "hr" + Math.round(w.x + w.w), "hc" + Math.round(w.x + w.w / 2)];
    const groups = new Map();
    for (const i of idx) for (const k0 of keys(words[i])) { const k = words[i].page + ":" + k0; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
    for (const list of groups.values()) {
      if (list.length < 3) continue;
      const pos = (i) => words[i].vertical ? words[i].x : words[i].y;
      list.sort((a, b) => pos(a) - pos(b));
      for (let n = 0; n < list.length; n++) {
        const w = words[list[n]], fs = w.fs || 6;
        let close = 0;
        for (let m = Math.max(0, n - 2); m <= Math.min(list.length - 1, n + 2); m++)
          if (m !== n && Math.abs(pos(list[m]) - pos(list[n])) <= 2.4 * fs) close++;
        if (close >= 2) out.add(list[n]);
      }
    }
    return out;
  }

  // Main entry.
  function parse(items, opts) {
    opts = opts || {};
    setExtra(opts.extraPrefixes);
    const words = toWords(items);
    const pinLike = markPinColumns(words);
    const zones = opts.zones === false ? new Set() : detectZones(words);
    const refs = [], vals = [], rails = new Map(), unknown = new Map();
    for (let wi = 0; wi < words.length; wi++) {
      const w = words[wi];
      const tok = w.s.replace(/[()\[\]{}]/g, "");
      if (w.prose) continue;
      const r = parseRef(tok, zones);
      if (r) { refs.push({ ...r, w, pinLike: pinLike.has(wi) }); continue; }
      if (pinLike.has(wi)) continue;
      const rk = railKind(tok);
      if (rk === "gnd" || rk === "rail") {
        const key = tok.replace(/[,;]$/, "").toUpperCase();
        const e = rails.get(key) || { name: tok.replace(/[,;]$/, ""), kind: rk, count: 0, pages: new Set(), src: new Set(), conf: [] };
        e.count++; e.pages.add(w.page || 1); e.src.add(w.src || "text"); if (w.conf != null) e.conf.push(w.conf);
        rails.set(key, e);
        continue;
      }
      const v = parseValue(tok);
      if (v) { vals.push({ ...v, w, raw: tok, used: false }); continue; }
      if (looksLikeUnknownRef(tok)) {
        const e = unknown.get(tok) || { label: tok, count: 0, pages: new Set(), src: new Set() };
        e.count++; e.pages.add(w.page || 1); e.src.add(w.src || "text"); unknown.set(tok, e);
      }
    }
    // Block diagrams label boxes with page numbers (P38 = see page 38). On a page
    // with many P-numbers and no resistors or capacitors, P-numbers are page refs.
    const pageInfo = new Map();
    for (const r of refs) {
      const e = pageInfo.get(r.w.page) || { p: 0, rc: 0 };
      if (r.prefix === "P") e.p++; if (/^(R|C|PR|PC)$/.test(r.prefix)) e.rc++;
      pageInfo.set(r.w.page, e);
    }
    for (let i = refs.length - 1; i >= 0; i--) {
      const e = pageInfo.get(refs[i].w.page);
      // laptop-style documents (zone codes) name connectors J/CN and use Pnn for pages
      if (refs[i].prefix === "P" && ((e.p >= 6 && e.rc === 0) || zones.size)) refs.splice(i, 1);
    }
    // A ref-shaped label in a tight pin/ball column is kept only when a value of
    // the right kind is printed right next to it (stacked series resistors).
    for (let i = refs.length - 1; i >= 0; i--) {
      const r = refs[i];
      if (!r.pinLike) continue;
      const kinds = PX(r.prefix).v, h = r.w.fs || 6;
      const ok = kinds.length && vals.some(v => {
        if (v.w.page !== r.w.page || !kinds.includes(v.kind) || !!v.w.vertical !== !!r.w.vertical) return false;
        const gx = Math.max(0, v.w.x - (r.w.x + r.w.w), r.w.x - (v.w.x + v.w.w));
        const gy = Math.max(0, v.w.y - (r.w.y + r.w.h), r.w.y - (v.w.y + v.w.h));
        return r.w.vertical ? (gy <= 6 * h && gx <= 0.6 * h) : (gx <= 6 * h && gy <= 0.6 * h);
      });
      if (!ok) refs.splice(i, 1);
    }
    // Candidate pairs ref <-> value.
    const geo = (r, v) => {
      const h = Math.max(r.w.fs || 6, 1);
      const gx = Math.max(0, v.w.x - (r.w.x + r.w.w), r.w.x - (v.w.x + v.w.w));
      const gy = Math.max(0, v.w.y - (r.w.y + r.w.h), r.w.y - (v.w.y + v.w.h));
      const left = v.w.x + v.w.w <= r.w.x, above = v.w.y + v.w.h <= r.w.y;
      let d = Math.hypot(gx * (left ? 1.5 : 1), gy * (above ? 1.5 : 1));
      if (!!v.w.vertical !== !!r.w.vertical) d = d * 1.4 + h * 0.5;
      // offset across the text direction, in font heights (x for rotated text, y otherwise)
      const vert = !!r.w.vertical;
      const across = vert ? ((v.w.x + v.w.w / 2) - (r.w.x + r.w.w / 2)) / h : ((v.w.y + v.w.h / 2) - (r.w.y + r.w.h / 2)) / h;
      const alongGap = (vert ? gy : gx) / h;
      return { d, h, across, alongGap, vert, same: !!v.w.vertical === vert };
    };
    const cand = [];
    for (let i = 0; i < refs.length; i++) {
      const r = refs[i], kinds = (PX(r.prefix).weak ? [] : PX(r.prefix).v).concat(/^(R|PR|C|PC|CE|L|PL|FB|D|PD|RN|RP|RA|RM)$/.test(r.prefix) ? ["dnp"] : []);
      const lim = Math.max(r.w.fs || 6, 1) * (opts.radius || 8);
      for (let j = 0; j < vals.length; j++) {
        const v = vals[j];
        if (v.w.page !== r.w.page || !kinds.includes(v.kind)) continue;
        const g = geo(r, v);
        if (g.d <= lim) cand.push({ i, j, g });
      }
    }
    // Assignment: greedy nearest-first, then swap values between two parts when
    // that lowers the total cost (rows of parts where a value sits between refs).
    function assign(costOf) {
      const list = cand.map(c => [costOf(c), c.i, c.j]).sort((a, b) => a[0] - b[0]);
      const cost = new Map(), byRef = new Map(), refVal = new Map(), valRef = new Map();
      for (const [d, i, j] of list) { cost.set(i + ":" + j, d); if (!byRef.has(i)) byRef.set(i, []); byRef.get(i).push(j); }
      for (const [d, i, j] of list) { if (refVal.has(i) || valRef.has(j)) continue; refVal.set(i, j); valRef.set(j, i); }
      const C = (i, j) => cost.get(i + ":" + j);
      for (let pass = 0; pass < 6; pass++) {
        let changed = false;
        for (const [i, js] of byRef) {
          const a = refVal.get(i);
          for (const b of js) {
            if (b === a) continue;
            const k = valRef.get(b);
            if (k == null) { if (a != null && C(i, b) < C(i, a)) { valRef.delete(a); refVal.set(i, b); valRef.set(b, i); changed = true; } continue; }
            if (a == null) continue;
            const ka = C(k, a);
            if (ka == null) continue;
            if (C(i, b) + ka < C(i, a) + C(k, b) - 1e-9) { refVal.set(i, b); valRef.set(b, i); refVal.set(k, a); valRef.set(a, k); changed = true; }
          }
        }
        if (!changed) break;
      }
      return refVal;
    }
    let refVal = assign(c => c.g.d);
    // Self-calibration: a CAD program puts the value at the same offset from the
    // ref every time. Learn the common offsets from this document (per text
    // direction) and re-run the assignment preferring them.
    // Learn only from unambiguous pairs: the ref has one value close by and that
    // value has only this ref close by.
    const near = cand.filter(c => c.g.same && c.g.d <= c.g.h * 3);
    const nRef = new Map(), nVal = new Map();
    for (const c of near) { nRef.set(c.i, (nRef.get(c.i) || 0) + 1); nVal.set(c.j, (nVal.get(c.j) || 0) + 1); }
    const learned = new Map();  // "page|vert" and "all|vert" -> offsets
    const push = (k, x) => { if (!learned.has(k)) learned.set(k, []); learned.get(k).push(x); };
    for (const c of near) if (nRef.get(c.i) === 1 && nVal.get(c.j) === 1) {
      push(refs[c.i].w.page + "|" + c.g.vert, c.g.across); push("all|" + c.g.vert, c.g.across);
    }
    const modeCache = new Map();
    function modesFor(page, vert) {
      const k = page + "|" + vert;
      if (modeCache.has(k)) return modeCache.get(k);
      let xs = learned.get(k) || [];
      if (xs.length < 8) xs = learned.get("all|" + vert) || [];
      let out = [];
      if (xs.length >= 8) {
        const bins = new Map();
        for (const x of xs) { const b = Math.round(x * 2) / 2; bins.set(b, (bins.get(b) || 0) + 1); }
        const top = [...bins].sort((a, b) => b[1] - a[1]).filter(([b, n]) => n >= Math.max(3, xs.length * 0.15)).slice(0, 2);
        out = top.map(([b]) => { const nr = xs.filter(x => Math.abs(x - b) <= 0.5).sort((a, c) => a - c); return nr[nr.length >> 1]; });
      }
      modeCache.set(k, out); return out;
    }
    if (learned.size) {
      refVal = assign(c => {
        const ms = modesFor(refs[c.i].w.page, c.g.vert);
        if (!ms.length || !c.g.same) return c.g.d / c.g.h + 1.5;
        const off = Math.min(...ms.map(m => Math.abs(c.g.across - m)));
        return off + 0.5 * c.g.alongGap;
      });
    }
    for (const j of refVal.values()) vals[j].used = true;
    // Merge instances of the same part (multi-unit ICs, repeats across pages).
    const parts = new Map();
    refs.forEach((r, i) => {
      const key = r.base;
      const p = parts.get(key) || { ref: key, prefix: r.prefix, meaning: PX(r.prefix).m + (r.zone ? " (zone " + r.prefix + r.zone + ", check)" : ""), zone: !!r.zone, sym: PX(r.prefix).sym, weak: !!PX(r.prefix).weak,
        value: null, valueKind: null, valueRaw: null, detail: "", units: new Set(), pages: new Set(), src: new Set(), conf: [], seen: 0, conflicts: [], at: [] };
      if (p.at.length < 20) p.at.push({ page: r.w.page || 1, x: r.w.x, y: r.w.y, w: r.w.w, h: r.w.h });
      p.seen++; if (r.unit) p.units.add(r.unit); p.pages.add(r.w.page || 1); p.src.add(r.w.src || "text"); if (r.w.conf != null) p.conf.push(r.w.conf);
      if (refVal.has(i)) {
        const v = vals[refVal.get(i)];
        if (v.w.conf != null) p.conf.push(v.w.conf);
        p.src.add(v.w.src || "text");
        (p.votes = p.votes || []).push(v);
      }
      parts.set(key, p);
    });
    // Same ref read on several pages: take the value most instances agree on.
    for (const p of parts.values()) {
      if (!p.votes) continue;
      const n = new Map();
      for (const v of p.votes) n.set(v.norm, (n.get(v.norm) || 0) + 1);
      const best = [...n].sort((a, b) => b[1] - a[1])[0][0];
      const v = p.votes.find(x => x.norm === best);
      p.value = v.norm; p.valueKind = v.kind; p.valueRaw = v.raw; p.detail = v.detail;
      p.conflicts = [...new Set(p.votes.filter(x => x.norm !== best).map(x => x.raw))];
    }
    const ord = (a, b) => a.prefix.localeCompare(b.prefix) || (parseInt(a.ref.replace(/^\D+/, "")) - parseInt(b.ref.replace(/^\D+/, ""))) || a.ref.localeCompare(b.ref);
    const howRead = (src, conf) => {
      const ocr = src.has("ocr"), txt = src.has("text");
      const c = conf.length ? Math.round(Math.min(...conf)) : null;
      if (ocr && !txt) return { how: "ocr", label: "OCR" + (c != null ? " (" + c + "% confidence)" : ""), conf: c };
      if (ocr && txt) return { how: "mixed", label: "PDF text + OCR" + (c != null ? " (" + c + "%)" : ""), conf: c };
      return { how: "text", label: "PDF text", conf: null };
    };
    const partList = [...parts.values()].sort(ord).map(p => {
      const hr = howRead(p.src, p.conf);
      return { ref: p.ref, prefix: p.prefix, meaning: p.meaning, sym: p.sym, check: p.weak || p.zone,
        value: p.value || "unknown", valueKind: p.valueKind || "", valueRaw: p.valueRaw || "", detail: p.detail,
        units: [...p.units].sort().join(""), pages: [...p.pages].sort((a, b) => a - b), seen: p.seen,
        conflicts: p.conflicts, how: hr.how, howLabel: hr.label, conf: hr.conf, at: p.at, user: !!PX(p.prefix).user };
    });
    const railList = [...rails.values()].map(e => {
      const hr = howRead(e.src, e.conf);
      return { name: e.name, kind: e.kind, count: e.count, pages: [...e.pages].sort((a, b) => a - b), voltage: railVoltage(e.name), how: hr.how, howLabel: hr.label, conf: hr.conf };
    }).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "gnd" ? 1 : -1) || ((b.voltage ?? -1) - (a.voltage ?? -1)) || a.name.localeCompare(b.name));
    const unknownList = [...unknown.values()].map(e => ({ label: e.label, count: e.count, pages: [...e.pages].sort((a, b) => a - b), how: e.src.has("ocr") ? "ocr" : "text" }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    const stats = {
      words: words.length, parts: partList.length,
      withValue: partList.filter(p => p.value !== "unknown").length,
      rails: railList.filter(r => r.kind === "rail").length, grounds: railList.filter(r => r.kind === "gnd").length,
      unknown: unknownList.length,
    };
    return { parts: partList, rails: railList, unknown: unknownList, stats };
  }
  // Voltage a rail name states, if it states one (+3V3 -> 3.3, P1V05 -> 1.05, +5VALW -> 5).
  function railVoltage(name) {
    let m = /(?:^|[^A-Z0-9])?\+?P{0,2}(\d+)V(\d+)/i.exec(name);
    if (m && /^\+?P{0,2}\d+V\d+/i.test(name.replace(/^\+/, "+"))) return num(m[1] + "." + m[2]);
    m = /^\+?P{0,2}(\d+(?:\.\d+)?)V/i.exec(name);
    if (m) return num(m[1]);
    m = /_(\d+)V(\d+)?/i.exec(name) || /_(\d+(?:\.\d+)?)V/i.exec(name);
    if (m) return num(m[1] + (m[2] ? "." + m[2] : ""));
    return null;
  }
  // Normalise a ground-truth value string the same way (for tests/evaluation).
  function normValue(s) { const v = parseValue(String(s || "")); return v ? v.norm : String(s || "").trim(); }

  // Can this single word be a net label? Not a part reference, a bare number, a value
  // (also "0R(board_mounted)" style values with a note), a capacitor rating, or a word the
  // parser already used as some part's value.
  function isNetLabelWord(w, valueWords) {
    if (!w || w.length < 2 || (valueWords && valueWords.has(w)) || parseRef(w) || /^\d+$/.test(w)) return false;
    const v = parseValue(w); if (v && v.kind !== "pn") return false;
    const head = w.split("(")[0]; if (head !== w && head) { const hv = parseValue(head); if (hv && hv.kind !== "pn") return false; }
    if (railKind(w) === "rating") return false;
    return /[A-Z]/i.test(w);
  }
  return { isNetLabelWord, parse, setExtra, itemFromPdfjs, parseRef, parseValue, railKind, railVoltage, normValue, PREFIX, toWords };
});
