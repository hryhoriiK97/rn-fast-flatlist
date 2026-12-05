# React Native FlatList: 20–30% less CPU per row, with one JS-only patch

A prototype patch for React Native's `VirtualizedList` (`FlatList`, `SectionList`).
With the patch, FlatList uses **20–33% less CPU per row rendered** on fixed-height feeds and **10–27% less** on variable-height feeds, with up to **59% less JavaScript-thread time**. Frames stay the same or get better, and fling distance is unchanged.

It's a JS-only change (~165 lines of logic in 3 files, plus tests) behind one feature flag, `enableVirtualizedListDirectionalWindow`, off by default. Every existing `FlatList` gets it with no API change. Because it's JS only, it applies to iOS too, but **only Android has been measured so far**.

## Latest results

Whole-app CPU per row rendered (`renderItem` calls; NitroUI's row renders), median of 3 interleaved rounds, React Native **0.89.0-rc.5** and NitroUI **0.3.0**, release builds. Lower is better.

| Phone | Identical rows: FlatList → **patched** (NitroUI) | Variable rows: FlatList → **patched** (NitroUI) |
|---|---|---|
| moto g57 power | 12.3 → **8.6 ms (−30%)** (6.0) | 13.4 → **10.4 ms (−22%)** (7.9) |
| OPPO A6x | 18.6 → **14.8 ms (−20%)** (11.0) | 21.7 → **19.5 ms (−10%)** (15.7) |
| Galaxy A16 (whole run, same flings) | 30.4 → **22.8 s (−25%)**, JS −59% | 24.3 → **17.7 s (−27%)**, JS −63% |

- Zero blank area in 4,566 + 5,716 moving frames on an OSCAL TIGER 8 (low-end Unisoc).
- NitroUI still needs about **1.25–1.45× less CPU per row** (stock FlatList: 1.4–2×). The remaining gap is React Native's per-row cost on the JS thread (React, creating Fabric nodes, the commit, text layout), not the list strategy. See the comparison with expo-collection-list below.
- Raw data: [`results/final-0.89-refill`](results/final-0.89-refill). Summaries: `python3 bench/agg.py results/final-0.89-refill/<run>` (the `ms/row` column).

### Demo

Fast flings on the patched FlatList (Galaxy A16, release build of the expo-collection-list example app, React Native 0.89.0-rc.4): [`media/demo/patched_fling_demo.mp4`](media/demo/patched_fling_demo.mp4).

Stock (left) vs patched (right) FlatList under a programmatic fling driver peaking at 60,000 dp/s, far beyond a real finger fling: [`media/demo/stock_vs_patched_60k.mp4`](media/demo/stock_vs_patched_60k.mp4). Magenta is blank area. In that single run, the patched list showed 7.9% blank in moving frames vs 36.7% for stock (at 30,000 dp/s both were ~1%). The driver runs in JS, so this is a stress test, not a benchmark.

## First version of the patch (before refill-in-chunks)

The sections below describe the first version (directional window plus estimated tail, without refilling in chunks), measured as whole-run process CPU. The current patch adds refill-in-chunks: it recomputes the window only when fewer than 1.5 viewports are rendered ahead, which cuts list re-renders about 3×.

![CPU time for the same scrolling, four lists, two phones](media/cpu.png)

### Results

All runs used:
- React Native **0.89.0-rc.5**, release builds, Hermes bytecode, built from source.
- **NitroUI 0.3.0**, release builds.
- The same 2,000-row feed in both apps, with identical or variable-height rows.
- The same adb fling sequence: 8 fast swipes down, then 8 up, twice.
- Three interleaved rounds per phone. The tables show medians.

Process CPU is the whole app's CPU time during the flings, in seconds; lower is better.

**Galaxy A16** (Helio G99, Android 16)

| Feed | FlatList | **FlatList + patch** | FlashList v2 | NitroUI List |
|---|---|---|---|---|
| Identical rows: process CPU | 29.8 s | **23.7 s (−20%)** | 25.3 s | 15.9 s (16.7 s per RN row count) |
| Identical rows: JS thread | 14.6 s | **8.9 s (−39%)** | 11.5 s | — (JS runs on main) |
| Variable rows: process CPU | 23.4 s | **19.7 s (−16%)** | 21.3 s | 14.9 s (15.7 s) |
| Janky frames | 0.02% | 0.02% | 0.02% | 0.02% |

**OSCAL TIGER 8** (Unisoc UMS9620, Android 15, low end)

| Feed | FlatList | **FlatList + patch** | FlashList v2 | NitroUI List |
|---|---|---|---|---|
| Identical rows: process CPU | 35.6 s | **28.0 s (−21%)** | 33.3 s | 18.6 s (17.1 s per RN row count) |
| Identical rows: JS thread | 15.7 s | **10.5 s (−33%)** | 17.0 s | — |
| Variable rows: process CPU | 27.0 s | **25.3 s (−6%)** | 28.5 s | 15.4 s (14.1 s) |
| Janky frames (identical / variable rows) | 0.12% / 0.02% | 0.07% / 0.03% | 0.02% / 0.02% | 0.30% / 0.08% |

Raw data: [`results/final-0.89`](results/final-0.89). Summaries: `python3 bench/agg.py results/final-0.89/<phone>`.

**What this shows, honestly:**

- **Against stock FlatList:**
  - The patch saves a fifth of the CPU on fixed-height feeds.
  - It saves less on variable-height feeds: 6–16%. Those rows are taller, so fewer cells are mounted to begin with.
  - Nothing else changed: the same fling distance in every run, and, in the instrumented prototype runs, zero blank area in the sampled frames and no content jumps (cells measured for the first time above the viewport: 0).
- **Against FlashList v2:** patched FlatList used less CPU in every case here.
- **Against NitroUI's List:**
  - All four lists are equally smooth on these phones.
  - NitroUI still needs about **1.25–1.8× less CPU** per row scrolled.
  - On an older phone (OPPO CPH2269, Helio G35; one round, on React Native `main` and NitroUI 0.2.1, because the phone was leased away before the 0.89 builds were ready), NitroUI dropped the most frames: 9.7% janky, against 5.3% for patched FlatList and 7.8% for stock ([`results/main-crosscheck`](results/main-crosscheck)). NitroUI renders new rows synchronously on the main thread while scrolling; React Native renders them on the JS thread.

**NitroUI row counts.** NitroUI has no scroll callback, so its distance was calibrated separately with [`bench/distcal.sh`](bench/distcal.sh): after the same swipes it had scrolled 0.95× the rows on the A16 and 1.09× on the TIGER 8. The bracketed numbers scale its CPU to React Native's row count.

## What the patch does

### The problem

FlatList keeps a window of `windowSize` viewports mounted (default 21), half before and half after the visible area. While you fling forward, the ~10 viewports behind you stay mounted and cost work on every update:
- each window update re-renders and compares every mounted cell;
- Fabric clones, lays out and diffs the whole content container.

Measured on the A16, the window holds about 70 cells, and the JS-thread cost per mounted row grows with it.

A smaller `windowSize` alone does not work. Without `getItemLayout`, FlatList ends the scroll content at the **last measured cell**. That stops a fling from running into unmeasured area, where content could jump. With a short window, flings on a slow phone hit that end and stop: they traveled between a third and three quarters of the distance in our tests.

### The changes

The core patch is [`patches/react-native-0.89-fast-flatlist.patch`](patches/react-native-0.89-fast-flatlist.patch): 3 files of logic, plus the flag and tests. It is all behind `enableVirtualizedListDirectionalWindow`.

1. **Window by scroll direction** (`computeWindowedRenderLimits`).
   - Up to 3 viewports are kept ahead of the scroll direction and 1 behind it, each capped at half of `windowSize`.
   - The direction changes only after the list moves half a viewport the other way, and is kept while the list is at rest.
   - About 15 cells are mounted instead of about 70.
2. **Estimated scroll range** (`_lastCellInScrollRange`).
   - The scroll content may extend past the last measured cell by an estimate of half the window, about as far as the stock window renders ahead. Flings no longer stop early.
   - Not applied to nested lists or horizontal RTL lists.
3. **Refill in chunks** (`_directionalWindowStillCovers`). The window is recomputed only when fewer than 1.5 viewports are rendered ahead, instead of every few rows, so the list re-renders about 3× less often.
4. **Gap estimate** (`ListMetricsAggregator.getCellMetricsApprox`). If a fling outruns rendering, unmeasured cells are placed after the nearest measured cell before them, not at `average × index`, so offsets stay in order.

On `main` the patch has one more piece: [`patches/react-native-main-fast-flatlist.patch`](patches/react-native-main-fast-flatlist.patch) also caches the `ReactNativeFeatureFlags` object in `react-private-interface.js`. On `main`, every flag read in `virtualized-lists` copies the whole flags module, a regression from #59911 worth 6% of FlatList's JS time. 0.89 does not have that regression.

### Tried and dropped

These are in [`results/exploration`](results/exploration):
- `windowSize` 5 alone: flings stop early, as described above.
- Ignoring 1 px cell layout changes: no measurable gain.
- Stable cell refs: no measurable gain.
- Our Android PRs (skip-diff, append, clipping band) together: they help the UI thread on slow phones but not FlatList's JS.

## Compared with expo-collection-list

[expo-collection-list](https://github.com/intergalacticspacehighway/expo-collection-list) (commit `647ed37`) is a list backed by native recyclers (`RecyclerView` / `UICollectionView`):
- Native code positions the items.
- React renders only the items native asks for.
- An item that comes on screen before it has been rendered is rendered synchronously, so the list shows no blank items.

All variants ran in its example app (Expo SDK 59 canary, React Native 0.89.0-rc.4), with the same rows and flings as above. In the patched build, the FlatList patch is applied to `node_modules` with the flag on ([`patches/virtualized-lists-only-0.89.patch`](patches/virtualized-lists-only-0.89.patch)). NitroUI 0.3.0 is listed for reference. Each cell is the median of 3 interleaved rounds; raw data is in [`results/collection-list-comparison`](results/collection-list-comparison).

| Phone · rows | FlatList | **FlatList + patch** | **expo-collection-list** | NitroUI |
|---|---|---|---|---|
| Galaxy A16 · identical (ms/row · s per 1,000 dp) | 20.2 · 0.233 | **13.7** · 0.151 | 14.6 · **0.147** | 10.5 · 0.117 |
| Galaxy A16 · variable | 22.5 · 0.187 | **17.5** · 0.126 | 18.4 · **0.118** | 14.4 · 0.104 |
| TIGER 8 · identical | 18.4 · 0.215 | 13.6 · 0.152 | **13.4 · 0.137** | 9.2 · 0.104 |
| TIGER 8 · variable | 19.8 · 0.157 | **17.8** · 0.120 | 18.3 · **0.110** | 13.0 · 0.084 |
| Janky frames, TIGER 8 (identical / variable) | 0.24% / 0.05% | **0.05% / 0.05%** | 0.62% / 0.23% | 0.32% / 0.05% |

![CPU per row rendered in the expo-collection-list example app](media/ecl-comparison.png)

What the table shows:
- **CPU is a tie.** The patched FlatList costs 1–6% less per row rendered; expo-collection-list costs 3–10% less per distance scrolled, because it renders fewer rows for the same distance. Both use about a third less CPU than stock FlatList.
- **Frames:** equal on the A16. On the TIGER 8, expo-collection-list had more janky frames. Its synchronous renders run on the main thread, and on Android they land one frame late.
- **NitroUI uses 20–30% less CPU than both.** Two very different list designs end at the same cost, so what is left is React Native's cost to render and mount each row (React, creating Fabric nodes, the commit, text layout), not the list strategy.
- **Extreme speeds are not a fair comparison yet.** With the JS fling driver from the demo above (one run), blank area in moving frames was 1.3% patched / 1.1% stock / 10.3% expo-collection-list at 30,000 dp/s, and 7.9% / 36.7% / 18.2% at 60,000 dp/s. But that driver moves the list with `scrollToOffset` from JS, which doesn't exercise expo-collection-list's native synchronous render path, its main strength (no blank items on iOS, by design). A native fling driver is needed to compare this properly.

To reproduce: add [`apps/expo-collection-list/BenchExample.tsx`](apps/expo-collection-list/BenchExample.tsx) to the example app (four `bench*` entries in `App.tsx`). Add a `VIEW` intent filter for the `expo.modules.collectionlist.example` scheme to the generated Android manifest. Then run [`bench/final_ecl.sh`](bench/final_ecl.sh).

## Limits and risks

- **Prototype.**
  - Android only measured. The code is shared JS, so it applies to iOS too, but iOS is unmeasured.
  - Five Android phones (Galaxy A16, OSCAL TIGER 8, moto g57 power, OPPO A6x, OPPO CPH2269 cross-check), not every combination on every phone.
  - One synthetic feed in two shapes; real apps have images, nested lists and `onViewableItemsChanged`.
- **Variable heights.** The estimated scroll range lets a fling pass cells that were never measured. If the user then scrolls back through them, real heights can differ from the estimate and content can shift. With our variable feed the prototype counted 0 such cells, but a list whose row heights vary much more could show it.
- **Pixel-rounding churn, not fixed.**
  - On screens with a fractional density (A16: 2.8125×), Yoga rounds rows to whole pixels by their absolute position.
  - Every time FlatList moves its window, every mounted row's height flips by 1 px. That fired about 28,000 `onLayout` events in 30 s, costing about 11% CPU.
  - The patch shrinks this only because fewer cells are mounted. The real fix is native.
- **Reviews.** Two design and code reviews (by Fable) were addressed:
  - a bound on the gap scan;
  - direction kept while `maintainVisibleContentPosition` corrects the offset;
  - RTL and nested-list exclusions.

## How it was measured

- **Benchmark screens:**
  - RNTester Playground examples `listflat`, `listvar`, `listflash` and `listvarflash` ([`patches/rntester-list-bench-0.89.patch`](patches/rntester-list-bench-0.89.patch), [`apps/rn`](apps/rn)).
  - NitroBench, `MODE = 'list'`, with `VAR_ROWS` set for variable rows ([`apps/nitro-ui`](apps/nitro-ui)).
  - The magenta background shows through wherever no row is drawn.
- **One run** ([`bench/listrun.sh`](bench/listrun.sh)):
  - Launch, wait 6 s, reset `dumpsys gfxinfo`, read every thread's CPU from `/proc/<pid>/task/*/stat`, fling, read again.
  - "Main" is the UI thread, "JS" is `mqt_v_js`, "process" is the whole app.
  - RN lists log their scroll distance (dp) for the per-distance numbers.
- **Interleaving** ([`bench/final2.sh`](bench/final2.sh)): stock, FlashList, patched, NitroUI, then the other feed; three rounds.
- **Blank area:**
  - [`bench/blank.py`](bench/blank.py) reads `screenrecord` videos and [`bench/blank_raw.py`](bench/blank_raw.py) reads sampled `screencap` frames.
  - Blank means scanlines that are magenta across the viewport.
  - Sampled during development on the prototype: 0% blank for patched FlatList on the A16 and the OPPO CPH2269.
- **Devices:** leased from an internal device farm.
  - The TIGER 8 was locked to portrait (`cmd window fixed-to-user-rotation enabled`).
  - AOT-compiled with `cmd package compile -m speed` where the phone allows it.

## Reproduce

React Native (from a checkout at `v0.89.0-rc.5`):

```sh
git apply patches/react-native-0.89-fast-flatlist.patch patches/rntester-list-bench-0.89.patch
yarn install && yarn featureflags && yarn --cwd packages/react-native-codegen build
yarn jest packages/virtualized-lists        # 213 tests, including the new ones
# FlashList for the comparison screen:
npm pack @shopify/flash-list@2.3.3 && mkdir -p packages/rn-tester/node_modules/@shopify && \
  tar xzf shopify-flash-list-2.3.3.tgz && mv package packages/rn-tester/node_modules/@shopify/flash-list
./gradlew :packages:rn-tester:android:app:assembleRelease -PreactNativeArchitectures=arm64-v8a   # stock
# patched build: set enableVirtualizedListDirectionalWindow defaultValue to true in
# packages/react-native/scripts/featureflags/ReactNativeFeatureFlags.config.js, run `yarn featureflags`, build again
```

NitroUI: create a NitroUI 0.3.0 app, replace `src/App.tsx` with [`apps/nitro-ui/App.tsx`](apps/nitro-ui/App.tsx), then run `bun run android --build-only --release`.

Measure, with both apps installed:

```sh
RNP=rn089 NIP=nitro03 bench/final3.sh <adb serial> results/<phone> 3   # expects rn089-{stock,patched}.apk, nitro03-{feed,var}.apk next to it
python3 bench/agg.py results/<phone>
```

## Repo layout

| Path | Contents |
|---|---|
| `patches/react-native-0.89-fast-flatlist.patch` | The patch, against `v0.89.0-rc.5` (`BASE_0.89`) |
| `patches/react-native-main-fast-flatlist.patch` | The same patch plus the flags-cache fix, against `main` (`BASE_main`) |
| `patches/rntester-list-bench-0.89.patch` | Benchmark screens in RNTester |
| `apps/` | Benchmark app sources (RNTester Playground, NitroUI app) |
| `bench/` | Run, interleave, blank-area, profiling, calibration, aggregation and chart scripts |
| `results/final-0.89-refill` | Latest raw results, current patch (RN 0.89.0-rc.5, NitroUI 0.3.0) |
| `results/final-0.89` | First-version raw results |
| `results/collection-list-comparison` | expo-collection-list comparison, run in its example app |
| `results/main-crosscheck` | The same comparison on RN `main` and NitroUI 0.2.1, including the OPPO CPH2269 |
| `results/exploration` | Earlier experiments: window sizes, flags, whole-pixel rows, prototype variants |
| `media/` | Charts and demo videos |
