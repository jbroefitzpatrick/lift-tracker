#!/bin/bash
# Screenshot a body render page: tools/body/shot.sh NAME WIDTH HEIGHT 'render.html?...#...'
# Starts the static server if it isn't running. Writes tools/figures/out/NAME.png.
cd "$(dirname "$0")" || exit 1
out="$(cd ../figures && mkdir -p out && cd out && (pwd -W 2>/dev/null || pwd))"
curl -s -o /dev/null http://localhost:8765/tools/body/render.html || { node serve.mjs >/dev/null 2>&1 & sleep 1; }
C="$CHROME"
for c in google-chrome google-chrome-stable chromium chromium-browser "/c/Program Files/Google/Chrome/Application/chrome.exe"; do
  [ -n "$C" ] && break; command -v "$c" >/dev/null 2>&1 && C="$c"
done
"$C" --headless=new --no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader --user-data-dir="${TMPDIR:-/tmp}/body-shot-prof" \
  --no-first-run --hide-scrollbars --virtual-time-budget=15000 --window-size="$2,$3" --screenshot="$out/$1.png" "http://localhost:8765/tools/body/$4" 2>/dev/null
echo "tools/figures/out/$1.png"
