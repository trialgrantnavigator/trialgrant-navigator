// Builds the 1080x1920 video frames: caption on top, the phone screenshot below,
// tap rings, a title card at the start and an end card. Reads
// work/timeline-final.json (from voice.py) and work/lengths.json; writes
// work/out/*.jpg for make.sh to encode.
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const WORK = path.join(HERE, 'work') + '/';
const OUT = WORK + 'out/';
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
GlobalFonts.registerFromPath(path.join(ROOT, 'public/fonts/newsreader-500-latin.woff2'), 'Newsreader');
GlobalFonts.registerFromPath('/System/Library/Fonts/SFNS.ttf', 'SFNS'); // macOS system font
const W = 1080, H = 1920, FPS = 30;
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null; // e.g. 30,400: test frames only
const timeline = JSON.parse(fs.readFileSync(WORK + 'timeline-final.json', 'utf8'));
const lengths = JSON.parse(fs.readFileSync(WORK + 'lengths.json', 'utf8'));
const icon = await loadImage(fs.readFileSync(path.join(ROOT, 'public/icon.svg')));

// Phone geometry
const SW = 820, SH = Math.round(SW * 1977 / 1179), BZ = 16;
const PX = (W - SW) / 2, PY = 486;
const scale = SW / 393;

function bg(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2d1a6b'); g.addColorStop(1, '#4527a0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function wrap(ctx, text, maxW) {
  const words = text.split(' '); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  lines.push(line); return lines;
}
function caption(ctx, text, alpha) {
  if (!text || alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '600 58px SFNS';
  const lines = wrap(ctx, text, 900); const lh = 74; const cy = 290 - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, cy + i * lh));
  ctx.restore();
}
function brandTop(ctx) {
  ctx.save(); ctx.globalAlpha = 0.75; ctx.drawImage(icon, W / 2 - 150, 78, 40, 40);
  ctx.fillStyle = '#e4dbf8'; ctx.font = '600 30px SFNS'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText('TrialGrant Navigator', W / 2 - 98, 99); ctx.restore();
}
async function phone(ctx, shotPath, tapInfo) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
  ctx.fillStyle = '#0e0a1c'; rr(ctx, PX - BZ, PY - BZ, SW + 2 * BZ, SH + 2 * BZ, 78); ctx.fill();
  ctx.restore();
  ctx.save(); rr(ctx, PX, PY, SW, SH, 64); ctx.clip();
  ctx.drawImage(await img(shotPath), PX, PY, SW, SH);
  if (tapInfo) {
    const x = PX + tapInfo.x * scale, y = PY + tapInfo.y * scale, t = tapInfo.t;
    const r = 34 + 26 * t, a = t < 0.6 ? 0.55 : 0.55 * (1 - (t - 0.6) / 0.4);
    ctx.fillStyle = `rgba(69,39,160,${a * 0.55})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = `rgba(255,255,255,${a + 0.2})`; ctx.stroke();
  }
  ctx.restore();
}
const cache = new Map();
async function img(p) { if (!cache.has(p)) { if (cache.size > 6) cache.delete(cache.keys().next().value); cache.set(p, await loadImage(fs.readFileSync(p))); } return cache.get(p); }

function titleCard(ctx, a) {
  ctx.save(); ctx.globalAlpha = a; bg(ctx);
  ctx.drawImage(icon, W / 2 - 70, 640, 140, 140);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '500 96px Newsreader'; ctx.fillText('TrialGrant Navigator', W / 2, 900);
  ctx.font = '400 46px SFNS'; ctx.fillStyle = '#e4dbf8';
  ['Find cancer trials worth asking about,', 'and help getting there.'].forEach((l, i) => ctx.fillText(l, W / 2, 1010 + i * 62));
  ctx.font = '600 34px SFNS'; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = a * 0.7;
  ctx.fillText('A quick walkthrough', W / 2, 1240);
  ctx.restore();
}
function endCard(ctx, a) {
  ctx.save(); ctx.globalAlpha = a; bg(ctx);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '500 84px Newsreader';
  ['Bring what you find', 'to your oncologist.'].forEach((l, i) => ctx.fillText(l, W / 2, 760 + i * 100));
  ctx.drawImage(icon, W / 2 - 50, 1010, 100, 100);
  ctx.font = '600 52px SFNS'; ctx.fillText('trialgrantnavigator.org', W / 2, 1190);
  ctx.font = '400 36px SFNS'; ctx.fillStyle = '#e4dbf8';
  ctx.fillText('Free · No account · Not medical advice', W / 2, 1270);
  ctx.restore();
}

// Sequence: title (2.5s) -> crossfade -> timeline -> crossfade -> end (4s)
const TITLE = Math.round(lengths.title_s * FPS), END = Math.round(lengths.end_s * FPS), XF = 15;
const total = TITLE + timeline.length + END;
let capPrev = null, capSince = 0, capOld = null;
const caps = timeline.map(f => f.caption);
const canvas = createCanvas(W, H); const ctx = canvas.getContext('2d');
for (let i = 0; i < total; i++) {
  if (only && !only.includes(i)) { continue; }
  const ti = i - TITLE;
  ctx.globalAlpha = 1;
  if (ti < 0) { titleCard(ctx, 1); }
  else if (ti >= timeline.length) {
    const f = timeline[timeline.length - 1];
    bg(ctx); brandTop(ctx); await phone(ctx, WORK + 'frames/' + f.shot); caption(ctx, f.caption, 1);
    endCard(ctx, Math.min(1, (ti - timeline.length + 1) / XF));
  } else {
    const f = timeline[ti];
    bg(ctx); brandTop(ctx); await phone(ctx, WORK + 'frames/' + f.shot, f.tap);
    // caption crossfade: find when this caption started
    let start = ti; while (start > 0 && caps[start - 1] === f.caption) start--;
    const since = ti - start; const prev = start > 0 ? caps[start - 1] : null;
    if (since < 8 && prev) caption(ctx, prev, 1 - since / 8);
    caption(ctx, f.caption, since < 8 && prev ? 0 : Math.min(1, (since - (prev ? 8 : 0)) / 10 + (prev ? 0 : 1)));
    if (ti < XF) titleCard(ctx, 1 - (ti + 1) / XF);
  }
  fs.writeFileSync(OUT + `o${String(i).padStart(5, '0')}.jpg`, await canvas.encode('jpeg', 90));
}
console.log('frames', total, 'seconds', (total / FPS).toFixed(1));
