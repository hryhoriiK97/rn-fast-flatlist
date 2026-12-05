#!/bin/bash
# Usage: distcal.sh <serial> <flat|nitro> - row reached after the first leg of the standard flings
# (8 swipes down), read from the accessibility tree, so RN and NitroUI fling distances can be compared.
D=$1; V=$2; unset ADB_SERVER_SOCKET; A() { adb -s "$D" "$@"; }
RN=com.facebook.react.uiapp; NI=com.example.nitrobench
read SW SH <<<"$(A shell wm size | tail -1 | sed 's/.*: //; s/x/ /' | tr -d '\r')"
X=$((SW/2)); YB=$((SH*855/1000)); YT=$((SH*19/100))
A shell am force-stop $RN; A shell am force-stop $NI
if [ "$V" = nitro ]; then A shell monkey -p $NI -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
else A shell am start -W -a android.intent.action.VIEW -d "rntester://example/PlaygroundExample/list$V" $RN >/dev/null; fi
sleep 6
for k in $(seq 1 8); do A shell input swipe $X $YB $X $YT 35; sleep 0.7; done; sleep 2.5
A shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
A shell cat /sdcard/ui.xml | grep -o 'Row [0-9]* title' | awk '{print $2}' | sort -n | head -1 | sed "s/^/$V first visible row: /"
A shell am force-stop $RN; A shell am force-stop $NI
