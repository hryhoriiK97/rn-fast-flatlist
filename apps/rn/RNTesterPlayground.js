/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @noflow
 * @format
 */

// BENCHMARK ONLY: the list screens used to compare FlatList (stock and patched), FlashList v2 and
// NitroUI's List. The same rows are built in NitroBench. The magenta background shows through
// wherever no row is drawn, so screen captures measure blank area.

import {FlashList} from '@shopify/flash-list';
import * as React from 'react';
import {useEffect, useRef} from 'react';
import {FlatList, Image, Text, View} from 'react-native';
import ViewNativeComponent from 'react-native/Libraries/Components/View/ViewNativeComponent';
import {NativeText} from 'react-native/Libraries/Text/TextNativeComponent';

const COLORS = ['#e8d5c4', '#c4d8e8', '#d4e8c4', '#e8c4d8'];
const LIST_DATA = Array.from({length: 2000}, (_, i) => i);

function FeedRow({index}) {
  return (
    <View style={{flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1, backgroundColor: 'white'}}>
      <View style={{width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS[index % 4]}} />
      <View style={{flex: 1, marginLeft: 12}}>
        <Text style={{fontSize: 16, fontWeight: 'bold', color: 'black'}}>{`Row ${index} title 0`}</Text>
        <Text style={{fontSize: 14, color: '#444444'}} numberOfLines={2}>
          {`Body of row ${index}: a couple of words that wrap onto a second line on most phones.`}
        </Text>
        <View style={{flexDirection: 'row', marginTop: 6}}>
          <Text style={{fontSize: 12, color: '#888888'}}>{`${index * 3} likes`}</Text>
          <Text style={{fontSize: 12, color: '#888888', marginLeft: 12}}>{`${index + 1}h`}</Text>
        </View>
      </View>
    </View>
  );
}

// Variable height: 1-4 body lines, and a 120 dp image box on every third row.
const VAR_WORDS = 'a couple of words that wrap onto more lines depending on the row so heights vary across the feed';
function VarRow({index}) {
  const lines = 1 + ((index * 7) % 4);
  const body = `Row ${index}: ` + VAR_WORDS.repeat(lines).slice(0, 40 + lines * 45);
  return (
    <View style={{paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1, backgroundColor: 'white'}}>
      <View style={{flexDirection: 'row'}}>
        <View style={{width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS[index % 4]}} />
        <View style={{flex: 1, marginLeft: 12}}>
          <Text style={{fontSize: 16, fontWeight: 'bold', color: 'black'}}>{`Author ${index}`}</Text>
          <Text style={{fontSize: 14, color: '#444444'}}>{body}</Text>
        </View>
      </View>
      {index % 3 === 0 ? (
        <View style={{height: 120, marginTop: 8, borderRadius: 8, backgroundColor: COLORS[(index + 1) % 4]}} />
      ) : null}
    </View>
  );
}

// EXPERIMENT ONLY (host-direct): the same row built from the native host components, skipping the
// View and Text JS wrappers. TEXT_DEFAULTS are the props Text adds on Android for a plain Text.
const HView = ViewNativeComponent;
const HText = NativeText;
const TEXT_DEFAULTS = {accessible: false, allowFontScaling: true, ellipsizeMode: 'tail'};
function FeedRowHD({index}) {
  return (
    <HView style={{flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1, backgroundColor: 'white'}}>
      <HView style={{width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS[index % 4]}} />
      <HView style={{flex: 1, marginLeft: 12}}>
        <HText {...TEXT_DEFAULTS} style={{fontSize: 16, fontWeight: 'bold', color: 'black'}}>{`Row ${index} title 0`}</HText>
        <HText {...TEXT_DEFAULTS} style={{fontSize: 14, color: '#444444'}} numberOfLines={2}>
          {`Body of row ${index}: a couple of words that wrap onto a second line on most phones.`}
        </HText>
        <HView style={{flexDirection: 'row', marginTop: 6}}>
          <HText {...TEXT_DEFAULTS} style={{fontSize: 12, color: '#888888'}}>{`${index * 3} likes`}</HText>
          <HText {...TEXT_DEFAULTS} style={{fontSize: 12, color: '#888888', marginLeft: 12}}>{`${index + 1}h`}</HText>
        </HView>
      </HView>
    </HView>
  );
}

// REALISTIC: an image feed row: avatar image, title, a body of 1-4 lines, and a 160-high photo on
// every third row.
const AVATARS = [
  require('../../assets/bunny.png'),
  require('../../assets/hawk.png'),
  require('../../assets/flowers.png'),
  require('../../assets/uie_thumb_big.png'),
];
const PHOTO = require('../../assets/hotdog.jpg');
function ImgRow({index}) {
  const lines = 1 + ((index * 7) % 4);
  const body = `Post ${index}: ` + VAR_WORDS.repeat(lines).slice(0, 40 + lines * 45);
  return (
    <View style={{paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1, backgroundColor: 'white'}}>
      <View style={{flexDirection: 'row'}}>
        <Image source={AVATARS[index % 4]} style={{width: 40, height: 40, borderRadius: 20}} />
        <View style={{flex: 1, marginLeft: 12}}>
          <Text style={{fontSize: 16, fontWeight: 'bold', color: 'black'}}>{`Author ${index}`}</Text>
          <Text style={{fontSize: 14, color: '#444444'}}>{body}</Text>
        </View>
      </View>
      {index % 3 === 0 ? (
        <Image source={PHOTO} resizeMode="cover" style={{height: 160, marginTop: 8, borderRadius: 8, width: '100%'}} />
      ) : null}
    </View>
  );
}

// Rows rendered (renderItem calls), logged with the scroll distance, to compare CPU per row
// rendered with NitroUI (which counts its row renders the same way).
let rowRenders = 0;
const renderFeedRow = ({item}) => {
  rowRenders++;
  return <FeedRow index={item} />;
};
const renderFeedRowHD = ({item}) => {
  rowRenders++;
  return <FeedRowHD index={item} />;
};
const renderImgRow = ({item}) => {
  rowRenders++;
  return <ImgRow index={item} />;
};
const renderVarRow = ({item}) => {
  rowRenders++;
  return <VarRow index={item} />;
};
const listKey = item => String(item);

// Total distance scrolled (dp), logged every 2 s, so CPU can be compared per distance.
let scrolled = 0;
let lastOffset = 0;
const onListScroll = e => {
  const y = e.nativeEvent.contentOffset.y;
  scrolled += Math.abs(y - lastOffset);
  lastOffset = y;
};

// Programmatic flings (as in the expo-collection-list bench): each fling starts at the peak speed
// and decays to 5% in 1.6 s; 10 flings. Runs in JS with scrollToOffset every frame.
function useFlingDriver(listRef, peak) {
  useEffect(() => {
    if (!peak) return;
    let offset = 0, raf = 0, fling = 0, t0 = 0, last = 0;
    const k = Math.log(20) / 1.6;
    const start = setTimeout(() => {
      console.log('BENCH|drive|start|' + peak);
      const step = now => {
        if (t0 === 0) { t0 = now; last = now; }
        const t = (now - t0) / 1000;
        const dt = (now - last) / 1000;
        last = now;
        if (t > 1.6) {
          fling++;
          if (fling >= 10) { console.log('BENCH|drive|done|' + Math.round(offset)); return; }
          t0 = now;
        } else {
          offset += peak * Math.exp(-k * t) * dt;
          listRef.current?.scrollToOffset({offset, animated: false});
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, 3000);
    return () => { clearTimeout(start); cancelAnimationFrame(raf); };
  }, [listRef, peak]);
}

const DRIVE_DATA = Array.from({length: 8000}, (_, i) => i);

// kind: [flat|var] + optional 'd' (directional window) + optional 'vv' (VirtualView shells),
// or 'flash'/'varflash'. peak > 0 runs the JS fling driver.
// STRESS: with 'z' in the kind, the app keeps the JS thread busy for 6 ms every 16 ms, as an app
// doing other work (network parsing, analytics) while the user scrolls.
function useBusyJS(enabled) {
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      const t = performance.now();
      while (performance.now() - t < 6) {}
    }, 16);
    return () => clearInterval(id);
  }, [enabled]);
}

function ListBench({kind, peak = 0}) {
  const listRef = useRef(null);
  useFlingDriver(listRef, peak);
  useBusyJS(kind.includes('z'));
  useEffect(() => {
    console.log('BENCH|list|' + kind + '|mounted|' + performance.now().toFixed(3));
    const id = setInterval(() => {
      console.log('BENCH|scrolled|' + Math.round(scrolled));
      console.log('BENCH|rows|' + rowRenders);
      console.log('BENCH|syncfills|' + (globalThis.__vlSyncFills ?? 0) + '|' + (globalThis.__vlSpacerEvents ?? 0));
    }, 2000);
    return () => clearInterval(id);
  }, [kind]);
  const variable = kind.startsWith('var');
  const flash = kind.endsWith('flash');
  const mods = kind.replace(/^(flat|var|img)/, '');
  // Set before the list renders: VirtualizedList reads it at mount.
  globalThis.__vlCfg = flash ? null : {
    directional: mods.startsWith('d'),
    virtualView: mods.includes('vv'),
    velocityLeadSeconds: mods.includes('vl') ? 0.3 : 0,
    velocityBatch: mods.includes('vlb'),
    memoMask: mods.includes('m'),
    memoCells: mods.includes('k'),
    catchUp: mods.includes('u'),
    settle: mods.includes('e'),
    lead: mods.includes('w') ? 5 : undefined,
    syncSpacers: mods.includes('y'),
  };
  globalThis.__rnTextFastPath = mods.includes('x');
  globalThis.__vlCfg = flash ? null : {
    ...globalThis.__vlCfg,
  };
  // Fixed row heights: 96 dp is 270 px on the A16 (2.8125x), 96.89 dp is fractional.
  const rowHeight = mods.includes('px') ? 96 : mods.includes('fr') ? 96.89 : 0;
  const baseRender = kind.startsWith('img') ? renderImgRow : variable ? renderVarRow : !flash && mods.includes('h') ? renderFeedRowHD : renderFeedRow;
  const renderItem = React.useMemo(
    () =>
      rowHeight
        ? info => <View style={{height: rowHeight, overflow: 'hidden'}}>{baseRender(info)}</View>
        : baseRender,
    [rowHeight, baseRender],
  );
  const List = flash ? FlashList : FlatList;
  return (
    <View style={{flex: 1, paddingTop: 40, backgroundColor: '#f2f2f2'}}>
      <View style={{flex: 1, backgroundColor: '#ff00ff'}}>
        <List ref={listRef} data={peak ? DRIVE_DATA : LIST_DATA} keyExtractor={listKey} renderItem={renderItem} onScroll={onListScroll}
          scrollEventThrottle={mods.includes('t5') ? 50 : mods.includes('t3') ? 33 : undefined}
          {...(mods.includes('nc') ? {removeClippedSubviews: false} : null)} />
      </View>
    </View>
  );
}


const MemoFeedRow = React.memo(FeedRow);
const MemoFeedRowHD = React.memo(FeedRowHD);
// FLOOR: no list. Mounts the same rows, 10 every 200 ms from 6 s after mount (~1,550 rows in
// ~31 s, about what the lists render during the fling run), keeping the last 30 mounted.
function FloorBench({hd, textFast = false}) {
  globalThis.__rnTextFastPath = textFast;
  const [end, setEnd] = React.useState(0);
  useEffect(() => {
    console.log('BENCH|list|floor' + (hd ? 'h' : '') + '|mounted|' + performance.now().toFixed(3));
    const log = setInterval(() => {
      console.log('BENCH|scrolled|0');
      console.log('BENCH|rows|' + rowRenders);
    }, 2000);
    let tick = null;
    const start = setTimeout(() => {
      tick = setInterval(() => setEnd(e => (e >= 1550 ? e : e + 10)), 200);
    }, 6000);
    return () => { clearInterval(log); clearTimeout(start); if (tick) clearInterval(tick); };
  }, [hd]);
  const Row = hd ? MemoFeedRowHD : MemoFeedRow;
  const rows = [];
  useEffect(() => {
    rowRenders = end; // rows created so far
  }, [end]);
  for (let i = Math.max(0, end - 30); i < end; i++) {
    rows.push(<Row key={i} index={i} />);
  }
  return (
    <View style={{flex: 1, paddingTop: 40, backgroundColor: '#f2f2f2'}}>
      <View style={{flex: 1, overflow: 'hidden', backgroundColor: '#ff00ff'}}>{rows}</View>
    </View>
  );
}

const example = (name, kind, peak = 0) => ({title: name, name, render: (): React.Node => <ListBench kind={kind} peak={peak} />});

export const listExamples = [
  {title: 'listfloor', name: 'listfloor', render: (): React.Node => <FloorBench hd={false} />},
  {title: 'listfloorh', name: 'listfloorh', render: (): React.Node => <FloorBench hd={true} />},
  {title: 'listfloorx', name: 'listfloorx', render: (): React.Node => <FloorBench hd={false} textFast={true} />},
  example('listflash', 'flash'),
  example('listvarflash', 'varflash'),
  ...['dmt3uwy', 'dmt3zuwy', 'dmt3uewy', 'dmt3zuewy', 'dmt3uew', 'dmt3zuew', 'dmt3uw', 'dmt3zuw', 'dmt3ue', 'dmt3zue', 'dmt3u', 'dmt3zu', 'z', 'dmt3z', 'dmt3x', 'dmt3k', 'dmt3nc', 'dmt3', 'dmt5', 'dmh', 'dh', 'h', 'dm', 'm', 'dpx', 'dfr', 'dvl', 'dvlb'].flatMap(m => [
    example('listflat' + m, 'flat' + m),
    example('drive30' + m, 'flat' + m, 30000),
    example('drive60' + m, 'flat' + m, 60000),
  ]),
  ...['', 'du', 'due', 'dmt3ue'].map(m => example('listimg' + m, 'img' + m)),
  ...['', 'd', 'vv', 'dvv'].flatMap(m => [
    example('listflat' + m, 'flat' + m),
    example('listvar' + m, 'var' + m),
    example('drive30' + m, 'flat' + m, 30000),
    example('drive60' + m, 'flat' + m, 60000),
  ]),
];

export default {
  title: 'Playground',
  name: 'playground',
  description: 'Test out new features and ideas.',
  render: (): React.Node => <ListBench kind="flat" />,
};
