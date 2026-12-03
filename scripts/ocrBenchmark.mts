/**
 * Photo-reading (OCR) benchmark. Free, local, no network.
 *
 *   node scripts/copyOcrAssets.mjs && npx tsx scripts/ocrBenchmark.mts <scan|phone|rough> [caseId]
 *
 * Renders every report-library case (src/lib/redaction/reportLibrary.ts) as
 * an image, reads it the way the site does (src/lib/redaction/ocr.ts:
 * lighting evened for photos, whole doubtful lines dropped, numeral fix),
 * extracts, and compares each field with extraction from the typed text:
 *   same     the photo gives what the typed text gives
 *   blank    the photo left it empty (acceptable: the user fills it in)
 *   WRONG    a different value, or a value the typed text did not give
 *            (unless it is the case's expected answer for a known `gap`)
 * WRONG must stay 0. Read every one before shipping a change to ocr.ts.
 *
 * Modes: scan = clean 300-dpi-like page; phone = a phone photo at normal
 * resolution with a slight tilt, uneven light and mild grain; rough = a
 * small, grainy, badly lit photo. The images are synthetic (macOS system
 * fonts); real phone photos are the final check. With a caseId, prints the
 * OCR text and saves the image to /tmp/ocr-<caseId>.<ext>.
 */
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createWorker } from 'tesseract.js';
import { REPORT_LIBRARY } from '../src/lib/redaction/reportLibrary';
import { scrubReport } from '../src/lib/redaction/index';
import { confidentText, flattenLighting, type OcrBlock } from '../src/lib/redaction/ocr';

const MODE = (process.argv[2] ?? 'phone') as 'scan' | 'phone' | 'rough';
const ONLY = process.argv[3];
const LANG_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'ocr');
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Arial.ttf', 'Arial');
GlobalFonts.registerFromPath('/System/Library/Fonts/Supplemental/Times New Roman.ttf', 'Times');

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

function wrap(ctx: { measureText(s: string): { width: number } }, line: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of line.split(/(\s+)/)) {
    if (ctx.measureText(cur + word).width > max && cur.trim()) {
      out.push(cur.trimEnd());
      cur = word.trimStart();
    } else cur += word;
  }
  out.push(cur);
  return out;
}

const SETTINGS = {
  scan: { size: 26, width: 1700, blur: 0, grain: 0, jpeg: 0 },
  phone: { size: 30, width: 2400, blur: 1, grain: 24, jpeg: 80 },
  rough: { size: 15, width: 900, blur: 0.6, grain: 40, jpeg: 70 },
}[MODE];

function render(text: string, i: number): Buffer {
  const { size, width: W, blur, grain, jpeg } = SETTINGS;
  const font = i % 2 ? 'Times' : 'Arial';
  const meas = createCanvas(10, 10).getContext('2d');
  meas.font = `${size}px ${font}`;
  const lines = text.split('\n').flatMap((l) => (l === '' ? [''] : wrap(meas, l, W - 4 * size)));
  const H = Math.max(300, lines.length * size * 1.45 + size * 5);
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  if (MODE !== 'scan') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f4f1ea');
    g.addColorStop(1, '#bdb8ad');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    ctx.rotate(((rnd() - 0.5) * 3 * Math.PI) / 180);
    ctx.translate(-W / 2, -H / 2);
    ctx.filter = `blur(${blur}px)`;
  }
  ctx.fillStyle = MODE === 'scan' ? '#000' : '#2a2a2a';
  ctx.font = `${size}px ${font}`;
  lines.forEach((l, n) => ctx.fillText(l, size * 2, size * 3 + n * size * 1.45));
  if (MODE === 'scan') return c.toBuffer('image/png');
  ctx.filter = 'none';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, W, H);
  for (let p = 0; p < img.data.length; p += 4) {
    const n = (rnd() - 0.5) * grain;
    for (let k = 0; k < 3; k++) img.data[p + k] = Math.max(0, Math.min(255, img.data[p + k]! + n));
  }
  ctx.putImageData(img, 0, 0);
  return c.toBuffer('image/jpeg', jpeg);
}

/** What the site does to a photo before recognition (ocr.ts toCanvas). */
async function prepare(image: Buffer): Promise<Buffer> {
  if (MODE === 'scan') return image;
  const im = await loadImage(image);
  const cv = createCanvas(im.width, im.height);
  const cx = cv.getContext('2d');
  cx.drawImage(im, 0, 0);
  flattenLighting(cx as unknown as CanvasRenderingContext2D, (w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement);
  return cv.toBuffer('image/png');
}

const FIELDS = ['age', 'biologicalSex', 'cancerType', 'cancerStage', 'biomarkers', 'priorTreatments', 'priorTherapyLines', 'country', 'relationship'] as const;
const norm = (v: unknown) => (v === undefined || v === null || v === '' ? null : Array.isArray(v) ? (v.length ? JSON.stringify([...v].sort()) : null) : JSON.stringify(v));

const worker = await createWorker('eng', 1, { langPath: LANG_PATH, gzip: true, cacheMethod: 'none', logger: () => {}, errorHandler: () => {} });
const tally = { same: 0, blank: 0, wrong: 0, rightWhereTypedIsGap: 0 };
const EXPECT_KEY: Record<string, string> = { biologicalSex: 'sex', cancerStage: 'stage', priorTherapyLines: 'lines' };
const wrongs: string[] = [];
const cases = REPORT_LIBRARY.filter((c) => !ONLY || c.id === ONLY);
for (const [i, c] of cases.entries()) {
  const image = render(c.text, i);
  if (ONLY) writeFileSync(`/tmp/ocr-${c.id}.${MODE === 'scan' ? 'png' : 'jpg'}`, image);
  const { data } = await worker.recognize(await prepare(image), {}, { blocks: true, text: false });
  const text = confidentText((data.blocks ?? []) as unknown as OcrBlock[]).text;
  if (ONLY) console.log(text);
  const typed = scrubReport(c.text).extracted as unknown as Record<string, unknown>;
  const read = scrubReport(text).extracted as unknown as Record<string, unknown>;
  for (const f of FIELDS) {
    const a = norm(typed[f]);
    const b = norm(read[f]);
    if (a === b) tally.same++;
    else if (b === null) tally.blank++;
    else if (a !== null && (f === 'biomarkers' || f === 'priorTreatments') && (JSON.parse(b) as string[]).every((x) => (JSON.parse(a) as string[]).includes(x))) tally.blank++;
    else if (c.gap && norm((c.expect as Record<string, unknown>)[EXPECT_KEY[f] ?? f]) === b) tally.rightWhereTypedIsGap++;
    else {
      tally.wrong++;
      wrongs.push(`WRONG ${c.id}.${f}: typed=${a} photo=${b}`);
    }
  }
}
await worker.terminate();
console.log(`${MODE}: ${cases.length} cases`, tally);
if (wrongs.length) console.log(wrongs.join('\n'));
