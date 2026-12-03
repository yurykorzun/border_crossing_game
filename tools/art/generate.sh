#!/bin/zsh
# Makes a picture in public/art/ again from tools/art/scenes.json, on laptop 1 only (the local
# FLUX 3 Image Klein and Qwen-Image-Edit-2511 models, see the local-image-gen skill). Not run in CI.
#
#   tools/art/generate.sh booth            one scene
#   tools/art/generate.sh                  every scene
#
# The full-size PNG goes to tools/art/out/ (git-ignored), the WebP to public/art/: 720 px wide
# for a tall scene, 1080 px for the rest, quality 80. An edit (turnedback) is made from its
# source scene's PNG, so that one is made first when it is missing. Same seed, same picture.
set -euo pipefail
cd "${0:A:h}/../.."
JSON=tools/art/scenes.json
OUT=tools/art/out
mkdir -p "$OUT" public/art

png() { # name
  local name=$1 model prompt w h seed src
  model=$(jq -r --arg n "$name" '.scenes[$n].model' "$JSON")
  prompt=$(jq -r --arg n "$name" '.scenes[$n].prompt' "$JSON")
  w=$(jq -r --arg n "$name" '.scenes[$n].width' "$JSON")
  h=$(jq -r --arg n "$name" '.scenes[$n].height' "$JSON")
  seed=$(jq -r --arg n "$name" '.scenes[$n].seed' "$JSON")
  case $model in
    flux3)
      mflux-generate-flux3 --prompt "$(jq -r .style "$JSON") $prompt" --width "$w" --height "$h" --seed "$seed" --output "$OUT/$name.png"
      ;;
    qwen-edit)
      # The edit keeps its source's size, so width and height only record it.
      src=$(jq -r --arg n "$name" '.scenes[$n].source' "$JSON")
      [ -f "$OUT/$src.png" ] || png "$src"
      mflux-generate-qwen-edit -m qwen-image-edit-2511 --image-paths "$OUT/$src.png" --prompt "$prompt" --seed "$seed" --output "$OUT/$name.png"
      ;;
    *) echo "unknown model for $name: $model" >&2; exit 1 ;;
  esac
}

webp() { # name
  local name=$1 w h W
  w=$(magick identify -format %w "$OUT/$name.png")
  h=$(magick identify -format %h "$OUT/$name.png")
  if (( h > w )); then W=$(jq -r .webp.tallWidth "$JSON"); else W=$(jq -r .webp.wideWidth "$JSON"); fi
  magick "$OUT/$name.png" -resize "${W}x" -quality "$(jq -r .webp.quality "$JSON")" -define webp:method=6 "public/art/$name.webp"
  echo "public/art/$name.webp $(magick identify -format %wx%h "public/art/$name.webp"), $(( $(stat -f %z "public/art/$name.webp") / 1024 )) kB"
}

names=("$@")
(( ${#names} )) || names=(${(f)"$(jq -r '.scenes | keys[]' "$JSON")"})
for name in $names; do
  jq -e --arg n "$name" '.scenes[$n]' "$JSON" > /dev/null || { echo "no scene $name in $JSON" >&2; exit 1; }
  png "$name"
  webp "$name"
done
echo "Check each picture by eye before committing it (FLUX licence 2.e), and update out in $JSON if a size changed."
