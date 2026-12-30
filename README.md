# Shubietah Board & Schematic

**Free boardview viewer and schematic reader for electronics repair. Runs on Windows, Linux and in any browser. Your files never leave your computer.**

[العربية](README.ar.md) · Online version: [shubietah.com/boardview](https://www.shubietah.com/boardview) and [shubietah.com/schematic](https://www.shubietah.com/schematic)

| Tool | What it does |
|---|---|
| **Boardview** | Opens board files: Test_Link BRD (plain and encoded), BRDOUT, BDV, ASC (pins/nails/format), BVR 1 and 3, C_PIN CAD, GenCAD, Fabmaster FATF, Mentor Neutral, TVW (parts and pins), KiCad .kicad_pcb, ASUS FZ (only with a key you own; no key is included). Search parts and nets, top/bottom/mirror, follow a signal through series parts, a Power tab (rails, the regulator or switch that likely feeds each one, with its evidence, and what to check when a rail is missing), a Log tab (your readings next to references with their source and tolerance, saved projects in this browser and project files), an Assist tab (answers about a rail, part or pin from fixed rules, each line labelled board file / inferred / your reading / unknown, plus a repair report; no AI model, nothing sent), measure distance, notes, and open the schematic PDF beside the board. |
| **Schematic Reader** | Opens a schematic PDF or picture. Lists parts with values, power rails, grounds and unknown labels; follows the wires drawn in CAD PDFs to list nets (always marked *inferred*: check them on the drawing). Scanned pages are read with the built-in OCR. |
| **PCB Workbench** (beta) | Schematic and board side by side. Click a part or net in one to find it in the other (exact references only; a board that does not match is flagged and linking pauses until you confirm). Checks the schematic's inferred nets against the board file's nets and lists where they differ. |

English or Arabic (one at a time), dark and light, desktop and phone. Drop a file on any file box to open it. No account, no AI, no internet connection needed.

## Install

### Windows 10 / 11
1. Open [Releases](../../releases/latest).
2. Download `Shubietah.Board.Schematic_x.y.z_x64_en-US.msi` (or the `-setup.exe`).
3. Run it. Windows SmartScreen may say "unknown publisher" because the app is not code-signed yet: click **More info → Run anyway**.
4. Start **Shubietah Board & Schematic** from the Start menu.
The app uses Microsoft Edge WebView2, which is part of Windows 10/11 (the installer adds it if missing).

### Linux
**AppImage (any distribution):**
```bash
chmod +x Shubietah.Board.Schematic_*.AppImage
./Shubietah.Board.Schematic_*.AppImage
```
**Debian / Ubuntu / Mint (.deb):**
```bash
sudo apt install ./shubietah-board-schematic_*_amd64.deb
```
Then start it from the applications menu. Needs WebKitGTK 4.1 (installed with the .deb; present on Ubuntu 22.04+, Debian 12+, Fedora 37+).

### Any computer, no install (browser)
You need [Node.js](https://nodejs.org) 18 or newer:
```bash
git clone https://github.com/shubietah/Shubietah-Board-Schematic.git
cd Shubietah-Board-Schematic
node scripts/serve.js
```
Open http://127.0.0.1:8787 in Chrome, Edge or Firefox. The little server only hands the pages to your own browser; it never receives your files.

## Privacy
- Files are read by the page on your computer. Nothing is uploaded, and the app makes no network requests (the pages carry a Content-Security-Policy that blocks it; the tests check it).
- Notes, typed values and your language choice are kept in the app's local storage on your computer.
- No manufacturer schematics, board files or decryption keys are included or downloaded.

## Limits (be careful)
- Schematic values are matched by position; nets read from drawn wires are **inferred**, not verified (about 92 % of pin connections were right against a real board netlist, and many pins are not reached). Check everything on the drawing or with a meter before acting on it.
- Dense scans and phone photos read poorly with OCR.
- The desktop app cannot save the JSON export on every Linux desktop yet; use the browser version for exports if the button does nothing.
- Gerber, ODB++, IPC-2581 and EAGLE boards are not supported yet.

## Build it yourself
```bash
npm install
npx tauri icon icons/icon-512.png
npx tauri build          # Windows: .msi + .exe   Linux: .deb + .AppImage
```
Linux needs: `sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf build-essential` and [Rust](https://rustup.rs). Windows needs Rust and the Visual Studio C++ build tools.
Every tag `v*` builds both apps on GitHub and attaches them to a release (`.github/workflows/release.yml`).

## Tests
```bash
bash scripts/test.sh --no-browser      # parsers, fuzzing (2,000+ malformed files), connectivity
npm i --no-save playwright && npx playwright install chromium
bash scripts/test.sh                   # + browser tests (privacy: no request leaves the app)
```
Benchmarks use open hardware only: `tools/tests/fixtures/fetch_open_fixtures.sh` downloads the OLIMEX ESP32-PoE schematic and board (Apache-2.0) to `/tmp`.

## Where the code comes from
This repository is the public copy of the tools on [shubietah.com](https://www.shubietah.com). Every release of the website's tools is exported here with the same code (`docs/` has the development plan and progress). Issues and pull requests are welcome.

## Licence
Apache License 2.0, see [LICENSE](LICENSE). Third-party parts (pdf.js, Tesseract.js, fflate, OpenBoardView and TRACE format readers, Tauri) keep their own licences, listed in [NOTICE](NOTICE).
