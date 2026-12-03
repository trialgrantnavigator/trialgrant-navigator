# Walkthrough video

The "Watch a short walkthrough" video on the search form, built from the real
site rather than screen-recorded. First made 2026-10-29.

## What it is

- 1080x1920 (upright, for phones), 30 fps, captions on every scene, music,
  optional voiceover (Connor's: `private/walkthrough-voiceover-v2.wav`, his
  2026-10-29 take with the opening line re-recorded and spliced in on
  2026-10-30; `data/voice-cuts.json` is for this file;
  script in `private/walkthrough-voiceover-script.md`).
- Recorded from local dev in WebKit (Safari's engine) at iPhone 15 size, one
  screenshot per frame, so scrolling and typing are smooth and every run is
  the same.
- Fictional profile, typed in plain words: "My wife is 52 ... stage 4 breast
  cancer ... ER positive, PR positive, HER2 negative, PIK3CA ... letrozole and
  palbociclib", Atlanta.
- The trial ranking, the doctor note and the Hope Lodge inquiry are **real AI
  answers**, made once (3 paid calls, Connor's OK, ~24k tokens) and replayed
  from `data/`. Travel programs are a snapshot of the live list. Local dev
  has no NCI key, so the trials come from ClinicalTrials.gov only; no caption
  says otherwise.

## Re-record (free)

```bash
npm run dev                                   # in another terminal
bash scripts/walkthrough/make.sh              # captions + music, ~10 min
VOICE=private/walkthrough-voiceover-v2.wav bash scripts/walkthrough/make.sh
```

First time on a new Mac: `npx playwright install webkit`.

Output: `scripts/walkthrough/work/walkthrough.mp4` and `poster.jpg`.

Scenes, captions and timing are in `record.mjs` (one block per scene). The
title and end cards are drawn in `compose.mjs`.

## Ship it

Videos and images are cached for 7 days (firebase.json). **Every new cut
needs a new file name**, or phones that watched the old one keep playing it:

1. Copy `work/walkthrough.mp4` to `public/walkthrough-YYYY-MM-DD.mp4` (add a
   letter for a second cut that day) and delete the previous one from
   `public/`. Do the same for the poster if it changed.
2. Change the two names in `src/App.tsx` (search for `walkthrough-`).
3. Preview channel first (`npx firebase hosting:channel:deploy <name>`),
   Connor checks on his phone, then `bash scripts/deploy.sh hosting`.

`public/*.mp4` is git-ignored: it deploys from the local folder. Keep a copy
in `private/`.

## Change the music

Live since 2026-10-30: "Inspiring Story" by NastelBom (Pixabay), chosen by
Connor. File and license note in `private/music/` (not committed):

```bash
VOICE=private/walkthrough-voiceover-v2.wav MUSIC=private/music/nastelbom-inspiring-story-606730.mp3 bash scripts/walkthrough/make.sh
```

Its Pixabay page says "Content ID Registered": posting the video to
YouTube, Facebook or Instagram may get an automatic claim for the
composer. No effect on our own site.


- Generated (default): `music.mjs`, an original piano-and-pad track, nothing
  to license.
- A licensed track: `MUSIC=path/to/track.m4a bash scripts/walkthrough/make.sh`.
  It loops or trims to length, fades, and ducks under the voice. Keep the
  license with the file.

## New voice recording

1. Record the script as one take (Voice Memos is fine), save it in `private/`.
2. `python3 scripts/walkthrough/voice.py <file> --pauses` lists the pauses.
   Pick the 10 that end parts 1-10 and put a time inside each in
   `data/voice-cuts.json`. A transcript with times helps: `brew install
   whisper-cpp`, download `ggml-base.en.bin` from
   huggingface.co/ggerganov/whisper.cpp, then
   `whisper-cli -m ggml-base.en.bin -f <16 kHz mono wav> -ojf` (runs on the
   Mac; nothing is uploaded).
3. Run make.sh with `VOICE=`. If a line is longer than its scene, the scene
   is held longer automatically.

To change one line only, re-record the whole script or splice the new line
into the take at the same place.

## New AI answers (paid; ask Connor first, with the count)

Needed only when the profile changes, or when a re-record stops with
"Sorted without AI" (the saved ranking no longer matches today's trial
pool):

1. Delete the answer file(s) in `data/`.
2. Run `make.sh` once: it stops early but saves the request in `work/`.
3. `npx tsx scripts/walkthrough/ai-calls.mts match` (and/or `clinician`,
   `grant`).
4. Run `make.sh` again.

`node scripts/walkthrough/grants-snapshot.mjs` refreshes the travel programs
(free). Its output, `data/grants.json`, is local-only (git-ignored).

## Files

| File | |
|---|---|
| `make.sh` | the whole pipeline |
| `record.mjs` | drives the site, writes `work/frames/` and `work/timeline.json` |
| `voice.py` | fits the voiceover; no voice with `none` |
| `music.mjs` | generated background music |
| `compose.mjs` | captions, phone frame, tap rings, title and end cards |
| `ai-calls.mts` | the paid calls; never overwrites a saved answer |
| `grants-snapshot.mjs` | travel-program snapshot |
| `data/` | saved AI answers, programs, voice cut points (committed) |
| `work/` | frames and temporary files (git-ignored) |
