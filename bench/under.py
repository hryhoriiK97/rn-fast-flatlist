"""Inclusive shares of frames under a given frame (JS thread). Usage: under.py perf.data symfs simpleperf_dir needle"""
import sys, collections
sys.path.insert(0, sys.argv[3])
from simpleperf_report_lib import ReportLib
lib = ReportLib(); lib.SetRecordFile(sys.argv[1]); lib.SetSymfs(sys.argv[2]); needle = sys.argv[4]
n = 0; inside = 0; c = collections.Counter()
while True:
    s = lib.GetNextSample()
    if s is None: break
    if s.thread_comm != 'mqt_v_js': continue
    n += 1
    cc = lib.GetCallChainOfCurrentSample()
    syms = [lib.GetSymbolOfCurrentSample().symbol_name] + [cc.entries[i].symbol.symbol_name for i in range(cc.nr)]
    idx = next((i for i, x in enumerate(syms) if needle in x), None)
    if idx is None: continue
    inside += 1
    for name in set(syms[:idx]): c[name] += 1
print(f'JS samples {n}, under {needle}: {inside} ({100*inside/n:.1f}%)')
for k, v in c.most_common(40):
    k = k.replace('std::__ndk1::', '')[:120]
    print(f'{100*v/inside:5.1f}% {k}')
