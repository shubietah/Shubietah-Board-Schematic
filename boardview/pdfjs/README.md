# pdf.js for Boardview, Schematic Reader and PCB Workbench

- pdf.js **6.5.438**, legacy build (`pdfjs-dist/legacy/build`, Apache-2.0, LICENSE-pdf.js.txt). Legacy = works on older Safari/Chrome.
- Upgraded from 3.11.174 on 11 Dec 2026 (PCB Workbench V2, M0). 3.11.174 is affected by GHSA-wgrm-67xf-hhpq / CVE-2024-4367
  (arbitrary JS via a crafted font, fixed in 4.2.67); the site was already protected by `isEvalSupported: false`, which is kept.
- `wasm/`: image decoders (OpenJPEG for JPX, JBIG2, QCMS colour) with their licences. The QuickJS scripting sandbox is NOT shipped
  (PDF JavaScript is never run).
- `cmaps/`, `standard_fonts/`: so Chinese/Japanese/Korean text and non-embedded fonts read correctly (local files, nothing fetched elsewhere).
- Loaded only through `pcb-workbench/pw-pdf.js` (`PWPdf.load()` / `PWPdf.open(bytes)`), which sets these paths and the safe options.
