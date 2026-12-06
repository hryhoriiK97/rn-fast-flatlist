#!/bin/bash
# Usage: cyc.sh <serial> <variant> <flags> <name> <outdir> - simpleperf cycles during the standard flings; prints totals in G cycles.
D=$1; V=$2; FL=$3; N=$4; O=$5; H=$(cd "$(dirname "$0")" && pwd)
R=~/Library/Android/sdk/ndk/29.0.14206865/simpleperf/bin/darwin/x86_64/simpleperf
if [ "$V" = nitro ]; then PKG=com.example.nitrobench; else PKG=com.facebook.react.uiapp; fi
PKG=$PKG $H/sperf2.sh $D $V "$FL" $O/$N.data >/dev/null 2>&1
$R report -i $O/$N.data --sort comm 2>/dev/null | awk -v n=$N '/^Event count/{t=$3} /%/{gsub("%","",$1); c=$2; for(i=3;i<=NF;i++) c=c" "$i; v[c]=$1}
  END{printf "%s total=%.2f", n, t/1e9; for (k in v) if (k ~ /mqt_v_js|uiapp|nitrobench|RenderThread|mali/) printf " %s=%.2f", k, t*v[k]/100/1e9; printf "\n"}'
rm -f $O/$N.data
