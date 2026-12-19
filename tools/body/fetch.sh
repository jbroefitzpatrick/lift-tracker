#!/bin/bash
# Download the MakeHuman source assets (CC0) that build.mjs turns into the app's body file.
# Writes tools/body/src/ (git-ignored). Run once, before node tools/body/build.mjs.
cd "$(dirname "$0")" || exit 1
mkdir -p src && cd src || exit 1
R=https://raw.githubusercontent.com/makehumancommunity/makehuman/master
get() { [ -s "$2" ] || curl -sSfL -o "$2" "$R/$1" || { echo "Failed: $1"; exit 1; }; }
get LICENSE.ASSETS.md LICENSE.ASSETS.md
get makehuman/data/3dobjs/base.obj base.obj
get makehuman/data/rigs/default.mhskel default.mhskel
get makehuman/data/rigs/default_weights.mhw default_weights.mhw
T=makehuman/data/targets/macrodetails
for g in male female; do
  for e in african asian caucasian; do get "$T/$e-$g-young.target" "e-$e-$g.target"; done
  for m in averagemuscle maxmuscle; do for w in averageweight minweight; do
    get "$T/universal-$g-young-$m-$w.target" "u-$g-$m-$w.target"
  done; done
done
echo "tools/body/src ready"
