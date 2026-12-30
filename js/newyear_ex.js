// =========================================================
// ZERAPHIA build2480 — 百八ノ鐘 EX「煩悩を狩る黒き鎌」（難易度：絶望）
// ---------------------------------------------------------
// マグダレーナ（黒椿）。攻撃はすべて即死。3本のゲージごとに激しくなる。
//  ・鎌投げ：赤い線の予告 → その線どおりに大鎌が飛び、弧を描いて戻る
//  ・影縫い：弾が落ちる列を先に見せる → 足元を縫い止める（移動不可）→ 列に即死弾が落ちる
//    縫い止める瞬間に場の弾を消すので、「止まる前に安全な列へ入ったか」だけで決まる
//  ・椿の弾幕：花の形に開く即死弾
// 時刻 T は「敵が動ける間だけ進む時計」。行動停止・時間停止の間は技も予告も止まる。
// 戦闘エンジン（shooting_core.js）から api を受け取って動く。
// =========================================================
(function(){
  'use strict';
  let G = null, api = null;
  const PHASE = {
    1: { gap: 2600, bloomEvery: 3300, petals: 30, speed: 92,  safe: 2, warn: 2100, lock: 1500, loops: ['scythe', 'lock'] },
    2: { gap: 1700, bloomEvery: 2500, petals: 38, speed: 108, safe: 2, warn: 1900, lock: 1500, loops: ['cross', 'lock', 'scythe', 'aim'] },
    3: { gap: 1100, bloomEvery: 2000, petals: 44, speed: 120, safe: 1, warn: 1900, lock: 1500, loops: ['lockScythe', 'cross', 'aim', 'double'] }
  };
  const COLS = 5, SCYTHE_WARN = 1150, SCYTHE_R = 30;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function ensureStyle(){
    if(document.getElementById('newyear-ex-style')) return;
    const st = document.createElement('style'); st.id = 'newyear-ex-style';
    st.textContent = `
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear_ex"] .shooting-stage{background:#1a0a12 !important}
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear_ex"] .shooting-bg{background:url('images/event_newyear_ex_bg.webp') center center/cover no-repeat,linear-gradient(180deg,#1d0a18,#4a1420 70%,#6b2a28) !important;opacity:1 !important}
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear_ex"] .shooting-wash{background:none !important}
      #shooting-arena .nx-path{position:absolute;left:0;top:0;width:100%;height:100%;z-index:6;pointer-events:none;overflow:visible}
      #shooting-arena .nx-path path{fill:none;stroke:#ff4a64;stroke-width:3;stroke-dasharray:12 9;opacity:.95}
      #shooting-arena .nx-path .w{stroke:rgba(220,20,60,.22);stroke-width:78;stroke-dasharray:none;stroke-linecap:round}
      #shooting-arena .nx-path.is-soon path{animation:nxBlink .16s steps(2) infinite}
      #shooting-arena .nx-path.is-fly{opacity:.4}
      #shooting-arena .nx-scythe{position:absolute;left:0;top:0;width:132px;height:132px;margin:-66px 0 0 -66px;z-index:15;pointer-events:none;will-change:transform;
        filter:drop-shadow(0 0 8px rgba(255,40,70,1))}
      #shooting-arena .nx-scythe img{width:100%;height:100%;display:block;animation:nxSpin .42s linear infinite}
      #shooting-arena .nx-col{position:absolute;top:0;bottom:0;z-index:5;pointer-events:none;box-sizing:border-box;border:solid rgba(255,70,95,.85);border-width:0 1px;
        background:repeating-linear-gradient(180deg,rgba(225,20,55,.34) 0 22px,rgba(225,20,55,.16) 22px 44px)}
      #shooting-arena .nx-col.safe{border:0;background:linear-gradient(180deg,rgba(255,232,170,0) 30%,rgba(255,232,170,.26))}
      #shooting-arena .nx-cols.is-soon .nx-col:not(.safe){animation:nxBlink .16s steps(2) infinite}
      #shooting-arena .nx-cols.is-lock .nx-col:not(.safe){background:rgba(190,10,45,.42)}
      #shooting-arena .nx-stitch{position:absolute;left:0;top:0;width:86px;height:86px;margin:-43px 0 0 -43px;z-index:11;pointer-events:none;border-radius:50%;border:2px solid #ff5670;box-sizing:border-box;
        background:repeating-conic-gradient(from 0deg,rgba(20,4,12,.95) 0 3deg,transparent 3deg 45deg);animation:nxStitch .2s ease-out both}
      #shooting-arena .nx-stitch::after{content:"影縫い";position:absolute;left:50%;top:-17px;transform:translateX(-50%);padding:2px 8px;border-radius:3px;background:rgba(120,8,34,.94);color:#fff;font:700 11px/1.3 "Noto Serif JP",serif;white-space:nowrap}
      #shooting-arena .nx-call{position:absolute;left:0;right:0;top:35%;z-index:32;pointer-events:none;text-align:center;color:#fff;font:900 25px/1.2 "Noto Serif JP",serif;letter-spacing:.14em;text-shadow:0 0 10px #d3102f,0 2px 3px #22030c;animation:nxCall 1.1s ease-out both}
      @keyframes nxBlink{50%{opacity:.3}}
      @keyframes nxSpin{to{transform:rotate(-360deg)}}
      @keyframes nxStitch{from{scale:1.8;opacity:0}to{scale:1;opacity:1}}
      @keyframes nxCall{0%{opacity:0}15%,70%{opacity:1}100%{opacity:0}}
    `;
    document.head.appendChild(st);
  }
  function start(a){
    stop(); api = a; ensureStyle();
    G = { T: 0, phase: 1, next: 2200, step: 0, nextBloom: 1300, bloomN: 0, bloomHold: 0, scythes: [], cols: null, stitch: null, late: [], locks: 0, thrown: 0, el: new Set() };
  }
  function stop(){ if(!G) return; if(api) api.unlock(); G.el.forEach(e => e.remove()); G = null; }
  function add(cls, tag){ const e = document.createElement(tag || 'div'); e.className = cls; api.arena()?.appendChild(e); G.el.add(e); return e; }
  function del(e){ if(e){ e.remove(); G.el.delete(e); } }
  function call(t){ const e = add('nx-call'); e.textContent = t; setTimeout(() => { e.remove(); if(G) G.el.delete(e); }, 1150); }
  const later = (ms, f) => G.late.push({ at: G.T + ms, f });

  // ---------------- 鎌 ----------------
  function throwScythe(kind, delay){
    const { w, h } = api.size(), p = api.player(), b = api.boss();
    let pos;
    if(kind === 'left' || kind === 'right'){ // 横：自機の高さを通り、少しずれた高さで戻る
      const s = kind === 'left' ? 1 : -1, y1 = Math.max(h * .32, Math.min(h * .9, p.y)), y2 = y1 + (y1 > h * .62 ? -1 : 1) * 128, x0 = s > 0 ? -60 : w + 60, x1 = s > 0 ? w + 6 : -6;
      pos = u => u < .5 ? { x: x0 + (x1 - x0) * u * 2, y: y1 } : { x: x1 + (x0 - x1) * (u - .5) * 2, y: y1 + (y2 - y1) * Math.min(1, (u - .5) * 8) };
    }else{ // 縦：本体から自機の先まで、輪を描いて戻る（輪の内側と外側が安全）
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.max(150, Math.hypot(dx, dy)), ux = dx / d, uy = dy / d, L = d + 74, side = kind === 'mirror' ? -1 : 1, W = Math.min(96, w * .25);
      pos = u => { const t = u * Math.PI * 2, along = L * (1 - Math.cos(t)) / 2, off = side * W * Math.sin(t); return { x: b.x + ux * along - uy * off, y: b.y + uy * along + ux * off }; };
    }
    const n = 48, pts = Array.from({ length: n + 1 }, (_, i) => pos(i / n)), dd = pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'nx-path'); svg.innerHTML = '<path class="w" d="' + dd + '"/><path d="' + dd + '"/>';
    api.arena()?.appendChild(svg); G.el.add(svg);
    G.scythes.push({ pos, at: G.T + SCYTHE_WARN + (delay || 0), dur: G.phase === 1 ? 2300 : 2000, svg, el: null }); G.thrown++;
  }
  function updateScythes(now){
    const p = api.player();
    for(const s of G.scythes.slice()){
      if(G.T < s.at){ s.svg.classList.toggle('is-soon', s.at - G.T < 380); continue; }
      if(!s.el){ s.el = add('nx-scythe'); s.el.innerHTML = '<img src="images/newyear_ex_scythe.webp" alt="">'; s.svg.classList.remove('is-soon'); s.svg.classList.add('is-fly'); }
      const u = (G.T - s.at) / s.dur;
      if(u >= 1){ del(s.el); del(s.svg); G.scythes = G.scythes.filter(v => v !== s); continue; }
      const q = s.pos(u); s.el.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0)`;
      if(api.canTouch() && Math.hypot(q.x - p.x, q.y - p.y) < SCYTHE_R + 5) api.killPlayer(now);
    }
  }

  // ---------------- 影縫い ----------------
  function startLock(after){
    const c = PHASE[G.phase], { w } = api.size(), cw = w / COLS, p = api.player(), mine = Math.max(0, Math.min(COLS - 1, Math.floor(p.x / cw)));
    // 安全な列は、いまいる列以外から選ぶ。予告の間に歩いて届く距離（2列以内）を必ず1つ入れる
    const near = [0,1,2,3,4].filter(i => i !== mine && Math.abs(i - mine) <= 2), safe = new Set([near[Math.floor(Math.random() * near.length)]]);
    while(safe.size < c.safe){ const i = Math.floor(Math.random() * COLS); if(i !== mine) safe.add(i); }
    const box = add('nx-cols');
    for(let i = 0; i < COLS; i++){ const e = document.createElement('div'); e.className = 'nx-col' + (safe.has(i) ? ' safe' : ''); e.style.left = i * 20 + '%'; e.style.width = '20%'; box.appendChild(e); }
    G.cols = { box, safe, cw, lockAt: G.T + c.warn, end: G.T + c.warn + c.lock, locked: false, rows: 0, after };
    G.bloomHold = G.cols.end + 250; call('影縫い');
    if(G.phase === 1) api.clearBullets(); // 1本目のゲージでは、予告の時点で弾を消して「列へ入る」ことだけに集中させる
  }
  function updateLock(){
    const k = G.cols; if(!k) return;
    if(!k.locked){
      k.box.classList.toggle('is-soon', k.lockAt - G.T < 450);
      if(G.T < k.lockAt) return;
      k.locked = true; k.box.classList.remove('is-soon'); k.box.classList.add('is-lock'); G.locks++;
      api.clearBullets(); api.lock();
      const p = api.player(); G.stitch = add('nx-stitch'); G.stitch.style.translate = p.x + 'px ' + p.y + 'px';
    }
    if(k.rows < 5 && G.T >= k.lockAt + 180 + k.rows * 85){ // 列いっぱいに即死弾を落とす（安全な列との境目は少し空ける）
      for(let i = 0; i < COLS; i++) if(!k.safe.has(i)) for(let j = 0; j < 3; j++) api.shoot(i * k.cw + k.cw * (.24 + .26 * j), -14, 0, 760);
      k.rows++;
    }
    if(G.T >= k.end){ api.unlock(); del(G.stitch); G.stitch = null; del(k.box); G.cols = null; }
  }

  // ---------------- 椿の弾幕 ----------------
  function bloom(){
    const c = PHASE[G.phase], b = api.boss(), n = c.petals, off = G.bloomN++ * .31;
    for(let i = 0; i < n; i++){ const a = off + i / n * Math.PI * 2, v = c.speed * (.74 + .26 * Math.abs(Math.cos(2.5 * (a - off)))); api.shoot(b.x, b.y, Math.cos(a) * v, Math.sin(a) * v); }
  }
  function aim(){
    for(let r = 0; r < 3; r++) later(r * 260, () => { const b = api.boss(), p = api.player(), a = Math.atan2(p.y - b.y, p.x - b.x); for(let i = -2; i <= 2; i++) api.shoot(b.x, b.y, Math.cos(a + i * .2) * 188, Math.sin(a + i * .2) * 188); });
  }

  function act(kind){
    if(kind === 'scythe') throwScythe(Math.random() < .5 ? 'loop' : 'mirror');
    else if(kind === 'double'){ throwScythe('loop'); throwScythe('left', 900); }
    else if(kind === 'cross'){ throwScythe('left'); later(950, () => throwScythe('right')); }
    else if(kind === 'aim') aim();
    else startLock();
    if(kind === 'lockScythe') later(PHASE[G.phase].warn + PHASE[G.phase].lock - 550, () => throwScythe('loop')); // ほどけた直後に鎌が来る（予告は縫われている間から見える）
    return kind === 'lock' ? 3700 : kind === 'lockScythe' ? 5600 : kind === 'aim' ? 900 : kind === 'scythe' ? 2600 : 3800;
  }
  function clearActs(){
    api.unlock(); G.scythes.forEach(s => { del(s.el); del(s.svg); }); G.scythes = [];
    if(G.cols) del(G.cols.box); G.cols = null; del(G.stitch); G.stitch = null; G.late = []; G.bloomHold = 0;
  }
  function update(dt, now){
    if(!G || !api) return;
    const s = api.size(); if(!s.w || !s.h) return;
    if(!api.canAct()){ if(G.cols || G.scythes.length || G.late.length) clearActs(); G.next = G.T + 1300; G.nextBloom = G.T + 900; return; } // PHASE移行・交代の間
    if(api.frozen(now)) return;
    G.T += dt * 1000;
    const ph = Math.max(1, Math.min(3, api.phase()));
    if(ph !== G.phase){ clearActs(); G.phase = ph; G.step = 0; G.next = G.T + 1300; G.nextBloom = G.T + 900; call(ph === 2 ? '二の鎌' : '散華'); }
    if(!api.bossRooted(now)) api.moveBoss(s.w * (.5 + .2 * Math.sin(G.T / 2600)), s.h * (.245 + .015 * Math.sin(G.T / 900)));
    G.late.filter(l => G.T >= l.at).forEach(l => { G.late = G.late.filter(v => v !== l); l.f(); });
    updateLock(); updateScythes(now);
    if(G.T >= G.next){ const c = PHASE[G.phase]; G.next = G.T + act(c.loops[G.step++ % c.loops.length]) + c.gap; }
    if(G.T >= G.nextBloom && G.T >= G.bloomHold){ G.nextBloom = G.T + PHASE[G.phase].bloomEvery; bloom(); }
  }
  window.NewYearEx = Object.freeze({ start, update, stop, _debug: () => G });
})();
