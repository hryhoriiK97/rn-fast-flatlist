#!/bin/bash
# Usage: final_ecl.sh <serial> <outdir> <rounds> - FlatList (stock, patched) vs expo-collection-list vs NitroUI.
# FlatList and CollectionList run in Nishan's example app (Expo SDK 59 canary, RN 0.89.0-rc.4);
# ecl-stock.apk has stock FlatList, ecl-patched.apk has the FlatList patch with the flag on.
D=$1; OUT=$2; N=$3; H=$(cd "$(dirname "$0")" && pwd); unset ADB_SERVER_SOCKET; adb connect $D >/dev/null 2>&1
EP=expo.modules.collectionlist.example
inst() { adb -s $D install -r -g $H/$1 >/dev/null; adb -s $D shell cmd package compile -m speed -f $2 >/dev/null 2>&1; }
for r in $(seq 1 $N); do
  for feed in feed var; do
    if [ $feed = feed ]; then K=Feed; else K=Var; fi
    inst nitro03r-$feed.apk com.example.nitrobench
    inst ecl-stock.apk $EP
    echo "[$feed stock] $(APP_PKG=$EP APP_URL=$EP://benchFlat$K FL=none $H/listrun.sh $D flat perf $OUT/stock_$feed)"
    echo "[$feed ecl] $(APP_PKG=$EP APP_URL=$EP://benchEcl$K FL=none $H/listrun.sh $D ecl perf $OUT/ecl_$feed)"
    inst ecl-patched.apk $EP
    echo "[$feed patched] $(APP_PKG=$EP APP_URL=$EP://benchFlat$K FL=none $H/listrun.sh $D flat perf $OUT/patched_$feed)"
    echo "[$feed nitro] $($H/listrun.sh $D nitro perf $OUT/nitro_$feed)"
  done
done
