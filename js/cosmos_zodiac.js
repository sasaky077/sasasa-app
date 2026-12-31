// =========================================================
// ZERAPHIA build2435 — 「星降ル夜」星図（12星座あつめ）
// ---------------------------------------------------------
// ・ホームのバナー「星降ル夜」→ この星図の画面 →「出撃する」でパーティ編成（ステージ shooting_test_cosmos）。
// ・挑む星座を12星座から選ぶ。クリアすると選んだ星座が手に入る（結晶 ×10、各1回）。星座ごとに戦い方が変わる（build2568）。
// ・12星座がそろうと：称号「星図の継承者」（title_system.js の stellar_heir）と、隠しステージ「黄道の門」が開く。
//   黄道の門（shooting_cosmos_gate）は星図の創造主の真の姿（HP1.5倍・図形と弾幕が速い・赤い図形が多い）。初回クリアで結晶 ×50。
// ・抽選・付与・記録はサーバー（cosmos_zodiac_gpt_prompt.txt）：
//     get_cosmos_status(p_user_id)                                   → { ok, stars:[id…], gate_open, gate_cleared }
//     begin_cosmos_run(p_user_id, p_mode 'normal'|'gate', p_party_ids, p_star 選んだ星座) → { ok, run_token }
//     finish_cosmos_run(p_user_id, p_run_token, p_win, p_elapsed_ms) → { ok, star, granted_gem, stars, completed, title_granted, gate_open, gate_first_clear, gate_gem }
//   サーバー未作成の間は、管理者だけ端末の中で試せる（記録は端末だけ・報酬なし）。
// ・戦闘は shooting_core.js（isCosmosStage）。そこから window.CosmosZodiac.beginRun / finishRun を呼ぶ。
// =========================================================
(function(){
  'use strict';

  const STAGE_NORMAL = 'shooting_test_cosmos';
  const STAGE_GATE = 'shooting_cosmos_gate';
  const ROOT_ID = 'cosmos-zodiac-root';
  const GEM_PER_STAR = 10, GATE_GEM = 50; // build2564: 黄道の門は 100→50
  const LOCAL_KEY = 'zeraphia_cosmos_zodiac_local_v1';
  // 12星座（線画は 0〜100 の枠の中の折れ線）
  const ZODIAC = Object.freeze([
    { id:'aries',       name:'おひつじ座', rule:'火の結界。水属性の攻撃だけが通る', sym:'♈\uFE0E', lines:[[[12,58],[42,40],[66,42],[86,58]]] },
    { id:'taurus',      name:'おうし座', rule:'図形が大きく、速い',   sym:'♉\uFE0E', lines:[[[10,22],[38,48],[52,54],[64,48],[90,18]],[[52,54],[50,74],[30,88]]] },
    { id:'gemini',      name:'ふたご座', rule:'図形が2つずつ飛んでくる',   sym:'♊\uFE0E', lines:[[[28,12],[30,40],[24,66],[18,90]],[[62,14],[64,42],[70,68],[78,90]],[[30,40],[64,42]]] },
    { id:'cancer',      name:'かに座', rule:'水の結界。木属性の攻撃だけが通る',     sym:'♋\uFE0E', lines:[[[50,20],[50,48],[22,78]],[[50,48],[80,76]]] },
    { id:'leo',         name:'しし座', rule:'咆哮で、積もった星が何度も跳ねる',     sym:'♌\uFE0E', lines:[[[78,22],[64,14],[52,22],[56,38],[44,56],[20,66],[30,84],[62,74],[44,56]]] },
    { id:'virgo',       name:'おとめ座', rule:'光の結界。闇属性の攻撃だけが通る',   sym:'♍\uFE0E', lines:[[[14,30],[34,40],[48,34],[60,50],[82,44]],[[60,50],[54,72],[70,88]],[[48,34],[40,16]]] },
    { id:'libra',       name:'てんびん座', rule:'画面が傾き、星が滑る。最後は逆さまに', sym:'♎\uFE0E', lines:[[[50,14],[22,44],[78,44],[50,14]],[[22,44],[18,74]],[[78,44],[84,76]]] },
    { id:'scorpio',     name:'さそり座', rule:'子蜘蛛が群がる。交代で振り払える',   sym:'♏\uFE0E', lines:[[[14,18],[24,28],[22,40],[34,52],[48,60],[60,74],[74,82],[86,72],[88,58]]] },
    { id:'sagittarius', name:'いて座', rule:'赤い流星は即死。赤い線から離れろ',     sym:'♐\uFE0E', lines:[[[20,60],[40,48],[58,54],[76,40],[60,30],[40,48]],[[58,54],[64,76],[44,84]],[[76,40],[90,26]]] },
    { id:'capricorn',   name:'やぎ座', rule:'木の結界。火属性の攻撃だけが通る',     sym:'♑\uFE0E', lines:[[[14,24],[40,36],[70,30],[88,40],[60,74],[30,64],[14,24]]] },
    { id:'aquarius',    name:'みずがめ座', rule:'空から弾の雨。すき間に入れ', sym:'♒\uFE0E', lines:[[[16,22],[36,34],[50,26],[66,40]],[[36,34],[44,58],[30,76],[50,88]],[[66,40],[84,62]]] },
    { id:'pisces',      name:'うお座', rule:'重力が弱く、星がよく跳ねる',     sym:'♓\uFE0E', lines:[[[12,20],[22,40],[38,62],[56,82],[72,64],[88,50]],[[56,82],[68,84],[80,74],[72,64]]] }
  ]);
  const BY_ID = {}; ZODIAC.forEach(z => { BY_ID[z.id] = z; });

  let status = { ok:false, stars:[], gate_open:false, gate_cleared:false, local:false };
  let run = null;          // { token, mode, local }
  // build2568: 挑む星座は12星座から自由に選ぶ（星図のマスをタップ）。クリアすると、選んだ星座が手に入る。
  //  選んでいない時は、まだ持っていない最初の星座。クリアしたら次の未獲得へ進む。
  const PICK_KEY = 'zeraphia_cosmos_pick_v1';
  let pickId = null;
  function tonight(){
    if(pickId === null){ try{ pickId = localStorage.getItem(PICK_KEY) || ''; }catch(_){ pickId = ''; } }
    if(BY_ID[pickId]) return BY_ID[pickId];
    const have = owned();
    return ZODIAC.find(z => !have.has(z.id)) || ZODIAC[0];
  }
  function setPick(id){
    pickId = BY_ID[id] ? id : '';
    try{ if(pickId) localStorage.setItem(PICK_KEY, pickId); else localStorage.removeItem(PICK_KEY); }catch(_){}
  }
  function getSign(){ return run && run.sign ? BY_ID[run.sign] : tonight(); }
  let lastResult = null;   // 戦闘から戻った時に見せる

  function sb(){ return window.zsSupabase || null; }
  function uid(){ return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); }
  function isAdmin(){
    if(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled()) return true;
    try{ return localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){ return false; }
  }
  function toast(m){ if(typeof window.showToast === 'function') window.showToast(m); }
  function parse(d){ if(typeof d === 'string'){ try{ return JSON.parse(d); }catch(_){ return null; } } return Array.isArray(d) ? (d[0] || null) : d; }
  function isMissingRpc(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === 'PGRST202' || code === '42883' || /Could not find the function|does not exist/i.test(msg);
  }
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  const owned = () => new Set((status.stars || []).filter(id => BY_ID[id]));

  // ---------- 端末だけの試し（管理者・サーバー未作成の間） ----------
  function loadLocal(){ try{ return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null') || { stars:[], gate_cleared:false }; }catch(_){ return { stars:[], gate_cleared:false }; } }
  function saveLocal(l){ try{ localStorage.setItem(LOCAL_KEY, JSON.stringify(l)); }catch(_){} }
  function localStatus(){ const l = loadLocal(); return { ok:true, stars:l.stars, gate_open:l.stars.length >= 12, gate_cleared:!!l.gate_cleared, local:true }; }

  // ---------- サーバー ----------
  async function rpc(fn, args){
    const client = sb();
    if(!client || typeof client.rpc !== 'function') throw new Error('no client');
    const res = await client.rpc(fn, args || {});
    if(res && res.error) throw res.error;
    return parse(res && res.data) || {};
  }
  async function fetchStatus(){
    try{
      const d = await rpc('get_cosmos_status', { p_user_id: uid() });
      if(d && d.ok !== false) status = { ok:true, stars:Array.isArray(d.stars) ? d.stars : [], gate_open:!!d.gate_open, gate_cleared:!!d.gate_cleared, local:false };
    }catch(err){
      if(isMissingRpc(err) || !sb()){ status = isAdmin() ? localStatus() : { ok:false, stars:[], gate_open:false, gate_cleared:false, local:false, missing:true }; }
      else console.warn('[cosmos] status failed', err && (err.message || err));
    }
    return status;
  }
  async function beginRun(opts){
    const mode = opts && opts.gate ? 'gate' : 'normal';
    run = null;
    if(mode === 'gate' && !status.gate_open){ toast('黄道の門は、12星座をそろえると開きます'); return null; }
    if(status.local){ run = { token:'', mode, local:true, sign:tonight().id }; toast('管理者の試し：星座は端末にだけ記録します（報酬なし）'); return { ok:true }; }
    try{
      const sign = tonight().id;
      const args = { p_user_id: uid(), p_mode: mode, p_party_ids: ((opts && opts.partyIds) || []).map(Number).filter(Boolean) };
      let d;
      try{ d = await rpc('begin_cosmos_run', Object.assign({ p_star: mode === 'normal' ? sign : null }, args)); }
      catch(err){ if(!isMissingRpc(err)) throw err; d = await rpc('begin_cosmos_run', args); } // サーバーが星座の指定にまだ対応していない間も遊べるように
      if(d.ok === false){ toast(d.message || '出撃を記録できませんでした'); return null; }
      const token = String(d.run_token || '').trim();
      if(!token) throw new Error('run token missing');
      run = { token, mode, local:false, sign };
      return { ok:true };
    }catch(err){
      console.warn('[cosmos] begin failed', err && (err.message || err));
      if(isAdmin()){ status = localStatus(); run = { token:'', mode, local:true, sign:tonight().id }; toast('管理者の試し：星座は端末にだけ記録します（報酬なし）'); return { ok:true }; }
      toast(isMissingRpc(err) ? '星降ル夜は準備中です' : '出撃を記録できませんでした。通信状態を確認してください。');
      return null;
    }
  }
  async function finishRun(o){
    const r = run; run = null;
    if(!r) return null;
    const win = !!(o && o.win), elapsedMs = Math.max(0, Math.round(Number(o && o.elapsedMs) || 0));
    let d;
    if(r.local){
      const l = loadLocal(), have = new Set(l.stars);
      d = { ok:true, star:null, granted_gem:0, completed:false, title_granted:false, gate_first_clear:false, gate_gem:0 };
      if(win && r.mode === 'normal'){
        const z = BY_ID[r.sign];
        if(z && !have.has(z.id)){ l.stars.push(z.id); d.star = z.id; d.completed = l.stars.length >= 12; d.title_granted = d.completed; }
      }else if(win && r.mode === 'gate' && !l.gate_cleared){ l.gate_cleared = true; d.gate_first_clear = true; }
      saveLocal(l); d.stars = l.stars; d.gate_open = l.stars.length >= 12; d.local = true;
    }else{
      for(let i = 0; i < 3; i++){
        try{ d = await rpc('finish_cosmos_run', { p_user_id: uid(), p_run_token: r.token, p_win: win, p_elapsed_ms: elapsedMs }); break; }
        catch(err){ console.warn('[cosmos] finish failed', err && (err.message || err)); if(i < 2) await new Promise(res => setTimeout(res, [800, 1800][i])); }
      }
      if(!d) return null;
    }
    if(d.ok === false){ toast(d.message || '記録できませんでした'); return d; }
    if(d.star) setPick(''); // 手に入れたら、次の未獲得の星座へ
    status = Object.assign({}, status, { stars:Array.isArray(d.stars) ? d.stars : status.stars, gate_open:!!d.gate_open || status.gate_open,
      gate_cleared: status.gate_cleared || !!d.gate_first_clear });
    if((Number(d.granted_gem) || 0) + (Number(d.gate_gem) || 0) > 0){ try{ if(typeof window.syncWalletFromServer === 'function') void window.syncWalletFromServer(true); }catch(_){} }
    if(d.title_granted && !d.local){ try{ if(window.ZeraphiaTitles && typeof window.ZeraphiaTitles.notifyAcquired === 'function') window.ZeraphiaTitles.notifyAcquired('stellar_heir', 1); }catch(_){} }
    lastResult = Object.assign({ mode:r.mode, win }, d);
    return lastResult;
  }
  // RESULT画面の1行（shooting_core.js が使う）
  function resultText(d){
    if(!d) return '';
    if(d.star && BY_ID[d.star]){ const z = BY_ID[d.star]; return `${z.sym} ${z.name}` + (Number(d.granted_gem) > 0 ? `（結晶 +${d.granted_gem}）` : ''); }
    if(d.gate_first_clear) return '黄道の門 初回クリア' + (Number(d.gate_gem) > 0 ? `（結晶 +${d.gate_gem}）` : '');
    if(d.mode === 'normal' && d.win && (d.stars || []).length >= 12) return '星図は完成しています';
    if(d.mode === 'normal' && d.win) return '獲得済みの星座です';
    return '―';
  }

  // ---------- 画面 ----------
  function svgOf(z, lit, cls){
    const pts = []; z.lines.forEach(l => l.forEach(p => pts.push(p)));
    const uniq = []; pts.forEach(p => { if(!uniq.some(q => q[0] === p[0] && q[1] === p[1])) uniq.push(p); });
    const lines = z.lines.map(l => `<polyline points="${l.map(p => p.join(',')).join(' ')}" />`).join('');
    const stars = uniq.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${lit ? (i % 3 === 0 ? 3.2 : 2.4) : 1.8}" />`).join('');
    return `<svg class="${cls || ''}" viewBox="0 0 100 100" aria-hidden="true"><g class="ln">${lines}</g><g class="st">${stars}</g></svg>`;
  }
  function ensureStyle(){
    if(document.getElementById('cosmos-zodiac-style-v2435')) return;
    const st = document.createElement('style'); st.id = 'cosmos-zodiac-style-v2435';
    st.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147482000;overflow-y:auto;-webkit-overflow-scrolling:touch;opacity:0;transition:opacity .25s;color:#e9ecf8;font-family:"Noto Serif JP",serif;
  background:linear-gradient(180deg,rgba(6,10,28,.55),rgba(6,8,22,.92)),url(images/cosmos_bg.webp) center/cover no-repeat #070a1c;-webkit-user-select:none;user-select:none}
#${ROOT_ID}.show{opacity:1}
#${ROOT_ID} .cz-in{max-width:520px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 18px) 14px calc(env(safe-area-inset-bottom,0px) + 120px)}
#${ROOT_ID} .cz-close{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);right:10px;z-index:3;width:42px;height:42px;border:0;padding:0;background:url(images/button_close.webp) center/contain no-repeat}
#${ROOT_ID} .cz-head{text-align:center;margin:6px 0 14px}
#${ROOT_ID} .cz-head small{display:block;font:400 10px/1 "Cinzel",serif;letter-spacing:.34em;color:#b9c4ff}
#${ROOT_ID} .cz-head h2{margin:8px 0 4px;font-size:26px;letter-spacing:.24em;font-weight:600;color:#fff;text-shadow:0 0 16px rgba(170,190,255,.55)}
#${ROOT_ID} .cz-head p{margin:0;font-size:12px;color:#c8cfee;letter-spacing:.06em}
#${ROOT_ID} .cz-count{display:flex;align-items:baseline;justify-content:center;gap:6px;margin:10px 0 2px;font-family:"Cinzel",serif}
#${ROOT_ID} .cz-count b{font-size:34px;color:#ffe9a8;text-shadow:0 0 12px rgba(255,220,140,.6);font-weight:600}
#${ROOT_ID} .cz-count span{font-size:16px;color:#aab3d8}
#${ROOT_ID} .cz-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0 14px}
#${ROOT_ID} .cz-cell{position:relative;aspect-ratio:1/1.18;border:1px solid rgba(170,185,255,.22);background:rgba(10,16,40,.55);display:flex;flex-direction:column;align-items:center;padding:6px 4px 5px}
#${ROOT_ID} .cz-cell svg{width:100%;flex:1;min-height:0}
#${ROOT_ID} .cz-cell .ln polyline{fill:none;stroke:rgba(170,185,255,.18);stroke-width:1.3;stroke-dasharray:2 3;stroke-linecap:round;stroke-linejoin:round}
#${ROOT_ID} .cz-cell .st circle{fill:rgba(200,210,255,.35)}
#${ROOT_ID} .cz-cell em{font-style:normal;font-size:9.5px;letter-spacing:.04em;color:#b4bcdf;white-space:nowrap}
#${ROOT_ID} .cz-cell i{position:absolute;left:5px;top:3px;font-style:normal;font-size:11px;color:rgba(170,185,255,.35)}
#${ROOT_ID} .cz-cell.on{border-color:rgba(255,220,140,.7);background:radial-gradient(circle at 50% 40%,rgba(120,140,255,.22),rgba(10,16,40,.6) 70%);box-shadow:0 0 14px rgba(140,160,255,.3),inset 0 0 12px rgba(255,220,140,.12)}
#${ROOT_ID} .cz-cell.on .ln polyline{stroke:#ffe3a0;stroke-width:1.6;stroke-dasharray:none;filter:drop-shadow(0 0 2px rgba(255,220,140,.9))}
#${ROOT_ID} .cz-cell.on .st circle{fill:#fff;filter:drop-shadow(0 0 3px #fff)}
#${ROOT_ID} .cz-cell.on em{color:#ffe9a8}
#${ROOT_ID} .cz-cell.on i{color:#ffe9a8}
#${ROOT_ID} .cz-tonight{display:flex;align-items:center;gap:14px;border:1px solid rgba(255,220,140,.6);background:rgba(10,16,40,.7);padding:12px 14px;margin:12px 0 0}
#${ROOT_ID} .cz-tonight svg{flex:0 0 72px;width:72px;height:72px;overflow:visible}
#${ROOT_ID} .cz-tonight .ln polyline{fill:none;stroke:#ffe3a0;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#${ROOT_ID} .cz-tonight .st circle{fill:#fff}
#${ROOT_ID} .cz-tonight small{display:block;font-size:11px;color:#b9c4ff;margin-bottom:4px}
#${ROOT_ID} .cz-tonight b{display:block;font-size:18px;letter-spacing:.08em;color:#ffe9a8;font-weight:600}
#${ROOT_ID} .cz-tonight p{margin:4px 0 0;font-size:13px;line-height:1.6;color:#e9ecf8}
#${ROOT_ID} button.cz-cell{font:inherit;color:inherit;margin:0;min-width:0;-webkit-appearance:none;appearance:none;border-radius:0;touch-action:manipulation}
#${ROOT_ID} .cz-cell.sel{outline:2px solid #ffe3a0;outline-offset:1px;background:rgba(60,72,140,.75)}
#${ROOT_ID} .cz-cell.sel em{color:#ffe9a8}
#${ROOT_ID} .cz-hint{margin:12px 0 -4px;text-align:center;font-size:12px;color:#c8cfee}
#${ROOT_ID} .cz-card{border:1px solid rgba(170,185,255,.25);background:rgba(10,16,40,.6);padding:12px 14px;margin-bottom:10px;font-size:12px;line-height:1.75;color:#d6dbf3}
#${ROOT_ID} .cz-card small{display:block;font:400 9px/1 "Cinzel",serif;letter-spacing:.3em;color:#aab3d8;margin-bottom:8px}
#${ROOT_ID} .cz-card b{color:#ffe9a8;font-weight:600}
#${ROOT_ID} .cz-card ul{margin:0;padding:0;list-style:none}
#${ROOT_ID} .cz-card li{padding:3px 0}
#${ROOT_ID} .cz-foot{position:fixed;left:0;right:0;bottom:0;padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 12px);background:linear-gradient(180deg,rgba(6,8,22,0),rgba(6,8,22,.95) 30%)}
#${ROOT_ID} .cz-foot .row{display:flex;gap:8px;max-width:492px;margin:0 auto}
#${ROOT_ID} .cz-go{flex:1.4;height:54px;border:1px solid #fff;background:linear-gradient(180deg,#f4f6ff,#c9d0f0);color:#141a3a;font:inherit;font-size:17px;letter-spacing:.3em;box-shadow:0 0 18px rgba(170,190,255,.45)}
#${ROOT_ID} .cz-gate{flex:1;height:54px;border:1px solid rgba(255,220,140,.8);background:linear-gradient(180deg,#3a2a10,#1d150a);color:#ffe3a0;font:inherit;font-size:14px;letter-spacing:.12em;box-shadow:0 0 14px rgba(255,210,120,.35)}
#${ROOT_ID} .cz-gate[disabled]{border-color:rgba(170,185,255,.25);background:rgba(10,16,40,.7);color:#6d769c;box-shadow:none;font-size:11px;letter-spacing:.02em}
#${ROOT_ID} .cz-note{text-align:center;font-size:10.5px;color:#9aa3c8;margin-top:6px}
#${ROOT_ID} .cz-reveal{position:fixed;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle,rgba(30,40,90,.97),rgba(4,6,18,.99) 70%);opacity:0;transition:opacity .35s;pointer-events:auto}
#${ROOT_ID} .cz-reveal.show{opacity:1}
#${ROOT_ID} .cz-reveal svg{width:min(62vw,280px);height:auto;overflow:visible}
#${ROOT_ID} .cz-reveal .ln polyline{fill:none;stroke:#ffe3a0;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px rgba(255,220,140,.9));stroke-dasharray:400;stroke-dashoffset:400;animation:czDraw 1.6s ease-out .5s forwards}
#${ROOT_ID} .cz-reveal .st circle{fill:#fff;opacity:0;filter:drop-shadow(0 0 4px #fff);animation:czStar .5s ease-out forwards}
@keyframes czDraw{to{stroke-dashoffset:0}}
@keyframes czStar{0%{opacity:0;transform:scale(.2)}60%{opacity:1;transform:scale(1.6)}100%{opacity:1;transform:scale(1)}}
#${ROOT_ID} .cz-reveal .ttl{margin-top:18px;text-align:center;opacity:0;animation:czUp .5s ease-out 1.8s forwards}
#${ROOT_ID} .cz-reveal .ttl small{display:block;font:400 10px/1 "Cinzel",serif;letter-spacing:.34em;color:#b9c4ff;margin-bottom:8px}
#${ROOT_ID} .cz-reveal .ttl b{display:block;font-size:26px;letter-spacing:.16em;color:#fff;text-shadow:0 0 16px rgba(170,190,255,.7)}
#${ROOT_ID} .cz-reveal .ttl span{display:block;margin-top:8px;font-size:13px;color:#ffe9a8}
#${ROOT_ID} .cz-reveal .tap{position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 40px);font-size:11px;color:#8e98c4;letter-spacing:.2em;opacity:0;animation:czUp .4s ease-out 2.4s forwards}
@keyframes czUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
`;
    document.head.appendChild(st);
  }
  function render(root){
    const have = owned(), n = have.size, done = n >= 12;
    const tn = tonight();
    const cells = ZODIAC.map(z => `<button type="button" data-pick="${z.id}" aria-pressed="${z.id === tn.id}" class="cz-cell${have.has(z.id) ? ' on' : ''}${z.id === tn.id ? ' sel' : ''}"><i>${z.sym}</i>${svgOf(z, have.has(z.id))}<em>${esc(z.name)}</em></button>`).join('');
    const gateLabel = status.gate_open ? (status.gate_cleared ? '黄道の門（クリア済み）' : '黄道の門') : '🔒 12星座で開く';
    const note = status.missing ? '準備中です' : status.local ? '管理者の試し（端末だけ・報酬なし）' : (done ? '星図は完成した。黄道の門へ' : '選んだ星座：' + tn.name);
    root.innerHTML = `<button type="button" class="cz-close" aria-label="閉じる" data-close></button>
      <div class="cz-in">
        <div class="cz-head"><small>STAR CHART</small><h2>星降ル夜</h2><p>描かれた星は、落ちて積もる。</p>
          <div class="cz-count"><b>${n}</b><span>/ 12</span></div></div>
        <section class="cz-tonight">${svgOf(tn, true)}<div><small>${have.has(tn.id) ? '選択中（獲得済み・報酬なし）' : `選択中・クリアで結晶 ×${GEM_PER_STAR}`}</small><b>${tn.sym} ${esc(tn.name)}</b><p>${esc(tn.rule)}</p></div></section>
        <p class="cz-hint">挑む星座をタップして選べます</p>
        <div class="cz-grid">${cells}</div>
        <section class="cz-card"><small>REWARD</small><ul>
          <li>12星座から、好きな順番で挑める。クリアすると<b>選んだ星座</b>が手に入る</li>
          <li>星座ごとに、戦い方がひとつ変わる</li>
          <li>星座ひとつにつき <b>結晶 ×${GEM_PER_STAR}</b></li>
          <li>12星座がそろうと、称号「<b>星図の継承者</b>」と、隠しステージ「<b>黄道の門</b>」</li>
          <li>黄道の門の初回クリアで <b>結晶 ×${GATE_GEM}</b></li>
        </ul></section>
        <section class="cz-card"><small>BATTLE</small><ul>
          <li>貫通しない弾は、<b>図形と斜めの棒で止まる</b></li>
          <li>貫通弾・LASER・RAY・BOOMERANGは抜ける</li>
        </ul></section>
      </div>
      <div class="cz-foot"><div class="row"><button type="button" class="cz-go" data-go${status.ok || isAdmin() ? '' : ' disabled'}>出撃する</button>
        <button type="button" class="cz-gate" data-gate${status.gate_open ? '' : ' disabled'}>${gateLabel}</button></div>
        <div class="cz-note">${esc(note)}</div></div>`;
  }
  function reveal(root, d){
    return new Promise(res => {
      if(!d) return res();
      let html = '';
      if(d.star && BY_ID[d.star]){
        const z = BY_ID[d.star];
        const svg = svgOf(z, true);
        html = `${svg}<div class="ttl"><small>NEW CONSTELLATION</small><b>${z.sym} ${esc(z.name)}</b><span>${Number(d.granted_gem) > 0 ? `結晶 ×${d.granted_gem}` : ''}${d.completed ? '<br>12星座がそろった……星図が完成した！<br>称号「星図の継承者」／黄道の門が開いた' : ''}</span></div><div class="tap">TAP</div>`;
      }else if(d.gate_first_clear){
        html = `<div class="ttl" style="animation-delay:.2s"><small>ZODIAC GATE</small><b>黄道の門 制覇</b><span>${Number(d.gate_gem) > 0 ? `結晶 ×${d.gate_gem}` : ''}</span></div><div class="tap" style="animation-delay:.8s">TAP</div>`;
      }else return res();
      const el = document.createElement('div'); el.className = 'cz-reveal'; el.innerHTML = html;
      el.querySelectorAll('.st circle').forEach((c, i) => { c.style.animationDelay = (0.15 + i * 0.12) + 's'; c.style.transformOrigin = c.getAttribute('cx') + 'px ' + c.getAttribute('cy') + 'px'; });
      root.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      const done = () => { el.classList.remove('show'); setTimeout(() => { el.remove(); res(); }, 360); };
      setTimeout(() => el.addEventListener('click', done, { once:true }), 900);
    });
  }
  function close(){
    const root = document.getElementById(ROOT_ID); if(!root) return;
    root.classList.remove('show'); setTimeout(() => root.remove(), 250);
  }
  function startBattle(gate){
    if(typeof window.openShootingEvent !== 'function'){ toast('戦闘の準備ができていません。少し待ってからもう一度お試しください'); return; }
    if(gate && !status.gate_open){ toast('黄道の門は、12星座をそろえると開きます'); return; }
    window.__shootingReturnContext = { type:'cosmosZodiac' };
    try{ window.openShootingEvent({ stageId: gate ? STAGE_GATE : STAGE_NORMAL }); }
    catch(err){ console.warn('[cosmos] open battle failed', err); window.__shootingReturnContext = null; return; }
    setTimeout(close, 120);
  }
  async function open(opts){
    const o = (opts && typeof opts === 'object' && !opts.img) ? opts : {};
    ensureStyle();
    let root = document.getElementById(ROOT_ID);
    if(!root){
      root = document.createElement('div'); root.id = ROOT_ID; document.body.appendChild(root);
      root.addEventListener('click', e => {
        if(e.target.closest('.cz-reveal')) return;
        if(e.target.closest('[data-close]')) close();
        else if(e.target.closest('[data-pick]')){ const y = root.scrollTop; setPick(e.target.closest('[data-pick]').dataset.pick); render(root); root.scrollTop = y; }
        else if(e.target.closest('[data-go]')) startBattle(false);
        else if(e.target.closest('[data-gate]')) startBattle(true);
      });
    }
    render(root);
    requestAnimationFrame(() => root.classList.add('show'));
    if(o.afterBattle && lastResult){ const r = lastResult; lastResult = null; setTimeout(() => reveal(root, r), 250); }
    await fetchStatus();
    if(root.isConnected && !root.querySelector('.cz-reveal')) render(root);
    else if(root.isConnected){ const obs = setInterval(() => { if(!root.isConnected){ clearInterval(obs); return; } if(!root.querySelector('.cz-reveal')){ clearInterval(obs); render(root); } }, 300); }
  }

  window.openCosmosZodiac = open;
  window.CosmosZodiac = Object.freeze({ ZODIAC, BY_ID, getSign, STAGE_NORMAL, STAGE_GATE, GEM_PER_STAR, GATE_GEM, open, beginRun, finishRun, fetchStatus, resultText, getStatus: () => status });
})();
