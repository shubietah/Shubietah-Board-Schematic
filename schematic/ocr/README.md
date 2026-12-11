# OCR files for the Schematic Reader

Bundled so the page needs no outside server and sends nothing anywhere.

- `tesseract.min.js`, `worker.min.js`: tesseract.js 5.1.1 (Apache-2.0, LICENSE-tesseract.js.txt)
- `core/tesseract-core-*-lstm.wasm.js`: tesseract.js-core 5.1.1 (Apache-2.0, LICENSE-tesseract.js-core.txt), the Tesseract OCR engine compiled to WebAssembly
- `lang/eng.traineddata.gz`: English LSTM model, tessdata "best int" 4.0.0 from @tesseract.js-data/eng (Apache-2.0)

Loaded only when a page has no text layer (scanned PDF or a photo/image).
