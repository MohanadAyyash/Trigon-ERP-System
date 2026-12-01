#!/bin/sh
# Converts the approved Letterhead A full-page background (PDF, Nov 2026) into the SVG the subcontractor quotation prints on
# (lib/quote-sub.js). Run once whenever the approved letterhead changes; commit both files. Needs pdftocairo (poppler-utils).
#   sh tools/letterhead-svg.sh path/to/TRIGON-Letterhead-A_background.pdf
# Use only the copy from "TRIGON Letterheads - Nov 2026/10 Digital Assets/05 Letterhead Background" (Magnum Opus Bay address);
# the copies in "TRIGON Digital Assets v1.2" and "Print Pack v1.2" carry the old address.
set -e
src="$1"; dir="$(dirname "$0")/../assets/letterhead"
[ -f "$src" ] || { echo "usage: sh tools/letterhead-svg.sh TRIGON-Letterhead-A_background.pdf"; exit 1; }
mkdir -p "$dir"
cp "$src" "$dir/TRIGON-Letterhead-A_background.pdf"
pdftocairo -svg -f 1 -l 1 "$src" "$dir/TRIGON-Letterhead-A_background.svg"
echo "written: $dir/TRIGON-Letterhead-A_background.svg (from page 1, vector; fonts as outlines)"
