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
echo "fixtures in $D"
