#!/bin/bash
# Usage: final2.sh <serial> <outdir> <rounds> - interleaved final comparison from the clean worktree build.
# stock = upstream main RNTester (flag off); patched = same commit + patch with the flag on;
# flash = FlashList v2 on the stock build; nitro = NitroUI List. Both feeds. No other RN flags.
D=$1; OUT=$2; N=$3; H=$(dirname "$0"); unset ADB_SERVER_SOCKET
inst() { adb -s $D install -r -g $H/$1 >/dev/null; adb -s $D shell cmd package compile -m speed -f $2 >/dev/null 2>&1; }
for r in $(seq 1 $N); do
  for feed in feed var; do
    inst ${NIP:-nitro}-$feed.apk com.example.nitrobench
    if [ $feed = feed ]; then s=flat; f=flash; else s=var; f=varflash; fi
    inst ${RNP:-fl}-stock.apk com.facebook.react.uiapp
    echo "[$feed stock] $(FL=none $H/listrun.sh $D $s perf $OUT/stock_$feed)"
    echo "[$feed flash] $(FL=none $H/listrun.sh $D $f perf $OUT/flash_$feed)"
    inst ${RNP:-fl}-patched.apk com.facebook.react.uiapp
    echo "[$feed patched] $(FL=none $H/listrun.sh $D $s perf $OUT/patched_$feed)"
    echo "[$feed nitro] $($H/listrun.sh $D nitro perf $OUT/nitro_$feed)"
  done
done
