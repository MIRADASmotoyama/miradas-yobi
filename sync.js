/* =========================================================
   事前学習サイト：Supabase との同期（GitHub Pages 版だけで読みこむ）
   ・生徒：クラスコード＋ニックネーム＋4けたの番号で入る（匿名ログイン＋join_class）
   ・記録：この端末の localStorage（miradas- で始まるもの）を、そのまま1人1つの記録として保存
   ・先生：メールでログインし、クラスを作る・記録を読みこむ
   設定は config.js の window.YOBI_CONFIG（supabaseUrl / supabaseKey）
   ========================================================= */
(function () {
  'use strict';
  const C = window.YOBI_CONFIG || {};
  if (!C.supabaseUrl || !C.supabaseKey || !window.supabase) return;
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, storageKey: 'yobi-auth', autoRefreshToken: true } });
  const ME = 'yobi-me', AT = 'yobi-synced-at', VER = 1;
  const SKIP = /^miradas-(money01-(mode|teacher|class|profiles|nocode)|teach|report-notes)/;
  const isMine = k => k && k.startsWith('miradas-') && !SKIP.test(k) && !k.includes(':');
  const isTeacher = () => { try { return localStorage.getItem('miradas-money01-mode') === 'teacher' || sessionStorage.getItem('miradas-money01-mode') === 'teacher'; } catch (e) { return false; } };
  const me = () => { try { return JSON.parse(localStorage.getItem(ME) || 'null'); } catch (e) { return null; } };
  const origSet = Storage.prototype.setItem, origRemove = Storage.prototype.removeItem;
  const rawSet = (k, v) => origSet.call(localStorage, k, v), rawRemove = k => origRemove.call(localStorage, k);
  const take = () => { const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isMine(k)) ls[k] = localStorage.getItem(k); } return ls; };
  const clearMine = () => { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isMine(k)) ks.push(k); } ks.forEach(k => rawRemove(k)); };
  const apply = data => { clearMine(); Object.entries((data && data.ls) || {}).forEach(([k, v]) => { if (isMine(k) && typeof v === 'string') rawSet(k, v); }); };
  const has = data => data && data.ls && Object.keys(data.ls).length > 0;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 保存（書いたら3秒後にまとめて送る） ---------- */
  let timer = null, busy = false, again = false, lastErr = '';
  const status = t => { const e = document.getElementById('yobiSt'); if (e) e.textContent = t; };
  async function push() {
    if (!me() || isTeacher()) return;
    if (busy) { again = true; return; }
    busy = true; status('保存中…');
    try {
      const { data, error } = await sb.rpc('save_record', { p_data: { v: VER, ls: take() }, p_ver: VER });
      if (error) throw error;
      rawSet(AT, String(data)); lastErr = ''; status('保存ずみ');
    } catch (e) {
      lastErr = (e && e.message) || String(e); status('オフライン（あとで保存）');
      if (/not_joined|JWT|session/i.test(lastErr)) { rawRemove(ME); }
    } finally { busy = false; if (again) { again = false; schedule(); } }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(push, 3000); }
  Storage.prototype.setItem = function (k, v) { const r = origSet.call(this, k, v); if (this === localStorage && isMine(k)) schedule(); return r; };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) { clearTimeout(timer); push(); } });

  /* ---------- はじめ：記録をそろえる ---------- */
  async function start() {
    if (isTeacher()) return;
    const m = me();
    if (!m) { joinScreen(); return; }
    try {
      const { data: s } = await sb.auth.getSession();
      if (!s || !s.session) { rawRemove(ME); joinScreen('もう一度入ってね'); return; }
      const { data, error } = await sb.rpc('load_record');
      if (error) throw error;
      if (!data) { rawRemove(ME); joinScreen('もう一度入ってね'); return; }
      const remoteAt = data.updated_at ? Date.parse(data.updated_at) : 0, localAt = Date.parse(localStorage.getItem(AT) || 0) || 0;
      if (has(data.data) && remoteAt > localAt + 1000) { apply(data.data); rawSet(AT, data.updated_at); location.reload(); return; }
      status('保存ずみ');
    } catch (e) { status('オフライン'); }
  }

  /* ---------- 生徒：入る画面 ---------- */
  const CSS = `#yobiJoin{position:fixed;inset:0;z-index:10000;background:linear-gradient(160deg,#e9f1fb,#fff8e6);display:grid;place-items:center;padding:16px;font-family:'M PLUS Rounded 1c','Zen Maru Gothic','Noto Sans JP',sans-serif;color:#0f264d}
#yobiJoin form,.yobi-card{width:min(420px,100%);background:#fff;border:3px solid #0f264d;border-radius:24px;box-shadow:0 5px 0 #0f264d;padding:22px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}
#yobiJoin h1{margin:0;font-size:24px;text-align:center}#yobiJoin p{margin:0;font-size:14px;line-height:1.7;text-align:center}
#yobiJoin label{display:flex;flex-direction:column;gap:6px;font-weight:800;font-size:15px}
#yobiJoin input{height:54px;border-radius:14px;border:2.5px solid #c4d0e2;padding:0 14px;font:800 20px inherit;font-family:inherit;color:#0f264d;letter-spacing:.06em}
#yobiJoin input:focus{outline:none;border-color:#0f264d}
#yobiJoin button{height:56px;border-radius:999px;border:2.5px solid #0f264d;background:#e9b53c;font:900 19px inherit;font-family:inherit;color:#0f264d;box-shadow:0 4px 0 #0f264d;cursor:pointer}
#yobiJoin button:disabled{opacity:.6}#yobiJoin .err{color:#c4423f;font-weight:800;min-height:1.4em}#yobiJoin .t{font-size:13px;text-align:center;color:#58648a;text-decoration:underline;background:none;border:0;box-shadow:none;height:auto;font-weight:700}
#yobiSt{position:fixed;right:8px;top:4px;z-index:9000;font:700 11px sans-serif;color:#58648a;background:rgba(255,255,255,.85);border-radius:99px;padding:2px 8px;pointer-events:none}
#yobiT{position:fixed;inset:0;z-index:10001;background:rgba(15,38,77,.45);display:grid;place-items:center;padding:16px;font-family:'Noto Sans JP',sans-serif;color:#0f264d}
#yobiT .yobi-card{max-height:90vh;overflow:auto;gap:10px}#yobiT h2{margin:0;font-size:20px}#yobiT input,#yobiT select{height:46px;border-radius:12px;border:2px solid #c4d0e2;padding:0 12px;font:16px inherit;font-family:inherit}
#yobiT button{min-height:46px;border-radius:999px;border:2px solid #0f264d;background:#fff;font:800 15px inherit;font-family:inherit;cursor:pointer;padding:0 16px}#yobiT button.go{background:#e9b53c}
#yobiT .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#yobiT .cls{border:2px solid #dfe7f1;border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
#yobiT .cls b{font-size:16px}#yobiT .code{font:900 22px monospace;letter-spacing:.12em;background:#fff8e6;border-radius:8px;padding:2px 10px}#yobiT .err{color:#c4423f;font-weight:700;min-height:1.2em}#yobiT small{color:#58648a}`;
  function css() { if (!document.getElementById('yobiCss')) { const s = document.createElement('style'); s.id = 'yobiCss'; s.textContent = CSS; document.head.appendChild(s); } }
  function joinScreen(msg) {
    css();
    const d = document.createElement('div'); d.id = 'yobiJoin';
    d.innerHTML = `<form autocomplete="off"><h1>MIRADAS 事前学習</h1><p>先生に教えてもらった クラスコードと、自分の なまえ・ばんごうで 入ろう。</p>
      <label>クラスコード<input name="code" maxlength="6" autocapitalize="characters" required placeholder="ABC123"></label>
      <label>なまえ（ニックネーム）<input name="nick" maxlength="16" required></label>
      <label>4けたの ばんごう<input name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required type="password"></label>
      <p><small>はじめての人は、すきな4けたを きめてね。わすれないように メモしよう。</small></p>
      <div class="err" role="alert">${esc(msg || '')}</div><button type="submit">はじめる</button>
      <button type="button" class="t" id="yobiTeach">先生はこちら</button></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'), er = d.querySelector('.err');
    f.code.addEventListener('input', () => { f.code.value = f.code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    d.querySelector('#yobiTeach').addEventListener('click', () => { d.remove(); alert('メニューの「塾の先生の方へ」から先生モードに入ってください。クラスの記録は「クラスの記録をまとめて見る」→「クラスのDBから読みこむ」で見られます。'); });
    f.addEventListener('submit', async e => {
      e.preventDefault(); const bt = f.querySelector('button[type=submit]'); bt.disabled = true; er.textContent = '';
      try {
        let { data: s } = await sb.auth.getSession();
        if (!s || !s.session) { const r = await sb.auth.signInAnonymously(); if (r.error) throw r.error; }
        const { data, error } = await sb.rpc('join_class', { p_code: f.code.value, p_nickname: f.nick.value, p_pin: f.pin.value });
        if (error) throw error;
        if (data && data.error) {
          er.textContent = ({ class_not_found: 'クラスコードが ちがうよ', wrong_pin: `ばんごうが ちがうよ（あと${data.left}回）`, locked: 'まちがいが多いので、10分たってから やってね', bad_pin_format: 'ばんごうは 4けたの数字だよ', bad_nickname: 'なまえを 入れてね' })[data.error] || 'うまくいかなかったよ';
          bt.disabled = false; return;
        }
        rawSet(ME, JSON.stringify({ id: data.student_id, nick: data.nickname, cls: data.class_name, code: data.class_code }));
        const rec = await sb.rpc('load_record');
        const remote = rec.data && rec.data.data;
        if (has(remote)) { apply(remote); rawSet(ME, JSON.stringify({ id: data.student_id, nick: data.nickname, cls: data.class_name, code: data.class_code })); rawSet(AT, rec.data.updated_at || new Date().toISOString()); }
        else { const own = take(); if (Object.keys(own).length) { const r2 = await sb.rpc('save_record', { p_data: { v: VER, ls: own }, p_ver: VER }); if (!r2.error) rawSet(AT, String(r2.data)); } }
        location.reload();
      } catch (x) { er.textContent = '通信できなかったよ。もう一度やってね'; bt.disabled = false; }
    });
    setTimeout(() => f.code.focus(), 50);
  }

  /* ---------- ログアウト（この端末から） ---------- */
  async function logout() {
    clearTimeout(timer); await push();
    try { await sb.rpc('leave_device'); } catch (e) {}
    try { await sb.auth.signOut(); } catch (e) {}
    clearMine(); rawRemove(ME); rawRemove(AT); location.reload();
  }

  /* ---------- 先生：ログイン・クラス・記録の読みこみ ---------- */
  function teacherPanel() {
    css();
    return new Promise(resolve => {
      const w = document.createElement('div'); w.id = 'yobiT'; document.body.appendChild(w);
      const close = v => { w.remove(); resolve(v || null); };
      const card = h => { w.innerHTML = `<div class="yobi-card">${h}<button type="button" id="yTx">とじる</button></div>`; w.querySelector('#yTx').addEventListener('click', () => close()); };
      async function login() {
        card(`<h2>先生のログイン</h2><input id="yE" type="email" placeholder="メールアドレス" autocomplete="username"><input id="yP" type="password" placeholder="パスワード（8文字以上）" autocomplete="current-password">
          <div class="err" id="yErr"></div><div class="row"><button class="go" id="yIn">ログイン</button><button id="yUp">はじめて登録する</button></div>`);
        const go = async up => { const e = w.querySelector('#yE').value.trim(), p = w.querySelector('#yP').value, er = w.querySelector('#yErr'); er.textContent = '';
          if (!e || p.length < 8) { er.textContent = 'メールアドレスと、8文字以上のパスワードを入れてください。'; return; }
          const bs = w.querySelectorAll('#yIn, #yUp'); bs.forEach(x => x.disabled = true);
          const back = location.href.split('#')[0];
          const r = up ? await sb.auth.signUp({ email: e, password: p, options: { emailRedirectTo: back } }) : await sb.auth.signInWithPassword({ email: e, password: p });
          bs.forEach(x => x.disabled = false);
          if (r.error) { const m = r.error.message || '';
            er.textContent = /Invalid login/i.test(m) ? 'メールアドレスかパスワードがちがいます。' : /not confirmed/i.test(m) ? 'まだメールの確認が終わっていません。届いたメールのリンクを開いてください。'
              : /already registered/i.test(m) ? 'このメールは登録ずみです。「ログイン」を押してください。' : /rate|seconds|429/i.test(m) ? '少し時間をおいてから、もう一度押してください。' : m; return; }
          if (up && !r.data.session) { er.textContent = '確認メールを送りました。メールのリンクを開いたら、このページにもどって「ログイン」を押してください（リンク先がエラーになっても、確認は終わっています）。'; return; }
          home(); };
        w.querySelector('#yIn').addEventListener('click', () => go(false)); w.querySelector('#yUp').addEventListener('click', () => go(true));
      }
      async function register() {
        card(`<h2>先生として登録</h2><small>招待コードは、管理者に聞いてください。</small><input id="yN" placeholder="お名前"><input id="yI" placeholder="招待コード"><div class="err" id="yErr"></div><button class="go" id="yR">登録する</button>`);
        w.querySelector('#yR').addEventListener('click', async () => { const r = await sb.rpc('register_teacher', { p_name: w.querySelector('#yN').value, p_invite: w.querySelector('#yI').value });
          if (r.error) { w.querySelector('#yErr').textContent = /bad_invite/.test(r.error.message) ? '招待コードがちがいます' : r.error.message; return; } home(); });
      }
      async function home() {
        const { data: s } = await sb.auth.getSession();
        if (!s || !s.session || (s.session.user && s.session.user.is_anonymous)) { login(); return; }
        const t = await sb.rpc('is_teacher'); if (!t.data) { register(); return; }
        const { data: cls } = await sb.from('classes').select('id, code, name, created_at').order('created_at');
        card(`<h2>クラス</h2>${(cls || []).map(c => `<div class="cls"><div class="row"><b>${esc(c.name)}</b><span class="code">${esc(c.code)}</span></div>
            <div class="row"><button class="go" data-load="${c.id}">記録を読みこむ</button><button data-stu="${c.id}">生徒と番号</button></div><div data-box="${c.id}"></div></div>`).join('') || '<small>まだクラスがありません。</small>'}
          <div class="row"><input id="yC" placeholder="新しいクラスの名前（例：本山 土曜10時）"><button id="yMk">つくる</button></div>
          <div class="row"><button id="yOut">ログアウト</button></div>`);
        w.querySelector('#yMk').addEventListener('click', async () => { const n = w.querySelector('#yC').value.trim(); if (!n) return; await sb.rpc('create_class', { p_name: n }); home(); });
        w.querySelector('#yOut').addEventListener('click', async () => { await sb.auth.signOut(); login(); });
        w.querySelectorAll('[data-load]').forEach(b => b.addEventListener('click', async () => {
          b.disabled = true; b.textContent = '読みこみ中…';
          const { data, error } = await sb.rpc('teacher_class_records', { p_class: b.dataset.load });
          if (error) { b.textContent = '読みこめませんでした'; return; }
          close((data || []).map(r => { const ls = (r.data && r.data.ls) || {}; const P = k => { try { return JSON.parse(ls[k] || 'null'); } catch (e) { return null; } };
            return { app: 'miradas-money01', ver: 2, name: r.nickname, exportedAt: r.updated_at, db: P('miradas-money01-v1') || {}, maps: P('miradas-moneymap-v1') || { maps: {} }, _sid: r.student_id }; }));
        }));
        w.querySelectorAll('[data-stu]').forEach(b => b.addEventListener('click', async () => {
          const box = w.querySelector(`[data-box="${b.dataset.stu}"]`); const { data } = await sb.from('students').select('id, nickname, locked_until').eq('class_id', b.dataset.stu).order('nickname');
          box.innerHTML = (data || []).map(s => `<div class="row"><span>${esc(s.nickname)}</span><button data-pin="${s.id}">番号をリセット</button></div>`).join('') || '<small>まだ生徒がいません。</small>';
          box.querySelectorAll('[data-pin]').forEach(x => x.addEventListener('click', async () => { const p = prompt('新しい4けたの番号'); if (!/^[0-9]{4}$/.test(p || '')) return;
            const r = await sb.rpc('teacher_reset_pin', { p_student: x.dataset.pin, p_pin: p }); x.textContent = r.error ? 'できませんでした' : '変えました'; }));
        }));
      }
      home();
    });
  }

  window.YOBI = { sb, me, logout, teacherPanel, push };
  const boot = () => { css(); if (!document.getElementById('yobiSt') && me()) { const s = document.createElement('div'); s.id = 'yobiSt'; document.body.appendChild(s); } start(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
