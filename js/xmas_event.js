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
// ・build2301：開催期間 XMAS_EVENT_PERIOD は 12/7〜12/25（序章：街の散策・聖夜の幻影・聖夜の鈴・交換所）。
//   物語の1日目は XMAS_STORY_START（12/16）。RPGの日数（ch91.js の eventStart）とそろえること。
// ・聖夜の鈴（xmas_bell）：拾う・贈り物・幻影の落とし物で集め、屋台の交換所（SHOP）で景品と交換。残高・交換はサーバー：
//     get_xmas_status()            → { ok, bells, bought:{item_id:回数}, phantom_today }
//     xmas_phantom_drop(p_kind)    → { ok, added, bells, capped }   p_kind：'bell'（1個）/'bag'（3個）。1日の上限あり
//     xmas_exchange(p_item_id)     → { ok, bells, bought, rewards }
//   🎄ログインボーナスは js/xmas_login.js
// ・build2440：射的券（xmas_shoot_ticket）。抽選はサーバー（確率もサーバー）。
//   build2448：クリスマスの2DRPGマップの「聖夜の幻影」に勝った時だけ抽選し、落ちたらRESULTの報酬欄に表示（shooting_core.js）。
//   交換所の上の「射的で遊ぶ」から、券1枚でコルク3発の射的（js/xmas_shooting.js の景品モード）。景品は SHOOT_PRIZES の7段階。
//     get_xmas_shoot_status()                 → { ok, tickets, dropped_today, daily_cap }
//     xmas_shoot_ticket_roll()                → { ok, dropped, tickets, capped }
//     xmas_shoot_start()                      → { ok, play_token, tickets }
//     xmas_shoot_finish(p_play_token, p_prize_id) → { ok, prize_id, rewards, tickets }
//   仕様は xmas_shoot_gpt_prompt.txt
//   管理者は期間外でも入れる（確認する日を選ぶ。報酬は届かない）。
// ・報酬表 GIFTS はサーバーの表と同じ内容にすること（表示用。実際の付与はサーバーの表）。
// =========================================================
(function(){
  'use strict';

  const CHAPTER = 91;
  const LOCAL_KEY = 'zeraphia_xmas_gift_local_v1';
  const DAYS = 10;

  // build2330：js/home_banners.js にも同じ期間がある（ホームのバナーを先に並べるため）。日時を変える時は両方そろえる
  window.XMAS_EVENT_PERIOD = Object.freeze({
    start: '2026-12-07T00:00:00+09:00',   // build2301：序章から（物語の1日目は XMAS_STORY_START）
    end:   '2026-12-25T23:59:59+09:00'
  });
  window.XMAS_STORY_START = '2026-12-16T00:00:00+09:00';
  window.isXmasEventOpenNow = function(){
    try{
      const p = window.XMAS_EVENT_PERIOD, t = Date.now();
      return t >= Date.parse(p.start) && t <= Date.parse(p.end);
    }catch(_){ return false; }
  };
  // 今日が物語の何日目か（日本時間の0時で切り替わる。12/16より前（序章）は0）
  function eventDay(){
    const start = Date.parse(window.XMAS_STORY_START);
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
    outfit_smile:                  { name:'限定衣装：スマイル（聖夜）',  img:'images/chara_56_b_panel.webp' },
    xmas_bell:                     { name:'聖夜の鈴',                    img:'rpg/images/obj_xmas_bell_drop.webp?v=2302' },
    xmas_shoot_ticket:             { name:'射的券',                      img:'images/item_xmas_shoot_ticket.webp' }
  });

  // build2440：射的の景品（7段階）。shelf：0=上 1=中 2=下、w＝的の幅（%）、need＝落とすのに必要な威力
  //   サーバーの表（xmas_shoot_prizes）と同じ内容にすること（表示用。実際の付与はサーバー）
  const SHOOT_PRIZES = Object.freeze([
    { id:'sp1', tier:1, shelf:2, w:16, need:20, rewards:{ xmas_bell:2 } },
    { id:'sp2', tier:2, shelf:2, w:15, need:30, rewards:{ flower_r:1 } },
    { id:'sp3', tier:3, shelf:1, w:14, need:40, rewards:{ xmas_bell:5 } },
    { id:'sp4', tier:4, shelf:1, w:12, need:50, rewards:{ inori_challenge_ticket:1 } },
    { id:'sp5', tier:5, shelf:1, w:11, need:60, rewards:{ gem:10 } },
    { id:'sp6', tier:6, shelf:0, w:9,  need:72, rewards:{ raid_reset_ticket:1 } },
    { id:'sp7', tier:7, shelf:0, w:7,  need:88, rewards:{ gem:50 } }
  ]);
  const SHOOT_DROP_RATE = 0.2, SHOOT_DAILY_CAP = 10;

  // 贈り物（id はRPGの { gift:'…' } とサーバーで共通）。day＝その日から受け取れる（0＝序章 12/7〜）
  //   build2301：レイドリセット券・TICKET イノリの一部を交換所（SHOP）へ移し、代わりに聖夜の鈴を入れた
  //   物語の合計：結晶50／レイドリセット券4／TICKET イノリ7／TICKET ノア5／聖霊花(R)10／聖霊花(SR)1
  //              位相回遊スキップ券（金）1／創世ptルーレット券（金）1／限定衣装スマイル（聖夜）／聖夜の鈴118
  const GIFTS = Object.freeze([
    // 序章：拾う鈴
    { id:'b0_first',   day:0,  rewards:{ xmas_bell:3 } },
    { id:'b0_bag',     day:0,  rewards:{ xmas_bell:3 } },
    { id:'b0_h1',      day:0,  rewards:{ xmas_bell:2 } },
    { id:'b0_h2',      day:0,  rewards:{ xmas_bell:2 } },
    { id:'b0_h3',      day:0,  rewards:{ xmas_bell:2 } },
    { id:'b0_h4',      day:0,  rewards:{ xmas_bell:2 } },
    { id:'b1_h1',      day:1,  rewards:{ xmas_bell:2 } },
    { id:'b1_h2',      day:1,  rewards:{ xmas_bell:2 } },
    { id:'b2_h1',      day:2,  rewards:{ xmas_bell:2 } },
    { id:'b2_h2',      day:2,  rewards:{ xmas_bell:2 } },
    { id:'b3_h1',      day:3,  rewards:{ xmas_bell:3 } },
    { id:'b3_h2',      day:3,  rewards:{ xmas_bell:3 } },
    // 物語の贈り物
    { id:'d1_stall',   day:1,  rewards:{ gem:5, xmas_bell:5 } },
    { id:'d1_tree',    day:1,  rewards:{ inori_challenge_ticket:1, xmas_bell:5 } },
    { id:'d1_hat',     day:1,  rewards:{ raid_reset_ticket:1 } },
    { id:'d2_a',       day:2,  rewards:{ flower_r:3 } },
    { id:'d2_b',       day:2,  rewards:{ gem:5, xmas_bell:5 } },
    { id:'d2_c',       day:2,  rewards:{ xmas_bell:10 } },
    { id:'d3_a',       day:3,  rewards:{ inori_challenge_ticket:1, xmas_bell:5 } },
    { id:'d3_b',       day:3,  rewards:{ special_stage_ticket:3 } },
    { id:'d3_c',       day:3,  rewards:{ raid_reset_ticket:1 } },
    { id:'d4_a',       day:4,  rewards:{ gem:10 } },
    { id:'d4_b',       day:4,  rewards:{ xmas_bell:10 } },
    { id:'d4_c',       day:4,  rewards:{ inori_challenge_ticket:1 } },
    { id:'d5_a',       day:5,  rewards:{ flower_r:3 } },
    { id:'d5_b',       day:5,  rewards:{ xmas_bell:10 } },
    { id:'d5_c',       day:5,  rewards:{ raid_reset_ticket:1 } },
    { id:'d6_a',       day:6,  rewards:{ special_stage_ticket:2 } },
    { id:'d6_b',       day:6,  rewards:{ inori_challenge_ticket:1 } },
    { id:'d6_c',       day:6,  rewards:{ xmas_bell:10 } },
    { id:'d7_a',       day:7,  rewards:{ gem:10 } },
    { id:'d7_b',       day:7,  rewards:{ phase_skip_ticket_gold:1 } },
    { id:'d7_c',       day:7,  rewards:{ xmas_bell:10 } },
    { id:'d8_a',       day:8,  rewards:{ flower_r:4 } },
    { id:'d8_b',       day:8,  rewards:{ inori_challenge_ticket:1 } },
    { id:'d8_c',       day:8,  rewards:{ raid_reset_ticket:1 } },
    { id:'d9_a',       day:9,  rewards:{ genesis_roulette_ticket_gold:1 } },
    { id:'d9_b',       day:9,  rewards:{ xmas_bell:10 } },
    { id:'d9_c',       day:9,  rewards:{ inori_challenge_ticket:1 } },
    { id:'d10_a',      day:10, rewards:{ gem:10 } },
    { id:'d10_b',      day:10, rewards:{ xmas_bell:10 } },
    { id:'d10_c',      day:10, rewards:{ inori_challenge_ticket:1, flower_sr:1 } },
    { id:'d10_final',  day:10, rewards:{ gem:10, outfit_smile:1 } }   // コンプリート報酬
  ]);

  // build2301：屋台の交換所（聖夜の鈴で交換）。price＝鈴の数、limit＝交換できる回数、rewards＝1回分
  //   合計：レイドリセット券6／TICKET イノリ8／TICKET ノア2／聖霊花(R)5（全部で鈴250）
  //   幻影の落とし物：鈴1個（7割）／袋3個（3割）＝1戦あたり平均1.6個。1日の上限30個（サーバー）
  const SHOP = Object.freeze([
    { id:'gem50',       price:30, limit:3, rewards:{ gem:50 } },   // build2432: 鈴30個で結晶50個（3回まで）。サーバーの xmas_shop_items にも同じ行が必要
    { id:'raid_reset',  price:20, limit:6, rewards:{ raid_reset_ticket:1 } },
    { id:'inori',       price:10, limit:8, rewards:{ inori_challenge_ticket:1 } },
    { id:'noa',         price:15, limit:2, rewards:{ special_stage_ticket:1 } },
    { id:'flower_r',    price:4,  limit:5, rewards:{ flower_r:1 } }
  ]);
  const PHANTOM_DROP = Object.freeze({ bell:1, bag:3 });
  const PHANTOM_DAILY_CAP = 30;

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
    if(eventDay() < g.day){
      // build2301：管理者が先の日を確認している時は、プレビューにする（期間中でも先の日の報酬は届かない）
      if(isAdmin()) return { ok:true, mode:'preview', rewards:rewardList(g.rewards), note:'管理者の確認（' + g.day + '日目の贈り物）のため、報酬は届きません。' };
      return { ok:false, message:'この贈り物は ' + g.day + '日目から受け取れます。' };
    }
    const client = sb();
    try{
      if(!client || typeof client.rpc !== 'function') throw Object.assign(new Error('no client'), { offline:true });
      const res = await client.rpc('claim_xmas_gift', { p_gift_id: giftId });
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(d.ok === false) return { ok:false, message:d.message || '贈り物を受け取れませんでした。' };
      const rewards = rewardList(d.rewards && typeof d.rewards === 'object' ? d.rewards : g.rewards);
      if(!d.already) refreshAfterGrant(rewards, !!d.outfit_granted);
      if(Number.isFinite(Number(d.bells))) status.bells = Number(d.bells);
      return { ok:true, mode:'server', already:!!d.already, rewards,
        note: d.already ? 'この贈り物は もう受け取っています。'
          : (Object.keys(g.rewards).every(k => k === 'xmas_bell') ? '屋台の交換所で、景品と交換できます。' : '報酬は所持品に追加されました。') };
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

  // =========================================================
  // build2301：聖夜の鈴（残高）・幻影の落とし物・屋台の交換所
  // =========================================================
  const status = { bells:null, bought:{}, phantomToday:0, available:null };
  async function fetchStatus(){
    const client = sb();
    if(!client || typeof client.rpc !== 'function'){ status.available = false; return status; }
    try{
      const res = await client.rpc('get_xmas_status');
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      status.bells = Math.max(0, Number(d.bells) || 0);
      status.bought = d.bought && typeof d.bought === 'object' ? d.bought : {};
      status.phantomToday = Math.max(0, Number(d.phantom_today) || 0);
      status.available = d.ok !== false;
    }catch(err){
      if(!isMissingRpc(err)) console.warn('[xmas event] status failed', err && (err.message || err));
      status.available = false;
    }
    return status;
  }

  // 幻影の落とし物を拾った（RPG の { call:'phantom_drop', arg:'bell'|'bag' }）
  async function phantomDrop(kind){
    kind = kind === 'bag' ? 'bag' : 'bell';
    const n = PHANTOM_DROP[kind];
    const open = window.isXmasEventOpenNow();
    if(!open) return { ok:true, popup: isAdmin() ? `聖夜の鈴 ×${n}（管理者の確認のため、記録されません）` : 'イベントの開催期間外のため、鈴は記録されません' };
    const client = sb();
    try{
      if(!client || typeof client.rpc !== 'function') throw new Error('no client');
      const res = await client.rpc('xmas_phantom_drop', { p_kind: kind });
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(d.ok === false) return { ok:true, popup: d.message || '鈴を受け取れませんでした' };
      if(Number.isFinite(Number(d.bells))) status.bells = Number(d.bells);
      const added = Math.max(0, Number(d.added) || 0);
      if(d.capped || added <= 0) return { ok:true, popup:'今日はこれ以上、幻影の鈴を集められないようだ……（毎日0:00にリセット）', ms:2800 };
      return { ok:true, popup:`聖夜の鈴を手に入れた ×${added}` + (status.bells != null ? `（所持 ${status.bells}）` : '') };
    }catch(err){
      if(isMissingRpc(err)) return { ok:true, popup:`聖夜の鈴 ×${n}（端末モードのため、記録されません）` };
      console.warn('[xmas event] phantom drop failed', err && (err.message || err));
      return { ok:true, popup:'通信に失敗したため、鈴を受け取れませんでした' };
    }
  }

  // ---- 屋台の交換所 ----
  function ensureShopStyle(){
    if(document.getElementById('xmas-shop-style-v2301')) return;
    const st = document.createElement('style'); st.id = 'xmas-shop-style-v2301';
    st.textContent = `
#xmas-shop{position:fixed;inset:0;z-index:2147483000;visibility:visible!important;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(12,16,22,.62);opacity:0;transition:opacity .22s;font-family:"Noto Serif JP",serif}
#xmas-shop.show{opacity:1}
#xmas-shop .xs-card{position:relative;width:min(92vw,420px);max-height:86vh;display:flex;flex-direction:column;overflow:hidden;color:#f6efdf;border:1px solid rgba(226,196,128,.6);
  background:radial-gradient(circle at 80% -10%,rgba(255,232,160,.2),transparent 45%),linear-gradient(165deg,#22402f 0%,#182b21 58%,#3a161b 135%);box-shadow:0 24px 60px rgba(0,0,0,.5)}
#xmas-shop .xs-card::before{content:"";position:absolute;inset:6px;border:1px solid rgba(232,204,140,.18);pointer-events:none}
#xmas-shop .xs-head{position:relative;padding:16px 16px 10px;text-align:center}
#xmas-shop .xs-head small{display:block;font-family:"Cinzel",serif;font-size:9px;letter-spacing:.22em;color:#e3c37a}
#xmas-shop .xs-head h3{margin:3px 0 0;font-size:18px;letter-spacing:.1em;font-weight:600}
#xmas-shop .xs-head p{margin:5px 0 0;font-size:10.5px;color:#cfdccf;line-height:1.6}
#xmas-shop .xs-wallet{display:flex;align-items:center;justify-content:center;gap:8px;margin:6px auto 0;padding:6px 14px;width:max-content;border:1px solid rgba(255,215,122,.45);background:rgba(0,0,0,.22)}
#xmas-shop .xs-wallet img{width:26px;height:26px;object-fit:contain}
#xmas-shop .xs-wallet b{font-family:"Cinzel",serif;font-size:20px;color:#ffe7a6;font-weight:600}
#xmas-shop .xs-wallet span{font-size:10px;color:#d8cfb8}
#xmas-shop .xs-list{position:relative;overflow:auto;padding:4px 12px 8px;display:flex;flex-direction:column;gap:7px}
#xmas-shop .xs-row{display:grid;grid-template-columns:46px 1fr auto;align-items:center;gap:10px;padding:8px 10px;border:1px solid rgba(226,196,128,.22);background:rgba(255,255,255,.05)}
#xmas-shop .xs-row.is-sold{opacity:.45}
#xmas-shop .xs-row img{width:46px;height:46px;object-fit:contain}
#xmas-shop .xs-name{font-size:12.5px;line-height:1.35}
#xmas-shop .xs-name em{font-style:normal;color:#ffe7a6;margin-left:4px}
#xmas-shop .xs-name small{display:block;font-size:9.5px;color:#bfcdbf;margin-top:2px}
#xmas-shop .xs-buy{min-width:78px;min-height:38px;border:1px solid rgba(255,215,122,.7);background:linear-gradient(180deg,rgba(255,215,122,.22),rgba(255,215,122,.08));color:#ffe9ad;font-size:13px;font-family:inherit;padding:0 10px;cursor:pointer}
#xmas-shop .xs-buy img{width:16px;height:16px;vertical-align:-3px;margin-right:3px}
#xmas-shop .xs-buy.is-confirm{background:#d8b25a;color:#2a1d08;border-color:#ffe3a0;font-weight:700}
#xmas-shop .xs-buy:disabled{opacity:.45;cursor:default}
#xmas-shop .xs-msg{min-height:18px;text-align:center;font-size:11px;color:#ffd9a0;padding:0 12px}
#xmas-shop .xs-shoot{position:relative;display:grid;grid-template-columns:40px 1fr auto;align-items:center;gap:10px;margin:2px 12px 8px;padding:8px 12px;border:1px solid rgba(255,215,122,.75);
  background:linear-gradient(180deg,rgba(184,50,61,.55),rgba(120,24,32,.55));color:#fff3c8;font-family:inherit;text-align:left;cursor:pointer}
#xmas-shop .xs-shoot img{width:40px;height:40px;object-fit:contain}
#xmas-shop .xs-shoot b{display:block;font-size:14px;letter-spacing:.1em;font-weight:600}
#xmas-shop .xs-shoot small{display:block;font-size:9.5px;color:#f1d9c0;margin-top:2px}
#xmas-shop .xs-shoot em{font-style:normal;font-family:"Cinzel","Noto Serif JP",serif;font-size:13px;color:#ffe7a6;white-space:nowrap}
#xmas-shop .xs-shoot:disabled{opacity:.5;cursor:default}
#xmas-shop .xs-close{margin:8px 14px 14px;min-height:42px;border:1px solid rgba(226,196,128,.5);background:rgba(0,0,0,.25);color:#f6efdf;font-size:14px;font-family:inherit;letter-spacing:.1em}
`;
    document.head.appendChild(st);
  }

  let shopOpen = null;
  function openShop(){
    if(shopOpen) return shopOpen;
    shopOpen = new Promise(resolve => {
      ensureShopStyle();
      const el = document.createElement('div'); el.id = 'xmas-shop'; el.className = 'zr-over-rpg';
      el.innerHTML = `<div class="xs-card" role="dialog" aria-modal="true" aria-label="鈴の交換所">
        <div class="xs-head"><small>HOLY NIGHT EXCHANGE</small><h3>鈴の交換所</h3>
          <p>屋台の奥の影が、鈴と品物を引き換えてくれる。</p>
          <div class="xs-wallet"><img src="${ITEM.xmas_bell.img}" alt=""><b data-bells>…</b><span>聖夜の鈴</span></div></div>
        <button type="button" class="xs-shoot" data-shoot><img src="${ITEM.xmas_shoot_ticket.img}" alt="" onerror="this.style.visibility='hidden'"><span><b>射的で遊ぶ</b><small>射的券1枚でコルク3発・7段階の景品</small></span><em data-tickets>…</em></button>
        <div class="xs-list" data-list></div>
        <div class="xs-msg" data-msg aria-live="polite"></div>
        <button type="button" class="xs-close" data-close>とじる</button></div>`;
      document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      const $ = q => el.querySelector(q);
      let confirmId = '', busy = false;
      const msg = t => { $('[data-msg]').textContent = t || ''; };
      function paintShoot(){
        const b = $('[data-shoot]');
        $('[data-tickets]').textContent = shoot.available ? `×${shoot.tickets || 0}` : '—';
        b.disabled = busy || shootBusy || !shoot.available || !(shoot.tickets > 0);
      }
      function paint(){
        paintShoot();
        const bells = status.bells;
        $('[data-bells]').textContent = status.available ? String(bells || 0) : '—';
        $('[data-list]').innerHTML = SHOP.map(it => {
          const r = rewardList(it.rewards)[0];
          const used = Math.max(0, Number(status.bought[it.id]) || 0), left = Math.max(0, it.limit - used);
          const sold = left <= 0, can = status.available && !sold && (bells || 0) >= it.price && !busy;
          const label = sold ? '交換済み' : (confirmId === it.id ? '交換する' : `<img src="${ITEM.xmas_bell.img}" alt="">${it.price}`);
          return `<div class="xs-row${sold ? ' is-sold' : ''}"><img src="${r.img}" alt="" onerror="this.style.visibility='hidden'">
            <div class="xs-name">${r.name}<em>×${r.qty}</em><small>のこり ${left} / ${it.limit} 回</small></div>
            <button type="button" class="xs-buy${confirmId === it.id ? ' is-confirm' : ''}" data-buy="${it.id}"${can || (confirmId === it.id && !busy) ? '' : ' disabled'}>${label}</button></div>`;
        }).join('');
      }
      async function buy(id){
        const it = SHOP.find(x => x.id === id); if(!it || busy) return;
        if(confirmId !== id){ confirmId = id; msg('もう一度押すと、交換します'); paint(); return; }
        busy = true; confirmId = ''; paint(); msg('交換しています…');
        try{
          if(!window.isXmasEventOpenNow()) throw Object.assign(new Error('イベントの開催期間外のため、交換できません'), { user:true });
          const res = await sb().rpc('xmas_exchange', { p_item_id: id });
          if(res && res.error) throw res.error;
          const d = parse(res && res.data) || {};
          if(d.ok === false) throw Object.assign(new Error(d.message || '交換できませんでした'), { user:true });
          if(Number.isFinite(Number(d.bells))) status.bells = Number(d.bells);
          if(d.bought && typeof d.bought === 'object') status.bought = d.bought;
          else status.bought[id] = (Number(status.bought[id]) || 0) + 1;
          const r = rewardList(d.rewards && typeof d.rewards === 'object' ? d.rewards : it.rewards)[0];
          refreshAfterGrant();
          msg(`「${r.name}」×${r.qty} と交換しました`);
        }catch(err){
          msg(err && err.user ? err.message : '通信に失敗しました。もう一度お試しください');
          if(!(err && err.user)) console.warn('[xmas shop] exchange failed', err && (err.message || err));
        }finally{ busy = false; paint(); }
      }
      async function startShoot(){
        if(busy || shootBusy) return;
        confirmId = ''; msg(''); paint();
        const r = await playShootTicket();
        if(r && r.message) msg(r.message);
        await Promise.all([fetchShootStatus(), fetchStatus()]);
        paint();
      }
      el.addEventListener('click', e => {
        if(e.target.closest('[data-shoot]')){ startShoot(); return; }
        const b = e.target.closest('[data-buy]'); if(b){ buy(b.dataset.buy); return; }
        if(e.target.closest('[data-close]') || e.target === el){
          el.classList.remove('show'); setTimeout(() => { el.remove(); shopOpen = null; resolve({ ok:true }); }, 220);
        }
      });
      paint();
      fetchShootStatus().then(() => paint());
      fetchStatus().then(() => {
        if(status.available === false) msg(window.isXmasEventOpenNow() ? '交換所は準備中です（サーバー未設定）' : 'イベントの開催期間外のため、交換できません');
        paint();
      });
    });
    return shopOpen;
  }

  // =========================================================
  // build2440：射的券と、券で遊ぶ射的
  // =========================================================
  const shoot = { tickets:null, droppedToday:0, available:null };
  async function fetchShootStatus(){
    const client = sb();
    if(!client || typeof client.rpc !== 'function'){ shoot.available = false; return shoot; }
    try{
      const res = await client.rpc('get_xmas_shoot_status');
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      shoot.tickets = Math.max(0, Number(d.tickets) || 0);
      shoot.droppedToday = Math.max(0, Number(d.dropped_today) || 0);
      shoot.available = d.ok !== false;
    }catch(err){
      if(!isMissingRpc(err)) console.warn('[xmas shoot] status failed', err && (err.message || err));
      shoot.available = false;
    }
    return shoot;
  }
  function shootPrizeView(pz){
    const r = rewardList(pz.rewards)[0];
    return Object.assign({}, pz, { name:r.name, qty:r.qty, img:r.img });
  }
  // 戦闘のRESULTから呼ぶ（shooting_core.js）。抽選はサーバー（確率・連続抽選の間隔・1日の上限）
  //   opts.silent：画面上の「手に入れた！」を出さない（RESULTの報酬欄に出すため）
  let rollBusy = false;
  async function rollShootTicket(opts){
    if(rollBusy || !window.isXmasEventOpenNow()) return null;
    const client = sb(); if(!client || typeof client.rpc !== 'function') return null;
    rollBusy = true;
    try{
      const res = await client.rpc('xmas_shoot_ticket_roll');
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(Number.isFinite(Number(d.tickets))) shoot.tickets = Number(d.tickets);
      if(d.ok !== false && d.dropped && !(opts && opts.silent)) setTimeout(() => dropToast(shoot.tickets), 1300);
      return d;
    }catch(err){
      if(!isMissingRpc(err)) console.warn('[xmas shoot] roll failed', err && (err.message || err));
      return null;
    }finally{ rollBusy = false; }
  }
  // build2448：聖夜の幻影に勝った（shooting_core.js のRESULTから）。EXPと射的券の抽選をサーバーでまとめて行う
  //   finish_xmas_phantom_battle(p_elapsed_ms) → { ok, exp, total_score, dropped, tickets, capped }
  //   サーバー未設定の間は、射的券の抽選（xmas_shoot_ticket_roll）だけ行う（EXPなし）
  async function finishPhantomBattle(opts){
    const client = sb(); if(!client || typeof client.rpc !== 'function') return null;
    try{
      const res = await client.rpc('finish_xmas_phantom_battle', { p_elapsed_ms: Math.max(0, Math.round(Number(opts && opts.elapsedMs) || 0)) });
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(Number.isFinite(Number(d.tickets))) shoot.tickets = Number(d.tickets);
      return d;
    }catch(err){
      if(!isMissingRpc(err)){ console.warn('[xmas phantom] finish failed', err && (err.message || err)); return { ok:false, message:'報酬を受け取れませんでした' }; }
      const r = await rollShootTicket({ silent:true });
      return r ? Object.assign({ exp:0 }, r) : null;
    }
  }
  function dropToast(tickets){
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 70px);z-index:2147483100;transform:translate(-50%,-14px);opacity:0;transition:opacity .25s,transform .25s;' +
      'display:flex;align-items:center;gap:10px;padding:10px 18px 10px 12px;border:1px solid rgba(255,215,122,.75);background:linear-gradient(180deg,#2c3a2c,#1a2219);box-shadow:0 10px 26px rgba(0,0,0,.45);' +
      'color:#fff3c8;font-family:"Noto Serif JP",serif;font-size:13px;letter-spacing:.04em;white-space:nowrap;pointer-events:none';
    el.innerHTML = `<img src="${absUrl(ITEM.xmas_shoot_ticket.img)}" alt="" style="width:34px;height:34px;object-fit:contain" onerror="this.remove()">` +
      `<div><small style="display:block;font-family:Cinzel,serif;font-size:9px;letter-spacing:.2em;color:#e3c37a">HOLY NIGHT DROP</small>射的券を手に入れた！${tickets != null ? `<span style="font-size:11px;color:#d8cfb8">（所持 ${tickets}枚）</span>` : ''}</div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'translate(-50%,0)'; });
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translate(-50%,-14px)'; setTimeout(() => el.remove(), 300); }, 2800);
  }
  // 券1枚で遊ぶ。結果メッセージを返す
  let shootBusy = false;
  async function playShootTicket(){
    if(shootBusy) return { ok:false, message:'' };
    if(!window.isXmasEventOpenNow()) return { ok:false, message:'イベントの開催期間外のため、遊べません' };
    const client = sb(); if(!client || typeof client.rpc !== 'function') return { ok:false, message:'通信できませんでした' };
    shootBusy = true;
    try{
      let token = '';
      try{
        const res = await client.rpc('xmas_shoot_start');
        if(res && res.error) throw res.error;
        const d = parse(res && res.data) || {};
        if(d.ok === false) return { ok:false, message: d.message || '射的券がありません' };
        token = String(d.play_token || '');
        if(Number.isFinite(Number(d.tickets))) shoot.tickets = Number(d.tickets);
      }catch(err){
        if(isMissingRpc(err)) return { ok:false, message:'射的は準備中です（サーバー未設定）' };
        throw err;
      }
      const result = await window.XmasShooting.play({ mode:'prize', prizes: SHOOT_PRIZES.map(shootPrizeView) });
      const prizeId = result && result.prize ? String(result.prize) : null;
      for(let attempt = 0; attempt < 3; attempt++){
        try{
          const res = await client.rpc('xmas_shoot_finish', { p_play_token: token, p_prize_id: prizeId });
          if(res && res.error) throw res.error;
          const d = parse(res && res.data) || {};
          if(Number.isFinite(Number(d.tickets))) shoot.tickets = Number(d.tickets);
          if(d.ok === false) return { ok:false, message: d.message || '景品を受け取れませんでした' };
          if(!prizeId) return { ok:true, message:'今回は、なにも落ちなかった……' };
          const pz = SHOOT_PRIZES.find(x => x.id === prizeId);
          const rw = d.rewards && typeof d.rewards === 'object' ? d.rewards : (pz ? pz.rewards : {});
          refreshAfterGrant(rw);
          const r = rewardList(rw)[0];
          return { ok:true, message: r ? `景品「${r.name}」×${r.qty} を手に入れた！` : '景品を手に入れた！' };
        }catch(err){
          if(attempt === 2) throw err;
          await new Promise(res => setTimeout(res, 800 * (attempt + 1)));
        }
      }
      return { ok:false, message:'' };
    }catch(err){
      console.warn('[xmas shoot] play failed', err && (err.message || err));
      return { ok:false, message:'通信に失敗しました。景品はあとで届かない場合があります' };
    }finally{ shootBusy = false; }
  }

  // RPG の { call:'…' }
  function callHandler(name, arg){
    if(name === 'shop') return openShop();
    if(name === 'phantom_drop') return phantomDrop(arg);
    // build2335: 4日目の射的（js/xmas_shooting.js）
    if(name === 'shooting') return window.XmasShooting ? window.XmasShooting.play() : Promise.resolve({ ok:false, message:'射的を読み込めませんでした' });
    return Promise.resolve({ ok:false, message:'（' + name + '）は使えません' });
  }

  // ホームバナーから
  function openFromHome(){
    const open = window.isXmasEventOpenNow();
    if(!open && !isAdmin()){
      const now = Date.now(), start = Date.parse(window.XMAS_EVENT_PERIOD.start);
      toast(now < start ? 'イベントは 12/7 0:00 から開催です' : 'イベントは終了しました');
      return;
    }
    if(typeof window.openZeraphiaStoryRPG !== 'function'){ toast('読み込み中です。少し待ってからもう一度お試しください'); return; }
    let day = null;
    if(isAdmin() && eventDay() < DAYS){
      // 管理者：物語の先の日を確認できる（RPGの ?day=N）。0＝序章
      const v = window.prompt('管理者の確認：物語の何日目として開きますか？（0＝序章／1〜' + DAYS + '）', String(eventDay()));
      if(v === null) return;
      day = Math.max(0, Math.min(DAYS, Math.floor(Number(v)) || 0));
    }
    // build2294: 管理者は、その日の最初から始めることもできる（前の日までを終えた状態にする。自分のRPGのセーブが進む）
    let preset = null;
    if(day && day >= 1 && window.confirm(day + '日目の最初から始めますか？\n（OK：前の日までを終えた状態にする／キャンセル：今のセーブのまま）')) preset = day;
    window.openZeraphiaStoryRPG(CHAPTER, day ? { day, preset } : null);
    fetchStatus();
  }

  window.ZERAPHIA_RPG_GIFT_HANDLERS = Object.assign(window.ZERAPHIA_RPG_GIFT_HANDLERS || {}, { [CHAPTER]: claim });
  window.ZERAPHIA_RPG_CALL_HANDLERS = Object.assign(window.ZERAPHIA_RPG_CALL_HANDLERS || {}, { [CHAPTER]: callHandler });
  window.openXmasEventFromHome = openFromHome;
  window.XmasEvent = Object.freeze({ CHAPTER, DAYS, GIFTS, SHOP, ITEM, PHANTOM_DROP, PHANTOM_DAILY_CAP, eventDay, claim, open:openFromHome, openShop, phantomDrop, fetchStatus, status,
    SHOOT_PRIZES, SHOOT_DROP_RATE, SHOOT_DAILY_CAP, fetchShootStatus, rollShootTicket, playShootTicket, shoot, finishPhantomBattle });
})();
