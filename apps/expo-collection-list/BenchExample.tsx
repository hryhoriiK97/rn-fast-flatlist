// BENCHMARK ONLY: the same screens as RNTester's list bench (rn-fast-flatlist), to compare
// CollectionList with FlatList in one app. The magenta background shows through wherever no row is
// drawn. Logs the scroll distance and the number of rows rendered (renderItem calls) every 2 s.
import { CollectionList } from 'expo-collection-list';
import { useEffect } from 'react';
import { FlatList, Text, View } from 'react-native';

const COLORS = ['#e8d5c4', '#c4d8e8', '#d4e8c4', '#e8c4d8'];
const LIST_DATA = Array.from({ length: 2000 }, (_, i) => i);

function FeedRow({ index }: { index: number }) {
  return (
    <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1, backgroundColor: 'white' }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS[index % 4] }} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ fontSize: 16, fontWeight: 'bold', color: 'black' }}>{`Row ${index} title 0`}</Text>
        <Text style={{ fontSize: 14, color: '#444444' }} numberOfLines={2}>
          {`Body of row ${index}: a couple of words that wrap onto a second line on most phones.`}
        </Text>
        <View style={{ flexDirection: 'row', marginTop: 6 }}>
          <Text style={{ fontSize: 12, color: '#888888' }}>{`${index * 3} likes`}</Text>
          <Text style={{ fontSize: 12, color: '#888888', marginLeft: 12 }}>{`${index + 1}h`}</Text>
        </View>
      </View>
    </View>
  );
}

const VAR_WORDS = 'a couple of words that wrap onto more lines depending on the row so heights vary across the feed';
function VarRow({ index }: { index: number }) {
  const lines = 1 + ((index * 7) % 4);
  const body = `Row ${index}: ` + VAR_WORDS.repeat(lines).slice(0, 40 + lines * 45);
  return (
    <View style={{ paddingHorizontal: 12, paddingVertical: 8, marginBottom: 1, backgroundColor: 'white' }}>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS[index % 4] }} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: 'black' }}>{`Author ${index}`}</Text>
          <Text style={{ fontSize: 14, color: '#444444' }}>{body}</Text>
        </View>
      </View>
      {index % 3 === 0 ? (
        <View style={{ height: 120, marginTop: 8, borderRadius: 8, backgroundColor: COLORS[(index + 1) % 4] }} />
      ) : null}
    </View>
  );
}

let rowRenders = 0;
let scrolled = 0;
let lastOffset = 0;
const renderFeedRow = ({ item }: { item: number }) => {
  rowRenders++;
  return <FeedRow index={item} />;
};
const renderVarRow = ({ item }: { item: number }) => {
  rowRenders++;
  return <VarRow index={item} />;
};
const onListScroll = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
  const y = e.nativeEvent.contentOffset.y;
  scrolled += Math.abs(y - lastOffset);
  lastOffset = y;
};
const listKey = (item: number) => String(item);

function Bench({ kind }: { kind: 'eclFeed' | 'eclVar' | 'flatFeed' | 'flatVar' }) {
  useEffect(() => {
    console.log('BENCH|list|' + kind + '|mounted|' + performance.now().toFixed(3));
    const id = setInterval(() => {
      console.log('BENCH|scrolled|' + Math.round(scrolled));
      console.log('BENCH|rows|' + rowRenders);
    }, 2000);
    return () => clearInterval(id);
  }, [kind]);
  const variable = kind.endsWith('Var');
  const renderItem = variable ? renderVarRow : renderFeedRow;
  return (
    <View style={{ flex: 1, paddingTop: 40, backgroundColor: '#f2f2f2' }}>
      <View style={{ flex: 1, backgroundColor: '#ff00ff' }}>
        {kind.startsWith('ecl') ? (
          <CollectionList
            data={LIST_DATA}
            keyExtractor={listKey}
            renderItem={renderItem}
            onScroll={onListScroll}
            estimatedItemSize={variable ? 130 : 97}
            style={{ flex: 1 }}
          />
        ) : (
          <FlatList data={LIST_DATA} keyExtractor={listKey} renderItem={renderItem} onScroll={onListScroll} />
        )}
      </View>
    </View>
  );
}

export const BenchEclFeed = () => <Bench kind="eclFeed" />;
export const BenchEclVar = () => <Bench kind="eclVar" />;
export const BenchFlatFeed = () => <Bench kind="flatFeed" />;
export const BenchFlatVar = () => <Bench kind="flatVar" />;
