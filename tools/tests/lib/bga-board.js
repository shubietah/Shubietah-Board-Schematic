// Synthetic KiCad boards with grid packages for the BGA map tests (made up; no real design).
"use strict";
const JED = "ABCDEFGHJKLMNPRTUVWY";
const rowName = (i) => i < JED.length ? JED[i] : JED[Math.floor(i / JED.length) - 1] + JED[i % JED.length];
// opts: rows, cols, pitch (mm), named (A1 names or numbers), hole (empty centre size), rot (deg), at [x,y], ref, side "F"|"B"
function bga(o) {
  const L = [`(footprint "BGA" (layer "${o.side === "B" ? "B" : "F"}.Cu") (at ${o.at[0]} ${o.at[1]}${o.rot ? " " + o.rot : ""}) (property "Reference" "${o.ref}") (property "Value" "x")`];
  let n = 0;
  for (let r = 0; r < o.rows; r++) for (let c = 0; c < o.cols; c++) {
    const h = o.hole || 0, r0 = (o.rows - h) / 2, c0 = (o.cols - h) / 2;
    if (h && r >= r0 && r < r0 + h && c >= c0 && c < c0 + h) continue;
    n++;
    const name = o.named ? rowName(r) + (c + 1) : String(n);
    const net = (r + c) % 5 === 0 ? "GND" : (r * 7 + c) % 11 === 0 ? "PP3V3_S5" : (r + 2 * c) % 13 === 0 ? "" : "SIG_" + r + "_" + c;
    // KiCad pad y grows downwards; row A at the top
    L.push(`  (pad "${name}" smd circle (at ${(c - (o.cols - 1) / 2) * o.pitch} ${(r - (o.rows - 1) / 2) * o.pitch}) (size 0.3 0.3) (layers "${o.side === "B" ? "B" : "F"}.Cu")${net ? ` (net "${net}")` : ""})`);
  }
  L.push(")");
  return L.join("\n");
}
function qfp(ref, at, perSide, pitch) {
  const L = [`(footprint "QFP" (layer "F.Cu") (at ${at[0]} ${at[1]}) (property "Reference" "${ref}") (property "Value" "x")`]; let n = 0;
  const span = (perSide + 1) * pitch / 2;
  for (let s = 0; s < 4; s++) for (let k = 0; k < perSide; k++) {
    const t = (k - (perSide - 1) / 2) * pitch, [x, y] = [[-span, t], [t, span], [span, -t], [-t, -span]][s];
    L.push(`  (pad "${++n}" smd rect (at ${x} ${y}) (size 0.3 1) (layers "F.Cu") (net "Q${n}"))`);
  }
  L.push(")"); return L.join("\n");
}
function header(ref, at, rows, cols) {
  const L = [`(footprint "HDR" (layer "F.Cu") (at ${at[0]} ${at[1]}) (property "Reference" "${ref}") (property "Value" "x")`]; let n = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) L.push(`  (pad "${++n}" thru_hole circle (at ${c * 2.54} ${r * 2.54}) (size 1.5 1.5) (drill 1) (layers "*.Cu") (net "H${n}"))`);
  L.push(")"); return L.join("\n");
}
function board(fps) { return ["(kicad_pcb (version 20240108)"].concat(fps, [")"]).join("\n"); }
module.exports = { bga, qfp, header, board, rowName };
