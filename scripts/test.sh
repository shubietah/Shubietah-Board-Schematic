#!/usr/bin/env bash
# Run from the repo root: bash scripts/test.sh [--no-browser]
# Browser tests need: npm i -D playwright && npx playwright install chromium
set -u
fail=0
run() { echo "=== $*"; if ! "$@" > /tmp/sbs-test.out 2>&1; then echo "FAILED: $*"; tail -20 /tmp/sbs-test.out; fail=1; else tail -1 /tmp/sbs-test.out; fi; }
run node tools/tests/schematic_parse_test.js
run node tools/tests/boardview_formats_test.js
run node tools/tests/pw_schema_test.js
run timeout 600 node tools/tests/boardview_fuzz_test.js
run node tools/tests/pw_connect_test.js
run node tools/tests/pw_compare_test.js
run node tools/tests/pw_power_test.js
run node tools/tests/pw_measure_test.js
run node tools/tests/pw_assist_test.js
run node tools/tests/pw_revcompare_test.js
run node tools/tests/pw_photo_test.js
run node tools/tests/pw_probe_test.js
run node tools/tests/bv_pack_test.js
run node tools/tests/pw_thermal_test.js
run node tools/tests/pw_bga_test.js
run node tools/tests/pw_bom_test.js
for f in pcb-workbench/*.js schematic/*.js boardview/bv-*.js scripts/*.js; do node --check "$f" || fail=1; done
if [ "${1:-}" != "--no-browser" ]; then
  bash tools/tests/fixtures/fetch_open_fixtures.sh >/dev/null || true
  for t in tools/tests/browser/*_test.js; do run timeout 900 node "$t"; done
fi
[ $fail = 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"
exit $fail
