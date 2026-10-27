#!/bin/sh
# Export every printable part of mount.scad to stl/, and render the preview in assembly.png.
# Run it again after changing mount.scad, so the STLs in git match the design.
set -eu
cd "$(dirname "$0")"
mkdir -p stl
for part in hub tower slider; do
  openscad --export-format binstl -D "part=\"$part\"" -o "stl/$part.stl" mount.scad
done
i=0
for phone in 14 15 18; do
  openscad --export-format binstl -D 'part="liner"' -D "liner_phone=$i" \
    -o "stl/liner-$phone.stl" mount.scad
  i=$((i + 1))
done
openscad -o assembly.png --imgsize=1400,1100 --camera=520,-330,330,40,0,70 \
  --colorscheme=Tomorrow mount.scad
