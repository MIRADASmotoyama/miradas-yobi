"""tools/wslook_pack.json の『見てうめる穴うめ』を、1回ずつのパック lessons/<cur>-s<n>.json の slides[].ws に入れる。
   ws.q は穴を ＿＿ にした文（ws.q があるスライドのあとに、ワークシートのスライドが入る）。何回実行しても同じ結果。"""
import json, re, collections
L = json.load(open('tools/wslook_pack.json', encoding='utf-8'))
by = collections.defaultdict(list)
for k, v in L.items():
    if k.startswith('_'): continue
    f, idx = k.rsplit(':', 1); by[f].append((int(idx), v))
for f, items in by.items():
    p = 'lessons/%s.json' % f; d = json.load(open(p, encoding='utf-8'))
    for s in d['slides']:
        if s.get('ws', {}).get('look') and s['ws'].get('_auto'): del s['ws']
    for idx, v in items:
        s = d['slides'][idx]
        q = re.sub(r'\[[^\]]+\]', '＿＿', v['cloze'])
        s['ws'] = {'q': q, 'look': v, '_auto': 1}
    json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f, len(items))
