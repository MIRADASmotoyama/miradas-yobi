"""作業フォルダ（/home/claude/live）の公開ファイルを、GitHub Pages 用のこのリポジトリへコピーする。
   index.html には config.js・supabase-js・sync.js を読みこむ3行を足す（Claude のページ版には足さない）。
   使い方: python3 tools/build_gh.py /home/claude/live /tmp/remote_files.json"""
import json, os, shutil, sys, hashlib
SRC, LIST = sys.argv[1], sys.argv[2]
DST = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = [f['path'] for f in json.load(open(LIST))]
extra = ['tools/wslook.json', 'tools/wslook.py', 'lessons/GUIDE.md']
missing = []
for p in sorted(set(files + extra)):
    s = os.path.join(SRC, p)
    if not os.path.exists(s): missing.append(p); continue
    d = os.path.join(DST, p); os.makedirs(os.path.dirname(d), exist_ok=True)
    if p == 'index.html':
        h = open(s, encoding='utf-8').read()
        tag = '<script src="config.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>\n<script src="sync.js"></script>\n'
        i = h.index('<head>') + len('<head>')
        h = h[:i] + '\n' + tag + h[i:]
        open(d, 'w', encoding='utf-8').write(h)
    else:
        shutil.copyfile(s, d)
open(os.path.join(DST, '.nojekyll'), 'w').close()
print('copied', len(set(files + extra)) - len(missing), 'missing', len(missing))
json.dump(missing, open('/tmp/gh_missing.json', 'w'), ensure_ascii=False)
