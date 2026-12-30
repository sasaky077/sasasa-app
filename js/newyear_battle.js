// =========================================================
// ZERAPHIA build2480 — 正月バトル「百八ノ鐘」のステージ本体
// ---------------------------------------------------------
// 60秒のうちにイノリを倒し、最後まで生き残ればクリア（倒せなければ0pt）。
//  ・イノリを倒すと、弾と格子レーザーが止まる。残り時間は光を集めるだけの時間になる。
// 盤面に出る光（小1 / 大5）に触れて集める。
//  ・小さい光は growMs で大きくなり、大きい光は bigLifeMs で消える。
//  ・成長は「戦闘が動いている時間」だけ進む。時間停止ULT（アルノ等）の間は gameLoop が update を呼ばないので育たない。
//    敵の行動停止・足止めの間は育つ（敵だけが取りに来られない）。
//  ・敵が光に触れると光は消える。
//  ・格子レーザーは15秒と45秒の2回（その時刻に発射。予告は gridWarnMs 前から）。
//  ・裏仕様：トイフェルのブラックホールは光を吸い、その時の大きさで獲得する。
// 戦闘エンジン（shooting_core.js）から api を受け取って動く。ここでは state を直接持たない。
// =========================================================
(function(){
  'use strict';
  const SMALL = 1, BIG = 5, NOTICE_MS = 1200; // 敵が光に気づくまでの時間
  let G = null, api = null;

  const rnd = (a, b) => a + Math.random() * (b - a);
  function ensureStyle(){
    if(document.getElementById('newyear-battle-style')) return;
    const st = document.createElement('style');
    st.id = 'newyear-battle-style';
    st.textContent = `
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear"] .shooting-stage{background:#0c1820 !important}
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear"] .shooting-bg{
        background:url('images/event_newyear_bg.webp') center bottom 58px/cover no-repeat,linear-gradient(180deg,#0e2029 0%,#1b3943 58%,#5c5a4a 88%,#a98a55 100%) !important;opacity:1 !important}
      html body #shooting-event-root[data-shooting-stage="shooting_event_newyear"] .shooting-wash{
        background:linear-gradient(180deg,rgba(240,244,240,.30) 0,rgba(240,244,240,.06) 15%,rgba(240,244,240,0) 26%,rgba(240,244,240,0) 82%,rgba(240,244,240,.14) 100%) !important}
      .shooting-mini-enemy.ny-inori:not(.defeated){filter:drop-shadow(0 0 12px rgba(255,236,190,.6))}
      .shooting-mini-enemy.ny-inori.is-cast:not(.defeated){filter:drop-shadow(0 0 16px rgba(255,70,90,.95)) brightness(1.12)}
      #shooting-arena .ny-call{position:absolute;left:0;right:0;top:34%;z-index:32;pointer-events:none;text-align:center;color:#fff3c6;font:900 25px/1.4 "Noto Serif JP",serif;text-shadow:0 0 10px #c98a1c,0 2px 3px #2a1a02;animation:nyCall 2.2s ease-out both}
      #shooting-arena .ny-call small{display:block;font-size:14px;color:#fff}
      @keyframes nyCall{0%{opacity:0}12%,75%{opacity:1}100%{opacity:0}}
      #shooting-event-root .ny-hud .in{display:flex;align-items:center;gap:6px;padding:4px 9px;border-radius:4px;background:rgba(10,24,32,.72);color:#fff0c2;font-size:11px;font-weight:700}
      #shooting-event-root .ny-hud .in i{display:block;width:74px;height:7px;border-radius:4px;background:rgba(255,255,255,.2);overflow:hidden}
      #shooting-event-root .ny-hud .in u{display:block;width:100%;height:100%;border-radius:4px;background:linear-gradient(90deg,#c0503c,#ffd98a);transform-origin:left}
      #shooting-event-root .ny-hud .in.is-down{color:#ffe39a}
      #shooting-event-root .ny-hud .in.is-down i{display:none}
      #shooting-arena .ny-light{position:absolute;left:0;top:0;width:0;height:0;z-index:12;pointer-events:none;will-change:transform}
      #shooting-arena .ny-light i{position:absolute;left:-9px;top:-9px;width:18px;height:18px;border-radius:50%;
        background:radial-gradient(circle,#fff 0 22%,#ffeeb4 42%,rgba(255,214,110,.55) 62%,rgba(255,214,110,0) 74%)}
      #shooting-arena .ny-light b{position:absolute;left:-15px;top:-15px;width:30px;height:30px;border-radius:50%;box-sizing:border-box;border:2px solid rgba(255,232,160,.75);opacity:.8}
      #shooting-arena .ny-light.is-big i{left:-20px;top:-20px;width:40px;height:40px;
        background:radial-gradient(circle,#fff 0 20%,#ffe07a 40%,#ffb62e 58%,rgba(255,170,40,.35) 70%,rgba(255,170,40,0) 78%);animation:nyPulse .7s ease-in-out infinite alternate}
      #shooting-arena .ny-light.is-big b{left:-27px;top:-27px;width:54px;height:54px;border:0;opacity:.95;border-radius:0;
        background:linear-gradient(90deg,transparent 47%,#fff4c8 49% 51%,transparent 53%),linear-gradient(0deg,transparent 47%,#fff4c8 49% 51%,transparent 53%);
        -webkit-mask:radial-gradient(circle,#000 20%,transparent 70%);mask:radial-gradient(circle,#000 20%,transparent 70%)}
      #shooting-arena .ny-light.is-fading{animation:nyBlink .2s steps(2) infinite}
      @keyframes nyPulse{from{transform:scale(.92)}to{transform:scale(1.08)}}
      @keyframes nyBlink{50%{opacity:.25}}
      #shooting-arena .ny-bell{position:absolute;left:0;top:0;width:54px;height:54px;margin:-27px 0 0 -27px;z-index:13;pointer-events:none;
        background:url(images/newyear_bell.webp) center/contain no-repeat;filter:drop-shadow(0 0 10px rgba(255,120,90,.95))}
      #shooting-arena .ny-bell::after{content:"×2";position:absolute;left:50%;top:100%;transform:translateX(-50%);font:900 15px/1 "Cinzel",serif;color:#fff2d0;text-shadow:0 0 6px #d2402f,0 1px 2px #401008}
      #shooting-arena .ny-bell.is-fading{animation:nyBlink .2s steps(2) infinite}
      #shooting-arena .ny-line{position:absolute;z-index:14;pointer-events:none;background:repeating-linear-gradient(var(--d),rgba(255,96,120,.95) 0 10px,transparent 10px 18px)}
      #shooting-arena .ny-line.v{--d:180deg;top:0;bottom:0;width:2px;margin-left:-1px}
      #shooting-arena .ny-line.h{--d:90deg;left:0;right:0;height:2px;margin-top:-1px}
      #shooting-arena .ny-grid.is-soon .ny-line{animation:nyBlink .14s steps(2) infinite}
      #shooting-arena .ny-grid.is-fire .ny-line{background:#fff;box-shadow:0 0 8px 2px rgba(255,40,80,1),0 0 20px 5px rgba(200,20,70,.65)}
      #shooting-arena .ny-grid.is-fire .ny-line.v{width:8px;margin-left:-4px}
      #shooting-arena .ny-grid.is-fire .ny-line.h{height:8px;margin-top:-4px}
      #shooting-arena .ny-pop{position:absolute;left:0;top:0;z-index:30;pointer-events:none;font:900 16px/1 "Cinzel",serif;color:#fff3c6;white-space:nowrap;
        text-shadow:0 0 6px #e09a1c,0 1px 2px rgba(60,36,0,.95);animation:nyPop .8s ease-out forwards}
      #shooting-arena .ny-pop.big{font-size:22px}
      #shooting-arena .ny-pop.lost{color:#e2d6ff;font:700 12px/1 "Noto Serif JP",serif;text-shadow:0 0 6px #6a3fb0,0 1px 2px #1a0b30}
      @keyframes nyPop{0%{opacity:0;margin-top:0}15%{opacity:1}100%{opacity:0;margin-top:-34px}}
      #shooting-event-root .ny-hud{position:absolute;left:10px;top:calc(env(safe-area-inset-top,0px) + 118px);z-index:31;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start;gap:5px;font-family:"Noto Serif JP",serif}
      #shooting-event-root .ny-hud .pt{display:flex;align-items:baseline;gap:5px;padding:5px 11px;border-radius:4px;background:rgba(10,24,32,.72);box-shadow:inset 0 0 0 1px rgba(230,200,130,.7);color:#fff0c2}
      #shooting-event-root .ny-hud .pt b{font:900 21px/1 "Cinzel",serif;font-variant-numeric:tabular-nums}
      #shooting-event-root .ny-hud .pt small{font-size:10px;color:#e6cf98}
      #shooting-event-root .ny-hud .pt em{font:900 14px/1 "Cinzel",serif;font-style:normal;color:#ffb09a}
      .shooting-mini-enemy.ny-faceless:not(.defeated){filter:drop-shadow(0 0 7px rgba(255,235,215,.7))}
    `;
    document.head.appendChild(st);
  }

  function start(a){
    stop();
    api = a; ensureStyle();
    const cfg = api.config || {}, run = api.run || {}, op = api.options || {};
    G = {
      cfg, op, t: 0, lights: [], spawned: 0, nextLight: 700, nextEnemy: 900, enemyN: 0,
      small: 0, big: 0, stolen: 0,
      bellAt: run.bell ? Number(run.bell_at_ms || 0) : 0, bell: null, bellTaken: false,
      inori: null, inoriDown: false, grid: null, gridAt: (cfg.gridAtMs || [15000, 45000]).map(v => v - Number(cfg.gridWarnMs || 2500)), nextVolley: 3600, volleyN: 0, els: []
    };
    const root = api.root();
    if(root){
      const hud = document.createElement('div');
      hud.className = 'ny-hud'; hud.setAttribute('aria-hidden', 'true');
      hud.innerHTML = '<div class="pt"><b>0</b><small>pt</small><em></em></div><div class="in"><span>イノリ</span><i><u></u></i></div>';
      root.appendChild(hud); G.hud = hud; G.els.push(hud);
    }
  }
  function stop(){
    if(!G) return;
    G.lights.forEach(l => l.el.remove());
    if(G.bell) G.bell.el.remove();
    if(G.grid) G.grid.el.remove();
    G.els.forEach(e => e.remove());
    G = null;
  }
  const basePt = () => G ? G.small * SMALL + G.big * BIG : 0;
  function hud(){
    if(!G || !G.hud) return;
    G.hud.querySelector('b').textContent = basePt();
    G.hud.querySelector('em').textContent = G.bellTaken ? '×2' : '';
  }
  function pop(x, y, text, cls){
    const arena = api.arena(); if(!arena) return;
    const e = document.createElement('div');
    e.className = 'ny-pop' + (cls ? ' ' + cls : ''); e.textContent = text;
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    arena.appendChild(e); setTimeout(() => e.remove(), 820);
  }

  // ---------------- 光 ----------------
  function spawnLight(w, h){
    const arena = api.arena(); if(!arena) return;
    const p = api.player();
    let x = 0, y = 0;
    for(let i = 0; i < 8; i++){
      x = rnd(34, w - 34); y = rnd(h * .24, h * .74);
      if(Math.hypot(x - p.x, y - p.y) > 96 && !G.lights.some(l => Math.hypot(x - l.x, y - l.y) < 54)) break;
    }
    if(Math.hypot(x - p.x, y - p.y) < 60) return; // 何もしなくても入る場所には出さない（0ptクリアのため）
    const el = document.createElement('div');
    el.className = 'ny-light'; el.innerHTML = '<b></b><i></i>';
    arena.appendChild(el);
    const l = { x, y, age: 0, big: false, el };
    el.style.transform = `translate3d(${x}px,${y}px,0)`;
    G.lights.push(l); G.spawned++;
  }
  function removeLight(l){ l.el.remove(); G.lights = G.lights.filter(v => v !== l); }
  function take(l){
    if(l.big) G.big++; else G.small++;
    pop(l.x, l.y - 14, '+' + (l.big ? BIG : SMALL), l.big ? 'big' : '');
    removeLight(l); hud();
  }
  function updateLights(dt, w, h){
    const cfg = G.cfg, ms = dt * 1000;
    const growMs = Number(G.op.growMs || cfg.growMs || 3000), life = Number(G.op.bigLifeMs || cfg.bigLifeMs || 5000);
    const max = Number(cfg.maxLights || 90);
    if(G.t >= G.nextLight && G.spawned < max){
      const k = Math.min(1, G.t / 60000);
      G.nextLight = G.t + rnd(.75, 1.25) * (880 - 260 * k);
      if(G.lights.length < 14) spawnLight(w, h);
    }
    const p = api.player(), can = api.canTouch(), hole = api.holes();
    for(const l of G.lights.slice()){
      l.age += ms;
      if(!l.big && l.age >= growMs){ l.big = true; l.age = growMs; l.el.classList.add('is-big'); }
      if(l.big && l.age - growMs >= life){ removeLight(l); continue; }
      if(l.big && l.age - growMs >= life - 1000 && !l.fade){ l.fade = true; l.el.classList.add('is-fading'); }
      if(hole.length){ // 裏仕様：ブラックホール
        const o = hole.reduce((a, b) => Math.hypot(a.x - l.x, a.y - l.y) < Math.hypot(b.x - l.x, b.y - l.y) ? a : b);
        const d = Math.hypot(o.x - l.x, o.y - l.y);
        if(d < 24){ take(l); continue; }
        if(d < w * .62){
          const s = Math.min(d, 210 * dt);
          l.x += (o.x - l.x) / d * s; l.y += (o.y - l.y) / d * s;
          l.el.style.transform = `translate3d(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px,0)`;
        }
      }
      if(can && Math.hypot(p.x - l.x, p.y - l.y) < (l.big ? 32 : 25)) take(l);
    }
  }
  function steal(l, e){
    pop(l.x, l.y, '奪われた', 'lost'); removeLight(l);
    G.stolen++;
  }

  // ---------------- 招福の鈴 ----------------
  function updateBell(dt, w, h){
    if(!G.bell && !G.bellTaken && G.bellAt && G.t >= G.bellAt){
      G.bellAt = 0;
      const el = document.createElement('div'); el.className = 'ny-bell';
      api.arena().appendChild(el);
      G.bell = { x: rnd(60, w - 60), y: rnd(h * .28, h * .56), age: 0, el };
      el.style.translate = `${G.bell.x}px ${G.bell.y}px`;
    }
    const b = G.bell; if(!b) return;
    b.age += dt * 1000;
    b.el.classList.toggle('is-fading', b.age > 5500);
    const p = api.player();
    if(api.canTouch() && Math.hypot(p.x - b.x, p.y - b.y) < 36){ G.bellTaken = true; pop(b.x, b.y, '招福 pt×2', 'big'); b.el.remove(); G.bell = null; hud(); }
    else if(b.age > 7000){ b.el.remove(); G.bell = null; }
  }

  // ---------------- 敵 ----------------
  // フェイスレス：3秒ごとに無限に湧き、近くの光へゆっくり歩いて奪う。撃ってはこない。
  //  取り方は3つ：先に取る／動きを止める／倒してそのすきに取る。同時に出るのは max 体まで（端末が重くならないように）
  const FACELESS = { speed: 27, reach: 26, everyMs: 3000, max: 7 };
  function updateEnemies(dt, now, w, h, frozen){
    const list = api.enemies().filter(e => e && e.nyEnemy === 'faceless' && e.hp > 0 && e.el);
    if(!frozen && G.t >= G.nextEnemy){
      G.nextEnemy = Math.max(G.nextEnemy + FACELESS.everyMs, G.t + 1000);
      const e = list.length < FACELESS.max ? api.spawnEnemy('faceless', now, Number(G.op.enemyHpMul || 1)) : null;
      if(e){
        const side = G.enemyN % 3; // 左 → 右 → 上
        e.nyEnemy = 'faceless'; e.x = side === 0 ? -24 : side === 1 ? w + 24 : rnd(w * .25, w * .75); e.y = side === 2 ? h * .1 : rnd(h * .24, h * .5);
        e.homeX = side === 0 ? w * .2 : side === 1 ? w * .8 : e.x; e.homeY = side === 2 ? h * .3 : e.y;
        e.el.classList.add('ny-faceless'); api.place(e); list.push(e); G.enemyN++;
      }
    }
    const aimed = new Set(); // 何体も同じ光を追わない
    for(const e of list){
      if(!api.moveLocked(e, now)){
        let tx = e.homeX, ty = e.homeY, hit = null, best = 9999;
        const lights = G.bell ? G.lights.concat(G.bell) : G.lights;
        for(const l of lights){ if(aimed.has(l) || l.age < Number(G.op.noticeMs || NOTICE_MS)) continue; const d = Math.hypot(l.x - e.x, l.y - e.y); if(d < best){ best = d; hit = l; } }
        if(hit){ tx = hit.x; ty = hit.y; aimed.add(hit); }
        const d = Math.hypot(tx - e.x, ty - e.y);
        if(d > 2){ const s = Math.min(d, FACELESS.speed * dt); e.x += (tx - e.x) / d * s; e.y += (ty - e.y) / d * s; }
        if(hit && Math.hypot(hit.x - e.x, hit.y - e.y) < FACELESS.reach){
          if(hit === G.bell){ pop(hit.x, hit.y, '奪われた', 'lost'); hit.el.remove(); G.bell = null; }
          else steal(hit, e);
        }
      }
      api.place(e);
    }
  }
  // 即死弾は4発に1発
  function fan(x, y, angle, n, step, speed, seed){
    for(let i = 0; i < n; i++){
      const a = angle + (i - (n - 1) / 2) * step;
      api.shoot(x, y, Math.cos(a) * speed, Math.sin(a) * speed, (i + seed) % 4 === 0);
    }
  }
  function updateInori(now, w, h, frozen){
    if(!G.inori && !G.inoriDown){
      const e = api.spawnEnemy('inori', now, 1); if(!e) return;
      e.nyEnemy = 'inori'; e.x = w / 2; e.y = h * .19; e.el.classList.add('ny-inori'); api.place(e); G.inori = e;
    }
    const e = G.inori; if(!e) return;
    const bar = G.hud && G.hud.querySelector('.in'), rate = Math.max(0, e.hp / Math.max(1, e.hpMax));
    if(rate !== G.inoriRate){ G.inoriRate = rate; if(bar) bar.querySelector('u').style.transform = `scaleX(${rate.toFixed(3)})`; }
    if(e.hp <= 0){ // 撃破：攻撃を全部止めて、残り時間は光を集めるだけにする
      G.inori = null; G.inoriDown = true; G.gridAt = [];
      if(G.grid){ G.grid.el.remove(); G.grid = null; }
      api.clearBullets();
      if(bar){ bar.classList.add('is-down'); bar.querySelector('span').textContent = 'イノリ 撃破'; }
      const c = document.createElement('div'); c.className = 'ny-call'; c.innerHTML = 'イノリ 撃破！<small>残り時間で光を集めよう</small>'; api.arena()?.appendChild(c); setTimeout(() => c.remove(), 2250);
      return;
    }
    if(!api.moveLocked(e, now)){ e.x = w / 2 + Math.sin(G.t / 2400) * w * .12; e.y = h * .19 + Math.sin(G.t / 1100) * 4; }
    api.place(e);
    if(frozen || api.shotLocked(e, now)){ G.nextVolley = Math.max(G.nextVolley, G.t + 300); return; }
    if(G.t < G.nextVolley) return;
    G.nextVolley = G.t + (G.t < 20000 ? 3800 : G.t < 40000 ? 3300 : 2800);
    const n = G.t < 30000 ? 6 : 8;
    fan(e.x, e.y + 10, Math.PI / 2 + Math.sin(G.volleyN * 1.7) * .22, n, 2.3 / (n - 1), 122, G.volleyN++);
  }

  // ---------------- 格子レーザー（即死） ----------------
  function makeGrid(w, h){
    const arena = api.arena(); if(!arena) return;
    const cell = Math.max(84, w / 4), xs = [], ys = [];
    for(let x = rnd(14, cell); x < w; x += cell) xs.push(x);
    for(let y = rnd(14, cell); y < h; y += cell) ys.push(y);
    const el = document.createElement('div'); el.className = 'ny-grid';
    el.innerHTML = xs.map(x => `<i class="ny-line v" style="left:${x.toFixed(1)}px"></i>`).join('') + ys.map(y => `<i class="ny-line h" style="top:${y.toFixed(1)}px"></i>`).join('');
    arena.appendChild(el);
    G.grid = { xs, ys, el, age: 0, fired: false, done: false };
    if(G.inori && G.inori.el) G.inori.el.classList.add('is-cast');
  }
  function updateGrid(dt, now, w, h, frozen){
    const warn = Number(G.cfg.gridWarnMs || 2000);
    if(!G.grid){
      if(G.gridAt.length && G.t >= G.gridAt[0] && !frozen){ G.gridAt.shift(); makeGrid(w, h); }
      return;
    }
    const g = G.grid;
    if(frozen && !g.fired) return; // 敵の行動停止中は発射も止まる
    g.age += dt * 1000;
    if(!g.fired && g.age >= warn - 500) g.el.classList.add('is-soon');
    if(!g.fired && g.age >= warn){ g.fired = true; g.el.classList.remove('is-soon'); g.el.classList.add('is-fire'); }
    if(g.fired && !g.done && g.age < warn + 340){
      const p = api.player();
      if(api.canTouch() && (g.xs.some(x => Math.abs(x - p.x) < 9) || g.ys.some(y => Math.abs(y - p.y) < 9))){ g.done = true; api.killPlayer(now); }
    }
    if(g.age >= warn + 420){ g.el.remove(); G.grid = null; if(G.inori && G.inori.el) G.inori.el.classList.remove('is-cast'); }
  }

  function update(dt, now){
    if(!G || !api) return;
    const s = api.size(); if(!s.w || !s.h) return;
    G.t = api.elapsedMs(now); // 時間停止ULTの間も進む（残り時間と同じ時計）
    const frozen = api.allFrozen(now);
    updateLights(dt, s.w, s.h);
    updateBell(dt, s.w, s.h);
    updateEnemies(dt, now, s.w, s.h, frozen);
    updateInori(now, s.w, s.h, frozen);
    updateGrid(dt, now, s.w, s.h, frozen);
  }
  function result(){ return G ? { small: G.small, big: G.big, stolen: G.stolen, bell: G.bellTaken } : { small: 0, big: 0, stolen: 0, bell: false }; }

  window.NewYearBattle = Object.freeze({ start, update, stop, result, inoriDown: () => !!(G && G.inoriDown), _debug: () => G });
})();
