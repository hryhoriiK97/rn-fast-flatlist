"""Self-time categories of a Hermes profile (host functions excluded = native). Usage: jscat.py profile"""
import collections, json, sys, re
d = json.load(open(sys.argv[1])); fr = d['stackFrames']
def stack(fid):
    out = []
    while fid is not None and str(fid) in fr:
        f = fr[str(fid)]; out.append((f.get('name', ''), f.get('category', ''), f.get('line'), f.get('url', ''))); fid = f.get('parent')
    return out
cats = collections.Counter(); n = 0; owners = collections.Counter()
RENDERER_PROPS = {'addNestedProperty','addProperties','diffProperties','diffNestedProperty','diffNestedArrayProperty','addNestedArrayProperty','fastAddProperties','fastDiffProperties','create','diff','clearNestedProperty','removeProperties','defaultDiffer','restoreDeletedValuesInNestedArray','flattenStyle'}
RN_COMPONENTS = {'TextImpl','View','View_withRef','ViewImpl','Text','TextAncestorContext','processColor','normalizeColor','useTextPressability','TextLegacy','NativeText','processColorArray','processTransform','processAspectRatio','processFontVariant','flattenStyle','splitLayoutProps'}
for s in d['samples']:
    st = stack(s.get('sf'))
    if not st or st[0][0].startswith('[root]'): continue
    n += 1
    name = st[0][0]
    names = [x[0] for x in st]
    if name.startswith('[HostFunction]'):
        c = 'native: ' + name.split('] ')[1]
    elif name.startswith('[GC') : c = 'GC'
    elif name in RENDERER_PROPS: c = 'RN renderer props (attribute payload)'
    elif name in RN_COMPONENTS: c = 'RN View/Text JS'
    elif any(x in ('_onScroll','_onCellLayout','_updateCellsToRender','_scheduleCellsToRenderUpdate','_computeCellsUpdate','render','_pushCells','_onLayout','_updateViewableItems','_maybeCallOnEdgeReached','_computeBlankness') for x in names[:3]) and any('VirtualizedList' in (x[3] or '') or x[0] in ('_pushCells','_onScroll') for x in st[:4]):
        c = 'FlatList code'
    elif name in ('FeedRow','renderFeedRow','renderItem'): c = 'app row'
    elif any(x in ('dispatchEvent','dispatchNativeEvent','batchedUpdates$1','dispatchTrustedEvent','processResponderEvent','extractEvents','runEventsInBatch') for x in names[:6]): c = 'RN event system'
    else: c = 'React reconciler/other'
    cats[c] += 1
for k, v in cats.most_common(20): print(f'{100*v/n:5.1f}% {k}')
print('active', n)
