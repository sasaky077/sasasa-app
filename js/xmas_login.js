// =========================================================
// ZERAPHIA build2301 — 🎄 聖夜のログインボーナス（12/7〜12/25・毎日 結晶×3）
// ---------------------------------------------------------
// ・build2328：ボーナス画面を2ページにして、横スワイプ（または上のタブ）で「ログインボーナス」⇔「🎄聖夜」を切り替える。
//   通常のボーナスを受け取ったあと、🎄が未受取なら自動で🎄のページへ移って受け取る。
//   （build2327 のポップアップは、ボーナス画面の外から呼ぶ時用に残している）
// ・受け取りはサーバー（Supabase RPC）：
//     get_xmas_login_status()  → { ok, claimed_dates:['2026-12-07',…] }
//     claim_xmas_login()       → { ok, already, date, gem, claimed_dates }
//   日付（JST）・期間・1日1回の判定はサーバーで行う。仕様は xmas_event_server_spec.md
//   RPCが未作成の間はカードを出さない（受け取れない物を見せない）。
// ・login_bonus.js から window.XmasLogin.mount(list, claimedToday) / hasUnclaimed() を呼ぶ。
// ・build2433：12/25 だけは結晶ではなく「🎁 クリスマスプレゼント」＝トレジャーハンター（🎄版）の挑戦権。
//   当日受け取るまで中身は「？」のプレゼント箱で隠す。受け取ると「トレジャー挑戦権」になり、挑戦ボタンが出る（12/31 23:59まで）。
//   サーバーの claim_xmas_login は 12/25 に結晶ではなく挑戦権を付与する（xmas_treasure_gpt_prompt.txt）。
// =========================================================
(function(){
  'use strict';

  const PERIOD = Object.freeze({ start:'2026-12-07', end:'2026-12-25' });
  const GEM_PER_DAY = 3;
  const CARD_ID = 'xmas-login-card';
  const PRESENT_DAY = '2026-12-25';   // build2433：この日だけトレジャー挑戦権
  const TREASURE_UNTIL = '2026-12-31';

  function sb(){ return window.zsSupabase || null; }
  function toast(m){ if(typeof window.showToast === 'function') window.showToast(m); }
  function parse(d){ if(typeof d === 'string'){ try{ return JSON.parse(d); }catch(_){ return null; } } return Array.isArray(d) ? (d[0] || null) : d; }
  function isMissingRpc(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === 'PGRST202' || code === '42883' || /Could not find the function|does not exist/i.test(msg);
  }
  function jstToday(){
    try{
      const p = {}; new Intl.DateTimeFormat('en-CA',{ timeZone:'Asia/Tokyo', year:'numeric', month:'2-digit', day:'2-digit' })
        .formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
      return p.year + '-' + p.month + '-' + p.day;
    }catch(_){ return new Date(Date.now() + 9*3600000).toISOString().slice(0,10); }
  }
  function dates(){
    const out = [], s = new Date(PERIOD.start + 'T00:00:00Z'), e = new Date(PERIOD.end + 'T00:00:00Z');
    for(let d = s; d <= e; d = new Date(d.getTime() + 86400000)) out.push(d.toISOString().slice(0,10));
    return out;
  }
  function inPeriod(day){ day = day || jstToday(); return day >= PERIOD.start && day <= PERIOD.end; }

  const state = { loaded:false, available:false, claimed:new Set(), loading:null, claiming:false, justClaimed:'' };

  async function fetchStatus(force){
    if(state.loading && !force) return state.loading;
    state.loading = (async () => {
      const client = sb();
      if(!client || typeof client.rpc !== 'function'){ state.available = false; return state; }
      try{
        const res = await client.rpc('get_xmas_login_status');
        if(res && res.error) throw res.error;
        const d = parse(res && res.data) || {};
        state.claimed = new Set((d.claimed_dates || []).map(v => String(v).slice(0,10)));
        state.available = d.ok !== false;
      }catch(err){
        if(!isMissingRpc(err)) console.warn('[xmas login] status failed', err && (err.message || err));
        state.available = false;
      }
      state.loaded = true;
      return state;
    })();
    try{ return await state.loading; } finally { state.loading = null; }
  }

  async function hasUnclaimed(){
    if(!inPeriod()) return false;
    await fetchStatus();
    return state.available && !state.claimed.has(jstToday());
  }

  async function claim(){
    if(state.claiming || !inPeriod()) return;
    const today = jstToday();
    if(state.claimed.has(today)) return;
    const client = sb(); if(!client) return;
    state.claiming = true;
    try{
      const res = await client.rpc('claim_xmas_login');
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(d.ok === false){ toast(d.message || '聖夜のログインボーナスを受け取れませんでした'); return; }
      if(Array.isArray(d.claimed_dates)) state.claimed = new Set(d.claimed_dates.map(v => String(v).slice(0,10)));
      state.claimed.add(String(d.date || today).slice(0,10));
      if(!d.already){
        state.justClaimed = today;
        if(window.userProfile && Number.isFinite(Number(d.gem))) window.userProfile.gem = Math.max(0, Number(d.gem));
        try{ if(typeof window.updateMainUI === 'function') window.updateMainUI(); }catch(_){}
        try{ if(typeof window.updateSummonGemUI === 'function') window.updateSummonGemUI(); }catch(_){}
        toast(today === PRESENT_DAY ? '🎁 クリスマスプレゼント：トレジャーハンター挑戦権！' : '🎄 聖夜のログインボーナス：結晶 ×' + GEM_PER_DAY);
      }
    }catch(err){
      console.warn('[xmas login] claim failed', err && (err.message || err));
      toast('聖夜のログインボーナスの受け取りに失敗しました');
    }finally{
      state.claiming = false;
      paint();
      try{ if(typeof window.refreshBonusHomeNotice === 'function') window.refreshBonusHomeNotice(); }catch(_){}
    }
  }

  function ensureStyle(){
    if(document.getElementById('xmas-login-style-v2301')) return;
    const st = document.createElement('style'); st.id = 'xmas-login-style-v2328';
    st.textContent = `
#xl-pager-wrap{display:flex;flex-direction:column;gap:8px;width:100%;min-height:0;max-height:100%}
#xl-tabs{display:flex;gap:6px;justify-content:center}
#xl-tabs button{flex:1;max-width:190px;min-height:34px;border:1px solid rgba(183,145,75,.45);background:rgba(255,255,255,.75);color:#8a6a35;font:inherit;font-size:12px;letter-spacing:.06em}
#xl-tabs button.on{background:linear-gradient(180deg,#f0d58c,#c9a14e);color:#2a1d08;border-color:#b58b3d;font-weight:700}
#xl-tabs button .dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#d24a4a;margin-left:5px;vertical-align:1px}
#xl-pager{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;min-height:0}
#xl-pager::-webkit-scrollbar{display:none}
#xl-pager > .xl-page{flex:0 0 100%;width:100%;scroll-snap-align:start;scroll-snap-stop:always;min-width:0;display:flex;flex-direction:column;justify-content:center}
#xl-dots{display:flex;gap:6px;justify-content:center}
#xl-dots i{width:6px;height:6px;border-radius:50%;background:rgba(183,145,75,.35)}
#xl-dots i.on{background:#b58b3d}
#xmas-login-modal{position:fixed;inset:0;z-index:430000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(14,20,16,.62);opacity:0;transition:opacity .25s;font-family:"Noto Serif JP",serif}
#xmas-login-modal.show{opacity:1}
#xmas-login-modal .xl-wrap{width:min(94vw,420px);max-height:90vh;overflow:auto;transform:translateY(10px) scale(.98);transition:transform .3s}
#xmas-login-modal.show .xl-wrap{transform:none}
#xmas-login-modal .xl-close{display:block;width:100%;margin-top:10px;min-height:46px;border:1px solid rgba(255,215,122,.7);background:linear-gradient(180deg,#e8cc86,#c9a14e);color:#2a1d08;font:inherit;font-size:15px;font-weight:700;letter-spacing:.14em}
#${CARD_ID}{position:relative;overflow:hidden;border:1px solid rgba(214,180,104,.55)!important;padding:16px 14px 14px;
  background:radial-gradient(circle at 85% -10%,rgba(255,236,170,.22),transparent 40%),linear-gradient(160deg,#1f3b2e 0%,#16281f 60%,#3a1418 140%)!important;
  box-shadow:0 12px 28px rgba(30,40,30,.25),inset 0 1px 0 rgba(255,255,255,.08)!important;color:#f6efdf}
#${CARD_ID}::before{content:"";position:absolute;inset:6px;border:1px solid rgba(232,204,140,.18);pointer-events:none}
#${CARD_ID}::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(1.4px 1.4px at 12% 18%,#fff 60%,transparent 61%),radial-gradient(1.2px 1.2px at 38% 8%,#fff 60%,transparent 61%),radial-gradient(1.6px 1.6px at 66% 22%,#fff 60%,transparent 61%),radial-gradient(1.1px 1.1px at 88% 12%,#fff 60%,transparent 61%),radial-gradient(1.3px 1.3px at 24% 42%,#fff 60%,transparent 61%),radial-gradient(1.2px 1.2px at 78% 46%,#fff 60%,transparent 61%)}
#${CARD_ID} .xl-head{position:relative;z-index:1;margin-bottom:11px}
#${CARD_ID} .xl-head small{display:block;font-family:"Cinzel",serif;font-size:8px;letter-spacing:.2em;color:#e3c37a}
#${CARD_ID} .xl-head h3{margin:2px 0 0;font-size:17px;letter-spacing:.08em;font-weight:600;color:#fff8e6}
#${CARD_ID} .xl-head p{margin:4px 0 0;font-size:10px;color:#cfdccf;letter-spacing:.04em}
#${CARD_ID} .xl-grid{position:relative;z-index:1;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
#${CARD_ID} .xl-day{position:relative;min-height:50px;border:1px solid rgba(226,196,128,.22);background:rgba(255,255,255,.05);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:3px 0}
#${CARD_ID} .xl-day em{font-style:normal;font-family:"Cinzel",serif;font-size:9px;color:#e8d3a0;letter-spacing:.02em}
#${CARD_ID} .xl-day img{width:20px;height:20px;object-fit:contain}
#${CARD_ID} .xl-day b{font-family:"Cinzel",serif;font-size:10px;line-height:1;color:#ffe7a6;font-weight:600}
#${CARD_ID} .xl-day.is-last{background:linear-gradient(160deg,rgba(190,40,52,.35),rgba(120,20,30,.25));border-color:rgba(255,206,120,.55)}
#${CARD_ID} .xl-day.is-today{border-color:#ffd77a;background:rgba(255,215,122,.16);box-shadow:0 0 0 1px rgba(255,215,122,.4),inset 0 0 12px rgba(255,215,122,.18)}
#${CARD_ID} .xl-day.is-claimed{opacity:.5}
#${CARD_ID} .xl-day.is-claimed::after{content:"✓";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:20px;color:#ffe08a;text-shadow:0 1px 3px rgba(0,0,0,.6)}
#${CARD_ID} .xl-day.is-missed{opacity:.28}
#${CARD_ID} .xl-day.is-just{animation:xlPop .7s ease-out}
@keyframes xlPop{0%{transform:scale(1)}35%{transform:scale(1.16)}100%{transform:scale(1)}}
#${CARD_ID} .xl-foot{position:relative;z-index:1;margin-top:9px;font-size:9.5px;line-height:1.6;color:#c9d6c8}
#${CARD_ID} .xl-stamp{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.6);opacity:0;pointer-events:none;z-index:3;
  padding:10px 18px;border:2px solid #ffd77a;background:rgba(20,40,28,.92);color:#ffe7a6;font-size:16px;letter-spacing:.1em;white-space:nowrap;transition:transform .3s,opacity .3s}
#${CARD_ID} .xl-stamp.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
#${CARD_ID} .xl-day.is-present{background:linear-gradient(160deg,rgba(214,52,66,.55),rgba(120,20,30,.45));border-color:#ffd77a;box-shadow:0 0 10px rgba(255,215,122,.35)}
#${CARD_ID} .xl-gift{position:relative;width:22px;height:20px;margin-top:2px}
#${CARD_ID} .xl-gift::before{content:"";position:absolute;left:1px;right:1px;bottom:0;height:14px;border-radius:2px;
  background:linear-gradient(90deg,transparent 42%,#ffe08a 42% 58%,transparent 58%),linear-gradient(160deg,#e24a5a,#a51d2e);box-shadow:0 1px 2px rgba(0,0,0,.4)}
#${CARD_ID} .xl-gift::after{content:"";position:absolute;left:0;right:0;top:2px;height:5px;border-radius:2px;background:linear-gradient(90deg,#c0283a 42%,#ffe08a 42% 58%,#c0283a 58%)}
#${CARD_ID} .xl-gift i{position:absolute;left:50%;top:-3px;width:12px;height:6px;margin-left:-6px;border:2px solid #ffe08a;border-radius:50% 50% 0 0;border-bottom:0;box-sizing:border-box}
#${CARD_ID} .xl-day.is-present b{font-size:12px;color:#fff3c8}
#${CARD_ID} .xl-day.is-present b.tk{font-family:"Noto Serif JP",serif;font-size:7.5px;letter-spacing:0;line-height:1.1;text-align:center}
#${CARD_ID} .xl-day.is-present:not(.is-claimed) .xl-gift{animation:xlGift 1.6s ease-in-out infinite}
@keyframes xlGift{0%,100%{transform:rotate(0)}10%{transform:rotate(-8deg)}20%{transform:rotate(7deg)}30%{transform:rotate(0)}}
#${CARD_ID} .xl-day.is-present.is-claimed{opacity:1}
#${CARD_ID} .xl-day.is-present.is-claimed::after{content:none}
#${CARD_ID} .xl-treasure{margin-top:8px;width:100%;min-height:40px;border:1px solid #ffd77a;background:linear-gradient(180deg,#e04656,#a51d2e);color:#fff3d6;font:inherit;font-size:13px;font-weight:700;letter-spacing:.08em;box-shadow:0 4px 12px rgba(165,29,46,.4)}
#${CARD_ID} .xl-retry{margin-top:8px;width:100%;min-height:34px;border:1px solid rgba(255,215,122,.6);background:rgba(255,215,122,.12);color:#ffe7a6;font-size:12px}
`;
    document.head.appendChild(st);
  }

  function cardHtml(){
    const today = jstToday(), list = dates();
    let cells = '';
    list.forEach((d, i) => {
      const cls = ['xl-day'];
      const claimed = state.claimed.has(d);
      if(claimed) cls.push('is-claimed');
      else if(d < today) cls.push('is-missed');
      if(d === today) cls.push('is-today');
      if(i === list.length - 1) cls.push('is-last');
      if(state.justClaimed === d) cls.push('is-just');
      const md = Number(d.slice(5,7)) + '/' + Number(d.slice(8,10));
      if(d === PRESENT_DAY){
        // build2433：受け取るまで「？」のプレゼント箱。受け取るとトレジャー挑戦権
        cls.push('is-present');
        cells += `<div class="${cls.join(' ')}"><em>${md}</em><span class="xl-gift"><i></i></span>${claimed ? '<b class="tk">トレジャー<br>挑戦権</b>' : '<b>？</b>'}</div>`;
        return;
      }
      cells += `<div class="${cls.join(' ')}"><em>${md}</em><img src="images/icon_gem.webp" alt="結晶"><b>×${GEM_PER_DAY}</b></div>`;
    });
    const unclaimed = inPeriod() && !state.claimed.has(today);
    const canTreasure = state.claimed.has(PRESENT_DAY) && today <= TREASURE_UNTIL;
    return `<div class="xl-head"><small>HOLY NIGHT BONUS</small><h3>🎄 聖夜のログインボーナス</h3>
      <p>12/7〜12/24 の毎日、結晶 ×${GEM_PER_DAY}。12/25 は……🎁？</p></div>
      <div class="xl-grid">${cells}</div>
      <div class="xl-foot">毎日 0:00（JST）に更新されます。受け取れなかった日の分は、あとからは受け取れません。</div>
      ${unclaimed && !state.claiming ? '<button type="button" class="xl-retry" data-xl-claim>受け取る</button>' : ''}
      ${canTreasure ? '<button type="button" class="xl-treasure" data-xl-treasure>🎁 クリスマス・トレジャーに挑戦する</button>' : ''}`;
  }

  function paint(){
    const card = document.getElementById(CARD_ID); if(!card) return;
    card.innerHTML = cardHtml();
    const b = card.querySelector('[data-xl-claim]'); if(b) b.onclick = () => claim();
    const tb = card.querySelector('[data-xl-treasure]');
    if(tb) tb.onclick = () => {
      // ボーナス画面・ポップアップを閉じてから開く
      try{ closeModal(); }catch(_){}
      try{ if(typeof window.closeBonusScreen === 'function') window.closeBonusScreen(); }catch(_){}
      if(typeof window.openXmasTreasureHunter === 'function') window.openXmasTreasureHunter();
    };
    state.justClaimed = '';
  }

  // ---------- ポップアップ ----------
  let modalOpen = null, shownToday = '';
  function closeModal(){
    const m = document.getElementById('xmas-login-modal'); if(!m) return;
    m.classList.remove('show'); setTimeout(() => m.remove(), 260);
    const r = modalOpen; modalOpen = null; if(r) r();
  }
  // 開く（未受取なら自動で受け取る）。閉じたら解決する Promise を返す
  async function openModal(){
    if(modalOpen) return;
    await fetchStatus(true);
    if(!state.available || !inPeriod()) return;
    ensureStyle();
    const m = document.createElement('div'); m.id = 'xmas-login-modal';
    m.innerHTML = `<div class="xl-wrap"><section id="${CARD_ID}" class="xmas-login-card"></section><button type="button" class="xl-close" data-xl-close>とじる</button></div>`;
    document.body.appendChild(m);
    requestAnimationFrame(() => m.classList.add('show'));
    m.addEventListener('click', e => { if(e.target.closest('[data-xl-close]') || e.target === m) closeModal(); });
    paint();
    const p = new Promise(res => { modalOpen = res; });
    if(!state.claimed.has(jstToday())){
      setTimeout(async () => {
        if(!document.getElementById('xmas-login-modal')) return;
        await claim(); stamp();
      }, 650);
    }
    return p;
  }
  // 今日まだ受け取っていなければ開く（1日1回だけ自動で出す）
  async function showIfNeeded(){
    const today = jstToday();
    if(shownToday === today || modalOpen) return false;
    if(!(await hasUnclaimed())) return false;
    shownToday = today;
    openModal();
    return true;
  }
  function stamp(){
    const card = document.getElementById(CARD_ID); if(!card || !state.claimed.has(jstToday())) return;
    const st = document.createElement('div'); st.className = 'xl-stamp'; st.textContent = jstToday() === PRESENT_DAY ? '🎁 トレジャー挑戦権 を受け取りました' : `結晶 ×${GEM_PER_DAY} 受け取りました`;
    card.appendChild(st); requestAnimationFrame(() => st.classList.add('show'));
    setTimeout(() => { st.classList.remove('show'); setTimeout(() => st.remove(), 320); }, 1500);
  }

  // ---------- ボーナス画面の2ページ目（横スワイプ） ----------
  // login_bonus.js の renderBonusPage がリストを描き直すたびに呼ばれる
  let autoMoved = '';
  async function mount(list, normalClaimedToday){
    if(!list || !inPeriod()) return;
    await fetchStatus();
    if(!state.available || !document.body.contains(list) || document.getElementById('xl-pager')) return;
    ensureStyle();
    const normal = Array.from(list.children);
    const wrap = document.createElement('div'); wrap.id = 'xl-pager-wrap';
    const pending = !state.claimed.has(jstToday());
    wrap.innerHTML = `<div id="xl-tabs"><button type="button" class="on" data-xl-page="0">ログインボーナス</button><button type="button" data-xl-page="1">🎄 聖夜のログボ${pending ? '<span class="dot"></span>' : ''}</button></div>
      <div id="xl-pager"><div class="xl-page" data-p="0"></div><div class="xl-page" data-p="1"><section id="${CARD_ID}" class="xmas-login-card"></section></div></div>
      <div id="xl-dots"><i class="on"></i><i></i></div>`;
    const page0 = wrap.querySelector('[data-p="0"]');
    normal.forEach(n => page0.appendChild(n));
    list.appendChild(wrap);
    paint();
    const pager = wrap.querySelector('#xl-pager');
    const setOn = i => {
      wrap.querySelectorAll('#xl-tabs button').forEach((b, k) => b.classList.toggle('on', k === i));
      wrap.querySelectorAll('#xl-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    };
    const go = (i, smooth) => { pager.scrollTo({ left: i * pager.clientWidth, behavior: smooth === false ? 'auto' : 'smooth' }); setOn(i); };
    pager.addEventListener('scroll', () => { setOn(Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth))); }, { passive:true });
    wrap.querySelector('#xl-tabs').addEventListener('click', e => { const b = e.target.closest('[data-xl-page]'); if(b) go(Number(b.dataset.xlPage)); });
    // 通常のボーナスを受け取ったあと、🎄が未受取なら🎄のページへ移って受け取る（1日1回）
    clearTimeout(autoTimer);
    if(normalClaimedToday && pending && autoMoved !== jstToday()){
      autoTimer = setTimeout(async () => {
        if(!document.body.contains(pager)) return;
        autoMoved = jstToday();
        go(1);
        await sleep(600);
        await claim(); stamp();
        const dot = wrap.querySelector('#xl-tabs .dot'); if(dot) dot.remove();
      }, 900);
    }
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let autoTimer = 0;
  // 互換：古い呼び出し
  function render(list){ return mount(list, false); }

  window.XmasLogin = Object.freeze({ PERIOD, GEM_PER_DAY, render, hasUnclaimed, claim, fetchStatus, inPeriod, open:openModal, showIfNeeded, mount });
})();
