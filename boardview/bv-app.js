/* Shubietah Boardview: viewer, side panel and schematic PDF panel.
 * Everything runs in the browser; board and PDF files are never uploaded.
 * Ideas taken (not code) from OpenBoardView, BoardRipper and TRACE Boardviewer. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const enc = encodeURIComponent;
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };

  /* ================= language ================= */
  const TX = {
    en: {
      title: "Boardview", sub: "Shubietah tools · files stay on your computer", open: "Open board", openPdf: "Open schematic PDF",
      search: "Search part or net (e.g. U7000, PP3V3_S5)", top: "Top", bottom: "Bottom", both: "Both", mirror: "Mirror", rotate: "Rotate",
      fit: "Fit", lines: "Net lines", labels: "Labels", measure: "Measure", clear: "Clear",
      dropH: "Open a boardview file", dropP: "Drop a board file here, or a schematic PDF. The file is read in your browser and is never uploaded.",
      demo: "Try the demo board", dropNote: "Formats with a line through them are encrypted or not supported yet. This site does not host board or schematic files: open your own.",
      tInfo: "Info", tParts: "Parts", tNets: "Nets", tPdf: "Schematic", filter: "Filter", pdfSearch: "Search the schematic",
      fitW: "Fit width", night: "Night", wide: "Wide",
      pdfEmpty: "Open the schematic PDF for this board. Click a part or net on the board and it is found in the schematic. Click a part name in the schematic and it is shown on the board.",
      keys: "Keys: Space flip side · R rotate · X mirror · F fit · N net lines · L labels · M measure · T trace · / search · Tab schematic · Esc clear",
      parts: "parts", pins: "pins", nets: "nets", nails: "test points", format: "Format", file: "File", side: "Side",
      sideT: "Top", sideB: "Bottom", sideO: "Both sides (through-hole)", type: "Type", net: "Net", part: "Part", pin: "Pin",
      tr_same: "Same net", tr_links: "Through links", tr_passive: "Through passives", trMode: "Trace mode",
      trNote_same: "Only this net: the pins listed above are joined by copper, as the board file says.",
      trNote_links: "Also crosses jumpers, fuses, ferrite beads and 0 Ω resistors (value from the file). They join nets at DC but are separate nets; power rails end the path.",
      trNote_passive: "Crosses any series resistor, coil, bead, fuse or jumper. Each step crosses a part, so the next net is a different net, not the same signal. Capacitors are never crossed; power rails end the path.",
      trNoneLinks: "No jumper, fuse, bead or 0 Ω resistor on this net.", hop_jumper: "jumper", hop_fuse: "fuse", hop_bead: "bead", hop_zeroR: "0 Ω", hop_resistor: "resistor", hop_coil: "coil", hop_other: "part",
      zoomPart: "Zoom to part", zoomNet: "Zoom to net", trace: "Trace signal", traceOff: "Stop tracing", traceH: "Signal path", traceNone: "No series resistor, coil, bead, fuse or jumper on this net.", traceHint: "Followed through series parts; power rails end the path, ground is never crossed.", traceMore: "nets", findPdf: "Find in schematic", cases: "Repair cases", partsIcs: "Parts & ICs",
      marking: "Chip marking", markingHint: "Board files have no chip markings. Type the marking printed on the chip to look it up:",
      lookUp: "Look up", notes: "Your notes", notesHint: "Saved in this browser only, for this board file.",
      measured: "Measured", pinsOn: "Parts on this net", testPts: "Test points on this net", gnd: "Ground", rail: "Power rail", sig: "Signal",
      nc: "Not connected", boardNo: "Board number", biosSch: "BIOS & schematics search", casesBoard: "Cases for this board", fromName: "from the file name", kbExact: "The knowledge base has a page for this exact board number.", kbBoardPage: "Board page: faults, test points, fixes", kbRank: "Exact board number first. Links on parts and nets search all cases (related, not board-specific).",
      exportNotes: "Export notes", offSave: "Save for offline use", offUpd: "Update offline copy", offDel: "Remove offline copy", offNo: "Boardview can be saved on this device ({mb} MB) to open with no internet. Your board files are never saved by this.", offYes: "Saved on this device: Boardview opens with no internet (bookmark this page).", offOld: "The offline copy is older than this version.", offBusy: "Saving {n} of {t} files…", offFail: "Could not save the offline copy: {e}", offGone: "Offline copy removed.", probeH: "Where to probe", probe_testpad: "test pad", probe_passive: "passive pad", probe_connector: "connector pin", probe_via: "via", probe_pin: "small pin", probeNote: "From the board file: test pads first, then two-pin passives, connectors, vias, then IC and other pins; the side you are viewing first.", probeMore: "{n} more places on this net", phT: "Board photo", phHelp: "Put a photo of this side under the drawing and line it up with 3 or more points (pins or test points are best). The photo stays on this device.", phOpen: "Open photo of the {side}", phBoth: "Show the top or the bottom to add a photo for that side.", phOpacity: "Photo opacity", phAlign: "Pick points", phDone: "Done", phUndo: "Undo last point", phClear: "Clear points", phRemove: "Remove photo", phNot: "Not aligned yet: placed to fit the board outline only.", phFew: "{n} of 3 points picked.", phExact: "Aligned with 3 points. 3 points always fit exactly, so the error is not known: add a 4th point to measure it.", phFit: "Aligned with {n} points by you: error {rms} mm rms, worst point {max} mm.", phLine: "These points are on one line. Pick points spread over the board.", phStepB: "Point {k}: click a pin or test point on the drawing.", phStepP: "Point {k}: click the same spot on the photo.", phPt: "Point", phWorst: "largest error: check this point", phByYou: "aligned by you", phErrImg: "This image could not be opened.", tabClose: "Close", tabMax: "{n} boards are open: the board on screen was replaced. Close a tab to keep more.", decT: "Code on the part", decPh_r: "e.g. 103, 4R7, 01C", decPh_c: "e.g. 104, 4n7, J3", decPh_l: "e.g. 2R2, 101", decTan: "Tantalum / electrolytic", decHow: "How it was read", decAlt: "Other possible reading", decNote: "Type the code printed on the part. Decoded with the standard EIA rules (same as Calculators & codes); not checked against the board file or the schematic.", bom: "BOM", bomCsv: "Download BOM (CSV)", bomNone: "not in the file", bomNoneHint: "The board file has no value, part number or footprint for these parts. Check the schematic or the BOM from the maker.", bomFromFile: "from the board file", bomValue: "Value", bomPn: "Part number", bomDev: "Device / footprint", bomRefs: "Parts", bgaT: "Ball map", bgaBalls: "balls", bgaPitch: "pitch", bgaEmpty: "empty places", bgaFile: "Ball names from the board file (row letters A, B, C… without I O Q S X Z; A1 at top left). Click a ball to select it.", bgaPos: "Laid out from the pin positions as drawn (no rotation). The board file has no ball names, so rows and columns are only numbered: check the datasheet for the real names. Click a ball to select it.", bgaMir: "This part is on the bottom: shown mirrored, as Boardview shows the bottom.", thIs: "This is a thermal camera image", thPal: "Colour palette", thPal_iron: "Iron (black, purple, orange, white)", thPal_rainbow: "Rainbow (blue to red)", thPal_white: "White hot", thPal_black: "Black hot", thMin: "Scale low °C", thMax: "Scale high °C", thNote: "Heat is read from the image colours with the palette you pick, not from the camera's own data. Type the lowest and highest °C printed on the image to see estimated temperatures. Text and the scale bar are left out when their colour is not on the palette; white text can look hot on Iron or White hot, so check each spot.", thOff: "Only {n} % of this image has colours of this palette: pick the palette the camera used.", thNone: "Nothing stands out as hotter in this image.", thHot: "Hottest spots", thFromColour: "from image colours", thAlign: "Line up the image (Pick points, 3 or more) to see which parts are under the hot spots.", thLevel: "level {n} % of the image range", thEst: "estimate from the colour and your scale", thOn: "on", thNear: "near", thNoPart: "not on a part (check the alignment)", cmpT: "Compare with another revision", cmpHelp: "Open a second board file (for example another revision of this board). Parts are matched by reference and pin number, nets by name and by their ref.pin endpoints. Positions are not compared. Both files stay on this device.", cmpOpen: "Open second file…", cmpWith: "Compared with", cmpPartsOnlyA: "Parts only in this file", cmpPartsOnlyB: "Parts only in the other file", cmpChanged: "Parts with pin nets changed", cmpSame: "Parts the same", cmpNetsOnlyA: "Nets only in this file", cmpNetsOnlyB: "Nets only in the other file", cmpRenamed: "Nets renamed", cmpExact: "same endpoints", cmpPartial: "≥ 90 % same endpoints", cmpNone: "No differences in parts, pins or nets.", cmpMore: "and {n} more (all in the CSV)", cmpCsv: "Download differences (CSV)", cmpClear: "Close comparison", cmpNoPin: "no pin", cmpFile: "from the files", nothing: "Click a pin or a part. Right-click searches it in the schematic.",
      legendPin: "Pin", legendGnd: "Ground", legendRail: "Power rail", legendNc: "Not connected", legendNail: "Test point", legendNet: "Selected net",
      notFound: "Not found on this board", loading: "Reading…", stop: "Stop", stopped: "Stopped. Open the file again to read it.", pdfLoading: "Opening PDF…", pdfIndex: "Indexing text, page ", pdfNoText: "No text found. This PDF may be a scan; search cannot work on it.",
      hits: "hits", noHits: "No match", measureHint: "Measure: click two points", mm: "mm", mils: "mil",
      unsupported: "Can't open this file", details: "Details for a bug report", more: "Show more", onBoard: "Shown on the board",
      useKey: "Use this key", badKey: "That is not a valid FZ key (44 numbers, checked by parity)", device: "Part number", markingHint2: "Check the part number against the marking on the chip, then look it up:",
      ofPins: "of", pinsShort: "pins", clickToSel: "Click to select", topParts: "on top", botParts: "on bottom", pdfFail: "The PDF viewer could not load.",
      ic: "IC", res: "Resistor", cap: "Capacitor", ind: "Inductor / coil", fet: "Transistor / MOSFET", dio: "Diode", con: "Connector",
      fuse: "Fuse", xtal: "Crystal", fb: "Ferrite bead", sw: "Switch", tp: "Test point", oth: "Part", pinsOf: "Pins",
      tLog: "Log", lgNote: "Readings stay in this browser. They are saved only when you press Save, and nothing is uploaded.",
      lgProject: "Project", lgName: "Name", lgModel: "Board model", lgRev: "Revision", lgSave: "Save", lgSaved: "Saved", lgUnsaved: "Not saved yet", lgExport: "Export file", lgImport: "Open project file",
      lgDelete: "Delete saved project", lgDeleteSure: "Press again to delete", lgDeleted: "Project deleted from this browser", lgFound: "Saved project for this board opened", lgQuota: "This browser's storage is almost full. Export your projects to a file.",
      lgAdd: "Add a reading", lgPick: "Select a pin or a net on the board first.", lgTarget: "On", lgRole: "Kind", lgReading: "My reading", lgReference: "Reference (what it should be)",
      lgMode: "Mode", lgValue: "Value", lgUnit: "Unit", lgState: "Power state", lgProbe: "Black probe on", lgTol: "Tolerance (e.g. 5% or 0.05 V)", lgSource: "Reference from", lgSourceNote: "Where exactly (page, case link…)", lgNotes: "Notes", lgAddBtn: "Add",
      lgNone: "No readings yet.", lgCsv: "CSV", lgUndo: "Undo delete", lgOtherBoard: "This project was saved for a different board file. Readings are shown as saved; check the board before comparing.",
      lgImported: "Project opened from file", lgSavedList: "Projects saved in this browser", lgOpen: "Open", lgReadings: "readings", lgVerified: "checked twice",
      m_voltage: "Voltage", m_resistance: "Resistance", m_diode: "Diode mode", m_continuity: "Continuity", m_frequency: "Frequency", m_scope: "Scope", m_current: "Current", m_other: "Other",
      st_unpowered: "Unpowered", st_off: "Off (charger in)", st_standby: "Standby", st_s0: "Running (S0)", st_charging: "Charging", st_battery: "On battery", st_adapter: "On adapter", st_unknown: "Not noted",
      src_known_good: "Known-good board", src_schematic: "Schematic", src_datasheet: "Datasheet", src_case: "Repair case", src_other: "Other",
      cmp_match: "✓ within tolerance", cmp_outlier: "✗ outside tolerance", cmp_pending: "… nothing to compare", cmp_incompatible: "≠ different conditions",
      why_noRef: "No reference reading for this pin or net.", why_noTol: "The reference has no tolerance, so no verdict.", why_condition: "References exist but with another mode, power state or unit.", why_stateUnknown: "Note the power state to compare.", why_noValue: "No number to compare.",
      tPower: "Power", pwNote: "Read from the board file's connections. What each part does is inferred from its reference, value and wiring; a voltage is shown only when the net name says it. Check against the schematic and the datasheet.",
      pwNone: "No power rails were found by name in this board file.", pwFromName: "from the name", pwNoV: "no voltage in the name", pwPins: "pins", pwTP: "test points",
      pwSources: "Possible sources", pwNoSrc: "No regulator or switch found for this rail in the board file.", pwSeries: "Joined to other rails through", pwFilters: "Filtered supplies fed from here", pwUp: "Upstream rails (through the parts above)", pwSteps: "If this rail is missing, check in this order",
      pwIn: "input", pwCtl: "control signals (by name)", pwVia: "via", pwCycle: "loop", pwConf_medium: "medium confidence", pwConf_low: "low confidence",
      "pk_switcher": "switching regulator", "pk_switcher-fet": "switching stage (transistor)", "pk_linear-or-switch": "linear regulator or load switch", "pk_power-switch": "power switch",
      tAsk: "Assist", asNote: "Answers come from fixed rules that run in this browser (no AI model, nothing is sent). Every line says where it comes from; when the board file cannot tell, it says unknown instead of guessing.",
      asPh: "Ask about this board: why no +3V3 · U7 · U7.3 · next · compare · report", asAsk: "Ask", asQNext: "What to check next", asQCompare: "Compare my readings", asQReport: "Repair report", asQSel: "About the selection",
      tag_board: "board file", tag_inferred: "inferred", tag_measured: "your reading", tag_reference: "your reference", tag_heuristic: "general habit", tag_unknown: "unknown",
      a_noBoard: "Open a board file first.", a_otherBoard: "Your project was saved for a different board file, so readings may not match these pins.",
      a_offBoard: "{n} saved reading(s) are on pins or nets that are not on this board and were left out: {list}.", a_notOnBoard: "{name} is not on this board.",
      a_abstain: "I can only answer about names on this board and a few requests. Try a rail, a part or a pin, for example: {examples}. Or ask: next, compare, report.",
      a_abstainNames: "I can't answer about names that are not on this board. Examples that are on it: {examples}.", a_alsoFound: "Also on this board from your question: {list}.",
      a_netFacts: "{net} joins {pins} pins on {parts} parts and {tp} test points.", a_netGnd: "{net} looks like ground by its name.", a_netRailV: "{net} looks like a power rail; {v} V comes from its name only.",
      a_netRail: "{net} looks like a power rail by its name; the name does not say the voltage.", a_netSig: "What {net} carries is not known from the board file (not a rail or ground by name).",
      a_netParts: "Parts on {net} (pins): {list}{more}.", a_more: " and {more} more",
      a_src_sw: "{part} is probably a switching regulator for {net}: its pin reaches the rail through the coil {coil}. Input: {inputs}. Control signals by name: {controls}. ({conf})",
      a_src_lin: "{part} may be a linear regulator or load switch for {net}: it has pins on {inputs} and {net}; which side is the input is not known. ({conf})",
      a_src_q: "{part} may switch {net} from {inputs}; the gate drive and direction need the schematic. ({conf})",
      a_series: "{part} ({kind}) joins {net} to {other}.", a_noSrc: "No regulator or switch for {net} was found in the board file.",
      a_unkExpected: "The expected voltage of {net}, when it should appear and its enable level are not in the board file. Use the schematic or the datasheet.",
      a_readOn: "{target}: {value} {unit} ({mode}, {state}) — {status}", a_refOn: "{target}: reference {value} {unit} ({mode}, {state}), from {source}{tol}",
      a_shortHint: "Resistance to ground on {net} is below your reference, so look for a short. On many boards a shorted capacitor or the chip it feeds is the cause; the board file cannot say which. Capacitors on {net}: {caps}.",
      a_upBad: "Your reading on {up} (feeds {net} through {via}) is outside tolerance. Start there, before {net}.",
      a_upOk: "The rails that feed {net} were measured within tolerance: {ups}. So look at the parts between them and {net}: the source, its enable and the coil.",
      a_upTodo: "Not measured yet (rails that feed this one): {ups}.", a_steps: "Checks for {net}, in order:", a_stepDone: "already measured",
      a_notRail: "{net} does not look like a power rail by its name, so there is no rail trace for it.",
      a_pinFacts: "{pin} is on net {net}, shared with {others} other pins.", a_pinNoNet: "{pin} has no net in the board file.",
      a_unkPinFn: "What this pin does (supply, enable, feedback…) is not in the board file. It needs the datasheet of {part}.",
      a_partFacts: "{part}: {pins} pins, side {side}{desc}.", a_partPins: "Pins of {part}: {list}{more}.", a_partSrc: "{part} is probably a {kind} for {net} ({conf}).",
      a_partSeries: "{part} joins {net} to {other}.", a_partFilter: "{part} is in an LC filter fed from {net}.",
      a_unkPartFn: "The part's function beyond the text in the file is not known; check its marking and datasheet.", a_unkPart: "The board file has no value or part number for {part}; it is not guessed.",
      a_kbBoard: "Board number {bn} (read from the file name): repair cases for this exact board number are in the knowledge base. {page}", a_kbBoardNoPage: "Board number {bn} (read from the file name): look it up in the knowledge base; no dedicated page exists for it.",
      a_noReadings: "No readings on this board yet. Add them in the Log tab.", a_cmpTotals: "Your readings: {match} within tolerance, {outlier} outside, {incompatible} under different conditions, {pending} with nothing to compare.",
      a_nextRail: "{target} is outside tolerance. Rail {net}, first checks:", a_nextNet: "{target} is outside tolerance. Parts on {net}: {list}{more}. Check them against the schematic.",
      a_nextRef: "{n} reading(s) have no reference with a tolerance yet: {list}. Add one (from a good board, schematic or datasheet) to compare.",
      a_nextCond: "{n} reading(s) only have references taken under other conditions: {list}. Measure in the same power state and mode.",
      a_nextRails: "Rails with a source on this board that you have not measured: {list}.",
      a_nextHabit: "A common order: look at the board under light, then measure resistance to ground on the main rails with power off, then voltages from the input towards the load.",
      rpTitle: "Repair report", rpBoard: "Board file", rpProject: "Project", rpReadings: "Readings", rpDownload: "Download report (.md)", rpNone: "No readings yet.", rpLeft: "Left out (not on this board)",
      rpFoot: "Made in the browser by Shubietah Boardview. Statuses compare your readings only with references you entered; nothing here is a verified diagnosis.",
      pkS_bead: "ferrite bead", pkS_fuse: "fuse", pkS_coil: "coil", pkS_resistor: "resistor", pkS_link: "link",
      ps_short: "Power off, charger and battery removed: measure the resistance from {net} to ground. Compare with a good board; a reading near zero means something on this rail is shorted.",
      ps_series: "Power off: check {part} ({kind}) between {net} and {other} for continuity.",
      ps_input: "Powered: check that {net} is present at {part} (its input).",
      ps_control: "Powered: check the signal {net} at {part}; the level it needs is in the datasheet.",
      ps_switchNode: "Powered: check the switch node at {coil} next to {part}, with a scope if you have one.",
      ps_noSource: "Find the regulator for {net} in the schematic; the board file alone does not show it.",
      ps_datasheet: "Expected voltages, enable levels and the power-on order come from the schematic and the datasheet. This tool does not guess them.",
      ps_inputMaybe: "Powered: check {net} at {part}. It may be the input; the direction is not known from the board file.",
      ev_sw: "{coil} joins {rail} to {sw}; {part} pin {pins} is on {sw}.", ev_via: "{rail} reaches {part} through {via}.", ev_noval: "The board file has no value for {coil}, so it may be a ferrite bead.",
      ev_lin: "{part} ({n} pins) has pins on {a}, {b} and ground; which side is the input is not known from the board file.", ev_q: "{part} has pins on {a} and {b}; the direction and the gate drive need the schematic.",
      pwSafety: "Measure powered only when needed. Mains and battery packs can hurt you. Never bridge a fuse or protection part to make a rail appear."
    },
    ar: {
      title: "عارض اللوحات", sub: "أدوات شبيطة · الملفات تبقى على جهازك", open: "فتح ملف اللوحة", openPdf: "فتح المخطط PDF",
      search: "ابحث عن قطعة أو خط (مثل U7000 أو PP3V3_S5)", top: "الوجه العلوي", bottom: "الوجه السفلي", both: "الوجهان", mirror: "عكس", rotate: "تدوير",
      fit: "ملاءمة", lines: "خطوط الشبكة", labels: "الأسماء", measure: "قياس", clear: "مسح",
      dropH: "افتح ملف عرض اللوحة", dropP: "اسحب ملف اللوحة هنا، أو ملف المخطط PDF. يُقرأ الملف في متصفحك ولا يُرفع أبداً.",
      demo: "جرّب لوحة تجريبية", dropNote: "الصيغ المشطوبة مشفّرة أو غير مدعومة بعد. هذا الموقع لا يستضيف ملفات لوحات أو مخططات: افتح ملفاتك.",
      tInfo: "معلومات", tParts: "القطع", tNets: "الخطوط", tPdf: "المخطط", filter: "تصفية", pdfSearch: "ابحث في المخطط",
      fitW: "ملء العرض", night: "ليلي", wide: "عريض",
      pdfEmpty: "افتح ملف المخطط PDF لهذه اللوحة. اضغط على قطعة أو خط في اللوحة فيُبحث عنه في المخطط. اضغط على اسم قطعة في المخطط فتظهر على اللوحة.",
      keys: "المفاتيح: المسافة قلب الوجه · R تدوير · X عكس · F ملاءمة · N خطوط · L أسماء · M قياس · T تتبع · / بحث · Tab المخطط · Esc مسح",
      parts: "قطعة", pins: "طرف", nets: "خط", nails: "نقطة فحص", format: "الصيغة", file: "الملف", side: "الوجه",
      sideT: "علوي", sideB: "سفلي", sideO: "الوجهان (ثقوب)", type: "النوع", net: "الخط", part: "القطعة", pin: "الطرف",
      tr_same: "نفس الخط", tr_links: "عبر الوصلات", tr_passive: "عبر القطع الخاملة", trMode: "وضع التتبع",
      trNote_same: "هذا الخط فقط: الأطراف أعلاه موصولة بالنحاس حسب ملف البوردة.",
      trNote_links: "يعبر أيضًا الجسور والفيوزات والفرايت ومقاومات 0 Ω (القيمة من الملف). تصل الخطوط في التيار المستمر لكنها خطوط منفصلة؛ خطوط التغذية تنهي المسار.",
      trNote_passive: "يعبر أي مقاومة أو ملف أو فرايت أو فيوز أو جسر على التوالي. كل خطوة تعبر قطعة، فالخط التالي خط مختلف وليس نفس الإشارة. لا تُعبر المكثفات أبدًا؛ خطوط التغذية تنهي المسار.",
      trNoneLinks: "لا يوجد جسر أو فيوز أو فرايت أو مقاومة 0 Ω على هذا الخط.", hop_jumper: "جسر", hop_fuse: "فيوز", hop_bead: "فرايت", hop_zeroR: "0 Ω", hop_resistor: "مقاومة", hop_coil: "ملف", hop_other: "قطعة",
      zoomPart: "تكبير على القطعة", zoomNet: "تكبير على الخط", trace: "تتبع الإشارة", traceOff: "إيقاف التتبع", traceH: "مسار الإشارة", traceNone: "لا توجد مقاومة أو ملف أو خرزة أو فيوز أو جسر على التوالي في هذا الخط.", traceHint: "يتبع القطع الموصولة على التوالي؛ خطوط الطاقة تنهي المسار، والأرضي لا يُعبر أبداً.", traceMore: "خطوط", findPdf: "ابحث في المخطط", cases: "حالات الإصلاح", partsIcs: "القطع والشرائح",
      marking: "الكتابة على الشريحة", markingHint: "ملفات اللوحات لا تحتوي الكتابة على الشرائح. اكتب ما هو مطبوع على الشريحة للبحث عنها:",
      lookUp: "بحث", notes: "ملاحظاتك", notesHint: "تُحفظ في هذا المتصفح فقط، لهذا الملف.",
      measured: "القياس", pinsOn: "القطع على هذا الخط", testPts: "نقاط الفحص على هذا الخط", gnd: "أرضي", rail: "خط تغذية", sig: "إشارة",
      nc: "غير موصول", boardNo: "رقم اللوحة", biosSch: "بحث البايوس والمخططات", casesBoard: "حالات لهذه اللوحة", fromName: "من اسم الملف", kbExact: "في قاعدة المعرفة صفحة لرقم اللوحة هذا بالضبط.", kbBoardPage: "صفحة اللوحة: الأعطال ونقاط الفحص والإصلاحات", kbRank: "رقم اللوحة المطابق أولًا. روابط القطع والخطوط تبحث في كل الحالات (ذات صلة، ليست خاصة بهذه اللوحة).",
      exportNotes: "تصدير الملاحظات", offSave: "حفظ للاستخدام دون إنترنت", offUpd: "تحديث النسخة دون إنترنت", offDel: "حذف النسخة دون إنترنت", offNo: "يمكن حفظ Boardview على هذا الجهاز ({mb} ميغابايت) ليفتح دون إنترنت. ملفات لوحاتك لا تُحفظ بهذا.", offYes: "محفوظ على هذا الجهاز: يفتح Boardview دون إنترنت (احفظ هذه الصفحة في المفضلة).", offOld: "النسخة المحفوظة أقدم من هذا الإصدار.", offBusy: "جارٍ حفظ {n} من {t} ملفًا…", offFail: "تعذر حفظ النسخة دون إنترنت: {e}", offGone: "تم حذف النسخة دون إنترنت.", probeH: "أين تقيس", probe_testpad: "نقطة فحص", probe_passive: "طرف قطعة خاملة", probe_connector: "طرف موصل", probe_via: "ثقب توصيل", probe_pin: "طرف صغير", probeNote: "من ملف اللوحة: نقاط الفحص أولًا، ثم القطع الخاملة ذات الطرفين، ثم الموصلات، ثم ثقوب التوصيل، ثم أطراف الدوائر المتكاملة وغيرها؛ الوجه المعروض أولًا.", probeMore: "{n} أماكن أخرى على هذا الخط", phT: "صورة اللوحة", phHelp: "ضع صورة لهذا الوجه تحت الرسم وطابقها بثلاث نقاط أو أكثر (الأطراف أو نقاط الفحص أفضل). تبقى الصورة على هذا الجهاز.", phOpen: "افتح صورة {side}", phBoth: "اعرض الوجه العلوي أو السفلي لإضافة صورة له.", phOpacity: "شفافية الصورة", phAlign: "اختيار النقاط", phDone: "تم", phUndo: "تراجع عن آخر نقطة", phClear: "مسح النقاط", phRemove: "إزالة الصورة", phNot: "لم تُطابق بعد: موضوعة لتناسب حدود اللوحة فقط.", phFew: "تم اختيار {n} من 3 نقاط.", phExact: "مطابقة بثلاث نقاط. ثلاث نقاط تتطابق دائمًا تمامًا، لذلك الخطأ غير معروف: أضف نقطة رابعة لقياسه.", phFit: "مطابقة منك بـ {n} نقاط: الخطأ {rms} مم (جذر متوسط المربعات)، أسوأ نقطة {max} مم.", phLine: "هذه النقاط على خط واحد. اختر نقاطًا موزعة على اللوحة.", phStepB: "النقطة {k}: اضغط على طرف أو نقطة فحص في الرسم.", phStepP: "النقطة {k}: اضغط على نفس المكان في الصورة.", phPt: "نقطة", phWorst: "أكبر خطأ: راجع هذه النقطة", phByYou: "مطابقة منك", phErrImg: "تعذر فتح هذه الصورة.", tabClose: "إغلاق", tabMax: "{n} لوحات مفتوحة: استُبدلت اللوحة المعروضة. أغلق تبويباً لإبقاء المزيد.", decT: "الكود المكتوب على القطعة", decPh_r: "مثال: 103 أو 4R7 أو 01C", decPh_c: "مثال: 104 أو 4n7 أو J3", decPh_l: "مثال: 2R2 أو 101", decTan: "تنتالوم / إلكتروليتي", decHow: "كيف قُرئ الكود", decAlt: "قراءة أخرى محتملة", decNote: "اكتب الكود المطبوع على القطعة. يُفك بقواعد EIA المعتادة (مثل صفحة الحاسبات والأكواد)؛ لا يُقارن بملف اللوحة أو المخطط.", bom: "قائمة القطع", bomCsv: "تنزيل قائمة القطع (CSV)", bomNone: "غير موجود في الملف", bomNoneHint: "ملف اللوحة لا يحتوي قيمة أو رقم قطعة أو بصمة لهذه القطع. راجع المخطط أو قائمة القطع من الشركة المصنعة.", bomFromFile: "من ملف اللوحة", bomValue: "القيمة", bomPn: "رقم القطعة", bomDev: "الجهاز / البصمة", bomRefs: "القطع", bgaT: "خريطة الكرات", bgaBalls: "كرة", bgaPitch: "المسافة", bgaEmpty: "أماكن فارغة", bgaFile: "أسماء الكرات من ملف اللوحة (حروف الصفوف A وB وC… بدون I O Q S X Z؛ A1 في أعلى اليسار). انقر كرة لتحديدها.", bgaPos: "مرسومة من مواقع الأطراف كما في الرسم (بدون تدوير). ملف اللوحة لا يحتوي أسماء الكرات، لذلك الصفوف والأعمدة مرقمة فقط: راجع ورقة البيانات للأسماء الحقيقية. انقر كرة لتحديدها.", bgaMir: "هذه القطعة على الوجه السفلي: معروضة معكوسة كما يعرض Boardview الوجه السفلي.", thIs: "هذه صورة كاميرا حرارية", thPal: "لوحة الألوان", thPal_iron: "حديد (أسود، بنفسجي، برتقالي، أبيض)", thPal_rainbow: "قوس قزح (من الأزرق إلى الأحمر)", thPal_white: "الأبيض حار", thPal_black: "الأسود حار", thMin: "أدنى درجة في المقياس °C", thMax: "أعلى درجة في المقياس °C", thNote: "تُقرأ الحرارة من ألوان الصورة حسب اللوحة التي تختارها، وليس من بيانات الكاميرا نفسها. اكتب أدنى وأعلى درجة مطبوعة على الصورة لرؤية درجات حرارة تقديرية. النصوص وشريط المقياس تُستبعد إذا لم يكن لونها ضمن اللوحة؛ النص الأبيض قد يبدو ساخناً في لوحة الحديد أو الأبيض حار، فتحقق من كل نقطة.", thOff: "{n} % فقط من هذه الصورة بألوان هذه اللوحة: اختر اللوحة التي استخدمتها الكاميرا.", thNone: "لا توجد نقطة أسخن بوضوح في هذه الصورة.", thHot: "أسخن النقاط", thFromColour: "من ألوان الصورة", thAlign: "طابِق الصورة (اختيار النقاط، 3 أو أكثر) لمعرفة القطع تحت النقاط الساخنة.", thLevel: "المستوى {n} % من مدى الصورة", thEst: "تقدير من اللون ومن مقياسك", thOn: "على", thNear: "قرب", thNoPart: "ليست على قطعة (تحقق من المطابقة)", cmpT: "مقارنة مع إصدار آخر", cmpHelp: "افتح ملف لوحة ثانيًا (مثلًا إصدار آخر من هذه اللوحة). تُطابق القطع بالمرجع ورقم الطرف، والخطوط بالاسم وبنقاط اتصالها. المواضع لا تُقارن. يبقى الملفان على هذا الجهاز.", cmpOpen: "افتح الملف الثاني…", cmpWith: "مقارنة مع", cmpPartsOnlyA: "قطع في هذا الملف فقط", cmpPartsOnlyB: "قطع في الملف الآخر فقط", cmpChanged: "قطع تغيّرت خطوط أطرافها", cmpSame: "قطع متطابقة", cmpNetsOnlyA: "خطوط في هذا الملف فقط", cmpNetsOnlyB: "خطوط في الملف الآخر فقط", cmpRenamed: "خطوط تغيّر اسمها", cmpExact: "نفس نقاط الاتصال", cmpPartial: "≥ 90 % نفس نقاط الاتصال", cmpNone: "لا فروق في القطع أو الأطراف أو الخطوط.", cmpMore: "و{n} أخرى (كلها في ملف CSV)", cmpCsv: "تنزيل الفروق (CSV)", cmpClear: "إغلاق المقارنة", cmpNoPin: "لا طرف", cmpFile: "من الملفات", nothing: "اضغط على طرف أو قطعة. الضغط بالزر الأيمن يبحث عنها في المخطط.",
      legendPin: "طرف", legendGnd: "أرضي", legendRail: "تغذية", legendNc: "غير موصول", legendNail: "نقطة فحص", legendNet: "الخط المحدد",
      notFound: "غير موجود في هذه اللوحة", loading: "جارٍ القراءة…", stop: "إيقاف", stopped: "تم الإيقاف. افتح الملف مرة أخرى لقراءته.", pdfLoading: "جارٍ فتح الملف…", pdfIndex: "فهرسة النص، صفحة ", pdfNoText: "لا يوجد نص. قد يكون الملف صوراً ممسوحة؛ البحث لا يعمل عليه.",
      hits: "نتيجة", noHits: "لا نتائج", measureHint: "القياس: اضغط على نقطتين", mm: "مم", mils: "mil",
      unsupported: "لا يمكن فتح هذا الملف", details: "تفاصيل لبلاغ خطأ", more: "عرض المزيد", onBoard: "ظاهر على اللوحة",
      useKey: "استخدم هذا المفتاح", badKey: "هذا ليس مفتاح FZ صالحاً (44 رقماً)", device: "رقم القطعة", markingHint2: "طابق رقم القطعة مع الكتابة على الشريحة، ثم ابحث عنها:",
      ofPins: "من", pinsShort: "أطراف", clickToSel: "اضغط للتحديد", topParts: "في الأعلى", botParts: "في الأسفل", pdfFail: "تعذّر تحميل عارض PDF.",
      ic: "شريحة", res: "مقاومة", cap: "مكثف", ind: "ملف / كويل", fet: "ترانزستور / موسفت", dio: "دايود", con: "موصل",
      fuse: "فيوز", xtal: "كريستالة", fb: "فرايت", sw: "مفتاح", tp: "نقطة فحص", oth: "قطعة", pinsOf: "الأطراف",
      tLog: "السجل", lgNote: "القراءات تبقى في هذا المتصفح. تُحفظ فقط عند الضغط على حفظ، ولا يُرفع أي شيء.",
      lgProject: "المشروع", lgName: "الاسم", lgModel: "موديل البوردة", lgRev: "الإصدار", lgSave: "حفظ", lgSaved: "محفوظ", lgUnsaved: "غير محفوظ بعد", lgExport: "تصدير ملف", lgImport: "فتح ملف مشروع",
      lgDelete: "حذف المشروع المحفوظ", lgDeleteSure: "اضغط مرة أخرى للحذف", lgDeleted: "حُذف المشروع من هذا المتصفح", lgFound: "فُتح المشروع المحفوظ لهذه البوردة", lgQuota: "مساحة التخزين في هذا المتصفح شبه ممتلئة. صدّر مشاريعك إلى ملف.",
      lgAdd: "إضافة قراءة", lgPick: "اختر رجلًا أو خطًا على البوردة أولًا.", lgTarget: "على", lgRole: "النوع", lgReading: "قراءتي", lgReference: "مرجع (القيمة الصحيحة)",
      lgMode: "الوضع", lgValue: "القيمة", lgUnit: "الوحدة", lgState: "حالة التشغيل", lgProbe: "المجس الأسود على", lgTol: "السماحية (مثل 5% أو 0.05 V)", lgSource: "مصدر المرجع", lgSourceNote: "أين بالضبط (صفحة، رابط حالة…)", lgNotes: "ملاحظات", lgAddBtn: "إضافة",
      lgNone: "لا قراءات بعد.", lgCsv: "CSV", lgUndo: "تراجع عن الحذف", lgOtherBoard: "هذا المشروع محفوظ لملف بوردة مختلف. القراءات معروضة كما حُفظت؛ تحقق من البوردة قبل المقارنة.",
      lgImported: "فُتح المشروع من الملف", lgSavedList: "مشاريع محفوظة في هذا المتصفح", lgOpen: "فتح", lgReadings: "قراءات", lgVerified: "تم التحقق مرتين",
      m_voltage: "جهد", m_resistance: "مقاومة", m_diode: "وضع الدايود", m_continuity: "استمرارية", m_frequency: "تردد", m_scope: "أوسيلوسكوب", m_current: "تيار", m_other: "أخرى",
      st_unpowered: "بدون تغذية", st_off: "مطفأ (الشاحن موصول)", st_standby: "استعداد", st_s0: "يعمل (S0)", st_charging: "يشحن", st_battery: "على البطارية", st_adapter: "على الشاحن", st_unknown: "غير مسجلة",
      src_known_good: "بوردة سليمة", src_schematic: "المخطط", src_datasheet: "ورقة البيانات", src_case: "حالة صيانة", src_other: "أخرى",
      cmp_match: "✓ ضمن السماحية", cmp_outlier: "✗ خارج السماحية", cmp_pending: "… لا شيء للمقارنة", cmp_incompatible: "≠ ظروف مختلفة",
      why_noRef: "لا توجد قراءة مرجعية لهذه الرجل أو الخط.", why_noTol: "المرجع بدون سماحية، لذلك لا حكم.", why_condition: "توجد مراجع لكن بوضع أو حالة تشغيل أو وحدة أخرى.", why_stateUnknown: "سجّل حالة التشغيل للمقارنة.", why_noValue: "لا رقم للمقارنة.",
      tPower: "الطاقة", pwNote: "مقروء من توصيلات ملف البوردة. وظيفة كل قطعة استنتاج من رمزها وقيمتها وتوصيلها؛ الجهد يظهر فقط إذا كان مكتوبًا في اسم الخط. طابق مع المخطط وورقة البيانات.",
      pwNone: "لم يوجد أي خط جهد بالاسم في ملف البوردة هذا.", pwFromName: "من الاسم", pwNoV: "لا جهد في الاسم", pwPins: "أطراف", pwTP: "نقاط فحص",
      pwSources: "مصادر محتملة", pwNoSrc: "لم يوجد منظم أو مفتاح لهذا الخط في ملف البوردة.", pwSeries: "متصل بخطوط أخرى عبر", pwFilters: "تغذيات مفلترة من هذا الخط", pwUp: "الخطوط السابقة (عبر القطع أعلاه)", pwSteps: "إذا كان هذا الخط مفقودًا، افحص بهذا الترتيب",
      pwIn: "دخل", pwCtl: "إشارات تحكم (بالاسم)", pwVia: "عبر", pwCycle: "حلقة", pwConf_medium: "ثقة متوسطة", pwConf_low: "ثقة منخفضة",
      "pk_switcher": "منظم تبديلي", "pk_switcher-fet": "مرحلة تبديل (ترانزستور)", "pk_linear-or-switch": "منظم خطي أو مفتاح حمل", "pk_power-switch": "مفتاح طاقة",
      tAsk: "المساعد", asNote: "الإجابات من قواعد ثابتة تعمل في هذا المتصفح (بدون ذكاء اصطناعي، ولا يُرسل شيء). كل سطر يذكر مصدره؛ وإذا لم يكن في ملف البوردة يقول غير معروف بدل التخمين.",
      asPh: "اسأل عن هذه البوردة: لماذا لا يوجد +3V3 · U7 · U7.3 · التالي · قارن · تقرير", asAsk: "اسأل", asQNext: "ماذا أفحص بعد ذلك", asQCompare: "قارن قراءاتي", asQReport: "تقرير الصيانة", asQSel: "عن العنصر المحدد",
      tag_board: "ملف البوردة", tag_inferred: "استنتاج", tag_measured: "قراءتك", tag_reference: "مرجعك", tag_heuristic: "عادة عامة", tag_unknown: "غير معروف",
      a_noBoard: "افتح ملف بوردة أولًا.", a_otherBoard: "مشروعك محفوظ لملف بوردة مختلف، لذلك قد لا تطابق القراءات هذه الأطراف.",
      a_offBoard: "{n} قراءة محفوظة على أطراف أو خطوط غير موجودة في هذه البوردة وتم استبعادها: {list}.", a_notOnBoard: "{name} غير موجود في هذه البوردة.",
      a_abstain: "أستطيع الإجابة فقط عن أسماء موجودة في هذه البوردة وعن طلبات قليلة. جرّب خطًا أو قطعة أو رجلًا، مثل: {examples}. أو اكتب: التالي، قارن، تقرير.",
      a_abstainNames: "لا أستطيع الإجابة عن أسماء غير موجودة في هذه البوردة. أمثلة موجودة فيها: {examples}.", a_alsoFound: "موجود أيضًا في البوردة من سؤالك: {list}.",
      a_netFacts: "{net} يربط {pins} طرفًا على {parts} قطعة و {tp} نقطة فحص.", a_netGnd: "{net} يبدو أرضيًا من اسمه.", a_netRailV: "{net} يبدو خط تغذية؛ الجهد {v} V مأخوذ من الاسم فقط.",
      a_netRail: "{net} يبدو خط تغذية من اسمه؛ الاسم لا يذكر الجهد.", a_netSig: "ما يحمله {net} غير معروف من ملف البوردة (ليس خط تغذية أو أرضي بالاسم).",
      a_netParts: "القطع على {net} (الأطراف): {list}{more}.", a_more: " و {more} أخرى",
      a_src_sw: "{part} غالبًا منظم تبديلي لـ {net}: طرفه يصل الخط عبر الكويل {coil}. الدخل: {inputs}. إشارات تحكم بالاسم: {controls}. ({conf})",
      a_src_lin: "{part} قد يكون منظمًا خطيًا أو مفتاح حمل لـ {net}: له أطراف على {inputs} و {net}؛ جهة الدخل غير معروفة. ({conf})",
      a_src_q: "{part} قد يوصل {net} من {inputs}؛ تشغيل البوابة والاتجاه يحتاجان المخطط. ({conf})",
      a_series: "{part} ({kind}) يصل {net} بـ {other}.", a_noSrc: "لم يوجد منظم أو مفتاح لـ {net} في ملف البوردة.",
      a_unkExpected: "الجهد المتوقع لـ {net} ومتى يظهر ومستوى التفعيل غير موجودة في ملف البوردة. ارجع إلى المخطط أو ورقة البيانات.",
      a_readOn: "{target}: {value} {unit} ({mode}، {state}) — {status}", a_refOn: "{target}: مرجع {value} {unit} ({mode}، {state})، من {source}{tol}",
      a_shortHint: "المقاومة إلى الأرضي على {net} أقل من مرجعك، فابحث عن قصر. في بوردات كثيرة يكون السبب مكثفًا مقصورًا أو الشريحة التي يغذيها؛ ملف البوردة لا يحدد أيهما. المكثفات على {net}: {caps}.",
      a_upBad: "قراءتك على {up} (يغذي {net} عبر {via}) خارج السماحية. ابدأ من هناك قبل {net}.",
      a_upOk: "الخطوط التي تغذي {net} قيست ضمن السماحية: {ups}. لذلك افحص القطع بينها وبين {net}: المصدر وتفعيله والكويل.",
      a_upTodo: "لم تُقس بعد (خطوط تغذي هذا الخط): {ups}.", a_steps: "فحوصات {net} بالترتيب:", a_stepDone: "مقاس مسبقًا",
      a_notRail: "{net} لا يبدو خط تغذية من اسمه، لذلك لا يوجد تتبع خط تغذية له.",
      a_pinFacts: "{pin} على الخط {net}، مشترك مع {others} طرفًا آخر.", a_pinNoNet: "{pin} بلا خط في ملف البوردة.",
      a_unkPinFn: "وظيفة هذا الطرف (تغذية، تفعيل، تغذية راجعة…) غير موجودة في ملف البوردة. تحتاج ورقة بيانات {part}.",
      a_partFacts: "{part}: {pins} طرفًا، الوجه {side}{desc}.", a_partPins: "أطراف {part}: {list}{more}.", a_partSrc: "{part} غالبًا {kind} لـ {net} ({conf}).",
      a_partSeries: "{part} يصل {net} بـ {other}.", a_partFilter: "{part} ضمن فلتر LC يتغذى من {net}.",
      a_unkPartFn: "وظيفة القطعة غير معروفة بما يتجاوز النص في الملف؛ افحص كتابتها وورقة بياناتها.", a_unkPart: "ملف البوردة بلا قيمة أو رقم قطعة لـ {part}؛ ولا يتم تخمينها.",
      a_kbBoard: "رقم اللوحة {bn} (مقروء من اسم الملف): حالات الصيانة لهذا الرقم بالضبط موجودة في قاعدة المعرفة. {page}", a_kbBoardNoPage: "رقم اللوحة {bn} (مقروء من اسم الملف): ابحث عنه في قاعدة المعرفة؛ لا توجد صفحة خاصة به.",
      a_noReadings: "لا قراءات على هذه البوردة بعد. أضفها في تبويب السجل.", a_cmpTotals: "قراءاتك: {match} ضمن السماحية، {outlier} خارجها، {incompatible} بظروف مختلفة، {pending} بلا شيء للمقارنة.",
      a_nextRail: "{target} خارج السماحية. الخط {net}، أول الفحوصات:", a_nextNet: "{target} خارج السماحية. القطع على {net}: {list}{more}. افحصها مقابل المخطط.",
      a_nextRef: "{n} قراءة بلا مرجع له سماحية: {list}. أضف مرجعًا (من بوردة سليمة أو المخطط أو ورقة البيانات) للمقارنة.",
      a_nextCond: "{n} قراءة لها مراجع بظروف أخرى فقط: {list}. قِس بنفس حالة التشغيل والوضع.",
      a_nextRails: "خطوط لها مصدر في هذه البوردة ولم تقسها: {list}.",
      a_nextHabit: "ترتيب شائع: افحص البوردة بالنظر تحت الضوء، ثم قِس المقاومة إلى الأرضي على الخطوط الرئيسية والجهاز مطفأ، ثم الجهود من الدخل باتجاه الحمل.",
      rpTitle: "تقرير الصيانة", rpBoard: "ملف البوردة", rpProject: "المشروع", rpReadings: "القراءات", rpDownload: "تنزيل التقرير (‎.md)", rpNone: "لا قراءات بعد.", rpLeft: "مستبعدة (غير موجودة في هذه البوردة)",
      rpFoot: "أُنشئ في المتصفح بواسطة عارض اللوحات من شبيطة. الحالات تقارن قراءاتك فقط بالمراجع التي أدخلتها؛ لا شيء هنا تشخيص مؤكد.",
      pkS_bead: "فرايت", pkS_fuse: "فيوز", pkS_coil: "كويل", pkS_resistor: "مقاومة", pkS_link: "وصلة",
      ps_short: "الجهاز مطفأ والشاحن والبطارية مفصولان: قِس المقاومة من {net} إلى الأرضي. قارن مع بوردة سليمة؛ قراءة قريبة من الصفر تعني وجود قصر على هذا الخط.",
      ps_series: "الجهاز مطفأ: افحص استمرارية {part} ({kind}) بين {net} و {other}.",
      ps_input: "الجهاز يعمل: تأكد من وجود {net} عند {part} (دخله).",
      ps_control: "الجهاز يعمل: افحص الإشارة {net} عند {part}؛ المستوى المطلوب في ورقة البيانات.",
      ps_switchNode: "الجهاز يعمل: افحص نقطة التبديل عند {coil} بجانب {part}، بالأوسيلوسكوب إن وجد.",
      ps_noSource: "ابحث عن منظم {net} في المخطط؛ ملف البوردة وحده لا يبيّنه.",
      ps_datasheet: "الجهود المتوقعة ومستويات التفعيل وترتيب التشغيل تأتي من المخطط وورقة البيانات. هذه الأداة لا تخمّنها.",
      ps_inputMaybe: "الجهاز يعمل: افحص {net} عند {part}. قد يكون هو الدخل؛ الاتجاه غير معروف من ملف البوردة.",
      ev_sw: "{coil} يصل {rail} بـ {sw}؛ الطرف {pins} من {part} على {sw}.", ev_via: "{rail} يصل إلى {part} عبر {via}.", ev_noval: "ملف البوردة لا يحتوي قيمة {coil}، لذلك قد يكون فرايت.",
      ev_lin: "{part} ({n} أطراف) له أطراف على {a} و {b} والأرضي؛ أي جهة هي الدخل غير معروف من ملف البوردة.", ev_q: "{part} له أطراف على {a} و {b}؛ الاتجاه وتشغيل البوابة يحتاجان المخطط.",
      pwSafety: "قِس والجهاز يعمل فقط عند الحاجة. الكهرباء المنزلية وحزم البطاريات خطرة. لا تقصر فيوزًا أو قطعة حماية لإظهار الخط."
    }
  };
  let LANG = (function () { try { return localStorage.getItem("kb_lang") === "ar" ? "ar" : "en"; } catch (e) { return "en"; } })();
  if (!window.kbI18n) window.kbI18n = { lang: () => LANG }; // language for kb-codes.js (SMD code decoder)
  const t = k => (TX[LANG] && TX[LANG][k]) || TX.en[k] || k;
  function applyLang() {
    document.documentElement.lang = LANG; document.documentElement.dir = LANG === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-t]").forEach(e => { e.textContent = t(e.dataset.t); });
    document.querySelectorAll("[data-tp]").forEach(e => { e.placeholder = t(e.dataset.tp); });
    $("bLang").textContent = LANG === "ar" ? "EN" : "ع";
    renderInfo(); renderLists(); updateStat(); renderPower(); renderLog(); renderAsk(); alignBar(); if (typeof offlineUi === "function") offlineUi();
  }

  /* ================= state ================= */
  const S = {
    board: null, hash: null, files: null,
    view: { scale: 1, tx: 0, ty: 0, rot: 0, side: "T", mirror: false },
    sel: null,          // {kind:'part'|'pin'|'net'|'nail', i, net}
    hover: null, lines: false, labels: true, vias: true, measure: null, // measure: {a:[x,y], b:[x,y]}
    notes: { board: "", parts: {}, pins: {} },
    bomMode: false, bom: null, bomSel: null, // BOM view of the Parts tab (pcb-workbench/pw-bom.js); bomSel: group index
    photos: {}, align: null // photos[side]: { img, url, name, key, pairs, op, fit }; align: { side, step: "board"|"photo", b }
  };
  const cv = $("cv"), ctx = cv.getContext("2d");
  let DPR = 1, W = 0, H = 0, C = {};

  function readColors() {
    const cs = getComputedStyle(document.body);
    ["board", "outline", "part", "partfill", "th", "pin", "gnd", "nc", "rail", "nail", "sel", "net", "label", "pinlabel", "hover"].forEach(k => { C[k] = cs.getPropertyValue("--c-" + k).trim(); });
  }

  /* ================= net and part kinds ================= */
  const isGnd = n => /^(GND|GROUND|VSS|AGND|DGND|PGND|SGND|CHASSIS_?GND|GND_.*|.*_GND|M?GND\d*)$/i.test(n);
  const isNC = n => !n || /^(NC|N\/C|UNCONNECTED|NC_.*|.*_NC|NOCONNECT|N\.C\.)$/i.test(n) || /^NET\d+$/i.test(n) === false && /^\s*$/.test(n);
  const isRail = n => /^(PP|VCC|VDD|VIN|VBAT|VBUS|VCORE|VREG|AVDD|DVDD|\+?\d+V\d*|\+)/i.test(n) || /(_S0|_S3|_S4|_S5|_G3H|_AON|_SUS|_ALW|_RUN|_DSW)$/i.test(n) && /V/i.test(n) || /^\+/.test(n) || /\d+V\d*/.test(n) && !/_EN$|_PG$|_PGOOD$/i.test(n);
  function netKind(n) { if (isNC(n)) return "nc"; if (isGnd(n)) return "gnd"; if (isRail(n)) return "rail"; return "sig"; }
  function partKind(name) {
    const n = String(name).toUpperCase().replace(/^P(?=[A-Z])(?!(AD|AT|OW))/, "");
    if (/^(U|IC)\d/.test(n)) return "ic"; if (/^R(N|A)?\d/.test(n)) return "res"; if (/^C(A)?\d/.test(n)) return "cap";
    if (/^(L|FL)\d/.test(n)) return "ind"; if (/^Q\d/.test(n)) return "fet"; if (/^(D|LED|ZD)\d/.test(n)) return "dio";
    if (/^(J|CN|CON|P|JP)\d/.test(n)) return "con"; if (/^F\d/.test(n)) return "fuse"; if (/^(Y|X|XTAL)\d/.test(n)) return "xtal";
    if (/^(FB|BD)\d/.test(n)) return "fb"; if (/^(SW|S)\d/.test(n)) return "sw"; if (/^(TP|T)\d/.test(n)) return "tp";
    return "oth";
  }

  /* ================= geometry: board -> screen per pass ================= */
  // matrix [a,b,c,d,e,f] like canvas: x' = a*x + c*y + e, y' = b*x + d*y + f
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const inv = m => { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
  const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  function passes() {
    const v = S.view, b = S.board; if (!b) return [];
    const bw = b.bb[2] - b.bb[0], bh = b.bb[3] - b.bb[1];
    const rw = v.rot % 2 ? bh : bw, gap = Math.max(bw, bh) * 0.06;
    const mk = (side, off) => {
      const cx = (b.bb[0] + b.bb[2]) / 2, cy = (b.bb[1] + b.bb[3]) / 2;
      const mir = (side === "B") !== v.mirror;
      let m = [1, 0, 0, 1, -cx, -cy];
      if (mir) m = mul([-1, 0, 0, 1, 0, 0], m);
      const a = v.rot * Math.PI / 2, co = Math.round(Math.cos(a)), si = Math.round(Math.sin(a));
      m = mul([co, si, -si, co, 0, 0], m);
      m = mul([1, 0, 0, 1, off, 0], m);
      m = mul([v.scale, 0, 0, -v.scale, v.tx, v.ty], m);
      return { side: side, m: m, im: inv(m) };
    };
    if (v.side === "both") return [mk("T", -(rw / 2 + gap / 2)), mk("B", rw / 2 + gap / 2)];
    return [mk(v.side, 0)];
  }
  function worldSize() {
    const b = S.board, v = S.view, bw = b.bb[2] - b.bb[0], bh = b.bb[3] - b.bb[1];
    let w = v.rot % 2 ? bh : bw, h = v.rot % 2 ? bw : bh;
    if (v.side === "both") w = w * 2 + Math.max(bw, bh) * 0.06;
    return [w, h];
  }
  function fit() {
    if (!S.board) return;
    const [w, h] = worldSize(), pad = 24;
    S.view.scale = Math.min((W - pad * 2) / w, (H - pad * 2) / h) || 1;
    S.view.tx = W / 2; S.view.ty = H / 2; draw();
  }
  function zoomAt(f, sx, sy) {
    const v = S.view, ns = Math.max(1e-4, Math.min(v.scale * f, 200));
    f = ns / v.scale; v.tx = sx - (sx - v.tx) * f; v.ty = sy - (sy - v.ty) * f; v.scale = ns; draw();
  }
  // zoom so that a board rectangle (on the side of the item) fills the screen
  function zoomToBox(x0, y0, x1, y1, side) {
    const v = S.view;
    if (side && side !== "O" && v.side !== "both" && v.side !== side) { v.side = side; syncSideButtons(); }
    const ps = passes(); const p = ps.find(q => q.side === side) || ps[0];
    const w = Math.max(x1 - x0, 60), h = Math.max(y1 - y0, 60);
    const target = Math.min(W / (w * 3), H / (h * 3), 6);
    // the board centre of the box, in screen space, before the zoom change
    const c = ap(p.m, (x0 + x1) / 2, (y0 + y1) / 2);
    const f = target / v.scale; v.tx = c[0] - (c[0] - v.tx) * f; v.ty = c[1] - (c[1] - v.ty) * f; v.scale = target;
    const c2 = ap(passes().find(q => q.side === p.side).m, (x0 + x1) / 2, (y0 + y1) / 2);
    v.tx += W / 2 - c2[0]; v.ty += H / 2 - c2[1]; draw();
  }
  const visibleOn = (s, side) => s === "O" || s === side || !s;

  /* ================= spatial grid for hit tests ================= */
  let GRID = null;
  /* ================= several boards open at once (tabs) ================= */
  // Each open board keeps its own view, selection, notes, photos, comparison, log and analysis. The board on
  // screen lives in S; the others are kept as snapshots. Not in the Workbench (it pairs one board with one PDF).
  const TABS = []; let TAB = -1; const MAXT = 8;
  const TKEYS = ["board", "files", "hash", "boardSha", "sel", "hover", "measure", "notes", "power", "bga", "bom", "bomSel", "cmp", "photos", "align", "trace", "proj", "projSaved", "projOther", "askQ", "askR", "powerSel", "lastDeleted", "delArm"];
  const tabsAllowed = () => !(window.PWBridge && PWBridge.embedded);
  function tabSnap() { const o = { view: Object.assign({}, S.view), grid: GRID }; TKEYS.forEach(k => { o[k] = S[k]; }); return o; }
  function restore(o) { TKEYS.forEach(k => { S[k] = o[k]; }); Object.assign(S.view, o.view); GRID = o.grid; }
  function tabName(i) { const o = i === TAB ? S : TABS[i]; return o && o.board ? o.board.fileName : "?"; }
  function renderTabs() {
    const el = $("btabs"); if (!el) return;
    const show = tabsAllowed() && (TABS.length > 1 || (TABS.length === 1 && TAB < 0));
    el.style.display = show ? "flex" : "none"; if (!show) { el.innerHTML = ""; return; }
    el.innerHTML = TABS.map((x, i) => `<span class="btab${i === TAB ? " on" : ""}"><button type="button" data-btab="${i}" title="${esc(tabName(i))}" aria-pressed="${i === TAB}">${esc(tabName(i).length > 24 ? tabName(i).slice(0, 22) + "…" : tabName(i))}</button><button type="button" data-bclose="${i}" aria-label="${esc(t("tabClose") + " " + tabName(i))}" title="${esc(t("tabClose"))}">×</button></span>`).join("");
  }
  function afterSwitch() {
    const b = S.board;
    $("drop").style.display = b ? "none" : ""; $("err").innerHTML = "";
    syncSideButtons(); resize(); renderInfo(); renderLists(); updateStat(); renderLog(); renderAsk(); renderPower(); alignBar(); renderTabs(); draw();
    document.title = b ? b.fileName + " · Shubietah Boardview" : "Shubietah Boardview";
  }
  function switchTab(i) {
    if (i === TAB || !TABS[i]) return;
    stopParse();
    if (S.board && TAB >= 0) TABS[TAB] = tabSnap();
    restore(TABS[i]); TABS[i] = null; TAB = i; afterSwitch();
  }
  function closeTab(i) {
    const o = i === TAB ? S : TABS[i]; if (!o) return;
    Object.values(o.photos || {}).forEach(ph => { try { URL.revokeObjectURL(ph.url); } catch (e) { } });
    if (i === TAB) {
      TABS.splice(i, 1); TAB = -1;
      const next = TABS.length ? Math.min(i, TABS.length - 1) : -1;
      if (next >= 0) { restore(TABS[next]); TABS[next] = null; TAB = next; }
      else { S.board = null; S.sel = null; S.photos = {}; S.align = null; S.cmp = null; S.trace = null; S.bomSel = null; }
    } else { TABS.splice(i, 1); if (i < TAB) TAB--; }
    afterSwitch();
  }
  function buildGrid() {
    const b = S.board, cell = Math.max(40, Math.min(400, Math.sqrt((b.bb[2] - b.bb[0]) * (b.bb[3] - b.bb[1]) / Math.max(1, b.pins.length)) * 2));
    const g = new Map(); const key = (x, y) => (Math.floor(x / cell)) + "," + (Math.floor(y / cell));
    b.pins.forEach((p, i) => { const k = key(p.x, p.y); let a = g.get(k); if (!a) g.set(k, a = []); a.push(i); });
    GRID = { cell: cell, g: g, key: key };
  }
  function pinsNear(x, y, r) {
    const out = [], c = GRID.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const a = GRID.g.get(i + "," + j); if (a) for (const k of a) out.push(k); }
    return out;
  }
  // what is under screen point (sx,sy)?
  function hit(sx, sy) {
    const b = S.board; if (!b) return null;
    for (const p of passes()) {
      const [x, y] = ap(p.im, sx, sy);
      const tol = 6 / S.view.scale;
      let best = null, bd = Infinity;
      for (const i of pinsNear(x, y, 40 + tol)) {
        const q = b.pins[i]; if (!visibleOn(q.side, p.side)) continue;
        const d = Math.hypot(q.x - x, q.y - y); if (d <= q.r + tol && d < bd) { bd = d; best = i; }
      }
      if (best != null) return { kind: "pin", i: best, side: p.side, x: x, y: y };
      for (let i = 0; i < b.nails.length; i++) { const n = b.nails[i]; if (!visibleOn(n.side, p.side) || (n.via && !S.vias)) continue; if (Math.hypot(n.x - x, n.y - y) <= n.r + tol) return { kind: "nail", i: i, side: p.side, x: x, y: y }; }
      let bp = null, ba = Infinity;
      b.parts.forEach((q, i) => {
        if (!visibleOn(q.side, p.side) || !q.poly) return;
        if (x < q.bb[0] || x > q.bb[2] || y < q.bb[1] || y > q.bb[3]) return;
        if (!inPoly(q.poly, x, y)) return;
        const a = (q.bb[2] - q.bb[0]) * (q.bb[3] - q.bb[1]); if (a < ba) { ba = a; bp = i; }
      });
      if (bp != null) return { kind: "part", i: bp, side: p.side, x: x, y: y };
      if (x >= b.bb[0] && x <= b.bb[2] && y >= b.bb[1] && y <= b.bb[3]) return { kind: "board", side: p.side, x: x, y: y };
    }
    return null;
  }
  function inPoly(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], d = P[j]; if (((a[1] > y) !== (d[1] > y)) && (x < (d[0] - a[0]) * (y - a[1]) / (d[1] - a[1]) + a[0])) c = !c; } return c; }

  /* ================= drawing ================= */
  let raf = 0;
  function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  function resize() {
    const r = $("stage").getBoundingClientRect(); DPR = window.devicePixelRatio || 1;
    const ow = W, oh = H; W = Math.max(50, r.width); H = Math.max(50, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    if (S.board && ow) { S.view.tx += (W - ow) / 2; S.view.ty += (H - oh) / 2; }
    draw();
  }
  function selNet() { const s = S.sel; if (!s) return null; return s.net || null; }
  // Trace modes (spec §7): "same" = only this net (pins that are electrically common by the board file);
  // "links" = also across jumpers, fuses, ferrite beads and 0 Ω resistors; "passive" = across any series
  // resistor, coil, bead, fuse or jumper. Capacitors are never crossed, and every hop names the part it crosses:
  // the nets on either side are different nets, never treated as the same.
  const ZERO_R = /^(0|0R|0R0|0\.0|0Ω|0 ?OHMS?|0E|ZERO)$/i;
  function hopKind(part) {
    const n = String(part.name).toUpperCase().replace(/^P(?=[A-Z])(?!(AD|AT|OW))/, ""), v = String(part.value || part.device || "").trim();
    if (/^(XW|JP|SJ|SH|NT)\d/.test(n)) return "jumper";
    if (/^F\d/.test(n)) return "fuse";
    if (/^(FB|FL|BD)\d/.test(n)) return "bead";
    if (/^R(A)?\d/.test(n)) return ZERO_R.test(v) ? "zeroR" : "resistor";
    if (/^L\d/.test(n)) return "coil";
    return "other";
  }
  const TRACE_CROSS = { links: p => ["jumper", "fuse", "bead", "zeroR"].includes(hopKind(p)), passive: null };
  function setTrace(on, mode) {
    const net = selNet(), b = S.board;
    mode = mode || (S.trace && S.trace.mode) || "passive";
    if (!on || !net || !b || isGnd(net) || isNC(net)) S.trace = null;
    else if (mode === "same") S.trace = { root: net, mode, list: [{ net, depth: 0, via: -1, from: null }], nets: new Set([net]), parts: new Set() };
    else {
      const o = { stop: n => isRail(n), skip: n => isGnd(n) || isNC(n) }; if (TRACE_CROSS[mode]) o.cross = TRACE_CROSS[mode];
      const list = BVFormats.traceSignal(b, net, o);
      S.trace = { root: net, mode, list: list, nets: new Set(list.map(x => x.net)), parts: new Set(list.filter(x => x.via >= 0).map(x => x.via)) };
    }
    draw(); renderInfo();
  }
  // Path2D.closePath() is quadratic in Chromium (20k closed parts: 1.5 s; 5k: 0.1 s), so shapes are closed by
  // drawing back to the first corner and on to the second (the extra segment overlaps, so the corner join is drawn).
  function addPoly(path, poly) {
    const n = poly.length; if (!n) return;
    path.moveTo(poly[0][0], poly[0][1]); for (let k = 1; k < n; k++) path.lineTo(poly[k][0], poly[k][1]);
    path.lineTo(poly[0][0], poly[0][1]); if (n > 1) path.lineTo(poly[1][0], poly[1][1]);
  }
  function paint() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = C.board; ctx.fillRect(0, 0, W, H);
    const b = S.board; if (!b) return;
    const net = selNet(), netSet = net && b.nets.get(net), tr = S.trace && S.trace.root === net ? S.trace : null;
    const selPart = S.sel && S.sel.kind === "part" ? S.sel.i : S.sel && S.sel.kind === "pin" ? b.pins[S.sel.i].part : -1;
    const sc = S.view.scale, labels = [];
    for (const p of passes()) {
      const m = p.m, im = p.im;
      // visible board rectangle for culling
      const cs = [ap(im, 0, 0), ap(im, W, 0), ap(im, 0, H), ap(im, W, H)];
      const vx0 = Math.min(...cs.map(c => c[0])), vx1 = Math.max(...cs.map(c => c[0])), vy0 = Math.min(...cs.map(c => c[1])), vy1 = Math.max(...cs.map(c => c[1]));
      ctx.setTransform(m[0] * DPR, m[1] * DPR, m[2] * DPR, m[3] * DPR, m[4] * DPR, m[5] * DPR);
      const px = 1 / sc; // one screen pixel in board units
      const ph = S.photos[p.side], picking = S.align && S.align.side === p.side && S.align.step === "photo";
      if (ph && ph.img.naturalWidth) {
        const mm = mul(m, phMatrix(ph));
        ctx.save(); ctx.setTransform(mm[0] * DPR, mm[1] * DPR, mm[2] * DPR, mm[3] * DPR, mm[4] * DPR, mm[5] * DPR);
        ctx.globalAlpha = picking ? 1 : ph.op; ctx.imageSmoothingEnabled = true; ctx.drawImage(ph.img, 0, 0); ctx.restore();
      }
      if (picking) continue; // the photo alone while its point is picked
      // outline
      ctx.lineWidth = 2 * px; ctx.strokeStyle = C.outline; ctx.beginPath();
      b.loops.forEach(L => { L.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); });
      ctx.stroke();
      // parts
      const pOut = new Path2D(), pTh = new Path2D();
      b.parts.forEach((q, i) => {
        if (!q.poly || !visibleOn(q.side, p.side)) return;
        if (q.bb[2] < vx0 || q.bb[0] > vx1 || q.bb[3] < vy0 || q.bb[1] > vy1) return;
        const path = q.side === "O" ? pTh : pOut;
        addPoly(path, q.poly);
        if (S.labels) { const wpx = (q.bb[2] - q.bb[0]) * sc, hpx = (q.bb[3] - q.bb[1]) * sc; if (Math.max(wpx, hpx) > 26 && Math.min(wpx, hpx) > 9) labels.push({ m: m, x: q.cx, y: q.cy, s: q.name, w: wpx, h: hpx, kind: "part" }); }
      });
      ctx.fillStyle = C.partfill; ctx.fill(pOut); ctx.fill(pTh);
      ctx.lineWidth = 1 * px; ctx.strokeStyle = C.part; ctx.stroke(pOut); ctx.strokeStyle = C.th; ctx.stroke(pTh);
      if (S.bomSel != null && S.bom && S.bom.rows[S.bomSel]) { // parts of the chosen BOM line
        const gp = new Path2D(); S.bom.rows[S.bomSel].parts.forEach(i => { const q = b.parts[i]; if (q.poly && visibleOn(q.side, p.side)) addPoly(gp, q.poly); });
        ctx.fillStyle = hexA(C.net, .25); ctx.fill(gp); ctx.lineWidth = 2 * px; ctx.strokeStyle = C.net; ctx.stroke(gp);
      }
      if (selPart >= 0 && b.parts[selPart].poly && visibleOn(b.parts[selPart].side, p.side)) {
        const q = b.parts[selPart], path = new Path2D(); addPoly(path, q.poly);
        ctx.fillStyle = hexA(C.sel, .18); ctx.fill(path); ctx.lineWidth = 2.5 * px; ctx.strokeStyle = C.sel; ctx.stroke(path);
      }
      // pins, batched by colour
      const groups = { pin: new Path2D(), gnd: new Path2D(), nc: new Path2D(), rail: new Path2D() };
      const tiny = [];
      const hiP = new Path2D(), hiT = new Path2D();
      for (let i = 0; i < b.pins.length; i++) {
        const q = b.pins[i]; if (!visibleOn(q.side, p.side)) continue;
        if (q.x + q.r < vx0 || q.x - q.r > vx1 || q.y + q.r < vy0 || q.y - q.r > vy1) continue;
        const k = q.k || (q.k = netKind(q.net)), g = groups[k === "sig" ? "pin" : k];
        const rp = q.r * sc;
        if (tr && q.net !== net && tr.nets.has(q.net)) { hiT.moveTo(q.x + q.r * 1.15, q.y); hiT.arc(q.x, q.y, q.r * 1.15, 0, 6.2832); continue; }
        if (netSet && q.net === net) { hiP.moveTo(q.x + q.r * 1.15, q.y); hiP.arc(q.x, q.y, q.r * 1.15, 0, 6.2832); continue; }
        if (rp < 1.2) { tiny.push(q); continue; }
        g.moveTo(q.x + q.r, q.y); g.arc(q.x, q.y, q.r, 0, 6.2832);
        if (S.labels && rp > 9) labels.push({ m: m, x: q.x, y: q.y, s: q.num, s2: rp > 15 ? q.net : "", r: rp, kind: "pin" });
      }
      ctx.fillStyle = C.gnd; ctx.fill(groups.gnd); ctx.fillStyle = C.nc; ctx.fill(groups.nc);
      ctx.fillStyle = C.rail; ctx.fill(groups.rail); ctx.fillStyle = C.pin; ctx.fill(groups.pin);
      if (tiny.length) { ctx.fillStyle = C.pin; const s = 1.2 * px; tiny.forEach(q => ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s)); }
      // nails / test points (diamonds)
      const nl = new Path2D();
      const vl = new Path2D();
      b.nails.forEach(n => { if (!visibleOn(n.side, p.side)) return; if (n.x < vx0 || n.x > vx1 || n.y < vy0 || n.y > vy1) return;
        if (n.via) { if (sc * 6 > 1) { vl.moveTo(n.x + 6, n.y); vl.arc(n.x, n.y, 6, 0, 6.2832); } return; }
        const r = Math.max(n.r, 3 * px); nl.moveTo(n.x, n.y + r); nl.lineTo(n.x + r, n.y); nl.lineTo(n.x, n.y - r); nl.lineTo(n.x - r, n.y); nl.lineTo(n.x, n.y + r); nl.lineTo(n.x + r, n.y); });
      ctx.lineWidth = 1.5 * px; ctx.strokeStyle = C.nail; ctx.stroke(nl);
      if (S.vias) { ctx.lineWidth = 1 * px; ctx.strokeStyle = C.gnd; ctx.stroke(vl); }
      // selected net: lines and pins
      if (netSet) {
        if (S.lines) {
          const pts = netSet.pins.map(i => b.pins[i]).filter(q => visibleOn(q.side, p.side)).concat(netSet.nails.map(i => b.nails[i]).filter(q => visibleOn(q.side, p.side)));
          if (pts.length > 1 && pts.length < 4000) {
            const o = S.sel.kind === "pin" ? b.pins[S.sel.i] : pts[0];
            ctx.beginPath(); pts.forEach(q => { if (q !== o) { ctx.moveTo(o.x, o.y); ctx.lineTo(q.x, q.y); } });
            ctx.lineWidth = 1 * px; ctx.strokeStyle = hexA(C.net, .55); ctx.stroke();
          }
        }
        if (tr) {
          ctx.fillStyle = hexA(C.net, .55); ctx.fill(hiT); ctx.lineWidth = 1.5 * px; ctx.strokeStyle = C.net; ctx.stroke(hiT);
          const bp = new Path2D(); tr.parts.forEach(i => { const q = b.parts[i]; if (!q.poly || !visibleOn(q.side, p.side)) return; q.poly.forEach((c, k) => k ? bp.lineTo(c[0], c[1]) : bp.moveTo(c[0], c[1])); bp.closePath(); });
          ctx.setLineDash([5 * px, 3 * px]); ctx.lineWidth = 2 * px; ctx.strokeStyle = C.net; ctx.stroke(bp); ctx.setLineDash([]);
        }
        ctx.fillStyle = C.net; ctx.fill(hiP);
        ctx.lineWidth = 1.5 * px; ctx.strokeStyle = C.board; ctx.stroke(hiP);
        const nn = new Path2D(); netSet.nails.forEach(i => { const n = b.nails[i]; if (!visibleOn(n.side, p.side)) return; nn.moveTo(n.x + n.r * 1.3, n.y); nn.arc(n.x, n.y, n.r * 1.3, 0, 6.2832); });
        ctx.fillStyle = C.net; ctx.fill(nn);
      }
      // selected pin ring
      if (S.sel && S.sel.kind === "pin") { const q = b.pins[S.sel.i]; if (visibleOn(q.side, p.side)) { ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 1.15 + 3 * px, 0, 6.2832); ctx.lineWidth = 2.5 * px; ctx.strokeStyle = C.sel; ctx.stroke(); } }
      if (S.sel && S.sel.kind === "nail") { const q = b.nails[S.sel.i]; if (visibleOn(q.side, p.side)) { ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 1.6 + 3 * px, 0, 6.2832); ctx.lineWidth = 2.5 * px; ctx.strokeStyle = C.sel; ctx.stroke(); } }
      // hover ring
      if (S.hover && S.hover.kind === "pin" && S.hover.side === p.side) { const q = b.pins[S.hover.i]; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 2 * px, 0, 6.2832); ctx.lineWidth = 1.5 * px; ctx.strokeStyle = C.hover; ctx.stroke(); }
      // measure
      if (S.measure && S.measure.a) {
        const a = S.measure.a, e = S.measure.b || S.measure.cur;
        if (e) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); ctx.setLineDash([6 * px, 4 * px]); ctx.lineWidth = 2 * px; ctx.strokeStyle = C.sel; ctx.stroke(); ctx.setLineDash([]); }
        [a, e].forEach(q => { if (q) { ctx.beginPath(); ctx.arc(q[0], q[1], 4 * px, 0, 6.2832); ctx.fillStyle = C.sel; ctx.fill(); } });
      }
    }
    // labels in screen space (text never mirrored)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const fam = "ui-monospace,Menlo,Consolas,monospace";
    labels.forEach(l => {
      const [x, y] = ap(l.m, l.x, l.y);
      if (x < -50 || x > W + 50 || y < -20 || y > H + 20) return;
      if (l.kind === "part") {
        const fs = Math.max(9, Math.min(15, Math.min(l.h * 0.5, l.w / Math.max(3, l.s.length) * 1.5)));
        ctx.font = "600 " + fs + "px " + fam; ctx.fillStyle = C.label; ctx.fillText(l.s, x, y);
      } else {
        const fs = Math.max(8, Math.min(13, l.r * 0.75)); ctx.font = "700 " + fs + "px " + fam; ctx.fillStyle = C.pinlabel;
        ctx.fillText(String(l.s).slice(0, 4), x, l.s2 ? y - fs * 0.35 : y);
        if (l.s2) { ctx.font = "500 " + Math.max(7, fs * 0.62) + "px " + fam; ctx.fillText(l.s2.length > 14 ? l.s2.slice(0, 13) + "…" : l.s2, x, y + fs * 0.55); }
      }
    });
    // photo alignment points: board point (ring) and where the photo point lands (cross)
    const phs = S.photos[S.view.side];
    if (phs && S.align && S.align.side === S.view.side) {
      const pm = passes()[0].m, A = phMatrix(phs); ctx.lineWidth = 2; ctx.font = "700 11px sans-serif";
      const ring = (q, k, col) => { const [x, y] = ap(pm, q[0], q[1]); ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.2832); ctx.stroke(); ctx.fillStyle = col; ctx.fillText(String(k), x + 12, y - 10); };
      phs.pairs.forEach((q, k) => { ring(q.b, k + 1, C.sel); const w = PWPhoto.apply(A, q.p[0], q.p[1]), [x, y] = ap(pm, w[0], w[1]); ctx.strokeStyle = C.net; ctx.beginPath(); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6); ctx.stroke(); });
      if (S.align && S.align.b) ring(S.align.b, phs.pairs.length + 1, C.hover);
    }
    // thermal hot spots (numbered), on the side whose image is lined up
    if (phs && phs.th && phs.thHot && phs.fit && phs.fit.ok && S.view.side !== "both") {
      const pm = passes()[0].m; ctx.lineWidth = 2; ctx.font = "700 11px sans-serif";
      phs.thHot.spots.forEach((q, k) => { const w = PWPhoto.apply(phs.fit.m, q.u, q.v), [x, y] = ap(pm, w[0], w[1]);
        ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.2832); ctx.stroke(); ctx.strokeStyle = "#e11"; ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.2832); ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.fillText(String(k + 1), x + 11, y - 9); });
    }
    // side labels in both-sides mode
    if (S.view.side === "both") {
      ctx.font = "700 12px sans-serif"; ctx.fillStyle = C.label;
      passes().forEach(p => { const b0 = S.board.bb, c = ap(p.m, (b0[0] + b0[2]) / 2, b0[3]); const c2 = ap(p.m, (b0[0] + b0[2]) / 2, b0[1]); ctx.fillText(p.side === "T" ? t("top").toUpperCase() : t("bottom").toUpperCase(), c[0], Math.min(c[1], c2[1]) - 12); });
    }
  }
  function hexA(c, a) { // css colour + alpha
    if (/^#([0-9a-f]{6})$/i.test(c)) { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
    return c;
  }

  /* ================= loading ================= */
  function readFile(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(new Uint8Array(r.result)); r.onerror = () => rej(r.error); r.readAsArrayBuffer(f); }); }
  async function openFiles(list) {
    const files = Array.from(list || []); if (!files.length) return;
    const pdf = files.find(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
    const boards = files.filter(f => f !== pdf);
    if (pdf) openPdf(pdf);
    if (!boards.length) return;
    try { if (window.PWLimits) PWLimits.checkBytes("board", boards.reduce((n, f) => n + f.size, 0), LANG); } catch (e) { showError(e); return; }
    $("err").innerHTML = `<div class="dim" style="margin-top:12px">${esc(t("loading"))}</div>`;
    try {
      const data = await Promise.all(boards.map(async f => ({ name: f.name, data: await readFile(f) })));
      await loadBoard(data);
    } catch (e) { console.error(e); showError(e); }
  }
  // board files are read in a worker (bv-parse-worker.js); a new file or Stop ends the previous read.
  // If workers are not available (old browser, file:// page) the same parser runs on the page.
  let parseJob = null;
  const PRE_POWER = new WeakMap(); // Power analysis done in the worker, by board
  function stopParse() { if (parseJob) { parseJob.w.terminate(); const j = parseJob; parseJob = null; const e = new Error(t("stopped")); e.cancelled = true; j.rej(e); } }
  function parseBoard(data, opts) {
    stopParse();
    let w = null;
    try { if (typeof Worker === "function" && location.protocol !== "file:") w = new Worker("boardview/bv-parse-worker.js"); } catch (e) { w = null; }
    if (!w) return Promise.resolve().then(() => BVFormats.load(data, opts));
    return new Promise((res, rej) => {
      const job = parseJob = { w, rej, id: Math.random() };
      const done = () => { w.terminate(); if (parseJob === job) parseJob = null; };
      w.onmessage = ev => {
        const m = ev.data || {}; if (m.id !== job.id) return;
        if (!m.ok) { done(); rej(Object.assign(new Error(m.error.message), m.error)); return; }
        // the board comes in columns (bv-pack.js) and is rebuilt in short slices; Stop still works meanwhile
        w.terminate();
        const B = window.BVPack, slice = () => new Promise(r => setTimeout(r, 0));
        Promise.resolve(B ? B.unpack(m.board, { budget: 20, yieldFn: slice }) : m.board).then(b => {
          if (parseJob !== job) return; done();
          if (b && m.power) PRE_POWER.set(b, m.power);
          res(b);
        }, e => { if (parseJob === job) { done(); rej(e); } });
      };
      // the worker could not start (blocked script, CSP): read on the page instead
      w.onerror = ev => { ev.preventDefault(); done(); try { res(BVFormats.load(data, opts)); } catch (e) { rej(e); } };
      w.postMessage({ id: job.id, files: data.map(d => ({ name: d.name, data: d.data })), opts });
    });
  }
  async function loadBoard(data) {
    let b;
    const busy = $("busy"); busy.innerHTML = `<span>${esc(t("loading"))}</span> <button id="bStopParse" type="button">${esc(t("stop"))}</button>`; busy.style.display = "flex";
    $("bStopParse").onclick = stopParse;
    const hideBusy = () => { if (!parseJob) busy.style.display = "none"; };
    try { b = await parseBoard(data, { fzKey: BVFormats.parseFzKey(LS.get("bv_fzkey", "")), lang: LANG }); }
    catch (e) { hideBusy(); if (e.cancelled) { if (!parseJob) toast(t("stopped")); return; } showError(e, data[0], data); return; }
    hideBusy(); performance.mark("bv-parsed");
    // tabs: keep the board on screen in its own tab (up to MAXT), else replace it
    if (!tabsAllowed()) { TABS.length = 0; TAB = -1; }
    if (S.board && TAB >= 0 && TABS.length < MAXT) { TABS[TAB] = tabSnap(); S.photos = {}; S.align = null; S.trace = null; S.bomSel = null; TAB = -1; }
    else if (S.board && TAB >= 0) toast(t("tabMax").replace("{n}", MAXT));
    if (TAB < 0) { TAB = TABS.length; TABS.push(null); }
    S.board = b; S.files = data; S.sel = null; S.hover = null; S.measure = null; S.trace = null;
    b.fileName = b.fileName || data.map(d => d.name).join(", ");
    S.hash = await fileHash(data);
    S.proj = null; S.projSaved = null; S.projOther = false; S.lastDeleted = null; S.delArm = false; S.askQ = ""; S.askR = null;
    try { const all = new Uint8Array(data.reduce((n, d) => n + d.data.length, 0)); let o = 0; data.forEach(d => { all.set(d.data, o); o += d.data.length; }); S.boardSha = await PWSchema.sha256(all); } catch (e) { S.boardSha = null; }
    if (window.PWStore && S.boardSha) PWStore.findByBoard(S.boardSha).then(P => { if (P && S.board === b) { S.proj = P; S.projSaved = P.updated; toast(t("lgFound")); renderLog(); } }).catch(() => {});
    S.notes = LS.get("bv_notes:" + S.hash, { board: "", parts: {}, pins: {} });
    const vs = LS.get("bv_view:" + S.hash, null);
    S.view.rot = vs ? vs.rot | 0 : 0; S.view.mirror = vs ? !!vs.mirror : false; S.view.side = vs && vs.side ? vs.side : "T";
    // a board with every part on the bottom: start on the bottom
    if (!vs && b.parts.length && !b.parts.some(p => p.side !== "B")) S.view.side = "B";
    // a short pause so receiving the board and drawing it are separate tasks (no main-thread task over 100 ms)
    await new Promise(r => setTimeout(r, 0)); if (S.board !== b) return;
    buildGrid(); $("drop").style.display = "none"; $("err").innerHTML = "";
    S.power = PRE_POWER.get(b) || null; S.bga = new Map(); S.bom = null; S.bomSel = null; S.powerSel = null; S.cmp = null; Object.keys(S.photos).forEach(removePhoto); S.align = null; alignBar();
    syncSideButtons(); resize(); fit(); renderInfo(); renderLists(); updateStat(); renderLog(); renderAsk(); renderTabs();
    // the Power analysis (≈150 ms on 50k pins) runs after the board is on screen, so the page stays responsive
    setTimeout(() => { if (S.board === b) renderPower(); }, 0);
    document.title = b.fileName + " · Shubietah Boardview";
    cv.focus();
    applyHint();
    if (window.PWBridge && PWBridge.embedded) {
      const pins = []; b.pins.forEach(p => { if (p.part >= 0) pins.push([b.parts[p.part].name, String(p.num), p.net || ""]); });
      PWBridge.summary({ file: b.fileName, format: b.format, parts: b.parts.map(p => p.name), pins: pins, nets: b.nets.size });
    }
  }
  /* ================= deep-link hint: #find=NET or #part=REF ================= */
  // A link such as /boardview#find=PP1V1 (from /troubleshoot) only says what to look for once the
  // user's own board is open. Nothing is loaded or sent because of it.
  function readHint() {
    const h = new Map(); // not URLSearchParams: "+" in rail names (+3V3) must stay "+"
    for (const kv of String(location.hash || "").replace(/^#/, "").split("&")) { const i = kv.indexOf("="); if (i > 0) { try { h.set(kv.slice(0, i), decodeURIComponent(kv.slice(i + 1))); } catch (e) {} } }
    const v = (h.get("find") || h.get("part") || "").trim().slice(0, 64);
    return /^[\w+\-./#()\[\]:]+$/.test(v) ? v : "";
  }
  function applyHint() {
    const v = readHint(); if (!v) return;
    if (!S.board) { $("q").value = v; return; }
    const f = findName(v);
    if (f) { if (f.kind === "pin") select(f, { zoom: true }); else pick(f); }
    else { $("q").value = v; toast(t("notFound") + ": " + v); }
  }
  window.addEventListener("hashchange", applyHint);
  async function fileHash(data) {
    try {
      const all = new Uint8Array(data.reduce((n, d) => n + d.data.length, 0)); let o = 0; data.forEach(d => { all.set(d.data, o); o += d.data.length; });
      const h = await crypto.subtle.digest("SHA-256", all);
      return Array.from(new Uint8Array(h)).slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
    } catch (e) { return data.map(d => d.name + d.data.length).join("|"); }
  }
  function showError(e, file, data) {
    if (S.board && TAB >= 0 && tabsAllowed()) { TABS[TAB] = tabSnap(); S.photos = {}; S.align = null; TAB = -1; } // the board stays in its tab
    else if (!tabsAllowed()) { TABS.length = 0; TAB = -1; }
    $("drop").style.display = ""; S.board = null; S.sel = null; draw(); updateStat(); renderTabs();
    const rep = file ? BVFormats.report(file) : null;
    $("err").innerHTML = `<div class="err"><b>${esc(t("unsupported"))}</b><div>${esc(e.message || e)}</div>` +
      (e.needKey ? `<form id="fzForm" style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><textarea name="k" rows="3" placeholder="0x........ 0x........ … (44 numbers)" style="flex:1;min-width:200px;font-family:ui-monospace,monospace;font-size:11px"></textarea><button type="submit">${esc(t("useKey"))}</button></form>` : "") +
      (rep ? `<details><summary style="cursor:pointer;margin-top:6px">${esc(t("details"))}</summary><pre>${esc(`file: ${rep.name}\nsize: ${rep.size} bytes\nbinary: ${rep.binary ? "yes" : "no"}\nfirst bytes: ${rep.head}`)}</pre></details>` : "") + `</div>`;
    const f = $("fzForm");
    if (f) f.onsubmit = ev => { ev.preventDefault(); const k = BVFormats.parseFzKey(f.k.value);
      if (!k) { f.k.style.outline = "2px solid var(--fail)"; toast(t("badKey")); return; }
      LS.set("bv_fzkey", f.k.value.trim()); loadBoard(data); };
  }
  function syncSideButtons() {
    $("vT").classList.toggle("on", S.view.side === "T"); $("vB").classList.toggle("on", S.view.side === "B"); $("vBoth").classList.toggle("on", S.view.side === "both");
    $("bMir").classList.toggle("on", S.view.mirror);
    const st = $("sidetag"); st.style.display = S.board && S.view.side !== "both" ? "block" : "none";
    st.textContent = (S.view.side === "T" ? t("top") : t("bottom")).toUpperCase() + (S.view.side === "B" !== S.view.mirror ? " · " + t("mirror").toUpperCase() : "");
    if (S.hash) LS.set("bv_view:" + S.hash, { rot: S.view.rot, mirror: S.view.mirror, side: S.view.side });
  }
  function updateStat() {
    const b = S.board; $("stat").textContent = b ? `${b.format} · ${b.parts.length.toLocaleString()} ${t("parts")} · ${b.pins.length.toLocaleString()} ${t("pins")} · ${b.nets.size.toLocaleString()} ${t("nets")}` + (() => { const v = b.nails.filter(n => n.via).length, tp = b.nails.length - v; return (tp ? ` · ${tp} ${t("nails")}` : "") + (v ? ` · ${v} vias` : ""); })() : "";
    $("nParts").textContent = b ? b.parts.length : 0; $("nNets").textContent = b ? b.nets.size : 0;
  }

  /* ================= selection ================= */
  function select(s, opts) {
    opts = opts || {};
    const b = S.board; if (!b) return;
    if (s && s.kind === "pin") s.net = b.pins[s.i].net;
    if (s && s.kind === "nail") s.net = b.nails[s.i].net;
    if (s && s.kind === "part") s.net = null;
    if (s && s.kind === "pin" && (!s.net || isNC(s.net))) s.net = null;
    S.sel = s; if (s) S.bomSel = null; if (S.trace && (!s || s.net !== S.trace.root) && !(opts.keepTrace && s && S.trace.nets.has(s.net))) S.trace = null;
    draw(); renderInfo();
    if ($("pane-log").classList.contains("act")) renderLog();
    if ($("pane-ask").classList.contains("act")) renderAsk();
    if (opts.tab !== false) showTab("info");
    if (s && opts.zoom) zoomToSel();
    if (s && PDF.doc && opts.pdf !== false) { const q = s.kind === "part" ? b.parts[s.i].name : s.kind === "pin" && opts.pdfPart ? b.parts[b.pins[s.i].part].name : s.net; if (q) pdfSearch(q, { jump: PDF.visible() }); }
    if (s && window.PWBridge) {
      if (s.kind === "part") PWBridge.select("part", b.parts[s.i].name);
      else if (s.kind === "pin") { const p = b.pins[s.i], ref = p.part >= 0 ? b.parts[p.part].name : ""; PWBridge.select("pin", ref + "." + p.num, { ref: ref, pin: String(p.num), net: s.net || "" }); }
      else if (s.net) PWBridge.select("net", s.net);
    }
  }
  function zoomToSel() {
    const b = S.board, s = S.sel; if (!s) return;
    if (s.kind === "part") { const p = b.parts[s.i]; zoomToBox(p.bb[0], p.bb[1], p.bb[2], p.bb[3], p.side); }
    else if (s.kind === "pin") { const p = b.pins[s.i]; zoomToBox(p.x - p.r * 6, p.y - p.r * 6, p.x + p.r * 6, p.y + p.r * 6, p.side); }
    else if (s.kind === "net") zoomToNet(s.net);
    else if (s.kind === "nail") { const n = b.nails[s.i]; zoomToBox(n.x - 80, n.y - 80, n.x + 80, n.y + 80, n.side); }
  }
  function zoomToNet(net) {
    const b = S.board, a = b.nets.get(net); if (!a) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, sides = new Set();
    a.pins.forEach(i => { const p = b.pins[i]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); sides.add(p.side); });
    a.nails.forEach(i => { const p = b.nails[i]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); sides.add(p.side); });
    if (sides.has("T") && sides.has("B") && S.view.side !== "both") { S.view.side = "both"; syncSideButtons(); fit(); return; }
    const side = sides.has("T") ? "T" : sides.has("B") ? "B" : "O";
    const w = x1 - x0, h = y1 - y0; zoomToBox(x0 + w / 3, y0 + h / 3, x1 - w / 3, y1 - h / 3, side);
  }
  function findName(q) {
    const b = S.board; if (!b || !q) return null; q = q.trim(); const Q = q.toUpperCase();
    const pi = b.parts.findIndex(p => p.name.toUpperCase() === Q); if (pi >= 0) return { kind: "part", i: pi };
    for (const k of b.nets.keys()) if (k.toUpperCase() === Q) return { kind: "net", net: k };
    // part.pin like U7000.12 or U7000-12
    const m = /^(.+?)[.\-:](\w+)$/.exec(q); if (m) { const p = b.parts.findIndex(x => x.name.toUpperCase() === m[1].toUpperCase()); if (p >= 0) { const pin = b.parts[p].pins.find(i => String(b.pins[i].num).toUpperCase() === m[2].toUpperCase()); if (pin != null) return { kind: "pin", i: pin }; } }
    return null;
  }

  /* ================= side panel: info ================= */
  function kindChip(n) { const k = netKind(n); return `<span class="chip ${k === "rail" ? "rail" : ""}">${esc(t(k))}</span>`; }
  const netLink = n => n ? `<a class="lnk mono" data-net="${esc(n)}">${esc(n)}</a>` : `<span class="dim">–</span>`;
  const partLink = i => `<a class="lnk mono" data-part="${i}">${esc(S.board.parts[i].name)}</a>`;
  // knowledge-base links: on the website they are same-site; in the free app (Shubietah Board & Schematic) they open
  // the website instead, because the app has no knowledge base of its own.
  const ON_SITE = /(^|\.)shubietah\.com$|\.workers\.dev$|^site\.test$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) && !/tauri/i.test(location.hostname);
  const KBH = path => (ON_SITE ? "" : "https://www.shubietah.com") + path;
  function kbLinks(q, ic) {
    return `<a class="btn" href="${KBH(`/#search/${enc(q)}`)}" target="_blank" rel="noopener">${esc(t("cases"))} ↗</a>` + (ic ? ` <a class="btn" href="${KBH(`/#ic/${enc(q)}`)}" target="_blank" rel="noopener">${esc(t("partsIcs"))} ↗</a>` : "");
  }
  // board number from the file name: same patterns as the knowledge base (pipeline/boards.py) plus a few vendor
  // ones; Apple revision letters are one board (820-00165-A = 820-00165). It is read from the NAME, so it is shown
  // as "from the file name", never as verified.
  function boardNumber(name) {
    const m = /(?:^|[^A-Z0-9])(820-\d{4,5}(?:-[A-Z0-9])?|LA-?[A-Z]?\d{3,4}[A-Z]{0,2}P?|DA[0-9A-Z]{3,4}MB[0-9A-Z]{3,4}|NM-[A-Z]\d{3,4}|6050A\d{7}|MS-[0-9A-Z]{4,5}|448\.[0-9A-Z]{5}\.[0-9A-Z]{4}|PG1\d{2}|DA0[A-Z0-9]{5,9}|DAZ[A-Z0-9]{5,9}|60NB[0-9A-Z]{4}|BA41-\d{5}[A-Z]?)(?![A-Z0-9])/i.exec(String(name || "").replace(/_/g, " "));
    if (!m) return null;
    return m[1].toUpperCase().replace(/^LA(\d|[A-Z]\d)/, "LA-$1").replace(/^(820-\d{4,5})-[A-Z]$/, "$1");
  }
  // knowledge-base board pages (kb/links.json: board number -> page). Same-site static file, fetched only when a
  // board number is found; nothing about the user's file is sent. Missing file (offline app) = no page link.
  let KBLINKS = null;
  function kbBoardPage(bn) {
    if (KBLINKS === null && !ON_SITE) KBLINKS = {};
    if (KBLINKS === null) { KBLINKS = fetch(new URL("kb/links.json", location.href)).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => (KBLINKS = (j && j.board) || {})); }
    if (KBLINKS && typeof KBLINKS.then === "function") { KBLINKS.then(() => { if (S.board) renderInfo(); }); return null; }
    return (KBLINKS || {})[bn] || null;
  }
  /* ================= M6: board photo overlay (pcb-workbench/pw-photo.js), aligned by the user ================= */
  function phMatrix(ph) { return ph.fit && ph.fit.ok ? ph.fit.m : (ph.m0 || (ph.m0 = PWPhoto.initial(ph.img.naturalWidth, ph.img.naturalHeight, S.board.bb))); }
  const phMm = v => (v * 0.0254).toFixed(2);
  function phSave(ph) { if (S.hash && ph.key) LS.set("bv_photo:" + S.hash + ":" + ph.key, { pairs: ph.pairs, op: ph.op, th: ph.th || null }); }
  function phRefit(ph) { ph.fit = ph.pairs.length >= 3 ? PWPhoto.fit(ph.pairs) : null; phSave(ph); }
  // thermal image (pcb-workbench/pw-thermal.js): heat from the image colours with the user's palette; parts
  // under the hottest spots once the image is lined up; °C only from the scale the user types
  function thSpots(ph) {
    if (!ph.th || !window.PWThermal) return null;
    const k = ph.th.pal;
    if (!ph.thMap || ph.thMap.palette !== k) {
      const iw = ph.img.naturalWidth, ih = ph.img.naturalHeight, sc = Math.min(1, 384 / Math.max(iw, ih));
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(iw * sc)); c.height = Math.max(1, Math.round(ih * sc));
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(ph.img, 0, 0, c.width, c.height);
      let id; try { id = g.getImageData(0, 0, c.width, c.height); } catch (e) { return null; }
      const map = PWThermal.heatMap(id, k, { step: 1 }); map.scale = sc; ph.thMap = map;
      const hs = PWThermal.hotSpots(map, { max: 5 }); hs.spots.forEach(q => { q.u /= sc; q.v /= sc; }); ph.thHot = hs;
    }
    return ph.thHot;
  }
  function thBox(ph, side) {
    const T = ph.th, hs = thSpots(ph), opt = k => `<option value="${k}"${T && T.pal === k ? " selected" : ""}>${esc(t("thPal_" + k))}</option>`;
    let h = `<label style="font-size:12px;display:flex;gap:6px;align-items:center;margin-top:8px"><input id="phTh" type="checkbox"${T ? " checked" : ""}> ${esc(t("thIs"))}</label>`;
    if (!T) return h;
    h += `<div style="font-size:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0"><label>${esc(t("thPal"))} <select id="phPal">${PWThermal.PALETTES.map(opt).join("")}</select></label>` +
      `<label>${esc(t("thMin"))} <input id="phMin" type="number" step="0.1" style="width:64px" value="${T.min != null ? esc(T.min) : ""}"></label><label>${esc(t("thMax"))} <input id="phMax" type="number" step="0.1" style="width:64px" value="${T.max != null ? esc(T.max) : ""}"></label></div>`;
    h += `<p class="dim" style="font-size:12px;margin:0 0 6px">${esc(t("thNote"))}</p>`;
    if (hs && hs.offPalette) return h + `<p style="font-size:12px">${esc(t("thOff").replace("{n}", Math.round(hs.cover * 100)))}</p>`;
    if (!hs || !hs.spots.length) return h + `<p style="font-size:12px">${esc(t("thNone"))}</p>`;
    const aligned = ph.fit && ph.fit.ok, sc = T.min != null && T.max != null ? { min: +T.min, max: +T.max } : null;
    h += `<h4 style="margin:8px 0 4px">${esc(t("thHot"))} <span class="chip">${esc(t("thFromColour"))}</span></h4>`;
    if (!aligned) h += `<p class="dim" style="font-size:12px;margin:0 0 4px">${esc(t("thAlign"))}</p>`;
    hs.spots.forEach((q, k) => {
      const tc = PWThermal.tempOf(q.heat, sc), lvl = Math.round(q.heat * 100);
      let where = "";
      if (aligned) {
        const w = PWPhoto.apply(ph.fit.m, q.u, q.v), P = PWThermal.partsAt(S.board, w[0], w[1], side, 60).slice(0, 3);
        q.b = w;
        where = P.length ? (P[0].inside ? esc(t("thOn")) + " " : esc(t("thNear")) + " ") + P.map(x => `<a class="lnk mono" data-part="${x.i}">${esc(x.name)}</a>`).join(", ") : esc(t("thNoPart"));
      }
      h += `<div style="font-size:12px;margin:3px 0"><b>${k + 1}.</b> ${esc(t("thLevel").replace("{n}", lvl))}${tc != null ? ` · ≈ <b>${tc} °C</b> <span class="dim">(${esc(t("thEst"))})</span>` : ""}${where ? " · " + where : ""}</div>`;
    });
    return h;
  }
  function photoBox() {
    if (!window.PWPhoto) return "";
    const side = S.view.side; let h = `<div class="box" id="phBox"><h4>${esc(t("phT"))}</h4>`;
    if (side === "both") return h + `<div class="dim" style="font-size:12px">${esc(t("phBoth"))}</div></div>`;
    const ph = S.photos[side], sideName = t(side === "T" ? "top" : "bottom").toLowerCase();
    if (!ph) return h + `<div class="dim" style="font-size:12px;margin-bottom:6px">${esc(t("phHelp"))}</div><div class="acts" style="margin:0"><button id="bPhOpen" type="button">${esc(t("phOpen").replace("{side}", sideName))}</button></div></div>`;
    const f = ph.fit, n = ph.pairs.length;
    let st;
    if (n < 3) st = (n ? t("phFew").replace("{n}", n) + " " : "") + t("phNot");
    else if (!f || !f.ok) st = t("phLine");
    else if (!f.measured) st = t("phExact");
    else st = t("phFit").replace("{n}", n).replace("{rms}", phMm(f.rms)).replace("{max}", phMm(f.max));
    h += `<div style="font-size:12px;margin-bottom:6px"><span class="mono" style="word-break:break-all">${esc(ph.name)}</span>${f && f.ok ? ` <span class="chip">${esc(t("phByYou"))}</span>` : ""}</div>`;
    h += `<p id="phStatus" style="font-size:12px;margin:0 0 6px">${esc(st)}</p>`;
    if (f && f.ok && f.measured) h += `<div id="phRes" style="font-size:12px;margin-bottom:6px">${f.residuals.map((r, k) => `<div>${esc(t("phPt"))} ${k + 1}: <span class="mono">${phMm(r)} ${esc(t("mm"))}</span>${r === f.max && n >= 4 && f.max > 1.5 * f.rms ? ` <span class="chip">${esc(t("phWorst"))}</span>` : ""}</div>`).join("")}</div>`;
    h += `<label style="font-size:12px;display:flex;gap:8px;align-items:center">${esc(t("phOpacity"))} <input id="phOp" type="range" min="0" max="100" value="${Math.round(ph.op * 100)}" style="flex:1"></label>`;
    if (window.PWThermal) h += thBox(ph, side);
    return h + `<div class="acts" style="margin:6px 0 0"><button id="bPhAlign" type="button" class="${S.align ? "on" : ""}" aria-pressed="${!!S.align}">${esc(t(S.align ? "phDone" : "phAlign"))}</button>${n ? `<button id="bPhUndo" type="button">${esc(t("phUndo"))}</button><button id="bPhClear" type="button">${esc(t("phClear"))}</button>` : ""}<button id="bPhRemove" type="button">${esc(t("phRemove"))}</button></div></div>`;
  }
  function openPhoto(file) {
    const side = S.view.side; if (!file || side === "both" || !S.board) return;
    try { if (window.PWLimits) PWLimits.checkBytes("image", file.size, LANG); } catch (e) { toast(e.message); return; }
    const url = URL.createObjectURL(file), img = new Image(), board = S.board;
    img.onload = () => {
      try { if (window.PWLimits) PWLimits.checkCount("pixels", img.naturalWidth * img.naturalHeight, LANG); } catch (e) { URL.revokeObjectURL(url); toast(e.message); return; }
      if (S.board !== board) { URL.revokeObjectURL(url); return; }
      removePhoto(side);
      const key = side + ":" + file.name + ":" + file.size, saved = S.hash ? LS.get("bv_photo:" + S.hash + ":" + key, null) : null;
      const ph = S.photos[side] = { img, url, name: file.name, key, pairs: saved && Array.isArray(saved.pairs) ? saved.pairs : [], op: saved && saved.op != null ? +saved.op : 0.6, fit: null, th: saved && saved.th && window.PWThermal && PWThermal.PALETTES.includes(saved.th.pal) ? saved.th : null };
      phRefit(ph); renderInfo(); alignBar(); draw();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast(t("phErrImg")); };
    img.src = url;
  }
  function removePhoto(side) { const ph = S.photos[side]; if (ph) { URL.revokeObjectURL(ph.url); delete S.photos[side]; } if (S.align && S.align.side === side) S.align = null; }
  function alignBar() {
    const el = $("alignbar"); if (!el) return;
    const ph = S.align && S.photos[S.align.side];
    if (!ph || S.view.side !== S.align.side) { el.style.display = "none"; return; }
    const k = ph.pairs.length + 1;
    el.innerHTML = `<span>${esc(t(S.align.step === "board" ? "phStepB" : "phStepP").replace("{k}", k))}</span> <button id="bPhBarDone" type="button">${esc(t("phDone"))}</button>`;
    el.style.display = "flex"; $("bPhBarDone").onclick = () => { S.align = null; alignBar(); renderInfo(); draw(); };
  }
  function alignClick(x, y, h) {
    const ph = S.photos[S.align.side], p = passes().find(q => q.side === S.align.side); if (!ph || !p) { S.align = null; alignBar(); return; }
    if (S.align.step === "board") {
      S.align.b = h && (h.kind === "pin" || h.kind === "nail") ? snap(h) : ap(p.im, x, y);
      S.align.step = "photo";
    } else {
      const w = ap(p.im, x, y), q = PWPhoto.apply(PWPhoto.invert(phMatrix(ph)), w[0], w[1]);
      ph.pairs.push({ p: [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10], b: S.align.b }); S.align.b = null; S.align.step = "board";
      phRefit(ph); renderInfo();
    }
    alignBar(); draw();
  }
  /* ================= M6: compare with another revision (pcb-workbench/pw-revcompare.js), files only ================= */
  function cmpBox() {
    if (!window.PWRevCompare) return "";
    let h = `<div class="box" id="cmpBox"><h4>${esc(t("cmpT"))}</h4>`;
    const C = S.cmp;
    if (!C) return h + `<div class="dim" style="font-size:12px;margin-bottom:6px">${esc(t("cmpHelp"))}</div><div class="acts" style="margin:0"><button id="bCmp" type="button">${esc(t("cmpOpen"))}</button></div></div>`;
    const r = C.r, b = S.board, idx = new Map(); b.parts.forEach((p, i) => idx.set(p.name.toUpperCase(), i));
    const CAP = 200, more = (l) => l.length > CAP ? ` <span class="dim">${esc(t("cmpMore").replace("{n}", (l.length - CAP).toLocaleString()))}</span>` : "";
    const pl = (l) => l.slice(0, CAP).map(n => idx.has(n.toUpperCase()) ? `<a class="lnk mono" data-part="${idx.get(n.toUpperCase())}">${esc(n)}</a>` : `<span class="mono">${esc(n)}</span>`).join(", ") + more(l);
    const nl = (l, here) => l.slice(0, CAP).map(n => here ? `<a class="lnk mono" data-net="${esc(n)}">${esc(n)}</a>` : `<span class="mono">${esc(n)}</span>`).join(", ") + more(l);
    const sec = (k, n, body) => n ? `<details data-cmp="${k}"${n <= 20 ? " open" : ""}><summary><b>${esc(t(k))}</b> <span class="chip">${n.toLocaleString()}</span></summary><div style="font-size:12px;margin:4px 0 8px">${body}</div></details>` : "";
    h += `<div style="font-size:12px;margin-bottom:6px">${esc(t("cmpWith"))}: <span class="mono" style="word-break:break-all">${esc(C.name)}</span> <span class="chip">${esc(t("cmpFile"))}</span></div>`;
    h += `<div class="kv" id="cmpCounts"><b>${esc(t("cmpSame"))}</b><span data-n="same">${r.parts.same.toLocaleString()}</span><b>${esc(t("cmpChanged"))}</b><span data-n="changed">${r.parts.changed.length.toLocaleString()}</span><b>${esc(t("cmpPartsOnlyA"))}</b><span data-n="onlyA">${r.parts.onlyA.length.toLocaleString()}</span><b>${esc(t("cmpPartsOnlyB"))}</b><span data-n="onlyB">${r.parts.onlyB.length.toLocaleString()}</span><b>${esc(t("cmpRenamed"))}</b><span data-n="renamed">${r.nets.renamed.length.toLocaleString()}</span><b>${esc(t("cmpNetsOnlyA"))}</b><span data-n="netsA">${r.nets.onlyA.length.toLocaleString()}</span><b>${esc(t("cmpNetsOnlyB"))}</b><span data-n="netsB">${r.nets.onlyB.length.toLocaleString()}</span></div>`;
    const none = !r.parts.changed.length && !r.parts.onlyA.length && !r.parts.onlyB.length && !r.nets.renamed.length && !r.nets.onlyA.length && !r.nets.onlyB.length;
    if (none) h += `<p id="cmpNone">${esc(t("cmpNone"))}</p>`;
    const np = (v) => v == null ? `<i class="dim">${esc(t("cmpNoPin"))}</i>` : (v ? `<span class="mono">${esc(v)}</span>` : `<i class="dim">${esc(t("nc"))}</i>`);
    h += sec("cmpChanged", r.parts.changed.length, r.parts.changed.slice(0, CAP).map(c => `<div>${idx.has(c.ref.toUpperCase()) ? `<a class="lnk mono" data-part="${idx.get(c.ref.toUpperCase())}">${esc(c.ref)}</a>` : esc(c.ref)}: ${c.pins.slice(0, 12).map(d => `<span class="mono">${esc(d.num)}</span> ${np(d.a)} → ${np(d.b)}`).join("; ")}${c.pins.length > 12 ? " …" : ""}</div>`).join("") + more(r.parts.changed));
    h += sec("cmpPartsOnlyA", r.parts.onlyA.length, pl(r.parts.onlyA));
    h += sec("cmpPartsOnlyB", r.parts.onlyB.length, nl(r.parts.onlyB, false));
    h += sec("cmpRenamed", r.nets.renamed.length, r.nets.renamed.slice(0, CAP).map(x => `<div><a class="lnk mono" data-net="${esc(x.a)}">${esc(x.a)}</a> → <span class="mono">${esc(x.b)}</span> <span class="chip">${esc(t(x.how === "exact" ? "cmpExact" : "cmpPartial"))}</span></div>`).join("") + more(r.nets.renamed));
    h += sec("cmpNetsOnlyA", r.nets.onlyA.length, nl(r.nets.onlyA, true));
    h += sec("cmpNetsOnlyB", r.nets.onlyB.length, nl(r.nets.onlyB, false));
    return h + `<div class="acts" style="margin:6px 0 0">${none ? "" : `<button id="bCmpCsv" type="button">${esc(t("cmpCsv"))}</button>`}<button id="bCmp" type="button">${esc(t("cmpOpen"))}</button><button id="bCmpClear" type="button">${esc(t("cmpClear"))}</button></div></div>`;
  }
  async function compareFiles(files) {
    const boards = [...files]; if (!boards.length || !S.board) return;
    const a = S.board;
    try { if (window.PWLimits) PWLimits.checkBytes("board", boards.reduce((n, f) => n + f.size, 0), LANG); } catch (e) { toast(e.message); return; }
    toast(t("loading"));
    try {
      const data = await Promise.all(boards.map(async f => ({ name: f.name, data: await readFile(f) })));
      const b = await parseBoard(data, { fzKey: BVFormats.parseFzKey(LS.get("bv_fzkey", "")), lang: LANG });
      if (S.board !== a) return;
      S.cmp = { name: data.map(d => d.name).join(", "), r: PWRevCompare.compare(a, b) };
      toast(""); S.sel = null; renderInfo(); showTab("info");
      const el = $("cmpBox"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
    } catch (e) { if (!e.cancelled) toast(e.message || String(e)); }
  }
  function renderInfo() {
    const el = $("pane-info"), b = S.board;
    if (!b) { el.innerHTML = `<p class="dim">${esc(t("dropP"))}</p>`; return; }
    const s = S.sel; let h = "";
    const legend = `<div class="legend"><span><i style="background:${C.pin}"></i>${esc(t("legendPin"))}</span><span><i style="background:${C.gnd}"></i>${esc(t("legendGnd"))}</span><span><i style="background:${C.rail}"></i>${esc(t("legendRail"))}</span><span><i style="background:${C.nc}"></i>${esc(t("legendNc"))}</span><span><i style="background:${C.nail};border-radius:2px"></i>${esc(t("legendNail"))}</span><span><i style="background:${C.net}"></i>${esc(t("legendNet"))}</span></div>`;
    if (!s && S.bomSel != null && window.PWBom) {
      h += bomBlock(S.bomSel);
    } else if (!s) {
      const top = b.parts.filter(p => p.side === "T").length, bot = b.parts.filter(p => p.side === "B").length, bn = boardNumber(b.fileName);
      h += `<div class="h2 mono" style="word-break:break-all">${esc(b.fileName)}</div><div class="kv"><b>${esc(t("format"))}</b><span>${esc(b.format)}</span>
        <b>${esc(t("tParts"))}</b><span>${b.parts.length.toLocaleString()} (${top} ${esc(t("topParts"))}, ${bot} ${esc(t("botParts"))})</span>
        <b>${esc(t("pinsOf"))}</b><span>${b.pins.length.toLocaleString()}</span><b>${esc(t("tNets"))}</b><span>${b.nets.size.toLocaleString()}</span>` +
        (b.nails.length ? `<b>${esc(t("nails"))}</b><span>${b.nails.length}</span>` : "") + `</div>`;
      if (bn) { const pg = kbBoardPage(bn);
        h += `<div class="box" id="kbBoard"><h4>${esc(t("boardNo"))}: <span class="mono">${esc(bn)}</span> <span class="chip">${esc(t("fromName"))}</span></h4>` +
          (pg ? `<div style="font-size:13px;margin-bottom:6px">${esc(t("kbExact"))}</div>` : "") +
          `<div class="acts" style="margin:0">${pg ? `<a class="btn pri" data-kb="exact" href="${KBH(`/kb/${esc(pg)}`)}" target="_blank" rel="noopener">${esc(t("kbBoardPage"))} ↗</a>` : ""}<a class="btn" data-kb="board" href="${KBH(`/#board/${enc(bn)}`)}" target="_blank" rel="noopener">${esc(t("casesBoard"))} ↗</a><a class="btn" href="${KBH(`/#bios/${enc(bn)}`)}" target="_blank" rel="noopener">${esc(t("biosSch"))} ↗</a></div>` +
          `<div class="dim" style="font-size:11px;margin-top:6px">${esc(t("kbRank"))}</div></div>`; }
      h += cmpBox() + photoBox();
      h += `<p class="dim">${esc(t("nothing"))}</p>${legend}`;
      h += `<div class="box"><h4>${esc(t("notes"))}</h4><textarea data-note="board">${esc(S.notes.board || "")}</textarea><div class="dim" style="font-size:11px;margin-top:4px">${esc(t("notesHint"))}</div><div class="acts" style="margin-bottom:0"><button id="bExport">${esc(t("exportNotes"))}</button></div></div>`;
    } else if (s.kind === "part" || s.kind === "pin") {
      const pi = s.kind === "part" ? s.i : b.pins[s.i].part, p = pi >= 0 ? b.parts[pi] : null;
      if (s.kind === "pin") {
        const q = b.pins[s.i];
        h += `<div class="h2"><span class="mono">${p ? esc(p.name) : "?"}.${esc(q.num)}</span>${q.net ? kindChip(q.net) : ""}</div>
          <div class="kv"><b>${esc(t("net"))}</b><span>${netLink(q.net)}</span>${q.name && q.name !== q.num ? `<b>${esc(t("pin"))}</b><span class="mono">${esc(q.name)}</span>` : ""}
          <b>${esc(t("side"))}</b><span>${esc(t("side" + (q.side || "O")))}</span></div>`;
        const key = (p ? p.name : "?") + ":" + q.num;
        h += `<div class="kv"><b>${esc(t("measured"))}</b><input data-pinnote="${esc(key)}" value="${esc(S.notes.pins[key] || "")}" placeholder="0.45 V diode / 3.3 V / 10 kΩ"></div>`;
        if (q.net && b.nets.get(q.net)) h += netBlock(q.net, true);
      }
      if (p) h += partBlock(pi, s.kind === "pin" ? s.i : -1);
    } else if (s.kind === "net") {
      h += `<div class="h2 mono">${esc(s.net)} ${kindChip(s.net)}</div>` + netBlock(s.net, false);
    } else if (s.kind === "nail") {
      const n = b.nails[s.i];
      h += `<div class="h2">${esc(t("tp"))} <span class="mono">${esc(n.probe)}</span></div><div class="kv"><b>${esc(t("net"))}</b><span>${netLink(n.net)}</span><b>${esc(t("side"))}</b><span>${esc(t("side" + n.side))}</span></div>`;
      if (n.net && b.nets.get(n.net)) h += netBlock(n.net, true);
    }
    el.innerHTML = h;
  }
  function netBlock(net, small) {
    const b = S.board, a = b.nets.get(net); if (!a) return "";
    const by = new Map(); a.pins.forEach(i => { const p = b.pins[i]; const k = p.part; if (!by.has(k)) by.set(k, []); by.get(k).push(p.num); });
    const list = Array.from(by.entries()).sort((x, y) => (b.parts[x[0]] ? b.parts[x[0]].name : "").localeCompare(b.parts[y[0]] ? b.parts[y[0]].name : "", undefined, { numeric: true }));
    const lim = small ? 40 : 400;
    let h = `<div class="box"><h4>${small ? esc(t("net")) + " " + netLink(net) + " · " : ""}${a.pins.length} ${esc(t("pins"))} · ${by.size} ${esc(t("parts"))}</h4>
      <div class="acts" style="margin-top:0"><button data-act="zoomnet" data-v="${esc(net)}">${esc(t("zoomNet"))}</button>${!small && !isNC(net) && !isGnd(net) ? `<button data-act="trace" class="${S.trace && S.trace.root === net ? "on" : ""}">${esc(t(S.trace && S.trace.root === net ? "traceOff" : "trace"))}</button>` : ""}${!small && !isNC(net) && !isGnd(net) && S.trace && S.trace.root === net ? `<span role="group" aria-label="${esc(t("trMode"))}" style="display:inline-flex;gap:0">${["same", "links", "passive"].map(m => `<button data-act="tracemode" data-v="${m}" class="${S.trace.mode === m ? "on" : ""}" aria-pressed="${S.trace.mode === m}" style="border-radius:0">${esc(t("tr_" + m))}</button>`).join("")}</span>` : ""}${PDF.doc ? `<button data-act="pdf" data-v="${esc(net)}">${esc(t("findPdf"))}</button>` : ""}${isNC(net) || isGnd(net) ? "" : kbLinks(net)}</div>
      <div style="font-size:12px;line-height:1.9">${list.slice(0, lim).map(([pi, nums]) => (pi >= 0 ? partLink(pi) : "?") + `<span class="dim">.${esc(nums.slice(0, 6).join(","))}${nums.length > 6 ? "…" : ""}</span>`).join(" &nbsp; ")}${list.length > lim ? ` <span class="dim">+${list.length - lim}</span>` : ""}</div>`;
    if (!small && S.trace && S.trace.root === net) {
      const L = S.trace.list.slice(1), md = S.trace.mode;
      h += `<div style="font-size:12px;margin-top:8px"><b>${esc(t("traceH"))}</b> <span class="chip">${esc(t("tr_" + md))}</span><div class="dim" style="font-size:11px;margin:2px 0 4px">${esc(t("trNote_" + md))}</div>` + (md === "same" ? "" : L.length ? `<div style="line-height:1.9">` +
        L.map(x => `<div style="padding-inline-start:${(x.depth - 1) * 14}px"><span class="dim">${esc(x.from)} →</span> ${partLink(x.via)} <span class="chip" data-hop="${hopKind(b.parts[x.via])}">${esc(t("hop_" + hopKind(b.parts[x.via])))}</span> <span class="dim">→</span> ${netLink(x.net)}${isRail(x.net) ? ` <span class="chip rail">${esc(t("rail"))}</span>` : ""}</div>`).join("") + `</div>` : `<div class="dim">${esc(t(md === "links" ? "trNoneLinks" : "traceNone"))}</div>`) + `</div>`;
    }
    if (window.PWProbe && !isNC(net)) {
      const R = PWProbe.find(b, net, { side: S.view.side, kind: partKind }), lim2 = small ? 4 : 8;
      if (R.length) h += `<div id="probeBox" style="font-size:12px;margin-top:8px"><b>${esc(t("probeH"))}</b>` + (small ? "" : `<div class="dim" style="font-size:11px;margin:2px 0 4px">${esc(t("probeNote"))}</div>`) +
        `<div style="line-height:1.9">${R.slice(0, lim2).map(x => `<a class="lnk mono" data-probe="${x.nail != null ? "n" + x.nail : "p" + x.pin}">${esc(x.name)}</a> <span class="chip" data-pk="${x.what}">${esc(t("probe_" + x.what))}</span> <span class="dim">${esc(t("side" + (x.side || "O")))}</span>`).join("<br>")}</div>` +
        (R.length > lim2 ? `<div class="dim" style="font-size:11px">${esc(t("probeMore").replace("{n}", (R.length - lim2).toLocaleString()))}</div>` : "") + `</div>`;
    }
    if (a.nails.length) h += `<div style="font-size:12px;margin-top:6px"><b class="dim">${esc(t("testPts"))}:</b> ${a.nails.slice(0, 60).map(i => `<a class="lnk mono" data-nail="${i}">${b.nails[i].via ? "VIA" : "TP"}${esc(b.nails[i].probe)}</a>`).join(" ")}${a.nails.length > 60 ? ` <span class="dim">+${a.nails.length - 60}</span>` : ""}</div>`;
    return h + `</div>`;
  }
  // BGA / pin-grid map (pcb-workbench/pw-bga.js): balls by row and column with their nets
  function bgaBox(pi, selPin) {
    if (!window.PWBga) return "";
    const b = S.board, p = b.parts[pi]; if (!S.bga) S.bga = new Map();
    let m = S.bga.get(pi); if (m === undefined) { try { m = PWBga.analyze(b, pi, netKind, { mirror: p.side === "B" }); } catch (e) { m = { ok: false }; } S.bga.set(pi, m); }
    if (!m.ok) return "";
    const net = selNet(), cell = Math.max(5, Math.min(22, Math.floor(300 / Math.max(m.cols, m.rows)))), lab = cell >= 18, off = 16, W = off + m.cols * cell, H = off + m.rows * cell;
    const col = { gnd: C.gnd, rail: C.rail, nc: C.nc, sig: C.pin }, every = Math.max(1, Math.ceil(12 / cell));
    let g = "";
    m.colLabels.forEach((l, c) => { if (c % every === 0) g += `<text x="${off + c * cell + cell / 2}" y="11" font-size="9" text-anchor="middle" fill="currentColor">${esc(l)}</text>`; });
    m.rowLabels.forEach((l, r) => { if (r % every === 0) g += `<text x="${off - 3}" y="${off + r * cell + cell / 2 + 3}" font-size="9" text-anchor="end" fill="currentColor">${esc(l)}</text>`; });
    m.cells.forEach((x, j) => {
      const r = Math.floor(j / m.cols), c = j % m.cols, X = off + c * cell, Y = off + r * cell;
      if (!x) { g += `<circle cx="${X + cell / 2}" cy="${Y + cell / 2}" r="${Math.max(0.8, cell * 0.08)}" fill="currentColor" opacity=".35"/>`; return; }
      const on = net && x.net === net, sel = x.pin === selPin;
      g += `<rect data-pin="${x.pin}" x="${X + 0.5}" y="${Y + 0.5}" width="${cell - 1}" height="${cell - 1}" rx="${cell / 2}" fill="${sel ? C.sel : on ? C.net : col[x.kind] || C.pin}"${on || sel ? ` stroke="${C.sel}" stroke-width="1.5"` : ""} style="cursor:pointer"><title>${esc(x.num + (x.net ? " · " + x.net : ""))}</title></rect>`;
      if (lab) g += `<text x="${X + cell / 2}" y="${Y + cell / 2 + 3}" font-size="7" text-anchor="middle" fill="#000" pointer-events="none">${esc(x.num.slice(0, 4))}</text>`;
    });
    const cnt = m.counts, mm = (m.pitch * 0.0254).toFixed(2);
    return `<details class="box" id="bgaBox" open><summary style="cursor:pointer"><b>${esc(t("bgaT"))}</b> <span class="dim">${m.rows} × ${m.cols} · ${m.balls} ${esc(t("bgaBalls"))} · ${esc(t("bgaPitch"))} ${mm} ${esc(t("mm"))}</span></summary>` +
      `<div class="dim" style="font-size:11px;margin:4px 0">${esc(t(m.names === "file" ? "bgaFile" : "bgaPos"))}${m.names === "position" && m.mirror ? " " + esc(t("bgaMir")) : ""}</div>` +
      `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:100%;height:auto;display:block" role="img" aria-label="${esc(t("bgaT") + " " + p.name)}">${g}</svg>` +
      `<div style="font-size:12px;margin-top:4px">${["gnd", "rail", "sig", "nc"].filter(k => cnt[k]).map(k => `<span style="display:inline-flex;align-items:center;gap:4px;margin-inline-end:10px"><i style="width:9px;height:9px;border-radius:50%;background:${col[k]};display:inline-block"></i>${esc(t(k === "nc" ? "legendNc" : k))} ${cnt[k]}</span>`).join("")}${cnt.empty ? `<span class="dim">${esc(t("bgaEmpty"))} ${cnt.empty}</span>` : ""}</div></details>`;
  }
  function partBlock(pi, selPin) {
    const b = S.board, p = b.parts[pi], k = partKind(p.name);
    const ic = k === "ic" || k === "fet" || k === "dio" || k === "oth";
    let h = `<div class="box" style="background:none"><div class="h2"><span class="mono">${esc(p.name)}</span><span class="chip t">${esc(t(k))}</span><span class="chip">${esc(t("side" + p.side))}</span><span class="chip">${p.pins.length} ${esc(t("pinsShort"))}</span></div>
      <div class="acts"><button data-act="zoompart" data-v="${pi}">${esc(t("zoomPart"))}</button>${PDF.doc ? `<button data-act="pdf" data-v="${esc(p.name)}">${esc(t("findPdf"))}</button>` : ""}${kbLinks(p.name, false)}</div>`;
    if (p.device || p.pn) h += `<div class="kv"><b>${esc(t("device"))}</b><span class="mono" style="word-break:break-all">${esc([p.pn, p.device].filter(Boolean).join(" · "))}</span></div>`;
    const dk = window.kbCodes ? { res: "r", cap: "c", ind: "l" }[k] : null;
    if (dk) h += `<div class="box" id="decBox"><h4>${esc(t("decT"))}</h4><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="decIn" data-dec="${dk}" dir="ltr" autocomplete="off" spellcheck="false" placeholder="${esc(t("decPh_" + dk))}" style="flex:1;min-width:120px">` +
      (dk === "c" ? `<label style="font-size:12px"><input type="checkbox" id="decTan"> ${esc(t("decTan"))}</label>` : "") + `</div><div id="decOut" aria-live="polite"></div><div class="dim" style="font-size:11px;margin-top:4px">${esc(t("decNote"))}</div></div>`;
    if (ic) h += `<div style="font-size:12px" class="dim">${esc(p.device ? t("markingHint2") : t("markingHint"))}</div><form class="acts" data-mark="1" style="margin-top:4px"><input name="m" value="${esc(p.device && !/\s/.test(p.device) ? p.device : "")}" placeholder="${esc(t("marking"))}: ISL95338, KB9012…" style="flex:1"><button type="submit">${esc(t("partsIcs"))} ↗</button></form>`;
    h += bgaBox(pi, selPin);
    h += `<textarea data-partnote="${esc(p.name)}" placeholder="${esc(t("notes"))}">${esc(S.notes.parts[p.name] || "")}</textarea>`;
    const rows = p.pins.slice(0, 2000).map(i => { const q = b.pins[i], key = p.name + ":" + q.num;
      return `<tr class="${i === selPin ? "sel" : ""}"><td><a class="lnk mono" data-pin="${i}">${esc(q.num)}</a></td><td>${netLink(q.net)}</td><td style="width:34%"><input data-pinnote="${esc(key)}" value="${esc(S.notes.pins[key] || "")}"></td></tr>`; }).join("");
    h += `<table class="pins"><thead><tr><th>${esc(t("pin"))}</th><th>${esc(t("net"))}</th><th>${esc(t("measured"))}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    return h;
  }

  /* ================= side panel: lists ================= */
  // one collator for all list sorting (localeCompare with numeric:true costs ~0.4 s per 8k names)
  const COLL = new Intl.Collator(undefined, { numeric: true });
  function bomOf() { if (!S.bom) S.bom = PWBom.build(S.board, n => t(partKind(n))); return S.bom; }
  function bomBlock(k) {
    const B = bomOf(), g = B.rows[k]; if (!g) return "";
    let h = `<div class="h2"><span class="mono">${g.qty}× ${esc(g.value || g.pn || g.device || t("bomNone"))}</span><span class="chip t">${esc(g.kind)}</span><span class="chip">${esc(t(g.known ? "bomFromFile" : "bomNone"))}</span></div><div class="kv">`;
    if (g.value) h += `<b>${esc(t("bomValue"))}</b><span class="mono">${esc(g.value)}</span>`;
    if (g.pn) h += `<b>${esc(t("bomPn"))}</b><span class="mono" style="word-break:break-all">${esc(g.pn)}</span>`;
    if (g.device) h += `<b>${esc(t("bomDev"))}</b><span class="mono" style="word-break:break-all">${esc(g.device)}</span>`;
    h += `<b>${esc(t("side"))}</b><span>${g.sides.map(x => esc(t("side" + x))).join(", ")}</span></div>`;
    h += `<div class="box"><h4>${esc(t("bomRefs"))} (${g.qty})</h4><div style="font-size:12px;line-height:1.9">${g.parts.map(i => partLink(i)).join(" ")}</div></div>`;
    if (!g.known) h += `<p class="dim" style="font-size:12px">${esc(t("bomNoneHint"))}</p>`;
    return h;
  }
  function renderLists() {
    const b = S.board; if (!b) { vlist($("lstParts"), [], null); vlist($("lstNets"), [], null); return; }
    const fp = $("fltParts").value.trim().toUpperCase(), fn = $("fltNets").value.trim().toUpperCase();
    let P = b.parts.map((p, i) => i).filter(i => !fp || b.parts[i].name.toUpperCase().includes(fp));
    P.sort((x, y) => COLL.compare(b.parts[x].name, b.parts[y].name));
    const bb = $("bBom"); if (bb) { bb.classList.toggle("on", S.bomMode); bb.setAttribute("aria-pressed", S.bomMode); $("bBomCsv").style.display = S.bomMode && window.PWBom ? "" : "none"; }
    if (S.bomMode && window.PWBom) {
      const G = bomOf().rows, idx = G.map((g, k) => k).filter(k => !fp || [G[k].value, G[k].pn, G[k].device].concat(G[k].refs).some(x => String(x).toUpperCase().includes(fp)));
      vlist($("lstParts"), idx, k => { const g = G[k]; return `<div data-bom="${k}"${S.bomSel === k ? ' class="sel"' : ""}><span class="mono">${g.qty}× ${esc(g.value || g.pn || g.device || t("bomNone"))}</span><span class="dim" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(g.refs.slice(0, 12).join(", ") + (g.qty > 12 ? " …" : ""))}</span></div>`; });
    } else
    vlist($("lstParts"), P, i => { const p = b.parts[i]; return `<div data-part="${i}"><span class="mono">${esc(p.name)}</span><span class="dim">${esc(t(partKind(p.name)))} · ${p.pins.length} · ${esc(p.side)}</span></div>`; });
    let N = Array.from(b.nets.entries()).filter(([n]) => !fn || n.toUpperCase().includes(fn));
    N.sort((x, y) => COLL.compare(x[0], y[0]));
    vlist($("lstNets"), N, ([n, a]) => `<div data-net="${esc(n)}"><span class="mono">${esc(n)}</span><span class="dim">${a.pins.length + a.nails.length}</span></div>`);
  }
  // virtual list: every row is reachable by scrolling, but only the rows in view (plus a margin) are in the page,
  // so a 50k-part board does not build 50k elements. Rows are wrapped in a <span> so the ".list div" row style
  // still applies to the rows only.
  function vlist(el, items, row) {
    el.__vl = { items, row }; el.style.position = "relative";
    if (!items.length) { el.style.height = ""; el.innerHTML = ""; return; }
    if (!el.__rowH) { el.innerHTML = row(items[0]); const h = el.firstElementChild ? el.firstElementChild.offsetHeight : 0; if (h > 8) el.__rowH = h; }
    vpaint(el);
  }
  function vpaint(el) {
    const v = el.__vl; if (!v || !v.items.length) return;
    const H = el.__rowH || 29, pane = el.parentElement;
    el.style.height = v.items.length * H + "px";
    const top = Math.max(0, pane.scrollTop - el.offsetTop), view = pane.clientHeight || 900;
    const a = Math.max(0, Math.floor(top / H) - 15), z = Math.min(v.items.length, a + Math.ceil(view / H) + 30);
    if (el.__range === a + ":" + z + ":" + v.items.length && el.__items === v.items) return;
    el.__range = a + ":" + z + ":" + v.items.length; el.__items = v.items;
    let h = ""; for (let i = a; i < z; i++) h += v.row(v.items[i]);
    el.innerHTML = `<span style="display:block;position:absolute;left:0;right:0;top:${a * H}px">${h}</span>`;
  }
  ["pane-parts", "pane-nets"].forEach(id => { let raf = 0; $(id).addEventListener("scroll", () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; vpaint($(id === "pane-parts" ? "lstParts" : "lstNets")); }); }, { passive: true }); });
  function showTab(name) {
    document.querySelectorAll(".tabs button").forEach(x => x.classList.toggle("act", x.dataset.tab === name));
    document.querySelectorAll(".pane").forEach(x => x.classList.toggle("act", x.id === "pane-" + name));
    if (name === "pdf") PDF.layout();
    if (name === "parts") { const l = $("lstParts"); l.__range = ""; if (!l.__rowH) l.__vl && vlist(l, l.__vl.items, l.__vl.row); else vpaint(l); }
    if (name === "nets") { const l = $("lstNets"); l.__range = ""; if (!l.__rowH) l.__vl && vlist(l, l.__vl.items, l.__vl.row); else vpaint(l); }
    if (name === "power") renderPower();
    if (name === "log") renderLog();
    if (name === "ask") renderAsk();
  }
  /* ================= measurement log + saved projects (pw-measure.js, pw-store.js) ================= */
  function boardSrc(P) { return P.sources.find(x => x.kind === "board"); }
  function ensureProj() {
    if (S.proj) return S.proj;
    const b = S.board, P = PWSchema.newProject({});
    P.name = b.fileName;
    PWSchema.addSource(P, { kind: "board", fileName: b.fileName, sha256: S.boardSha, bytes: (S.files || []).reduce((n, d) => n + d.data.length, 0), parser: "Boardview " + b.format, units: "mil" });
    S.proj = P; S.projSaved = null; return P;
  }
  function selTarget() {
    const b = S.board, s = S.sel; if (!b || !s) return null;
    if (s.kind === "pin") { const p = b.pins[s.i]; if (p.part < 0) return null; return { ref: b.parts[p.part].name, pin: String(p.num), net: p.net || null }; }
    if (s.kind === "net" || s.kind === "nail") return s.net ? { net: s.net } : null;
    return null;
  }
  const LOGF = { role: "reading", mode: "voltage", unit: "V", powerState: "unknown", source: "known-good" };
  function renderLog() {
    const el = $("pane-log"); if (!el) return;
    const b = S.board; $("nLog").textContent = S.proj ? S.proj.measurements.length : "–";
    if (!b || !window.PWMeasure) { el.innerHTML = ""; return; }
    if (!el.classList.contains("act")) return;
    const M = PWMeasure, P = S.proj, list = P ? P.measurements : [];
    const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(label)}</option>`;
    const tg = selTarget();
    const fld = (k, label, html) => `<label style="display:flex;flex-direction:column;gap:2px;font-size:12px;flex:1;min-width:120px"><span class="dim">${esc(t(label))}</span>${html}</label>`;
    let h = `<p class="dim" style="font-size:12px;margin:0 0 8px">${esc(t("lgNote"))}</p>`;
    if (S.projOther) h += `<div style="border:1px solid var(--warn);color:var(--warn);border-radius:8px;padding:6px 8px;font-size:12px;margin-bottom:8px" role="alert">⚠ ${esc(t("lgOtherBoard"))}</div>`;
    if (S.quotaHigh) h += `<div style="border:1px solid var(--warn);color:var(--warn);border-radius:8px;padding:6px 8px;font-size:12px;margin-bottom:8px" role="alert">⚠ ${esc(t("lgQuota"))}</div>`;
    h += `<div class="box"><h4>${esc(t("lgProject"))} · <span class="dim" id="lgState">${esc(S.projSaved ? t("lgSaved") + " " + new Date(S.projSaved).toLocaleTimeString() : t("lgUnsaved"))}</span></h4>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${fld("", "lgName", `<input data-lg="name" value="${esc(P ? P.name || "" : b.fileName)}">`)}${fld("", "lgModel", `<input data-lg="model" value="${esc(P ? P.board.model || "" : "")}">`)}${fld("", "lgRev", `<input data-lg="revision" value="${esc(P ? P.board.revision || "" : "")}">`)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button data-lga="save" class="pri">${esc(t("lgSave"))}</button><button data-lga="export"${P ? "" : " disabled"}>${esc(t("lgExport"))}</button><button data-lga="import">${esc(t("lgImport"))}</button><button data-lga="csv"${list.length ? "" : " disabled"}>${esc(t("lgCsv"))}</button>${S.projSaved ? `<button data-lga="delete">${esc(t(S.delArm ? "lgDeleteSure" : "lgDelete"))}</button>` : ""}</div></div>`;
    const f = LOGF, isRef = f.role === "reference";
    h += `<div class="box"><h4>${esc(t("lgAdd"))}</h4>` + (tg ? `<div style="font-size:13px;margin-bottom:6px">${esc(t("lgTarget"))}: <bdi class="mono">${esc(tg.pin ? tg.ref + "." + tg.pin : "")}</bdi>${tg.pin && tg.net ? " · " : ""}${tg.net ? `<bdi class="mono">${esc(tg.net)}</bdi>` : ""}</div>` : `<div class="dim" style="font-size:13px;margin-bottom:6px">${esc(t("lgPick"))}</div>`) +
      `<div style="display:flex;gap:6px;flex-wrap:wrap">` +
      fld("", "lgRole", `<select data-lf="role">${opt("reading", t("lgReading"), f.role)}${opt("reference", t("lgReference"), f.role)}</select>`) +
      fld("", "lgMode", `<select data-lf="mode">${M.MODES.map(m => opt(m, t("m_" + m), f.mode)).join("")}</select>`) +
      fld("", "lgValue", `<input data-lf="value" inputmode="decimal" dir="ltr" value="${esc(f.value || "")}">`) +
      fld("", "lgUnit", `<select data-lf="unit">${(M.UNIT[f.mode].length ? M.UNIT[f.mode] : [""]).map(u => opt(u, u || "—", f.unit)).join("")}</select>`) +
      fld("", "lgState", `<select data-lf="powerState">${M.STATES.map(x => opt(x, t("st_" + x), f.powerState)).join("")}</select>`) +
      fld("", "lgProbe", `<input data-lf="probeRef" placeholder="GND" dir="ltr" value="${esc(f.probeRef || "")}">`) +
      (isRef ? fld("", "lgTol", `<input data-lf="tolerance" dir="ltr" placeholder="5% / 0.05 V" value="${esc(f.tolerance || "")}">`) + fld("", "lgSource", `<select data-lf="source">${M.REF_SOURCES.map(x => opt(x, t("src_" + x.replace("-", "_")), f.source)).join("")}</select>`) + fld("", "lgSourceNote", `<input data-lf="sourceNote" value="${esc(f.sourceNote || "")}">`) : "") +
      fld("", "lgNotes", `<input data-lf="notes" value="${esc(f.notes || "")}">`) + `</div><button data-lga="add" class="pri" style="margin-top:8px"${tg ? "" : " disabled"}>${esc(t("lgAddBtn"))}</button>` + (S.lastDeleted ? ` <button data-lga="undo" style="margin-top:8px">${esc(t("lgUndo"))}</button>` : "") + `</div>`;
    if (!list.length) h += `<p class="dim">${esc(t("lgNone"))}</p>`;
    else h += `<table class="pins" id="lgTable"><thead><tr><th>${esc(t("lgTarget"))}</th><th>${esc(t("lgMode"))}</th><th>${esc(t("lgValue"))}</th><th>${esc(t("lgState"))}</th><th></th><th></th></tr></thead><tbody>` +
      list.slice().reverse().map(m => {
        const c = m.role === "reading" ? M.compare(m, list) : null;
        const tgt = m.target.pin ? `<a class="lnk mono" data-lgpin="${esc(m.target.pin)}">${esc(m.target.pin)}</a>` : `<a class="lnk mono" data-net="${esc(m.target.net)}">${esc(m.target.net)}</a>`;
        const role = m.role === "reference" ? `<span class="chip">${esc(t("src_" + m.source.replace("-", "_")))}${m.tolerance ? " ±" + esc(String(m.tolerance).replace(/^±/, "")) : ""}</span>` : (c ? `<span class="chip" title="${esc(c.why ? t("why_" + c.why) : "")}" data-st="${c.status}">${esc(t("cmp_" + c.status))}</span>` : "");
        return `<tr data-m="${esc(m.id)}"><td>${tgt}</td><td>${esc(t("m_" + m.mode))}</td><td class="mono" dir="ltr">${esc(m.value == null ? "—" : m.value)} ${esc(m.unit)}</td><td style="font-size:11px">${esc(t("st_" + m.powerState))}</td><td>${role}${m.notes ? `<div class="dim" style="font-size:11px">${esc(m.notes)}</div>` : ""}</td><td><button data-lga="del" data-id="${esc(m.id)}" aria-label="delete" style="padding:2px 6px">×</button></td></tr>`;
      }).join("") + `</tbody></table>`;
    h += `<div id="lgSavedList"></div><input type="file" id="fProj" accept=".json,application/json" hidden>`;
    el.innerHTML = h;
    if (window.PWStore) PWStore.list().then(L => {
      const box = $("lgSavedList"); if (!box || !L.length) return;
      box.innerHTML = `<h4 style="margin:12px 0 4px;font-size:13px">${esc(t("lgSavedList"))}</h4><div class="list">` + L.map(x => `<div data-lgopen="${esc(x.projectId)}"><span>${esc(x.name || x.boardFile)}${x.boardSha && x.boardSha === S.boardSha ? " ✓" : ""}</span><span class="dim">${x.readings} ${esc(t("lgReadings"))} · ${esc(new Date(x.updated).toLocaleDateString())}</span></div>`).join("") + `</div>`;
    }).catch(() => {});
  }
  function logChanged() { S.projSaved = null; const st = $("lgState"); if (st) st.textContent = t("lgUnsaved"); $("nLog").textContent = S.proj ? S.proj.measurements.length : "–"; }
  function openProject(P) {
    S.proj = P; S.projSaved = P.updated || null;
    const src = boardSrc(P); S.projOther = !!(src && src.sha256 && S.boardSha && src.sha256 !== S.boardSha);
    renderLog();
  }
  $("pane-log").addEventListener("input", e => {
    const x = e.target;
    if (x.dataset.lf && ["value", "probeRef", "tolerance", "sourceNote", "notes"].includes(x.dataset.lf)) LOGF[x.dataset.lf] = x.value;
    if (x.dataset.lg && S.board) { const P = ensureProj(); if (x.dataset.lg === "name") P.name = x.value.slice(0, 120); else P.board[x.dataset.lg] = x.value.slice(0, 80) || null; logChanged(); }
  });
  $("pane-log").addEventListener("change", e => {
    const x = e.target; if (!x.dataset.lf) return;
    if (x.dataset.lf === "role" || x.dataset.lf === "mode") { LOGF[x.dataset.lf] = x.value; if (x.dataset.lf === "mode") LOGF.unit = (PWMeasure.UNIT[x.value] || [""])[0] || ""; renderLog(); }
    else if (["unit", "powerState", "source"].includes(x.dataset.lf)) LOGF[x.dataset.lf] = x.value;
  });
  $("pane-log").addEventListener("click", async e => {
    const pin = e.target.closest("[data-lgpin]");
    if (pin) { const f = findName(pin.dataset.lgpin); if (f) select(f, { zoom: true, tab: false }); return; }
    const op = e.target.closest("[data-lgopen]");
    if (op) { const P = await PWStore.load(op.dataset.lgopen).catch(() => null); if (P) openProject(P); return; }
    const a = e.target.closest("[data-lga]"); if (!a || !S.board) return;
    const act = a.dataset.lga, el = $("pane-log");
    if (act !== "delete") S.delArm = false;
    try {
      if (act === "add") {
        const tg = selTarget(); if (!tg) return;
        const v = k => { const i = el.querySelector(`[data-lf="${k}"]`); return i ? i.value.trim() : ""; };
        const m = PWMeasure.newReading({ ref: tg.ref, pin: tg.pin, net: tg.net, role: LOGF.role, mode: LOGF.mode, value: v("value").slice(0, 30), unit: v("unit") || LOGF.unit,
          powerState: v("powerState"), probeRef: v("probeRef").slice(0, 40), tolerance: v("tolerance").slice(0, 20), source: v("source"), sourceNote: v("sourceNote").slice(0, 200), notes: v("notes").slice(0, 500) });
        ensureProj().measurements.push(m); S.lastDeleted = null; LOGF.value = ""; LOGF.notes = ""; logChanged(); renderLog();
      } else if (act === "del") {
        const P = S.proj, i = P.measurements.findIndex(m => m.id === a.dataset.id);
        if (i >= 0) { S.lastDeleted = { m: P.measurements[i], i }; P.measurements.splice(i, 1); logChanged(); renderLog(); }
      } else if (act === "undo" && S.lastDeleted && S.proj) {
        S.proj.measurements.splice(S.lastDeleted.i, 0, S.lastDeleted.m); S.lastDeleted = null; logChanged(); renderLog();
      } else if (act === "save") {
        await PWStore.save(ensureProj()); S.projSaved = S.proj.updated;
        const q = await PWStore.estimate(); S.quotaHigh = q.high; renderLog();
      } else if (act === "delete") {
        if (!S.delArm) { S.delArm = true; renderLog(); return; }
        S.delArm = false; await PWStore.remove(S.proj.projectId); S.projSaved = null; toast(t("lgDeleted")); renderLog();
      } else if (act === "export") {
        const txt = await PWStore.exportText(S.proj, "Shubietah Boardview");
        dl(new Blob([txt], { type: "application/json" }), (S.proj.name || "board").replace(/[^\w.\-]+/g, "_").slice(0, 60) + ".pcbproject.json");
      } else if (act === "csv") {
        dl(new Blob(["\ufeff" + PWMeasure.csv(S.proj.measurements)], { type: "text/csv" }), (S.proj.name || "board").replace(/[^\w.\-]+/g, "_").slice(0, 60) + ".readings.csv");
      } else if (act === "import") {
        const fi = $("fProj"); fi.onchange = async () => {
          const f = fi.files[0]; if (!f) return;
          try { const P = await PWStore.importText(await f.text()); openProject(P); toast(t("lgImported")); } catch (err) { toast(err.message); }
        }; fi.click();
      }
    } catch (err) { toast(err.message || String(err)); }
  });
  function dl(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
  /* ================= repair assistant (pcb-workbench/pw-assist.js): fixed rules, every line labelled ================= */
  const TAGC = { board: "var(--bv)", inferred: "var(--warn)", measured: "#4ea1ff", reference: "#4ea1ff", heuristic: "#b48cff", unknown: "var(--dim)" };
  function askCtx() { const bn = S.board ? boardNumber(S.board.fileName) : null; return { boardNumber: bn, kbPage: bn ? kbBoardPage(bn) : null, board: S.board, power: S.power || (window.PWPower ? (S.power = PWPower.analyze(S.board)) : null), readings: S.proj ? S.proj.measurements : [], projOther: !!S.projOther, project: S.proj, boardSha: S.boardSha }; }
  function nameLink(nm) {
    const f = findName(nm);
    if (!f) return `<bdi class="mono">${esc(nm)}</bdi>`;
    if (f.kind === "part") return `<a class="lnk mono" data-part="${f.i}" dir="ltr">${esc(nm)}</a>`;
    if (f.kind === "pin") return `<a class="lnk mono" data-pin="${f.i}" dir="ltr">${esc(nm)}</a>`;
    return `<a class="lnk mono" data-net="${esc(f.net)}" dir="ltr">${esc(nm)}</a>`;
  }
  const nameList = s => !s ? "—" : String(s).split(", ").map(x => { const m = /^(.+?)\.([\w/]+)$/.exec(x); return m && !findName(x) && findName(m[1]) ? nameLink(m[1]) + `<span class="mono">.${esc(m[2])}</span>` : nameLink(x); }).join(", ");
  function askFill(key, p, it) {
    return esc(t(key)).replace(/\{(\w+)\}/g, (m, x) => {
      const v = p[x];
      if (x === "more") return v ? esc(t("a_more")).replace("{more}", esc(v)) : "";
      if (x === "desc") return v ? " (" + `<bdi class="mono">${esc(v)}</bdi>` + ")" : "";
      if (x === "tol") return v ? " ±" + esc(String(v).replace(/^±/, "")) : "";
      if (v == null || v === "") return x === "controls" || x === "inputs" ? "—" : "";
      if (x === "kind") return esc(t((it && it.key === "series" ? "pkS_" : "pk_") + v));
      if (x === "conf") return esc(t("pwConf_" + v));
      if (x === "mode") return esc(t("m_" + v));
      if (x === "state") return esc(t("st_" + v));
      if (x === "status") return `<span class="chip" data-st="${esc(v)}">${esc(t("cmp_" + v))}</span>` + (p.why ? ` <span class="dim" style="font-size:11px">${esc(t("why_" + p.why))}</span>` : "");
      if (x === "source") return esc(t("src_" + String(v).replace("-", "_")));
      if (/^(net|other|up|part|coil|via|target|pin)$/.test(x)) return nameLink(String(v));
      if (/^(list|ups|inputs|controls|caps|examples)$/.test(x)) return `<bdi dir="ltr">${nameList(String(v))}</bdi>`;
      if (x === "name") return `<bdi class="mono">${esc(v)}</bdi>`;
      if (x === "bn") return `<a class="lnk mono" href="${KBH(`/#board/${enc(v)}`)}" target="_blank" rel="noopener" dir="ltr">${esc(v)} ↗</a>`;
      if (x === "page") return `<a class="lnk" href="${KBH(`/kb/${esc(v)}`)}" target="_blank" rel="noopener">${esc(t("kbBoardPage"))} ↗</a>`;
      return esc(v);
    });
  }
  function askSteps(steps) {
    return `<ol style="padding-inline-start:20px;margin:4px 0;font-size:13px">` + steps.map(st => `<li style="margin:3px 0">${esc(t("ps_" + st.key)).replace(/\{(\w+)\}/g, (m, x) => st[x] == null ? "" : x === "kind" ? esc(t("pkS_" + st[x])) : nameLink(String(st[x])))}${st.done ? ` <span class="chip" style="border-color:#4ea1ff;white-space:nowrap">${esc(t("a_stepDone"))}</span>` : ""}</li>`).join("") + `</ol>`;
  }
  function reportMd(rp) {
    const c = v => String(v == null ? "" : v).replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
    const L = [`# ${t("rpTitle")}`, "", `**${t("rpBoard")}:** ${c(rp.board.file)} (${c(rp.board.format)}, ${rp.board.parts} ${t("tParts")}, ${rp.board.nets} ${t("tNets")})`, `SHA-256: \`${rp.board.sha}\``];
    if (rp.board.number) L.push(`**${t("boardNo")}:** ${c(rp.board.number)} (${t("fromName")})`);
    if (rp.project) L.push(`**${t("rpProject")}:** ${c(rp.project.name)} · ${c(rp.project.model)} · ${c(rp.project.revision)}`);
    L.push("", `## ${t("rpReadings")}`, "");
    if (!rp.rows.length) L.push(t("rpNone"));
    else {
      L.push(`| ${t("lgTarget")} | ${t("lgRole")} | ${t("lgMode")} | ${t("lgValue")} | ${t("lgState")} | ${t("lgTol")} | ${t("lgSource")} | ✓/✗ | ${t("lgNotes")} |`, "|---|---|---|---|---|---|---|---|---|");
      rp.rows.forEach(r => L.push(`| ${c(r.target)} | ${c(t(r.role === "reference" ? "lgReference" : "lgReading"))} | ${c(t("m_" + r.mode))} | ${c(r.value)} ${c(r.unit)} | ${c(t("st_" + r.state))} | ${c(r.tol)} | ${c(r.role === "reference" ? t("src_" + r.source.replace("-", "_")) : "")} | ${c(r.status ? t("cmp_" + r.status) : "")} | ${c(r.notes)} |`));
      L.push("", c(t("a_cmpTotals").replace(/\{(\w+)\}/g, (m, x) => rp.totals[x] || 0)));
    }
    if (rp.offBoard.length) L.push("", `**${t("rpLeft")}:** ${rp.offBoard.map(c).join(", ")}`);
    L.push("", "---", "_" + t("rpFoot") + "_", "");
    return L.join("\n");
  }
  function renderAsk() {
    const el = $("pane-ask"); if (!el) return;
    if (!S.board || !window.PWAssist) { el.innerHTML = ""; return; }
    if (!el.classList.contains("act")) return;
    const sel = selTarget(), selName = S.sel && S.sel.kind === "part" ? S.board.parts[S.sel.i].name : sel ? (sel.pin ? sel.ref + "." + sel.pin : sel.net) : "";
    let h = `<p class="dim" style="font-size:12px;margin:0 0 8px">${esc(t("asNote"))}</p>
      <form id="asForm" style="display:flex;gap:6px"><input id="asQ" style="flex:1" maxlength="300" placeholder="${esc(t("asPh"))}" value="${esc(S.askQ || "")}" aria-label="${esc(t("asAsk"))}"><button class="pri">${esc(t("asAsk"))}</button></form>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><button data-askq="next">${esc(t("asQNext"))}</button><button data-askq="compare">${esc(t("asQCompare"))}</button><button data-askq="report">${esc(t("asQReport"))}</button>${selName ? `<button data-askq="${esc(selName)}">${esc(t("asQSel"))}: <bdi class="mono">${esc(selName)}</bdi></button>` : ""}</div>`;
    const R = S.askQ ? PWAssist.ask(askCtx(), S.askQ) : null; S.askR = R;
    if (R) {
      h += `<div class="box" id="asOut" aria-live="polite">` + R.items.map(it => `<div style="margin:6px 0;font-size:13px" data-ak="${esc(it.key)}"><span class="chip" data-tag="${it.tag}" style="white-space:nowrap;border-color:${TAGC[it.tag]};color:${TAGC[it.tag]}">${esc(t("tag_" + it.tag))}</span> ${askFill("a_" + it.key, it.p, it)}${it.steps ? askSteps(it.steps) : ""}</div>`).join("");
      if (R.report) {
        const rp = R.report;
        h += `<h4 style="margin:8px 0 4px">${esc(t("rpTitle"))}</h4><div style="font-size:13px">${esc(t("rpBoard"))}: <bdi class="mono">${esc(rp.board.file)}</bdi> · ${rp.rows.length} ${esc(t("lgReadings"))}</div>` +
          (rp.rows.length ? `<div style="font-size:13px">${askFill("a_cmpTotals", rp.totals)}</div>` : `<div class="dim">${esc(t("rpNone"))}</div>`) +
          `<button data-ask-dl style="margin-top:8px">${esc(t("rpDownload"))}</button>`;
      }
      h += `</div>`;
    }
    el.innerHTML = h;
  }
  $("pane-ask").addEventListener("submit", e => { if (e.target.id !== "asForm") return; e.preventDefault(); S.askQ = $("asQ").value.trim().slice(0, 300); renderAsk(); });
  $("pane-ask").addEventListener("click", e => {
    const q = e.target.closest("[data-askq]"); if (q) { S.askQ = q.dataset.askq; renderAsk(); return; }
    if (e.target.closest("[data-ask-dl]") && S.askR && S.askR.report) dl(new Blob(["\ufeff" + reportMd(S.askR.report)], { type: "text/markdown" }), ((S.proj && S.proj.name) || S.board.fileName || "board").replace(/[^\w.\-]+/g, "_").slice(0, 60) + ".report.md");
  });
  /* ================= power rails (pcb-workbench/pw-power.js): sources, series parts, missing-rail checks ================= */
  function renderPower() {
    const el = $("pane-power"), b = S.board, P = window.PWPower; if (!el) return;
    if (!b || !P) { el.innerHTML = ""; $("nPower").textContent = "–"; return; }
    if (!S.power) S.power = P.analyze(b);
    const R = S.power; $("nPower").textContent = R.rails.length;
    if (!$("pane-power").classList.contains("act") && !S.powerSel) return;
    const mono = s => `<bdi class="mono">${esc(s)}</bdi>`, nl = n => `<a class="lnk mono" data-net="${esc(n)}" dir="ltr">${esc(n)}</a>`;
    const fill = (k, o) => esc(t(k)).replace(/\{(\w+)\}/g, (m, x) => o[x] == null ? "" : x === "kind" ? esc(t("pkS_" + o[x])) : /^(net|other|rail|sw|a|b)$/.test(x) ? nl(o[x]) : x === "n" ? esc(o[x]) : mono(o[x]));
    const evidence = s => /^switcher/.test(s.kind)
      ? fill("ev_sw", { coil: s.coil + (s.coilValue ? " (" + s.coilValue + ")" : ""), rail: s.rail, sw: s.swNet, part: s.part, pins: s.swPins.join(",") }) + " " + (s.inputVia || []).map(v => fill("ev_via", { rail: v.rail, part: s.part, via: v.via })).join(" ") + (s.coilNoValue ? " " + fill("ev_noval", { coil: s.coil }) : "")
      : s.kind === "linear-or-switch" ? fill("ev_lin", { part: s.part, n: s.pinCount, a: s.rails[0], b: s.rails[1] }) : fill("ev_q", { part: s.part, a: s.rails[0], b: s.rails[1] });
    const volt = r => r.volts != null ? `${r.volts} V <span class="dim">(${esc(t("pwFromName"))})</span>` : `<span class="dim">${esc(t("pwNoV"))}</span>`;
    let h = `<p class="dim" style="font-size:12px;margin:0 0 8px">${esc(t("pwNote"))}</p>`;
    if (!R.rails.length) { el.innerHTML = h + `<p>${esc(t("pwNone"))}</p>`; return; }
    const sel = S.powerSel && R.byNet.get(S.powerSel);
    if (sel) {
      const r = sel;
      h += `<div class="box"><h4>${nl(r.net)} · ${volt(r)}</h4><div class="dim" style="font-size:12px">${r.pins} ${esc(t("pwPins"))} · ${r.testPoints} ${esc(t("pwTP"))}</div>`;
      h += `<h4 style="margin-top:10px">${esc(t("pwSources"))}</h4>` + (r.sources.length ? r.sources.map(s => `<div style="margin:6px 0"><a class="lnk mono" data-part="${s.partIndex}">${esc(s.part)}</a> <span class="chip">${esc(t("pk_" + s.kind))}</span> <span class="chip">${esc(t("pwConf_" + s.confidence))}</span>` +
        (s.inputs.length ? `<div style="font-size:12px">${esc(t("pwIn"))}: ${s.inputs.map(nl).join(", ")}</div>` : "") + (s.controls.length ? `<div style="font-size:12px">${esc(t("pwCtl"))}: ${s.controls.map(nl).join(", ")}</div>` : "") +
        `<div class="dim" style="font-size:12px">${evidence(s)}</div></div>`).join("") : `<div class="dim">${esc(t("pwNoSrc"))}</div>`);
      if (r.series.length) h += `<h4 style="margin-top:10px">${esc(t("pwSeries"))}</h4>` + r.series.map(s => `<div style="font-size:13px"><a class="lnk mono" data-part="${s.partIndex}">${esc(s.part)}</a> (${esc(t("pkS_" + s.kind))}${s.value ? ", " + mono(s.value) : ""}) → ${nl(s.other)}</div>`).join("");
      if (r.filters.length) h += `<h4 style="margin-top:10px">${esc(t("pwFilters"))}</h4>` + r.filters.map(s => `<div style="font-size:13px"><a class="lnk mono" data-part="${s.partIndex}">${esc(s.part)}</a> → ${nl(s.node)}</div>`).join("");
      const up = P.upstream(R, r.net);
      if (up.length) h += `<h4 style="margin-top:10px">${esc(t("pwUp"))}</h4>` + up.map(u => `<div style="font-size:13px;padding-inline-start:${(u.depth - 1) * 14}px">${nl(u.net)} <span class="dim">${esc(t("pwVia"))} ${mono(u.via)}${u.cycle ? " · " + esc(t("pwCycle")) : ""}</span></div>`).join("");
      h += `<h4 style="margin-top:10px">${esc(t("pwSteps"))}</h4><ol style="padding-inline-start:20px;margin:4px 0;font-size:13px">` + P.missingRailSteps(R, r.net).map(st => `<li style="margin:4px 0">${fill("ps_" + st.key, st)}</li>`).join("") + `</ol>`;
      h += `<div style="margin-top:8px;font-size:12px;border:1px solid var(--warn);color:var(--warn);border-radius:8px;padding:6px 8px" role="note">⚠ ${esc(t("pwSafety"))}</div></div>`;
    }
    h += `<div class="list">` + R.rails.map(r => `<div data-rail="${esc(r.net)}"${S.powerSel === r.net ? ' style="background:var(--panel2)"' : ""}><span class="mono" dir="ltr">${esc(r.net)}</span><span class="dim">${r.volts != null ? r.volts + " V · " : ""}${r.sources.length ? r.sources.map(s => esc(s.part)).join(", ") : "–"} · ${r.pins}</span></div>`).join("") + `</div>`;
    el.innerHTML = h;
  }
  // clicks inside the side panel
  $("btabs").addEventListener("click", e => {
    const a = e.target.closest("[data-btab],[data-bclose]"); if (!a) return;
    if (a.dataset.bclose != null) closeTab(+a.dataset.bclose); else switchTab(+a.dataset.btab);
  });
  $("side").addEventListener("click", e => {
    const a = e.target.closest("[data-part],[data-net],[data-pin],[data-nail],[data-act],[data-tab],[data-rail],[data-probe],[data-bom],#bBom,#bBomCsv,#bExport,#bCmp,#bCmpClear,#bCmpCsv,#bPhOpen,#bPhAlign,#bPhUndo,#bPhClear,#bPhRemove");
    if (!a) return;
    if (a.dataset.rail != null) { S.powerSel = a.dataset.rail; renderPower(); $("pane-power").scrollTop = 0; select({ kind: "net", net: a.dataset.rail }, { tab: false }); return zoomToNet(a.dataset.rail); }
    if (a.dataset.tab) return showTab(a.dataset.tab);
    if (a.id === "bBom") { S.bomMode = !S.bomMode; const l = $("lstParts"); l.__rowH = 0; l.__range = ""; return renderLists(); }
    if (a.id === "bBomCsv" && window.PWBom) return dl(new Blob(["\ufeff" + PWBom.csv(bomOf(), S.board.fileName)], { type: "text/csv" }), (S.board.fileName || "board").replace(/[^\w.\-]+/g, "_").slice(0, 60) + ".bom.csv");
    if (a.dataset.bom != null) { S.sel = null; S.trace = null; S.bomSel = +a.dataset.bom; renderLists(); showTab("info"); renderInfo(); return draw(); }
    if (a.id === "bExport") return exportNotes();
    if (a.dataset.probe) { const v = a.dataset.probe, i = +v.slice(1); return select(v[0] === "n" ? { kind: "nail", i } : { kind: "pin", i }, { zoom: true }); }
    if (a.id === "bCmp") { const inp = document.createElement("input"); inp.type = "file"; inp.multiple = true; inp.onchange = () => compareFiles(inp.files); inp.click(); return; }
    if (a.id === "bCmpClear") { S.cmp = null; return renderInfo(); }
    if (a.id === "bPhOpen") { const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.onchange = () => openPhoto(inp.files[0]); inp.click(); return; }
    if (a.id === "bPhAlign") { const sd = S.view.side; S.align = S.align ? null : { side: sd, step: "board", b: null }; if (S.align) toast(""); alignBar(); renderInfo(); return draw(); }
    if (a.id === "bPhUndo" || a.id === "bPhClear") { const ph = S.photos[S.view.side]; if (ph) { if (a.id === "bPhUndo") ph.pairs.pop(); else ph.pairs = []; phRefit(ph); } if (S.align) { S.align.step = "board"; S.align.b = null; alignBar(); } renderInfo(); return draw(); }
    if (a.id === "bPhRemove") { removePhoto(S.view.side); alignBar(); renderInfo(); return draw(); }
    if (a.id === "bCmpCsv" && S.cmp) return dl(new Blob(["\ufeff" + PWRevCompare.csv(S.cmp.r, S.board.fileName, S.cmp.name)], { type: "text/csv" }), (S.board.fileName || "board").replace(/[^\w.\-]+/g, "_").slice(0, 60) + ".compare.csv");
    if (a.dataset.part != null) return select({ kind: "part", i: +a.dataset.part }, { zoom: true, tab: a.closest("#pane-power,#pane-log,#pane-ask") ? false : undefined });
    if (a.dataset.pin != null) return select({ kind: "pin", i: +a.dataset.pin }, { zoom: false });
    if (a.dataset.nail != null) return select({ kind: "nail", i: +a.dataset.nail }, { zoom: true });
    if (a.dataset.net != null) { select({ kind: "net", net: a.dataset.net }, { zoom: false, tab: a.closest("#pane-power,#pane-log,#pane-ask") ? false : undefined }); return zoomToNet(a.dataset.net); }
    const v = a.dataset.v;
    if (a.dataset.act === "zoomnet") zoomToNet(v);
    if (a.dataset.act === "trace") setTrace(!(S.trace && S.trace.root === selNet()));
    if (a.dataset.act === "tracemode") setTrace(true, v);
    if (a.dataset.act === "zoompart") zoomToSel();
    if (a.dataset.act === "pdf") { showTab("pdf"); pdfSearch(v, { jump: true }); }
  });
  $("side").addEventListener("submit", e => {
    const f = e.target.closest("form[data-mark]"); if (!f) return; e.preventDefault();
    const v = f.m.value.trim(); if (v) window.open(KBH("/#ic/" + enc(v)), "_blank", "noopener");
  });
  function decodeMark() {
    const x = $("decIn"), o = $("decOut"); if (!x || !o || !window.kbCodes) return;
    const k = x.dataset.dec === "c" && $("decTan") && $("decTan").checked ? "t" : x.dataset.dec, v = x.value.trim();
    if (!v) { o.innerHTML = ""; return; }
    let r; try { r = kbCodes.decode(k, v); } catch (e) { r = null; }
    if (!r) { o.innerHTML = ""; return; }
    if (r.bad) { o.innerHTML = `<div style="font-size:12px;color:var(--fail,#e55);margin-top:6px">${esc(r.v)}</div>`; return; }
    o.innerHTML = `<div class="mono" dir="ltr" style="font-size:22px;font-weight:700;margin-top:6px">${esc(r.v)}</div>` + (r.also ? `<div class="dim mono" dir="ltr" style="font-size:12px">${esc(r.also)}</div>` : "") +
      (r.how && r.how.length ? `<div style="font-size:12px;margin-top:4px"><b>${esc(t("decHow"))}</b>${r.how.map(x => `<div>${esc(x)}</div>`).join("")}</div>` : "") +
      (r.alt && r.alt.length ? `<div style="font-size:12px;margin-top:4px"><b>${esc(t("decAlt"))}</b>${r.alt.map(a => `<div><span class="mono" dir="ltr">${esc(a.v)}</span> ${esc(a.why)}</div>`).join("")}</div>` : "") +
      (r.note ? `<div class="dim" style="font-size:12px;margin-top:4px">${esc(r.note)}</div>` : "");
  }
  $("side").addEventListener("input", e => {
    const x = e.target; let ch = false;
    if (x.id === "decIn") return decodeMark();
    if (x.id === "phOp") { const ph = S.photos[S.view.side]; if (ph) { ph.op = (+x.value || 0) / 100; phSave(ph); draw(); } return; }
    if (x.dataset.note === "board") { S.notes.board = x.value; ch = true; }
    if (x.dataset.partnote) { S.notes.parts[x.dataset.partnote] = x.value; ch = true; }
    if (x.dataset.pinnote) { S.notes.pins[x.dataset.pinnote] = x.value; ch = true; }
    if (ch && S.hash) LS.set("bv_notes:" + S.hash, S.notes);
  });
  $("side").addEventListener("change", e => {
    if (e.target.id === "decTan") return decodeMark();
    const x = e.target, ph = S.photos[S.view.side]; if (!ph || !/^ph(Th|Pal|Min|Max)$/.test(x.id)) return;
    if (x.id === "phTh") ph.th = x.checked ? { pal: "iron", min: null, max: null } : null;
    else if (ph.th) {
      if (x.id === "phPal" && PWThermal.PALETTES.includes(x.value)) ph.th.pal = x.value;
      if (x.id === "phMin" || x.id === "phMax") { const v = x.value.trim() === "" ? null : +x.value; ph.th[x.id === "phMin" ? "min" : "max"] = v != null && isFinite(v) ? v : null; }
    }
    phSave(ph); renderInfo(); draw();
  });
  $("fltParts").addEventListener("input", renderLists); $("fltNets").addEventListener("input", renderLists);
  function exportNotes() {
    const blob = new Blob([JSON.stringify({ board: S.board.fileName, notes: S.notes }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = (S.board.fileName || "board") + ".notes.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ================= top search ================= */
  let sugg = [], suggI = -1;
  function suggest() {
    const q = $("q").value.trim().toUpperCase(), b = S.board, box = $("sugg");
    if (!b || !q) { box.style.display = "none"; sugg = []; return; }
    const P = [], N = [];
    b.parts.forEach((p, i) => { const u = p.name.toUpperCase(); if (u.includes(q)) P.push({ kind: "part", i: i, s: p.name, r: u === q ? 0 : u.startsWith(q) ? 1 : 2 }); });
    for (const [n, a] of b.nets) { const u = n.toUpperCase(); if (u.includes(q)) N.push({ kind: "net", net: n, s: n, n: a.pins.length, r: u === q ? 0 : u.startsWith(q) ? 1 : 2 }); }
    const srt = (x, y) => x.r - y.r || x.s.length - y.s.length || x.s.localeCompare(y.s, undefined, { numeric: true });
    P.sort(srt); N.sort(srt);
    sugg = P.slice(0, 8).concat(N.slice(0, 8)); sugg.sort((x, y) => x.r - y.r); suggI = sugg.length ? 0 : -1;
    box.innerHTML = sugg.length ? sugg.map((x, k) => `<div data-k="${k}" class="${k === suggI ? "act" : ""}"><span class="mono">${esc(x.s)}</span><span class="k">${x.kind === "part" ? esc(t(partKind(x.s))) + " · " + b.parts[x.i].pins.length + " " + esc(t("pinsShort")) : esc(t("net")) + " · " + x.n}</span></div>`).join("") : `<div class="dim">${esc(t("notFound"))}</div>`;
    box.style.display = "block";
  }
  function pick(x) {
    $("sugg").style.display = "none"; if (!x) return;
    if (x.kind === "part") select({ kind: "part", i: x.i }, { zoom: true });
    else { select({ kind: "net", net: x.net }); zoomToNet(x.net); }
    cv.focus();
  }
  $("q").addEventListener("input", suggest);
  $("q").addEventListener("focus", suggest);
  $("q").addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!sugg.length) return; suggI = (suggI + (e.key === "ArrowDown" ? 1 : -1) + sugg.length) % sugg.length; $("sugg").querySelectorAll("[data-k]").forEach((d, k) => d.classList.toggle("act", k === suggI)); }
    else if (e.key === "Enter") { e.preventDefault(); const f = findName($("q").value); if (f) { pick(f.kind === "pin" ? null : f); if (f.kind === "pin") select(f, { zoom: true }); } else pick(sugg[suggI]); }
    else if (e.key === "Escape") { $("sugg").style.display = "none"; cv.focus(); }
  });
  $("sugg").addEventListener("mousedown", e => { const d = e.target.closest("[data-k]"); if (d) { e.preventDefault(); pick(sugg[+d.dataset.k]); } });
  document.addEventListener("click", e => { if (!e.target.closest(".sbox")) $("sugg").style.display = "none"; });

  /* ================= pointer: pan, pinch, click ================= */
  const ptrs = new Map(); let drag = null, pinch = null, moved = false;
  cv.addEventListener("pointerdown", e => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); moved = false;
    if (ptrs.size === 1) drag = { x: e.offsetX, y: e.offsetY, tx: S.view.tx, ty: S.view.ty, btn: e.button };
    if (ptrs.size === 2) { const [a, b] = Array.from(ptrs.values()); pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: S.view.scale, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, tx: S.view.tx, ty: S.view.ty }; drag = null; }
  });
  cv.addEventListener("pointermove", e => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pinch && ptrs.size === 2) {
      const [a, b] = Array.from(ptrs.values()), d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      const f = d / pinch.d, ns = pinch.s * f;
      S.view.scale = ns; S.view.tx = cx - (pinch.cx - pinch.tx) * f; S.view.ty = cy - (pinch.cy - pinch.ty) * f; moved = true; draw(); return;
    }
    if (drag && (Math.abs(e.offsetX - drag.x) + Math.abs(e.offsetY - drag.y) > 4 || moved)) {
      moved = true; S.view.tx = drag.tx + e.offsetX - drag.x; S.view.ty = drag.ty + e.offsetY - drag.y; draw(); return;
    }
    if (!drag && e.pointerType === "mouse") hoverAt(e.offsetX, e.offsetY);
  });
  const endPtr = e => {
    const wasDrag = drag, was = moved; ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (!ptrs.size) { drag = null; if (wasDrag && !was && e.type === "pointerup" && wasDrag.btn === 0) clickAt(e.offsetX, e.offsetY, false); }
  };
  cv.addEventListener("pointerup", endPtr); cv.addEventListener("pointercancel", endPtr);
  cv.addEventListener("pointerleave", () => { S.hover = null; $("hud").style.display = "none"; draw(); });
  cv.addEventListener("wheel", e => { e.preventDefault(); if (!S.board) return; const f = Math.pow(1.0018, -(e.deltaMode ? e.deltaY * 33 : e.deltaY)); zoomAt(f, e.offsetX, e.offsetY); }, { passive: false });
  cv.addEventListener("dblclick", e => { if (S.board && !S.measure) zoomAt(2, e.offsetX, e.offsetY); });
  cv.addEventListener("contextmenu", e => { e.preventDefault(); clickAt(e.offsetX, e.offsetY, true); });
  let hovRaf = 0;
  function hoverAt(x, y) {
    if (hovRaf) return; hovRaf = requestAnimationFrame(() => {
      hovRaf = 0; if (!S.board) return;
      const h = hit(x, y), b = S.board, hud = $("hud");
      if (S.measure && S.measure.a && !S.measure.b && h) { S.measure.cur = snap(h); hud.style.display = "block"; hud.textContent = measText(S.measure.a, S.measure.cur); draw(); return; }
      const prev = S.hover; S.hover = h && h.kind === "pin" ? h : null;
      if (h && h.kind === "pin") { const p = b.pins[h.i], pt = b.parts[p.part]; hud.style.display = "block"; hud.textContent = `${pt ? pt.name : "?"}.${p.num}  ·  ${p.net || "–"}`; }
      else if (h && h.kind === "part") { const p = b.parts[h.i]; hud.style.display = "block"; hud.textContent = `${p.name}  ·  ${t(partKind(p.name))}  ·  ${p.pins.length} ${t("pinsShort")}`; }
      else if (h && h.kind === "nail") { const n = b.nails[h.i]; hud.style.display = "block"; hud.textContent = `TP${n.probe}  ·  ${n.net}`; }
      else hud.style.display = "none";
      if ((prev && prev.i) !== (S.hover && S.hover.i)) draw();
    });
  }
  function snap(h) { const b = S.board; if (h.kind === "pin") return [b.pins[h.i].x, b.pins[h.i].y]; if (h.kind === "nail") return [b.nails[h.i].x, b.nails[h.i].y]; return [h.x, h.y]; }
  function measText(a, e) { const d = Math.hypot(e[0] - a[0], e[1] - a[1]); return `${(d * 0.0254).toFixed(2)} ${t("mm")}  ·  ${Math.round(d)} ${t("mils")}`; }
  function clickAt(x, y, right) {
    if (!S.board) return; const h = hit(x, y);
    if (S.align) return alignClick(x, y, h);
    if (S.measure) {
      if (!h) return; const pt = snap(h);
      if (!S.measure.a || S.measure.b) S.measure = { a: pt }; else { S.measure.b = pt; $("hud").style.display = "block"; $("hud").textContent = measText(S.measure.a, pt); }
      draw(); return;
    }
    if (!h || h.kind === "board") { select(null); return; }
    select(h, { pdfPart: right });
    if (right && PDF.doc) { const b = S.board; const q = h.kind === "part" ? b.parts[h.i].name : h.kind === "pin" ? (b.pins[h.i].net || b.parts[b.pins[h.i].part].name) : b.nails[h.i].net; showTab("pdf"); pdfSearch(q, { jump: true }); }
  }

  /* ================= toolbar, keys, drop ================= */
  const setSide = s => { S.view.side = s; syncSideButtons(); fit(); alignBar(); if (!S.sel) renderInfo(); };
  $("vT").onclick = () => setSide("T"); $("vB").onclick = () => setSide("B"); $("vBoth").onclick = () => setSide("both");
  const flip = () => setSide(S.view.side === "T" ? "B" : S.view.side === "B" ? "T" : "T");
  $("bMir").onclick = () => { S.view.mirror = !S.view.mirror; syncSideButtons(); fit(); };
  $("bRot").onclick = () => { S.view.rot = (S.view.rot + 1) % 4; syncSideButtons(); fit(); };
  $("bFit").onclick = fit;
  $("bZin").onclick = () => zoomAt(1.5, W / 2, H / 2); $("bZout").onclick = () => zoomAt(1 / 1.5, W / 2, H / 2);
  $("bLines").onclick = () => { S.lines = !S.lines; $("bLines").classList.toggle("on", S.lines); draw(); };
  $("bLbl").onclick = () => { S.labels = !S.labels; $("bLbl").classList.toggle("on", S.labels); draw(); };
  $("bMeas").onclick = () => { S.measure = S.measure ? null : {}; $("bMeas").classList.toggle("on", !!S.measure); toast(S.measure ? t("measureHint") : ""); $("hud").style.display = "none"; draw(); };
  $("bClr").onclick = () => { select(null); S.measure = null; $("bMeas").classList.remove("on"); $("hud").style.display = "none"; draw(); };
  $("bOpen").onclick = $("bOpen2").onclick = () => $("fBoard").click();
  $("bPdf").onclick = $("bPdf2").onclick = $("pOpen").onclick = () => $("fPdf").click();
  $("fBoard").onchange = e => { openFiles(e.target.files); e.target.value = ""; };
  $("fPdf").onchange = e => { if (e.target.files[0]) openPdf(e.target.files[0]); e.target.value = ""; };
  $("bDemo").onclick = () => loadBoard([{ name: BVDemo.fileName, data: new TextEncoder().encode(BVDemo.brdText()) }]);
  $("bLang").onclick = () => { LANG = LANG === "ar" ? "en" : "ar"; try { localStorage.setItem("kb_lang", LANG); } catch (e) { } applyLang(); syncSideButtons(); renderTabs(); draw(); };
  $("bTheme").onclick = () => { const l = document.body.classList.toggle("light"); try { localStorage.setItem("kbtheme", l ? "light" : "dark"); } catch (e) { } readColors(); renderInfo(); draw(); };
  document.addEventListener("keydown", e => {
    const tg = e.target, typing = tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA");
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); $("q").focus(); $("q").select(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") { e.preventDefault(); $("fBoard").click(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === "/") { e.preventDefault(); $("q").focus(); return; }
    if (!S.board) return;
    if (k === " ") { e.preventDefault(); flip(); }
    else if (k === "r" || k === "R") $("bRot").click();
    else if (k === "x" || k === "X") $("bMir").click();
    else if (k === "f" || k === "F") fit();
    else if (k === "b" || k === "B") setSide("both");
    else if (k === "n" || k === "N") $("bLines").click();
    else if (k === "l" || k === "L") $("bLbl").click();
    else if (k === "m" || k === "M") $("bMeas").click();
    else if (k === "t" || k === "T") setTrace(!(S.trace && S.trace.root === selNet()));
    else if (k === "+" || k === "=") zoomAt(1.4, W / 2, H / 2);
    else if (k === "-" || k === "_") zoomAt(1 / 1.4, W / 2, H / 2);
    else if (k === "Escape") { if (S.align) { S.align = null; alignBar(); renderInfo(); draw(); } else $("bClr").click(); }
    else if (k === "Tab") { e.preventDefault(); const pdfOn = $("pane-pdf").classList.contains("act"); showTab(pdfOn ? "info" : "pdf"); if (!pdfOn && S.sel && PDF.doc) { const b = S.board, s = S.sel; pdfSearch(s.kind === "part" ? b.parts[s.i].name : s.net || (s.kind === "pin" ? b.parts[b.pins[s.i].part].name : ""), { jump: true }); } }
    else if (k.startsWith("Arrow")) { e.preventDefault(); const d = 60; if (k === "ArrowLeft") S.view.tx += d; if (k === "ArrowRight") S.view.tx -= d; if (k === "ArrowUp") S.view.ty += d; if (k === "ArrowDown") S.view.ty -= d; draw(); }
  });
  ["dragenter", "dragover"].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); $("drop").classList.add("hot"); }));
  ["dragleave", "drop"].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); $("drop").classList.remove("hot"); }));
  document.addEventListener("drop", e => { if (e.dataTransfer && e.dataTransfer.files.length) openFiles(e.dataTransfer.files); });
  let toastT = 0;
  function toast(s) { const el = $("toast"); if (!s) { el.style.display = "none"; return; } el.textContent = s; el.style.display = "block"; clearTimeout(toastT); toastT = setTimeout(() => { el.style.display = "none"; }, 2600); }
  // splitter
  (function () {
    const sp = $("split"), side = $("side"); let x0 = 0, w0 = 0;
    sp.addEventListener("pointerdown", e => { sp.setPointerCapture(e.pointerId); x0 = e.clientX; w0 = side.getBoundingClientRect().width; side.classList.remove("wide"); $("pWide").classList.remove("on"); });
    sp.addEventListener("pointermove", e => { if (!sp.hasPointerCapture(e.pointerId)) return; const rtl = document.documentElement.dir === "rtl"; side.style.width = Math.max(260, w0 + (rtl ? 1 : -1) * (e.clientX - x0)) + "px"; resize(); PDF.layoutSoon(); });
  })();
  new ResizeObserver(() => { resize(); PDF.layoutSoon(); }).observe($("stage"));

  /* ================= schematic PDF (pdf.js, loaded on first use) ================= */
  const PDF = {
    doc: null, pages: [], zoom: 1, hits: [], cur: -1, index: [], indexed: 0, q: "", rendering: new Set(),
    visible() { return $("pane-pdf").classList.contains("act") && $("side").offsetWidth > 0; },
    layoutSoon() { clearTimeout(this._lt); this._lt = setTimeout(() => this.layout(), 120); },
    layout() {
      if (!this.doc) return; const box = $("pages"), w = Math.max(100, box.clientWidth - 16);
      this.pages.forEach(p => {
        const s = (w / p.w) * this.zoom; const nw = Math.round(p.w * s), nh = Math.round(p.h * s);
        if (p.cw !== nw) { p.el.style.width = nw + "px"; p.el.style.height = nh + "px"; p.cw = nw; p.scale = s; if (p.canvas) { p.canvas.remove(); p.canvas = null; p.drawnAt = 0; } }
      });
      this.observe();
    },
    observe() {
      if (this.io) this.io.disconnect();
      this.io = new IntersectionObserver(es => es.forEach(en => { const p = this.pages[+en.target.dataset.i]; p.vis = en.isIntersecting; if (en.isIntersecting) this.render(p); }), { root: $("pages"), rootMargin: "400px 0px" });
      this.pages.forEach(p => this.io.observe(p.el));
    },
    async render(p) {
      if (p.canvas && p.drawnAt === p.scale) return; if (this.rendering.has(p.i)) return; this.rendering.add(p.i);
      try {
        const page = await this.doc.getPage(p.i + 1), dpr = Math.min(window.devicePixelRatio || 1, 2), vp = page.getViewport({ scale: p.scale * dpr });
        const c = document.createElement("canvas"); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
        if (p.canvas) p.canvas.remove(); p.el.insertBefore(c, p.el.firstChild); p.canvas = c; p.drawnAt = p.scale;
        // keep memory low on big schematics: drop far pages
        const shown = this.pages.filter(x => x.canvas); if (shown.length > 14) shown.filter(x => !x.vis && x !== p).slice(0, shown.length - 14).forEach(x => { x.canvas.remove(); x.canvas = null; x.drawnAt = 0; });
      } catch (e) { console.warn(e); }
      this.rendering.delete(p.i);
    }
  };
  function loadPdfJs() {
    // pdf.js 6 (ES module) is loaded by pcb-workbench/pw-pdf.js with safe options
    if (!window.PWPdf) return Promise.reject(new Error(t("pdfFail")));
    return PWPdf.load().catch(() => { throw new Error(t("pdfFail")); });
  }
  async function openPdf(file) {
    showTab("pdf"); const box = $("pages"); box.innerHTML = `<div class="pdfempty">${esc(t("pdfLoading"))}</div>`;
    try {
      await loadPdfJs();
      const data = await readFile(file);
      if (window.PWLimits) PWLimits.checkBytes("pdf", data.length, LANG);
      const doc = await (await PWPdf.open(data, { disableFontFace: false })).promise;
      if (window.PWLimits) PWLimits.checkCount("pages", doc.numPages, LANG);
      PDF.doc = doc; PDF.name = file.name; PDF.pages = []; PDF.index = []; PDF.indexed = 0; PDF.hits = []; PDF.cur = -1;
      box.innerHTML = "";
      for (let i = 0; i < doc.numPages; i++) {
        const pg = await doc.getPage(i + 1), vp = pg.getViewport({ scale: 1 });
        const el = document.createElement("div"); el.className = "pg"; el.dataset.i = i; el.innerHTML = `<span class="pno">${i + 1}</span>`;
        box.appendChild(el); PDF.pages.push({ i: i, w: vp.width, h: vp.height, el: el, vp: vp });
      }
      $("nPdf").textContent = doc.numPages; PDF.layout(); indexPdf(); renderInfo();
      if (S.sel) select(S.sel, { tab: false });
    } catch (e) { console.error(e); box.innerHTML = `<div class="err">${esc(e.message || e)}</div>`; }
  }
  async function indexPdf() {
    const doc = PDF.doc, my = doc;
    for (let i = 0; i < doc.numPages; i++) {
      if (PDF.doc !== my) return;
      const pg = await doc.getPage(i + 1), tc = await pg.getTextContent(), vp = PDF.pages[i].vp;
      let text = "", items = [];
      tc.items.forEach(it => { if (!it.str) return; const tx = pdfjsLib.Util.transform(vp.transform, it.transform); items.push({ s: text.length, str: it.str, tx: tx, w: it.width }); text += it.str + " "; });
      PDF.index[i] = { text: text, up: text.toUpperCase(), items: items }; PDF.indexed = i + 1;
      if (i % 5 === 4 || i === doc.numPages - 1) { $("pCount").textContent = PDF.indexed < doc.numPages ? t("pdfIndex") + PDF.indexed + "/" + doc.numPages : ""; if (PDF.q) pdfSearch(PDF.q, { keep: true }); }
    }
    if (!PDF.index.some(x => x && x.items.length)) $("pCount").textContent = t("pdfNoText");
  }
  function itemRect(it, a, b) { // box (scale 1 page units) for chars a..b of a text item, rotation aware
    const tx = it.tx, len = Math.max(1, it.str.length), fh = Math.hypot(tx[2], tx[3]) || 8;
    const ux = tx[0], uy = tx[1], ul = Math.hypot(ux, uy) || 1, dx = ux / ul, dy = uy / ul, vx = tx[2] / fh, vy = tx[3] / fh;
    const w = it.w, s0 = w * a / len, s1 = w * b / len, ox = tx[4], oy = tx[5];
    const pts = [[ox + dx * s0, oy + dy * s0], [ox + dx * s1, oy + dy * s1], [ox + dx * s1 + vx * fh, oy + dy * s1 + vy * fh], [ox + dx * s0 + vx * fh, oy + dy * s0 + vy * fh]];
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  function pdfSearch(q, o) {
    o = o || {}; q = String(q || "").trim(); PDF.q = q; $("pq").value = q;
    if (!PDF.doc || !q) { PDF.hits = []; showHits(); return; }
    const Q = q.toUpperCase(), esq = Q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const word = new RegExp("(^|[^A-Z0-9_])(" + esq + ")(?![A-Z0-9_])", "g");
    const hits = [];
    const scan = (re) => PDF.index.forEach((ix, pi) => { if (!ix) return; re.lastIndex = 0; let m; while ((m = re.exec(ix.up))) { const st = m.index + m[1].length; hits.push({ p: pi, s: st, e: st + Q.length }); if (hits.length > 2000) return; if (m[0].length === 0) re.lastIndex++; } });
    scan(word); if (!hits.length) scan(new RegExp("()" + esq, "g"));
    const prev = o.keep && PDF.hits[PDF.cur]; PDF.hits = hits;
    PDF.cur = hits.length ? (prev ? Math.max(0, hits.findIndex(h => h.p === prev.p && h.s === prev.s)) : 0) : -1;
    showHits(); $("nPdf").textContent = hits.length ? hits.length : PDF.doc.numPages;
    if (o.jump && hits.length) gotoHit(PDF.cur);
  }
  function showHits() {
    const r = $("pdfres"), h = PDF.hits;
    $("pCount").textContent = PDF.q ? (h.length ? `${PDF.cur + 1}/${h.length} ${t("hits")}` : t("noHits")) + (PDF.indexed < (PDF.doc ? PDF.doc.numPages : 0) ? " · " + t("pdfIndex") + PDF.indexed : "") : "";
    r.style.display = h.length > 1 ? "block" : "none";
    r.innerHTML = h.slice(0, 300).map((x, k) => { const ix = PDF.index[x.p], a = Math.max(0, x.s - 24), c = ix.text.slice(a, x.e + 24);
      return `<div data-h="${k}" class="${k === PDF.cur ? "act" : ""}"><span class="dim">p.${x.p + 1}</span> ${esc(c.slice(0, x.s - a))}<b>${esc(c.slice(x.s - a, x.e - a))}</b>${esc(c.slice(x.e - a))}</div>`; }).join("");
    drawHl();
  }
  function drawHl() {
    document.querySelectorAll(".pg .hl").forEach(x => x.remove());
    PDF.hits.forEach((h, k) => {
      const ix = PDF.index[h.p], pg = PDF.pages[h.p]; if (!ix || !pg) return;
      ix.items.forEach(it => {
        const a = Math.max(h.s, it.s), b = Math.min(h.e, it.s + it.str.length); if (a >= b) return;
        const r = itemRect(it, a - it.s, b - it.s), d = document.createElement("div"); d.className = "hl" + (k === PDF.cur ? " cur" : "");
        d.style.left = (r[0] / pg.w * 100) + "%"; d.style.top = (r[1] / pg.h * 100) + "%"; d.style.width = Math.max(.4, (r[2] - r[0]) / pg.w * 100) + "%"; d.style.height = Math.max(.4, (r[3] - r[1]) / pg.h * 100) + "%";
        if (k === PDF.cur) d.id = "hlcur"; pg.el.appendChild(d);
      });
    });
  }
  function gotoHit(k) {
    if (!PDF.hits.length) return; PDF.cur = (k + PDF.hits.length) % PDF.hits.length; showHits();
    const el = $("hlcur"), box = $("pages");
    if (el) { const pg = el.parentElement; box.scrollTop = pg.offsetTop + el.offsetTop - box.clientHeight / 2; box.scrollLeft = Math.max(0, pg.offsetLeft + el.offsetLeft - box.clientWidth / 2); }
    const r = $("pdfres").querySelector(".act"); if (r) r.scrollIntoView({ block: "nearest" });
  }
  $("pq").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); if (PDF.q === $("pq").value.trim() && PDF.hits.length) gotoHit(PDF.cur + (e.shiftKey ? -1 : 1)); else pdfSearch($("pq").value, { jump: true }); } });
  $("pPrev").onclick = () => gotoHit(PDF.cur - 1); $("pNext").onclick = () => gotoHit(PDF.cur + 1);
  $("pdfres").addEventListener("click", e => { const d = e.target.closest("[data-h]"); if (d) gotoHit(+d.dataset.h); });
  $("pZin").onclick = () => { PDF.zoom = Math.min(8, PDF.zoom * 1.3); PDF.layout(); drawHl(); };
  $("pZout").onclick = () => { PDF.zoom = Math.max(.3, PDF.zoom / 1.3); PDF.layout(); drawHl(); };
  $("pFitW").onclick = () => { PDF.zoom = 1; PDF.layout(); };
  $("pDark").onclick = () => { $("pDark").classList.toggle("on", document.body.classList.toggle("pdfdark")); };
  $("pWide").onclick = () => { const w = $("side").classList.toggle("wide"); $("side").style.width = ""; $("pWide").classList.toggle("on", w); resize(); PDF.layoutSoon(); };
  // click a word in the schematic -> show it on the board
  $("pages").addEventListener("click", e => {
    const pgEl = e.target.closest(".pg"); if (!pgEl || !S.board) return;
    const i = +pgEl.dataset.i, pg = PDF.pages[i], ix = PDF.index[i]; if (!ix) return;
    const rc = pgEl.getBoundingClientRect(), x = (e.clientX - rc.left) / rc.width * pg.w, y = (e.clientY - rc.top) / rc.height * pg.h;
    let best = null, bd = Infinity;
    ix.items.forEach(it => { const r = itemRect(it, 0, it.str.length), pad = 2; if (x >= r[0] - pad && x <= r[2] + pad && y >= r[1] - pad && y <= r[3] + pad) { const a = (r[2] - r[0]) * (r[3] - r[1]); if (a < bd) { bd = a; best = it; } } });
    if (!best) return;
    // the word under the click, then the whole item
    const r = itemRect(best, 0, best.str.length), horiz = Math.abs(best.tx[0]) >= Math.abs(best.tx[1]);
    const frac = horiz ? (x - r[0]) / Math.max(1, r[2] - r[0]) : (best.tx[1] < 0 ? (r[3] - y) : (y - r[1])) / Math.max(1, r[3] - r[1]);
    const ci = Math.max(0, Math.min(best.str.length - 1, Math.floor((best.tx[0] < 0 ? 1 - frac : frac) * best.str.length)));
    const words = []; best.str.replace(/[A-Za-z0-9_+.\-\/#]+/g, (w, o) => { words.push({ w: w, a: o, b: o + w.length }); });
    const under = words.find(w => ci >= w.a && ci < w.b);
    const cands = (under ? [under.w] : []).concat(best.str.trim(), words.map(w => w.w));
    for (const c of cands) { const f = findName(c.replace(/[.,;:]+$/, "")); if (f) { select(f, { zoom: true, pdf: false, tab: false }); toast(t("onBoard") + ": " + c); return; } }
  });

  /* ================= start ================= */
  readColors(); applyLang(); resize();

  /* ================= M6: offline copy (opt-in). boardview/offline.json lists the files (tools/offline_manifest.py);
     they go into Cache Storage "shubietah-tools-v1", which sw.js serves when there is no network. Board files are never cached. ================= */
  var OFF_CACHE = "shubietah-tools-v1"; // var: offlineUi() can be called by applyLang() before this line runs
  var OFF = { man: null, busy: false, msg: "" };
  function offlineOk() { return ON_SITE && "serviceWorker" in navigator && typeof caches !== "undefined" && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)); }
  function offlineUi() {
    const el = $("offline"); if (!el) return;
    if (!OFF || !offlineOk() || !OFF.man || (window.PWBridge && PWBridge.embedded)) { el.style.display = "none"; return; } // not inside the workbench pane
    const have = LS.get("bv_offline", null), cur = have && have === OFF.man.version;
    el.style.display = "block";
    $("offSt").textContent = OFF.msg || (cur ? t("offYes") : (have ? t("offOld") + " " : "") + t("offNo").replace("{mb}", (OFF.man.bytes / 1e6).toFixed(1)));
    const b = $("bOffline"); b.textContent = t(have && !cur ? "offUpd" : "offSave"); b.style.display = cur ? "none" : ""; b.disabled = OFF.busy;
    const d = $("bOffDel"); d.textContent = t("offDel"); d.style.display = have && !OFF.busy ? "" : "none";
  }
  async function saveOffline() {
    if (OFF.busy || !OFF.man) return; OFF.busy = true;
    try {
      await navigator.serviceWorker.register("sw.js");
      const c = await caches.open(OFF_CACHE), F = OFF.man.files, here = location.pathname;
      const all = [here].concat(F.map(f => new URL(f, location.href).pathname));
      for (let i = 0; i < all.length; i += 8) {
        OFF.msg = t("offBusy").replace("{n}", Math.min(i + 8, all.length)).replace("{t}", all.length); offlineUi();
        await Promise.all(all.slice(i, i + 8).map(async u => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok || r.redirected) throw new Error(u + " " + r.status); await c.put(u, r); }));
      }
      LS.set("bv_offline", OFF.man.version); OFF.msg = "";
    } catch (e) { OFF.msg = t("offFail").replace("{e}", e && e.message || e); }
    OFF.busy = false; offlineUi();
  }
  async function dropOffline() { try { await caches.delete(OFF_CACHE); } catch (e) {} LS.set("bv_offline", null); OFF.msg = t("offGone"); offlineUi(); }
  if (offlineOk()) {
    fetch(new URL("boardview/offline.json", location.href), { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(m => {
      if (!m || !Array.isArray(m.files)) return; OFF.man = m; offlineUi();
      const have = LS.get("bv_offline", null); if (have && have !== m.version && navigator.onLine) saveOffline(); // keep a saved copy current
    }).catch(() => {});
    $("bOffline").onclick = saveOffline; $("bOffDel").onclick = dropOffline;
  }
  window.BV = { setTrace, passes, S: S, select: select, loadBoard: loadBoard, pdfSearch: pdfSearch, PDF: PDF, fit: fit };
  if (/[?&]demo\b/.test(location.search)) $("bDemo").click();
  applyHint();
  window.BVApp = { state: S }; // for automated checks
  /* ================= PCB Workbench: side by side with the schematic (only inside /pcb-workbench) ================= */
  if (window.PWBridge) PWBridge.init("board", {
    probe: (kind, name) => {
      if (!S.board) { $("q").value = name; return; }
      const Q = name.toUpperCase();
      if (kind === "net") {
        for (const k of S.board.nets.keys()) if (k.toUpperCase() === Q) { select({ kind: "net", net: k }); zoomToNet(k); return; }
      } else {
        const f = findName(name);
        if (f && f.kind === "part") { select(f, { zoom: true }); return; }
        if (f && f.kind === "pin") { select(f, { zoom: true }); return; }
      }
      $("q").value = name; toast(t("notFound") + ": " + name);
    },
    look: (lang, light) => {
      if (LANG !== lang) $("bLang").click();
      if (document.body.classList.contains("light") !== light) $("bTheme").click();
    },
  });
})();
