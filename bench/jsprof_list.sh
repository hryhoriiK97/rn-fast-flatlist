#!/bin/bash
# Usage: jsprof_list.sh <serial> <flat|flash> <out.cpuprofile> - Hermes samples JS for 30 s while flinging.
D=$1; V=$2; OUT=$3; PKG=com.facebook.react.uiapp
unset ADB_SERVER_SOCKET; A() { adb -s "$D" "$@"; }
read SW SH <<<"$(A shell wm size | tail -1 | sed 's/.*: //; s/x/ /' | tr -d '\r')"
X=$((SW/2)); YB=$((SH*855/1000)); YT=$((SH*19/100))
A shell am force-stop $PKG; A shell setprop debug.rn.exp.flags "${FL:-none}"; A shell setprop debug.rn.exp.jsprof 30
A shell rm -f /sdcard/Android/data/$PKG/files/jsprof.cpuprofile; A logcat -c
A shell am start -W -a android.intent.action.VIEW -d "rntester://example/PlaygroundExample/list$V" $PKG >/dev/null
sleep 8
for r in 1 2 3; do
  for k in $(seq 1 8); do A shell input swipe $X $YB $X $YT 35; sleep 0.7; done; sleep 1.5
  for k in $(seq 1 8); do A shell input swipe $X $YT $X $YB 35; sleep 0.7; done; sleep 1.5
done
for i in $(seq 1 30); do A logcat -d | grep -q "jsprof written" && break; sleep 2; done
A shell setprop debug.rn.exp.jsprof 0
A pull /sdcard/Android/data/$PKG/files/jsprof.cpuprofile "$OUT" >/dev/null; A shell am force-stop $PKG; ls -la "$OUT"
