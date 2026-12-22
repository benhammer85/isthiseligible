#!/usr/bin/env bash
# Rebuild js/data.js from the laser-cut DXF and the TypeBook PDF.
# Needs: python3 with ezdxf, svgelements, shapely, pillow; poppler (pdftocairo).
# Usage: tools/make_data.sh path/to/BLOCKFACE_-_TYPEBOOK.pdf
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
pdf="$(realpath "$1")"
work="$(mktemp -d)"
mkdir -p "$work/svg" "$work/tools"
cp "$here"/tools/*.py "$work/tools/"
for p in 4 5 6 7 8 9; do pdftocairo -svg -f $p -l $p "$pdf" "$work/svg/p$p.svg"; done
cd "$work"
python3 tools/pieces.py "$here/source/BlockFace_lasercut.dxf" pieces_raw.json
python3 tools/build.py
python3 tools/rematch.py
python3 tools/wfix.py
OUT="$here/js/data.js" python3 tools/emit.py
for s in standard grotesque slab curved bauhaus lowercase; do python3 tools/gallery.py $s; done
echo "Wrote $here/js/data.js; check images in $work/gallery_*.png"
