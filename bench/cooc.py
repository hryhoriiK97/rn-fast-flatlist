"""Share of JS-thread samples whose stack contains A, and A plus each of several B. Usage: cooc.py perf.data symfs"""
import sys, collections
sys.path.insert(0, sys.argv[3])
from simpleperf_report_lib import ReportLib
lib = ReportLib(); lib.SetRecordFile(sys.argv[1]); lib.SetSymfs(sys.argv[2])
groups = {
 'stateUpdate': 'UIManager::updateState',
 'completeSurface': 'UIManager::completeSurface',
 'createNode': 'UIManager::createNode',
 'dispatchEvent': 'UIManagerBinding::dispatchEvent',
 'layout': 'RootShadowNode::layoutIfNeeded',
 'textMeasure': 'ParagraphShadowNode::measureContent',
 'mount': 'ShadowTree::mount',
 'diff': 'calculateShadowViewMutations',
 'cloneTree': 'ShadowNode::cloneTree',
 'progressState': 'progressState',
 'scrollView': 'ScrollView',
 'stateClone': 'cloneShadowNode',
}
n = 0; c = collections.Counter(); pair = collections.Counter()
while True:
    s = lib.GetNextSample()
    if s is None: break
    if lib.GetThreadName() if hasattr(lib,'GetThreadName') else s.thread_comm != 'mqt_v_js': pass
    if s.thread_comm != 'mqt_v_js': continue
    n += 1
    syms = [lib.GetSymbolOfCurrentSample().symbol_name] + [lib.GetCallChainOfCurrentSample().entries[i].symbol.symbol_name for i in range(lib.GetCallChainOfCurrentSample().nr)]
    have = {g for g, k in groups.items() if any(k in x for x in syms)}
    for g in have: c[g] += 1
    for a in ('stateUpdate', 'completeSurface', 'dispatchEvent'):
        if a in have:
            for b in have - {a}: pair[(a, b)] += 1
print('JS samples', n)
for g, v in c.most_common(): print(f'{100*v/n:5.1f}% {g}')
for (a, b), v in sorted(pair.items()): print(f'  {a} & {b}: {100*v/n:5.1f}%')
