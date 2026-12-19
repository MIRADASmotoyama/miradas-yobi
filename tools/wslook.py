"""tools/wslook.json の『見てうめる穴うめ』を lessons/<cur>.json の slides[].ws.look に入れる（wsdata.py のあとに実行）。"""
import json
L = json.load(open('tools/wslook.json', encoding='utf-8'))
by = {}
for k, v in L.items():
    if k.startswith('_'): continue
    cur, no, idx = k.split(':'); by.setdefault(cur, []).append((int(no), int(idx), v))
for cur, items in by.items():
    p = 'lessons/%s.json' % cur; d = json.load(open(p, encoding='utf-8'))
    for no, idx, v in items:
        pk = next(x for x in d['packs'] if x['no'] == no); s = pk['slides'][idx]
        assert s.get('ws'), k; s['ws']['look'] = v
    json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(cur, len(items))
