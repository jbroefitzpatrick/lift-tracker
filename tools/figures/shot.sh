#!/bin/bash
# Screenshot a render page with headless Chrome.
#        kb.html#id:y200:phase turns the camera to any yaw (0 is the side, 90 the front, 270 behind); z zooms, cy moves the centre up in cm
# Usage: tools/figures/shot.sh NAME WIDTH HEIGHT 'PAGE.html?query#hash'   -> tools/figures/out/NAME.png
# Pages: kb.html?w=640&b=female#id:View:phase,...  (big poses; height about rows*484)
#        strip2.html?n=16#id:View,...               (frames of a rep, 8 per row; width 1420, height ids*2*152)
#        kl.html, fr2.html?w=280#id:View:a-b, gd.html
# Run node tools/figures/prep.mjs first. Set CHROME to the browser path if it is not found.
cd "$(dirname "$0")" || exit 1
mkdir -p out
dir=$(pwd -W 2>/dev/null || pwd)
C="$CHROME"
for c in google-chrome google-chrome-stable chromium chromium-browser "/c/Program Files/Google/Chrome/Application/chrome.exe"; do
  [ -n "$C" ] && break; command -v "$c" >/dev/null 2>&1 && C="$c"
done
[ -z "$C" ] && { echo "No Chrome found: set CHROME"; exit 1; }
prof="${TMPDIR:-/tmp}/fig-shot-prof"; rm -rf "$prof"  # a fresh profile, so a cached old fig-bundle.js is never shown
"$C" --headless=new --no-sandbox --disable-gpu --user-data-dir="$prof" --no-first-run --hide-scrollbars \
  --window-size="$2,$3" --screenshot="$dir/out/$1.png" "file://$( [[ $dir == /* ]] || echo /)$dir/$4" 2>/dev/null
echo "out/$1.png"
