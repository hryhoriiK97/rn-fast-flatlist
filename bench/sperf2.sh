#!/bin/bash
# Usage: sperf_list.sh <serial> <flat|flash> <flags> <out.data> - simpleperf of the RN process during the standard flings.
D=$1; V=$2; FL=$3; OUT=$4; PKG=${PKG:-com.facebook.react.uiapp}
unset ADB_SERVER_SOCKET; adb connect "$1" >/dev/null 2>&1; A() { adb -s "$D" "$@"; }
read SW SH <<<"$(A shell wm size | tail -1 | sed 's/.*: //; s/x/ /' | tr -d '\r')"
X=$((SW/2)); YB=$((SH*855/1000)); YT=$((SH*19/100))
A shell am force-stop $PKG; A shell setprop debug.rn.exp.flags "$FL"
if [ "$V" = nitro ]; then A shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; else A shell am start -W -a android.intent.action.VIEW -d "rntester://example/PlaygroundExample/list$V" $PKG >/dev/null; fi
sleep 6; PID=$(A shell pidof $PKG | tr -d '\r')
A shell "simpleperf record --app $PKG --call-graph dwarf,16384 -f 2000 --duration 28 -o /data/local/tmp/perf.data" >/dev/null 2>&1 &
SP=$!; sleep 1
for r in 1 2; do
  for k in $(seq 1 8); do A shell input swipe $X $YB $X $YT 35; sleep 0.7; done; sleep 1.5
  for k in $(seq 1 8); do A shell input swipe $X $YT $X $YB 35; sleep 0.7; done; sleep 1.5
done
wait $SP; A pull /data/local/tmp/perf.data "$OUT" >/dev/null; A shell am force-stop $PKG; ls -la "$OUT"
