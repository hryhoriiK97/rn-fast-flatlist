#!/bin/bash
# Usage: listrun.sh <serial> <flat|flash|nitro> <perf|rec> <outdir>
# Launches one list variant, flings it the same way every time, and prints frame stats and
# per-thread CPU (perf) or saves a screen recording for blank-area analysis (rec).
set -u
D=$1; V=$2; KIND=$3; OUT=$4; mkdir -p "$OUT"
unset ADB_SERVER_SOCKET; adb connect "$1" >/dev/null 2>&1
A() { adb -s "$D" "$@"; }
RN=com.facebook.react.uiapp; NI=com.example.nitrobench
A shell am force-stop $RN; A shell am force-stop $NI; A shell setprop debug.rn.exp.flags "${FL:-none}"
read SW SH <<<"$(A shell wm size | tail -1 | sed 's/.*: //; s/x/ /' | tr -d '\r')"
X=$((SW/2)); YB=$((SH*855/1000)); YT=$((SH*19/100))
if [ -n "${APP_URL:-}" ]; then PKG=$APP_PKG; A shell am force-stop $PKG; A shell am start -W -a android.intent.action.VIEW -d "$APP_URL" $PKG >/dev/null
elif [ "$V" = nitro ]; then PKG=$NI; A shell monkey -p $NI -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
else PKG=$RN; A shell am start -W -a android.intent.action.VIEW -d "rntester://example/PlaygroundExample/list$V" $RN >/dev/null; fi
sleep 6
PID=$(A shell pidof $PKG | tr -d '\r')
# utime+stime ticks per thread name: main, JS, RenderThread, and the whole process.
threads() {
  A shell "for t in /proc/$PID/task/*; do echo \${t##*/}'|'\$(cat \$t/comm 2>/dev/null)'|'\$(cut -d' ' -f14,15 \$t/stat 2>/dev/null); done" | tr -d '\r' |
    awk -F'|' -v pid="$PID" '{split($3,a," "); t=a[1]+a[2]; all+=t;
      if ($1==pid) m+=t; else if ($2=="mqt_v_js") j+=t; else if ($2=="RenderThread") r+=t}
      END {printf "%d %d %d %d", m, j, r, all}'
}
fling() {
  if [ "${REV:-0}" = 1 ]; then
    # Reversals: 4 flings down, then alternate up/down each fling, so each fling reverses the last.
    for r in 1 2; do
      for k in $(seq 1 4); do A shell input swipe $X $YB $X $YT 35; sleep ${GAP:-0.7}; done
      for k in $(seq 1 6); do A shell input swipe $X $YT $X $YB 35; sleep ${GAP:-0.7}; A shell input swipe $X $YB $X $YT 35; sleep ${GAP:-0.7}; done
      sleep 1.5
    done
    return
  fi
  for r in 1 2; do
    for k in $(seq 1 8); do A shell input swipe $X $YB $X $YT 35; sleep ${GAP:-0.7}; done
    sleep 1.5
    for k in $(seq 1 8); do A shell input swipe $X $YT $X $YB 35; sleep ${GAP:-0.7}; done
    sleep 1.5
  done
}
if [ "$KIND" = rec ]; then
  A shell rm -f /sdcard/listrec.mp4
  A shell screenrecord --size $((SW/2))x$((SH/2)) --bit-rate 8000000 --time-limit 60 /sdcard/listrec.mp4 &
  RECPID=$!; sleep 1.5
  fling
  A shell pkill -INT screenrecord; wait $RECPID 2>/dev/null; sleep 1.5
  F="$OUT/rec_${V}_$(date +%H%M%S).mp4"; A pull /sdcard/listrec.mp4 "$F" >/dev/null && echo "$F"
  A shell am force-stop $PKG
  exit 0
fi
A shell dumpsys gfxinfo $PKG reset >/dev/null
lastscroll() { A logcat -d -s ReactNativeJS | grep -o 'BENCH|scrolled|[0-9|]*' | tail -1 | cut -d'|' -f3-; }
lastse() { A logcat -d -s ReactNativeJS | grep -o 'BENCH|scrollEvents|[0-9]*' | tail -1 | cut -d'|' -f3; }
lastrows() { A logcat -d | grep -oE 'BENCH\|(rows|nitrorows)\|[0-9]+' | tail -1 | cut -d'|' -f3; }
s0=$(lastscroll); e0=$(lastse); w0=$(lastrows)
read m0 j0 r0 a0 <<<"$(threads)"
fling
read m1 j1 r1 a1 <<<"$(threads)"
sleep 2.2; s1=$(lastscroll); e1=$(lastse); w1=$(lastrows)
G=$(A shell dumpsys gfxinfo $PKG | tr -d '\r')
A shell am force-stop $PKG
tot=$(echo "$G" | grep -m1 "Total frames rendered" | awk '{print $NF}')
jank=$(echo "$G" | grep -m1 "Janky frames:" | awk '{print $3, $4}')
pct() { echo "$G" | grep -m1 "$1th percentile" | awk '{print $NF}'; }
slowui=$(echo "$G" | grep -m1 "Number Slow UI thread" | awk '{print $NF}')
mv=$(echo "$G" | grep -m1 "Number Missed Vsync" | awk '{print $NF}')
echo "$V frames=$tot janky=$jank p50=$(pct 50) p90=$(pct 90) p95=$(pct 95) p99=$(pct 99) slowUI=$slowui missedVsync=$mv | cpu_ms main=$(( (m1-m0)*10 )) js=$(( (j1-j0)*10 )) render=$(( (r1-r0)*10 )) process=$(( (a1-a0)*10 )) | $(echo "${s0:-0|0|0|0|0|0|0} ${s1:-0|0|0|0|0|0|0}" | awk '{split($1,a,"|"); split($2,b,"|"); printf "scrolled_px=%d listRenders=%d cellRenders=%d mounts=%d unmounts=%d cellLayouts=%d window=%d layoutsChanged=%d distinctRows=%d remounts1s=%d jumps=%d jumpDp=%d", b[1]-a[1], b[2]-a[2], b[3]-a[3], b[4]-a[4], b[5]-a[5], b[6]-a[6], b[7], b[8]-a[8], b[9]-a[9], b[10]-a[10], b[11]-a[11], b[12]-a[12]}')" | sed "s/\$/ scrollEvents=$(( ${e1:-0} - ${e0:-0} )) rowsRendered=$(( ${w1:-0} - ${w0:-0} ))/" | tee -a "$OUT/perf.txt"
