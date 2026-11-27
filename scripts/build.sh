#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
REV=e257a09527062bfb986b6e5e0780839b6cbd5b71
SDK=emscripten/emsdk@sha256:460fff8f8ac87e11b16447fbd66538a686eafa0e4fb977aa0989ed19fe2079f7
mkdir -p .cache dist/engine dist/licenses
if [ ! -d .cache/doomgeneric ]; then
  git clone https://github.com/ozkl/doomgeneric.git .cache/doomgeneric
fi
if [ -d .cache/doomgeneric/.git ]; then
  git -C .cache/doomgeneric checkout --detach "$REV"
else
  test "$(cat .cache/doomgeneric/UPSTREAM_REVISION)" = "$REV"
fi
printf '%s\n' "$REV" > .cache/doomgeneric/UPSTREAM_REVISION
python3 scripts/patch.py
# Derive the upstream source list, replacing only its platform backend.
OBJECTS=$(sed -n 's/^SRC_DOOM = //p' .cache/doomgeneric/doomgeneric/Makefile)
SOURCES=''
for obj in $OBJECTS; do
  case "$obj" in
    doomgeneric_xlib.o) ;;
    *) SOURCES="$SOURCES /work/.cache/doomgeneric/doomgeneric/${obj%.o}.c" ;;
  esac
done
docker run --rm -v "$PWD:/work" -w /work "$SDK" emcc $SOURCES /work/src/engine/platform.c \
  -I/work/.cache/doomgeneric/doomgeneric -O3 -DNORMALUNIX -DLINUX -D_DEFAULT_SOURCE \
  -DDOOMGENERIC_RESX=320 -DDOOMGENERIC_RESY=200 --no-entry \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=worker -sALLOW_MEMORY_GROWTH=1 \
  -sINITIAL_MEMORY=33554432 -sSTACK_SIZE=1048576 -sFILESYSTEM=1 \
  '-sEXPORTED_FUNCTIONS=["_badge_start","_badge_tick","_badge_key","_badge_pixels","_badge_state"]' \
  '-sEXPORTED_RUNTIME_METHODS=["FS","HEAPU32"]' -o dist/engine/doom.js
cp src/doom-gif.js dist/doom-gif.js
cp src/engine/worker.js src/engine/render.js dist/engine/
cp assets/doom.gif dist/doom.gif
cp LICENSE dist/licenses/engine-GPL-2.0.txt
cp THIRD_PARTY_NOTICES.md dist/licenses/
printf '%s\n' "$REV" > dist/engine/UPSTREAM
# A separate corresponding-source archive accompanies every binary distribution.
tar -czf dist/engine-source.tar.gz --exclude=.git --exclude=build .cache/doomgeneric src scripts assets LICENSE THIRD_PARTY_NOTICES.md README.md
curl -fL https://raw.githubusercontent.com/emscripten-core/emscripten/4.0.20/LICENSE -o dist/licenses/emscripten.txt
printf 'Built static distribution. Supply dist/doom1.wad separately; see README.\n'
