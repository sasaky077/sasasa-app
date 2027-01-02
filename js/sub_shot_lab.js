// =========================================================
// ZERAPHIA build2382 — 双星律 -DUAL STAR-（サブショット厳選の恒常コンテンツ）
// ---------------------------------------------------------
// ・キャラを1人選んで出撃する。1回の戦闘で PHASE 1（雑魚戦）→ PHASE 2（中ボス戦）→ PHASE 3（ボス戦）。
// ・ボスを倒すと、そのキャラのサブショットが1つ抽選される（属性5種 × ショット種11種 × 威力70〜130%）。
// ・結果は「習得」か「破棄」を選ぶ。破棄すると再構成pt（SS 8 / S 5 / A 3 / B 2 / C 1）。
// ・再構成：10ptで（build2383：20→10）、習得済みサブの威力だけを引き直す。結果を見て「新しい値／元の値」を選ぶ（ptは戻らない）。
// ・サブはキャラ単位で1つ。ノアは習得したら元の火属性HOMINGと入れ替わる。
// ・抽選・pt・習得はすべてサーバーで決める（仕様は sub_shot_gpt_prompt.txt）。
//     get_sub_shot_state() / begin_sub_shot_run(p_chara_id)
//     finish_sub_shot_run(p_run_token)（出撃から60秒以上たっていれば抽選） / fail_sub_shot_run(p_run_token)
//     resolve_sub_shot_pending(p_run_token, p_action) / reroll_sub_shot_power(p_chara_id)
//     resolve_sub_shot_reroll(p_chara_id, p_keep)
// ・サーバー未作成の間：一般ユーザーは「準備中」。管理者は端末モード（同じ動きを端末の中で再現。サーバーには何も保存しない）。
// ・戦闘側（js/shooting_core.js）との受け渡し：
//     getLearnedSub(id) …… 全バトルで、習得したサブをキャラの subShot に当てる
//     getRunMembers() / prepareStage() / onBattleResult(info)（RESULT表示中に抽選） / returnFromBattle()（戦闘画面を消す前に呼ぶ）
// =========================================================
(function(){
  'use strict';

  const STAGE_ID = 'shooting_sublab';
  const REROLL_COST = 10; // build2383: 20→10（サーバーの reroll_sub_shot_power も10）
  const DISCARD_POINTS = { SS: 8, S: 5, A: 3, B: 2, C: 1 };
  const GRADE_ORDER = ['SS', 'S', 'A', 'B', 'C'];
  const GRADE_RANGE = { SS: '128〜130%', S: '118〜127%', A: '105〜117%', B: '90〜104%', C: '70〜89%' };
  const GRADE_COUNT = { SS: 3, S: 10, A: 13, B: 15, C: 20 };
  const ELEMENTS = ['fire', 'water', 'wood', 'light', 'dark'];
  const ELEMENT_LABEL = { fire: '火', water: '水', wood: '木', light: '光', dark: '闇' };
  const ELEMENT_ICON = { fire: 'fire', water: 'aqua', wood: 'wood', light: 'light', dark: 'dark' };
  const NOAH_ID = 52;
  const CACHE_PREFIX = 'zs_sublab_subs_v2:'; // build2630: 個体ごと
  const MODE_KEY = 'zs_sublab_mode_v1';
  const LOCAL_KEY = 'zs_sublab_local_v1';
  const MIN_CLEAR_MS = 20000; // build2419: サーバーと同じ（出撃から20秒未満のクリアは不正として記録しない。60秒以内のクリアもあり得るため60→20秒）

  // ---------- 小物 ----------
  function sb(){ return window.zsSupabase || null; }
  function userId(){ try { return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); } catch(_) { return ''; } }
  function toast(m){ if (typeof window.showToast === 'function') window.showToast(m); else console.info('[sub shot lab]', m); }
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
  function parse(d){ if (typeof d === 'string') { try { return JSON.parse(d); } catch(_) { return null; } } return Array.isArray(d) ? (d[0] || null) : d; }
  function isMissingRpc(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === 'PGRST202' || code === '42883' || /Could not find the function|does not exist/i.test(msg);
  }
  function isAdmin(){
    let admin = !!(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled());
    try { admin = admin || localStorage.getItem('sasaphia_admin_mode_v1') === '1'; } catch(_) {}
    return admin;
  }
  function charApi(){ return window.ShootingCharacters || null; }
  function gradeOf(pct){
    const api = charApi();
    if (api && typeof api.getSubShotGrade === 'function') return api.getSubShotGrade(pct);
    const v = Number(pct) || 0;
    return v >= 128 ? 'SS' : v >= 118 ? 'S' : v >= 105 ? 'A' : v >= 90 ? 'B' : 'C';
  }
  function normElement(v){ const r = String(v || '').toLowerCase(); return r === 'aqua' ? 'water' : r; }
  function normSub(row){
    if (!row) return null;
    const element = normElement(row.element);
    const shot_type = String(row.shot_type || row.shotType || '').toLowerCase();
    const power_pct = Math.round(Number(row.power_pct ?? row.powerPct));
    if (!ELEMENTS.includes(element) || !shot_type || !Number.isFinite(power_pct)) return null;
    return { chara_id: Number(row.chara_id || 0), row_id: Number(row.character_row_id || row.row_id || 0), element, shot_type, power_pct, grade: gradeOf(power_pct) };
  }
  function typeLabel(t){ const api = charApi(); return (api && api.SUB_SHOT_TYPE_LABEL && api.SUB_SHOT_TYPE_LABEL[t]) || String(t || '').toUpperCase(); }
  function dpsText(t, pct){
    const api = charApi();
    const v = api && typeof api.getSubShotDpsRate === 'function' ? api.getSubShotDpsRate(t, pct) : 0;
    return v > 0 ? `ATK×${v.toFixed(2)}/秒` : '';
  }
  function charaOf(id){ const api = charApi(); return api && api.SHOOTING_CHARACTERS ? api.SHOOTING_CHARACTERS[Number(id)] || null : null; }
  function charaName(id){ const c = charaOf(id); return (c && c.name) || 'キャラ'; }
  // build2630: サブショットは1体ごと。鍵（key）は個体のID（端末モードだけキャラ番号）
  const byChara = () => data.mode === 'local';
  const keyOfSub = s => s ? (byChara() ? s.chara_id : s.row_id) : 0;
  const keyOfChara = id => byChara() ? Number(id) : (window.CharaRows ? window.CharaRows.idOf(id) : 0);
  const charaOfKey = key => { key = Number(key); if (byChara()) return key; const s = data.subs.get(key) || data.rerollPending.get(key); return s ? s.chara_id : 0; };
  const ownsKey = key => byChara() ? isOwned(key) : !!(window.CharaRows && window.CharaRows.find(charaOfKey(key), key));
  // 同じキャラを2体以上持っている時だけ、どの1体かを名前の下に出す
  function rowLabel(charaId, key){
    const R = window.CharaRows; if (!R || byChara() || R.list(charaId).length < 2) return '';
    const e = R.find(charaId, key); return e ? `<small class="ssl-who-row">Lv.${R.lvOf(e)} ${window.CharaCard ? window.CharaCard.gemsHTML(R.lbOf(e)) : ''}</small>` : '';
  }
  function charaThumb(id){
    const c = charaOf(id);
    const src = (c && (c.panelImage || c.image)) || '';
    return typeof window.zsPanelThumb === 'function' ? window.zsPanelThumb(src) : src;
  }
  function isOwned(id){
    const api = charApi();
    try { return !!(api && typeof api.isShootingCharacterOwned === 'function' && api.isShootingCharacterOwned(Number(id))); } catch(_) { return false; }
  }
  function ownedIds(){
    const api = charApi();
    if (!api || !api.SHOOTING_CHARACTERS) return [];
    const ids = Object.keys(api.SHOOTING_CHARACTERS).map(Number).filter(id => Number.isFinite(id) && isOwned(id));
    if (typeof api.compareShootingBaseOrder === 'function') {
      try { ids.sort((a, b) => api.compareShootingBaseOrder(a, b)); } catch(_) { ids.sort((a, b) => a - b); }
    } else ids.sort((a, b) => a - b);
    return ids;
  }
  function charaElement(id){
    const c = charaOf(id);
    const e = String((c && c.element) || '').toLowerCase();
    return e === 'aqua' ? 'water' : e;
  }
  // ノアの元のサブ（厳選で習得していない時に表示する）
  function noahOriginalSub(){ return { chara_id: NOAH_ID, element: 'fire', shot_type: 'homing', power_pct: 100, grade: 'B', original: true }; } // 元のサブ＝威力100%の基準

  // ---------- データ ----------
  const data = {
    mode: 'unknown',          // 'server' | 'local' | 'unavailable' | 'unknown'
    points: 0,
    subs: new Map(),          // chara_id → sub
    pending: null,            // sub + run_token
    tickets: null,            // build2480: 確定券の枚数 {sub_element_ticket, sub_shot_ticket}。サーバーが未対応なら null
    rerollPending: new Map(), // chara_id → {old_pct,new_pct,element,shot_type}
    loaded: false,
  };

  // ---------- build2480: 確定券（属性 / ショット）。1回の抽選で使えるのはどちらか1枚 ----------
  //  ここでは「次の出撃で使う券」を選ぶだけ。券が減るのは、クリアして抽選された時（サーバー finish_sub_shot_run）。
  const TICKETS = {
    sub_element_ticket: { name: '属性確定券', img: 'images/item_sub_element_ticket.webp' },
    sub_shot_ticket: { name: 'ショット確定券', img: 'images/item_sub_shot_ticket.webp' },
  };
  let pick = null; // { ticket, choice }
  let lastTicket = null; // 直前の抽選で使われた券 { token, id }
  function drawTypes(){ const api = charApi(); return (api && (api.SUB_SHOT_DRAW_TYPES || api.SUB_SHOT_TYPES)) || []; }
  function choiceLabel(p){ return !p ? '' : p.ticket === 'sub_element_ticket' ? (ELEMENT_LABEL[p.choice] || '') + '属性' : typeLabel(p.choice); }
  function ticketTotal(){ const t = data.tickets; return t ? t.sub_element_ticket + t.sub_shot_ticket : 0; }
  function ticketRowHTML(){
    if (!ticketTotal()) return '';
    return `<button type="button" class="ssl-tk-row${pick ? ' is-set' : ''}" data-ssl-act="ticket">
      <img src="${TICKETS[pick ? pick.ticket : (data.tickets.sub_element_ticket ? 'sub_element_ticket' : 'sub_shot_ticket')].img}" alt="" draggable="false">
      <span><small>${pick ? '次の抽選で使用' : '確定券'}</small><b>${pick ? `${esc(TICKETS[pick.ticket].name)}：${esc(choiceLabel(pick))}` : '使わない'}</b></span><i aria-hidden="true">変更</i></button>`;
  }
  function openTicketSheet(){
    const m = ensureRoot().querySelector('.ssl-modal');
    let draft = pick ? Object.assign({}, pick) : null;
    const chip = (ticket, choice, label) => {
      const on = draft && draft.ticket === ticket && draft.choice === choice;
      return `<button type="button" class="ssl-tk-chip${on ? ' is-on' : ''}" aria-pressed="${on}" data-tk="${ticket}" data-ch="${esc(choice)}" ${data.tickets[ticket] > 0 ? '' : 'disabled'}>${label}</button>`;
    };
    const group = (ticket, chips) => `<div class="ssl-tk-group${data.tickets[ticket] > 0 ? '' : ' is-none'}"><div class="h"><img src="${TICKETS[ticket].img}" alt=""><b>${TICKETS[ticket].name}</b><span>所持 ${data.tickets[ticket]}</span></div><div class="chips">${chips}</div></div>`;
    const paint = () => {
      m.innerHTML = `<div class="ssl-sheet ssl-tk-sheet"><b>確定券を使う</b>
        <p>次の抽選の属性かショットを、1つだけ指定できます。<br>負けた時や途中でやめた時は減りません。</p>
        ${group('sub_element_ticket', ELEMENTS.map(e => chip('sub_element_ticket', e, `${elementIcon(e)}${ELEMENT_LABEL[e]}`)).join(''))}
        ${group('sub_shot_ticket', drawTypes().map(t => chip('sub_shot_ticket', t, esc(typeLabel(t)))).join(''))}
        <div class="ssl-row2"><button type="button" class="ssl-btn" data-tk-off>使わない</button><button type="button" class="ssl-btn is-primary" data-tk-ok ${draft ? '' : 'disabled'}>これを使う</button></div></div>`;
    };
    const done = () => { m.hidden = true; m.innerHTML = ''; m.onclick = null; if (view === 'top') renderTop(); };
    paint(); m.hidden = false;
    m.onclick = ev => {
      ev.stopPropagation();
      const c = ev.target.closest('[data-tk]');
      if (c) { if (!c.disabled) { draft = { ticket: c.dataset.tk, choice: c.dataset.ch }; const y = m.querySelector('.ssl-tk-sheet').scrollTop; paint(); m.querySelector('.ssl-tk-sheet').scrollTop = y; } return; }
      if (ev.target.closest('[data-tk-off]')) { pick = null; done(); return; }
      if (ev.target.closest('[data-tk-ok]')) { if (draft) { pick = draft; done(); } return; }
      if (ev.target === m) done();
    };
  }

  function cacheKey(){ return CACHE_PREFIX + (userId() || 'guest'); }
  function saveCache(){
    try {
      const rows = Array.from(data.subs.values());
      localStorage.setItem(cacheKey(), JSON.stringify({ mode: data.mode, subs: rows }));
    } catch(_) {}
  }
  function loadCache(){
    try {
      const raw = JSON.parse(localStorage.getItem(cacheKey()) || 'null');
      if (!raw || !Array.isArray(raw.subs)) return;
      data.subs = new Map(); if (raw.mode) data.mode = raw.mode;
      raw.subs.forEach(r => { const s = normSub(r); if (s && keyOfSub(s)) data.subs.set(keyOfSub(s), s); });
      if (raw.mode) data.mode = raw.mode;
    } catch(_) {}
  }
  function applyState(d){
    if (!d || d.ok === false) return;
    data.points = Math.max(0, Number(d.points || 0));
    data.subs = new Map();
    (Array.isArray(d.subs) ? d.subs : []).forEach(r => { const s = normSub(r); if (s && keyOfSub(s)) data.subs.set(keyOfSub(s), s); });
    data.tickets = d.tickets && typeof d.tickets === 'object' ? {
      sub_element_ticket: Math.max(0, Math.floor(Number(d.tickets.sub_element_ticket) || 0)),
      sub_shot_ticket: Math.max(0, Math.floor(Number(d.tickets.sub_shot_ticket) || 0)),
    } : null;
    if (pick && !(data.tickets && data.tickets[pick.ticket] > 0)) pick = null;
    const p = d.pending ? normSub(d.pending) : null;
    data.pending = p ? Object.assign(p, { run_token: String(d.pending.run_token || '') }) : null;
    data.rerollPending = new Map();
    (Array.isArray(d.reroll_pending) ? d.reroll_pending : []).forEach(r => {
      const id = Number(r.chara_id || 0);
      if (!id) return;
      const key = byChara() ? id : Number(r.character_row_id || 0);
      if (!key) return;
      data.rerollPending.set(key, {
        chara_id: id, element: normElement(r.element), shot_type: String(r.shot_type || '').toLowerCase(),
        old_pct: Number(r.old_pct), new_pct: Number(r.new_pct),
      });
    });
    data.loaded = true;
    saveCache();
  }

  // ---------- 端末モード（管理者のみ・サーバー未作成の間） ----------
  function localStore(){
    try { const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); if (v && typeof v === 'object') return v; } catch(_) {}
    return { points: 0, subs: {}, pending: null, reroll: {}, run: null };
  }
  function localSave(v){ try { localStorage.setItem(LOCAL_KEY, JSON.stringify(v)); } catch(_) {} }
  function rint(a, b){ return a + Math.floor(Math.random() * (b - a + 1)); }
  function randomSub(charaId){
    const api = charApi();
    const types = (api && (api.SUB_SHOT_DRAW_TYPES || api.SUB_SHOT_TYPES)) || ['parallel']; // build2383: 抽選は11種
    return { chara_id: charaId, element: ELEMENTS[rint(0, 4)], shot_type: types[rint(0, types.length - 1)], power_pct: rint(70, 130) };
  }
  function withGrade(s){ return s ? Object.assign({}, s, { grade: gradeOf(s.power_pct) }) : null; }
  const localEngine = {
    async get_sub_shot_state(){
      const st = localStore();
      return {
        ok: true, points: st.points, reroll_cost: REROLL_COST, tickets: { sub_element_ticket: 1, sub_shot_ticket: 1 }, // 端末モードは試せるよう常に1枚
        subs: Object.values(st.subs).map(withGrade),
        pending: st.pending ? withGrade(st.pending) : null,
        reroll_pending: Object.values(st.reroll || {}).map(r => Object.assign({}, r, { old_grade: gradeOf(r.old_pct), new_grade: gradeOf(r.new_pct) })),
      };
    },
    async begin_sub_shot_run({ p_chara_id }){
      const st = localStore();
      if (!isOwned(p_chara_id)) return { ok: false, error: 'not_owned' };
      if (st.pending) return { ok: false, error: 'pending_exists' };
      st.run = { run_token: 'local-' + Date.now(), chara_id: Number(p_chara_id), started_at: Date.now(), status: 'running' };
      localSave(st);
      return { ok: true, run_token: st.run.run_token, chara_id: Number(p_chara_id) };
    },
    async finish_sub_shot_run({ p_run_token }){
      const st = localStore();
      const run = st.run;
      if (!run || run.run_token !== p_run_token) return { ok: false, error: 'run_not_found' };
      const current = st.subs[run.chara_id] ? withGrade(st.subs[run.chara_id]) : null;
      if (run.status === 'finished' && st.pending && st.pending.run_token === p_run_token) return { ok: true, result: withGrade(st.pending), current, already: true };
      if (run.status !== 'running') return { ok: false, error: 'run_closed' };
      if (Date.now() - Number(run.started_at || 0) < MIN_CLEAR_MS) return { ok: false, error: 'too_fast' };
      if (st.pending) return { ok: false, error: 'pending_exists' };
      st.pending = Object.assign(randomSub(run.chara_id), { run_token: p_run_token });
      run.status = 'finished';
      localSave(st);
      return { ok: true, result: withGrade(st.pending), current };
    },
    async fail_sub_shot_run({ p_run_token }){
      const st = localStore();
      if (st.run && st.run.run_token === p_run_token && st.run.status === 'running') { st.run.status = 'failed'; localSave(st); }
      return { ok: true };
    },
    async resolve_sub_shot_pending({ p_run_token, p_action }){
      const st = localStore();
      const p = st.pending;
      if (!p || p.run_token !== p_run_token) return { ok: false, error: 'pending_not_found' };
      if (p_action !== 'learn' && p_action !== 'discard') return { ok: false, error: 'bad_action' };
      let gained = 0;
      if (p_action === 'learn') {
        st.subs[p.chara_id] = { chara_id: p.chara_id, element: p.element, shot_type: p.shot_type, power_pct: p.power_pct };
        if (st.reroll) delete st.reroll[p.chara_id];
      } else {
        gained = DISCARD_POINTS[gradeOf(p.power_pct)] || 0;
        st.points += gained;
      }
      st.pending = null;
      localSave(st);
      return { ok: true, action: p_action, gained_points: gained, points: st.points, sub: st.subs[p.chara_id] ? withGrade(st.subs[p.chara_id]) : null };
    },
    async reroll_sub_shot_power({ p_chara_id }){
      const st = localStore();
      const id = Number(p_chara_id);
      const cur = st.subs[id];
      if (!cur) return { ok: false, error: 'no_sub' };
      st.reroll = st.reroll || {};
      if (st.reroll[id]) return { ok: false, error: 'reroll_pending_exists' };
      if (st.points < REROLL_COST) return { ok: false, error: 'not_enough_points', points: st.points };
      st.points -= REROLL_COST;
      const r = { chara_id: id, element: cur.element, shot_type: cur.shot_type, old_pct: cur.power_pct, new_pct: rint(70, 130) };
      st.reroll[id] = r;
      localSave(st);
      return Object.assign({ ok: true, points: st.points, old_grade: gradeOf(r.old_pct), new_grade: gradeOf(r.new_pct) }, r);
    },
    async resolve_sub_shot_reroll({ p_chara_id, p_keep }){
      const st = localStore();
      const id = Number(p_chara_id);
      const r = st.reroll && st.reroll[id];
      if (!r) return { ok: false, error: 'reroll_not_found' };
      if (p_keep !== 'new' && p_keep !== 'old') return { ok: false, error: 'bad_keep' };
      if (p_keep === 'new' && st.subs[id]) st.subs[id].power_pct = r.new_pct;
      delete st.reroll[id];
      localSave(st);
      return { ok: true, keep: p_keep, sub: st.subs[id] ? withGrade(st.subs[id]) : null };
    },
  };

  // サーバー呼び出し（端末モードなら同じ名前の端末版へ）
  async function call(fn, args){
    if (data.mode === 'local') return await localEngine[fn](args || {});
    const client = sb();
    if (!client || typeof client.rpc !== 'function') throw new Error('サーバーへ接続できません');
    const res = await client.rpc(fn, args || {});
    if (res && res.error) throw res.error;
    return parse(res && res.data) || {};
  }

  let loadPromise = null;
  async function refresh(){
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      try {
        if (data.mode === 'local' && !isAdmin()) data.mode = 'unknown';
        if (data.mode !== 'local') {
          const client = sb();
          if (!client || typeof client.rpc !== 'function' || !userId()) return false;
          try {
            const d = await call('get_sub_shot_state_v2');
            if (!d || d.ok !== true) throw new Error(d && d.error || 'invalid_state');
            data.mode = 'server';
            applyState(d);
            try { localStorage.setItem(MODE_KEY, 'server'); } catch(_) {}
            return true;
          } catch (err) {
            if (!isMissingRpc(err)) throw err;
            data.mode = isAdmin() ? 'local' : 'unavailable';
            try { localStorage.setItem(MODE_KEY, data.mode); } catch(_) {}
            if (data.mode !== 'local') { data.subs = new Map(); saveCache(); return false; }
          }
        }
        applyState(await call('get_sub_shot_state'));
        return true;
      } catch (err) {
        console.warn('[sub shot lab] state load failed', err);
        return false;
      }
    })().finally(() => { loadPromise = null; });
    return loadPromise;
  }

  // ---------- 周回の状態 ----------
  const run = {
    token: '',
    charaId: 0,
    active: false,
    result: null,   // 戦闘の結果を確定する処理（Promise）。RESULT表示中に走らせる
  };
  function resetRun(){ run.token = ''; run.charaId = 0; run.active = false; run.result = null; }

  // ---------- 画面 ----------
  let root = null, view = 'top', busy = false;

  function ensureRoot(){
    if (root && root.isConnected) return root;
    root = document.createElement('div');
    root.id = 'sub-shot-lab';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '双星律');
    // build2401: 閉じる（×）をやめ、他のコンテンツと同じ「戻る」ボタン（左上・同じ位置・同じ絵）に統一
    root.innerHTML = `
      <button type="button" class="ssl-back" data-ssl-back aria-label="戻る">戻る</button>
      <div class="ssl-top">
        <div class="ssl-title"><small>DUAL STAR</small><b>双星律</b></div>
      </div>
      <div class="ssl-mode" hidden></div>
      <div class="ssl-body"></div>
      <div class="ssl-modal" hidden></div>`;
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
    // build2404: ボタンの沈み込み。:active だけだと、押した直後に画面を描き直すため沈む前に消える／
    //  iPhoneでは出ないことがあったので、指が触れた瞬間にクラスを付けて確実に沈ませる（離した・外れた時に外す）
    const PRESS_SEL = 'button, [data-ssl-go], [data-ssl-act], [data-ssl-back]';
    let pressed = null;
    const release = () => { if (pressed) { pressed.classList.remove('is-pressing'); pressed = null; } };
    root.addEventListener('pointerdown', ev => {
      const b = ev.target && ev.target.closest ? ev.target.closest(PRESS_SEL) : null;
      if (!b || !root.contains(b) || b.disabled) return;
      release(); pressed = b; b.classList.add('is-pressing');
    }, { passive: true });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => root.addEventListener(t, () => setTimeout(release, 90), { passive: true }));
    return root;
  }
  function setBusy(v){ busy = !!v; if (root) root.classList.toggle('is-busy', busy); }
  function body(){ return ensureRoot().querySelector('.ssl-body'); }
  // build2401: 他の画面と同じく、ふわっと出さずにすぐ切り替える（以前は0.22秒かけて出していた）
  function show(){ const r = ensureRoot(); r.hidden = false; r.style.display = ''; r.classList.add('show'); }
  function hideOverlay(){ syncUserFrame(false); if (!root) return; root.classList.remove('show'); root.style.display = 'none'; }
  // build2383: 上部のユーザー情報（共通ヘッダー）を双星律の上に出す。build2401: すべての画面で出す（他のコンテンツと同じ）。
  //  星空のトップ画面の間だけ、文字を白にする（ssl-frame-dark）
  function syncUserFrame(on, dark){
    try { document.body.classList.toggle('ssl-frame-on', !!on); document.body.classList.toggle('ssl-frame-dark', !!(on && dark)); } catch(_) {}
  }
  function close(){
    if (run.active) return;
    if (!root) return;
    syncUserFrame(false);
    root.classList.remove('show');
    root.style.display = 'none';
  }
  function setBack(visible){
    if (root) root.classList.remove('is-top'); // トップ以外の画面は、上の見出し付きの作り
    syncUserFrame(true, false);
  }
  // build2401: 戻るボタンの表示（以前の「閉じる」と同じ場面で出す。結果の選択中などは出さない）
  function setCloseVisible(visible){ const b = root && root.querySelector('[data-ssl-back]'); if (b) b.hidden = !visible; }
  function renderModeBadge(){
    const el = root && root.querySelector('.ssl-mode');
    if (!el) return;
    if (data.mode === 'local') { el.hidden = false; el.textContent = '端末モード（管理者）：サーバー未作成のため、結果はこの端末にだけ保存します'; }
    else el.hidden = true;
  }

  function elementIcon(el){ return `<img class="ssl-el" src="images/type_${ELEMENT_ICON[el] || 'neutral'}.webp" alt="${esc(ELEMENT_LABEL[el] || '')}">`; }
  function gradeBadge(g){ return `<span class="ssl-grade g-${esc(String(g).toLowerCase())}">${esc(g)}</span>`; }

  // サブ1つ分のカード
  function subCard(sub, opts){
    opts = opts || {};
    if (!sub) return `<div class="ssl-sub is-empty"><span class="cap">${esc(opts.caption || '現在のサブショット')}</span><p>なし</p></div>`;
    const g = sub.grade || gradeOf(sub.power_pct);
    return `<div class="ssl-sub g-${esc(g.toLowerCase())}${opts.big ? ' is-big' : ''}">
      <span class="cap">${esc(opts.caption || '')}</span>
      <div class="row">${elementIcon(sub.element)}<b class="ty">${esc(typeLabel(sub.shot_type))}</b>${gradeBadge(g)}</div>
      <div class="pw"><span>威力</span><strong>${Number(sub.power_pct)}%</strong><em>${esc(ELEMENT_LABEL[sub.element] || '')}属性</em></div>
      <div class="dps">単体火力の目安 ${esc(dpsText(sub.shot_type, sub.power_pct))}${sub.original ? '<br>（ノアの元のサブ）' : ''}</div>
    </div>`;
  }
  // id = キャラ番号（編成で選んだ個体のサブ）。key を渡すと、その個体のサブ
  function currentSubOf(id, key){ const s = data.subs.get(Number(key) || keyOfChara(id)); if (s) return s; return Number(id) === NOAH_ID ? noahOriginalSub() : null; }

  // --- トップ（全画面・スクロールなし。build2382 モック準拠） ---
  const ICON_ELEMENT = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3 45 24 24 45 3 24Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M24 11.5 26.6 21.4 36.5 24 26.6 26.6 24 36.5 21.4 26.6 11.5 24 21.4 21.4Z" fill="currentColor"/></svg>';
  const ICON_SHOT = '<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 28 31 13"/><path d="M9 36 35 21"/><path d="M13 44 39 29" opacity=".75"/></g><g fill="currentColor"><path d="M36 10 25.5 10.5 31 18.5Z"/><path d="M40 18 29.5 18.5 35 26.5Z"/><path d="M44 26 33.5 26.5 39 34.5Z" opacity=".75"/></g></svg>';
  const ICON_POWER = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3 27.5 17 37 6.5 33 21 46 18.5 35 27 44.5 37.5 30.5 33 24 45.5 19.5 32 8 39.5 14 27 2 23.5 15 20.5 9 7.5 20.5 16.5Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 15 26 25 24 35 22 25Z" fill="currentColor"/></svg>';

  function renderTop(){
    view = 'top'; setBack(false); setCloseVisible(true); renderModeBadge();
    ensureRoot().classList.add('is-top');
    syncUserFrame(true, true);
    const unavailable = data.mode === 'unavailable';
    // build2402: トップ画面を「絵1枚＋透明な押し場所」から、本物の文字とボタンで組み直した（他の画面と同じ作り）。
    //  モックのデザインを部品に分けて使う：星空の背景（文字なし）・羊皮紙の枠（伸び縮みする9分割）・アイコン・出撃ボタンの地・小ボタンの枠。
    //  文字（タイトル・説明・数字・ボタン名）はすべてHTML。端末の大きさに合わせて組み替わる（css/sub_shot_lab.css の .ssl-home3）。
    const I = 'images/';
    const V = '?v=2402';
    const pts = unavailable ? '—' : String(data.points);
    body().innerHTML = `
      <div class="ssl-home3${unavailable ? ' is-unavailable' : ''}">
        <section class="ssl-h3-hero">
          <div class="ssl-h3-title"><small>DUAL STAR</small><h2>双星律</h2></div>
          <div class="ssl-h3-tag"><p>新たな力に目覚めよ</p><i aria-hidden="true"></i></div>
          <button type="button" class="ssl-h3-detail" data-ssl-act="detail">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5c3-1.2 6-1.2 9 .8 3-2 6-2 9-.8V19c-3-1.2-6-1.2-9 .8-3-2-6-2-9-.8Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.3v13.5" stroke="currentColor" stroke-width="1.6"/></svg>
            <span>コンテンツ詳細</span><i aria-hidden="true">›</i>
          </button>
        </section>
        <section class="ssl-h3-panel">
          <div class="ssl-h3-stats">
            <div class="ssl-h3-stat"><img src="${I}ssl_icon_element.webp${V}" alt="" decoding="async" draggable="false"><b>属性</b><strong>5<small>種</small></strong></div>
            <div class="ssl-h3-stat"><img src="${I}ssl_icon_shot.webp${V}" alt="" decoding="async" draggable="false"><b>ショット</b><strong>11<small>種</small></strong></div>
            <div class="ssl-h3-stat"><img src="${I}ssl_icon_power.webp${V}" alt="" decoding="async" draggable="false"><b>威力</b><strong class="is-range">70〜130<small>%</small></strong></div>
          </div>
          <div class="ssl-h3-rule" aria-hidden="true"><i></i></div>
          <div class="ssl-h3-pt"><img src="${I}ssl_icon_pt.webp${V}" alt="" decoding="async" draggable="false"><span>再構成pt</span><strong>${esc(pts)}<small>pt</small></strong></div>
          ${unavailable
            ? '<div class="ssl-h3-soon"><b>準備中です</b><small>双星律は、まもなく遊べるようになります。</small></div>'
            : `${ticketRowHTML()}<button type="button" class="ssl-h3-sortie" data-ssl-go="select"><span>出撃する</span><i aria-hidden="true">›</i></button>
          <div class="ssl-h3-subs">
            <button type="button" class="ssl-h3-sub" data-ssl-go="reroll"><img src="${I}ssl_icon_reroll.webp${V}" alt="" decoding="async" draggable="false"><span><b>再構成</b><small>${REROLL_COST}ptで威力を引き直す</small></span></button>
            <button type="button" class="ssl-h3-sub" data-ssl-go="rates"><img src="${I}ssl_icon_rates.webp${V}" alt="" decoding="async" draggable="false"><span><b>抽選詳細</b></span></button>
          </div>`}
          ${data.mode === 'local' ? '<p class="ssl-h3-local">端末モード（管理者）：結果はこの端末にだけ保存</p>' : ''}
        </section>
      </div>`;
  }

  // 「コンテンツ詳細」：遊び方の説明
  function showDetail(){
    const m = ensureRoot().querySelector('.ssl-modal');
    m.innerHTML = `<div class="ssl-sheet ssl-detail-sheet">
      <b>コンテンツ詳細</b>
      <ul class="ssl-rules">
        <li>キャラを1人選んで出撃します。</li>
        <li>PHASE 1 は雑魚戦、PHASE 2 は中ボス戦、PHASE 3 はボス戦です。</li>
        <li>ボスを倒すと、出撃したキャラのサブショットを1つ抽選します。</li>
        <li>抽選：属性5種 × ショット種11種 × 威力70〜130%</li>
        <li>結果を見て「習得」か「破棄」を選びます。サブショットは1キャラに1つ。習得すると現在のサブショットと入れ替わります。</li>
        <li>破棄すると、グレードに応じて再構成ptを獲得します（SS 8 / S 5 / A 3 / B 2 / C 1）。</li>
        <li>再構成：${REROLL_COST}ptで、習得済みサブの威力だけを引き直します。新しい値と元の値を選べます。</li>
        <li>サブショットは、画面に指を置いている間、メインのショットと一緒に自動で撃ちます。すべてのバトルで有効です。</li>
      </ul>
      ${data.mode === 'local' ? '<button type="button" class="ssl-link" data-m="local-reset">端末モードのデータを消す</button>' : ''}
      <button type="button" class="ssl-btn is-primary" data-m="close">閉じる</button></div>`;
    m.hidden = false;
    const done = () => { m.hidden = true; m.innerHTML = ''; m.removeEventListener('click', onM); };
    const onM = async ev => {
      const b = ev.target.closest('[data-m]');
      if (!b) { if (ev.target === m) done(); return; }
      ev.stopPropagation();
      const k = b.dataset.m;
      done();
      if (k === 'local-reset' && await confirmSheet('端末モードのデータを消す', '端末モードで習得したサブとptを消します。', '消す')) {
        try { localStorage.removeItem(LOCAL_KEY); } catch(_) {}
        await refresh(); renderTop();
      }
    };
    m.addEventListener('click', onM);
  }

  // --- エラー（通信など） ---
  function renderError(msg, retryAct, detail){
    view = 'error'; setBack(false); setCloseVisible(true); show();
    body().innerHTML = `
      <div class="ssl-card ssl-center">
        <small class="ssl-kicker">ERROR</small>
        <p class="ssl-lead">${esc(msg)}</p>
        ${detail ? `<p class="ssl-note" style="font-size:11px;word-break:break-all;opacity:.75;user-select:text">${esc(detail)}</p>` : ''}
        ${retryAct ? `<button type="button" class="ssl-btn is-primary" data-ssl-act="${esc(retryAct)}">もう一度試す</button>` : ''}
        <button type="button" class="ssl-btn" data-ssl-go="top">トップへ</button>
      </div>`;
  }

  // --- 抽選結果（保留中） ---
  function renderResult(animate){
    const p = data.pending;
    if (!p) { renderTop(); return; }
    try {
      renderResultCard(p, animate);
    } catch (err) {
      console.warn('[sub shot lab] result display failed', err);
      show(); setBack(false); setCloseVisible(false);
      body().innerHTML = `<div class="ssl-card"><b>抽選結果</b><p>${esc(ELEMENT_LABEL[p.element])}属性 / ${esc(p.shot_type)} / 威力${esc(p.power_pct)}%</p>
        <button class="ssl-btn is-primary" data-ssl-act="learn">習得する</button>
        <button class="ssl-btn" data-ssl-act="discard">破棄する（+${DISCARD_POINTS[p.grade] || 0}pt）</button></div>`;
    }
    body().scrollTop = 0;
  }
  function renderResultCard(p, animate){
    view = 'result'; setBack(false); setCloseVisible(false); show();
    const cur = currentSubOf(p.chara_id, keyOfSub(p));
    const pts = DISCARD_POINTS[p.grade] || 0;
    body().innerHTML = `
      <div class="ssl-result${animate ? ' is-reveal' : ''} g-${esc(p.grade.toLowerCase())}">
        <small class="ssl-kicker">SUB SHOT GET</small>
        <div class="who"><img src="${esc(charaThumb(p.chara_id))}" alt=""><b>${esc(charaName(p.chara_id))}</b>${rowLabel(p.chara_id, keyOfSub(p))}</div>
        ${lastTicket && lastTicket.token === p.run_token ? `<p class="ssl-tk-used"><img src="${TICKETS[lastTicket.id].img}" alt="">${TICKETS[lastTicket.id].name}を使用しました</p>` : ''}
        <div class="ssl-reveal">${subCard(p, { caption: '抽選結果', big: true })}</div>
        <div class="ssl-vs">${subCard(cur, { caption: '現在のサブショット' })}</div>
        <div class="ssl-row2">
          <button type="button" class="ssl-btn is-primary" data-ssl-act="learn">習得する</button>
          <button type="button" class="ssl-btn" data-ssl-act="discard">破棄する（+${pts}pt）</button>
        </div>
      </div>`;
  }

  // --- 習得・破棄のあと ---
  function renderAfterResolve(action, gained, charaId, key){
    view = 'after'; setBack(false); setCloseVisible(true); show();
    const sub = currentSubOf(charaId, key);
    body().innerHTML = `
      <div class="ssl-card ssl-center">
        <small class="ssl-kicker">${action === 'learn' ? 'LEARNED' : 'DISCARDED'}</small>
        <p class="ssl-lead">${action === 'learn' ? `${esc(charaName(charaId))}がサブショットを習得した` : `破棄して 再構成pt +${gained}`}</p>
        ${subCard(sub, { caption: '現在のサブショット' })}
        <div class="ssl-stats is-small"><div><small>再構成pt</small><b>${data.points}</b></div></div>
        <button type="button" class="ssl-btn is-primary" data-ssl-act="again-id" data-id="${charaId}">もう一度出撃（${esc(charaName(charaId))}）</button>
        <button type="button" class="ssl-btn" data-ssl-go="top">トップへ</button>
      </div>`;
  }

  // --- 再構成 ---
  // build2559: 並べ替え・サブの属性の絞り込み・名前検索。結果の後は、同じキャラで続けて引ける／一覧の元の場所へ戻れる
  const RR_SORT_KEY = 'zs_sublab_rr_sort_v1';
  const RR_SORTS = [['chara', '基本'], ['low', '威力が低い順'], ['high', '威力が高い順']];
  const rr = { sort: 'chara', el: '', q: '', top: 0, last: 0 };
  try { const v = localStorage.getItem(RR_SORT_KEY); if (RR_SORTS.some(x => x[0] === v)) rr.sort = v; } catch(_) {}
  const kana = v => String(v || '').normalize('NFKC').toLowerCase().replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)).replace(/\s/g, '');
  const rowPos = key => window.CharaRows ? window.CharaRows.list(charaOfKey(key)).findIndex(e => Number(e.db_id) === Number(key)) : 0; // 同じキャラは入手した順（一覧と同じ）
  function rerollIds(){
    const api = charApi(), pw = id => Number(data.subs.get(id).power_pct), q = kana(rr.q);
    const base = (a, b) => { try { return api.compareShootingBaseOrder({ id: charaOfKey(a) }, { id: charaOfKey(b) }) || rowPos(a) - rowPos(b) || a - b; } catch(_) { return a - b; } };
    return Array.from(data.subs.keys()).filter(id => ownsKey(id) && (!rr.el || data.subs.get(id).element === rr.el) && (!q || kana(charaName(charaOfKey(id))).includes(q)))
      .sort((a, b) => (data.rerollPending.has(b) - data.rerollPending.has(a)) || (rr.sort === 'low' ? pw(a) - pw(b) : rr.sort === 'high' ? pw(b) - pw(a) : 0) || base(a, b));
  }
  function rerollRowsHTML(){
    return rerollIds().map(id => {
      const s = data.subs.get(id);
      const pend = data.rerollPending.has(id);
      return `<button type="button" class="ssl-rr${rr.last === id ? ' is-last' : ''}" data-ssl-rr="${id}">
        <img class="pic" src="${esc(charaThumb(charaOfKey(id)))}" alt="" loading="lazy">
        <span class="nm">${esc(charaName(charaOfKey(id)))}${rowLabel(charaOfKey(id), id)}${pend ? '<em>選択待ち</em>' : ''}</span>
        <span class="sb">${elementIcon(s.element)}${esc(typeLabel(s.shot_type))}<b>${s.power_pct}%</b>${gradeBadge(s.grade)}</span>
      </button>`;
    }).join('') || `<p class="ssl-note ssl-center">${data.subs.size ? '当てはまるキャラがいません' : '習得済みのサブがありません'}</p>`;
  }
  function updateRerollList(){
    const b = body(), l = b.querySelector('.ssl-rrlist'); if (!l) return;
    l.innerHTML = rerollRowsHTML();
    b.querySelectorAll('[data-ssl-rrsort]').forEach(x => { const on = x.dataset.sslRrsort === rr.sort; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    b.querySelectorAll('[data-ssl-rrel]').forEach(x => { const on = x.dataset.sslRrel === rr.el; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
  }
  function renderReroll(keepPlace){
    if (!keepPlace) { rr.el = ''; rr.q = ''; rr.top = 0; rr.last = 0; }
    view = 'reroll'; setBack(true); setCloseVisible(true);
    const b = body();
    b.innerHTML = `<div class="ssl-split">
      <div class="ssl-stats is-small"><div><small>再構成pt</small><b>${data.points}</b></div><div><small>1回</small><b>${REROLL_COST}<em>pt</em></b></div></div>
      <p class="ssl-note">威力だけを70〜130%で引き直します。属性とショット種は変わりません。結果を見て、新しい値と元の値を選べます（ptは戻りません）。</p>
      <div class="ssl-rrtools">
        <div class="ssl-rrsort" role="group" aria-label="並べ替え">${RR_SORTS.map(x => `<button type="button" data-ssl-rrsort="${x[0]}">${x[1]}</button>`).join('')}</div>
        <div class="ssl-rrfind"><div role="group" aria-label="サブの属性で絞り込み"><button type="button" data-ssl-rrel="">全</button>${ELEMENTS.map(e => `<button type="button" data-ssl-rrel="${e}" aria-label="${ELEMENT_LABEL[e]}属性のサブ">${elementIcon(e)}</button>`).join('')}</div>
        <input type="search" class="ssl-rrq" placeholder="名前で検索" aria-label="キャラの名前で検索" autocomplete="off" value="${esc(rr.q)}"></div>
      </div>
      <div class="ssl-rrlist"></div></div>`; // build2643: 上は固定、一覧だけがスクロール
    updateRerollList();
    const q = b.querySelector('.ssl-rrq');
    q.addEventListener('input', () => { rr.q = q.value; updateRerollList(); });
    const l = b.querySelector('.ssl-rrlist'); b.scrollTop = 0; l.scrollTop = keepPlace ? rr.top : 0;
    // 並びが変わって、今引いたキャラが画面の外に出た時は、見える所まで動かす
    const last = keepPlace && b.querySelector('.ssl-rr.is-last');
    if (last) { const y = last.getBoundingClientRect(), v = l.getBoundingClientRect(); if (y.top < v.top || y.bottom > v.bottom) l.scrollTop += y.top - v.top - v.height / 2; }
  }
  // 値を決めた後：同じキャラで続けるか、一覧へ戻るか
  function renderRerollAfter(key, keep){
    const charaId = charaOfKey(key);
    view = 'reroll-after'; setBack(true); setCloseVisible(true); show();
    const can = data.points >= REROLL_COST;
    body().innerHTML = `
      <div class="ssl-card ssl-center">
        <small class="ssl-kicker">RECONSTRUCT</small>
        <div class="who"><img src="${esc(charaThumb(charaId))}" alt=""><b>${esc(charaName(charaId))}</b>${rowLabel(charaId, key)}</div>
        <p class="ssl-lead">${keep === 'new' ? '新しい値にしました' : '元の値のままにしました'}</p>
        ${subCard(currentSubOf(charaId, key), { caption: '現在のサブショット' })}
        <div class="ssl-stats is-small"><div><small>再構成pt</small><b>${data.points}</b></div></div>
        <button type="button" class="ssl-btn is-primary" data-ssl-act="rr-again" data-id="${key}"${can ? '' : ' disabled'}>${can ? `もう一度引き直す（${REROLL_COST}pt）` : '再構成ptが足りません'}</button>
        <button type="button" class="ssl-btn" data-ssl-act="rr-list">一覧へ戻る</button>
      </div>`;
    body().scrollTop = 0;
  }
  let rrShownAt = 0;
  function renderRerollResult(key){
    const r = data.rerollPending.get(Number(key));
    if (!r) { renderReroll(true); return; }
    const charaId = r.chara_id;
    rrShownAt = performance.now();
    view = 'reroll-result'; setBack(false); setCloseVisible(false); show();
    const oldSub = { element: r.element, shot_type: r.shot_type, power_pct: r.old_pct, grade: gradeOf(r.old_pct) };
    const newSub = { element: r.element, shot_type: r.shot_type, power_pct: r.new_pct, grade: gradeOf(r.new_pct) };
    const up = r.new_pct - r.old_pct;
    body().innerHTML = `
      <div class="ssl-result is-reveal g-${esc(newSub.grade.toLowerCase())}">
        <small class="ssl-kicker">RECONSTRUCT</small>
        <div class="who"><img src="${esc(charaThumb(charaId))}" alt=""><b>${esc(charaName(charaId))}</b>${rowLabel(charaId, key)}</div>
        <div class="ssl-reveal">${subCard(newSub, { caption: '新しい値', big: true })}</div>
        <p class="ssl-diff ${up > 0 ? 'up' : up < 0 ? 'down' : ''}">${up > 0 ? `+${up}%` : up < 0 ? `${up}%` : '±0%'}</p>
        <div class="ssl-vs">${subCard(oldSub, { caption: '元の値' })}</div>
        <div class="ssl-row2">
          <button type="button" class="ssl-btn is-primary" data-ssl-act="keep-new" data-id="${key}">新しい値にする</button>
          <button type="button" class="ssl-btn" data-ssl-act="keep-old" data-id="${key}">元の値に戻す</button>
        </div>
        ${data.points >= REROLL_COST ? `<button type="button" class="ssl-btn" data-ssl-act="keep-old-again" data-id="${key}">元の値のまま、もう一度引き直す（${REROLL_COST}pt）</button>` : ''}
        <p class="ssl-note">所持 ${data.points}pt</p>
      </div>`;
    body().scrollTop = 0;
  }

  // --- 提供割合 ---
  function renderRates(){
    view = 'rates'; setBack(true); setCloseVisible(true);
    const api = charApi();
    const types = (api && (api.SUB_SHOT_DRAW_TYPES || api.SUB_SHOT_TYPES)) || []; // build2383: 抽選は11種
    const typePct = types.length ? (100 / types.length).toFixed(2) : '0';
    body().innerHTML = `
      <div class="ssl-card">
        <h3>属性（各20%）</h3>
        <p class="ssl-rate-line">${ELEMENTS.map(e => `${elementIcon(e)}${ELEMENT_LABEL[e]}`).join('　')}</p>
        <h3>ショット種（各${typePct}%）</h3>
        <p class="ssl-rate-line ssl-types">${types.map(t => `<span>${esc(typeLabel(t))}</span>`).join('')}</p>
        <h3>威力（70〜130%・1%刻みで各1/61）</h3>
        <table class="ssl-table"><thead><tr><th>グレード</th><th>威力</th><th>確率</th><th>破棄pt</th></tr></thead><tbody>
          ${GRADE_ORDER.map(g => `<tr><td>${gradeBadge(g)}</td><td>${GRADE_RANGE[g]}</td><td>${(GRADE_COUNT[g] / 61 * 100).toFixed(1)}%</td><td>${DISCARD_POINTS[g]}</td></tr>`).join('')}
        </tbody></table>
        <p class="ssl-note">属性・ショット種・威力は、それぞれ別に抽選します。確定券を使った時は、指定した属性かショット種だけが確定します。再構成の威力も同じ確率です。<br>威力100%は、ノアの元のサブ（火属性HOMING）と同じ強さです。単体の敵に対してATKの約0.49倍/秒（範囲・貫通の種類は約0.39倍/秒）の火力です。</p>
      </div>`;
  }

  function rerender(){
    if (view === 'reroll') { rr.top = body().querySelector('.ssl-rrlist')?.scrollTop || 0; renderReroll(true); }
    else if (view === 'rates') renderRates();
    else renderTop();
  }

  // --- 確認の小窓 ---
  function confirmSheet(title, text, okLabel, cancelLabel){
    const m = ensureRoot().querySelector('.ssl-modal');
    return new Promise(resolve => {
      m.innerHTML = `<div class="ssl-sheet"><b>${esc(title)}</b><p>${text}</p>
        <div class="ssl-row2"><button type="button" class="ssl-btn" data-m="0">${esc(cancelLabel || 'やめる')}</button>
        <button type="button" class="ssl-btn is-primary" data-m="1">${esc(okLabel || 'OK')}</button></div></div>`;
      m.hidden = false;
      const done = v => { m.hidden = true; m.innerHTML = ''; m.removeEventListener('click', onM); resolve(v); };
      const onM = ev => {
        const b = ev.target.closest('[data-m]');
        if (b) { ev.stopPropagation(); done(b.dataset.m === '1'); }
        else if (ev.target === m) done(false);
      };
      m.addEventListener('click', onM);
    });
  }

  // ---------- 操作 ----------
  async function onClick(ev){
    const t = ev.target;
    if (t.closest('.ssl-modal')) return;
    if (t.closest('[data-ssl-close]')) { close(); return; }
    // build2401: トップ・エラー画面では巡行へ戻る。それ以外（キャラ選択・再構成など）はトップへ戻る
    if (t.closest('[data-ssl-back]')) { if (view === 'top' || view === 'error') close(); else if (view === 'reroll-after') renderReroll(true); else renderTop(); return; }
    const go = t.closest('[data-ssl-go]');
    if (go) {
      const to = go.dataset.sslGo;
      if (to === 'select') startSelection();
      else if (to === 'reroll') renderReroll();
      else if (to === 'rates') renderRates();
      else { await refresh(); renderTop(); }
      return;
    }
    const rs = t.closest('[data-ssl-rrsort]');
    if (rs) { rr.sort = rs.dataset.sslRrsort; try { localStorage.setItem(RR_SORT_KEY, rr.sort); } catch(_) {} updateRerollList(); return; }
    const re = t.closest('[data-ssl-rrel]');
    if (re) { rr.el = re.dataset.sslRrel; updateRerollList(); return; }
    const row = t.closest('[data-ssl-rr]');
    if (row) { rr.top = body().querySelector('.ssl-rrlist')?.scrollTop || 0; rr.last = Number(row.dataset.sslRr); await doReroll(rr.last); return; }
    const act = t.closest('[data-ssl-act]');
    if (!act || busy) return;
    const a = act.dataset.sslAct;
    if (a === 'reload-state') { await open(); return; }
    if (a === 'again-id') startRun(Number(act.dataset.id));
    else if (a === 'learn' || a === 'discard') await resolvePending(a);
    else if (a === 'keep-old-again') { if (performance.now() - rrShownAt > 700) await resolveReroll(Number(act.dataset.id), 'old', true); } // 連打で引きすぎないよう、結果が出てすぐは受け付けない
    else if (a === 'rr-again') await doReroll(Number(act.dataset.id), true);
    else if (a === 'rr-list') renderReroll(true);
    else if (a === 'keep-new' || a === 'keep-old') await resolveReroll(Number(act.dataset.id), a === 'keep-new' ? 'new' : 'old');
    else if (a === 'detail') showDetail();
    else if (a === 'ticket') { if (ticketTotal()) openTicketSheet(); }
  }

  // 前回出撃したキャラ（編成画面の初期配置）
  function draftKey(){ return 'zs_sublab_last_chara_v1:' + (userId() || 'guest'); }
  function getDraftMember(){ try { const v = Number(localStorage.getItem(draftKey()) || 0); return v && isOwned(v) ? v : 0; } catch(_) { return 0; } }
  function saveDraftMember(id){ try { localStorage.setItem(draftKey(), String(Number(id) || 0)); } catch(_) {} }

  // 「出撃する」：いつものパーティ編成画面（1枠・絞り込み・検索つき）でキャラを選ぶ
  function startSelection(){
    if (data.mode === 'unavailable') { toast('双星律は準備中です'); return; }
    if (data.pending) { renderResult(false); return; }
    if (!window.ShootingCoreReady || typeof window.openShootingEvent !== 'function') {
      try { if (typeof window.openShootingEvent === 'function') window.openShootingEvent(); } catch(_) {}
      toast('戦闘の準備中です。少し待ってからもう一度押してください');
      return;
    }
    resetRun();
    run.active = true;
    hideOverlay();
    try { window.__shootingReturnContext = { type: 'subShotLab' }; } catch(_) {}
    try { window.openShootingEvent({ stageId: STAGE_ID }); }
    catch (err) {
      console.warn('[sub shot lab] open party failed', err);
      resetRun(); show(); renderTop();
    }
  }

  // 出撃（同じキャラでもう一度）：編成画面は出さず、そのまま開始する
  function startRun(charaId){
    charaId = Number(charaId);
    if (!charaId || !isOwned(charaId)) { toast('出撃するキャラを選んでください'); return; }
    if (data.pending) { renderResult(false); return; }
    resetRun();
    run.charaId = charaId;
    run.active = true;
    launchBattle();
  }

  function launchBattle(){
    if (!run.active || !run.charaId) { renderTop(); return; }
    if (!window.ShootingCoreReady || typeof window.openShootingEvent !== 'function') {
      // 戦闘エンジンの読み込みが終わっていない時は、読み込みを始めて待ってもらう
      try { if (typeof window.openShootingEvent === 'function') window.openShootingEvent(); } catch(_) {}
      toast('戦闘の準備中です。少し待ってからもう一度押してください');
      return;
    }
    hideOverlay();
    try { window.__shootingReturnContext = { type: 'subShotLab' }; } catch(_) {}
    try {
      window.openShootingEvent({ stageId: STAGE_ID });
      // 編成は1人固定なので、そのまま開始する（タップの流れのまま呼んで、iOSでもBGMを鳴らせるように）
      if (typeof window.startSelectedShootingCharacter === 'function') void window.startSelectedShootingCharacter();
    } catch (err) {
      console.warn('[sub shot lab] open stage failed', err);
      show();
      resetRun();
      renderError('戦闘を開始できませんでした', '');
    }
  }

  // 戦闘の「開始」直前に呼ばれる（js/shooting_core.js）。ここで出撃トークンを発行する
  async function prepareStage(_unused, partyIds){
    if (!run.active) return false;
    const ids = (partyIds || []).map(Number);
    if (ids.length !== 1) return false;
    // 編成画面から始めた時は、ここで選ばれたキャラがこの出撃のキャラになる
    if (!run.token && !run.charaId) {
      if (!isOwned(ids[0])) return false;
      run.charaId = ids[0];
    }
    if (ids[0] !== run.charaId) return false;
    if (run.token) return false; // 同じ出撃で2回は始めない
    {
      if (data.mode === 'unknown') await refresh();
      if (data.mode === 'unavailable') { toast('双星律は準備中です'); return false; }
      const chosen = run.charaId;
      const forget = () => { if (!run.token && run.charaId === chosen) run.charaId = 0; };
      try {
        const used = pick && data.tickets && data.tickets[pick.ticket] > 0 ? pick : null;
        const fn = byChara() ? 'begin_sub_shot_run' : 'begin_sub_shot_run_v2', who = byChara() ? { p_chara_id: run.charaId } : { p_character_row_id: keyOfChara(run.charaId) };
        const d = await call(fn, used ? Object.assign(who, { p_ticket: used.ticket, p_choice: used.choice }) : who);
        if (!d || d.ok === false) {
          if (d && d.error === 'pending_exists') {
            await refresh();
            toast('前回の抽選結果が残っています');
          } else if (d && (d.error === 'no_ticket' || d.error === 'bad_ticket')) {
            pick = null;
            await refresh();
            toast('確定券を使えませんでした。もう一度選んでください');
          } else toast(d && d.error === 'not_owned' ? 'このキャラは出撃できません' : '出撃を開始できませんでした');
          forget();
          return false;
        }
        run.token = String(d.run_token || '');
        if (!run.token) { forget(); return false; }
        saveDraftMember(run.charaId);
        return true;
      } catch (err) {
        console.warn('[sub shot lab] begin failed', err);
        toast('出撃を開始できませんでした。通信状態を確認してください');
        forget();
        return false;
      }
    }
  }

  function getRunMembers(){ return run.active && run.charaId ? [run.charaId] : null; }
  // 編成画面に出す「現在のサブショット」
  function getSubBadge(id){
    const s = currentSubOf(id);
    if (!s) return null;
    return {
      icon: ELEMENT_ICON[s.element] || 'neutral', elementLabel: ELEMENT_LABEL[s.element] || '',
      type: typeLabel(s.shot_type), pct: Number(s.power_pct), grade: s.grade || gradeOf(s.power_pct), original: !!s.original,
    };
  }

  // 戦闘が終わった時（RESULTを出すのと同時）に呼ばれる。勝ち＝サーバーで抽選、負け＝失敗として記録
  function onBattleResult(info){
    info = info || {};
    if (!run.active || !run.token) return Promise.resolve(null);
    const token = run.token;
    run.result = (async () => {
      if (!info.win) {
        try { await call('fail_sub_shot_run', { p_run_token: token }); } catch (err) { console.warn('[sub shot lab] fail run', err); }
        return { drawn: false, lost: true, phase: Number(info.phase || 1) };
      }
      try {
        const d = await call('finish_sub_shot_run', { p_run_token: token });
        if (!d || d.ok === false || !d.result) {
          await refresh();
          if (data.pending) return { drawn: true };
          return { drawn: false, error: (d && (d.error || d.reason || d.message)) || 'failed', detail: JSON.stringify(d || null).slice(0, 300) };
        }
        const p = normSub(d.result);
        data.pending = p ? Object.assign(p, { run_token: token }) : null;
        lastTicket = d.ticket_used && TICKETS[d.ticket_used] ? { token, id: String(d.ticket_used) } : null;
        if (lastTicket) {
          if (data.tickets && !d.already) data.tickets[lastTicket.id] = Math.max(0, data.tickets[lastTicket.id] - 1);
          pick = null;
        }
        return { drawn: !!data.pending };
      } catch (err) {
        console.warn('[sub shot lab] finish failed', err);
        try { await refresh(); } catch(_) {}
        // build2382: 原因を調べられるよう、サーバーの返事（エラーの中身）を画面に小さく出す
        const detail = [err && err.code, err && (err.message || String(err)), err && err.details, err && err.hint].filter(Boolean).join(' / ').slice(0, 300);
        return data.pending ? { drawn: true } : { drawn: false, error: 'network', detail };
      }
    })();
    return run.result;
  }

  // 戦闘画面を閉じる時に呼ばれる（戦闘画面を消す前）。双星律の画面をすぐ出してから、結果に合わせて中身を入れる
  function returnFromBattle(opts){
    opts = opts || {};
    ensureRoot();
    show();
    const charaId = run.charaId;
    const pendingResult = run.result;
    if (!pendingResult) {
      // 戦闘を始める前に戻った／途中で「ステージを終了する」
      const token = run.token;
      resetRun();
      renderTop();
      if (token) void call('fail_sub_shot_run', { p_run_token: token }).catch(err => console.warn('[sub shot lab] fail run', err));
      return;
    }
    body().innerHTML = '<p class="ssl-note ssl-center">抽選中…</p>';
    setCloseVisible(false);
    void pendingResult.then(r => {
      resetRun();
      run.charaId = charaId;
      if (data.pending) { renderResult(true); return; }
      if (r && r.error) {
        renderError(r.error === 'too_fast' ? 'クリアが早すぎるため、記録できませんでした' : '抽選できませんでした。通信状態を確認してください', '', r.detail || (r.error !== 'network' ? r.error : ''));
        return;
      }
      renderTop();
    });
  }

  async function resolvePending(action){
    const p = data.pending;
    if (!p) { renderTop(); return; }
    if (action === 'learn') {
      const cur = currentSubOf(p.chara_id, keyOfSub(p));
      if (cur) {
        const note = cur.original
          ? `ノアの元のサブショット（火属性 / HOMING / 威力100%）と入れ替わります。<br><b>元のサブには戻せません。</b>`
          : `現在のサブショット（${esc(ELEMENT_LABEL[cur.element] || '')}属性 / ${esc(typeLabel(cur.shot_type))} / 威力${cur.power_pct}%）は消えます。`;
        if (!(await confirmSheet('サブショットを習得', note, '習得する'))) return;
      }
    } else {
      const pts = DISCARD_POINTS[p.grade] || 0;
      if (!(await confirmSheet('破棄する', `抽選結果を破棄して、再構成pt +${pts} を受け取ります。`, '破棄する'))) return;
    }
    setBusy(true);
    try {
      const d = await call('resolve_sub_shot_pending', { p_run_token: p.run_token, p_action: action });
      if (!d || d.ok === false) {
        await refresh();
        toast(d && d.error === 'character_gone' ? 'このキャラはもういないため、習得できません。破棄するとptがもらえます' : '確定できませんでした');
        renderTop();
        return;
      }
      data.points = Math.max(0, Number(d.points ?? data.points));
      const key = keyOfSub(p), sub = d.sub ? normSub(Object.assign({ chara_id: p.chara_id, character_row_id: p.row_id }, d.sub)) : null;
      if (action === 'learn' && sub) data.subs.set(key, sub);
      data.pending = null;
      saveCache();
      renderAfterResolve(action, Number(d.gained_points || 0), p.chara_id, key);
    } catch (err) {
      console.warn('[sub shot lab] resolve failed', err);
      toast('通信に失敗しました。もう一度押してください');
    } finally {
      setBusy(false);
    }
  }

  async function doReroll(key, quick){ // quick：続けて引く時は、確認の小窓を出さない（ボタンにptを書いてある）
    if (busy) return;
    if (data.rerollPending.has(key)) { renderRerollResult(key); return; }
    const s = data.subs.get(key);
    if (!s) return;
    const charaId = s.chara_id;
    if (data.points < REROLL_COST) { toast(`再構成ptが足りません（${data.points} / ${REROLL_COST}）`); return; }
    const ok = quick || await confirmSheet('再構成', `${esc(charaName(charaId))}のサブ（${esc(ELEMENT_LABEL[s.element] || '')}属性 ${esc(typeLabel(s.shot_type))} ${s.power_pct}%）の威力を引き直します。<br>${REROLL_COST}ptを使います（所持 ${data.points}pt）。`, '引き直す');
    if (!ok) return;
    setBusy(true);
    try {
      const d = await (byChara() ? call('reroll_sub_shot_power', { p_chara_id: charaId }) : call('reroll_sub_shot_power_v2', { p_character_row_id: key }));
      if (!d || d.ok === false) {
        await refresh();
        toast(d && d.error === 'not_enough_points' ? '再構成ptが足りません' : '再構成できませんでした');
        renderReroll(true);
        return;
      }
      data.points = Math.max(0, Number(d.points ?? data.points));
      data.rerollPending.set(key, {
        chara_id: charaId, element: normElement(d.element || s.element), shot_type: String(d.shot_type || s.shot_type).toLowerCase(),
        old_pct: Number(d.old_pct), new_pct: Number(d.new_pct),
      });
      renderRerollResult(key);
    } catch (err) {
      console.warn('[sub shot lab] reroll failed', err);
      toast('通信に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function resolveReroll(key, keep, again){
    if (busy) return;
    const pend = data.rerollPending.get(key), charaId = charaOfKey(key);
    if (keep === 'old' && !(pend && pend.new_pct <= pend.old_pct)) { // 新しい値のほうが高い時だけ確認する
      if (!(await confirmSheet('元の値に戻す', `新しい値は捨てて、元の値のままにします。<br>使った${REROLL_COST}ptは戻りません。`, '元の値に戻す'))) return;
    }
    let done = false;
    setBusy(true);
    try {
      const d = await (byChara() ? call('resolve_sub_shot_reroll', { p_chara_id: charaId, p_keep: keep }) : call('resolve_sub_shot_reroll_v2', { p_character_row_id: key, p_keep: keep }));
      if (!d || d.ok === false) { await refresh(); toast('確定できませんでした'); renderReroll(true); return; }
      data.rerollPending.delete(key);
      const sub = d.sub ? normSub(Object.assign({ chara_id: charaId, character_row_id: byChara() ? 0 : key }, d.sub)) : null;
      if (sub) data.subs.set(key, sub);
      saveCache();
      if (keep === 'new') toast(`威力が ${sub ? sub.power_pct : ''}% になりました`);
      done = true;
      if (!again) renderRerollAfter(key, keep);
    } catch (err) {
      console.warn('[sub shot lab] reroll resolve failed', err);
      toast('通信に失敗しました');
    } finally {
      setBusy(false);
    }
    if (done && again) { await doReroll(key, true); if (view === 'reroll-result' && !data.rerollPending.has(key)) renderRerollAfter(key, keep); }
  }

  // ---------- 入口 ----------
  async function open(){
    if (typeof window.requireChapter03ContentUnlock === 'function' && !window.requireChapter03ContentUnlock()) return;
    ensureRoot();
    // build2401: 前回の控え（端末に保存した状態）があれば、待たずにすぐトップを出す（他のコンテンツと同じ）。
    //  サーバーから読み直したら、変わった所だけ入れ直す。控えがない時だけ「読み込み中…」
    const cachedReady = (data.mode === 'server' || data.mode === 'local' || data.mode === 'unavailable') && !data.pending;
    if (cachedReady) renderTop();
    else { setBack(false); setCloseVisible(true); body().innerHTML = '<p class="ssl-note ssl-center">読み込み中…</p>'; }
    show();
    const shownMode = data.mode, shownPoints = data.points;
    const loaded = await refresh();
    if (!loaded && !data.pending && data.mode !== 'unavailable') {
      renderError('抽選結果を読み込めませんでした', 'reload-state');
      return;
    }
    if (data.mode === 'unknown') { if (!cachedReady) renderError('サーバーへ接続できません', ''); return; }
    if (data.pending) { renderResult(false); return; }
    const pendingReroll = Array.from(data.rerollPending.keys())[0];
    if (pendingReroll) { renderRerollResult(pendingReroll); return; }
    if (!cachedReady) { renderTop(); return; }
    if (view !== 'top') return; // 読み直している間に他の画面へ進んでいたらそのまま
    if (data.mode !== shownMode) { renderTop(); return; }
    if (data.points !== shownPoints) {
      const pt = root && root.querySelector('.ssl-h3-pt strong');
      if (pt) pt.innerHTML = `${esc(data.mode === 'unavailable' ? '—' : String(data.points))}<small>pt</small>`;
    }
  }

  // 全バトル共通：習得したサブ（ノア以外も）。端末モードの間は端末のデータ
  function getLearnedSub(id){
    const s = data.subs.get(keyOfChara(id));
    return s ? { element: s.element, shot_type: s.shot_type, power_pct: s.power_pct } : null;
  }

  // 起動時：前回の控えをすぐ使い、ログインが済んだらサーバーから読み直す
  loadCache();
  // build2401: トップの絵を先に読み込んでおく（開いた瞬間に紺色の背景だけが見えるのを防ぐ）
  (function preloadTopArt(){
    const go = () => ['dual_star_hero_bg.webp', 'ssl_panel_frame.webp', 'ssl_sortie_btn.webp', 'ssl_sub_btn.webp', 'ssl_icon_element.webp', 'ssl_icon_shot.webp', 'ssl_icon_power.webp', 'ssl_icon_pt.webp'].map(n => 'images/' + n + '?v=2402').forEach(src => {
      try { const im = new Image(); im.decoding = 'async'; im.src = src; if (im.decode) im.decode().catch(() => {}); } catch(_) {}
    });
    try { if (document.readyState === 'complete') setTimeout(go, 1500); else window.addEventListener('load', () => setTimeout(go, 1500), { once: true }); } catch(_) {}
  })();
  try { const m = localStorage.getItem(MODE_KEY); if (m === 'local' && isAdmin()) data.mode = 'local'; } catch(_) {}
  (function boot(tries){
    if (sb() && userId()) { void refresh(); return; }
    if (tries > 60) return;
    setTimeout(() => boot(tries + 1), 1000);
  })(0);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !run.active) void refresh(); });

  // ---------- build2382: 他の人のサブショット（フレンドの詳細・レイド/ランキングの編成） ----------
  // サーバー：get_players_sub_shots(p_user_ids text[]) → { "<user_id>": { "<chara_id>": {element, shot_type, power_pct, grade} } }
  const otherCache = new Map(); // user_id → { at, subs:{chara_id:sub} }
  const OTHER_TTL = 5 * 60 * 1000;
  let otherMissing = false;
  async function fetchPlayersSubs(ids){
    const want = Array.from(new Set((ids || []).map(v => String(v || '').trim().toLowerCase()).filter(Boolean)));
    const now = Date.now();
    const me = userId();
    const out = {};
    const need = [];
    want.forEach(id => {
      if (id === me && data.mode !== 'unavailable') { // 自分の分は手元のデータ
        const o = {}; data.subs.forEach((v, k) => { o[k] = { element: v.element, shot_type: v.shot_type, power_pct: v.power_pct }; });
        out[id] = o; return;
      }
      const c = otherCache.get(id);
      if (c && now - c.at < OTHER_TTL) out[id] = c.subs; else need.push(id);
    });
    const client = sb();
    if (need.length && !otherMissing && client && typeof client.rpc === 'function') {
      try {
        const res = await client.rpc('get_players_sub_shots', { p_user_ids: need.slice(0, 100) });
        if (res && res.error) throw res.error;
        const d = parse(res && res.data) || {};
        need.forEach(id => {
          const raw = d[id] || {};
          const subs = {};
          Object.keys(raw).forEach(k => { const n = normSub(Object.assign({ chara_id: Number(k) }, raw[k])); if (n) subs[Number(k)] = n; });
          otherCache.set(id, { at: now, subs });
          out[id] = subs;
        });
      } catch (err) {
        if (isMissingRpc(err)) otherMissing = true;
        console.warn('[sub shot lab] players subs failed', err);
      }
    }
    return out;
  }
  async function getPlayerSub(playerId, charaId){
    const id = String(playerId || '').trim().toLowerCase();
    if (!id) return null;
    const all = await fetchPlayersSubs([id]);
    return (all[id] && all[id][Number(charaId)]) || null;
  }
  // 表示用の1行（例：SUB 🔥火 HOMING 112%（A））
  function subLineInner(sub){
    if (!sub) return '<span class="ssl-sl-k">SUB</span><span class="ssl-sl-none">初期のまま</span>';
    const pct = Number(sub.power_pct);
    return `<span class="ssl-sl-k">SUB</span>${elementIcon(sub.element)}<span>${esc(ELEMENT_LABEL[sub.element] || '')}</span>`
      + `<span class="ssl-sl-t">${esc(typeLabel(sub.shot_type))}</span><b>${pct}%</b><em class="g-${esc(gradeOf(pct))}">${esc(gradeOf(pct))}</em>`;
  }
  // あとで中身を入れる置き場所。snapshot（記録時のサブ）があればそれを出す
  function subLineHTML(playerId, charaId, snapshot){
    const snap = snapshot ? normSub(Object.assign({ chara_id: Number(charaId) }, snapshot)) : null;
    if (snap) return `<span class="ssl-sub-line is-filled">${subLineInner(snap)}</span>`;
    return `<span class="ssl-sub-line" data-ssl-sub-user="${esc(String(playerId || '').toLowerCase())}" data-ssl-sub-chara="${Number(charaId) || 0}"></span>`;
  }
  async function fillSubLines(root){
    const box = root || document;
    const els = Array.from(box.querySelectorAll('.ssl-sub-line[data-ssl-sub-user]:not(.is-filled)'));
    if (!els.length) return;
    const all = await fetchPlayersSubs(els.map(el => el.getAttribute('data-ssl-sub-user')));
    els.forEach(el => {
      const u = el.getAttribute('data-ssl-sub-user'), c = Number(el.getAttribute('data-ssl-sub-chara'));
      if (!(u in all)) return; // 取れなかった時は何も出さない
      el.innerHTML = subLineInner(all[u][c] || null);
      el.classList.add('is-filled');
    });
  }
  // build2430: 編成カード（レイドのBEST PARTY・位相回遊のランキング）をタップすると、そのプレイヤーのキャラ詳細を開く
  //  （共通のキャラ詳細を閲覧専用で。index.html の openPlayerPartyCharacterDetail）
  //  カードの data-party-owner / -chara / -level / -lb / -owner-name / -sub（記録した時のサブ。JSON）を読む
  document.addEventListener('click', e => {
    const card = e.target && e.target.closest && e.target.closest('.dr-party-unit[data-party-chara], .po-ranking-party-unit[data-party-chara]');
    if (!card || typeof window.openPlayerPartyCharacterDetail !== 'function') return;
    e.preventDefault(); e.stopPropagation();
    const d = card.dataset;
    let sub;
    if (d.partySub) { try { sub = JSON.parse(d.partySub); } catch (_) { sub = undefined; } }
    window.openPlayerPartyCharacterDetail({
      ownerId: d.partyOwner || '', ownerName: d.partyOwnerName || '', charaId: Number(d.partyChara),
      level: d.partyLevel !== undefined && d.partyLevel !== '' ? Number(d.partyLevel) : null,
      limitBreak: d.partyLb !== undefined && d.partyLb !== '' ? Number(d.partyLb) : null,
      sub
    });
  }, true);

  // 記録用（レイドの編成記録などに一緒に保存する）
  function getSubSnapshot(id){
    const s = getLearnedSub(id);
    return s ? { element: s.element, shot_type: s.shot_type, power_pct: s.power_pct } : null;
  }

  window.SubShotLab = Object.freeze({
    open,
    fetchPlayersSubs,
    getPlayerSub,
    subLineHTML,
    fillSubLines,
    getSubSnapshot,
    refresh,
    getLearnedSub,
    hasSubRow: key => !byChara() && data.subs.has(Number(key)),
    getRunMembers,
    getDraftMember,
    getSubBadge,
    prepareStage,
    onBattleResult,
    returnFromBattle,
    isRunActive: () => !!run.active,
    STAGE_ID,
  });
  window.openSubShotLab = open;
})();
