#!/usr/bin/env bash
# Готовит папку с игрой для APK: index.html + assets, three.js кладём внутрь (игра работает без интернета).
#   friends — всё как на сайте (музыка, записи гудков, звуки пульта) — только для своих
#   store   — для RuStore: без чужой музыки/записей и без моделей с некоммерческой лицензией
set -euo pipefail
V="$1"; D="$2"
rm -rf "$D"; mkdir -p "$D/lib"
cp index.html manifest.webmanifest "$D/"
cp -r assets "$D/assets"
curl -fsSL https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js -o "$D/lib/three.min.js"
curl -fsSL https://unpkg.com/three@0.128.0/examples/js/loaders/GLTFLoader.js -o "$D/lib/GLTFLoader.js"
sed -i 's#https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js#lib/three.min.js#; s#https://unpkg.com/three@0.128.0/examples/js/loaders/GLTFLoader.js#lib/GLTFLoader.js#' "$D/index.html"
grep -q 'lib/three.min.js' "$D/index.html"; grep -q 'lib/GLTFLoader.js' "$D/index.html"
# шрифты Google — тоже внутрь APK (игра без интернета)
UA="Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36"
if curl -fsSL -A "$UA" "https://fonts.googleapis.com/css2?family=Russo+One&family=Rubik:wght@500;700;900&display=swap" -o "$D/lib/fonts.css"; then
  mkdir -p "$D/lib/fonts"; n=0
  for u in $(grep -o 'https://fonts.gstatic.com/[^)]*' "$D/lib/fonts.css" | sort -u); do n=$((n+1)); curl -fsSL "$u" -o "$D/lib/fonts/f$n.woff2" && sed -i "s#$u#fonts/f$n.woff2#g" "$D/lib/fonts.css"; done
  sed -i 's#https://fonts.googleapis.com/css2?family=Russo+One&amp;family=Rubik:wght@500;700;900&amp;display=swap#lib/fonts.css#' "$D/index.html"
fi
if [ "$V" = "store" ]; then
  sed -i 's/^const PAID_BUILD = false;/const PAID_BUILD = true;/; s/^const IS_ARTIFACT = false;/const IS_ARTIFACT = true;/' "$D/index.html"
  grep -q '^const PAID_BUILD = true;' "$D/index.html"; grep -q '^const IS_ARTIFACT = true;' "$D/index.html"
  rm -rf "$D/assets/music" "$D/assets/sgu" "$D/assets/cars/camry70.glb" "$D/assets/cars/changan.glb"
fi
if grep -q 'https://' "$D/index.html"; then echo "ВНИМАНИЕ: в index.html остались внешние ссылки:"; grep -o 'https://[^"'"'"' )]*' "$D/index.html" | sort -u | head; fi
du -sh "$D"
