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
  function svgOf(z, lit){
    const pts = []; z.lines.forEach(l => l.forEach(p => pts.push(p)));
    const uniq = []; pts.forEach(p => { if(!uniq.some(q => q[0] === p[0] && q[1] === p[1])) uniq.push(p); });
    const lines = z.lines.map(l => `<polyline points="${l.map(p => p.join(',')).join(' ')}" />`).join('');
    const stars = uniq.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${lit ? (i % 3 === 0 ? 3.2 : 2.5) : 2.3}" />`).join('');
    return `<svg class="zz${lit ? ' lit' : ''}" viewBox="0 0 100 100" aria-hidden="true"><circle class="ring" cx="50" cy="50" r="47"/><g class="ln">${lines}</g><g class="st">${stars}</g></svg>`;
  }
  // build2588: 枠は四隅を内側へ丸く切り欠いた形。画像は使わず、SVGを border-image の9分割で伸ばす
  function frame(line, inner, fill){
    const d = 'M11,1H49A8,8 0 0 0 59,11V49A8,8 0 0 0 49,59H11A8,8 0 0 0 1,49V11A8,8 0 0 0 11,1Z';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><path d="${d}" fill="${fill}" stroke="${line}" stroke-width="1.2"/>` +
      `<path d="M13.5,4H46.5A10,10 0 0 0 56,13.5V46.5A10,10 0 0 0 46.5,56H13.5A10,10 0 0 0 4,46.5V13.5A10,10 0 0 0 13.5,4Z" stroke="${inner}" stroke-width=".8" fill="none"/>` +
      `<path d="M7.5,5.6L9.4,7.5L7.5,9.4L5.6,7.5ZM52.5,5.6L54.4,7.5L52.5,9.4L50.6,7.5ZM7.5,50.6L9.4,52.5L7.5,54.4L5.6,52.5ZM52.5,50.6L54.4,52.5L52.5,54.4L50.6,52.5Z" fill="${line}"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  const STAR = 'M10 0L11.5 8.5L20 10L11.5 11.5L10 20L8.5 11.5L0 10L8.5 8.5Z';
  const star = cls => `<svg class="cz-star ${cls || ''}" viewBox="0 0 20 20" aria-hidden="true"><path d="${STAR}"/></svg>`;
  const side = txt => `<div class="cz-side">${star()}<span>${txt}</span>${star()}</div>`;
  const ICON = {
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#f3d48a" stroke-width="2"/><rect x="4.5" y="10.5" width="15" height="11" rx="1.6" fill="#e9c069"/><circle cx="12" cy="15" r="1.7" fill="#3a2a10"/><path d="M12 15.5v3" stroke="#3a2a10" stroke-width="1.6"/></svg>',
    laurel: '<svg viewBox="0 0 48 40" aria-hidden="true"><g fill="#e9c98a">' + [0,1,2,3,4,5].map(i => {
      const a = (250 - i * 24) * Math.PI / 180, x = 24 + 16 * Math.cos(a), y = 20 - 16 * Math.sin(a), t = 90 - (250 - i * 24) + 62;
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="1.9" ry="4.4" transform="rotate(${t} ${x.toFixed(1)} ${y.toFixed(1)})"/><ellipse cx="${(48 - x).toFixed(1)}" cy="${y.toFixed(1)}" rx="1.9" ry="4.4" transform="rotate(${-t} ${(48 - x).toFixed(1)} ${y.toFixed(1)})"/>`; }).join('') +
      '</g><g transform="translate(15 9) scale(.9)"><path d="' + STAR + '" fill="#fff2cc"/></g></svg>'
  };
  // 見出しの後ろの天球儀（目盛りつきの輪）
  const SKY = '<svg class="cz-sky" viewBox="0 0 390 330" preserveAspectRatio="xMidYMin meet" aria-hidden="true"><g fill="none" stroke="#d9c79a"><circle cx="195" cy="190" r="184" stroke-opacity=".34" stroke-width=".8"/><circle cx="195" cy="190" r="178" stroke-opacity=".3" stroke-width="5" stroke-dasharray=".8 4.4"/><circle cx="195" cy="190" r="162" stroke-opacity=".26" stroke-width=".7"/></g>' +
    [[[8,60],[20,37],[40,50],[62,82]],[[40,138],[62,130],[88,142],[108,122]],[[292,140],[308,118],[328,126],[338,96]],[[356,138],[372,130],[386,110]]].map(l => `<polyline points="${l.map(q => q.join(',')).join(' ')}" fill="none" stroke="#e8cf9a" stroke-opacity=".5" stroke-width=".7"/>` + l.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="1.5" fill="#fff3d0"/>`).join('')).join('') + '</svg>';
  function ensureStyle(){
    if(document.getElementById('cosmos-zodiac-style-v2435')) return;
    const st = document.createElement('style'); st.id = 'cosmos-zodiac-style-v2435';
    const NAVY = 'rgba(11,17,48,.82)';
    st.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;overflow:hidden;opacity:0;transition:opacity .25s;color:#eef0fb;font-family:"Noto Serif JP",serif;
  background:#070b22;-webkit-user-select:none;user-select:none}
#${ROOT_ID}::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(ellipse 46% 17% at 20% 7%,rgba(92,104,226,.5),transparent),radial-gradient(ellipse 34% 13% at 96% 12%,rgba(140,84,214,.5),transparent),radial-gradient(ellipse 40% 12% at 72% 25%,rgba(74,88,206,.45),transparent),radial-gradient(ellipse 60% 14% at 10% 100%,rgba(116,70,190,.4),transparent),linear-gradient(180deg,rgba(7,11,34,.42) 0,rgba(7,11,34,.66) 34%,rgba(6,10,32,.88) 62%,rgba(6,9,30,.7)),url(images/cosmos_bg.webp) center top/cover no-repeat}
#${ROOT_ID}.show{opacity:1}
#${ROOT_ID} button{font:inherit;color:inherit;margin:0;min-width:0;border-radius:0;-webkit-appearance:none;appearance:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#${ROOT_ID} .cz-star{flex:none;width:13px;height:13px;fill:#ffeab8;filter:drop-shadow(0 0 3px rgba(255,214,130,.9))}
#${ROOT_ID} .cz-sky{position:absolute;left:0;right:0;top:0;width:100%;height:auto;pointer-events:none;-webkit-mask-image:linear-gradient(180deg,#000 45%,transparent 78%);mask-image:linear-gradient(180deg,#000 45%,transparent 78%)}
#${ROOT_ID} .cz-in{position:relative;flex:none;box-sizing:border-box;width:100%;max-width:480px;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 12px) 10px 0}
#${ROOT_ID} .cz-list{position:relative;flex:1 1 0;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;box-sizing:border-box;width:100%;max-width:480px;margin:0 auto;padding:4px 10px 18px;scrollbar-width:none}
#${ROOT_ID} .cz-list::-webkit-scrollbar{display:none}
#${ROOT_ID} .cz-close{position:fixed;top:calc(env(safe-area-inset-top,0px) + 9px);right:max(9px,calc(50% - 232px));z-index:4;width:40px;height:40px;border:0;padding:0;background:url(images/button_close.webp) center/contain no-repeat}
#${ROOT_ID} .cz-side{display:flex;align-items:center;justify-content:center;gap:9px}
#${ROOT_ID} .cz-side::before,#${ROOT_ID} .cz-side::after{content:"";flex:0 1 46px;height:1px;background:linear-gradient(90deg,transparent,#d9bd80)}
#${ROOT_ID} .cz-side::after{transform:scaleX(-1)}
#${ROOT_ID} .cz-side > .cz-star{margin:0 -7px}
#${ROOT_ID} .cz-side > span{padding:0 7px}

#${ROOT_ID} .cz-head{position:relative;text-align:center}
#${ROOT_ID} .cz-head .cz-star.top{display:block;width:17px;height:17px;margin:0 auto 5px}
#${ROOT_ID} .cz-head small{display:flex;align-items:center;justify-content:center;gap:10px;font:400 12px/1 "Cinzel",serif;letter-spacing:.26em;color:#efe3c4}
#${ROOT_ID} .cz-head small::before,#${ROOT_ID} .cz-head small::after{content:"";width:26px;height:1px;background:#b79f6c}
#${ROOT_ID} .cz-head h2{margin:9px 0 5px;padding-left:.14em;font-size:33px;line-height:1.2;letter-spacing:.14em;font-weight:600;color:#fff;text-shadow:0 0 18px rgba(190,205,255,.55)}
#${ROOT_ID} .cz-head p{margin:0;font-size:13px;letter-spacing:.1em;color:#eceefa}
#${ROOT_ID} .cz-rule{display:flex;align-items:center;justify-content:center;margin:6px 0 1px}
#${ROOT_ID} .cz-rule::before,#${ROOT_ID} .cz-rule::after{content:"";width:50px;height:1px;background:linear-gradient(90deg,transparent,#d9bd80)}
#${ROOT_ID} .cz-rule::after{transform:scaleX(-1)}
#${ROOT_ID} .cz-count{display:flex;align-items:baseline;justify-content:center;gap:7px;margin:0 0 7px;font-family:"Cinzel",serif}
#${ROOT_ID} .cz-count b{font-size:33px;line-height:1.1;color:#ffe6a4;text-shadow:0 0 12px rgba(255,214,130,.6);font-weight:600}
#${ROOT_ID} .cz-count span{font-size:20px;color:#cfd4ec}

#${ROOT_ID} .cz-tonight{position:relative;display:flex;align-items:center;gap:13px;box-sizing:border-box;min-height:98px;padding:0 12px 0 16px;border:16px solid transparent;border-width:9px 4px;border-image:${frame('#d8bd84','rgba(216,189,132,.5)',NAVY)} 16 fill/15px stretch}
#${ROOT_ID} .cz-tonight > svg{flex:0 0 82px;width:82px;height:82px;overflow:visible}
#${ROOT_ID} .cz-pill{display:flex;align-items:center;gap:7px;margin-bottom:5px}
#${ROOT_ID} .cz-pill span{padding:4px 15px;border:1px solid rgba(180,190,235,.55);border-radius:99px;background:rgba(40,52,110,.45);font-size:12px;line-height:1.25;color:#e3e7fa;white-space:nowrap}
#${ROOT_ID} .cz-pill .cz-star{width:10px;height:10px}
#${ROOT_ID} .cz-tonight b{display:block;font-size:21px;line-height:1.3;letter-spacing:.06em;color:#ffe3a0;font-weight:600;text-shadow:0 0 10px rgba(255,214,130,.35)}
#${ROOT_ID} .cz-tonight p{margin:3px 0 0;font-size:13px;line-height:1.5;color:#f2f3fc}
#${ROOT_ID} .cz-hint{margin:10px 0 9px;font-size:13px;letter-spacing:.06em;color:#eceefa}

#${ROOT_ID} .ring{fill:none;stroke:#aab6f0;stroke-opacity:.34;stroke-width:.7;stroke-dasharray:.7 2.1}
#${ROOT_ID} .ln polyline{fill:none;stroke:#e6e9fa;stroke-opacity:.85;stroke-width:1.1;stroke-dasharray:2.6 2.2;stroke-linejoin:round}
#${ROOT_ID} .st circle{fill:#fff}
#${ROOT_ID} .lit .ln polyline{stroke:#ffe09a;stroke-opacity:1;stroke-width:1.9;stroke-dasharray:none;stroke-linecap:round}
#${ROOT_ID} .cz-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px 6px}
#${ROOT_ID} .cz-cell{position:relative;box-sizing:border-box;height:102px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding:0;background:none;border:8px solid transparent;border-width:5px 4px 6px;border-image:${frame('rgba(214,200,168,.72)','rgba(170,182,235,.28)',NAVY)} 16 fill/12px stretch}
#${ROOT_ID} .cz-cell svg.zz{width:100%;flex:1;min-height:0;margin-top:7px;overflow:visible}
#${ROOT_ID} .cz-cell em{position:relative;font-style:normal;font-size:12px;line-height:1.3;letter-spacing:.02em;color:#f2f3fc;white-space:nowrap;text-shadow:0 0 4px #0b1130,0 0 4px #0b1130}
#${ROOT_ID} .cz-cell i{position:absolute;left:4px;top:0;font-style:normal;font-size:14px;line-height:1;color:#efe0b8}
#${ROOT_ID} .cz-cell .ck{position:absolute;right:4px;top:1px;width:16px;height:16px;fill:none;stroke:#ffe9b8;stroke-width:1.7}
#${ROOT_ID} .cz-cell.on{border-image-source:${frame('#e0bd74','rgba(224,189,116,.45)','rgba(38,33,52,.85)')}}
#${ROOT_ID} .cz-cell.on em{color:#ffe3a0}
#${ROOT_ID} .cz-cell.sel{z-index:1;border-image-source:${frame('#ffe6a8','#ffd98a','rgba(47,42,66,.94)')};filter:drop-shadow(0 0 4px rgba(255,214,130,.9)) drop-shadow(0 0 9px rgba(255,200,110,.45))}
#${ROOT_ID} .cz-cell.sel em{color:#fff0c8}
#${ROOT_ID} .cz-cell:active{opacity:.75}

#${ROOT_ID} .cz-card{position:relative;margin-top:20px;padding:10px 11px 3px;border:16px solid transparent;border-width:6px 4px;border-image:${frame('rgba(216,189,132,.85)','rgba(216,189,132,.35)',NAVY)} 16 fill/15px stretch;font-size:13px;line-height:1.45}
#${ROOT_ID} .cz-card > .cz-side{position:absolute;left:0;right:0;top:-22px;font:400 13px/1 "Cinzel",serif;letter-spacing:.2em;color:#f0e6cc;text-shadow:0 0 5px #0b1130,0 0 5px #0b1130,0 0 5px #0b1130}
#${ROOT_ID} .cz-card b{color:#ffe09a;font-weight:600}
#${ROOT_ID} .cz-card ul{margin:0;padding:0;list-style:none}
#${ROOT_ID} .cz-card li{display:flex;align-items:center;gap:10px;min-height:33px;padding:1px 0}
#${ROOT_ID} .cz-card li + li{border-top:1px solid rgba(180,190,235,.22)}
#${ROOT_ID} .cz-card .ic{flex:0 0 32px;height:27px;display:flex;align-items:center;justify-content:center}
#${ROOT_ID} .cz-card .ic img{height:26px;width:auto}
#${ROOT_ID} .cz-card .ic svg{height:26px;width:31px}
#${ROOT_ID} .cz-card .tx{white-space:nowrap;letter-spacing:-.01em;flex:1;min-width:0;padding-left:11px;border-left:1px solid rgba(217,189,128,.55)}
#${ROOT_ID} .cz-card.tip{margin-top:24px;padding-bottom:7px;color:#e3e7fa}
#${ROOT_ID} .cz-card.tip p{margin:3px 0;font-size:12.5px;line-height:1.6}

#${ROOT_ID} .cz-foot{position:relative;flex:none;z-index:3;padding:12px 10px calc(env(safe-area-inset-bottom,0px) + 10px);border-top:1px solid rgba(216,189,132,.35);background:#070a20}
#${ROOT_ID} .cz-foot .row{display:flex;align-items:center;gap:13px;max-width:460px;margin:0 auto}
#${ROOT_ID} .cz-go{position:relative;flex:1.68;height:52px;padding:0 0 0 .2em;border:1.5px solid #e6cb92;border-radius:27px!important;color:#1c2148!important;font-size:21px!important;font-weight:600!important;letter-spacing:.2em;
  background:radial-gradient(ellipse 62% 90% at 50% 46%,#fffdf8 0,#f3eef0 52%,#c8c6dc 100%);box-shadow:inset 0 0 0 3px rgba(255,255,255,.55),inset 0 0 0 4px rgba(190,170,130,.6),0 0 18px rgba(255,226,170,.5)}
#${ROOT_ID} .cz-go .cz-star{position:absolute;top:50%;width:17px;height:17px;margin-top:-8.5px}
#${ROOT_ID} .cz-go .cz-star.l{left:-9px}#${ROOT_ID} .cz-go .cz-star.r{right:-9px}
#${ROOT_ID} .cz-go .cz-star.l2,#${ROOT_ID} .cz-go .cz-star.r2{width:10px;height:10px;margin-top:-5px;fill:#a68c5c;filter:none}
#${ROOT_ID} .cz-go .cz-star.l2{left:27px}#${ROOT_ID} .cz-go .cz-star.r2{right:27px}
#${ROOT_ID} .cz-go:active{transform:scale(.98)}
#${ROOT_ID} .cz-go[disabled]{opacity:.5}
#${ROOT_ID} .cz-gate{flex:1;height:46px;display:flex;align-items:center;justify-content:center;gap:9px;padding:0;background:none;border:8px solid transparent;border-width:4px;border-image:${frame('#ffe09a','rgba(255,224,154,.5)','rgba(62,46,30,.92)')} 16 fill/12px stretch;font-size:15px!important;letter-spacing:.06em;color:#ffe9b8!important;white-space:nowrap}
#${ROOT_ID} .cz-gate.is-lock{border-image-source:${frame('rgba(170,182,225,.6)','rgba(170,182,225,.25)','rgba(18,25,62,.9)')};color:#aeb7dc!important}
#${ROOT_ID} .cz-gate svg{width:18px;height:18px;flex:none}
#${ROOT_ID} .cz-gate small{font-size:10px;letter-spacing:0}
#${ROOT_ID} .cz-note{margin-top:8px;font-size:12.5px;letter-spacing:.05em;color:#eceefa}
#${ROOT_ID} .cz-reveal{position:fixed;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle,rgba(30,40,90,.97),rgba(4,6,18,.99) 70%);opacity:0;transition:opacity .35s;pointer-events:auto}
#${ROOT_ID} .cz-reveal.show{opacity:1}
#${ROOT_ID} .cz-reveal svg{width:min(62vw,280px);height:auto;overflow:visible}
#${ROOT_ID} .cz-reveal .ring{display:none}
#${ROOT_ID} .cz-reveal .ln polyline{fill:none;stroke:#ffe3a0;stroke-opacity:1;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px rgba(255,220,140,.9));stroke-dasharray:400;stroke-dashoffset:400;animation:czDraw 1.6s ease-out .5s forwards}
#${ROOT_ID} .cz-reveal .st circle{fill:#fff;opacity:0;filter:drop-shadow(0 0 4px #fff);animation:czStar .5s ease-out forwards}
@keyframes czDraw{to{stroke-dashoffset:0}}
@keyframes czStar{0%{opacity:0;transform:scale(.2)}60%{opacity:1;transform:scale(1.6)}100%{opacity:1;transform:scale(1)}}
#${ROOT_ID} .cz-reveal .ttl{margin-top:18px;text-align:center;opacity:0;animation:czUp .5s ease-out 1.8s forwards}
#${ROOT_ID} .cz-reveal .ttl small{display:block;font:400 10px/1 "Cinzel",serif;letter-spacing:.34em;color:#b9c4ff;margin-bottom:8px}
#${ROOT_ID} .cz-reveal .ttl b{display:block;font-size:26px;letter-spacing:.16em;color:#fff;text-shadow:0 0 16px rgba(170,190,255,.7)}
#${ROOT_ID} .cz-reveal .ttl span{display:block;margin-top:8px;font-size:13px;color:#ffe9a8}
#${ROOT_ID} .cz-reveal .tap{position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 40px);font-size:11px;color:#8e98c4;letter-spacing:.2em;opacity:0;animation:czUp .4s ease-out 2.4s forwards}
@media(max-height:760px){#${ROOT_ID} .cz-head p,#${ROOT_ID} .cz-rule,#${ROOT_ID} .cz-head .cz-star.top{display:none}#${ROOT_ID} .cz-head h2{margin:5px 0 2px;font-size:26px}#${ROOT_ID} .cz-count b{font-size:24px}#${ROOT_ID} .cz-tonight{min-height:82px}#${ROOT_ID} .cz-tonight > svg{flex-basis:64px;width:64px;height:64px}}
@keyframes czUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
`;
    document.head.appendChild(st);
  }
  function render(root){
    const have = owned(), n = have.size, done = n >= 12;
    const tn = tonight();
    const check = '<svg class="ck" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M6 10.3l2.9 2.9L14.2 7.4"/></svg>';
    const cells = ZODIAC.map(z => { const on = have.has(z.id), sel = z.id === tn.id;
      return `<button type="button" data-pick="${z.id}" aria-pressed="${sel}" aria-label="${esc(z.name)}${on ? '（獲得済み）' : ''}" class="cz-cell${on ? ' on' : ''}${sel ? ' sel' : ''}"><i>${z.sym}</i>${on ? check : ''}${svgOf(z, on)}<em>${esc(z.name)}</em></button>`; }).join('');
    const gate = status.gate_open ? `黄道の門${status.gate_cleared ? '<small>クリア済み</small>' : ''}` : ICON.lock + '黄道の門';
    const note = status.missing ? '準備中です' : status.local ? '管理者の試し（端末だけ・報酬なし）' : (done ? '星図は完成した。黄道の門へ' : '選んだ星座：' + esc(tn.name));
    const gem = '<span class="ic"><img src="images/icon_gem.webp" alt=""></span>';
    root.innerHTML = `<button type="button" class="cz-close" aria-label="閉じる" data-close></button>
      <div class="cz-in">${SKY}
        <div class="cz-head">${star('top')}<small>STAR CHART</small><h2>星降ル夜</h2><p>描かれた星は、落ちて積もる。</p>
          <div class="cz-rule">${star()}</div><div class="cz-count"><b>${n}</b><span>/ 12</span></div></div>
        <section class="cz-tonight">${svgOf(tn, true)}<div><div class="cz-pill">${star()}<span>${have.has(tn.id) ? '獲得済み・報酬なし' : `クリアで結晶 ×${GEM_PER_STAR}`}</span>${star()}</div><b>${tn.sym} ${esc(tn.name)}</b><p>${esc(tn.rule)}</p></div></section>
        <div class="cz-hint">${side('挑む星座をタップして選べます')}</div>
      </div>
      <div class="cz-list">
        <div class="cz-grid">${cells}</div>
        <section class="cz-card">${side('REWARD')}<ul>
          <li>${gem}<span class="tx">各星座 初回クリア　<b>結晶 ×${GEM_PER_STAR}</b></span></li>
          <li><span class="ic">${ICON.laurel}</span><span class="tx">12星座達成　<b>称号「星図の継承者」／黄道の門</b></span></li>
          <li>${gem}<span class="tx">黄道の門 初回クリア　<b>結晶 ×${GATE_GEM}</b></span></li>
        </ul></section>
        <section class="cz-card tip">${side('BATTLE')}<p>貫通しない弾は、<b>図形と斜めの棒で止まる</b></p><p>貫通弾・LASER・RAY・BOOMERANGは通り抜ける</p></section>
      </div>
      <div class="cz-foot"><div class="row"><button type="button" class="cz-go" data-go${status.ok || isAdmin() ? '' : ' disabled'}>${star('l')}${star('l2')}出撃する${star('r2')}${star('r')}</button>
        <button type="button" class="cz-gate${status.gate_open ? '' : ' is-lock'}" data-gate>${gate}</button></div>
        <div class="cz-note">${side(note)}</div></div>`;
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
        else if(e.target.closest('[data-pick]')){ const y = root.querySelector('.cz-list').scrollTop; setPick(e.target.closest('[data-pick]').dataset.pick); render(root); root.querySelector('.cz-list').scrollTop = y; }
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
