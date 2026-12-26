/* =========================================================
   事前学習サイト：Supabase との同期（GitHub Pages 版だけで読みこむ）
   ・生徒：教室コード（端末ごとに1回）→ 自分の名前をえらぶ → 4けたの番号
   ・記録：この端末の localStorage（miradas- で始まるもの）を、1人1つの記録として保存
   ・設定：先生が決めた 級・授業形態・初期資金 は yobi-set に入れて、アプリが読む
   ・先生：メールでログイン。生徒の登録・設定・記録の読みこみ（window.YOBI.T）
   設定は config.js の window.YOBI_CONFIG（supabaseUrl / supabaseKey）
   ========================================================= */
(function () {
  'use strict';
  const C = window.YOBI_CONFIG || {};
  if (!C.supabaseUrl || !C.supabaseKey || !window.supabase) return;
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, storageKey: 'yobi-auth', autoRefreshToken: true } });
  const ME = 'yobi-me', AT = 'yobi-synced-at', SET = 'yobi-set', SCH = 'yobi-school', VER = 1, APPKEY = 'miradas-money01-v1';
  const SKIP = /^miradas-(money01-(mode|teacher|class|profiles|nocode)|teach|report-notes)/;
  const isMine = k => k && k.startsWith('miradas-') && !SKIP.test(k) && !k.includes(':');
  const isTeacher = () => { try { return localStorage.getItem('miradas-money01-mode') === 'teacher' || sessionStorage.getItem('miradas-money01-mode') === 'teacher'; } catch (e) { return false; } };
  const J = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const me = () => J(ME, null), settings = () => J(SET, null);
  const origSet = Storage.prototype.setItem, origRemove = Storage.prototype.removeItem;
  const rawSet = (k, v) => origSet.call(localStorage, k, v), rawRemove = k => origRemove.call(localStorage, k);
  const take = () => { const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isMine(k)) ls[k] = localStorage.getItem(k); } return ls; };
  const clearMine = () => { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isMine(k)) ks.push(k); } ks.forEach(k => rawRemove(k)); };
  const apply = data => { clearMine(); Object.entries((data && data.ls) || {}).forEach(([k, v]) => { if (isMine(k) && typeof v === 'string') rawSet(k, v); }); };
  const has = data => data && data.ls && Object.keys(data.ls).length > 0;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* 先生が決めた設定をしまう。級が変わったときは、アプリの記録の級も合わせる（変わったら true） */
  function keepSettings(s) {
    if (!s) return false;
    const old = settings() || {}, next = { grade: s.grade, modes: s.modes || [], money: s.money || 1000000, nick: s.nickname || (me() || {}).nick };
    rawSet(SET, JSON.stringify(next));
    let changed = false;
    if (s.grade && s.grade !== old.grade) {
      const db = J(APPKEY, null) || { levels: {}, prefs: {} }; if (!db.levels) db.levels = {}; if (db.grade !== s.grade) { db.grade = s.grade; delete db.cur; rawSet(APPKEY, JSON.stringify(db)); changed = true; }
    }
    if (old.money && old.money !== next.money) changed = true;
    if (JSON.stringify(old.modes || []) !== JSON.stringify(next.modes)) window.dispatchEvent(new Event('yobi-settings'));
    return changed;
  }

  /* ---------- 保存（書いたら3秒後にまとめて送る） ---------- */
  let timer = null, busy = false, again = false;
  let stT = null;
  /* 保存のようす：保存中・オフラインのときだけ出す。「保存ずみ」は2秒で消える */
  const status = t => { const e = document.getElementById('yobiSt'); if (!e) return; e.textContent = t; e.classList.add('on'); e.classList.toggle('warn', /オフライン/.test(t)); clearTimeout(stT); if (t === '保存ずみ') stT = setTimeout(() => e.classList.remove('on'), 2000); };
  async function push() {
    if (!me() || isTeacher()) return;
    if (busy) { again = true; return; }
    busy = true; status('保存中…');
    try {
      const { data, error } = await sb.rpc('save_record', { p_data: { v: VER, ls: take() }, p_ver: VER });
      if (error) throw error;
      rawSet(AT, String(data)); status('保存ずみ');
    } catch (e) {
      const m = (e && e.message) || String(e); status('オフライン（あとで保存）');
      if (/not_joined/i.test(m)) rawRemove(ME);
    } finally { busy = false; if (again) { again = false; schedule(); } }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(push, 3000); }
  Storage.prototype.setItem = function (k, v) { const r = origSet.call(this, k, v); if (this === localStorage && isMine(k)) schedule(); return r; };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) { clearTimeout(timer); push(); } });

  /* ---------- はじめ：記録と設定をそろえる ---------- */
  async function start() {
    if (isTeacher()) return;
    if (!me()) { joinScreen(); return; }
    try {
      const { data: s } = await sb.auth.getSession();
      if (!s || !s.session) { rawRemove(ME); joinScreen('もう一度 入ってね'); return; }
      const { data, error } = await sb.rpc('load_record');
      if (error) throw error;
      if (!data) { rawRemove(ME); joinScreen('もう一度 入ってね'); return; }
      const remoteAt = data.updated_at ? Date.parse(data.updated_at) : 0, localAt = Date.parse(localStorage.getItem(AT) || 0) || 0;
      let reload = false;
      if (has(data.data) && remoteAt > localAt + 1000) { apply(data.data); rawSet(AT, data.updated_at); reload = true; }
      if (keepSettings(data.settings)) reload = true;
      if (reload) { location.reload(); return; }
      status('保存ずみ');
    } catch (e) { status('オフライン'); }
  }

  /* ---------- 生徒の入り口：教室コード → 名前 → 番号 ---------- */
  function joinScreen(msg) {
    css();
    const old = document.getElementById('yobiJoin'); if (old) old.remove();
    const d = document.createElement('div'); d.id = 'yobiJoin'; document.body.appendChild(d);
    const school = localStorage.getItem(SCH);
    if (!school) { askSchool(d, msg); return; }
    pickName(d, school, msg);
  }
  function askSchool(d, msg) {
    d.innerHTML = `<form class="yobi-card" autocomplete="off"><h1>MIRADAS 事前学習</h1>
      <p>はじめに、教室コードを入れてね。<br>（先生にもらった紙に書いてあるよ）</p>
      <label>教室コード<input name="code" required maxlength="8" placeholder="ABC123" autocapitalize="characters" spellcheck="false"></label>
      <div class="err">${esc(msg || '')}</div><button type="submit">つぎへ</button>
      <button type="button" class="t" data-yteach="1">先生はこちら</button></form>`;
    const f = d.querySelector('form'), er = d.querySelector('.err');
    f.addEventListener('submit', async e => {
      e.preventDefault(); const code = f.code.value.trim().toUpperCase(); if (!code) return;
      const b = f.querySelector('button[type=submit]'); b.disabled = true; er.textContent = '';
      try {
        await anon();
        const { data, error } = await sb.rpc('list_students', { p_school: code });
        if (error) throw error;
        if (data && data.error) { er.textContent = '教室コードがちがうよ。もう一度たしかめてね。'; b.disabled = false; return; }
        rawSet(SCH, code); pickName(d, code, '', data.students || []);
      } catch (x) { er.textContent = 'つながりませんでした。インターネットをたしかめてね。'; b.disabled = false; }
    });
    bindTeach(d);
  }
  async function anon() { const { data: s } = await sb.auth.getSession(); if (!s.session) { const r = await sb.auth.signInAnonymously(); if (r.error) throw r.error; } }
  async function pickName(d, school, msg, list) {
    if (!list) {
      d.innerHTML = `<div class="yobi-card"><p>よみこみ中…</p></div>`;
      try { await anon(); const { data, error } = await sb.rpc('list_students', { p_school: school }); if (error) throw error;
        if (data && data.error) { rawRemove(SCH); askSchool(d, '教室コードが変わったみたい。もう一度入れてね。'); return; }
        list = data.students || []; } catch (x) { d.innerHTML = `<div class="yobi-card"><p>つながりませんでした。インターネットをたしかめて、もう一度ひらいてね。</p><button type="button" onclick="location.reload()">もう一度</button></div>`; return; }
    }
    let sel = null;
    d.innerHTML = `<form class="yobi-card wide" autocomplete="off"><h1>自分の名前をえらんでね</h1>
      <div class="yn">${list.map(s => `<button type="button" class="nm" data-id="${esc(s.id)}">${esc(s.nickname)}</button>`).join('') || '<p>まだ名前がありません。先生に登録してもらってね。</p>'}</div>
      <div class="pinbox" hidden><p class="ywho"></p><label class="vh" for="yPin">4けたの番号</label>
        <input id="yPin" name="pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="・・・・" autocomplete="off">
        <button type="submit">はじめる</button></div>
      <div class="err">${esc(msg || '')}</div>
      <p class="s">番号は先生にもらった紙を見てね。ほかの端末に変えるときも、この番号で入るよ。</p>
      <button type="button" class="t" data-yschool="1">教室コードを入れなおす</button>
      <button type="button" class="t" data-yteach="1">先生はこちら</button></form>`;
    const f = d.querySelector('form'), er = d.querySelector('.err'), pb = d.querySelector('.pinbox');
    d.querySelectorAll('.nm').forEach(b => b.addEventListener('click', () => {
      d.querySelectorAll('.nm').forEach(x => x.classList.toggle('on', x === b)); sel = b.dataset.id;
      pb.hidden = false; pb.querySelector('.ywho').textContent = b.textContent + ' さんの 4けたの番号'; er.textContent = ''; f.pin.value = ''; f.pin.focus();
    }));
    d.querySelector('[data-yschool]').addEventListener('click', () => { rawRemove(SCH); askSchool(d); });
    f.addEventListener('submit', async e => {
      e.preventDefault(); if (!sel) return; const pin = f.pin.value.trim();
      if (!/^[0-9]{4}$/.test(pin)) { er.textContent = '番号は 数字4けた だよ'; return; }
      const b = pb.querySelector('button'); b.disabled = true; er.textContent = '';
      try {
        await anon();
        const { data, error } = await sb.rpc('student_login', { p_school: school, p_student: sel, p_pin: pin });
        if (error) throw error;
        if (data.error) {
          er.textContent = data.error === 'wrong_pin' ? `番号がちがうよ（あと${data.left}回）` : data.error === 'locked' ? 'まちがいが多かったので、10分まってね。' : data.error === 'bad_school' ? '教室コードが変わったみたい。入れなおしてね。' : '入れませんでした。先生に聞いてね。';
          b.disabled = false; return;
        }
        rawSet(ME, JSON.stringify({ id: data.student_id, nick: data.nickname }));
        const r = await sb.rpc('load_record');
        if (r.data && has(r.data.data)) { apply(r.data.data); rawSet(AT, r.data.updated_at || ''); }
        else { await push(); }
        keepSettings(Object.assign({ nickname: data.nickname }, (r.data && r.data.settings) || data.settings));
        location.reload();
      } catch (x) { er.textContent = 'つながりませんでした。もう一度ためしてね。'; b.disabled = false; }
    });
    bindTeach(d);
  }
  function bindTeach(d) { d.querySelectorAll('[data-yteach]').forEach(b => b.addEventListener('click', () => { d.remove(); if (window.MIRADAS_ENTER_TEACHER) window.MIRADAS_ENTER_TEACHER(); })); }

  /* この端末から出る：番号をたしかめてから */
  async function logout(pin) {
    if (me()) {
      const { data, error } = await sb.rpc('check_my_pin', { p_pin: pin || '' });
      if (error) return { error: 'つながりませんでした' };
      if (!data) return { error: '番号がちがうよ' };
      clearTimeout(timer); await push();
      await sb.rpc('leave_device');
    }
    await sb.auth.signOut(); clearMine(); [ME, AT, SET].forEach(k => rawRemove(k));
    location.reload(); return { ok: true };
  }

  /* ---------- 先生 ---------- */
  const T = {
    cache: null,
    async session() { const { data } = await sb.auth.getSession(); const u = data.session && data.session.user; return u && !u.is_anonymous ? u : null; },
    async isTeacher() { if (!(await T.session())) return false; const r = await sb.rpc('is_teacher'); return !!r.data; },
    /* ログインしていなければカードを出す。先生として使えれば true */
    ensure() { if (T._p) return T._p; T._p = T.isTeacher().then(ok => ok || teacherLogin()).finally(() => { T._p = null; }); return T._p; },
    async students() { const { data, error } = await sb.rpc('teacher_students'); if (error) throw error; T.cache = data || []; return T.cache; },
    async add(rows) { const { data, error } = await sb.rpc('teacher_add_students', { p_rows: rows }); if (error) throw error; return data; },
    async update(id, patch) { const { error } = await sb.rpc('teacher_update_student', { p_student: id, p_patch: patch }); if (error) throw error; },
    async resetPin(id, pin) { const { error } = await sb.rpc('teacher_reset_pin', { p_student: id, p_pin: pin }); if (error) throw error; },
    async code() { const { data } = await sb.rpc('teacher_school_code'); return data || ''; },
    async saveReport(key, name, d, data) { const { data: id, error } = await sb.rpc('teacher_save_report', { p_key: key, p_name: name, p_date: d, p_data: data }); if (error) throw error; return id; },
    async listReports(key) { const { data, error } = await sb.rpc('teacher_list_reports', { p_key: key || null }); if (error) throw error; return data || []; },
    async deleteReport(id) { const { error } = await sb.rpc('teacher_delete_report', { p_id: id }); if (error) throw error; },
    async logout() { await sb.auth.signOut(); T.cache = null; }
  };
  function teacherLogin() {
    css();
    return new Promise(resolve => {
      const w = document.createElement('div'); w.id = 'yobiT'; document.body.appendChild(w);
      const close = v => { w.remove(); resolve(!!v); };
      const card = h => { w.innerHTML = `<div class="yobi-card" role="dialog" aria-modal="true">${h}<button type="button" id="yTx">とじる</button></div>`; w.querySelector('#yTx').addEventListener('click', () => close(false)); };
      const login = () => {
        card(`<h2>先生のログイン</h2><small>生徒の登録や記録を見るには、先生のアカウントで入ります。</small>
          <input id="yE" type="email" placeholder="メールアドレス" autocomplete="username"><input id="yP" type="password" placeholder="パスワード（8文字以上）" autocomplete="current-password">
          <div class="err" id="yErr"></div><div class="row"><button class="go" id="yIn">ログイン</button><button id="yUp">はじめて登録する</button></div>`);
        const go = async up => {
          const e = w.querySelector('#yE').value.trim(), p = w.querySelector('#yP').value, er = w.querySelector('#yErr'); er.textContent = '';
          if (!e || p.length < 8) { er.textContent = 'メールアドレスと、8文字以上のパスワードを入れてください。'; return; }
          const bs = w.querySelectorAll('#yIn, #yUp'); bs.forEach(x => x.disabled = true);
          const back = location.href.split('#')[0];
          const r = up ? await sb.auth.signUp({ email: e, password: p, options: { emailRedirectTo: back } }) : await sb.auth.signInWithPassword({ email: e, password: p });
          bs.forEach(x => x.disabled = false);
          if (r.error) { const m = r.error.message || '';
            er.textContent = /Invalid login/i.test(m) ? 'メールアドレスかパスワードがちがいます。' : /not confirmed/i.test(m) ? 'まだメールの確認が終わっていません。届いたメールのリンクを開いてください。'
              : /already registered/i.test(m) ? 'このメールは登録ずみです。「ログイン」を押してください。' : /rate|seconds|429/i.test(m) ? '少し時間をおいてから、もう一度押してください。' : m; return; }
          if (up && !r.data.session) { er.textContent = '確認メールを送りました。メールのリンクを開いたら、このページにもどって「ログイン」を押してください（リンク先がエラーになっても、確認は終わっています）。'; return; }
          const t = await sb.rpc('is_teacher'); if (t.data) close(true); else register();
        };
        w.querySelector('#yIn').addEventListener('click', () => go(false)); w.querySelector('#yUp').addEventListener('click', () => go(true));
      };
      const register = () => {
        card(`<h2>先生として登録</h2><small>招待コードは、管理者に聞いてください。</small><input id="yN" placeholder="お名前"><input id="yI" placeholder="招待コード"><div class="err" id="yErr"></div><button class="go" id="yR">登録する</button>`);
        w.querySelector('#yR').addEventListener('click', async () => {
          const r = await sb.rpc('register_teacher', { p_name: w.querySelector('#yN').value, p_invite: w.querySelector('#yI').value });
          if (r.error) { w.querySelector('#yErr').textContent = /bad_invite/.test(r.error.message) ? '招待コードがちがいます。' : r.error.message; return; }
          close(true);
        });
      };
      T.session().then(u => u ? register() : login());
    });
  }

  /* ---------- 見た目 ---------- */
  const CSS = `#yobiJoin{position:fixed;inset:0;z-index:10000;background:linear-gradient(160deg,#e9f1fb,#fff8e6);display:grid;place-items:center;padding:16px;overflow:auto;font-family:'M PLUS Rounded 1c','Zen Maru Gothic','Noto Sans JP',sans-serif;color:#0f264d}
#yobiJoin form,.yobi-card{width:min(440px,100%);background:#fff;border:3px solid #0f264d;border-radius:24px;box-shadow:0 5px 0 #0f264d;padding:22px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}
#yobiJoin form.wide{width:min(560px,100%)}
#yobiJoin h1{margin:0;font-size:24px;text-align:center}#yobiJoin p{margin:0;font-size:14px;line-height:1.7;text-align:center}#yobiJoin p.s{font-size:12.5px;color:#48547c}
#yobiJoin label{display:flex;flex-direction:column;gap:6px;font-weight:800;font-size:15px}
#yobiJoin input{height:56px;border-radius:14px;border:2.5px solid #c4d0e2;padding:0 14px;font:800 22px inherit;font-family:inherit;color:#0f264d;letter-spacing:.1em;text-align:center}
#yobiJoin input:focus{outline:none;border-color:#0f264d}
#yobiJoin button{min-height:56px;border-radius:999px;border:2.5px solid #0f264d;background:#e9b53c;font:900 19px inherit;font-family:inherit;color:#0f264d;box-shadow:0 4px 0 #0f264d;cursor:pointer}
#yobiJoin .yn{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:10px;max-height:46vh;overflow:auto;padding:2px}
#yobiJoin .yn .nm{min-height:54px;border-radius:14px;background:#fff;border-color:#c4d0e2;box-shadow:none;font-size:17px}
#yobiJoin .yn .nm.on{background:#fbf0d2;border-color:#0f264d;box-shadow:0 3px 0 #0f264d}
#yobiJoin .pinbox{display:flex;flex-direction:column;gap:10px;border-top:2px dashed #dfe7f1;padding-top:12px}#yobiJoin .pinbox .ywho{font-weight:800;font-size:16px}
#yobiJoin .vh{position:absolute;left:-9999px}
#yobiJoin button:disabled{opacity:.6}#yobiJoin .err{color:#c4423f;font-weight:800;min-height:1.4em;text-align:center}#yobiJoin .t{font-size:13px;text-align:center;color:#58648a;text-decoration:underline;background:none;border:0;box-shadow:none;min-height:0;height:auto;font-weight:700}
#yobiT{position:fixed;inset:0;z-index:10001;background:rgba(15,38,77,.55);display:grid;place-items:center;padding:16px;font-family:'M PLUS Rounded 1c','Zen Maru Gothic','Noto Sans JP',sans-serif;color:#0f264d}
#yobiT .yobi-card{max-height:90vh;overflow:auto;gap:10px}#yobiT h2{margin:0;font-size:20px}#yobiT input{height:46px;border-radius:12px;border:2px solid #c4d0e2;padding:0 12px;font:16px inherit;font-family:inherit}
#yobiT button{min-height:44px;border-radius:999px;border:2px solid #0f264d;background:#fff;font:800 15px inherit;font-family:inherit;color:#0f264d;padding:0 16px;cursor:pointer}#yobiT button.go{background:#e9b53c}
#yobiT .row{display:flex;gap:8px;flex-wrap:wrap}#yobiT .err{color:#c4423f;font-weight:800;font-size:14px}
#yobiSt{position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:9000;font:800 12px sans-serif;color:#1d6b40;background:#dcf3e4;border-radius:99px;padding:4px 12px;pointer-events:none;opacity:0;transition:opacity .3s}#yobiSt.on{opacity:1}#yobiSt.warn{color:#8a3b00;background:#fde6df}`;
  function css() { if (!document.getElementById('yobiCss')) { const s = document.createElement('style'); s.id = 'yobiCss'; s.textContent = CSS; document.head.appendChild(s); } }

  window.YOBI = { sb, me, settings, logout, push, T };
  const boot = () => { css(); if (!document.getElementById('yobiSt') && me()) { const s = document.createElement('div'); s.id = 'yobiSt'; document.body.appendChild(s); } start(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
