#!/usr/bin/env bash
# اجرای همه‌ی تست‌های سرتاسری؛ برای هر مجموعه یک سرور آزمایشی تازه (حالت‌ها با هم قاطی نمی‌شوند).
# مصرف: bash tools/run-e2e.sh [نام مجموعه‌ها، مثل: e2e e2e-orders]
cd "$(dirname "$0")/.." || exit 1
python3 tools/make-fixtures.py >/dev/null 2>&1
mkdir -p /tmp/shots
SUITES=("$@"); [ ${#SUITES[@]} -eq 0 ] && SUITES=(e2e e2e-dashboard e2e-dashboard-off e2e-notify e2e-notify-off e2e-sanity e2e-theme-search e2e-import-pdf e2e-orders e2e-products e2e-requests e2e-photo)
rc=0
for s in "${SUITES[@]}"; do
  per=20; script=$s; mstats=on; dmode=on; mfeed=on; nmode=on
  case "$s" in e2e-orders|e2e-products|e2e-requests) per=4;; esac
  case "$s" in e2e-dashboard-off) script=e2e-dashboard; mstats=off; dmode=off;; esac
  case "$s" in e2e-notify-off) script=e2e-notify; mfeed=off; nmode=off;; esac
  MOCK_FEED=$mfeed MOCK_STATS=$mstats MOCK_PER_PAGE=$per node tools/mock-server.mjs >/tmp/mock-$s.log 2>&1 & srv=$!
  sleep 1.5
  if DASH_MODE=$dmode NOTIFY_MODE=$nmode timeout 240 python3 "tools/$script.py" >"/tmp/$s.log" 2>&1; then echo "PASS  $s"
  else echo "FAIL  $s  ($(grep -m1 -E 'FAIL|Error' /tmp/$s.log | head -c 160))"; rc=1; fi
  kill $srv 2>/dev/null; wait $srv 2>/dev/null
done
exit $rc
