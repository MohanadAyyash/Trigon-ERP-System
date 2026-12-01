# Letterhead A background

`TRIGON-Letterhead-A_background.pdf` is the approved full-page background of Letterhead A (Nov 2026, Magnum Opus Bay address),
provided by the owner as `TRIGON-Letterhead-A-Standard-English_A4_print.pdf` (one A4 page, all vector, Magnum Opus Bay address; from OneDrive > Desktop/TRIGON Letterheads - Nov 2026). It is not read live from OneDrive.

`TRIGON-Letterhead-A_background.svg` is the same page as vector SVG (made by `sh tools/letterhead-svg.sh <pdf>`). The subcontractor
quotation (`lib/quote-sub.js`) prints it on every page and draws its content inside the body area (44 mm top, 32 mm bottom,
17 mm left and right). When the approved letterhead changes, run the script again on the new PDF and commit both files.
