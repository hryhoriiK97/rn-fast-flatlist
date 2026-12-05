"""Summarize final2.sh results: median per variant and feed.

Usage: python3 agg.py <results dir> [...]
Each results dir holds <variant>_<feed>/perf.txt written by listrun.sh.
CPU per distance uses the RN lists' own scroll distance (dp). NitroUI has no scroll callback, so its
distance is taken as the median distance of the RN runs on the same feed (same flings, same rows).
"""
import glob
import os
import re
import statistics
import sys

FIELDS = {
    'janky': r'janky=\d+ \(([\d.]+)%\)',
    'p90': r'p90=(\d+)ms',
    'p99': r'p99=(\d+)ms',
    'main': r'main=(\d+)',
    'js': r'js=(\d+)',
    'render': r'render=(\d+)',
    'process': r'process=(\d+)',
    'dp': r'scrolled_px=(\d+)',
    'rows': r'rowsRendered=(\d+)',
}

for root in sys.argv[1:]:
    rows = {}
    for path in sorted(glob.glob(os.path.join(root, '*_*', 'perf.txt'))):
        variant, feed = os.path.basename(os.path.dirname(path)).split('_', 1)
        runs = []
        for line in open(path):
            run = {}
            for name, pattern in FIELDS.items():
                m = re.search(pattern, line)
                run[name] = float(m.group(1)) if m else 0.0
            # A negative CPU delta means the app's process changed mid-run (a crash or restart).
            if run['process'] > 0:
                runs.append(run)
        rows[(feed, variant)] = runs
    print(f'== {root}')
    for feed in ('feed', 'var'):
        rn_dp = [r['dp'] for (f, v), runs in rows.items() if f == feed and v != 'nitro' for r in runs if r['dp'] > 0]
        feed_dp = statistics.median(rn_dp) if rn_dp else 0
        print(f'-- {feed} (median RN distance {feed_dp:.0f} dp)')
        print(f'{"variant":9s} {"n":>2s} {"janky%":>7s} {"p90":>4s} {"p99":>4s} {"main s":>7s} {"JS s":>6s} {"render s":>8s} {"process s":>9s} {"process ms/1k dp":>16s} {"ms/row":>7s}')
        for variant in ('stock', 'patched', 'ecl', 'flash', 'nitro'):
            runs = rows.get((feed, variant))
            if not runs:
                continue
            med = {k: statistics.median(r[k] for r in runs) for k in FIELDS}
            dp = med['dp'] if med['dp'] > 0 else feed_dp
            per = med['process'] / (dp / 1000) if dp else 0
            print(
                f'{variant:9s} {len(runs):2d} {med["janky"]:7.2f} {med["p90"]:4.0f} {med["p99"]:4.0f} '
                f'{med["main"] / 1000:7.1f} {med["js"] / 1000:6.1f} {med["render"] / 1000:8.1f} '
                f'{med["process"] / 1000:9.1f} {per:16.0f} {statistics.median(r["process"] / r["rows"] for r in runs) if all(r["rows"] > 0 for r in runs) else float("nan"):7.2f}'
            )
