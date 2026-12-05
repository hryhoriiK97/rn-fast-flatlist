#!/bin/bash
D=$1; DIR=$2; unset ADB_SERVER_SOCKET; mkdir -p "$DIR"; rm -f "$DIR"/*
adb -s "$D" exec-out "cd /sdcard/bl && tar czf - *.raw" | tar xzf - -C "$DIR"
