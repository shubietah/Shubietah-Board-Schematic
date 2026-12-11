/* Shubietah Boardview: a made-up demo board (no real design), written as a Test_Link .brd text
 * so the demo goes through the same reader as a real file. Also used by the tests. */
(function (G) {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function model() {
    const R = rng(20261126);
    const parts = [], pins = [], nails = [];
    const rails = ["PP3V3_S5", "PP5V_S5", "PP1V8_S3", "PP1V2_S3", "PPVCORE_CPU", "PPBUS_G3H", "PP3V3_S0", "PPDCIN_AON"];
    const sig = ["EC_SMB_CLK", "EC_SMB_DAT", "PM_SLP_S3_L", "PM_SLP_S4_L", "PM_PWRBTN_L", "ALL_SYS_PWRGD", "SPI_CLK", "SPI_MOSI",
      "SPI_MISO", "SPI_CS0_L", "USB_C_CC1", "USB_C_CC2", "LPC_AD0", "LPC_AD1", "LPC_AD2", "LPC_AD3", "LPC_CLK", "KBC_RST_L",
      "VCORE_PHASE1", "VCORE_PHASE2", "CHGR_ACOK", "CHGR_BGATE", "CHGR_AGATE", "BATT_SENSE_P", "BATT_SENSE_N", "LID_SW_L"];
    const pickNet = () => { const r = R(); if (r < 0.28) return "GND"; if (r < 0.45) return rails[(R() * rails.length) | 0]; if (r < 0.5) return "NC"; return sig[(R() * sig.length) | 0]; };
    const add = (name, side, P) => { parts.push({ name: name, side: side, n: P.length }); P.forEach(p => pins.push({ x: Math.round(p[0]), y: Math.round(p[1]), net: p[2] || pickNet(), part: parts.length })); };
    // U1 embedded controller, QFP-64
    (function () { const P = [], cx = 900, cy = 1250, h = 190, s = 25; let k = 0;
      for (let i = 0; i < 16; i++) P.push([cx - h, cy + 187 - i * s, k++ % 9 === 0 ? "GND" : sig[k % sig.length]]);
      for (let i = 0; i < 16; i++) P.push([cx - 187 + i * s, cy - h, k++ % 9 === 0 ? "GND" : sig[(k * 3) % sig.length]]);
      for (let i = 0; i < 16; i++) P.push([cx + h, cy - 187 + i * s, k++ % 9 === 0 ? "PP3V3_S5" : sig[(k * 5) % sig.length]]);
      for (let i = 0; i < 16; i++) P.push([cx + 187 - i * s, cy + h, k++ % 9 === 0 ? "GND" : sig[(k * 7) % sig.length]]);
      add("U3401", "T", P); })();
    // U2 CPU, BGA 14x14
    (function () { const P = [], cx = 2000, cy = 1150; for (let r = 0; r < 14; r++) for (let c = 0; c < 14; c++) {
      const e = (r + c) % 3 === 0 ? "GND" : (r > 3 && r < 10 && c > 3 && c < 10) ? "PPVCORE_CPU" : sig[(r * 14 + c) % sig.length];
      P.push([cx - 260 + c * 40, cy - 260 + r * 40, e]); } add("U1000", "T", P); })();
    // PU7000 charger, QFN-28 (7 per side)
    (function () { const P = [], cx = 500, cy = 500, h = 95; const nn = ["PPDCIN_AON", "CHGR_ACOK", "CHGR_AGATE", "CHGR_BGATE", "PPBUS_G3H", "BATT_SENSE_P", "BATT_SENSE_N", "EC_SMB_CLK", "EC_SMB_DAT", "GND", "PP3V3_S5"];
      for (let s = 0; s < 4; s++) for (let i = 0; i < 7; i++) { const t = -60 + i * 20; const xy = [[cx - h, cy + t], [cx + t, cy - h], [cx + h, cy - t], [cx - t, cy + h]][s]; xy.push(nn[(s * 7 + i) % nn.length]); P.push(xy); }
      P.push([cx, cy, "GND"]); add("PU7000", "T", P); })();
    // SPI BIOS flash SOIC-8
    add("U6100", "T", [[1300, 1700, "SPI_CS0_L"], [1300, 1650, "SPI_MISO"], [1300, 1600, "PP3V3_S5"], [1300, 1550, "GND"],
      [1520, 1550, "SPI_MOSI"], [1520, 1600, "SPI_CLK"], [1520, 1650, "PP3V3_S5"], [1520, 1700, "PP3V3_S5"]]);
    // MOSFETs (power stage)
    [[1450, 600], [1450, 800], [1650, 600]].forEach((q, i) => add("PQ75" + (10 + i), "T",
      [[q[0] - 50, q[1] - 40, "VCORE_PHASE" + (1 + (i % 2))], [q[0] - 50, q[1], "VCORE_PHASE" + (1 + (i % 2))], [q[0] - 50, q[1] + 40, "GND"],
       [q[0] + 50, q[1], "PPBUS_G3H"]]));
    // inductors
    add("PL7520", "T", [[1300, 400, "VCORE_PHASE1"], [1300, 250, "PPVCORE_CPU"]]);
    add("PL7530", "T", [[1650, 400, "VCORE_PHASE2"], [1650, 250, "PPVCORE_CPU"]]);
    // passives top and bottom
    for (let i = 0; i < 70; i++) {
      const bottom = i >= 40, side = bottom ? "B" : "T", pre = R() < 0.55 ? "C" : "R";
      // keep passives off the big parts (rough keep-out boxes)
      let x, y, tries = 0; const KO = [[660, 1010, 1140, 1490], [1690, 840, 2310, 1460], [360, 360, 640, 640], [1240, 1490, 1580, 1760], [1340, 180, 1760, 880], [2500, 1780, 2850, 1940], [2780, 250, 3010, 500]];
      do { x = 250 + R() * 2600; y = 220 + R() * 1650; tries++; } while (!bottom && tries < 50 && KO.some(k => x > k[0] && x < k[2] && y > k[1] && y < k[3]));
      const v = R() < 0.5, d = 22 + R() * 14;
      const a = [x - (v ? 0 : d), y - (v ? d : 0)], b = [x + (v ? 0 : d), y + (v ? d : 0)];
      const n1 = pickNet(); let n2 = pickNet(); if (n2 === n1) n2 = "GND";
      add((bottom ? "P" : "") + pre + (7000 + i * 3), side, [[a[0], a[1], n1], [b[0], b[1], n2]]);
    }
    // through-hole DC jack and a 12-pin connector
    add("J6950", "T", [[2850, 300, "PPDCIN_AON"], [2850, 450, "GND"], [2950, 375, "GND"]]);
    (function () { const P = []; for (let i = 0; i < 12; i++) P.push([2550 + (i % 6) * 50, 1830 + ((i / 6) | 0) * 60, i % 4 === 0 ? "GND" : ["USB_C_CC1", "USB_C_CC2", "PP5V_S5", "LID_SW_L"][i % 4]]); add("J4500", "T", P); })();
    // bottom-side IC: SMC-like level shifter SOT-23-6
    add("U5110", "B", [[2300, 1700, "EC_SMB_CLK"], [2300, 1660, "GND"], [2300, 1620, "EC_SMB_DAT"], [2380, 1620, "PP1V8_S3"], [2380, 1660, "PP3V3_S5"], [2380, 1700, "LID_SW_L"]]);
    // test points (nails)
    ["PPBUS_G3H", "PP3V3_S5", "PP5V_S5", "PPVCORE_CPU", "PP1V8_S3", "GND", "ALL_SYS_PWRGD", "PM_SLP_S3_L"].forEach((n, i) =>
      nails.push({ probe: i + 1, x: 300 + i * 320, y: 1950, side: i % 2 ? 2 : 1, net: n }));
    const outline = [[0, 0], [3100, 0], [3100, 2050], [1800, 2050], [1800, 1950], [1200, 1950], [1200, 2050], [0, 2050], [0, 0]];
    return { parts: parts, pins: pins, nails: nails, outline: outline };
  }
  // Test_Link text
  function brdText(m) {
    m = m || model();
    const L = ["str_length:", "0 0 0 0", "var_data:", [m.outline.length, m.parts.length, m.pins.length, m.nails.length].join(" "), "Format:"];
    m.outline.forEach(p => L.push(p[0] + " " + p[1]));
    L.push("Parts:"); let end = 0;
    m.parts.forEach(p => { end += p.n; L.push(p.name + " " + (p.side === "T" ? 5 : 10) + " " + end); });
    L.push("Pins:"); m.pins.forEach(p => L.push([p.x, p.y, -99, p.part, p.net].join(" ")));
    L.push("Nails:"); m.nails.forEach(n => L.push([n.probe, n.x, n.y, n.side, n.net].join(" ")));
    return L.join("\r\n") + "\r\n";
  }
  G.BVDemo = { model: model, brdText: brdText, fileName: "SHUBIETAH-DEMO-BOARD.brd" };
})(typeof window !== "undefined" ? window : globalThis);
