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
import {useEffect} from 'react';
import {FlatList, Text, View} from 'react-native';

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

// Rows rendered (renderItem calls), logged with the scroll distance, to compare CPU per row
// rendered with NitroUI (which counts its row renders the same way).
let rowRenders = 0;
const renderFeedRow = ({item}) => {
  rowRenders++;
  return <FeedRow index={item} />;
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

function ListBench({kind}) {
  useEffect(() => {
    console.log('BENCH|list|' + kind + '|mounted|' + performance.now().toFixed(3));
    const id = setInterval(() => {
      console.log('BENCH|scrolled|' + Math.round(scrolled));
      console.log('BENCH|rows|' + rowRenders);
    }, 2000);
    return () => clearInterval(id);
  }, [kind]);
  const variable = kind.startsWith('var');
  const renderItem = variable ? renderVarRow : renderFeedRow;
  const List = kind.endsWith('flash') ? FlashList : FlatList;
  return (
    <View style={{flex: 1, paddingTop: 40, backgroundColor: '#f2f2f2'}}>
      <View style={{flex: 1, backgroundColor: '#ff00ff'}}>
        <List data={LIST_DATA} keyExtractor={listKey} renderItem={renderItem} onScroll={onListScroll} />
      </View>
    </View>
  );
}

const example = (name, kind) => ({title: name, name, render: (): React.Node => <ListBench kind={kind} />});

export const listExamples = [
  example('listflat', 'flat'),
  example('listflash', 'flash'),
  example('listvar', 'var'),
  example('listvarflash', 'varflash'),
];

export default {
  title: 'Playground',
  name: 'playground',
  description: 'Test out new features and ideas.',
  render: (): React.Node => <ListBench kind="flat" />,
};
