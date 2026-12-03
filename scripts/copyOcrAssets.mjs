/**
 * Copies the photo-reading (OCR) engine into public/ocr so it is served from
 * our own origin. Run automatically before `dev` and `build`.
 *
 * tesseract.js fetches its worker, WebAssembly core and English language data
 * from a public CDN unless told otherwise. That would be a third-party request
 * on the one page whose promise is that nothing leaves the device (the photo
 * itself would not be sent, but the visitor's browser would still announce
 * itself to the CDN). Same reasoning as the pdfjs worker in readFile.ts.
 *
 * Copied, not committed: about 15 MB, and it must match the installed
 * tesseract.js version exactly. public/ocr is gitignored.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));
const out = join(dirname(new URL(import.meta.url).pathname), '..', 'public', 'ocr');
mkdirSync(out, { recursive: true });

copyFileSync(join(pkgDir('tesseract.js'), 'dist', 'worker.min.js'), join(out, 'worker.min.js'));
// tesseract.js picks one of these by what the browser supports (SIMD or not);
// only the chosen one is downloaded.
for (const core of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  copyFileSync(join(pkgDir('tesseract.js-core'), core), join(out, core));
}
// "best_int": the accurate model, integer-quantized (2.9 MB vs 10.9 MB).
copyFileSync(join(pkgDir('@tesseract.js-data/eng'), '4.0.0_best_int', 'eng.traineddata.gz'), join(out, 'eng.traineddata.gz'));
