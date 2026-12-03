#!/usr/bin/env bash
# Builds the walkthrough video end to end. See README.md.
#
#   bash scripts/walkthrough/make.sh                 captions + music
#   VOICE=private/walkthrough-voiceover-v2.wav bash scripts/walkthrough/make.sh
#   MUSIC=path/to/track.m4a  (optional) a licensed track instead of the generated one
#
# Needs `npm run dev` running (port 5173). Free: replays the saved AI answers.
# Output: scripts/walkthrough/work/walkthrough.mp4 (about 10 minutes).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/scripts/walkthrough"
WORK="$HERE/work"
mkdir -p "$WORK"
VOICE="${VOICE:+$(cd "$ROOT" && realpath "$VOICE")}"
MUSIC="${MUSIC:+$(cd "$ROOT" && realpath "$MUSIC")}"

curl -sf -o /dev/null http://localhost:5173/ || { echo "Start the dev server first (npm run dev)."; exit 1; }

echo "1/5 record"
node "$HERE/record.mjs"

echo "2/5 voice"
python3 "$HERE/voice.py" "${VOICE:-none}"
TOTAL=$(python3 -c "import json;print(round(json.load(open('$WORK/lengths.json'))['total'],3))")

echo "3/5 music"
if [ -n "$MUSIC" ]; then
  ffmpeg -v error -y -stream_loop -1 -i "$MUSIC" -t "$TOTAL" \
    -af "afade=t=in:d=2.5,afade=t=out:st=$(python3 -c "print($TOTAL-4)"):d=4" -ar 44100 -ac 2 "$WORK/music.wav"
else
  node "$HERE/music.mjs" "$TOTAL"
fi
if [ -n "$VOICE" ]; then
  # Music sits under the voice and ducks further while it speaks.
  ffmpeg -v error -y -i "$WORK/music.wav" -af loudnorm=I=-21:TP=-2 -ar 44100 "$WORK/music-bed.wav"
  ffmpeg -v error -y -i "$WORK/music-bed.wav" -i "$WORK/voice-placed.wav" -filter_complex \
    "[1:a]asplit=2[sc][vo];[0:a][sc]sidechaincompress=threshold=0.02:ratio=6:attack=30:release=600:makeup=1[duck];[duck][vo]amix=inputs=2:normalize=0,alimiter=limit=0.89,loudnorm=I=-16:TP=-1.5:LRA=11" \
    -ar 44100 "$WORK/mix.wav"
else
  ffmpeg -v error -y -i "$WORK/music.wav" -af loudnorm=I=-16:TP=-1.5 -ar 44100 "$WORK/mix.wav"
fi

echo "4/5 frames"
node "$HERE/compose.mjs"

echo "5/5 encode"
ffmpeg -v error -y -framerate 30 -i "$WORK/out/o%05d.jpg" -i "$WORK/mix.wav" \
  -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart \
  "$WORK/walkthrough.mp4"
ffmpeg -v error -y -i "$WORK/out/o00040.jpg" -q:v 4 "$WORK/poster.jpg"
ffprobe -v error -show_entries format=duration,size -of default=nw=1 "$WORK/walkthrough.mp4"
echo "Done: $WORK/walkthrough.mp4 (and poster.jpg). To ship, see README.md: copy under a NEW dated name."
