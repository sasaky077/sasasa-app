/* =========================================================
   build2630: 同じキャラを2体以上持っている時の「どの1体か」を決める共通部品
   window.CharaRows
     .list(charaId)          … 持っている個体（入手した順）
     .best(charaId)          … 一番育った1体（凸 → Lv → 入手順）。キャラ一覧・詳細の代表
     .current(charaId)       … 戦闘で使う1体（選んだ個体。選んでいなければ一番育った1体）
     .select(charaId, rowId) … 使う個体を選ぶ（端末とサーバーに保存）
     .flush()                … 出撃の直前に、まだ届いていない選択をサーバーへ送る
     .withRow(id, rowId, fn) … fn の間だけ、そのキャラをこの個体として扱う（Lv・凸・衣装・サブショットの表示用）
     .withBest(id, fn)       … fn の間だけ、一番育った1体として扱う
     .home(charaId) / .support(charaId) … ホーム／フレンド使用に置いた個体（指定がなければ null）
   個体のID = collected_characters.id（box の db_id）
   ========================================================= */
(function(){
  'use strict';
  const S = { uid:'', selected:{}, home:0, support:0, dirty:new Set(), serverOk:true };
  const override = new Map(); // charaId → rowId（withRow の間だけ）
  const uid = () => { try{ return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); }catch(_){ return ''; } };
  const KEY = () => 'zeraphia_selected_rows_v1:' + (uid() || 'guest');
  const rid = e => Number(e && e.db_id || 0);
  const lvOf = e => Math.max(1, Math.floor(Number(e && (e.characterLevel ?? e.character_level) || 1)));
  const lbOf = e => Math.max(0, Math.min(4, Math.floor(Number(e && (e.limitBreak ?? e.limit_break) || 0))));
  const boxOf = id => { try{ return (Array.isArray(box) ? box : []).filter(b => b && Number(b.id) === Number(id)); }catch(_){ return []; } };
  const byCaptured = (a, b) => String(a.capturedAt || '').localeCompare(String(b.capturedAt || '')) || rid(a) - rid(b);

  function load(){
    const u = uid(); if(S.uid === u) return;
    S.uid = u; S.selected = {}; S.home = 0; S.support = 0; S.dirty.clear();
    try{ const v = JSON.parse(localStorage.getItem(KEY()) || 'null'); if(v){ S.selected = v.selected || {}; S.home = Number(v.home || 0); S.support = Number(v.support || 0); } }catch(_){}
  }
  function save(){ try{ localStorage.setItem(KEY(), JSON.stringify({ selected:S.selected, home:S.home, support:S.support })); }catch(_){} }

  const list = id => boxOf(id).sort(byCaptured);
  const best = id => boxOf(id).sort((a, b) => lbOf(b) - lbOf(a) || lvOf(b) - lvOf(a) || byCaptured(a, b))[0] || null;
  const find = (id, row) => Number(row) ? boxOf(id).find(b => rid(b) === Number(row)) || null : null;
  const overrideOf = id => override.has(Number(id)) ? find(id, override.get(Number(id))) : null;
  function current(id){ load(); return overrideOf(id) || find(id, S.selected[Number(id)]) || best(id); }
  const idOf = id => rid(current(id));

  function withRow(id, row, fn){
    id = Number(id); const had = override.has(id), old = override.get(id);
    if(Number(row)) override.set(id, Number(row));
    try{ return fn(); } finally { if(had) override.set(id, old); else override.delete(id); }
  }
  const withBest = (id, fn) => override.has(Number(id)) ? fn() : withRow(id, rid(best(id)), fn);

  const missing = err => /PGRST202|42883|does not exist|Could not find the function/i.test(String(err && (err.code || '') + ' ' + (err && err.message || '')));
  async function rpc(name, args){
    const sb = window.zsSupabase; if(!sb || typeof sb.rpc !== 'function' || !uid()) return null;
    const r = await sb.rpc(name, args || {});
    if(r && r.error) throw r.error;
    return typeof (r && r.data) === 'string' ? JSON.parse(r.data) : r && r.data;
  }
  function select(id, row){
    load(); id = Number(id); row = Number(row);
    if(!find(id, row) || Number(S.selected[id]) === row) return;
    S.selected[id] = row; S.dirty.add(id); save(); void flush();
  }
  let sending = null;
  function flush(){
    if(sending) return sending.then(() => S.dirty.size ? flush() : undefined);
    const ids = [...S.dirty].filter(id => find(id, S.selected[id])).slice(0, 3);
    if(!ids.length || !S.serverOk){ S.dirty.clear(); return Promise.resolve(); }
    const sent = ids.map(id => [id, S.selected[id]]);
    sending = (async () => {
      try{
        const d = await rpc('select_battle_characters', { p_character_row_ids: sent.map(x => x[1]) });
        if(d) sent.forEach(([id, row]) => { if(S.selected[id] === row) S.dirty.delete(id); });
        if(d && d.ok === false) console.warn('[chara rows] select refused', d.error);
      }catch(err){ if(missing(err)) S.serverOk = false; console.warn('[chara rows] select failed', err && (err.message || err)); }
    })().finally(() => { sending = null; });
    return sending.then(() => S.dirty.size > 0 && S.serverOk && ids.length === 3 ? flush() : undefined);
  }
  // 出撃の直前：届いていない選択だけ送る。通信が遅い時に出撃を止めないよう、3秒で先へ進む
  const ready = () => S.dirty.size ? Promise.race([flush(), new Promise(r => setTimeout(r, 3000))]) : Promise.resolve();

  async function refresh(){
    load();
    try{
      const d = await rpc('get_my_character_settings'); if(!d || d.ok !== true) return false;
      (Array.isArray(d.selected) ? d.selected : []).forEach(r => { const id = Number(r.character_id); if(id && !S.dirty.has(id)) S.selected[id] = Number(r.character_row_id); });
      S.home = Number(d.home_row_id || 0); S.support = Number(d.support_row_id || 0); save();
      window.dispatchEvent(new CustomEvent('zeraphia:rows-loaded'));
      if(S.home && typeof window.updateMainUI === 'function') window.updateMainUI();
      return true;
    }catch(err){ console.warn('[chara rows] load skipped', err && (err.message || err)); return false; }
  }
  const home = id => { load(); return find(id, S.home); };
  const support = id => { load(); return find(id, S.support); };
  function setHome(id, row){
    load(); S.home = find(id, row) ? Number(row) : 0; save();
    if(S.home) void rpc('set_home_character_row', { p_character_row_id:S.home }).catch(err => console.warn('[chara rows] home row', err && (err.message || err)));
  }
  // フレンド使用キャラ。サーバーの関数がまだ無い時は null（呼び出し側が今までの関数を使う）
  async function setSupport(id, row){
    load(); if(!find(id, row)) return null;
    try{ const d = await rpc('set_friend_support_character_row', { p_character_row_id:Number(row) }); if(d && d.ok === true){ S.support = Number(row); save(); } return d; }
    catch(err){ if(missing(err)) return null; throw err; }
  }
  // 凸の素材に自動で選んではいけない個体（ホーム・フレンド使用に置いている）
  const useLabel = e => { load(); const r = rid(e); return !r ? '' : e.isLocked ? '鍵' : r === S.home ? 'ホーム' : r === S.support ? 'フレンド' : ''; };
  // 使っている個体（編成で選んだ・代表・ホーム・フレンド使用）
  const isMain = e => { if(!e) return false; const r = rid(e); return r === rid(find(e.id, S.selected[Number(e.id)]) || best(e.id)) || inUse(e); };
  async function setLock(rows, on){
    const d = await rpc('set_character_locks', { p_character_row_ids:rows.map(Number), p_locked:!!on });
    if(!d || d.ok !== true) throw new Error(d && (d.message || d.error) || 'lock failed');
    (Array.isArray(box) ? box : []).forEach(b => { if(rows.map(Number).includes(rid(b))) b.isLocked = !!on; });
    return true;
  }
  const inUse = e => { load(); const r = rid(e); return !!r && (r === S.home || r === S.support); };

  // build2641: 並び順の共通部品。キャラ一覧・編成・加護で同じ名前・同じ並びにする
  //   sorter(種類, Lvの読み方) … { id, row } を比べる関数（row が無い時は一番育った1体）
  const SORTS = [['base','基本'],['new','新しい順'],['id','ID'],['element','属性'],['rarity','レアリティ'],['level','レベル']];
  function sorter(kind, lvOfItem){
    const rank = id => window.ShootingCharacters ? window.ShootingCharacters.getShootingBaseOrderRank(id) : id;
    const el = id => Math.floor(rank(id) / 100000);
    const sr = id => { const c = (window.CHARACTERS || []).find(x => x && Number(x.id) === Number(id)) || window.ShootingCharacters?.SHOOTING_CHARACTERS?.[id]; return String(c && c.rarity || 'r').toLowerCase() === 'sr' ? 0 : 1; };
    const ent = x => find(x.id, x.row) || best(x.id);
    const lv = x => lvOfItem ? Number(lvOfItem(x)) || 0 : ent(x) ? lvOf(ent(x)) : 0;
    const cap = x => String((ent(x) || {}).capturedAt || '');
    return (a, b) => (kind === 'level' ? lv(b) - lv(a)
      : kind === 'new' ? cap(b).localeCompare(cap(a)) || rid(ent(b)) - rid(ent(a))
      : kind === 'id' ? Number(a.id) - Number(b.id)
      : kind === 'element' ? el(a.id) - el(b.id) || sr(a.id) - sr(b.id)
      : kind === 'rarity' ? sr(a.id) - sr(b.id) : 0)
      || rank(a.id) - rank(b.id) || (a.row && b.row && Number(a.id) === Number(b.id) ? byCaptured(ent(a), ent(b)) : 0);
  }

  window.CharaRows = Object.freeze({ SORTS, sorter, list, best, current, idOf, find, select, flush, ready, pending:() => S.dirty.size > 0 && S.serverOk, withRow, withBest, overrideOf, home, support, setHome, setSupport, inUse, isMain, useLabel, setLock, rpc, missing, refresh, lvOf, lbOf, rowId:rid, isSelected:(id, row) => idOf(id) === Number(row) });
  (function boot(n){ if(uid() && window.zsSupabase){ void refresh(); return; } if(n < 60) setTimeout(() => boot(n + 1), 1000); })(0);
})();
