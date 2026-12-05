"""Draw the README chart: CPU time for the same scrolling, per phone and feed (lower is better).

Usage: python chart.py <out.png>
Values: medians of 3 interleaved rounds (results/final-0.89). NitroUI's CPU is scaled to the same
number of rows scrolled as React Native (bench/distcal.sh: NitroUI covered 0.95x the rows on the
Galaxy A16 and 1.09x on the TIGER 8 for the same swipes).
"""
import sys

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt

VARIANTS = ['FlatList (stock)', 'FlatList + patch', 'FlashList v2', 'NitroUI List 0.3.0']
COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100']  # validated categorical slots 1-4
TEXT, MUTED, GRID, SURFACE = '#1a1a19', '#5f5e58', '#e4e3df', '#fcfcfb'

PANELS = [
    ('Galaxy A16 · identical rows', [29.8, 23.7, 25.3, 15.9 / 0.95]),
    ('OSCAL TIGER 8 · identical rows', [35.6, 28.0, 33.3, 18.6 / 1.09]),
    ('Galaxy A16 · variable rows', [23.4, 19.7, 21.3, 14.9 / 0.95]),
    ('OSCAL TIGER 8 · variable rows', [27.0, 25.3, 28.5, 15.4 / 1.09]),
]

plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 11})
fig, axes = plt.subplots(2, 2, figsize=(13, 6.4), facecolor=SURFACE, sharex=True)
xmax = 40
for ax, (title, values) in zip(axes.flat, PANELS):
    ax.set_facecolor(SURFACE)
    y = list(range(len(VARIANTS)))[::-1]
    ax.barh(y, values, color=COLORS, height=0.62, edgecolor=SURFACE, linewidth=2)
    for yi, v, name in zip(y, values, VARIANTS):
        ax.text(v + 0.5, yi, f'{v:.1f} s', va='center', color=TEXT, fontsize=10.5)
    stock, patched = values[0], values[1]
    ax.set_title(f'{title}   (patch: {100 * (patched - stock) / stock:+.0f}%)', loc='left', color=TEXT, fontsize=12)
    ax.set_xlim(0, xmax)
    ax.set_yticks(y)
    ax.set_yticklabels(VARIANTS, color=TEXT, fontsize=10.5)
    ax.tick_params(axis='y', length=0)
    ax.xaxis.grid(True, color=GRID, linewidth=1)
    ax.set_axisbelow(True)
    for side in ('top', 'right', 'left'):
        ax.spines[side].set_visible(False)
    ax.spines['bottom'].set_color(GRID)
    ax.tick_params(colors=MUTED)
for ax in axes[1]:
    ax.set_xlabel('CPU time, whole app, same fling sequence (s, lower is better)', color=MUTED)
fig.suptitle(
    'React Native 0.89.0-rc.5 FlatList vs FlashList v2 vs NitroUI 0.3.0 — Android, release builds',
    x=0.01, ha='left', color=TEXT, fontsize=13, fontweight='bold',
)
fig.text(0.01, 0.005, 'Median of 3 interleaved rounds. NitroUI scaled to the same rows scrolled. '
         'Frame times were equal for all four (janky frames ≤ 0.3%).', color=MUTED, fontsize=9)
fig.tight_layout(rect=(0, 0.03, 1, 0.95))
fig.savefig(sys.argv[1], dpi=160, facecolor=SURFACE)
