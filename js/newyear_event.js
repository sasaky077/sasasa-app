// =========================================================
// ZERAPHIA build2480 — 正月イベント「百八ノ鐘」（イベント画面・ビンゴ・おみくじ・出撃の記録）
// ---------------------------------------------------------
// ・正月バトル（60秒）で光を集める → pt。ミッション達成で3×3のパネルが開き、効果が付く。ライン数ごとに報酬。
// ・おみくじは別コンテンツ。ptで引く、1人1箱・181本の箱。引き切ったら終わり。演出は js/newyear_omikuji.js。
// ・pt・パネル・報酬・くじはすべてサーバーで決める（仕様は newyear_event_server_v2.txt）
//     get_newyear_event_state() / begin_newyear_run(p_mode, p_party_ids) / finish_newyear_run(p_run_token, p_stats)
//     draw_newyear_omikuji(p_count, p_request_id)
// ・結果は送る前に端末へ残し、失敗したら自動で送り直す（同じ run_token はサーバーで1回分として扱う）。
// ・サーバー未作成の間：一般ユーザーは「準備中」。管理者は端末モード（報酬なし）で試せる。
// ・開催期間は js/home_banners.js の NEWYEAR_EVENT_PERIOD。盤面は js/newyear_battle.js。
// =========================================================
(function(){
  'use strict';
  const STAGE_ID = 'shooting_event_newyear';
  const LOCAL_KEY = 'zeraphia_newyear_local_v2', RETRY_KEY = 'zeraphia_newyear_unsent_v2';
  const COST = 70;

  const PANELS = Object.freeze([
    { id:1, cond:'1回\nクリアする',              op:'射速\n+20%' },
    { id:2, cond:'1回で大きい\n光を10個取って\nクリア', op:'光の成長\n3秒→2.5秒' },
    { id:3, cond:'光を累計\n3000pt\n集める',      op:'大きい光が\n残る時間延長\n5秒→7秒', count:p => p.pt_total, need:3000 },
    { id:4, cond:'1度も\n被弾せずに\nクリア',     op:'攻撃力\n1.2倍' },
    { id:5, cond:'一度のバトルで\n300pt以上\n獲得',   op:'獲得pt\n+20%' },
    { id:6, cond:'誰も\n倒れずに\nクリア',        op:'5秒ごとに\n光の発生数\n+2個' },
    { id:7, cond:'0ptで\nクリアする',            op:'マグダレーナ\nのHP\n−20%' },
    { id:8, cond:'10回\nクリアする',             op:'最大HP\n+20%', count:p => p.clears, need:10 },
    { id:9, cond:'ULTを\n使わずに\nクリア',       op:'ULTの\nたまる速さ\n+20%' }
  ]);
  const LINES = Object.freeze([
    ['row1',1,2,3],['row2',4,5,6],['row3',7,8,9],['col1',1,4,7],['col2',2,5,8],['col3',3,6,9],['diag1',1,5,9],['diag2',3,5,7]
  ]);
  const REWARDS = Object.freeze([
    { lines:1, name:'結晶 ×5', img:'images/icon_gem.webp' },
    { lines:2, name:'レイドリセット券 ×5', img:'images/item_raid_reset_ticket.webp' },
    { lines:3, name:'属性確定券 ×2', img:'images/item_sub_element_ticket.webp' },
    { lines:4, name:'ショット確定券 ×2', img:'images/item_sub_shot_ticket.webp' },
    { lines:5, name:'創世ptルーレット券（金）×2', img:'images/item_genesis_roulette_ticket_gold.webp' },
    { lines:6, name:'キャラ厳選ガチャ券 ×1 ＋ EX解放', img:'images/gacha_ticket_10.webp' }, // ちょうど7LINEは作れない（8枚で最大6、9枚で8）
    { lines:8, name:'お年玉チャレンジ 最大2027個', img:'images/icon_gem.webp', max:true }
  ]);
  const GRADES = { tokusho:'超大吉', daikichi:'大吉', chukichi:'中吉', shokichi:'小吉', suekichi:'末吉' };
  const ITEM_NAMES = {
    skin_28_limited_01:'限定衣装 ミモザ（晴れの日）', flower_sr:'聖霊花(SR)', flower_r:'聖霊花(R)', gem:'結晶', special_stage_ticket:'TICKET ノア', noah_ticket:'TICKET ノア', inori_challenge_ticket:'TICKET イノリ',
    genesis_roulette_ticket_silver:'創世ptルーレット券（銀）', raid_reset_ticket:'レイドリセット券', level_exp_small:'強化素材・銅', level_exp_medium:'強化素材・銀', level_exp_large:'強化素材・金'
  };
  // おみくじの中身（1人1箱・合計181本）。超大吉までの回数は 平均91回・最悪181回
  const EX_LINES = 6;
  const LOTS = Object.freeze([
    { key:'outfit',     grade:'tokusho',  n:1,  item:'skin_28_limited_01',     qty:1,  img:'images/chara_28_b_panel.webp' },
    { key:'gem',        grade:'daikichi', n:10, item:'gem',                    qty:10, img:'images/icon_gem.webp' },
    { key:'inori',      grade:'chukichi', n:10, item:'inori_challenge_ticket', qty:1,  img:'images/inori_stage_ticket.webp' },
    { key:'noah',       grade:'chukichi', n:10, item:'special_stage_ticket',   qty:1,  img:'images/special_stage_ticket.webp' },
    { key:'flower_r',   grade:'shokichi', n:20, item:'flower_r',               qty:1,  img:'images/item_flower_r.webp' },
    { key:'exp_large',  grade:'suekichi', n:40, item:'level_exp_large',        qty:2,  img:'images/item_exp_gold.webp' },
    { key:'exp_medium', grade:'suekichi', n:40, item:'level_exp_medium',       qty:3,  img:'images/item_exp_silver.webp' },
    { key:'exp_small',  grade:'suekichi', n:50, item:'level_exp_small',        qty:5,  img:'images/item_exp_bronze.webp' }
  ]);
  const TOTAL = LOTS.reduce((a, x) => a + x.n, 0);
  const omikujiOpen = () => isAdmin() || Date.now() >= Date.parse(window.NEWYEAR_OMIKUJI_START || 0);

  let run = null, busy = false, view = 'bingo', popup = null;

  // ---------- 小物 ----------
  const $id = id => document.getElementById(id);
  const sb = () => window.zsSupabase || null;
  const uid = () => { try{ return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); }catch(_){ return ''; } };
  const toast = m => { if(typeof window.showToast === 'function') window.showToast(m); };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const br = t => esc(t).replace(/\n/g, '<br>'), flat = t => String(t).replace(/\n/g, '');
  const int = v => Math.max(0, Math.floor(Number(v) || 0));
  const parse = d => { if(typeof d === 'string'){ try{ return JSON.parse(d); }catch(_){ return null; } } return Array.isArray(d) ? d[0] || null : d; };
  const isAdmin = () => !!(window.SasaphiaAdmin?.isEnabled?.()) || (() => { try{ return localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){ return false; } })();
  const isOpen = () => typeof window.isNewYearEventOpenNow === 'function' && window.isNewYearEventOpenNow();
  const canEnter = () => isOpen() || isAdmin();
  const missing = e => ['PGRST202','42883'].includes(String(e && e.code || '')) || /Could not find the function|does not exist/i.test(String(e && (e.message || e) || ''));
  function norm(p){
    p = p && typeof p === 'object' ? p : {};
    return { clears:int(p.clears), pt:int(p.pt), pt_total:int(p.pt_total), panels:(Array.isArray(p.panels) ? p.panels : []).map(Number).filter(n => n >= 1 && n <= 9),
      bingo:(Array.isArray(p.bingo) ? p.bingo : []).map(String), ex_unlocked:!!p.ex_unlocked, ex_clears:int(p.ex_clears), fuda_ticket:int(p.fuda_ticket) };
  }
  function normBox(b){
    const r = b && typeof b === 'object' ? b.remaining : null, old = !!(r && r.outfit === undefined); // old＝サーバーがまだ前の仕様（4箱方式）
    const m = {}; LOTS.forEach(x => { m[x.key] = r && !old ? Math.min(x.n, int(r[x.key])) : x.n; });
    return { remaining:m, old };
  }
  const st = { mode:'', loaded:false, loading:null, progress:norm(null), box:normBox(null), phase2:false, serverOpen:null };
  const left = () => Object.values(st.box.remaining).reduce((a, b) => a + b, 0);

  // お年玉チャレンジ：同じ札が n 枚なら、札の数 × n × n。上限2027
  const fudaScore = c => { const m = {}; (c || []).forEach(v => { m[v] = (m[v] || 0) + 1; }); return Math.min(2027, Object.keys(m).reduce((a, k) => a + Number(k) * m[k] * m[k], 0)); };

  // ---------- 端末モード（管理者だけ。サーバーと同じ規則を端末の中で再現。報酬は付かない） ----------
  const local = {
    read(){ try{ const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null') || {}; return { progress:norm(v.progress), box:normBox(v.box), fuda:v.fuda || null }; }catch(_){ return { progress:norm(null), box:normBox(null) }; } },
    save(v){ try{ localStorage.setItem(LOCAL_KEY, JSON.stringify(v)); }catch(_){} },
    get_newyear_event_state(){ return Object.assign({ ok:true, open:isOpen() }, this.read()); },
    begin_newyear_run(){ return { ok:true, run_token:'local-' + Date.now(), bell:devBell || Math.random() < .2, bell_at_ms:devBell ? 12000 : 15000 + Math.floor(Math.random() * 25000) }; },
    dev(k){ // DEVのお試しボタン
      const v = this.read(), p = v.progress;
      if(k === 'pt') p.pt += 5000;
      if(k === 'open'){ p.panels = PANELS.map(x => x.id); p.bingo = LINES.map(x => x[0]); p.ex_unlocked = true; }
      if(k === 'fuda'){ p.fuda_ticket = 1; v.fuda = null; }
      if(k === 'lucky'){ v.box = normBox(null); LOTS.forEach(x => { v.box.remaining[x.key] = x.key === 'outfit' ? 1 : 0; }); p.pt += 700; }
      if(k === 'reset'){ try{ ['opening','ending'].forEach(x => localStorage.removeItem(storyKey(x))); }catch(_){} v.fuda = null; v.progress = norm(null); v.box = normBox(null); }
      this.save(v); st.progress = v.progress; st.box = v.box;
    },
    finish_newyear_run({ p_stats:s }, bell, mode){
      const v = this.read(), p = v.progress, had = p.bingo.length;
      if(mode === 'ex'){
        const first = !!s.win && !p.ex_clears; if(s.win){ p.ex_clears++; if(!first){ p.pt += 100; p.pt_total += 100; } this.save(v); }
        return { ok:true, win:!!s.win, base_pt:0, gained_pt:s.win && !first ? 100 : 0, outfit_granted:first, title_granted:first, new_panels:[], new_bingo:[], new_rewards:[], progress:p };
      }
      const base = s.win ? int(s.small) + int(s.big) * 5 : 0;
      let gained = p.panels.includes(5) ? Math.floor(base * 1.2) : base;
      const bellOn = !!(s.win && s.bell && bell); if(bellOn) gained *= 2;
      p.pt += gained; p.pt_total += gained;
      const np = [], nb = [];
      if(s.win){
        p.clears++;
        const ok = { 1:true, 2:s.big >= 10, 3:p.pt_total >= 3000, 4:s.hits === 0, 5:base >= 300, 6:s.deaths === 0, 7:base === 0, 8:p.clears >= 10, 9:s.ults === 0 };
        PANELS.forEach(x => { if(ok[x.id] && !p.panels.includes(x.id)){ p.panels.push(x.id); np.push(x.id); } });
        LINES.forEach(([id, ...c]) => { if(!p.bingo.includes(id) && c.every(n => p.panels.includes(n))){ p.bingo.push(id); nb.push(id); } });
        if(p.bingo.length >= EX_LINES) p.ex_unlocked = true;
      }
      this.save(v);
      return { ok:true, win:!!s.win, base_pt:base, gained_pt:gained, bell_applied:bellOn, new_panels:np, new_bingo:nb, new_rewards:REWARDS.filter(r => r.lines > had && r.lines <= p.bingo.length).map(r => r.lines), progress:p };
    },
    draw_newyear_omikuji({ p_count }){
      const v = this.read(), b = v.box = normBox(v.box), res = [];
      const total = () => Object.values(b.remaining).reduce((a, c) => a + c, 0);
      const n = Math.min(p_count, total());
      if(!n) return { ok:false, error:'box_empty' };
      if(v.progress.pt < n * COST) return { ok:false, error:'not_enough_pt' };
      for(let i = 0; i < n; i++){
        let r = Math.random() * total();
        const x = LOTS.find(l => (r -= b.remaining[l.key]) < 0) || LOTS.find(l => b.remaining[l.key] > 0);
        b.remaining[x.key]--; res.push({ grade:x.grade, item_id:x.item, qty:x.qty });
      }
      v.progress.pt -= n * COST; this.save(v); return { ok:true, results:res, pt:v.progress.pt, box:b };
    },
    fudaDraw(){ let r = Math.random() * 99.8; for(const [n, w] of [[5,25],[10,25],[20,20],[30,15],[50,10],[100,4.8]]){ r -= w; if(r < 0) return n; } return 100; },
    get_newyear_fuda(){ const f = this.read().fuda; return f ? { ok:true, status:f.done ? 'done' : 'playing', cards:f.cards, redraws_left:f.left, score:fudaScore(f.cards), reward:f.done ? fudaScore(f.cards) : 0 } : { ok:true, status:'none', cards:[], redraws_left:3, score:0, reward:0 }; },
    start_newyear_fuda(){ const v = this.read(); if(!v.fuda){ if(!v.progress.fuda_ticket) return { ok:false, error:'no_ticket' }; v.progress.fuda_ticket = 0; v.fuda = { cards:[1,2,3,4,5].map(() => this.fudaDraw()), left:3, done:false }; this.save(v); } return this.get_newyear_fuda(); },
    redraw_newyear_fuda({ p_positions, p_turn }){ const v = this.read(), f = v.fuda; if(f && !f.done && f.left > 0 && f.left === p_turn){ p_positions.forEach(i => { f.cards[i - 1] = this.fudaDraw(); }); f.left--; this.save(v); } return this.get_newyear_fuda(); },
    claim_newyear_fuda(){ const v = this.read(); if(v.fuda){ v.fuda.done = true; this.save(v); } return this.get_newyear_fuda(); }
  };
  let devBell = false;
  const DEV_SERVER_KEY = 'zeraphia_newyear_dev_server_v1';
  const devServer = () => { try{ return localStorage.getItem(DEV_SERVER_KEY) === '1'; }catch(_){ return false; } };
  const useLocal = () => isAdmin() && !isOpen() && !devServer(); // 公開前・期間外のDEVは端末の中で遊ぶ（「本番のサーバー」をONにすると、本物の記録と報酬で試せる）
  // 公開されているかは、サーバーに聞く。開いたらホームのバナーを描き直す
  let probedAt = 0;
  async function probe(){
    if(window.NEWYEAR_SERVER_OPEN === true || !uid() || Date.now() - probedAt < 60000) return;
    const p = window.NEWYEAR_EVENT_PERIOD || {}; if(Date.now() < Date.parse(p.start) || Date.now() >= Date.parse(p.end)) return;
    const c = sb(); if(!c || typeof c.rpc !== 'function') return;
    probedAt = Date.now();
    try{ const r = await c.rpc('get_newyear_event_state', {}), d = parse(r && r.data); if(r && !r.error && d && d.ok) setServerOpen(d.open === true); }catch(_){}
  }
  function setServerOpen(v){
    if((window.NEWYEAR_SERVER_OPEN === true) === v) return;
    window.NEWYEAR_SERVER_OPEN = v;
    try{ if(typeof window.renderHomeEventBanners === 'function'){ window.renderHomeEventBanners(); if(typeof window.initHomeBannerSwipe === 'function') window.initHomeBannerSwipe(); } }catch(e){ console.warn('[newyear] banner refresh failed', e); }
  }
  async function call(fn, args, extra){
    if(st.mode === 'local') return local[fn](args || {}, extra);
    const c = sb(); if(!c || typeof c.rpc !== 'function') throw new Error('サーバーへ接続できません');
    const r = await c.rpc(fn, args || {});
    if(r && r.error) throw r.error;
    return parse(r && r.data) || {};
  }
  function load(force){
    if(st.loading) return st.loading;
    if(st.loaded && !force) return Promise.resolve(true);
    st.loading = (async () => {
      try{
        if(useLocal()){ const v = local.read(); st.mode = 'local'; st.progress = v.progress; st.box = v.box; st.loaded = true; return true; }
        if(st.mode === 'local') st.mode = '';
        const d = await call('get_newyear_event_state');
        if(!d || d.ok === false) throw new Error(d && d.error || 'state');
        st.mode = 'server'; st.progress = norm(d.progress); st.box = normBox(d.box); st.phase2 = !!d.phase2_open; st.loaded = true; setServerOpen(d.open === true); return true;
      }catch(e){
        if(missing(e)){
          st.mode = isAdmin() ? 'local' : 'none'; st.loaded = true;
          if(st.mode === 'local'){ const v = local.read(); st.progress = v.progress; st.box = v.box; }
          return st.mode === 'local';
        }
        console.warn('[newyear] load failed', e && (e.message || e)); return false;
      }
    })().finally(() => { st.loading = null; });
    return st.loading;
  }

  // ---------- 出撃の記録 ----------
  async function beginRun(mode, partyIds){
    if(!canEnter()){ toast('開催期間外です'); return false; }
    await load(false);
    if(st.mode !== 'server' && st.mode !== 'local'){ toast(st.mode === 'none' ? '正月バトルは準備中です' : '通信に失敗しました。もう一度お試しください'); return false; }
    try{
      const d = await call('begin_newyear_run', { p_mode:mode, p_party_ids:partyIds.map(Number) });
      if(!d || d.ok === false || !d.run_token){ toast(d && d.error === 'not_open' ? '開催期間外です' : '出撃を開始できませんでした'); return false; }
      run = { token:String(d.run_token), bell:!!d.bell, bell_at_ms:Number(d.bell_at_ms || 0), mode, local:st.mode === 'local', done:false };
      return true;
    }catch(e){ console.warn('[newyear] begin failed', e); toast('出撃を開始できませんでした。通信状態を確認してください'); return false; }
  }
  const readQ = () => { try{ const v = JSON.parse(localStorage.getItem(RETRY_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => x && x.token && Date.now() - x.at < 864e5 * 14) : []; }catch(_){ return []; } };
  const saveQ = q => { try{ if(q.length) localStorage.setItem(RETRY_KEY, JSON.stringify(q)); else localStorage.removeItem(RETRY_KEY); }catch(_){} };
  const dropQ = t => saveQ(readQ().filter(x => x.token !== t));
  function applyFinish(d){
    st.progress = norm(d.progress);
    if(d.outfit_granted){ popup = Object.assign(popup || {}, { outfit:true }); if(st.mode === 'server') reloadSkins(); }
    if((d.new_rewards || []).length) try{ if(typeof window.syncWalletFromServer === 'function') window.syncWalletFromServer(true); window.dispatchEvent(new CustomEvent('sasaphia:growth-resources-changed')); }catch(_){}
    if((d.new_panels || []).length || (d.new_rewards || []).length){ // RETRYで続けて遊んだ分は、戻った時にまとめて見せる
      const o = popup || {}; popup = { outfit:o.outfit, new_panels:(o.new_panels || []).concat(d.new_panels || []), new_bingo:(o.new_bingo || []).concat(d.new_bingo || []), new_rewards:(o.new_rewards || []).concat(d.new_rewards || []) };
    }
    return d;
  }
  function reloadSkins(){ try{ window.CharacterSkins?.reloadMySkins?.(); }catch(_){} }
  async function finishRun(stats){
    const r = run; if(!r || r.done) return null;
    r.done = true;
    if(r.local) return applyFinish(Object.assign(local.finish_newyear_run({ p_stats:stats }, r.bell, r.mode), { mode:r.mode }));
    saveQ(readQ().filter(x => x.token !== r.token).concat({ token:r.token, mode:r.mode, stats, user:uid(), at:Date.now() }));
    for(let i = 0; i < 2; i++){
      try{
        const d = await call('finish_newyear_run', { p_run_token:r.token, p_stats:stats });
        if(d && d.ok !== false){ dropQ(r.token); return applyFinish(Object.assign(d, { mode:r.mode })); }
        console.warn('[newyear] finish refused', d && d.error); break;
      }catch(e){ console.warn('[newyear] finish failed', e && (e.message || e)); if(!i) await new Promise(f => setTimeout(f, 1200)); }
    }
    scheduleRetry(5000);
    return { unsent:true };
  }
  let timer = 0, delay = 5000, flushing = false;
  function scheduleRetry(ms){ clearTimeout(timer); if(readQ().length) timer = setTimeout(flush, ms); }
  async function flush(){
    if(flushing) return;
    if(window.__zsBattleRunning){ scheduleRetry(5000); return; }
    const me = uid(), q = readQ().filter(x => x.user === me); if(!q.length) return;
    flushing = true; let ok = false;
    try{
      if(st.mode !== 'server') await load(true);
      if(st.mode === 'server') for(const x of q){
        const d = await call('finish_newyear_run', { p_run_token:x.token, p_stats:x.stats });
        if(d && d.ok !== false){ dropQ(x.token); applyFinish(Object.assign(d, { mode:x.mode })); ok = true; toast('保存していた結果を送りました' + (d.outfit_granted ? '（限定衣装を獲得）' : '（+' + int(d.gained_pt) + 'pt）')); }
      }
    }catch(e){ console.warn('[newyear] resend failed', e && (e.message || e)); }
    finally{ flushing = false; delay = ok ? 5000 : Math.min(300000, delay * 1.6); scheduleRetry(delay); if(ok && isShown()){ render(); showPopup(); } }
  }
  window.addEventListener('online', () => { delay = 5000; scheduleRetry(1500); });
  document.addEventListener('visibilitychange', () => { if(!document.hidden){ delay = 5000; scheduleRetry(3000); } });
  function resultText(r, win){
    if(!win) return run && run.mode === 'ex' ? 'なし' : '0pt';
    if(!r) return '―';
    if(r.outfit_granted) return '衣装「黒椿」を獲得';
    if(r.unsent) return '保存済み（後で自動送信）';
    return '+' + int(r.gained_pt) + 'pt' + (r.bell_applied ? '（招福 ×2）' : '');
  }
  // 戦闘画面を消す前に呼ばれる。途中で抜けた出撃は負け（0pt）として記録する
  function returnFromBattle(){
    if(run && !run.done) void finishRun({ win:false, small:0, big:0, stolen:0, bell:false, deaths:0, hits:0, ults:0, elapsed_ms:0 });
    show(); render(); setTimeout(showPopup, 500);
  }
  function getBattleOptions(){
    const has = id => st.progress.panels.includes(id);
    return { fireRateMul:has(1) ? 1.2 : 1, growMs:has(2) ? 2500 : 3000, bigLifeMs:has(3) ? 7000 : 5000, extraLights:has(6) ? 2 : 0, atkMul:has(4) ? 1.2 : 1, enemyHpMul:has(7) ? .8 : 1, hpMul:has(8) ? 1.2 : 1, ultGainMul:has(9) ? 1.2 : 1 };
  }

  // ---------- 画面 ----------
  const isShown = () => !!$id('newyear-event-screen')?.classList.contains('is-open');
  function periodText(){
    const f = s => { const d = new Date(Date.parse(s) + 324e5); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + d.getUTCHours() + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
    const p = window.NEWYEAR_EVENT_PERIOD || {}; return f(p.start) + ' 〜 ' + f(p.end);
  }
  function ensure(){
    let r = $id('newyear-event-screen'); if(r) return r;
    r = document.createElement('div'); r.id = 'newyear-event-screen';
    r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', '百八ノ鐘');
    r.innerHTML = '<div class="pe-bg" aria-hidden="true"></div><div class="pe-scroll"><header class="pe-head">' +
      '<img class="pe-banner" src="images/home_banner_newyear.webp" alt="百八ノ鐘" onerror="this.hidden=true;this.nextElementSibling.hidden=false">' +
      '<div class="pe-title" hidden><small>NEW YEAR EVENT</small><b>百八ノ鐘</b></div><p class="pe-period"></p></header>' +
      '<div class="ny-tabs" role="tablist"><button type="button" data-ny-tab="bingo">ビンゴ</button><button type="button" data-ny-tab="omikuji">おみくじ</button></div>' +
      '<div class="ny-body"></div><p class="pe-note" hidden></p></div>' +
      '<footer class="pe-foot"><button type="button" class="pe-close">戻る</button><button type="button" class="pe-go"><b>出撃</b><small></small></button></footer>';
    r.addEventListener('click', onClick);
    document.body.appendChild(r); return r;
  }
  function bingoHTML(){
    const p = st.progress, lit = new Set();
    LINES.forEach(([id, ...c]) => { if(p.bingo.includes(id)) c.forEach(n => lit.add(n)); });
    const n = p.bingo.length;
    return '<section class="pe-section"><h3 class="pe-h"><small>MISSION BINGO</small>ミッションビンゴ</h3><p class="pe-lead">ミッションを達成するとパネルが開き、効果がずっと付きます。</p><div class="pe-board">' +
      PANELS.map(x => { const o = p.panels.includes(x.id);
        return '<div class="pe-cell' + (o ? ' is-open' : '') + (lit.has(x.id) ? ' is-bingo' : '') + '" data-ny-cell="' + x.id + '"><span class="pe-cell-no">' + x.id + '</span>' +
          (o ? '<b class="pe-cell-op">' + br(x.op) + '</b><small class="pe-cell-done">OPEN</small>' : '<small class="pe-cell-cond">' + br(x.cond) + '</small>' + (x.count ? '<em class="pe-cell-prog">' + Math.min(x.need, x.count(p)) + ' / ' + x.need + '</em>' : '')) + '</div>'; }).join('') +
      '</div></section><section class="pe-section"><h3 class="pe-h"><small>BINGO REWARD</small>ビンゴ報酬</h3><p class="pe-lead"><b class="pe-bingo-count">' + n + ' / 8 LINE</b></p><ul class="pe-rewards">' +
      REWARDS.map(r => '<li class="pe-rw' + (n >= r.lines ? ' is-got' : '') + (r.max ? ' is-outfit' : '') + '"><span class="pe-rw-line">' + (r.max ? 'MAX<br>BINGO' : r.lines + '<small>LINE</small>') + '</span><img class="pe-rw-img" src="' + r.img + '" alt="" onerror="this.style.visibility=\'hidden\'"><b class="pe-rw-name">' + esc(r.name) + '</b><em class="pe-rw-state">' + (n >= r.lines ? (r.max ? '挑戦' : '獲得') : '') + '</em></li>').join('') +
      '</ul></section>' +
      exHTML(p, n) +
      '<div class="ny-story"><button type="button" data-ny-story="opening">物語：はじまり</button><button type="button" data-ny-story="ending"' + (p.ex_clears || useLocal() ? '' : ' disabled') + '>物語：おわり</button></div>' +
      '<button type="button" class="pe-rule-bar" data-ny-rule><span class="pe-rule-bar-k">RULE</span><span class="pe-rule-bar-t">正月バトルの遊び方</span><span style="margin-left:auto"></span><span class="pe-rule-bar-arrow" aria-hidden="true">›</span></button>';
  }
  function devHTML(){
    const on = window.CharacterSkins?.getEquippedSkinId?.(8) === 'limited_01', on2 = window.CharacterSkins?.getEquippedSkinId?.(28) === 'limited_01', b = (k, t, x) => '<button type="button" data-ny-dev="' + k + '"' + (x ? ' class="is-on"' : '') + '>' + t + '</button>';
    const server = b('server', '本番のサーバーで試す：' + (devServer() ? 'ON' : 'OFF'), devServer());
    if(devServer()) return '<b>DEVモード（本番のサーバー）</b>' + (st.mode === 'server' ? '本物の記録が残り、報酬も付きます' : 'サーバーがまだできていません') + '<span class="ny-dev">' + server + '</span>';
    return '<b>DEVモード</b>記録はこの端末だけ。報酬は付きません<span class="ny-dev">' + server + b('fuda', 'お年玉チャレンジ') + b('pt', '+5000pt') + b('open', 'パネル全開放') + b('bell', '鈴を必ず出す：' + (devBell ? 'ON' : 'OFF'), devBell) + b('skin', '黒椿を試着：' + (on ? 'ON' : 'OFF'), on) + b('skin2', '晴れの日を試着：' + (on2 ? 'ON' : 'OFF'), on2) + b('lucky', '次で超大吉') + b('pick', '厳選ガチャ') + b('reset', '最初から') + '</span>';
  }
  function onDev(k){
    if(k === 'server'){ try{ localStorage.setItem(DEV_SERVER_KEY, devServer() ? '0' : '1'); }catch(_){} st.mode = ''; void load(true).then(render); return; }
    if(st.mode !== 'local') return;
    if(k === 'fuda'){ local.dev('fuda'); render(); void openFuda(); return; }
    if(k === 'bell') devBell = !devBell;
    else if(k === 'pick'){ window.SelectGacha?.open({ dev:true }); return; }
    else if(k === 'skin') window.CharacterSkins?.devTry?.(8, 'limited_01');
    else if(k === 'skin2') window.CharacterSkins?.devTry?.(28, 'limited_01');
    else { if(k === 'reset' && !window.confirm('お試しの記録を最初に戻しますか？')) return; local.dev(k); }
    render();
  }
  function exHTML(p, n){
    const on = p.ex_unlocked || useLocal();
    return '<section class="pe-section ny-ex' + (on ? ' is-unlocked' : '') + '"><h3 class="pe-h"><small>EXTRA STAGE</small>煩悩を狩る黒き鎌</h3><div class="ny-ex-card"><img src="images/chara_08_b_cutin.webp" alt=""><b class="ny-ex-diff">難易度　絶望</b></div>' +
      '<p class="pe-lead">即死の弾幕と、動きを奪う鎌。<br>初回クリアで限定衣装 <b>マグダレーナ（黒椿）</b>' + (p.ex_clears ? '　獲得済み' : '') + '</p>' +
      '<button type="button" class="ny-next" data-ny-ex' + (on ? '' : ' disabled') + '>' + (on ? '挑戦する' : EX_LINES + ' LINEで解放（いま ' + n + ' LINE）') + '</button></section>';
  }
  function omikujiHTML(){
    if(!omikujiOpen()) return '<section class="pe-section ny-omi"><h3 class="pe-h"><small>OMIKUJI</small>おみくじ</h3><p class="pe-lead">1月1日 0:00 から引けます。<br>集めたptは、それまで貯めておけます。</p></section>';
    const b = st.box, p = st.progress, n = left(), got = !b.remaining.outfit;
    if(b.old) return '<section class="pe-section ny-omi"><h3 class="pe-h"><small>OMIKUJI</small>おみくじ</h3><p class="pe-lead">準備中です。もう少しお待ちください。</p></section>';
    const ten = Math.min(10, n), sum = (g, f) => LOTS.filter(x => x.grade === g).reduce((a, x) => a + f(x), 0);
    return '<section class="pe-section ny-omi"><h3 class="pe-h"><small>OMIKUJI</small>おみくじ</h3>' +
      '<div class="ny-top1' + (got ? ' is-got' : '') + '"><img src="images/chara_28_b_panel.webp" alt=""><span><small>超大吉</small><b>限定衣装 ミモザ（晴れの日）</b><i>' + (got ? '獲得済み' : 'この中に、必ず1本') + '</i></span></div>' +
      '<div class="ny-pt"><span>所持pt</span><b>' + p.pt.toLocaleString('ja-JP') + '</b><small>pt</small></div>' +
      '<div class="ny-left"><span>残り</span><b>' + n + '</b><span>本 / ' + TOTAL + '本</span></div><div class="ny-gauge"><i style="width:' + (n / TOTAL * 100).toFixed(1) + '%"></i></div>' +
      (n ? '<div class="ny-draw"><button type="button" data-ny-draw="1"' + (p.pt < COST || busy ? ' disabled' : '') + '><b>1回引く</b><small>' + COST + 'pt</small></button>' +
        '<button type="button" data-ny-draw="' + ten + '"' + (p.pt < COST * ten || ten < 2 || busy ? ' disabled' : '') + '><b>' + ten + '回引く</b><small>' + COST * ten + 'pt</small></button></div>' : '<p class="pe-lead">すべて引き終わりました。</p>') +
      '<ul class="ny-grades">' + Object.keys(GRADES).map(k => { const m = sum(k, x => b.remaining[x.key]); return '<li class="g-' + k + (m ? '' : ' is-out') + '"><b>' + GRADES[k] + '</b><span>' + LOTS.filter(x => x.grade === k).map((x, i, a) => '<u><img src="' + x.img + '" alt="" loading="lazy">' + esc(ITEM_NAMES[x.item]) + (k === 'tokusho' ? '' : ' ×' + x.qty) + (a.length > 1 ? '<q>' + b.remaining[x.key] + '</q>' : '') + '</u>').join('') + '</span><em>' + m + ' / ' + sum(k, x => x.n) + '</em></li>'; }).join('') + '</ul>' +
      '<p class="ny-omi-note">引いたくじは、箱に戻りません。</p></section>';
  }
  function render(){
    const r = ensure();
    r.querySelector('.pe-period').textContent = '開催期間　' + periodText();
    r.querySelectorAll('[data-ny-tab]').forEach(b => { const on = b.dataset.nyTab === view; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on)); });
    r.querySelector('.ny-body').innerHTML = view === 'omikuji' ? omikujiHTML() : bingoHTML();
    const note = r.querySelector('.pe-note');
    const dev = isAdmin() && !isOpen();
    note.hidden = !(dev || st.mode === 'none');
    if(dev) note.innerHTML = devHTML(); else note.textContent = '正月バトルは、まもなく遊べるようになります';
    const go = r.querySelector('.pe-go'), ok = canEnter() && st.mode !== 'none';
    go.disabled = !ok; go.querySelector('small').textContent = !canEnter() ? '開催期間外です' : st.mode === 'none' ? '準備中' : '60秒以内に マグダレーナを止めろ';
  }
  function show(){ ensure().classList.add('is-open'); }
  function close(){ $id('newyear-event-screen')?.classList.remove('is-open'); }
  async function open(){ if(!canEnter()){ toast('開催期間外です'); return; } show(); render(); await load(true); render(); if(isShown() && st.mode !== 'none' && !storySeen('opening')) playStory('opening'); }

  async function draw(n){
    if(busy) return; busy = true; render();
    const id = (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)));
    try{
      let d = null;
      for(let i = 0; i < 3 && !d; i++){ try{ d = await call('draw_newyear_omikuji', { p_count:n, p_request_id:id }); }catch(e){ if(i === 2) throw e; await new Promise(f => setTimeout(f, 900)); } } // 同じIDなので二重には引かれない
      if(!d || d.ok === false){ toast(d && d.error === 'not_enough_pt' ? 'ptが足りません' : d && d.error === 'box_empty' ? 'すべて引き終わりました' : 'おみくじを引けませんでした'); await load(true); return; }
      st.progress.pt = int(d.pt); st.box = normBox(d.box); showDraw(d.results || []);
      if(st.mode === 'server') try{ if(typeof window.syncWalletFromServer === 'function') window.syncWalletFromServer(true); window.dispatchEvent(new CustomEvent('sasaphia:growth-resources-changed')); }catch(_){}
    }catch(e){ console.warn('[newyear] draw failed', e); toast('通信に失敗しました。所持ptを確認してください'); await load(true); }
    finally{ busy = false; render(); }
  }
  // ---------- お年玉チャレンジ ----------
  let fuda = null, fudaPick = new Set(), fudaBusy = false;
  async function openFuda(){
    if(st.mode !== 'server' && st.mode !== 'local') return;
    if(st.progress.bingo.length < 8 && st.mode === 'server'){ toast('8LINE（MAX BINGO）で挑戦できます'); return; }
    fuda = null; fudaPick.clear(); fudaRender();
    try{ const d = await call('get_newyear_fuda'); if(!d || d.ok === false){ toast(d && d.error === 'not_open' ? 'お年玉チャレンジは準備中です' : 'お年玉チャレンジを開けませんでした'); $id('newyear-event-result')?.remove(); return; } fuda = d; }
    catch(e){ console.warn('[newyear] fuda failed', e); toast(missing(e) ? 'お年玉チャレンジは準備中です' : '通信に失敗しました'); $id('newyear-event-result')?.remove(); return; }
    fudaRender();
  }
  async function fudaCall(fn, args){
    if(fudaBusy) return; fudaBusy = true; fudaRender();
    try{ let d = await call(fn, args); if(!d || d.ok === false){ toast(d && d.error === 'no_ticket' ? '挑戦権がありません' : 'うまくいきませんでした。もう一度お試しください'); d = await call('get_newyear_fuda'); } if(d && d.ok) fuda = d; }
    catch(e){ console.warn('[newyear] fuda failed', e); toast('通信に失敗しました。もう一度お試しください'); try{ const d = await call('get_newyear_fuda'); if(d && d.ok) fuda = d; }catch(_){} }
    finally{
      fudaBusy = false; fudaPick.clear(); fudaRender();
      if(fuda && fuda.status === 'done' && st.mode === 'server') try{ if(typeof window.syncWalletFromServer === 'function') window.syncWalletFromServer(true); window.dispatchEvent(new CustomEvent('sasaphia:growth-resources-changed')); }catch(_){}
    }
  }
  function fudaRender(){
    const o = $id('newyear-event-result')?.querySelector('.ny-fuda') ? $id('newyear-event-result') : overlay('newyear-event-result', '<div class="per-card ny-fuda"></div>');
    const f = fuda, c = o.querySelector('.ny-fuda'), head = '<small class="per-kicker">NEW YEAR GIFT</small><h3>お年玉チャレンジ</h3>', dis = fudaBusy ? ' disabled' : '';
    if(!f){ c.innerHTML = head + '<p class="ny-fuda-t">読み込み中…</p>'; return; }
    if(f.status === 'none'){
      c.innerHTML = head + '<p class="ny-fuda-t">5枚の福札を引きます。<br>気に入らない札は、3回まで引き直せます。<br>同じ札をそろえるほど、結晶が増えます。</p><p class="ny-fuda-ex">例：<b>50</b> が3枚 → 50×3×3 ＝ <b>450個</b><br>上限は 2027個</p><button type="button" class="per-go" data-fuda="start"' + dis + '>福札を引く</button><button type="button" class="per-ok ny-sub">あとで</button>';
    }else{
      const done = f.status === 'done', m = {}; f.cards.forEach(v => { m[v] = (m[v] || 0) + 1; });
      const keys = Object.keys(m).map(Number).sort((a, b) => b * m[b] * m[b] - a * m[a] * m[a]);
      c.innerHTML = head + '<div class="ny-cards">' + f.cards.map((v, i) => '<button type="button" class="ny-fd' + (m[v] > 1 ? ' is-pair' : '') + (v >= 50 ? ' is-high' : '') + (fudaPick.has(i + 1) ? ' is-pick' : '') + '" data-fuda-card="' + (i + 1) + '"' + (done || !f.redraws_left || fudaBusy ? ' disabled' : '') + ' aria-pressed="' + fudaPick.has(i + 1) + '"><small>福</small><b>' + v + '</b></button>').join('') + '</div>' +
        '<p class="ny-fuda-calc">' + keys.map(k => k + (m[k] > 1 ? '×' + m[k] + '×' + m[k] : '')).join(' ＋ ') + '</p><p class="ny-fuda-score"><b>' + int(done ? f.reward : f.score).toLocaleString('ja-JP') + '</b>個</p>' +
        (done ? '<p class="ny-fuda-t">' + (st.mode === 'local' ? 'DEVのお試しです。結晶は付きません' : '結晶を受け取りました') + '</p><button type="button" class="per-ok">OK</button>'
          : (f.redraws_left ? '<p class="ny-fuda-t">' + (fudaPick.size ? fudaPick.size + '枚を引き直します' : '引き直す札を選んでください') + '（あと' + f.redraws_left + '回）</p><button type="button" class="per-go" data-fuda="redraw"' + (fudaPick.size ? dis : ' disabled') + '>選んだ札を引き直す</button>' : '') +
            '<button type="button" class="' + (f.redraws_left ? 'per-sub' : 'per-go') + '" data-fuda="claim"' + dis + '>この札で受け取る</button>');
    }
  }
  document.addEventListener('click', e => {
    const o = $id('newyear-event-result'); if(!o || !o.contains(e.target) || !fuda) return;
    const k = e.target.closest('[data-fuda-card]'); if(k && !k.disabled){ const i = Number(k.dataset.fudaCard); fudaPick.has(i) ? fudaPick.delete(i) : fudaPick.add(i); fudaRender(); return; }
    const b = e.target.closest('[data-fuda]'); if(!b || b.disabled) return;
    if(b.dataset.fuda === 'start') void fudaCall('start_newyear_fuda');
    if(b.dataset.fuda === 'redraw') void fudaCall('redraw_newyear_fuda', { p_positions:[...fudaPick].sort(), p_turn:int(fuda.redraws_left) });
    if(b.dataset.fuda === 'claim' && (!fuda.redraws_left || window.confirm('引き直しが あと' + fuda.redraws_left + '回 残っています。\nこの札で受け取りますか？'))) void fudaCall('claim_newyear_fuda');
  });
  function overlay(id, html){
    $id(id)?.remove();
    const o = document.createElement('div'); o.id = id; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.innerHTML = html;
    o.addEventListener('click', e => { if(e.target === o || e.target.closest('.per-ok,.prg-close')) o.remove(); });
    document.body.appendChild(o); return o;
  }
  function showDraw(list){
    if(st.mode === 'server' && list.some(x => x.grade === 'tokusho')) reloadSkins();
    const opt = { names:ITEM_NAMES, grades:GRADES, icon:x => (LOTS.find(l => l.item === x.item_id) || {}).img, note:st.mode === 'local' ? '端末モードのため付与されません' : '' };
    if(window.NewYearOmikuji){ try{ window.NewYearOmikuji.play(list, opt); return; }catch(e){ console.warn('[newyear] omikuji play failed', e); window.NewYearOmikuji.close(); } }
    // 演出のファイルが読めていない時も、結果だけは必ず見せる
    overlay('newyear-event-result', '<div class="per-card ny-drawn"><small class="per-kicker">OMIKUJI</small><h3>おみくじの結果</h3><ul class="per-list">' + list.map(x => '<li class="g-' + esc(x.grade) + '"><b class="gr">' + (GRADES[x.grade] || '') + '</b><span>' + esc(ITEM_NAMES[x.item_id] || x.item_id) + ' ×' + int(x.qty) + '</span></li>').join('') + '</ul>' +
      (isAdmin() ? '<p class="per-note">DEV：js/newyear_omikuji.js が読み込めていません</p>' : '') + '<button type="button" class="per-ok">OK</button></div>');
  }
  // ---------- 物語（はじめて開いた時と、EXを初めてクリアした時。あとから読み直せる） ----------
  const WHO = { eri:['エリ', 'images/chara_01_panel.webp'], mimosa:['ミモザ', 'images/chara_28_panel.webp'], mag:['マグダレーナ', 'images/chara_08_b_panel.webp'] };
  const STORY = {
    opening:[
      ['eri', '除夜の鐘、もう鳴ってるよ。\nマグダレーナ、どこに行ったんだろう。'],
      ['mag', '……見つけた。\n煩悩の匂いが、しますね。'],
      ['eri', 'マグダレーナ！\nその着物、すごく似合って……'],
      ['mag', '動かないで。\n百八つ、ぜんぶ。\n狩ってあげますから……'],
      ['eri', 'え。\nなんで、私に鎌を向けてるの？'],
      ['mimosa', '……様子がおかしいわね。\n彼女、あんな話し方をしたかしら。'],
      ['mag', 'ふふ……。\n鐘は、あと何回でしたっけ。'],
      ['mimosa', '来るわよ。\n話は、止めてから聞きましょう。']
    ],
    ending:[
      ['mag', '……あれ。\n私、なにをしていたの。'],
      ['eri', '覚えてないの！？\n煩悩を狩るって、ずっと追いかけてきたんだよ！'],
      ['mag', '……甘い匂いのするものを、\nもらったところまでは。'],
      ['mimosa', 'お屠蘇ね。\n空の瓶が、三本。'],
      ['eri', '三本！？'],
      ['mag', '……甘酒だと、思ったの。'],
      ['mimosa', 'つまり、酔って暴れていただけ。\nふふ、煩悩まみれは誰だったのかしら。'],
      ['mag', '……お願い。\n今日のことは、忘れて。'],
      ['mimosa', '何のこと？\nふふ……もう、覚えていないわ。'],
      ['eri', 'あけましておめでとう、マグダレーナ。\n……お水、飲む？']
    ]
  };
  const storyKey = k => 'zeraphia_newyear_story_' + k + '_v1:' + uid();
  const storySeen = k => { try{ return localStorage.getItem(storyKey(k)) === '1'; }catch(_){ return true; } };
  function playStory(k, done){
    try{ localStorage.setItem(storyKey(k), '1'); }catch(_){}
    $id('newyear-story')?.remove();
    const list = STORY[k], o = document.createElement('div'); let i = -1;
    o.id = 'newyear-story'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', '百八ノ鐘 物語');
    o.innerHTML = '<button type="button" class="nys-skip">とばす</button><img class="nys-face" alt=""><div class="nys-box"><b></b><p></p><i aria-hidden="true">▼</i></div>';
    const finish = () => { o.remove(); if(done) done(); };
    const next = () => { if(++i >= list.length){ finish(); return; } const [w, t] = list[i], [name, img] = WHO[w], f = o.querySelector('.nys-face');
      if(o.dataset.who !== w){ o.dataset.who = w; f.src = img; f.classList.remove('in'); void f.offsetWidth; f.classList.add('in'); }
      o.querySelector('b').textContent = name; o.querySelector('p').textContent = t; };
    o.addEventListener('click', e => { e.stopPropagation(); if(e.target.closest('.nys-skip')) finish(); else next(); });
    Object.values(WHO).forEach(v => { new Image().src = v[1]; });
    document.body.appendChild(o); next();
  }
  function showPopup(){
    if(popup && popup.outfit && isShown() && !storySeen('ending')){ playStory('ending', showPopup); return; }
    const d = popup; popup = null; if(!d || !isShown()) return;
    const ps = (d.new_panels || []).map(id => PANELS.find(p => p.id === Number(id))).filter(Boolean), rs = (d.new_rewards || []).map(n => REWARDS.find(r => r.lines === Number(n))).filter(Boolean);
    overlay('newyear-event-result', '<div class="per-card"><small class="per-kicker">108 BELLS</small>' +
      (d.outfit ? '<img class="ny-outfit" src="images/chara_08_b.webp" alt=""><h3>限定衣装を獲得</h3><p class="per-lines">マグダレーナ（黒椿）</p>' : '') +
      (ps.length ? '<h3>パネルが開きました</h3><ul class="per-list">' + ps.map(p => '<li><span class="per-no">' + p.id + '</span><b>' + esc(flat(p.op)) + '</b></li>').join('') + '</ul>' : '') +
      ((d.new_bingo || []).length ? '<h3 class="per-bingo">BINGO</h3><p class="per-lines">' + st.progress.bingo.length + ' LINE</p>' : '') +
      (rs.length ? '<ul class="per-list">' + rs.map(r => '<li><img src="' + r.img + '" alt=""><b>' + esc(r.name) + '</b></li>').join('') + '</ul>' : '') +
      (st.mode === 'local' && rs.length ? '<p class="per-note">端末モードのため報酬は付きません</p>' : '') + '<button type="button" class="per-ok">OK</button></div>');
  }
  const li = (ic, b, s) => '<li><span class="prg-icon"><i class="ny-ic ' + ic + '"></i></span><p><b>' + b + '</b><small>' + s + '</small></p></li>';
  function showRule(){
    overlay('newyear-event-rule-guide', '<div class="prg-card"><small class="prg-kicker">HOW TO PLAY</small><h3>正月バトルの遊び方</h3><ul class="prg-list">' +
      li('l1', '光に触れて集める。', '小さい光は1pt。3秒で大きくなり、5ptに') +
      li('en', '鎌が光を刈り取る。', '赤い円が光ったら、すぐ刈られる合図。鎌に触れると、3秒動けない。時間を止めると、光も育ちません') +
      li('gr', '格子レーザーは即死。', '15秒と45秒の2回。予告線が出たら、マスの中へ') +
      li('be', '招福の鈴でptが2倍。', 'たまに現れます。敵に取られる前に') +
      '</ul><p class="prg-rank">60秒以内にマグダレーナを止めよう<small>倒せないと、集めたptは持ち帰れません。<br>早く倒すと攻撃が止まり、残り時間は光を集め放題です</small></p><div class="prg-actions"><button type="button" class="prg-close">閉じる</button></div></div>');
  }
  function sortie(ex){
    if(!canEnter()){ toast('開催期間外です'); return; }
    if(typeof window.openShootingEvent !== 'function' || !window.ShootingCoreReady){ try{ window.openShootingEvent?.(); }catch(_){} toast('戦闘の準備中です。少し待ってからもう一度押してください'); return; }
    const key = 'zeraphia_newyear_rule_v1:' + uid(); let seen = true; try{ seen = localStorage.getItem(key) === '1'; localStorage.setItem(key, '1'); }catch(_){}
    if(!seen && ex !== true){ showRule(); return; }
    close(); window.__shootingReturnContext = { type:'newyearEvent' };
    try{ window.openShootingEvent({ stageId:ex === true ? STAGE_ID + '_ex' : STAGE_ID }); }catch(e){ console.error('[newyear] open failed', e); show(); toast('戦闘を開けませんでした'); }
  }
  function onClick(e){
    const t = e.target, q = s => t.closest(s);
    if(q('.pe-close')){ close(); return; }
    const dv = q('[data-ny-dev]'); if(dv){ onDev(dv.dataset.nyDev); return; }
    if(q('.pe-go')){ sortie(); return; }
    if(q('[data-ny-rule]')){ showRule(); return; }
    const sb1 = q('[data-ny-story]'); if(sb1){ if(!sb1.disabled) playStory(sb1.dataset.nyStory); return; }
    const ex = q('[data-ny-ex]'); if(ex){ if(!ex.disabled) sortie(true); return; }
    if(q('.pe-rw.is-outfit')){ void openFuda(); return; }
    const tab = q('[data-ny-tab]'); if(tab){ view = tab.dataset.nyTab; if(view === 'omikuji' && omikujiOpen()) window.NewYearOmikuji?.preload(); render(); ensure().querySelector('.pe-scroll').scrollTop = 0; return; }
    const d = q('[data-ny-draw]'); if(d && !d.disabled){ void draw(Number(d.dataset.nyDraw)); return; }
    const c = q('[data-ny-cell]'); if(c){ const p = PANELS.find(x => x.id === Number(c.dataset.nyCell)); if(p) toast(flat(p.cond) + '　→　' + flat(p.op)); }
  }

  window.openNewYearEventFromHome = () => { void open(); return true; };
  window.NewYearEvent = Object.freeze({ STAGE_ID, open, close, load, beginRun, finishRun, resultText, returnFromBattle, getBattleOptions, getRun:() => run ? { bell:run.bell, bell_at_ms:run.bell_at_ms } : {}, isOpen, getProgress:() => norm(st.progress) });
  scheduleRetry(8000);
  setTimeout(probe, 3000); setInterval(probe, 180000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) void probe(); });
})();
