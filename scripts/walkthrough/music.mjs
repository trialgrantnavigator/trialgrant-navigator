// Original background music, synthesized from scratch (no samples, no licensing):
// soft piano arpeggios over a warm pad, C major, 68 bpm, with a simple reverb.
// Usage: node music.mjs <seconds> (writes work/music.wav). make.sh uses a
// licensed track instead when MUSIC=<file> is set; see README.md.
import fs from 'node:fs';
const DUR = Number(process.argv[2] || 82), SR = 44100, N = Math.ceil(DUR * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const BEAT = 60 / 68, BAR = BEAT * 4;
const CHORDS = [
  { bass: 41, pad: [53, 57, 60, 64], arp: [65, 69, 72, 76, 72, 69] }, // Fmaj7
  { bass: 40, pad: [52, 55, 60, 64], arp: [64, 67, 72, 76, 72, 67] }, // C/E
  { bass: 45, pad: [57, 60, 64, 67], arp: [69, 72, 76, 79, 76, 72] }, // Am7
  { bass: 43, pad: [55, 59, 62, 67], arp: [67, 71, 74, 79, 74, 71] }, // G
];
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function note(t0, m, len, amp, pan, kind) {
  const f = hz(m), s0 = Math.floor(t0 * SR), n = Math.min(N - s0, Math.floor((len + (kind === 'piano' ? 3 : 2.5)) * SR));
  const gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const t = i / SR; let v, env;
    if (kind === 'piano') {
      env = Math.min(1, t / 0.006) * Math.exp(-t / 1.1) * (t > len ? Math.exp(-(t - len) / 0.35) : 1);
      v = Math.sin(2 * Math.PI * f * t) + 0.35 * Math.exp(-t / 0.4) * Math.sin(4 * Math.PI * f * t) + 0.12 * Math.exp(-t / 0.25) * Math.sin(6 * Math.PI * f * t);
    } else if (kind === 'pad') {
      env = Math.min(1, t / 1.6) * (t > len ? Math.exp(-(t - len) / 0.9) : 1);
      v = Math.sin(2 * Math.PI * f * 1.0015 * t) + Math.sin(2 * Math.PI * f * 0.9985 * t + 1) + 0.25 * Math.sin(4 * Math.PI * f * t);
      v *= 0.5 * (1 + 0.15 * Math.sin(2 * Math.PI * 0.2 * t));
    } else {
      env = Math.min(1, t / 0.08) * Math.exp(-t / 2.5) * (t > len ? Math.exp(-(t - len) / 0.5) : 1);
      v = Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(4 * Math.PI * f * t);
    }
    const x = v * env * amp; L[s0 + i] += x * gl; R[s0 + i] += x * gr;
  }
}
const bars = Math.ceil(DUR / BAR);
for (let b = 0; b < bars; b++) {
  const c = CHORDS[b % 4], t = b * BAR, last = b >= bars - 2;
  for (const m of c.pad) note(t, m, BAR, 0.035, 0.3 + 0.4 * rnd(), 'pad');
  if (b >= 1) note(t, c.bass - 12 + 12, BAR, 0.08, 0.5, 'bass');
  if (b >= 2 && !last) {
    const steps = [0, 1, 1.5, 2, 3, 3.5];
    steps.forEach((s, i) => note(t + s * BEAT + rnd() * 0.012, c.arp[i], BEAT * 1.2, 0.06 * (0.8 + 0.3 * rnd()) * (i === 0 ? 1.15 : 1), 0.25 + 0.5 * (i / 5), 'piano'));
  } else if (last) note(t, c.arp[0], BAR, 0.06, 0.5, 'piano');
}
// Reverb: 4 combs + 2 allpasses per channel (Schroeder), mixed 30%.
function reverb(x, off) {
  const out = new Float32Array(N);
  for (const [d, g] of [[1557, .84], [1617, .83], [1491, .85], [1422, .84]]) {
    const D = d + off, buf = new Float32Array(D); let k = 0, lp = 0;
    for (let i = 0; i < N; i++) { const y = buf[k]; lp = y * 0.6 + lp * 0.4; buf[k] = x[i] + lp * g; k = (k + 1) % D; out[i] += y * 0.25; }
  }
  for (const d of [556 + off, 225 + off]) {
    const buf = new Float32Array(d); let k = 0;
    for (let i = 0; i < N; i++) { const b = buf[k]; const y = -out[i] + b; buf[k] = out[i] + b * 0.5; k = (k + 1) % d; out[i] = y; }
  }
  return out;
}
const rl = reverb(L, 0), rr = reverb(R, 23);
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR, fade = Math.min(1, t / 2.5) * Math.min(1, (DUR - t) / 4);
  L[i] = (L[i] * 0.75 + rl[i] * 0.45) * fade; R[i] = (R[i] * 0.75 + rr[i] * 0.45) * fade;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
const g = 0.7 / peak;
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767), 46 + i * 4); }
fs.writeFileSync(new URL('./work/music.wav', import.meta.url), buf);
console.log('wrote music.wav', DUR, 's, bars', bars);
