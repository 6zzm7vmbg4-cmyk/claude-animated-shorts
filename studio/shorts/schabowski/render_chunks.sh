#!/usr/bin/env bash
# 2K render of SchabowskiShort in 200-frame chunks; finished chunks are skipped, so a killed run just resumes.
cd "$(dirname "$0")/../.."
export REMOTION_TMP=$HOME/remotion-tmp TMPDIR=$HOME/remotion-tmp
CH=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell
TOTAL=2082
for ((a=0; a<TOTAL; a+=200)); do
  b=$((a+199)); [ $b -ge $TOTAL ] && b=$((TOTAL-1))
  out=out/schabowski/chunks/c_$(printf %04d $a).mp4
  [ -s "$out" ] && continue
  echo "chunk $a-$b $(date +%T)"
  npx remotion render src/index.ts SchabowskiShort "$out.tmp.mp4" --codec h264 --crf 16 --scale 1.3333333333333333 \
    --concurrency 4 --gl angle --browser-executable "$CH" --frames=$a-$b --timeout 300000 --log=error && mv "$out.tmp.mp4" "$out"
done
echo "all chunks done $(date +%T)"
