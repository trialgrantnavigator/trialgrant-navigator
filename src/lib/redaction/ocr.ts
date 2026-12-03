/**
 * Photo and scan reading (OCR), entirely in the browser. Design doc §4.
 *
 * Same rule as the PDF path in readFile.ts: the image is read on the device
 * and never transmitted. tesseract.js runs as WebAssembly in a worker, and its
 * worker, core and language data are served from our own origin
 * (scripts/copyOcrAssets.mjs), so choosing a photo makes no third-party
 * request either.
 *
 * Blank beats wrong, applied to recognition itself. A benchmark (2026-10-13)
 * rendered the 127 report-library cases as scans and as rough phone photos
 * and compared extraction from the OCR text with extraction from the typed
 * text. Taking the raw OCR text, photos gave 6 wrong or invented values: the
 * engine "reads" shadows and paper texture as words ("Hor ior oon"), and one
 * such line became an ER-negative marker for a lay note that never mentioned
 * ER. Dropping only the doubtful *words* removed those but made a new one:
 * "recurrence after adjuvant chemotherapy" lost its middle and read as newly
 * diagnosed, and "EGFR: not detected" losing "not" is the same failure with
 * worse consequences. So a line with any doubtful word is dropped whole.
 * Trimming doubtful words only at a line's ends was tried too: 5% more
 * fields, and 5 wrong ones back ("BRAF wild-type" read as a BRAF marker).
 *
 * Final numbers (confidence 50, lighting evened for photos, numeral fix;
 * fields matching extraction from the typed text, of 1143):
 *   scans                1117 same,  25 blank, 0 wrong
 *   realistic photos     1043 same,  98 blank, 0 wrong
 *   rough, grainy photos  904 same, 239 blank, 0 wrong
 * (a few more were filled correctly where the typed text is a known gap).
 * Rerun it after changing anything here: the benchmark script is described
 * in progress.md (2026-10-13).
 */

export const MIN_WORD_CONFIDENCE = 50;

/** The parts of tesseract.js's block output this module reads. */
export interface OcrBlock {
  paragraphs: Array<{ lines: Array<{ words: Array<{ text: string; confidence: number }> }> }>;
}

export interface ConfidentText {
  text: string;
  /** Lines left out because a word in them was doubtful. */
  droppedLines: number;
}

/**
 * Rebuilds the text one recognized line per line (redaction's identifier
 * patterns anchor on line starts; see readFile.ts), keeping only lines whose
 * every word is at or above `min` confidence. Paragraph breaks become blank
 * lines, as page breaks do in the PDF path.
 */
export function confidentText(blocks: OcrBlock[], min = MIN_WORD_CONFIDENCE): ConfidentText {
  let droppedLines = 0;
  const paragraphs: string[] = [];
  for (const block of blocks) {
    for (const paragraph of block.paragraphs) {
      const kept: string[] = [];
      for (const line of paragraph.lines) {
        const words = line.words.filter((w) => w.text.trim() !== '');
        if (words.length === 0) continue;
        if (words.every((w) => w.confidence >= min)) kept.push(fixRomanNumerals(words.map((w) => w.text).join(' ')));
        else droppedLines += 1;
      }
      if (kept.length > 0) paragraphs.push(kept.join('\n'));
    }
  }
  return { text: paragraphs.join('\n\n'), droppedLines };
}

/**
 * OCR reads the Roman numeral I as "|" or a lowercase l, confidently: "left
 * Stage |, right Stage III" became a single Stage III, and "Stage Ill" a
 * single Stage I, where the typed text is left blank as ambiguous (benchmark
 * case st-bilateral). Only a numeral right after a stage or grade word is
 * touched, and only when the whole word is numeral-like.
 */
export function fixRomanNumerals(line: string): string {
  return line.replace(
    // Case-sensitive on purpose (l and I differ), so the word's cases are spelled out.
    /\b([Ss]tage|STAGE|[Gg]rade|GRADE|[Ee]stadio|ESTADIO|[Gg]rado|GRADO)(\s+)([|IlV]{1,4})(?=[ABCabc]?(?![A-Za-z]))/g,
    (_, word: string, space: string, numeral: string) => `${word}${space}${numeral.replace(/[|l]/g, 'I')}`,
  );
}

/**
 * Evens out lighting before recognition: each pixel is divided by the local
 * paper brightness (the image shrunk ~40x, which averages away the text, then
 * scaled back up smoothly). A phone photo is darker at one edge or under a
 * shadow, and tesseract's single threshold then turns the dark side into
 * speckle words that sink whole lines under the confidence rule.
 *
 * Measured (2026-10-13 benchmark, realistic phone photos): fields as typed
 * text 877 -> 1042 of 1143, still 0 wrong. Going further and whitening the
 * paper grain read more fields but made confident misreads ("Stage IIB" as
 * "Stage IB", age 58 as 56), so it is not done.
 */
export function flattenLighting(
  ctx: CanvasRenderingContext2D,
  makeCanvas: (w: number, h: number) => HTMLCanvasElement,
): void {
  const { width: w, height: h } = ctx.canvas;
  const sw = Math.max(1, Math.round(w / 40));
  const sh = Math.max(1, Math.round(h / 40));
  const small = makeCanvas(sw, sh);
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(ctx.canvas, 0, 0, sw, sh);
  const big = makeCanvas(w, h);
  const bctx = big.getContext('2d')!;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(small, 0, 0, w, h);
  const bg = bctx.getImageData(0, 0, w, h).data;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let p = 0; p < d.length; p += 4) {
    const gray = 0.299 * d[p]! + 0.587 * d[p + 1]! + 0.114 * d[p + 2]!;
    const paper = Math.max(1, 0.299 * bg[p]! + 0.587 * bg[p + 1]! + 0.114 * bg[p + 2]!);
    const v = Math.round(Math.min(1, gray / paper) * 255);
    d[p] = d[p + 1] = d[p + 2] = v;
    d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

const makeCanvas = (w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

/**
 * Photos from phones run to 12+ megapixels; recognition time grows with
 * pixels while accuracy stops improving well before that. This long side
 * keeps ordinary report text (~10pt on a letter page) around 30 px tall.
 */
export const MAX_LONG_SIDE = 3000;

/**
 * Decodes through the browser, not tesseract's own decoder: that applies the
 * photo's rotation (EXIF), reads iPhone HEIC photos where Safari can, and
 * lets a large photo be scaled down before recognition.
 */
async function toCanvas(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  flattenLighting(ctx, makeCanvas);
  return canvas;
}

export async function recognizeImage(file: File): Promise<ConfidentText> {
  return recognizeCanvases([await toCanvas(file)]);
}

/** One worker for all pages; pages are joined with a blank line. */
export async function recognizeCanvases(canvases: HTMLCanvasElement[]): Promise<ConfidentText> {
  // Dynamic import: tesseract.js is only fetched when someone picks a photo.
  const { createWorker, OEM } = await import('tesseract.js');
  const base = `${import.meta.env.BASE_URL}ocr/`;
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: base,
    gzip: true,
    // Load the worker script from our origin directly, not via a blob URL.
    workerBlobURL: false,
  });
  try {
    const pages: ConfidentText[] = [];
    for (const canvas of canvases) {
      const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
      pages.push(confidentText((data.blocks ?? []) as unknown as OcrBlock[]));
    }
    return {
      text: pages.map((p) => p.text).filter(Boolean).join('\n\n'),
      droppedLines: pages.reduce((sum, p) => sum + p.droppedLines, 0),
    };
  } finally {
    await worker.terminate();
  }
}
