// =========================================================
// ZERAPHIA build2273 — クリスマスイベント「ドリーム・ナイト ～笑う聖夜の贈り主～」
// ---------------------------------------------------------
// ・中身は 2D RPG（rpg/chapters/ch91.js）。ホームバナー → RPG（第91章）を開く。
//   ゼラフィアに突然訪れた聖夜の街で、1日ごとに続きが開き、謎解き・バトルの先で「サンタの贈り物」（報酬）を受け取る。
//   （build2292：夢の設定はやめた。物語の中に日付の区切りは出さない）
//   最終日（10日目）にサンタの正体（スマイル）が分かり、限定衣装「スマイル（聖夜）」を獲得。
// ・贈り物の受け取りはサーバー（Supabase RPC）：
//     claim_xmas_gift(p_gift_id text) → { ok, already, gift_id, rewards:{key:qty}, outfit_granted }
//   贈り物ごとに1回だけ。開く日（day）・開催期間の判定もサーバーで行う。仕様は xmas_event_server_spec.md
//   RPCが未作成の間は「端末モード」（受け取った記録だけ端末に保存・報酬なし）。
// ・開催期間は XMAS_EVENT_PERIOD。RPGの日数（ch91.js の eventStart）と start の日付をそろえること。
//   管理者は期間外でも入れる（確認する日を選ぶ。報酬は届かない）。
// ・報酬表 GIFTS はサーバーの表と同じ内容にすること（表示用。実際の付与はサーバーの表）。
// =========================================================
(function(){
  'use strict';

  const CHAPTER = 91;
  const LOCAL_KEY = 'zeraphia_xmas_gift_local_v1';
  const DAYS = 10;

  window.XMAS_EVENT_PERIOD = Object.freeze({
    start: '2026-12-16T00:00:00+09:00',
    end:   '2026-12-25T23:59:59+09:00'
  });
  window.isXmasEventOpenNow = function(){
    try{
      const p = window.XMAS_EVENT_PERIOD, t = Date.now();
      return t >= Date.parse(p.start) && t <= Date.parse(p.end);
    }catch(_){ return false; }
  };
  // 今日がイベント何日目か（日本時間の0時で切り替わる。開始前は0）
  function eventDay(){
    const start = Date.parse(window.XMAS_EVENT_PERIOD.start);
    if(!Number.isFinite(start)) return 0;
    return Math.max(0, Math.floor((Date.now() - start) / 86400000) + 1);
  }

  // 報酬の名前と画像（キーはサーバーのアイテムIDと同じ）
  const ITEM = Object.freeze({
    gem:                           { name:'結晶',                        img:'images/icon_gem.webp' },
    raid_reset_ticket:             { name:'レイドリセット券',            img:'images/item_raid_reset_ticket.webp' },
    inori_challenge_ticket:        { name:'TICKET イノリ',               img:'images/inori_stage_ticket.webp' },
    special_stage_ticket:          { name:'TICKET ノア',                 img:'images/special_stage_ticket.webp' },
    flower_r:                      { name:'聖霊花(R)',                   img:'images/item_flower_r.webp' },
    flower_sr:                     { name:'聖霊花(SR)',                  img:'images/item_flower_sr.webp' },
    phase_skip_ticket_gold:        { name:'位相回遊スキップ券（金）',    img:'images/item_phase_skip_ticket_gold.webp' },
    genesis_roulette_ticket_gold:  { name:'創世ptルーレット券（金）',    img:'images/item_genesis_roulette_ticket_gold.webp' },
    outfit_smile:                  { name:'限定衣装：スマイル（聖夜）',  img:'images/chara_56_b_panel.webp' }
  });

  // 贈り物（id はRPGの { gift:'…' } とサーバーで共通）。day＝その日から受け取れる
  //   合計：結晶50／レイドリセット券10／TICKET イノリ15／TICKET ノア5／聖霊花(R)10／聖霊花(SR)1
  //         位相回遊スキップ券（金）1／創世ptルーレット券（金）1／限定衣装スマイル（聖夜）
  const GIFTS = Object.freeze([
    { id:'d1_stall',   day:1,  rewards:{ gem:5 } },
    { id:'d1_tree',    day:1,  rewards:{ inori_challenge_ticket:2 } },
    { id:'d1_hat',     day:1,  rewards:{ raid_reset_ticket:1 } },
    { id:'d2_a',       day:2,  rewards:{ flower_r:3 } },
    { id:'d2_b',       day:2,  rewards:{ gem:5 } },
    { id:'d2_c',       day:2,  rewards:{ raid_reset_ticket:1 } },
    { id:'d3_a',       day:3,  rewards:{ inori_challenge_ticket:2 } },
    { id:'d3_b',       day:3,  rewards:{ special_stage_ticket:3 } },
    { id:'d3_c',       day:3,  rewards:{ raid_reset_ticket:1 } },
    { id:'d4_a',       day:4,  rewards:{ gem:10 } },
    { id:'d4_b',       day:4,  rewards:{ inori_challenge_ticket:2 } },
    { id:'d4_c',       day:4,  rewards:{ raid_reset_ticket:1 } },
    { id:'d5_a',       day:5,  rewards:{ flower_r:3 } },
    { id:'d5_b',       day:5,  rewards:{ inori_challenge_ticket:1 } },
    { id:'d5_c',       day:5,  rewards:{ raid_reset_ticket:1 } },
    { id:'d6_a',       day:6,  rewards:{ special_stage_ticket:2 } },
    { id:'d6_b',       day:6,  rewards:{ inori_challenge_ticket:2 } },
    { id:'d6_c',       day:6,  rewards:{ raid_reset_ticket:1 } },
    { id:'d7_a',       day:7,  rewards:{ gem:10 } },
    { id:'d7_b',       day:7,  rewards:{ phase_skip_ticket_gold:1 } },
    { id:'d7_c',       day:7,  rewards:{ raid_reset_ticket:1 } },
    { id:'d8_a',       day:8,  rewards:{ flower_r:4 } },
    { id:'d8_b',       day:8,  rewards:{ inori_challenge_ticket:2 } },
    { id:'d8_c',       day:8,  rewards:{ raid_reset_ticket:1 } },
    { id:'d9_a',       day:9,  rewards:{ genesis_roulette_ticket_gold:1 } },
    { id:'d9_b',       day:9,  rewards:{ inori_challenge_ticket:2 } },
    { id:'d9_c',       day:9,  rewards:{ raid_reset_ticket:1 } },
    { id:'d10_a',      day:10, rewards:{ gem:10 } },
    { id:'d10_b',      day:10, rewards:{ inori_challenge_ticket:2 } },
    { id:'d10_c',      day:10, rewards:{ raid_reset_ticket:1, flower_sr:1 } },
    { id:'d10_final',  day:10, rewards:{ gem:10, outfit_smile:1 } }
  ]);

  function sb(){ return window.zsSupabase || null; }
  function isAdmin(){
    if(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled()) return true;
    try{ return localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){ return false; }
  }
  function toast(msg){ if(typeof window.showToast === 'function') window.showToast(msg); }
  function parse(d){ if(typeof d === 'string'){ try{ return JSON.parse(d); }catch(_){ return null; } } return Array.isArray(d) ? (d[0] || null) : d; }
  function isMissingRpc(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === 'PGRST202' || code === '42883' || /Could not find the function|does not exist/i.test(msg);
  }
  const absUrl = p => { try{ return new URL(p, location.href).href; }catch(_){ return p; } };
  function rewardList(obj){
    return Object.keys(obj || {}).map(k => {
      const m = ITEM[k] || { name:k, img:'' };
      return { key:k, name:m.name, qty:Math.max(1, Number(obj[k]) || 1), img:m.img ? absUrl(m.img) : '' };
    });
  }
  function readLocal(){ try{ const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); return Array.isArray(v) ? v : []; }catch(_){ return []; } }
  function writeLocal(a){ try{ localStorage.setItem(LOCAL_KEY, JSON.stringify(a)); }catch(_){} }

  // 受け取ったあと、HUD・チケット・衣装の表示を読み直す
  function refreshAfterGrant(rewards, outfit){
    try{ if(typeof window.syncWalletFromServer === 'function') window.syncWalletFromServer(true); }catch(_){}
    try{ if(window.ItemTickets && typeof window.ItemTickets.fetchCounts === 'function') window.ItemTickets.fetchCounts(true); }catch(_){}
    if(outfit){ try{ if(window.CharacterSkins && typeof window.CharacterSkins.reloadMySkins === 'function') window.CharacterSkins.reloadMySkins(); }catch(_){} }
  }

  // RPG（{ gift:'d1_tree' }）から呼ばれる
  async function claim(giftId){
    const g = GIFTS.find(x => x.id === giftId);
    if(!g) return { ok:false, message:'この贈り物は見つかりませんでした。（' + giftId + '）' };
    const open = window.isXmasEventOpenNow();
    if(!open){
      if(isAdmin()) return { ok:true, mode:'preview', rewards:rewardList(g.rewards), note:'管理者の確認のため、報酬は届きません。' };
      return { ok:false, message:'イベントの開催期間外のため、\n贈り物を受け取れません。' };
    }
    if(eventDay() < g.day) return { ok:false, message:'この贈り物は ' + g.day + '日目から受け取れます。' };
    const client = sb();
    try{
      if(!client || typeof client.rpc !== 'function') throw Object.assign(new Error('no client'), { offline:true });
      const res = await client.rpc('claim_xmas_gift', { p_gift_id: giftId });
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(d.ok === false) return { ok:false, message:d.message || '贈り物を受け取れませんでした。' };
      const rewards = rewardList(d.rewards && typeof d.rewards === 'object' ? d.rewards : g.rewards);
      if(!d.already) refreshAfterGrant(rewards, !!d.outfit_granted);
      return { ok:true, mode:'server', already:!!d.already, rewards,
        note: d.already ? 'この贈り物は もう受け取っています。' : '報酬はプレゼントボックスに届きます。' };
    }catch(err){
      if(isMissingRpc(err)){
        const got = readLocal(), already = got.includes(giftId);
        if(!already){ got.push(giftId); writeLocal(got); }
        return { ok:true, mode:'local', already, rewards:rewardList(g.rewards), note:'端末モードのため、報酬は届きません。' };
      }
      console.warn('[xmas event] claim failed', err && (err.message || err));
      return { ok:false, message:'通信に失敗しました。\nもう一度調べると受け取り直せます。' };
    }
  }

  // ホームバナーから
  function openFromHome(){
    const open = window.isXmasEventOpenNow();
    if(!open && !isAdmin()){
      const now = Date.now(), start = Date.parse(window.XMAS_EVENT_PERIOD.start);
      toast(now < start ? 'イベントは 12/16 0:00 から開催です' : 'イベントは終了しました');
      return;
    }
    if(typeof window.openZeraphiaStoryRPG !== 'function'){ toast('読み込み中です。少し待ってからもう一度お試しください'); return; }
    let day = null;
    if(!open && isAdmin()){
      // 管理者：期間外は確認する日を選ぶ（RPGの ?day=N）
      const v = window.prompt('管理者の確認：何日目として開きますか？（1〜' + DAYS + '）', '1');
      if(v === null) return;
      day = Math.max(1, Math.min(DAYS, Math.floor(Number(v)) || 1));
    }
    // build2294: 管理者は、その日の最初から始めることもできる（前の日までを終えた状態にする。自分のRPGのセーブが進む）
    let preset = null;
    if(day && day > 1 && window.confirm(day + '日目の最初から始めますか？\n（OK：前の日までを終えた状態にする／キャンセル：今のセーブのまま）')) preset = day;
    window.openZeraphiaStoryRPG(CHAPTER, day ? { day, preset } : null);
  }

  window.ZERAPHIA_RPG_GIFT_HANDLERS = Object.assign(window.ZERAPHIA_RPG_GIFT_HANDLERS || {}, { [CHAPTER]: claim });
  window.openXmasEventFromHome = openFromHome;
  window.XmasEvent = Object.freeze({ CHAPTER, DAYS, GIFTS, ITEM, eventDay, claim, open:openFromHome });
})();
