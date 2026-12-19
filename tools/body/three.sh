#!/bin/bash
# Bundle the parts of three.js the figures use (three-entry.js) into js/vendor/three.js, minified.
# Pin the version here; the bundle is committed, so this only runs on an upgrade.
cd "$(dirname "$0")" || exit 1
V=0.187.0
T="${TMPDIR:-/tmp}/three-build"
mkdir -p "$T" && cd "$T" || exit 1
[ -d node_modules/three ] || npm i --silent --no-save "three@$V" esbuild >/dev/null || exit 1
cp "$OLDPWD/three-entry.js" entry.js
npx --no-install esbuild entry.js --bundle --format=esm --minify --legal-comments=none \
  --banner:js="/* three.js r${V#0.} (MIT, https://threejs.org), parts used by the figures. Built by tools/body/three.sh */" \
  --outfile="$OLDPWD/../../js/vendor/three.js" && ls -la "$OLDPWD/../../js/vendor/three.js"
