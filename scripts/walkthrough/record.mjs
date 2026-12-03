// Records the walkthrough as a list of 30 fps output frames, each pointing at a
// real WebKit screenshot of the local dev site at iPhone 15 size. Nothing is
// screen-recorded in real time: every scroll step and typed character is its
// own screenshot, so motion is smooth and the run is repeatable.
//
// The AI ranking, both drafted messages and the travel-program list are
// replayed from real answers saved in data/ (see README.md), so a re-record
// makes no paid calls. Needs `npm run dev` on port 5173.
//
// Output: work/frames/*.jpg and work/timeline.json ({ shot, caption, tap? }
// per frame), read by compose.mjs.
import { webkit, devices } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(HERE, 'data');
const WORK = path.join(HERE, 'work');
const FRAMES = path.join(WORK, 'frames');
const SITE = 'http://localhost:5173';
fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });
const FPS = 30;

// The fictional profile, typed the way a family member would. Worded so every
// field is read correctly (2026-10-29: "ER and PR positive" left ER blank).
const TEXT =
  'My wife is 52. She has stage 4 breast cancer that spread to her liver. ER positive, PR positive, HER2 negative, PIK3CA mutation. She took letrozole and palbociclib for 2 years, then it grew.';
const CITY = 'Atlanta, GA';

const saved = (name) => {
  const file = path.join(DATA, name);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
};
const MATCH = saved('match-response.json');
// grants.json is local-only (git-ignored); make it with grants-snapshot.mjs.
const GRANTS = saved('grants.json');

const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 15'], locale: 'en-US', timezoneId: 'America/New_York' });
const p = await ctx.newPage();

// Only our own /api/ routes: ClinicalTrials.gov's /api/v2 must stay live.
let releaseMatch;
const matchGate = new Promise((r) => (releaseMatch = r));
await p.route(`${SITE}/api/**`, async (r) => {
  const u = r.request().url();
  if (u.endsWith('/api/match')) {
    // The request is saved every run, so a new AI answer can be made from it
    // with match-call.mts when the profile or the pool changes.
    fs.writeFileSync(path.join(WORK, 'match-body.json'), r.request().postData() ?? '');
    await matchGate;
    if (!MATCH) return r.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"upstream_failure"}' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: MATCH });
  }
  if (u.endsWith('/api/grants/search')) {
    if (!GRANTS) return r.fulfill({ status: 503, body: '' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: GRANTS });
  }
  if (u.endsWith('/api/draft')) {
    const body = JSON.parse(r.request().postData() ?? '{}');
    fs.writeFileSync(path.join(WORK, `draft-${body.kind}-body.json`), JSON.stringify(body));
    const answer = saved(`draft-${body.kind}-response.json`);
    await new Promise((res) => setTimeout(res, 1200)); // let the spinner show
    if (answer) return r.fulfill({ status: 200, contentType: 'application/json', body: answer });
    console.log('No saved draft for', body.kind, '- run draft-call.mts (paid) first');
    return r.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"upstream_failure"}' });
  }
  // Local dev has no NCI key; the recording shows ClinicalTrials.gov only.
  if (u.endsWith('/api/nci/search')) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"trials":[]}' });
  return r.fulfill({ status: 204, body: '' }); // metrics, client errors: never sent anywhere
});
await p.goto(`${SITE}/`, { waitUntil: 'load' });
await p.addStyleTag({ content: 'html{scroll-behavior:auto!important} *{caret-color:transparent!important}' });
await p.waitForTimeout(2500);

const timeline = [];
let caption = '';
let n = 0;
const snap = async () => {
  const f = `s${String(n++).padStart(4, '0')}.jpg`;
  await p.screenshot({ path: path.join(FRAMES, f), type: 'jpeg', quality: 92 });
  return f;
};
const push = (shot, count, extra = {}) => { for (let i = 0; i < count; i++) timeline.push({ shot, caption, ...extra }); };
const hold = async (sec) => push(await snap(), Math.round(sec * FPS));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const scrollY = () => p.evaluate(() => window.scrollY);
async function scrollTo(y, sec) {
  const y0 = await scrollY();
  const steps = Math.round(sec * FPS);
  const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  y = Math.max(0, Math.min(max, y));
  for (let i = 1; i <= steps; i++) {
    await p.evaluate((v) => window.scrollTo(0, v), Math.round(y0 + (y - y0) * ease(i / steps)));
    push(await snap(), 1);
  }
}
async function scrollToEl(loc, top = 110, sec = 1.2) {
  const bb = await loc.boundingBox();
  await scrollTo((await scrollY()) + bb.y - top, sec);
}
// A tap ring drawn by compose.mjs, then the real click.
async function tap(loc) {
  const bb = await loc.boundingBox();
  const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
  const shot = await snap();
  const k = 16;
  for (let i = 0; i < k; i++) timeline.push({ shot, caption, tap: { x, y, t: i / (k - 1) } });
  await loc.click();
}
async function showDraft() {
  for (let i = 0; i < 30; i++) { push(await snap(), 2); if (await p.locator('.modal textarea').count()) break; }
  await p.waitForTimeout(300);
  await hold(3.4);
  if (await p.locator('.modal textarea').count()) {
    await p.locator('.modal textarea').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  }
}

// 1. Home
caption = 'A free way to find cancer trials, and help getting there.';
await hold(3.6);
await tap(p.getByRole('button', { name: 'Start a free search' }).or(p.getByRole('link', { name: 'Start a free search' })).first());
await p.evaluate(() => window.scrollTo(0, 0));
const ta = p.locator('textarea').first();
await scrollToEl(ta, 150, 2.0);

// 2. Typing
caption = 'Describe the situation in your own words, or add a report.';
await hold(1.4);
await ta.focus();
for (let i = 1; i <= TEXT.length; i += 1) { await ta.fill(TEXT.slice(0, i)); push(await snap(), 1); }
await ta.fill(TEXT);
await scrollToEl(ta, 190, 0.8);
await hold(2.4);
const extract = p.getByRole('button', { name: 'De-identify & extract' });
await scrollToEl(extract, 380, 1.0);
await tap(extract);
await p.waitForTimeout(1200);

// 3. Fields
caption = 'It fills in the form on your phone. Your text is never uploaded.';
await hold(1.8);
await scrollToEl(p.locator('#ct'), 140, 1.8);
await hold(2.4);
await scrollToEl(p.locator('#stage'), 120, 2.0);
await hold(2.8);

// 4. City, disclaimer, search
caption = 'Add your city, read the disclaimer, then check the box and search.';
const loc = p.locator('#loc');
await scrollToEl(loc, 220, 1.6);
await tap(loc);
for (const ch of CITY) { await loc.pressSequentially(ch); push(await snap(), 3); }
await p.keyboard.press('Escape').catch(() => {});
await loc.blur();
await hold(1.0);
const cb = p.locator('input[type=checkbox]').first();
await scrollToEl(cb, 200, 1.8);
await hold(2.6); // time to read the disclaimer, not just tick it
await tap(cb);
await hold(1.2);
const find = p.getByRole('button', { name: /Find trials/ });
await scrollToEl(find, 420, 1.0);
await tap(find);

// 5. Loading: real progress, the AI answer held back until ~3.7 s are shown
caption = 'It searches live trial registries, then AI ranks the best fits.';
for (let i = 0; i < 55; i++) push(await snap(), 2);
releaseMatch();
for (let i = 0; i < 60; i++) {
  push(await snap(), 2);
  if ((await p.getByText('worth asking about', { exact: false }).count()) && (await p.locator('[role=tab]').count())) break;
}
await p.waitForTimeout(800);
if (await p.getByText('Sorted without AI', { exact: false }).count()) {
  throw new Error('Results fell back to "Sorted without AI": the saved AI answer no longer fits this pool. See README.md.');
}
await p.evaluate(() => window.scrollTo(0, 0));

// 6. Results
caption = 'Each trial is checked for cancer type, biomarkers and stage.';
await hold(3.2);
await scrollToEl(p.getByText('Best matches for your profile'), 110, 1.8);
await hold(2.4);

// 7. A trial's details
caption = 'See why a trial fits, and where its nearest site is.';
const card1 = p.getByRole('button', { name: 'Details' }).first();
await scrollToEl(card1, 470, 0.9);
await tap(card1);
await p.waitForTimeout(700);
await hold(1.0);
await scrollToEl(p.getByText('Why this appeared').first(), 300, 1.8);
await hold(4.6);
await scrollTo((await scrollY()) + 200, 1.8);
await hold(2.4);

// 8. Note to the doctor
caption = 'Draft a note about the trial to bring to your doctor.';
const askDoc = p.getByRole('button', { name: 'Draft a note to my doctor' }).first();
await scrollToEl(askDoc, 420, 1.2);
await tap(askDoc);
await showDraft();
await hold(3.4);
await tap(p.locator('.modal .x').first());
await p.waitForTimeout(400);

// 9. Travel and cost help
caption = 'Then find programs that help pay for travel and lodging.';
const tab = p.locator('[role=tab]').nth(1);
await scrollToEl(tab, 150, 2.0);
await tap(tab);
await p.waitForTimeout(700);
await hold(2.8);
await scrollTo((await scrollY()) + 380, 2.2);
await hold(3.2);

// 10. Inquiry to a program
caption = 'Draft an inquiry to a program, ready for you to send.';
const inquiry = p.getByRole('button', { name: 'Draft an inquiry' }).first();
await scrollToEl(inquiry, 420, 1.2);
await tap(inquiry);
await showDraft();
await hold(3.6);

fs.writeFileSync(path.join(WORK, 'timeline.json'), JSON.stringify(timeline));
console.log('recorded', timeline.length, 'frames,', (timeline.length / FPS).toFixed(1), 's,', n, 'screenshots');
await browser.close();
