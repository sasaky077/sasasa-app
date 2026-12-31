// =========================================================
// ZERAPHIA build2542 — 正月特別降臨「焔羊の眠り姫 メイリン」（火属性）
// ---------------------------------------------------------
//  属性バリア（火）：水と無属性だけ通る。剥がしても、灯の子羊が5秒ごとに駆けつけて張り直す
//  遮蔽壁2段（敵定義 raidBarriers）：貫通しない弾は止まる
//  拘束耐性：吸い寄せ・行動停止が効かない（shooting_core.js breakMeilinRestraint）
//  技
//   火の粉の綿毛 … ゆっくり漂う通常弾をたくさん（チハヤの墨で消せる）
//   ひつじ数え   … 子羊が壁の向こうを1匹ずつ横切る。10匹わたり切ると3秒眠る（連打か被弾で早く起きる）。撃てば倒せる・墨で止まる
//   燃える突進   … 帯で予告してから、大きな羊になってまっすぐ突っ込む。墨の壁に当たると4秒、画面の端なら1.5秒ふらつく
//   3ゲージ目（目覚め）… 残像を残して跳ね回り、壁で跳ね返る「跳弾突進」と、空へ跳んで4回降ってくる「踏みつけ」を使う
// 時刻 T は敵が動ける間だけ進む。shooting_core.js から api を受け取って動く。
// =========================================================
(function(){
  'use strict';
  let G = null, api = null;
  const PHASE = {
    1: { puffMs: 1300, puffs: 12, lambs: 6, lambGap: 780, gap: 3200, loop: ['lamb', 'charge'], lethalMs: 4200, lethal: 3 },
    2: { puffMs: 1200, puffs: 13, lambs: 6, lambGap: 700, gap: 2300, loop: ['rebound', 'lamb', 'charge'], lethalMs: 3000, lethal: 5 },
    3: { puffMs: 1600, puffs: 13, lambs: 8, lambGap: 560, gap: 1300, loop: ['bounce', 'lamb', 'stomp'], lethalMs: 2500, lethal: 5 }
  };
  const NEED = 10, SLEEP_MS = 3000, TAP_MS = 350;
  const WARN_MS = 1050, SPEED = 880, HIT_R = 50, STUN_INK = 4000, STUN_EDGE = 1500, CHARGE_DAMAGE = 380, STOMP_DAMAGE = 340, STOMP_R = 64, KEEP_MS = 5000;
  const LAMB_SPEED = 100, LAMB_HP = 520;
  const COUNT = ['いっぴき', 'にひき', 'さんびき', 'よんひき', 'ごひき', 'ろっぴき', 'ななひき', 'はっぴき', 'きゅうひき', 'じゅっぴき'];
  const rnd = (a, b) => a + Math.random() * (b - a);

  function ensureStyle(){
    if(document.getElementById('meilin-style')) return;
    const st = document.createElement('style'); st.id = 'meilin-style';
    const R = 'html body #shooting-event-root[data-raid-boss="shooting_raid_meilin"]';
    st.textContent = `
      ${R} .shooting-stage{background:#2a1a30 !important}
      ${R} .shooting-bg{background:url('images/meilin_bg.webp') center center/cover no-repeat,linear-gradient(180deg,#2b2145,#7b4a5c 60%,#c98a62) !important}
      ${R} .shooting-wash{background:none !important}
      ${R} .shooting-boss.eltena-pulled,${R} .shooting-boss.nem-stunned,${R} .shooting-boss.gojo-purple-pulled{filter:none !important}
      #shooting-arena .ml-lane{position:absolute;left:0;top:0;height:104px;margin-top:-52px;border-radius:0 52px 52px 0;overflow:hidden;transform-origin:0 50%;z-index:9;pointer-events:none;
        background:linear-gradient(180deg,transparent,rgba(255,92,30,.34) 14%,rgba(255,150,60,.2) 50%,rgba(255,92,30,.34) 86%,transparent);animation:mlLane .3s ease-in-out infinite alternate}
      #shooting-arena .ml-lane i{position:absolute;inset:0 auto 0 0;width:100%;transform-origin:0 50%;background:linear-gradient(90deg,rgba(255,226,150,.1),rgba(255,208,96,.62));animation:mlFill 1.05s linear both}
      #shooting-arena .ml-count{position:absolute;left:0;top:0;z-index:31;pointer-events:none;color:#fff;font:700 17px/1.2 "Noto Serif JP",serif;white-space:nowrap;text-shadow:0 0 6px #b8402a,0 1px 3px #000;animation:mlCount 1.2s ease-out both}
      #shooting-arena .ml-meter{position:absolute;left:10px;top:0;z-index:7;pointer-events:none;padding:4px 10px 4px 6px;border-radius:4px;background:rgba(40,18,34,.78);color:#ffe9d2;font:700 13px/1.2 "Noto Serif JP",serif;display:flex;align-items:center;gap:5px}
      #shooting-arena .ml-meter img{width:22px;height:22px;display:block}
      #shooting-arena .ml-meter.is-near{background:rgba(158,38,30,.9);color:#fff}
      #shooting-arena .ml-sleep{position:absolute;left:0;top:0;z-index:33;pointer-events:none}
      #shooting-arena .ml-sleep span{position:absolute;left:0;top:-62px;transform:translateX(-50%);padding:4px 12px;border-radius:4px;background:rgba(40,24,70,.92);color:#fff;font:700 13px/1.35 "Noto Serif JP",serif;white-space:nowrap;text-align:center}
      #shooting-arena .ml-dim{position:absolute;inset:0;z-index:8;pointer-events:none;background:radial-gradient(circle at 50% 70%,rgba(30,20,70,.1),rgba(20,14,54,.62));animation:mlIn .4s both}
      #shooting-arena .ml-dizzy{position:absolute;left:0;top:0;z-index:31;pointer-events:none}
      #shooting-arena .ml-dizzy b{position:absolute;left:0;top:-84px;transform:translateX(-50%);padding:3px 12px;border-radius:4px;background:rgba(18,20,30,.9);color:#fff;font:700 14px/1.3 "Noto Serif JP",serif;white-space:nowrap}
      #shooting-arena .ml-call{position:absolute;left:0;right:0;top:35%;z-index:32;pointer-events:none;text-align:center;color:#fff;font:900 24px/1.3 "Noto Serif JP",serif;letter-spacing:.1em;text-shadow:0 0 10px #d3502f,0 2px 3px #000;animation:mlCall 1.3s ease-out both}
      #shooting-arena .ml-call small{display:block;font-size:13px;letter-spacing:.04em;font-weight:700}
      #shooting-arena .ml-call.is-long{animation-duration:3s}
      #shooting-arena .ml-resist{position:absolute;left:0;top:0;z-index:32;pointer-events:none}
      #shooting-arena .ml-resist b{position:absolute;left:0;top:-70px;transform:translateX(-50%);padding:3px 11px;border-radius:4px;background:rgba(126,26,24,.94);color:#fff;font:700 13px/1.3 "Noto Serif JP",serif;white-space:nowrap;animation:mlCall 1.2s ease-out both}
      #shooting-arena .ml-mark{position:absolute;left:0;top:0;width:128px;height:128px;margin:-64px 0 0 -64px;z-index:9;pointer-events:none;border-radius:50%;background:radial-gradient(circle,rgba(40,12,24,.62) 0 34%,rgba(255,96,36,.34) 35% 92%,rgba(255,190,90,.8) 93% 100%)}
      #shooting-arena .ml-mark.is-lock{animation:mlLane .09s linear infinite alternate}
      #shooting-arena .ml-boom{position:absolute;left:0;top:0;width:170px;height:170px;margin:-85px 0 0 -85px;z-index:14;pointer-events:none}
      #shooting-arena .ml-boom i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#fff6dc 0 18%,rgba(255,176,72,.9) 34%,rgba(240,72,28,.5) 60%,transparent 72%);animation:mlBoom .42s ease-out both}
      #shooting-arena .ml-keeper{position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;z-index:20;pointer-events:none;filter:drop-shadow(0 0 8px #ff8a2a) drop-shadow(0 0 3px #fff2c4)}
      #shooting-arena .ml-keeper img{width:100%;height:100%;display:block}
      #shooting-arena .ml-after{position:absolute;left:0;top:0;z-index:10;pointer-events:none}
      #shooting-arena .ml-after img{display:block;opacity:.5;animation:mlAfter .34s ease-out both}
      @keyframes mlBoom{from{transform:scale(.3);opacity:1}to{transform:scale(1.2);opacity:0}}
      @keyframes mlAfter{to{opacity:0}}
      @keyframes mlLane{from{opacity:.65}to{opacity:1}}
      @keyframes mlFill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
      @keyframes mlCount{0%{opacity:0;translate:0 8px}18%,65%{opacity:1;translate:0 0}100%{opacity:0;translate:0 -14px}}
      @keyframes mlCall{0%{opacity:0}12%,78%{opacity:1}100%{opacity:0}}
      @keyframes mlIn{from{opacity:0}to{opacity:1}}
    `;
    document.head.appendChild(st);
  }

  function start(a){
    stop(); api = a; ensureStyle();
    ['images/meilin_beast.webp', 'images/meilin_lamb.webp', 'images/meilin_lamb_l.webp'].forEach(s => { const i = new Image(); i.src = s; });
    G = { T: 0, phase: 1, step: 0, next: 3400, nextPuff: 1500, nextLethal: 3000, puffs: [], lambs: [], wave: null, count: 0, slept: 0, charge: null, stomp: null, hop: null, hopAt: 0, hops: 0, afterAt: 0, keepAt: KEEP_MS, keeper: null, kept: 0, stun: 0, dizzy: null, away: false,
      sleep: 0, sleepEl: null, dim: null, hitsAt: 0, resistAt: 0, meter: null, told: false, el: new Set(), stats: { lambs: 0, passed: 0, charges: 0, ink: 0, edge: 0, hit: 0, sleeps: 0 } };
    api.root()?.addEventListener('pointerdown', onTap, true);
  }
  function stop(){
    if(!G) return;
    if(api){ api.root()?.removeEventListener('pointerdown', onTap, true); if(G.sleep > 0) api.unlock(); api.hide(false); api.form(false); }
    G.el.forEach(e => e.remove()); G = null;
  }
  function add(cls, html){ const e = document.createElement('div'); e.className = cls; if(html) e.innerHTML = html; api.arena()?.appendChild(e); G.el.add(e); return e; }
  function del(e){ if(e){ e.remove(); if(G) G.el.delete(e); } }
  function flash(e, ms){ setTimeout(() => del(e), ms); return e; }
  const at = (e, x, y) => { e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };

  // ---------------- 火の粉の綿毛 ----------------
  function puff(){
    const c = PHASE[G.phase], b = api.boss();
    for(let i = 0; i < c.puffs; i++){
      const a = Math.PI * (.06 + .88 * (i + rnd(.1, .9)) / c.puffs), v = rnd(58, 104), p = api.shoot(b.x + Math.cos(a) * 26, b.y + 14 + Math.sin(a) * 14, Math.cos(a) * v, Math.sin(a) * v, false);
      if(p) G.puffs.push({ p, vx: Math.cos(a) * v * .72, w: rnd(16, 34), o: Math.random() * 6.28 });
    }
  }
  function updatePuffs(){
    G.puffs = G.puffs.filter(q => q.p.el && api.alive(q.p));
    for(const q of G.puffs) q.p.vx = q.vx + q.w * Math.sin(G.T / 620 + q.o);
    if(G.stun > 0 || G.stomp || (G.charge && G.charge.run)) return;
    const c = PHASE[G.phase];
    if(G.T >= G.nextPuff){ G.nextPuff = G.T + c.puffMs; puff(); }
    if(c.lethalMs && G.T >= G.nextLethal){
      G.nextLethal = G.T + c.lethalMs; const b = api.boss(), p = api.player(), a = Math.atan2(p.y - b.y, p.x - b.x);
      for(let i = 0; i < c.lethal; i++){ const k = (i - (c.lethal - 1) / 2) * .27; api.shoot(b.x, b.y, Math.cos(a + k) * 192, Math.sin(a + k) * 192, true); }
    }
  }

  // ---------------- ひつじ数え ----------------
  function startWave(){
    const c = PHASE[G.phase], { h } = api.size();
    G.wave = { left: c.lambs, at: G.T + 500, dir: Math.random() < .5 ? 1 : -1, y: h * .37 };
    call('ひつじ数え', G.told ? '' : '10ぴき数えると眠ってしまう'); G.told = true;
  }
  function updateLambs(dt){
    const { w } = api.size(), W = G.wave;
    if(W && G.T >= W.at){
      W.at = G.T + PHASE[G.phase].lambGap; W.left--;
      const e = api.spawnLamb(W.dir > 0 ? 'images/meilin_lamb.webp' : 'images/meilin_lamb_l.webp', LAMB_HP);
      if(e){ e.x = W.dir > 0 ? -26 : w + 26; e.y = W.y; G.lambs.push({ e, dir: W.dir, x: e.x, y: W.y, o: G.T }); api.place(e); G.stats.lambs++; }
      if(W.left <= 0) G.wave = null;
    }
    const keep = [];
    for(const L of G.lambs){
      const e = L.e; if(!e.el || !(e.hp > 0)) continue;
      const nx = L.x + L.dir * LAMB_SPEED * dt;
      if(!api.inkHit(L.x, L.y, nx, L.y, 18)) L.x = nx; // 墨の壁の手前で止まる
      if((L.dir > 0 && L.x > w + 26) || (L.dir < 0 && L.x < -26)){ api.remove(e); passed(L); continue; }
      e.x = L.x; e.y = L.y - Math.abs(Math.sin((G.T - L.o) / 230)) * 20; api.place(e); keep.push(L);
    }
    G.lambs = keep;
  }
  function passed(L){
    const { w } = api.size(); G.stats.passed++;
    if(G.sleep > 0) return;
    G.count++; const e = add('ml-count'); e.textContent = COUNT[Math.min(NEED, G.count) - 1] + '…'; at(e, L.dir > 0 ? w - 118 : 14, L.y - 26); flash(e, 1200);
    if(G.count >= NEED){ G.count = 0; fallAsleep(); }
    drawMeter();
  }
  function drawMeter(){
    if(!G.meter){ G.meter = add('ml-meter', '<img src="images/meilin_lamb.webp" alt=""><span></span>'); at(G.meter, 0, api.size().h - 42); }
    G.meter.lastChild.textContent = G.count + ' / ' + NEED; G.meter.classList.toggle('is-near', G.count >= 7);
  }
  function fallAsleep(){
    if(!api.canTouch() || api.isLocked()) return;
    G.sleep = SLEEP_MS; G.hitsAt = api.hits(); G.stats.sleeps++; api.lock();
    G.sleepEl = add('ml-sleep', '<span></span>'); G.dim = add('ml-dim');
  }
  function onTap(){ if(G && G.sleep > 0) G.sleep -= TAP_MS; }
  function updateSleep(ms){
    if(G.sleep <= 0 && !G.sleepEl) return;
    G.sleep -= ms;
    if(G.sleep <= 0 || api.hits() > G.hitsAt || !api.isLocked()){ wake(); return; }
    const p = api.player(), t = 'おやすみ… ' + Math.max(.1, G.sleep / 1000).toFixed(1) + '<br>連打で起きる'; at(G.sleepEl, p.x, p.y);
    if(G.sleepEl._t !== t){ G.sleepEl._t = t; G.sleepEl.firstChild.innerHTML = t; }
  }
  function wake(){ G.sleep = 0; api.unlock(); del(G.sleepEl); del(G.dim); G.sleepEl = G.dim = null; }

  // ---------------- 燃える突進（bounces：画面の端で跳ね返る回数） ----------------
  function route(x, y, a, bounces){
    const { w, h } = api.size(), L = 46, R = w - 46, T = 70, B = h - 92, segs = []; let ux = Math.cos(a), uy = Math.sin(a);
    for(let i = 0; i <= bounces; i++){
      const tx = ux > .001 ? (R - x) / ux : ux < -.001 ? (L - x) / ux : 1e9, ty = uy > .001 ? (B - y) / uy : uy < -.001 ? (T - y) / uy : 1e9, len = Math.max(20, Math.min(tx, ty));
      segs.push({ x, y, ux, uy, len }); x += ux * len; y += uy * len; if(tx < ty) ux = -ux; else uy = -uy;
    }
    return segs;
  }
  function startCharge(bounces){
    const b = api.boss(), p = api.player(); let a = Math.atan2(Math.max(60, p.y - b.y), p.x - b.x);
    if(bounces && Math.abs(Math.cos(a)) < .34) a = Math.atan2(.94, (b.x > api.size().w / 2 ? -1 : 1) * .34); // まっすぐ下だと往復するだけなので、少し斜めに
    const segs = route(b.x, b.y, a, bounces || 0);
    const lanes = segs.map((s, i) => { const lane = add('ml-lane', '<i></i>'); lane.style.width = (s.len + (i === segs.length - 1 ? 60 : 0)) + 'px'; lane.style.transform = `translate3d(${s.x}px,${s.y}px,0) rotate(${Math.atan2(s.uy, s.ux)}rad)`; lane.firstChild.style.animationDelay = i * 160 + 'ms'; return lane; });
    G.hop = null; G.charge = { segs, i: 0, d: 0, at: G.T + WARN_MS + (segs.length - 1) * 200, warn: WARN_MS + (segs.length - 1) * 200, lanes, run: false, hit: false }; G.stats.charges++; call(bounces ? '跳弾突進' : '燃える突進');
  }
  function updateCharge(dt, now){
    const c = G.charge; if(!c) return;
    if(!c.run){
      const k = (G.T - c.at + c.warn) / c.warn, s = c.segs[0], m = 16 * Math.sin(Math.min(1, k) * Math.PI / 2); api.setBoss(s.x - s.ux * m, s.y - s.uy * m);
      if(k > .45 && !c.beast){ c.beast = true; api.form(true); }
      if(G.T < c.at) return;
      c.run = true; G.away = true;
    }
    let left = SPEED * (c.segs.length > 1 ? 1.08 : 1) * dt; const p = api.player();
    while(left > 0){
      const s = c.segs[c.i], d = Math.min(s.len, c.d + left), x0 = s.x + s.ux * c.d, y0 = s.y + s.uy * c.d, x1 = s.x + s.ux * d, y1 = s.y + s.uy * d; left -= Math.max(.01, d - c.d);
      if(api.inkHit(x0, y0, x1, y1, 34)){ G.stats.ink++; crash(STUN_INK, '墨の壁に激突！'); return; }
      const k = Math.max(0, Math.min(1, ((p.x - x0) * (x1 - x0) + (p.y - y0) * (y1 - y0)) / Math.max(1, (x1 - x0) ** 2 + (y1 - y0) ** 2)));
      if(!c.hit && Math.hypot(p.x - x0 - (x1 - x0) * k, p.y - y0 - (y1 - y0) * k) < HIT_R && !api.isInvincible()){ c.hit = true; G.stats.hit++; api.hurt(now, CHARGE_DAMAGE); }
      c.d = d; api.setBoss(x1, y1); after();
      if(d >= s.len){
        del(c.lanes[c.i]);
        if(c.i >= c.segs.length - 1){ G.stats.edge++; crash(STUN_EDGE, 'ふらふら…'); return; }
        c.i++; c.d = 0; c.hit = false; ring(6, 78); api.shake();
      }
    }
  }
  function crash(ms, text){
    if(G.charge) G.charge.lanes.forEach(del); if(G.stomp){ del(G.stomp.mark); G.stomp = null; } G.charge = null; G.stun = ms; api.shake();
    const b = api.boss(); G.dizzy = add('ml-dizzy', '<b></b>'); G.dizzy.firstChild.textContent = text; G.dizzy._t = text; at(G.dizzy, b.x, b.y);
  }
  function updateStun(ms){
    if(G.stun <= 0) return;
    G.stun -= ms; const b = api.boss(); at(G.dizzy, b.x, b.y);
    if(G.stun <= 0){ G.stun = 0; del(G.dizzy); G.dizzy = null; api.form(false); G.nextPuff = G.T + 1100; G.next = Math.max(G.next, G.T + 1500); }
  }

  // ---------------- 3ゲージ目：跳ね回る ----------------
  function ring(n, v, o){ const b = api.boss(), a0 = o == null ? Math.random() * 6.28 : o; for(let i = 0; i < n; i++){ const a = a0 + i / n * 6.283, p = api.shoot(b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 20, Math.cos(a) * v, Math.sin(a) * v, false); if(p) G.puffs.push({ p, vx: Math.cos(a) * v, w: 0, o: 0 }); } }
  function after(){ if(G.T - G.afterAt < 45) return; G.afterAt = G.T; const g = api.ghost(); if(!g) return; const e = add('ml-after', '<img src="' + g.src + '" alt="" style="width:' + g.w + 'px;margin:' + (-g.w / 2) + 'px 0 0 ' + (-g.w / 2) + 'px">'), b = api.boss(); at(e, b.x, b.y); flash(e, 350); }
  function updateHop(){
    const { w, h } = api.size(), H = G.hop, b = api.boss();
    if(!H){
      if(G.T < G.hopAt) return;
      let x, y, i = 0; do{ x = rnd(64, w - 64); y = h * rnd(.15, .31); }while(Math.hypot(x - b.x, y - b.y) < 100 && ++i < 8);
      G.hop = { x0: b.x, y0: b.y, x, y, at: G.T, ms: Math.max(230, Math.min(430, Math.hypot(x - b.x, y - b.y) / 1.0)) }; return;
    }
    const k = Math.min(1, (G.T - H.at) / H.ms), e = 1 - Math.pow(1 - k, 2.4); api.setBoss(H.x0 + (H.x - H.x0) * e, H.y0 + (H.y - H.y0) * e - Math.sin(k * Math.PI) * 34); after();
    if(k < 1) return;
    G.hop = null; G.away = false; G.hopAt = G.T + rnd(480, 900); G.hops++;
    if(G.hops % 2) ring(8, 84); // 着地の衝撃
    else { const p = api.player(), q = api.boss(), a = Math.atan2(p.y - q.y, p.x - q.x); for(const o of [-.2, 0, .2]){ const v = 205, s = api.shoot(q.x, q.y, Math.cos(a + o) * v, Math.sin(a + o) * v, false); if(s) G.puffs.push({ p: s, vx: Math.cos(a + o) * v, w: 0, o: 0 }); } }
  }
  // ---------------- 3ゲージ目：空から踏みつけ（4回） ----------------
  function startStomp(){ const b = api.boss(); G.hop = null; G.stomp = { left: 4, st: 'up', at: G.T, x: b.x, y: b.y, y0: b.y, mark: null }; G.away = true; api.form(true); call('空から踏みつけ'); }
  function updateStomp(now){
    const s = G.stomp; if(!s) return; const t = G.T - s.at, p = api.player(), { w, h } = api.size();
    if(s.st === 'up'){ const k = Math.min(1, t / 340); api.setBoss(s.x, s.y0 - (s.y0 + 150) * k * k); after(); if(k >= 1){ api.hide(true); s.st = 'aim'; s.at = G.T; s.x = p.x; s.y = p.y; s.mark = add('ml-mark'); } return; }
    if(s.st === 'aim'){ // 影が自機を追い、最後の0.45秒は止まる
      const lock = t > 650; if(!lock){ s.x += (p.x - s.x) * .16; s.y += (p.y - s.y) * .16; } else s.mark.classList.add('is-lock');
      s.x = Math.max(50, Math.min(w - 50, s.x)); s.y = Math.max(h * .3, Math.min(h - 80, s.y)); at(s.mark, s.x, s.y); api.setBoss(s.x, -150);
      if(t >= 1100 - 210){ s.st = 'fall'; s.at = G.T; api.hide(false); } return;
    }
    if(s.st === 'fall'){
      const k = Math.min(1, t / 210); api.setBoss(s.x, -150 + (s.y + 150) * k * k); if(k < 1) return;
      del(s.mark); s.mark = null; const e = add('ml-boom', '<i></i>'); at(e, s.x, s.y); flash(e, 430); G.stats.stomps = (G.stats.stomps || 0) + 1;
      if(Math.hypot(p.x - s.x, p.y - s.y) < STOMP_R && !api.isInvincible()){ G.stats.hit++; api.hurt(now, STOMP_DAMAGE); }
      if(api.inkHit(s.x, s.y, s.x + 1, s.y, 40)){ G.stats.ink++; crash(STUN_INK, '墨ですべった！'); return; }
      ring(10, 92); api.shake(); s.left--; s.st = 'rest'; s.at = G.T; return;
    }
    if(t >= 380){ if(s.left <= 0){ crash(STUN_EDGE, 'ふらふら…'); return; } s.st = 'up'; s.at = G.T; s.y0 = s.y; }
  }
  // ---------------- 灯の子羊：剥がれた属性バリアを張り直す（5秒ごと） ----------------
  function updateKeeper(){
    const K = G.keeper, b = api.boss(), { w } = api.size();
    if(K){
      const k = Math.min(1, (G.T - K.at) / 1000), y = b.y + 20; at(K.el, K.x + (b.x - K.x) * k, y - Math.abs(Math.sin(k * Math.PI * 3)) * 30);
      if(k >= 1){ del(K.el); G.keeper = null; api.restoreBarrier(); G.kept++; tag('バリア復活'); }
      return;
    }
    if(G.T < G.keepAt) return; G.keepAt = G.T + KEEP_MS;
    if(!api.barrierDown()) return;
    const left = b.x > w / 2; G.keeper = { at: G.T, x: left ? -30 : w + 30, el: add('ml-keeper', '<img src="images/' + (left ? 'meilin_lamb' : 'meilin_lamb_l') + '.webp" alt="">') };
  }
  function tag(t){ const b = api.boss(), e = add('ml-resist', '<b></b>'); e.firstChild.textContent = t; at(e, b.x, Math.max(120, b.y) - (G.dizzy ? 32 : 0)); flash(e, 1200); }

  // ---------------- 進行 ----------------
  function call(t, sub){ const e = add('ml-call' + (sub ? ' is-long' : '')); e.textContent = t; if(sub){ const s = document.createElement('small'); s.textContent = sub; e.appendChild(s); } flash(e, sub ? 3000 : 1300); }
  function resisted(){ // 吸い寄せ・行動停止を受けた時
    if(!G || performance.now() < G.resistAt) return; G.resistAt = performance.now() + 1500;
    tag('拘束無効');
  }
  function clearActs(){
    if(G.sleep > 0 || G.sleepEl) wake();
    if(G.charge){ G.charge.lanes.forEach(del); G.charge = null; } if(G.stomp){ del(G.stomp.mark); G.stomp = null; } G.hop = null; if(G.keeper){ del(G.keeper.el); G.keeper = null; } api.hide(false);
    G.stun = 0; del(G.dizzy); G.dizzy = null; api.form(false);
    G.lambs.forEach(L => api.remove(L.e)); G.lambs = []; G.wave = null; G.puffs = [];
  }
  function update(dt, now){
    if(!G || !api) return;
    const s = api.size(); if(!s.w || !s.h) return;
    const ms = dt * 1000;
    if(!api.canAct()){ clearActs(); G.next = G.T + 2200; G.nextPuff = G.T + 1000; return; }
    if(api.frozen(now)) return;
    updateSleep(ms);
    G.T += ms;
    const ph = Math.max(1, Math.min(3, api.phase()));
    if(ph !== G.phase){ clearActs(); G.phase = ph; G.step = 0; G.next = G.T + 2200; G.nextPuff = G.T + 1000; if(ph === 3){ call('目覚め', '羊が、跳ね起きた'); G.next = G.T + 3400; } }
    if(!G.meter) drawMeter();
    updateStun(ms); updateCharge(dt, now); updateStomp(now); updateKeeper();
    if(!G.charge && !G.stomp && G.stun <= 0){
      if(G.phase === 3) updateHop();
      else { api.moveBoss(s.w * (.5 + .24 * Math.sin(G.T / 2100)), s.h * (.235 + .015 * Math.sin(G.T / 800))); if(G.away && api.boss().y < s.h * .3) G.away = false; }
    }
    updateLambs(dt); updatePuffs();
    if(G.T < G.next || G.charge || G.stomp || G.stun > 0 || G.away || G.hop || G.sleep > 0) return; // 眠っている間は突進を始めない
    const c = PHASE[G.phase], k = c.loop[G.step++ % c.loop.length];
    if(k === 'lamb'){ startWave(); G.next = G.T + c.lambs * c.lambGap + c.gap; }
    else if(k === 'stomp'){ startStomp(); G.next = G.T + 7200 + c.gap; }
    else { const n = k === 'bounce' ? 3 : k === 'rebound' ? 1 : 0; startCharge(n); G.next = G.T + 2600 + n * 550 + c.gap; }
  }
  window.MeilinBattle = Object.freeze({ start, update, stop, resisted, noContact: () => !!(G && (G.charge || G.stomp || G.stun > 0 || G.away)), _debug: () => G });
})();
