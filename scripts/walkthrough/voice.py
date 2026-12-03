"""Fits a voiceover to the recorded walkthrough.

  python3 voice.py none                 no voice: captions and music only
  python3 voice.py <recording>          fit the recording, using data/voice-cuts.json
  python3 voice.py <recording> --pauses list the pauses, to choose new cut points

The recording is one take of private/walkthrough-voiceover-script.md: 11 parts,
each read while its scene is on screen. data/voice-cuts.json holds the 10 times
(seconds into the recording) that split it into those parts, each inside a
pause. For a new take, run --pauses and pick the pause that ends each part;
an on-device transcript helps (README.md).

Each part is trimmed to its first and last real speech (blips under 0.15 s,
such as clicks and breaths, are ignored) and starts 0.35 s into its scene. A
scene is held longer, by repeating its last frame, when its line would run
past it; the end card is held until the last line has finished plus 3 s.

Writes work/clean.wav, work/voice-placed.wav, work/timeline-final.json and
work/lengths.json.
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, 'work')
DATA = os.path.join(HERE, 'data')
FPS = 30
LEAD, TAIL = 0.35, 0.55
NO_VOICE_TITLE_S, NO_VOICE_END_S = 3.6, 5.0
# Which caption scenes (0-9, in record.mjs order) each voice part is read over.
# Part 6 covers both the loading screen and the results.
SPAN = {0: ['title'], 1: [0], 2: [1], 3: [2], 4: [3], 5: [4, 5], 6: [6], 7: [7], 8: [8], 9: [9], 10: ['end']}


def caption_groups(timeline):
    groups = []
    for i, frame in enumerate(timeline):
        if not groups or groups[-1][2] != frame['caption']:
            groups.append([i, i + 1, frame['caption']])
        else:
            groups[-1][1] = i + 1
    return groups


def pauses(path):
    """Silences of 0.18 s or more, as (start, end) pairs."""
    log = subprocess.run(
        ['ffmpeg', '-hide_banner', '-i', path, '-af', 'highpass=f=80,silencedetect=noise=-36dB:d=0.18', '-f', 'null', '-'],
        capture_output=True, text=True,
    ).stderr
    marks = [float(v) for v in re.findall(r'silence_(?:start|end): ([0-9.]+)', log)]
    return list(zip(marks[0::2], marks[1::2]))


def duration(path):
    out = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path])
    return float(out.decode())


def speech_segments(path):
    total, segments, t0 = duration(path), [], 0.0
    for g0, g1 in pauses(path):
        if g0 - t0 >= 0.15:
            segments.append((t0, g0))
        t0 = g1
    if total - t0 >= 0.15:
        segments.append((t0, total))
    return segments, total


def main():
    os.makedirs(WORK, exist_ok=True)
    timeline = json.load(open(os.path.join(WORK, 'timeline.json')))
    arg = sys.argv[1] if len(sys.argv) > 1 else 'none'

    if arg == 'none':
        json.dump(timeline, open(os.path.join(WORK, 'timeline-final.json'), 'w'))
        total = NO_VOICE_TITLE_S + len(timeline) / FPS + NO_VOICE_END_S
        json.dump({'title_s': NO_VOICE_TITLE_S, 'end_s': NO_VOICE_END_S, 'total': total, 'voice': False},
                  open(os.path.join(WORK, 'lengths.json'), 'w'))
        print(f'no voice: {total:.1f} s')
        return

    if '--pauses' in sys.argv:
        segments, total = speech_segments(arg)
        for a, b in segments:
            print(f'speech {a:7.2f}-{b:7.2f}  ({b - a:5.2f} s)')
        print(f'total {total:.2f} s; pick 10 cut times, each inside the pause that ends a part')
        return

    # Light cleanup: rumble and hiss off, gentle de-ess and compression, -16 LUFS.
    clean = os.path.join(WORK, 'clean.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', arg, '-af',
                    'highpass=f=80,lowpass=f=14000,afftdn=nf=-40,deesser=i=0.3,'
                    'acompressor=threshold=0.1:ratio=2.5:attack=8:release=200:makeup=1.5,'
                    'loudnorm=I=-16:TP=-1.5:LRA=7', '-ac', '1', '-ar', '48000', clean], check=True)
    segments, total_rec = speech_segments(arg)
    cuts = json.load(open(os.path.join(DATA, 'voice-cuts.json')))
    assert len(cuts) == 10, 'voice-cuts.json needs 10 cut times (11 parts)'
    bounds = [0.0] + cuts + [total_rec]
    parts = []
    for i in range(11):
        inside = [s for s in segments if s[0] >= bounds[i] - 0.01 and s[1] <= bounds[i + 1] + 0.01]
        assert inside, f'part {i + 1} has no speech between {bounds[i]:.2f} and {bounds[i + 1]:.2f}: check the cuts'
        parts.append((max(0.0, inside[0][0] - 0.08), inside[-1][1] + 0.12))

    groups = caption_groups(timeline)
    assert len(groups) == 10, f'expected 10 caption scenes, found {len(groups)}'
    pad = {}
    for p, scenes in SPAN.items():
        if scenes in (['title'], ['end']):
            continue
        have = sum(groups[g][1] - groups[g][0] for g in scenes) / FPS
        need = LEAD + (parts[p][1] - parts[p][0]) + TAIL
        if need > have:
            pad[scenes[-1]] = round((need - have) * FPS)

    final = []
    for gi, (a, b, _) in enumerate(groups):
        final += timeline[a:b]
        last = {k: v for k, v in timeline[b - 1].items() if k != 'tap'}
        final += [last] * pad.get(gi, 0)
    json.dump(final, open(os.path.join(WORK, 'timeline-final.json'), 'w'))

    title_s = max(NO_VOICE_TITLE_S, 0.6 + (parts[0][1] - parts[0][0]) + TAIL)
    t, starts = title_s, {}
    for gi, (a, b, _) in enumerate(groups):
        starts[gi] = t
        t += (b - a + pad.get(gi, 0)) / FPS
    end_start = t
    end_s = LEAD + (parts[10][1] - parts[10][0]) + 3.0
    total = end_start + end_s

    filters = []
    for k, (p, scenes) in enumerate(SPAN.items()):
        a, b = parts[p]
        at = 0.6 if scenes == ['title'] else (end_start + LEAD if scenes == ['end'] else starts[scenes[0]] + LEAD)
        ms = int(at * 1000)
        filters.append(f'[0:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.04,'
                       f'afade=t=out:st={b - a - 0.08:.3f}:d=0.08,adelay={ms}|{ms}[p{k}]')
        print(f'part {p + 1:2d}  {b - a:5.2f} s  at {at:6.2f} s')
    filters.append(''.join(f'[p{k}]' for k in range(11)) + f'amix=inputs=11:normalize=0,apad=whole_dur={total:.3f}[v]')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', clean, '-filter_complex', ';'.join(filters),
                    '-map', '[v]', '-ac', '2', '-ar', '44100', os.path.join(WORK, 'voice-placed.wav')], check=True)
    json.dump({'title_s': title_s, 'end_s': end_s, 'total': total, 'voice': True},
              open(os.path.join(WORK, 'lengths.json'), 'w'))
    print(f'total {total:.1f} s; scenes held longer (frames): {pad or "none"}')


main()
