"""Bucket active Hermes samples by self function and by inclusive 'owner'. Usage: jsbuckets.py <profile>"""
import collections, json, sys
d = json.load(open(sys.argv[1])); fr = d['stackFrames']
def stack(fid):
    out = []
    while fid is not None and str(fid) in fr:
        f = fr[str(fid)]; out.append(f.get('name', '') + ' @' + f.get('category', '')); fid = f.get('parent')
    return out
self_c = collections.Counter(); incl = collections.Counter(); n = 0; idle = 0
for s in d['samples']:
    st = stack(s.get('sf'))
    if not st or st[0].startswith('[root]'): idle += 1; continue
    n += 1; self_c[st[0].split(' @')[0]] += 1
    for name in set(x.split(' @')[0] for x in st): incl[name] += 1
print(f"active {n} idle {idle}")
print("-- top self"); [print(f"  {100*c/n:5.1f}% {k}") for k, c in self_c.most_common(25)]
print("-- top inclusive"); [print(f"  {100*c/n:5.1f}% {k}") for k, c in incl.most_common(60)]
