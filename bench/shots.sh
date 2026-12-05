#!/bin/bash
# Usage: shots.sh <serial> <flat|flash|nitro> <outdir> - screencap samples during the standard flings (no screenrecord on this phone).
D=$1; V=$2; OUT=$3; mkdir -p "$OUT/shots_$V"; rm -f "$OUT/shots_$V"/*
unset ADB_SERVER_SOCKET; A() { adb -s "$D" "$@"; }
RN=com.facebook.react.uiapp; NI=com.example.nitrobench
read SW SH <<<"$(A shell wm size | tail -1 | sed 's/.*: //; s/x/ /' | tr -d '\r')"
X=$((SW/2)); YB=$((SH*855/1000)); YT=$((SH*19/100))
A shell am force-stop $RN; A shell am force-stop $NI; A shell setprop debug.rn.exp.flags "${FL:-none}"; A shell rm -rf /sdcard/bl; A shell mkdir -p /sdcard/bl
if [ "$V" = nitro ]; then PKG=$NI; A shell monkey -p $NI -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
else PKG=$RN; A shell am start -W -a android.intent.action.VIEW -d "rntester://example/PlaygroundExample/list$V" $RN >/dev/null; fi
sleep 6
A shell 'i=0; while [ ! -f /sdcard/bl/stop ]; do screencap /sdcard/bl/$i.raw; i=$((i+1)); done' &
SP=$!
for r in 1 2; do
  for k in $(seq 1 8); do A shell input swipe $X $YB $X $YT 35; sleep 0.7; done; sleep 1.5
  for k in $(seq 1 8); do A shell input swipe $X $YT $X $YB 35; sleep 0.7; done; sleep 1.5
done
A shell touch /sdcard/bl/stop; wait $SP
A shell am force-stop $PKG
A shell 'ls /sdcard/bl/*.raw | wc -l'
