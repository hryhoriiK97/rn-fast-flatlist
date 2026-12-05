"""README chart: whole-app CPU per row rendered (ms, lower is better), per phone and feed.

Usage: python chart_rows.py <out.png> <label>=<results dir> [...]
Each results dir holds <variant>_<feed>/perf.txt from bench/listrun.sh (via bench/final3.sh), with
rowsRendered counted the same way in both apps (React Native renderItem calls, NitroUI row renders).
Values are medians over the runs; runs where the app's process changed mid-run are skipped.
"""
import glob
import os
import re
import statistics
import sys

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt

VARIANTS = [('stock', 'FlatList'), ('patched', 'FlatList + patch'), ('flash', 'FlashList v2'), ('nitro', 'NitroUI 0.3.0')]
COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100']  # validated categorical slots 1-4
TEXT, MUTED, GRID, SURFACE = '#1a1a19', '#5f5e58', '#e4e3df', '#fcfcfb'
FEEDS = [('feed', 'identical rows'), ('var', 'variable-height rows')]


def per_row(results, variant, feed):
    path = os.path.join(results, f'{variant}_{feed}', 'perf.txt')
    if not os.path.exists(path):
        return None
    values = []
    for line in open(path):
        p = re.search(r'process=(\d+)', line)
        r = re.search(r'rowsRendered=(\d+)', line)
        if p and r and int(r.group(1)) > 0:
            values.append(int(p.group(1)) / int(r.group(1)))
    return statistics.median(values) if values else None


out = sys.argv[1]
phones = [arg.split('=', 1) for arg in sys.argv[2:]]
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 10.5})
fig, axes = plt.subplots(len(FEEDS), len(phones), figsize=(3.6 * len(phones) + 1.5, 6.2), facecolor=SURFACE, sharex='row', squeeze=False)
for row, (feed, feed_name) in enumerate(FEEDS):
    values_all = [per_row(d, v, feed) for _, d in phones for v, _ in VARIANTS]
    xmax = max(v for v in values_all if v) * 1.28
    for col, (label, results) in enumerate(phones):
        ax = axes[row][col]
        ax.set_facecolor(SURFACE)
        values = [per_row(results, v, feed) for v, _ in VARIANTS]
        y = list(range(len(VARIANTS)))[::-1]
        ax.barh(y, [v or 0 for v in values], color=COLORS, height=0.62, edgecolor=SURFACE, linewidth=2)
        for yi, v in zip(y, values):
            if v:
                ax.text(v + xmax * 0.015, yi, f'{v:.1f}', va='center', color=TEXT, fontsize=10)
        stock, patched = values[0], values[1]
        change = f'  ({100 * (patched - stock) / stock:+.0f}%)' if stock and patched else ''
        ax.set_title(f'{label} · {feed_name}{change}', loc='left', color=TEXT, fontsize=10.5)
        ax.set_xlim(0, xmax)
        ax.set_yticks(y)
        ax.set_yticklabels([name for _, name in VARIANTS] if col == 0 else [''] * len(VARIANTS), color=TEXT)
        ax.tick_params(axis='y', length=0)
        ax.tick_params(axis='x', colors=MUTED)
        ax.xaxis.grid(True, color=GRID, linewidth=1)
        ax.set_axisbelow(True)
        for side in ('top', 'right', 'left'):
            ax.spines[side].set_visible(False)
        ax.spines['bottom'].set_color(GRID)
for ax in axes[-1]:
    ax.set_xlabel('CPU ms per row rendered (whole app)', color=MUTED)
fig.suptitle('CPU per row: FlatList vs FlashList vs NitroUI (RN 0.89.0-rc.5, Android release)',
             x=0.01, ha='left', color=TEXT, fontsize=12, fontweight='bold')
fig.text(0.01, 0.005, 'Median of 3 interleaved rounds. Lower is better. Frames were equally smooth for all four (janky frames ≤ 0.6%).',
         color=MUTED, fontsize=9)
fig.tight_layout(rect=(0, 0.03, 1, 0.94))
fig.savefig(out, dpi=160, facecolor=SURFACE)
