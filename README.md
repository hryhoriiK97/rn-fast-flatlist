# React Native FlatList: 18–25% less CPU with the same frames, from a JS-only patch

A prototype change to React Native's `VirtualizedList` (`FlatList`, `SectionList`), split the way it would go upstream. The list changes are behind flags (off by default); the Android fix is a plain bug fix:

| Patch | What it does |
|---|---|
| [`0001`](patches/0.89/0001-Android-Send-the-final-scroll-position-when-a-thrott.patch) | **Android ScrollView fix:** with `scrollEventThrottle`, the last scroll position before scrolling stops can be dropped, so JS keeps a stale offset (a missed `onEndReached`). The final position is now sent when scrolling settles, only if the throttle dropped it. Robolectric tests. |
| [`0002`](patches/0.89/0002-VirtualizedList-directional-window-with-an-estimated.patch) | **The list change** (flag `enableVirtualizedListDirectionalWindow`): 3 screens rendered ahead of the scroll direction and 1 behind, refilled in chunks; the scroll range extends past the last measured cell so flings don't stop early; unmeasured cells get monotonic offset estimates. ~150 lines of logic. |
| [`0003`](patches/0.89/0003-VirtualizedList-throttle-scroll-events-with-the-dire.patch) | **Scroll event throttle, experimental** (flag `enableVirtualizedListScrollEventThrottle`): about one scroll event per 30 ms instead of every frame, only when nothing else in the list needs every frame (no `onScroll`, no custom scroll component, no nested list). Our leading suspect for rare blank frames in earlier builds (see below); not proposed until measured on its own. |

All three apply to `v0.89.0-rc.5`; [`react-native-0.89-fast-flatlist.patch`](patches/react-native-0.89-fast-flatlist.patch) is the same as one diff. The list code is JS, so it runs on iOS too, but **only Android has been measured**.

## Results (2026-12-06)

All numbers below come from the exact patch code (the virtualized-lists files of patch `0002`, flag on) against the same build with the flag off. Both builds came from our benchmark checkout of 0.89.0-rc.5, which also carries benchmark-only native and JS changes that are switched off for these runs: React Native's stock scroll handling, no extra Fabric flags. OSCAL TIGER 8 (Unisoc UMS9620, Android 15, low end), release builds of React Native 0.89.0-rc.5, max-speed adb flings, 3 interleaved rounds per cell. Blank area comes from screen recordings, about 4,000 moving frames per run.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/exact-build-dark.png">
  <img alt="Whole-app and JS-thread CPU, FlatList with the flag off vs on, for an image feed, a text feed and a text feed with a busy JS thread" src="media/exact-build-light.png">
</picture>

| Scenario | Whole-app CPU, flag off → on | JS thread, flag off → on | Rows rendered | Janky frames, off / on | Blank area |
|---|---|---|---|---|---|
| **Image feed**¹ | 26.5–27.2 → **21.8–22.1 s (−18%)** | 10.2–10.6 → **6.2–6.4 s (−39%)** | 1,379–1,422 → 1,168–1,197 | 0.02–0.05% / 0.02–0.05% | 0% / 0% |
| **Text feed**² | 34.0–34.2 → **25.4–26.2 s (−25%)** | 16.0–16.2 → **8.7–9.0 s (−45%)** | 2,170–2,184 → 2,011–2,039 | 0.07–0.12% / 0.05–0.08% | 0% / 0% |
| **Text feed, busy JS thread**³ | 40.9–41.5 → **33.4–34.0 s (−18%)** | 22.9–23.7 → **16.7–16.8 s (−29%)** | 2,150–2,167 → 2,032–2,053 | 0.07–0.20% / 0.12–0.18% | 0% / 0% |

¹ Avatar images, a 160 dp photo on every third row, 1–4 lines of text, and the app's own `onScroll` (as most production lists have, so patch `0003` does not apply). ² 2,000 rows of 4 `Text` + 4 `View`, the hardest case: many short rows per second. ³ The app keeps the JS thread busy for 6 ms out of every 16 ms, as an app doing other work while the user scrolls.

- **Blank area: 0% in every frame of all 18 runs**, flag off and on (one low-end phone, 3 rounds per cell). The patch keeps 1.5–3 screens rendered ahead instead of ~10, and that was enough at max finger speed even on this phone with a busy JS thread.
- **Frames: no change.** The janky-frame differences are a few frames out of ~4,000 and go both ways.
- **CPU: 18–25% less for the whole app, 29–45% less on the JS thread** (medians of 3 rounds). The list also renders ~5–15% fewer rows for the same flings. In the busy-JS scenario, the simulated app work is counted in both builds' CPU, so that −18% understates the list's own saving.

Raw data: [`results/2026-12-06/exact-build`](results/2026-12-06/exact-build) (`A_*` flag off, `B_*` flag on, `C_*` a dropped variant with high-priority refill: no blank to fix, 1–3% more CPU).

### Compared with NitroUI

[NitroUI](https://github.com/margelo/nitro-ui) 0.3.0's list renders React rows synchronously on the main thread inside a native `RecyclerView`. Same phone and text feed, measured in an earlier session of the same day:

| TIGER 8, text feed | Whole-app CPU | Janky frames | Slow UI frames | Blank area |
|---|---|---|---|---|
| FlatList, flag off | 34.0–34.2 s | 0.07–0.12% | 2–4 | 0% |
| **FlatList, flag on** | **25.4–26.2 s** | 0.05–0.08% | 1–3 | 0% |
| NitroUI | 18.8–19.1 s | 0.27–0.35% | 11–13 | 0% |

- NitroUI still uses about 25% less CPU. That gap is React Native's per-row cost, not the list: mounting the same rows with no list at all costs ~85% of the patched list's JS-thread CPU cycles. By library (simpleperf, Galaxy A16), the difference is JS execution, allocation and the native renderer; text measuring and drawing cost React Native fewer cycles than NitroUI.
- NitroUI drops more frames: it renders a row synchronously on the main thread when it scrolls into view.

### Where earlier blank frames came from

Earlier benchmark builds combined the patch with extras that are not in `0002`, including a forced 33 ms scroll-event throttle (what patch `0003` does), skipping Android's per-frame scroll-offset state update, and two Fabric flags. Those builds used up to 35% less CPU than stock on the text feed, but showed rare blank areas for 1–3 frames at the start of fast flings (about 0.1% of moving frames, up to ~48% of the screen in the worst frame). The exact patch code shows none. Those builds differed from it in several ways at once, so the cause is not isolated. The 33 ms throttle is our leading hypothesis (the blanks appeared at fling start, where a two-frame-old scroll position costs most), and it is untested on its own; patch `0003` is not proposed until it is. In the image feed, the same extras build showed no blank area either. Those runs are in [`results/2026-12-06`](results/2026-12-06) (`stress_tiger`, `settle`, `catchup`, `leadsync2`, `realfeed2`).

### Tried and dropped (2026-12-06)

Each was measured on the same phones; raw data is in `results/2026-12-06`.

| Idea | Result |
|---|---|
| Wrap each cell in RN's `VirtualView` (sync render when visible) | +21–31% CPU, fewer frames; no blank only at extreme speed |
| Velocity-scaled lead | no blank-area gain |
| Rows on whole pixels (pixel-rounding churn) | no gain on top of the patch |
| Render the whole lead at once when the list falls behind ("catch-up") | no gain as implemented (n=2; it rendered the whole lead exactly when the viewport was already uncovered) |
| Fill both sides at rest ("settle", tested together with catch-up) | no gain as implemented; worst frames looked worse with a busy JS thread, but n=2–4 and confounded |
| 5-screen lead instead of 3 (tested together with catch-up) | no gain as implemented; the only clearly worse arm (worst frames 66–75%) |
| `VirtualView` only for the two spacers (sync fallback) | never fired (0 events); unfinished |
| Memoized cell elements, no subview clipping, view recycling | no gain (clipping off moves the work to RenderThread) |
| Text as a prop instead of a RawText child | −2.5% JS; a separate change, not part of this patch |

### Demo

Fast flings on the patched FlatList (Galaxy A16): [`media/demo/patched_fling_demo.mp4`](media/demo/patched_fling_demo.mp4). Stock (left) vs patched (right) under a JS fling driver at 60,000 dp/s, far beyond a finger: [`media/demo/stock_vs_patched_60k.mp4`](media/demo/stock_vs_patched_60k.mp4).

### Earlier results

Per row rendered, identical / variable rows, first published version of the patch (stock → patched, NitroUI in brackets): moto g57 power 12.3 → 8.6 ms (6.0) / 13.4 → 10.4 ms (7.9); OPPO A6x 18.6 → 14.8 ms (11.0) / 21.7 → 19.5 ms (15.7). Raw data: [`results/final-0.89-refill`](results/final-0.89-refill). The sections below describe the first version in more detail.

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

- **Android only.** The list code is JS and ships to iOS too, but iOS is unmeasured.
- **Blank area** was 0% for the exact patch in every run, but on one low-end phone at max finger speed. A JS-driven fling at 60,000 dp/s (far beyond a finger) does show blank areas, as it does for stock FlatList; a guaranteed fix would need a synchronous fallback for a visible gap.
- **Measured on one low-end phone** (OSCAL TIGER 8) for the exact patch; earlier versions were also measured on a Galaxy A16, moto g57 power and OPPO A6x.
- **Estimated scroll range.** A fling can pass cells that were never measured. Scrolling back through rows whose real heights differ a lot from the estimate can shift content (no shift was seen on our variable and image feeds).
- **The throttle (`0003`) is experimental:** it rarely applies (it is off whenever the app passes `onScroll`), it likely caused the rare blank frames in earlier builds, and with it on, native listeners attached by tag (`Animated.attachNativeEvent`, Reanimated scroll handlers) get ~30 Hz events.
- **Not in these patches:** skipping Android's per-frame scroll-offset state update gave −11% JS, but `measure`, hit testing, `scrollTop` and view culling read that offset during scrolling. An upstreamable version would keep the latest offset where those readers can get it without a commit on every frame.
- **Reviews.** The patches went through five rounds of review by Fable; every finding was fixed or is listed here (see [Review](#review)).

## Review

Independent review by Fable (an AI reviewer) of the final branch, this README and the raw data, 2026-12-06: **7.5 / 10 overall** (direction 8, code quality 8, evidence 7.5, upstream readiness 7, real-user impact 6.5; earlier versions 6 and 6.5).

- **Patch `0001` (Android):** ready to propose (7.5).
- **Patch `0002` (list):** ready as a flagged experiment once ported to `main` (7).
- **Patch `0003` (throttle):** not ready (3); its blank-area effect is unmeasured.
- **What it would take to score higher:** iOS numbers; a mid-range phone on the exact build; a port to `main` with a Fantom test; a measured content shift when scrolling back through never-measured variable-height rows; and four minor items (offsets past a 256-cell gap, the cost of a gap-estimate miss, one possible extra Android event at (0, 0), and the scroll direction never resetting at rest).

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
- **Devices:** leased from a device farm. CPU cycles come from `simpleperf` (`bench/cyc.sh`), which is fair across fast and slow cores; whole-app CPU time from `/proc`.
  - The TIGER 8 was locked to portrait (`cmd window fixed-to-user-rotation enabled`).
  - AOT-compiled with `cmd package compile -m speed` where the phone allows it.

## Reproduce

React Native (from a checkout at `v0.89.0-rc.5`):

```sh
git am patches/0.89/*.patch                 # or: git apply patches/react-native-0.89-fast-flatlist.patch
git apply patches/rntester-list-bench-0.89.patch   # older bench screens; apps/rn/RNTesterPlayground.js has the current ones
yarn install && yarn featureflags && yarn --cwd packages/react-native-codegen build
yarn jest packages/virtualized-lists        # 222 tests, including the new ones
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
| `patches/0.89/` | The three patches, one per planned upstream PR, against `v0.89.0-rc.5` |
| `patches/react-native-0.89-fast-flatlist.patch` | The same three as one diff |
| `patches/react-native-main-fast-flatlist.patch` | The first version plus the flags-cache fix, against `main` (`BASE_main`); not yet updated |
| `patches/rntester-list-bench-0.89.patch` | Benchmark screens in RNTester |
| `apps/` | Benchmark app sources (RNTester Playground, NitroUI app) |
| `bench/` | Run, interleave, blank-area (`blank.py`, `peaks.py`), CPU-cycle (`cyc.sh`), profiling, calibration, aggregation and chart scripts |
| `results/2026-12-06/exact-build` | Latest raw results: the exact patch, flag off vs on (TIGER 8) |
| `results/2026-12-06` | Earlier builds with extras, stress tests and dropped experiments (TIGER 8) |
| `results/final-0.89-refill` | Earlier per-row results (RN 0.89.0-rc.5, NitroUI 0.3.0) |
| `results/final-0.89` | First-version raw results |
| `results/collection-list-comparison` | expo-collection-list comparison, run in its example app |
| `results/main-crosscheck` | The same comparison on RN `main` and NitroUI 0.2.1, including the OPPO CPH2269 |
| `results/exploration` | Earlier experiments: window sizes, flags, whole-pixel rows, prototype variants |
| `media/` | Charts and demo videos |
