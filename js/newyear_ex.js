// =========================================================
// ZERAPHIA build2490 — 百八ノ鐘 EX「煩悩を狩る黒き鎌」（難易度：絶望）
// ---------------------------------------------------------
// マグダレーナ（黒椿）。
//  弾幕：即死弾が途切れず舞い続ける。渦を巻いて曲がりながら広がる花びら＋散らし撃ち。量は超レイド「テスト」と同じくらい
//  鎌　：当たると3秒動けない（ダメージはない）。軌道は見せない。構え（光る・鎌が現れる）だけが合図
//    fast  … 自機へまっすぐ高速で投げる
//    curve … ブーメランのように弧を描いて戻る
//    swing … 巨大な鎌が右上から左上へ、振り子のように全面を刈る（ヘイズのヘルフレイムと同じで、頭上が安全）
// 時刻 T は「敵が動ける間だけ進む時計」。行動停止・時間停止の間は技も止まる。
// 戦闘エンジン（shooting_core.js）から api を受け取って動く。
// =========================================================
(function(){
  'use strict';
  let G = null, api = null;
  // rate：1秒に出す花びらの数　burst：散らし撃ちの間隔と数
  const PHASE = {
    1: { gap: 2100, rate: 20, burstMs: 1150, burst: 7,  loops: ['fast', 'curve', 'fast', 'swing'] },
    2: { gap: 1500, rate: 29, burstMs: 1000, burst: 9,  loops: ['fast2', 'curve2', 'swing', 'curveFast'] },
    3: { gap: 1000, rate: 37, burstMs: 850,  burst: 11, loops: ['fast3', 'curve2', 'swing2', 'curveFast', 'fast2'] }
  };
  const LOCK_MS = 3000, HIT_R = 34, FAST = 980;
  const A0 = -24 * Math.PI / 180, A1 = 204 * Math.PI / 180; // 振り子：右上 → 下 → 左上
  const rnd = (a, b) => a + Math.random() * (b - a);

  function ensureStyle(){
    if(document.getElementById('newyear-ex-style')) return;
    const st = document.createElement('style'); st.id = 'newyear-ex-style';
    st.textContent = `
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear_ex"] .shooting-stage{background:#1a0a12 !important}
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear_ex"] .shooting-bg{background:url('images/event_newyear_ex_bg.webp') center center/cover no-repeat,linear-gradient(180deg,#1d0a18,#4a1420 70%,#6b2a28) !important;opacity:1 !important}
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear_ex"] .shooting-wash{background:none !important}
      #shooting-arena .nx-scythe{position:absolute;left:0;top:0;width:132px;height:132px;margin:-66px 0 0 -66px;z-index:15;pointer-events:none;will-change:transform;filter:drop-shadow(0 0 9px rgba(255,40,70,1))}
      #shooting-arena .nx-scythe img{width:100%;height:100%;display:block;animation:nxSpin .3s linear infinite}
      #shooting-arena .nx-scythe.is-ready{animation:nxReady .5s ease-out both}
      #shooting-arena .nx-giant{position:absolute;left:0;top:0;width:0;height:0;z-index:16;pointer-events:none;will-change:transform;filter:drop-shadow(0 0 16px rgba(255,30,60,.95))}
      #shooting-arena .nx-giant img{position:absolute;display:block}
      #shooting-arena .nx-giant.is-ready{animation:nxGiant .9s ease-out both}
      #shooting-arena .nx-giant.is-end{opacity:0;transition:opacity .25s}
      #shooting-arena .nx-stitch{position:absolute;left:0;top:0;width:90px;height:90px;margin:-45px 0 0 -45px;z-index:11;pointer-events:none;border-radius:50%;border:2px solid #ff5670;box-sizing:border-box;
        background:repeating-conic-gradient(from 0deg,rgba(20,4,12,.95) 0 3deg,transparent 3deg 45deg);animation:nxStitch .2s ease-out both}
      #shooting-arena .nx-stitch b{position:absolute;left:50%;top:-20px;transform:translateX(-50%);padding:2px 9px;border-radius:3px;background:rgba(120,8,34,.94);color:#fff;font:700 12px/1.3 "Noto Serif JP",serif;white-space:nowrap}
      #shooting-arena .nx-call{position:absolute;left:0;right:0;top:35%;z-index:32;pointer-events:none;text-align:center;color:#fff;font:900 25px/1.2 "Noto Serif JP",serif;letter-spacing:.14em;text-shadow:0 0 10px #d3102f,0 2px 3px #22030c;animation:nxCall 1.1s ease-out both}
      #shooting-arena .nx-say{position:absolute;left:50%;top:43%;z-index:31;transform:translateX(-50%);max-width:92%;padding:7px 14px;border-radius:4px;pointer-events:none;white-space:nowrap;background:rgba(38,6,16,.86);box-shadow:inset 0 0 0 1px rgba(224,130,130,.7);color:#ffeadf;font:700 13px/1.4 "Noto Serif JP",serif;animation:nxSay 3.2s ease-out both}
      @keyframes nxSay{0%{opacity:0}8%,82%{opacity:1}100%{opacity:0}}
      @keyframes nxSpin{to{transform:rotate(-360deg)}}
      @keyframes nxReady{from{opacity:0;filter:brightness(4)}to{opacity:1}}
      @keyframes nxGiant{from{opacity:0}to{opacity:1}}
      @keyframes nxStitch{from{scale:1.8;opacity:0}to{scale:1;opacity:1}}
      @keyframes nxCall{0%{opacity:0}15%,70%{opacity:1}100%{opacity:0}}
    `;
    document.head.appendChild(st);
  }
  function start(a){
    stop(); api = a; ensureStyle();
    G = { T: 0, phase: 1, next: 3000, step: 0, acc: 0, spin: Math.random() * 6.28, nextBurst: 1600, hold: 900, petals: [], scythes: [], swing: null, calm: 0, lockLeft: 0, safeUntil: 0, stitch: null, late: [], locks: 0, thrown: 0, el: new Set() };
  }
  function stop(){ if(!G) return; if(api) api.unlock(); G.el.forEach(e => e.remove()); G = null; }
  function add(cls){ const e = document.createElement('div'); e.className = cls; api.arena()?.appendChild(e); G.el.add(e); return e; }
  function del(e){ if(e){ e.remove(); G.el.delete(e); } }
  function call(t){ const e = add('nx-call'); e.textContent = t; setTimeout(() => { e.remove(); if(G) G.el.delete(e); }, 1150); }
  function say(t){ const e = add('nx-say'); e.textContent = t; setTimeout(() => { e.remove(); if(G) G.el.delete(e); }, 3200); }
  const later = (ms, f) => G.late.push({ at: G.T + ms, f });

  // ---------------- 鎌に当たった：3秒動けない ----------------
  function caught(){
    if(G.lockLeft > 0 || G.T < G.safeUntil || !api.canTouch() || api.isInvincible()) return;
    G.lockLeft = LOCK_MS; G.locks++; api.lock();
    const p = api.player(); G.stitch = add('nx-stitch'); G.stitch.innerHTML = '<b></b>'; G.stitch.style.translate = p.x + 'px ' + p.y + 'px';
  }
  function updateLock(ms){
    if(G.lockLeft <= 0) return;
    G.lockLeft -= ms;
    if(G.stitch){ const t = '影縫い ' + Math.max(.1, G.lockLeft / 1000).toFixed(1); const b = G.stitch.firstChild; if(b.textContent !== t) b.textContent = t; }
    if(G.lockLeft <= 0 || !api.isLocked()) release();
  }
  function release(){ G.lockLeft = 0; G.safeUntil = G.T + 900; api.unlock(); del(G.stitch); G.stitch = null; }

  // ---------------- 投げる鎌 ----------------
  function throwScythe(kind, side){
    const b = api.boss(), el = add('nx-scythe is-ready'); el.innerHTML = '<img src="images/newyear_ex_scythe.webp" alt="">';
    G.scythes.push({ kind, side: side || (Math.random() < .5 ? 1 : -1), at: G.T + (kind === 'fast' ? 520 : 620), el, x: b.x, y: b.y, px: b.x, py: b.y, pos: null }); G.thrown++;
  }
  function launch(s){
    const b = api.boss(), p = api.player(), dx = p.x - b.x, dy = p.y - b.y, d = Math.max(1, Math.hypot(dx, dy)), ux = dx / d, uy = dy / d, { w } = api.size();
    s.el.classList.remove('is-ready');
    if(s.kind === 'fast'){ s.dur = 1500 / FAST * 1000; s.pos = u => ({ x: b.x + ux * 1500 * u, y: b.y + uy * 1500 * u }); }
    else{ // 弧の大きさは毎回変わる
      const L = Math.max(230, d + rnd(20, 110)), W = Math.min(w * .42, rnd(90, 170)) * s.side; s.dur = G.phase === 1 ? 1750 : 1500;
      s.pos = u => { const t = u * Math.PI * 2, a = L * (1 - Math.cos(t)) / 2, o = W * Math.sin(t); return { x: b.x + ux * a - uy * o, y: b.y + uy * a + ux * o }; };
    }
  }
  function updateScythes(){
    const { w, h } = api.size(), p = api.player();
    for(const s of G.scythes.slice()){
      if(G.T < s.at){ const b = api.boss(); s.x = b.x - 44 * s.side; s.y = b.y - 34; s.el.style.transform = `translate3d(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px,0) scale(.72)`; continue; }
      if(!s.pos){ launch(s); s.x = s.px = api.boss().x; s.y = s.py = api.boss().y; }
      const u = (G.T - s.at) / s.dur, q = s.pos(Math.min(1, u)); s.px = s.x; s.py = s.y; s.x = q.x; s.y = q.y;
      if(u >= 1 || (s.kind === 'fast' && (q.x < -90 || q.x > w + 90 || q.y > h + 90 || q.y < -90))){ del(s.el); G.scythes = G.scythes.filter(v => v !== s); continue; }
      s.el.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0)`;
      // 速いので、前のコマからの線分で当たりを見る
      const vx = s.x - s.px, vy = s.y - s.py, k = Math.max(0, Math.min(1, ((p.x - s.px) * vx + (p.y - s.py) * vy) / Math.max(1, vx * vx + vy * vy)));
      if(u > .04 && Math.hypot(p.x - s.px - vx * k, p.y - s.py - vy * k) < HIT_R) caught();
    }
  }

  // ---------------- 巨大な鎌（振り子） ----------------
  function startSwing(back){
    const { w, h } = api.size(), b = api.boss(), bh = api.bossHeight();
    const to = { x: Math.max(w * .36, Math.min(w * .64, b.x)), y: Math.max(b.y, Math.min(Math.max(b.y + 50, 112 + bh * .5), h * .38)) }; // 頭上に回り込める隙間を作る
    const L = h - to.y - 6, H = L,  el = add('nx-giant is-ready');
    el.innerHTML = `<img src="images/newyear_ex_scythe_long.webp" alt="" style="height:${H.toFixed(0)}px;width:${H.toFixed(0)}px;left:${(-H / 2).toFixed(0)}px;top:${(-H).toFixed(0)}px">`;
    G.swing = { L, el, t0: G.T, from: { x: b.x, y: b.y }, to, warn: 1600, ms: G.phase === 1 ? 1900 : 1650, back: !!back, dir: 1, prev: A0 };
    G.hold = G.T + 1500; G.petals = []; api.clearBullets(); call('刈り払い'); // 場の弾ごと刈り取る。構えの間は撃たない（頭上へ逃げる時間）
  }
  function updateSwing(){
    const s = G.swing; if(!s) return;
    const t = G.T - s.t0, mk = Math.min(1, t / 500), e = 1 - Math.pow(1 - mk, 3), o = { x: s.from.x + (s.to.x - s.from.x) * e, y: s.from.y + (s.to.y - s.from.y) * e };
    api.setBoss(o.x, o.y);
    let ang = A0;
    if(t < s.warn) ang = A0 - .16 * Math.sin(Math.min(1, t / s.warn) * Math.PI); // 振りかぶり
    else{
      const k = Math.min(1, (t - s.warn) / s.ms), sw = (1 - Math.cos(k * Math.PI)) / 2; // 振り子：真下がいちばん速い
      ang = s.dir > 0 ? A0 + (A1 - A0) * sw : A1 - (A1 - A0) * sw;
      const p = api.player(), dx = p.x - o.x, dy = p.y - o.y, dist = Math.hypot(dx, dy); let pa = Math.atan2(dy, dx); if(pa < -Math.PI / 2) pa += Math.PI * 2;
      const tol = Math.atan2(18, Math.max(1, dist)) + (dist > s.L * .6 ? .22 : 0), lo = Math.min(s.prev, ang) - tol, hi = Math.max(s.prev, ang) + tol;
      if(dist < s.L + 60 && dist > 16 && pa >= lo && pa <= hi) caught();
      s.prev = ang;
      if(k >= 1){
        if(s.back){ s.back = false; s.dir = -1; s.t0 = G.T - s.warn + 260; s.prev = A1; s.from = { x: o.x, y: o.y }; s.to = { x: o.x, y: o.y }; return; } // 3本目のゲージ：そのまま振り戻す
        s.el.classList.add('is-end'); const el = s.el; setTimeout(() => { el.remove(); if(G) G.el.delete(el); }, 260);
        G.swing = null; G.hold = G.T + 800; G.calm = G.T + 1500; return;
      }
    }
    if(s.dir < 0 && t < s.warn) ang = A1;
    s.el.style.transform = `translate3d(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px,0) rotate(${(ang * 180 / Math.PI + 90).toFixed(2)}deg) scale(${(s.dir > 0 && t < s.warn ? .34 + .66 * Math.pow(t / s.warn, 2.2) : 1).toFixed(3)})`; // 構えの間に巨大化する
    if(t > 900) s.el.classList.remove('is-ready');
  }

  // ---------------- 即死弾の弾幕 ----------------
  function petal(a, v, w){
    a = Math.atan2(Math.sin(a), Math.cos(a));
    if(G.swing){ if(a < .2 || a > Math.PI - .2) a = rnd(.2, Math.PI - .2); w *= .4; } // 刈り払いの間は下へだけ撃つ（頭上が安全地帯）
    else if(a < -.35 && Math.random() < .65) a = -a; // 上へ抜けるだけの弾を減らす
    const b = api.boss(), p = api.shoot(b.x + Math.cos(a) * 16, b.y + Math.sin(a) * 16, Math.cos(a) * v, Math.sin(a) * v); if(p && w) G.petals.push({ p, w, at: G.T }); }
  function updateBullets(dt, ms){
    // 花びらは、出た後もしばらく曲がりながら広がる
    if(G.petals.length){
      const keep = [];
      for(const q of G.petals){
        const age = G.T - q.at; if(age > 1500 || !q.p.el) continue;
        const r = q.w * dt * (1 - age / 1500), c = Math.cos(r), s = Math.sin(r), vx = q.p.vx; q.p.vx = vx * c - q.p.vy * s; q.p.vy = vx * s + q.p.vy * c; keep.push(q);
      }
      G.petals = keep;
    }
    if(G.T < G.hold) return;
    const c = PHASE[G.phase];
    // 渦：回る向きと速さがゆっくり変わる。1つ1つ角度と速さをずらして、列にならないようにする
    G.spin += dt * (1.9 * Math.sin(G.T / 3100) + .9);
    G.acc += ms * c.rate / 1000;
    const arms = G.phase === 1 ? 3 : G.phase === 2 ? 4 : 5;
    while(G.acc >= 1){
      G.acc -= 1; const arm = Math.floor(Math.random() * arms), turn = Math.sin(G.T / 2300) >= 0 ? 1 : -1;
      petal(G.spin + arm / arms * Math.PI * 2 + rnd(-.13, .13), rnd(122, 200), turn * rnd(.5, 1.25));
    }
    if(G.T >= G.nextBurst){ // 自機のほうへ散らす
      G.nextBurst = G.T + c.burstMs * rnd(.85, 1.15); const b = api.boss(), p = api.player(), a = Math.atan2(p.y - b.y, p.x - b.x);
      for(let i = 0; i < c.burst; i++) petal(a + rnd(-.72, .72), rnd(150, 262), rnd(-.3, .3));
    }
  }

  function act(k){
    if(k === 'fast'){ throwScythe('fast'); return 900; }
    if(k === 'fast2'){ throwScythe('fast', 1); later(420, () => throwScythe('fast', -1)); return 1300; }
    if(k === 'fast3'){ throwScythe('fast', 1); later(340, () => throwScythe('fast', -1)); later(680, () => throwScythe('fast', 1)); return 1600; }
    if(k === 'curve'){ throwScythe('curve'); return 1800; }
    if(k === 'curve2'){ throwScythe('curve', 1); throwScythe('curve', -1); return 1900; }
    if(k === 'curveFast'){ throwScythe('curve'); later(700, () => throwScythe('fast')); return 2000; }
    startSwing(k === 'swing2'); return k === 'swing2' ? 5600 : 3700;
  }
  function clearActs(){
    if(G.lockLeft > 0) release(); api.unlock(); G.scythes.forEach(s => del(s.el)); G.scythes = [];
    if(G.swing){ del(G.swing.el); G.swing = null; } G.late = []; G.petals = [];
  }
  function update(dt, now){
    if(!G || !api) return;
    const s = api.size(); if(!s.w || !s.h) return;
    const ms = dt * 1000;
    if(!api.canAct()){ clearActs(); G.next = G.T + 1600; G.hold = G.T + 700; return; } // PHASE移行・交代の間
    updateLock(ms);
    if(api.frozen(now)) return;
    G.T += ms;
    const ph = Math.max(1, Math.min(3, api.phase()));
    if(ph !== G.phase){ clearActs(); G.phase = ph; G.step = 0; G.next = G.T + 1600; G.hold = G.T + 700; say(ph === 2 ? 'おかしいですね……鎌が、三本に見えます' : 'ふふ……ひっく。もう一杯……いえ、もう一刈り'); }
    if(!G.swing && !api.bossRooted(now)) api.moveBoss(s.w * (.5 + .22 * Math.sin(G.T / 2300)), s.h * (.245 + .02 * Math.sin(G.T / 900)));
    if(!G.hello && G.T > 900){ G.hello = true; say('まだ、残っていますよ……煩悩が'); }
    G.late.filter(l => G.T >= l.at).forEach(l => { G.late = G.late.filter(v => v !== l); l.f(); });
    updateSwing(); updateScythes(); updateBullets(dt, ms);
    if(G.T >= G.next && !G.swing){ const c = PHASE[G.phase]; G.next = G.T + act(c.loops[G.step++ % c.loops.length]) + c.gap; }
  }
  window.NewYearEx = Object.freeze({ start, update, stop, noContact: () => !!(G && (G.swing || G.T < G.calm)), _debug: () => G });
})();
