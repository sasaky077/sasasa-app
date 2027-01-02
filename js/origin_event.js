// =========================================================
// ZERAPHIA build2373 — 期間限定イベント「― オリジン ―」
// ---------------------------------------------------------
// ・ゲリラ開催。開催期間はサーバー（get_origin_event_status）が決める。開催中だけホームにバナーを出す。
// ・ルール「シンプル」：ULT禁止・自機が倒れるまで続く耐久戦。削ったHPの%で結晶（開催ごとに最大300個）。
//   報酬は「その開催での最高記録」で、新しく届いた段の分だけ配る（開催ごとにリセット）。
// ・戦闘は shooting_core.js（ステージ shooting_event_origin）。ここは画面・出撃記録・結果送信だけ。
//   shooting_core.js からは window.OriginEvent.beginRun / finishRun を呼ぶ。
// ・サーバー：get_origin_event_status / begin_origin_run / finish_origin_run（origin_event_gpt_prompt.txt）
//   サーバー未設定（RPCが無い）の間は、管理者だけ試遊できる（記録・報酬なし）。
// =========================================================
(function(){
  'use strict';

  const STAGE_ID = 'shooting_event_origin';
  const ROOT_ID = 'origin-event-root';
  const PENDING_KEY = 'zeraphia_origin_pending_finish_v1';
  const CACHE_KEY = 'zeraphia_origin_status_cache_v1';
  // 報酬の段（サーバーと同じ）。合計300
  const TIERS = Object.freeze([
    { pct:10, gem:10 }, { pct:20, gem:10 }, { pct:30, gem:10 }, { pct:40, gem:20 }, { pct:50, gem:20 },
    { pct:60, gem:20 }, { pct:70, gem:30 }, { pct:80, gem:30 }, { pct:90, gem:50 }, { pct:100, gem:100 }
  ].map(Object.freeze));
  const TOTAL_GEM = TIERS.reduce((n, t) => n + t.gem, 0);

  let status = loadCache();      // サーバーの状態
  let run = null;                // 出撃中の記録 { token, local }
  let lastResult = null;         // 直前の戦闘の結果（画面に戻った時に見せる）

  function sb(){ return window.zsSupabase || null; }
  function uid(){ return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); }
  function isAdmin(){
    if(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled()) return true;
    try{ return localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){ return false; }
  }
  function toast(msg){ if(typeof window.showToast === 'function') window.showToast(msg); else console.info('[origin]', msg); }
  function parse(d){ if(typeof d === 'string'){ try{ return JSON.parse(d); }catch(_){ return null; } } return Array.isArray(d) ? (d[0] || null) : d; }
  function isMissingRpc(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === 'PGRST202' || code === '42883' || /Could not find the function|does not exist/i.test(msg);
  }
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function loadCache(){ try{ return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); }catch(_){ return null; } }
  function saveCache(){ try{ localStorage.setItem(CACHE_KEY, JSON.stringify(status)); }catch(_){} }
  function num(v){ const n = Number(v); return Number.isFinite(n) ? n : 0; }

  function isOpenNow(){
    if(!status || status.available !== true) return false;
    const t = Date.now();
    const s = Date.parse(status.starts_at || ''), e = Date.parse(status.ends_at || '');
    if(Number.isFinite(s) && t < s) return false;
    if(Number.isFinite(e) && t > e) return false;
    return true;
  }
  function claimedSet(){ return new Set((status && Array.isArray(status.claimed_tiers) ? status.claimed_tiers : []).map(Number)); }
  function bestPercent(){ return Math.max(0, Math.min(100, num(status && status.best_percent))); }
  function claimedGem(){ const c = claimedSet(); return TIERS.reduce((n, t) => n + (c.has(t.pct) ? t.gem : 0), 0); }
  function fmtDate(iso){
    const t = Date.parse(iso || ''); if(!Number.isFinite(t)) return '';
    const d = new Date(t + 9 * 3600 * 1000);
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }

  // ---------- サーバー ----------
  // build2382: 起動直後はログイン（匿名認証）の準備が終わる前に呼んでしまい、
  // サーバーの本人確認（is_my_game_user）で not authorized になって、開催中でもバナーが出ないことがあった。
  // ログインの準備を待ってから呼び、本人確認で弾かれたら少し待って数回やり直す。
  function isNotAuthorized(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === '28000' || /not authorized/i.test(msg);
  }
  let statusBusy = null;
  function fetchStatus(){
    if(statusBusy) return statusBusy;
    statusBusy = fetchStatusInner().finally(() => { statusBusy = null; });
    return statusBusy;
  }
  async function fetchStatusInner(){
    const client = sb(), id = uid();
    if(!client || typeof client.rpc !== 'function' || !id) return status;
    try{ if(window.zsAuthReady) await window.zsAuthReady; }catch(_){}
    for(let attempt = 0; attempt < 4; attempt++){
      try{
        const res = await client.rpc('get_origin_event_status', { p_user_id: id });
        if(res && res.error) throw res.error;
        const d = parse(res && res.data);
        if(d && typeof d === 'object'){ status = d; saveCache(); }
        return status;
      }catch(err){
        if(isMissingRpc(err)){ status = { available:false, missing:true }; saveCache(); return status; }
        if(isNotAuthorized(err) && attempt < 3){ await sleep(2000 + attempt * 2000); continue; }
        console.warn('[origin] status failed', err);
        return status;
      }
    }
    return status;
  }
  function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }
  async function beginRun(partyIds){
    run = null;
    const client = sb(), id = uid();
    const localTest = () => {
      if(!isAdmin()) return null;
      run = { token:'', local:true }; toast('管理者の試遊：記録と報酬はありません');
      return { ok:true, local:true };
    };
    if(!isOpenNow() && !isAdmin()){ toast('オリジンは開催期間外です'); return null; }
    if(!client || typeof client.rpc !== 'function' || !id) return localTest() || (toast('通信できません。通信状態を確認してください。'), null);
    try{
      const res = await client.rpc('begin_origin_run', { p_user_id: id, p_party_ids: (partyIds || []).map(Number).filter(Boolean) });
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(d.ok === false){
        if(isAdmin()) return localTest();
        toast(d.message || (d.reason === 'closed' ? 'オリジンは開催期間外です' : '出撃を記録できませんでした'));
        return null;
      }
      const token = String(d.run_token || '').trim();
      if(!token) throw new Error('run token missing');
      run = { token, local:false, eventId: d.event_id || (status && status.event_id) || '' };
      return { ok:true };
    }catch(err){
      console.warn('[origin] begin failed', err);
      const l = localTest(); if(l) return l;
      toast('出撃を記録できませんでした。通信状態を確認してください。');
      return null;
    }
  }
  function savePending(p){ try{ localStorage.setItem(PENDING_KEY, JSON.stringify(p)); }catch(_){} }
  function clearPending(){ try{ localStorage.removeItem(PENDING_KEY); }catch(_){} }
  function loadPending(){ try{ return JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); }catch(_){ return null; } }
  async function sendFinish(p){
    const client = sb();
    if(!client || typeof client.rpc !== 'function') throw new Error('no client');
    const res = await client.rpc('finish_origin_run', {
      p_user_id: p.userId, p_run_token: p.token, p_percent: p.percent, p_elapsed_ms: p.elapsedMs, p_aborted: !!p.aborted
    });
    if(res && res.error) throw res.error;
    return parse(res && res.data) || {};
  }
  function applyFinish(d){
    if(!d || typeof d !== 'object') return;
    status = Object.assign({}, status || {}, {
      best_percent: d.best_percent != null ? d.best_percent : (status && status.best_percent),
      claimed_tiers: Array.isArray(d.claimed_tiers) ? d.claimed_tiers : (status && status.claimed_tiers)
    });
    saveCache();
  }
  async function finishRun(opts){
    const o = opts || {};
    const percent = Math.max(0, Math.min(100, Math.floor(num(o.percent) * 10) / 10));
    const r = run; run = null;
    if(!r) return { granted:0 };
    if(r.local){ lastResult = { percent, granted:0, local:true }; return lastResult; }
    const p = { userId: uid(), token: r.token, percent, elapsedMs: Math.max(0, Math.round(num(o.elapsedMs))), aborted: !!o.aborted };
    savePending(p);
    for(let attempt = 0; attempt < 3; attempt++){
      try{
        const d = await sendFinish(p);
        clearPending();
        applyFinish(d);
        const granted = Math.max(0, num(d.granted));
        lastResult = { percent, granted, newTiers: Array.isArray(d.new_tiers) ? d.new_tiers : [], best: num(d.best_percent) };
        if(granted > 0){ try{ if(typeof window.syncWalletFromServer === 'function') void window.syncWalletFromServer(true); }catch(_){} }
        return lastResult;
      }catch(err){
        console.warn('[origin] finish failed', err);
        if(attempt < 2) await new Promise(res => setTimeout(res, [800, 1800][attempt]));
      }
    }
    lastResult = { percent, granted:0, pending:true };
    return lastResult;
  }
  async function recoverPending(){
    const p = loadPending();
    if(!p || p.userId !== uid()) return;
    try{
      const d = await sendFinish(p);
      clearPending(); applyFinish(d);
      const g = Math.max(0, num(d.granted));
      if(g > 0){ toast(`前回のオリジンの記録を送りました（結晶 +${g}）`); try{ window.syncWalletFromServer && window.syncWalletFromServer(true); }catch(_){} }
    }catch(err){ console.warn('[origin] pending finish retry failed', err); }
  }

  // ---------- 画面 ----------
  function ensureStyle(){
    if(document.getElementById('origin-event-style-v2373')) return;
    const st = document.createElement('style'); st.id = 'origin-event-style-v2373';
    st.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;overflow:hidden;opacity:0;transition:opacity .25s;
  background:radial-gradient(ellipse at 50% 0%,#55555c 0%,#2a2a30 45%,#18181c 100%);color:#ececf0;font-family:"Noto Serif JP",serif;-webkit-user-select:none;user-select:none}
#${ROOT_ID}.show{opacity:1}
#${ROOT_ID} .oe-in{flex:none;box-sizing:border-box;width:100%;max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px 0}
#${ROOT_ID} .oe-list{flex:1 1 0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;box-sizing:border-box;width:100%;max-width:520px;margin:0 auto;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 110px);border-top:1px solid rgba(255,255,255,.2);scrollbar-width:none}
#${ROOT_ID} .oe-close{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);right:10px;z-index:3;width:42px;height:42px;border:0;padding:0;background:url(images/button_close.webp) center/contain no-repeat;cursor:pointer}
#${ROOT_ID} .oe-banner{display:block;width:auto;max-width:100%;max-height:26vh;margin:0 auto;height:auto;border:1px solid rgba(255,255,255,.35);box-shadow:0 10px 28px rgba(0,0,0,.5)}
#${ROOT_ID} .oe-catch{text-align:center;margin:16px 0 2px;font-size:17px;letter-spacing:.24em;color:#fff;text-shadow:0 0 12px rgba(255,255,255,.35)}
#${ROOT_ID} .oe-period{text-align:center;font-size:11px;letter-spacing:.08em;color:#b9b9c2;margin-bottom:14px}
#${ROOT_ID} .oe-card{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);padding:14px 14px 12px;margin-bottom:12px}
#${ROOT_ID} .oe-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:8px}
#${ROOT_ID} .oe-head small{font-family:"Cinzel",serif;font-size:10px;letter-spacing:.3em;color:#a9a9b4}
#${ROOT_ID} .oe-best{font-family:"Cinzel",serif;font-size:34px;color:#fff;letter-spacing:.02em}
#${ROOT_ID} .oe-best i{font-style:normal;font-size:16px;margin-left:2px}
#${ROOT_ID} .oe-bar{position:relative;height:10px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.25);margin:6px 0 18px}
#${ROOT_ID} .oe-bar>i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#d9d9df,#fff)}
#${ROOT_ID} .oe-bar b{position:absolute;top:-3px;bottom:-3px;width:1px;background:rgba(255,255,255,.55)}
#${ROOT_ID} .oe-bar b span{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:3px;font:400 8px/1 "Cinzel",serif;color:#9d9da8}
#${ROOT_ID} .oe-gem{display:flex;justify-content:space-between;font-size:12px;color:#cfcfd6}
#${ROOT_ID} .oe-gem strong{font-family:"Cinzel",serif;font-size:15px;color:#fff}
#${ROOT_ID} .oe-tiers{display:grid;grid-template-columns:1fr 1fr;gap:7px}
#${ROOT_ID} .oe-tier{position:relative;padding:8px 10px 9px;border:1px solid rgba(255,255,255,.16);background:rgba(0,0,0,.2);min-width:0}
#${ROOT_ID} .oe-tier-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
#${ROOT_ID} .oe-tier em{font-style:normal;font-family:"Cinzel",serif;font-size:16px;color:#fff;letter-spacing:.02em}
#${ROOT_ID} .oe-tier mark{background:none;color:#8d8d98;font-size:10px;white-space:nowrap;letter-spacing:.04em}
#${ROOT_ID} .oe-tier-gem{display:flex;align-items:center;gap:6px;margin-top:4px;font-size:12px;color:#d6d6dc;white-space:nowrap}
#${ROOT_ID} .oe-tier-gem img{width:18px;height:18px;object-fit:contain;flex:none}
#${ROOT_ID} .oe-tier-gem b{font-family:"Cinzel",serif;font-size:15px;font-weight:400;color:#fff}
#${ROOT_ID} .oe-tier.got{border-color:rgba(255,255,255,.55);background:rgba(255,255,255,.13)}
#${ROOT_ID} .oe-tier.got mark{color:#fff}
#${ROOT_ID} .oe-tier.got mark::before{content:"✓ "}
/* 100%：右下の特別枠（少し豪華に） */
#${ROOT_ID} .oe-tier.max{overflow:hidden;border:1px solid rgba(240,224,170,.85);
  background:linear-gradient(135deg,rgba(240,224,170,.22),rgba(255,255,255,.06) 45%,rgba(240,224,170,.16));
  box-shadow:0 0 14px rgba(240,224,170,.35),inset 0 0 12px rgba(240,224,170,.18)}
#${ROOT_ID} .oe-tier.max::before{content:"";position:absolute;inset:2px;border:1px solid rgba(240,224,170,.35);pointer-events:none}
#${ROOT_ID} .oe-tier.max::after{content:"";position:absolute;top:-20%;bottom:-20%;left:-60%;width:40%;transform:skewX(-20deg);pointer-events:none;
  background:linear-gradient(90deg,transparent,rgba(255,250,230,.35),transparent);animation:oeSheen 3.2s ease-in-out infinite}
@keyframes oeSheen{0%,55%{left:-60%}100%{left:130%}}
#${ROOT_ID} .oe-tier.max em{color:#f6e7b8;text-shadow:0 0 8px rgba(240,224,170,.6)}
#${ROOT_ID} .oe-tier.max .oe-tier-gem b{font-size:19px;color:#fff4cf;text-shadow:0 0 8px rgba(240,224,170,.7)}
#${ROOT_ID} .oe-tier.max .oe-tier-gem img{width:22px;height:22px;filter:drop-shadow(0 0 4px rgba(240,224,170,.8))}
#${ROOT_ID} .oe-tier.max mark{color:#e6d6a6}
#${ROOT_ID} .oe-tier.max small{position:absolute;right:9px;bottom:8px;font:400 8px/1 "Cinzel",serif;letter-spacing:.24em;color:rgba(246,231,184,.8)}
#${ROOT_ID} .oe-rules{margin:0;padding:0;list-style:none;font-size:12px;line-height:1.65;color:#d6d6dc}
#${ROOT_ID} .oe-rules li{padding:6px 0;border-top:1px solid rgba(255,255,255,.1);display:grid;grid-template-columns:62px 1fr;gap:8px}
#${ROOT_ID} .oe-rules li:first-child{border-top:0}
#${ROOT_ID} .oe-rules b{font-weight:600;color:#fff}
#${ROOT_ID} .oe-rules .red{color:#ff8a96}
#${ROOT_ID} .oe-foot{position:fixed;left:0;right:0;bottom:0;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(180deg,rgba(24,24,28,0),rgba(24,24,28,.97) 30%)}
#${ROOT_ID} .oe-go{display:block;width:min(100%,492px);margin:0 auto;height:56px;border:1px solid #fff;background:linear-gradient(180deg,#f4f4f6,#cfcfd6);color:#1d1d22;
  font-family:"Noto Serif JP",serif;font-size:19px;letter-spacing:.4em;box-shadow:0 0 18px rgba(255,255,255,.3);cursor:pointer}
#${ROOT_ID} .oe-go[disabled]{opacity:.45}
#${ROOT_ID} .oe-note{text-align:center;font-size:11px;color:#a9a9b4;margin-top:6px}
#${ROOT_ID} .oe-result{position:fixed;left:50%;top:42%;z-index:4;transform:translate(-50%,-50%) scale(.8);opacity:0;pointer-events:none;min-width:240px;text-align:center;
  padding:18px 26px;background:rgba(250,250,252,.97);color:#26262c;border:1px solid #fff;box-shadow:0 14px 40px rgba(0,0,0,.6);transition:transform .25s,opacity .25s}
#${ROOT_ID} .oe-result.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
#${ROOT_ID} .oe-result small{display:block;font-family:"Cinzel",serif;font-size:10px;letter-spacing:.3em;color:#7a7a84}
#${ROOT_ID} .oe-result strong{display:block;font-family:"Cinzel",serif;font-size:32px;margin:4px 0}
#${ROOT_ID} .oe-result span{display:block;font-size:13px}
`;
    document.head.appendChild(st);
  }
  function render(root){
    const open = isOpenNow(), best = bestPercent(), got = claimedSet(), gem = claimedGem();
    const period = status && (status.starts_at || status.ends_at) ? `開催期間 ${fmtDate(status.starts_at)} 〜 ${fmtDate(status.ends_at)}` : (isAdmin() ? '（管理者：開催期間外の確認）' : '');
    const marks = TIERS.map(t => `<b style="left:${t.pct}%"><span>${t.pct}</span></b>`).join('');
    const tiers = TIERS.map(t => `<div class="oe-tier${got.has(t.pct) ? ' got' : ''}${t.pct === 100 ? ' max' : ''}">
        <div class="oe-tier-top"><em>${t.pct}%</em><mark>${got.has(t.pct) ? '獲得済' : '未到達'}</mark></div>
        <div class="oe-tier-gem"><img src="images/icon_gem.webp" alt="">結晶<b>×${t.gem}</b></div>${t.pct === 100 ? '<small>COMPLETE</small>' : ''}</div>`).join('');
    root.innerHTML = `<button type="button" class="oe-close" aria-label="閉じる" data-close></button>
      <div class="oe-in">
        <img class="oe-banner" src="images/home_banner_origin.webp" alt="期間限定イベント オリジン">
        <div class="oe-catch">― 全てを捨てて、挑め。</div>
        <div class="oe-period">${esc(period)}</div>
      </div><div class="oe-list">
        <section class="oe-card">
          <div class="oe-head"><small>BEST RECORD</small><span style="font-size:11px;color:#a9a9b4">今回の開催の最高記録</span></div>
          <div class="oe-best">${best.toFixed(1)}<i>%</i></div>
          <div class="oe-bar"><i style="width:${best}%"></i>${marks}</div>
          <div class="oe-gem"><span>獲得した結晶</span><span><strong>${gem}</strong> / ${TOTAL_GEM}</span></div>
        </section>
        <section class="oe-card">
          <div class="oe-head"><small>REWARD</small><span style="font-size:11px;color:#a9a9b4">削ったHPの%で結晶（開催ごとにリセット）</span></div>
          <div class="oe-tiers">${tiers}</div>
        </section>
        <section class="oe-card">
          <div class="oe-head"><small>RULE</small><span style="font-size:11px;color:#a9a9b4">シンプル</span></div>
          <ul class="oe-rules">
            <li><b>ULT禁止</b><span>ULTは使えない。キャラの性能（HP・攻撃・アビリティ）はそのまま。</span></li>
            <li><b>耐久戦</b><span>自機が倒れるまで続く（制限時間なし）。何回でも挑戦でき、最高記録で結晶がもらえる。</span></li>
            <li><b>コア</b><span>当たり判定は、オリジンの胸にある小さなコアだけ（自機の当たり判定くらいの大きさ）。ほかの場所には何も当たらない。</span></li>
            <li><b class="red">即死弾</b><span>深紅の弾は即死。弾幕の3割。</span></li>
            <li><b>置き弾</b><span>25%から。立ち止まると足元に赤い輪が縮み、閉じると即死弾が置かれる。</span></li>
            <li><b>加速</b><span>ゲージ1本（25%）ごとに弾幕が変わる。時間でも進み、3分を過ぎると一気に増える。</span></li>
          </ul>
        </section>
      </div>
      <div class="oe-foot"><button type="button" class="oe-go" data-go${open || isAdmin() ? '' : ' disabled'}>挑戦する</button>
        <div class="oe-note">${open ? '何度でも挑戦できます' : (isAdmin() ? '管理者：試遊（記録・報酬なし）' : '開催期間外です')}</div></div>`;
  }
  function showResult(root, r){
    if(!r) return;
    const el = document.createElement('div'); el.className = 'oe-result';
    el.innerHTML = `<small>RESULT</small><strong>${num(r.percent).toFixed(1)}%</strong><span>${r.granted > 0 ? `結晶 +${r.granted} を獲得` : (r.local ? '管理者の試遊（記録なし）' : (r.pending ? '記録を送信中です' : '新しく届いた段はありません'))}</span>`;
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2400);
  }
  function close(){
    const root = document.getElementById(ROOT_ID);
    if(!root) return;
    root.classList.remove('show');
    setTimeout(() => root.remove(), 250);
  }
  function startBattle(){
    if(typeof window.openShootingEvent !== 'function'){ toast('戦闘の準備ができていません。少し待ってからもう一度お試しください'); return; }
    if(!isOpenNow() && !isAdmin()){ toast('オリジンは開催期間外です'); return; }
    window.__shootingReturnContext = { type:'originEvent' };
    try{ window.openShootingEvent({ stageId: STAGE_ID }); }
    catch(err){ console.warn('[origin] open battle failed', err); window.__shootingReturnContext = null; toast('戦闘を開始できませんでした'); return; }
    setTimeout(close, 120);
  }
  async function open(opts){
    const o = (opts && typeof opts === 'object' && !opts.img) ? opts : {};
    ensureStyle();
    let root = document.getElementById(ROOT_ID);
    if(!root){
      root = document.createElement('div'); root.id = ROOT_ID;
      document.body.appendChild(root);
      root.addEventListener('click', e => {
        if(e.target.closest('[data-close]')) close();
        else if(e.target.closest('[data-go]')) startBattle();
      });
    }
    render(root);
    requestAnimationFrame(() => root.classList.add('show'));
    if(o.afterBattle && lastResult){ const r = lastResult; lastResult = null; setTimeout(() => showResult(root, r), 300); }
    await recoverPending();
    await fetchStatus();
    if(root.isConnected) render(root);
    refreshBanner();
  }
  function openFromHome(){
    if(!isOpenNow() && !isAdmin()){ toast('オリジンは開催期間外です'); fetchStatus().then(refreshBanner); return; }
    open();
  }

  // ---------- ホームのバナー ----------
  let bannerSig = '';
  function refreshBanner(){
    const sig = isOpenNow() ? '1' : '0';
    if(sig === bannerSig) return;
    bannerSig = sig;
    try{
      if(typeof window.renderHomeEventBanners === 'function'){ window.renderHomeEventBanners(); if(typeof window.initHomeBannerSwipe === 'function') window.initHomeBannerSwipe(); }
    }catch(err){ console.warn('[origin] banner refresh failed', err); }
  }
  // build2382: ホームのバナーは、このファイルより先（index.html の途中）で一度描かれる。その時点ではまだ開催判定が無いので、
  // オリジンは「非表示」で描かれている。以前はここで前回の開催状況（端末に覚えた分）を初期値にしていたため、
  // 前回も開催中だと「変化なし」と判断して描き直さず、開催中でもバナーが出なかった。
  // 初期値は「非表示で描かれた」にそろえ、開催中なら今すぐ描き直す。
  bannerSig = '0';
  setTimeout(refreshBanner, 0);
  // 起動時と、アプリに戻った時に開催状況を確かめる（ゲリラ開催）
  function poll(){ if(uid()) fetchStatus().then(refreshBanner).catch(() => {}); }
  setTimeout(poll, 2500);
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') poll(); });
  setInterval(poll, 5 * 60 * 1000);

  window.openOriginEvent = open;
  window.openOriginEventFromHome = openFromHome;
  window.isOriginEventOpenNow = isOpenNow;
  window.OriginEvent = Object.freeze({ STAGE_ID, TIERS, TOTAL_GEM, beginRun, finishRun, fetchStatus, isOpenNow, open, getStatus: () => status });
})();
