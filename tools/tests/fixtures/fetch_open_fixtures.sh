#!/usr/bin/env bash
# Downloads open-licence schematic + board files used as ground truth by the M1 benchmarks.
# Files go to ${PW_FIXTURES:-/tmp/pw-fixtures} and are NEVER committed to this repository.
#   bash tools/tests/fixtures/fetch_open_fixtures.sh
#   node tools/tests/bench/connectivity_eval.js "$D/esp32poe/ESP32-PoE_Rev_C.pdf" "$D/esp32poe/ESP32-PoE_Rev_C.kicad_pcb"
set -euo pipefail
D="${PW_FIXTURES:-/tmp/pw-fixtures}"; mkdir -p "$D/esp32poe"
# OLIMEX ESP32-PoE Rev C (Apache-2.0), pinned commit
C=deb38a377d50eadb04ddc7118a17a5ae58b1ee53
B="https://raw.githubusercontent.com/OLIMEX/ESP32-POE/$C/HARDWARE/ESP32-PoE-hardware-revision-C"
for f in ESP32-PoE_Rev_C.pdf ESP32-PoE_Rev_C.kicad_pcb; do
  [ -s "$D/esp32poe/$f" ] || curl -fsSL "$B/$f" -o "$D/esp32poe/$f"
done
echo "5ba8e3a36a1cd6e1dd6eab8b079d47f2  $D/esp32poe/ESP32-PoE_Rev_C.pdf" | md5sum -c -
# Rev D of the same board, used by the M6 revision compare test
BD="https://raw.githubusercontent.com/OLIMEX/ESP32-POE/$C/HARDWARE/ESP32-PoE-hardware-revision-D"
[ -s "$D/esp32poe/ESP32-PoE_Rev_D.kicad_pcb" ] || curl -fsSL "$BD/ESP32-PoE_Rev_D.kicad_pcb" -o "$D/esp32poe/ESP32-PoE_Rev_D.kicad_pcb"
echo "8708b660fa637fdf89b0a20145a878af  $D/esp32poe/ESP32-PoE_Rev_D.kicad_pcb" | md5sum -c -
# KiCad 8 demo boards from the KiCad project (tag 8.0.0), used to check the KiCad boardview reader
mkdir -p "$D/kicad8"
K="https://gitlab.com/kicad/code/kicad/-/raw/8.0.0/demos"
for f in pic_programmer/pic_programmer.kicad_pcb video/video.kicad_pcb; do
  [ -s "$D/kicad8/$(basename "$f")" ] || curl -fsSL "$K/$f" -o "$D/kicad8/$(basename "$f")"
done
md5sum -c - <<EOT
5d88d5a5785efcf8e696140da8c201a7  $D/esp32poe/ESP32-PoE_Rev_C.kicad_pcb
47f2aba9c987e84fb4dffa3fd504c9b0  $D/kicad8/pic_programmer.kicad_pcb
071ca1f075ad32c767eb4855121b2321  $D/kicad8/video.kicad_pcb
EOT
echo "fixtures in $D"
