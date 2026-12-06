"""Cycles (G) per thread spent under text measuring / drawing frames. Usage: textcyc.py perf.data symfs sp_dir"""
import sys, collections
sys.path.insert(0, sys.argv[3])
from simpleperf_report_lib import ReportLib
lib = ReportLib(); lib.SetRecordFile(sys.argv[1]); lib.SetSymfs(sys.argv[2])
groups = {
  'measure': ('BoringLayout.isBoring', 'StaticLayout.<init>', 'BoringLayout.make', 'Layout.getDesiredWidth', 'StaticLayout$Builder.build', 'PrecomputedText.create'),
  'draw': ('Layout.draw', 'TextLine.draw', 'BoringLayout.draw'),
}
tot = collections.Counter(); grp = collections.Counter()
while True:
    s = lib.GetNextSample()
    if s is None: break
    comm = s.thread_comm; period = s.period
    tot[comm] += period
    cc = lib.GetCallChainOfCurrentSample()
    syms = [lib.GetSymbolOfCurrentSample().symbol_name] + [cc.entries[i].symbol.symbol_name for i in range(cc.nr)]
    for g, keys in groups.items():
        if any(any(k in x for k in keys) for x in syms):
            grp[(comm, g)] += period
for (comm, g), v in sorted(grp.items(), key=lambda kv: -kv[1]):
    if v > 5e7: print(f'{comm:28s} {g:8s} {v/1e9:6.2f} G of {tot[comm]/1e9:6.2f} G')
