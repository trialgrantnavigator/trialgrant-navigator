/**
 * Client-side text extraction from a dropped report file. Design doc §4.
 *
 * The privacy claim is the whole premise of this app, so this module holds to
 * the same rule the paste path does: the file is read in the browser and never
 * transmitted. There is no upload endpoint, no object storage, no multipart
 * request — `File` goes in, a string comes out, and it is handed straight to
 * `scrubReport` exactly as pasted text would be.
 *
 * PDF parsing is loaded on demand. pdfjs is large relative to the rest of the
 * bundle (already flagged at build time), and most sessions never drop a file,
 * so paying for it up front would tax every patient for a feature some use.
 */

export type FileReadFailure =
  /** Not a type we can read. */
  | 'unsupported_type'
  /** The file parsed but produced no usable text. */
  | 'no_text_found'
  /** The file is implausibly large for a pathology report. */
  | 'too_large'
  /** Parsing threw. Corrupt file, or a PDF we cannot read. */
  | 'parse_failed';

export type FileReadOutcome =
  | {
      ok: true;
      text: string;
      pages?: number;
      /** Set when the text came from a photo or scan (ocr.ts): lines left
       *  out because they could not be read with confidence. */
      unclearLines?: number;
    }
  | { ok: false; reason: FileReadFailure };

/**
 * 20 MB. Pathology reports run to a few hundred KB; anything past this is a
 * scan-heavy document that will not carry extractable text anyway, and reading
 * it would lock up the tab.
 */
const MAX_BYTES = 20 * 1024 * 1024;

/**
 * A scanned PDF yields a handful of stray characters rather than nothing, so an
 * emptiness check has to be fuzzy. Below this, treat it as image-only and say
 * so, instead of handing the extractor a fragment and reporting a format it
 * could not recognise.
 */
const MIN_USEFUL_CHARS = 40;

/** Scanned PDFs: pages read by OCR, at most. */
const MAX_SCANNED_PAGES = 5;

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function isPlainText(file: File): boolean {
  return file.type.startsWith('text/') || /\.(txt|text|md|rtf)$/i.test(file.name);
}

/** HEIC is listed so iPhone photos are tried; the browser decodes it where it can. */
function isImage(file: File): boolean {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name);
}

export function isSupportedReportFile(file: File): boolean {
  return isPdf(file) || isPlainText(file) || isImage(file);
}

async function readImage(file: File): Promise<FileReadOutcome> {
  const { recognizeImage } = await import('./ocr');
  const { text, droppedLines } = await recognizeImage(file);
  if (text.trim().length < MIN_USEFUL_CHARS) return { ok: false, reason: 'no_text_found' };
  return { ok: true, text: text.trim(), unclearLines: droppedLines };
}

async function readPdf(file: File): Promise<FileReadOutcome> {
  // Dynamic import: keeps pdfjs out of the initial bundle entirely.
  const pdfjs = await import('pdfjs-dist');

  // v6 ships ESM with the worker as a separate module. Resolving it through
  // `import.meta.url` lets Vite fingerprint and serve it from our own origin,
  // which matters here: a CDN worker would be a third-party request on the one
  // page whose promise is that nothing leaves the device.
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url,
  ).toString();

  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;

  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();

    // Rebuild real lines from pdfjs's own `hasEOL` flag rather than joining
    // every item with a space.
    //
    // This is load-bearing for privacy, not cosmetics. Every identifier pattern
    // in `redaction/index.ts` anchors on `(?:^|\n|\s{2,})`, and the format
    // check anchors on `(?:^|\n)`. Flattening a report to one line removes the
    // only boundary those have to match against, so `scrubReport` silently
    // stops redacting: an earlier version of this function did exactly that and
    // left an MRN, a date of birth and a patient name in the *scrubbed* output.
    let line = '';
    const lines: string[] = [];
    for (const item of content.items) {
      if (typeof item !== 'object' || item === null || !('str' in item)) continue;
      line += String(item.str);
      if ('hasEOL' in item && item.hasEOL) {
        lines.push(line.trimEnd());
        line = '';
      }
    }
    if (line.trim().length > 0) lines.push(line.trimEnd());

    pages.push(lines.join('\n'));
  }

  // Page breaks become blank lines. Runs of spaces are preserved deliberately:
  // two-column headers (`PATIENT NAME: …    FACILITY: …`) rely on the `\s{2,}`
  // boundary to keep the second field from being swallowed by the first.
  const text = pages.join('\n\n').replace(/[ \t]*\n/g, '\n').trim();

  if (text.length >= MIN_USEFUL_CHARS) return { ok: true, text, pages: doc.numPages };

  // No text layer: a scanned PDF, each page a picture. Render the pages and
  // read them as photos are read. Pathology reports run one to a few pages;
  // the cap keeps a long scanned record from tying up the phone for minutes.
  const { recognizeCanvases, MAX_LONG_SIDE } = await import('./ocr');
  const canvases: HTMLCanvasElement[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, MAX_SCANNED_PAGES); n += 1) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: MAX_LONG_SIDE / Math.max(base.width, base.height) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    canvases.push(canvas);
  }
  const ocr = await recognizeCanvases(canvases);
  if (ocr.text.trim().length < MIN_USEFUL_CHARS) return { ok: false, reason: 'no_text_found' };
  return { ok: true, text: ocr.text.trim(), pages: doc.numPages, unclearLines: ocr.droppedLines };
}

export async function readReportFile(file: File): Promise<FileReadOutcome> {
  if (file.size > MAX_BYTES) return { ok: false, reason: 'too_large' };
  if (!isSupportedReportFile(file)) return { ok: false, reason: 'unsupported_type' };

  try {
    if (isPdf(file)) return await readPdf(file);
    if (isImage(file)) return await readImage(file);

    const text = (await file.text()).trim();
    if (text.length < MIN_USEFUL_CHARS) return { ok: false, reason: 'no_text_found' };
    return { ok: true, text };
  } catch {
    return { ok: false, reason: 'parse_failed' };
  }
}
