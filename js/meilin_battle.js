// =========================================================
// ZERAPHIA build2542 — 正月特別降臨「焔羊の眠り姫 メイリン」（火属性）
// ---------------------------------------------------------
//  属性バリア（火）：水と無属性だけ通る。剥がしても、灯の子羊が5秒ごとに駆けつけて張り直す
//  遮蔽壁2段（敵定義 raidBarriers）：貫通しない弾は止まる
//  拘束耐性：吸い寄せ・行動停止が効かない（shooting_core.js breakMeilinRestraint）
//  技
//   鎮座 … 画面の中央奥から動かない。近づくとプレッシャーで突き飛ばされる（ふらついている間だけ近づける）
//   炎の羊 … 自機へ向かって歩いてくる。当たると3秒眠る（連打か被弾で早く起きる）。撃てば消える・墨の壁で止まる
//   炎の輪 … 切れ目のある輪が広がる。切れ目を通って避ける
//   流星   … 炎の弾を8個まわりにためて、1発ずつ高速で自機へ撃ち出す。通常弾なのでチハヤの墨で防げる
//   弾の量は、通常レイドだけ1.3倍（DENSE。超レイドは双子の弾で増えるのでそのまま。10連メテオと炎の羊の数は変えない）
//   突進に当たると3秒麻痺（動けない・通常弾を撃てない。ULTは使える）
//   燃える突進   … 帯で予告してから、大きな羊になってまっすぐ突っ込む。墨の壁に当たると4秒、画面の端なら1.5秒ふらつく
//   3ゲージ目（目覚め）… 流星が WARNING つきの「10連メテオ」（1発1000ダメージ）になる。輪は3重。3回跳ね返る「跳弾突進」と、空へ跳んで4回降ってくる「踏みつけ」を使う
//  戦闘中に技名やセリフの文字は出さない（WARNING・拘束無効・眠りの残り時間だけ）
// 時刻 T は敵が動ける間だけ進む。shooting_core.js から api を受け取って動く。
// =========================================================
(function(){
  'use strict';
  let G = null, api = null;
  const PHASE = {
    1: { puffMs: 2300, puffs: 5, lambs: 4, lambGap: 700, lambSpeed: 74, gap: 1500, loop: ['ring', 'lamb', 'meteor', 'charge'], rings: 1, volleys: 1, lethalMs: 0 },
    2: { puffMs: 2100, puffs: 6, lambs: 5, lambGap: 620, lambSpeed: 84, gap: 1000, loop: ['meteor', 'lamb', 'ring', 'rebound'], rings: 2, volleys: 1, lethalMs: 4200, lethal: 3 },
    3: { puffMs: 1900, puffs: 7, lambs: 6, lambGap: 520, lambSpeed: 94, gap: 700, loop: ['meteor', 'lamb', 'bounce', 'ring', 'lamb', 'stomp'], rings: 3, volleys: 1, doom: true, lethalMs: 3400, lethal: 3 }
  };
  const SEAT = { x: .5, y: .33 }, PRESS_R = 142; // 鎮座する場所と、突き飛ばす半径
  const METEOR = { stock: 8, stockMs: 150, holdMs: 420, shotMs: 105, v: 640, r: 96 }, DOOM = { stock: 10, stockMs: 120, holdMs: 700, shotMs: 150, v: 660, r: 104 }; // DOOM：3ゲージ目の10連メテオ
  const SLEEP_MS = 3000, TAP_MS = 350;
  const WARN_MS = 1050, SPEED = 880, HIT_R = 50, STUN_INK = 4000, STUN_EDGE = 1500, CHARGE_DAMAGE = 380, STOMP_DAMAGE = 340, STOMP_R = 64, KEEP_MS = 5000;
  const LAMB_HP = 420, DENSE = 1.3, PARA_MS = 3000, PARA_SAFE = 1500;
  const more = n => Math.round(n * (G ? G.dense : 1));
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
      /* build2561: 命中の点滅を軽くする（ぼかし影つきの色変えを毎秒18回かけていた。明るさだけにする） */
      ${R} .shooting-boss.shooting-hit-sustained,${R} .shooting-mini-enemy.shooting-hit-sustained{animation:mlHit .13s steps(2,jump-none) infinite!important}
      ${R} .shooting-mini-enemy-hp,${R} .shooting-mini-enemy-hp *{animation:none!important;filter:none!important}
      ${R} .chihaya-inked.chihaya-inked{filter:drop-shadow(0 0 4px rgba(120,190,235,.95))}
      ${R}.zs-lite .shooting-boss.shooting-hit-sustained,${R}.zs-lite .shooting-mini-enemy.shooting-hit-sustained{animation:none!important;filter:none!important}
      ${R}.zs-lite .ml-after,${R}.zs-lite .ml-para svg{display:none!important}
      @keyframes mlHit{0%,100%{filter:none}50%{filter:brightness(1.55)}}
      /* build2557: 遮蔽壁の飾りの動きを止める（10個の無限アニメが毎フレームの重さになっていた。壁そのものは揺れる） */
      ${R} .shooting-ch06-barrier.shooting-ch06-barrier.shooting-ch06-barrier,${R} .shooting-ch06-barrier.shooting-ch06-barrier.shooting-ch06-barrier::before,${R} .shooting-ch06-barrier.shooting-ch06-barrier.shooting-ch06-barrier::after,
      ${R} .shooting-ch06-barrier.shooting-ch06-barrier.shooting-ch06-barrier *,${R} .shooting-ch06-barrier.shooting-ch06-barrier.shooting-ch06-barrier *::before,${R} .shooting-ch06-barrier.shooting-ch06-barrier.shooting-ch06-barrier *::after{animation:none!important}
      #shooting-arena .ml-route{position:absolute!important;left:0!important;top:0!important;z-index:9;pointer-events:none;display:block!important;visibility:visible!important}
      #shooting-arena .ml-warn{position:absolute;left:0;right:0;top:34%;z-index:34;pointer-events:none;text-align:center;color:#fff;padding:12px 0 13px;background:linear-gradient(90deg,transparent,rgba(120,0,16,.86) 22%,rgba(120,0,16,.86) 78%,transparent);animation:mlWarn 1.5s ease-out both}
      #shooting-arena .ml-warn::before,#shooting-arena .ml-warn::after{content:"";position:absolute;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,#ff5a4a 20%,#ffd9a0 50%,#ff5a4a 80%,transparent)}
      #shooting-arena .ml-warn::before{top:0}#shooting-arena .ml-warn::after{bottom:0}
      #shooting-arena .ml-warn b{display:block;font:700 34px/1 "Cinzel",serif;letter-spacing:.2em;text-indent:.2em;color:#ffe9d8;text-shadow:0 0 12px #ff2a2a,0 0 26px #ff2a2a;animation:mlWarnBlink .25s steps(2,end) 5}
      #shooting-arena .ml-warn span{display:block;margin-top:7px;font:900 19px/1 "Noto Serif JP",serif;letter-spacing:.22em;text-indent:.22em;text-shadow:0 1px 4px #000}
      #shooting-arena .ml-edge{position:absolute;inset:0;z-index:33;pointer-events:none;box-shadow:inset 0 0 60px 8px rgba(255,20,30,.55);animation:mlEdge .42s ease-in-out infinite alternate}
      #shooting-arena .ml-orb.is-doom{width:54px;height:54px;margin:-27px 0 0 -27px}
      #shooting-arena .ml-orb.is-doom i{background:radial-gradient(circle,#fff 0 13%,#ffd0c0 24%,#ff3b2e 42%,rgba(170,0,40,.8) 58%,rgba(90,0,60,.35) 70%,transparent 76%)}
      #shooting-arena .ml-orb.is-doom::after{content:"";position:absolute;inset:4px;border-radius:50%;border:2px solid rgba(255,190,170,.85);animation:mlDoom .7s ease-out infinite}
      @keyframes mlDoom{from{transform:scale(.7);opacity:1}to{transform:scale(1.35);opacity:0}}
      @keyframes mlWarn{0%{opacity:0;transform:scaleY(.1)}10%{opacity:1;transform:none}84%{opacity:1;transform:none}100%{opacity:0;transform:scaleY(.1)}}
      @keyframes mlWarnBlink{50%{opacity:.35}}
      @keyframes mlEdge{from{opacity:.35}to{opacity:1}}
      #shooting-arena .ml-press{position:absolute;left:0;top:0;width:284px;height:284px;margin:-142px 0 0 -142px;z-index:6;pointer-events:none;border-radius:50%;box-sizing:border-box;border:1px solid rgba(255,196,120,.34);background:radial-gradient(circle,transparent 58%,rgba(255,120,50,.16) 100%);transition:opacity .3s}
      #shooting-arena .ml-press.is-off{opacity:0}
      #shooting-arena .ml-press i{position:absolute;inset:0;border-radius:50%;border:3px solid #ffd08a;box-sizing:border-box;opacity:0}
      #shooting-arena .ml-press.is-hit i{animation:mlPress .42s ease-out}
      @keyframes mlPress{0%{transform:scale(.35);opacity:1}100%{transform:scale(1.12);opacity:0}}
      #shooting-arena .ml-orb{position:absolute;left:0;top:0;width:40px;height:40px;margin:-20px 0 0 -20px;z-index:21;pointer-events:none}
      #shooting-arena .ml-orb i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#fffbe8 0 20%,#ffd261 34%,#ff7a22 54%,rgba(226,44,16,.55) 68%,transparent 74%);animation:mlOrb .22s ease-out both}
      @keyframes mlOrb{from{transform:scale(2);opacity:0}to{transform:scale(1);opacity:1}}
      #shooting-arena .ml-sleep{position:absolute;left:0;top:0;z-index:33;pointer-events:none}
      #shooting-arena .ml-sleep span{position:absolute;left:0;top:-62px;transform:translateX(-50%);padding:4px 12px;border-radius:4px;background:rgba(40,24,70,.92);color:#fff;font:700 13px/1.35 "Noto Serif JP",serif;white-space:nowrap;text-align:center}
      #shooting-arena .ml-para{position:absolute;left:0;top:0;z-index:33;pointer-events:none}
      #shooting-arena .ml-para svg{position:absolute;left:-50px;top:-50px;width:100px;height:100px;overflow:visible;fill:none;stroke:#fff6b8;stroke-width:2.4;stroke-linejoin:bevel;filter:drop-shadow(0 0 3px #ffd21f) drop-shadow(0 0 8px #ff9d00)}
      #shooting-arena .ml-para path{animation:mlPara .16s steps(2,end) infinite}
      #shooting-arena .ml-para path+path{animation-delay:-.08s;stroke:#ffe04a}
      #shooting-arena .ml-para span{position:absolute;left:0;top:-66px;transform:translateX(-50%);padding:4px 12px;border-radius:4px;background:rgba(84,52,0,.94);color:#fff3b0;font:700 13px/1.35 "Noto Serif JP",serif;white-space:nowrap}
      @keyframes mlPara{0%{opacity:1}50%{opacity:0;transform:scale(1.08) rotate(9deg)}100%{opacity:1}}
      #shooting-arena .ml-dim{position:absolute;inset:0;z-index:8;pointer-events:none;background:radial-gradient(circle at 50% 70%,rgba(30,20,70,.1),rgba(20,14,54,.62));animation:mlIn .4s both}
      #shooting-arena .ml-dizzy{position:absolute;left:0;top:0;z-index:31;pointer-events:none}
      #shooting-arena .ml-dizzy b{position:absolute;left:0;top:-76px;width:0;height:0;transform:scaleY(.36)}
      #shooting-arena .ml-dizzy i{position:absolute;left:-9px;top:-9px;width:18px;height:18px;animation:mlStar 1.15s linear infinite}
      #shooting-arena .ml-dizzy i::before{content:"";position:absolute;inset:0;transform:scaleY(2.7);background:radial-gradient(circle,#fff 0 20%,#ffe08a 45%,#ffab3d);clip-path:polygon(50% 0,61% 36%,98% 36%,68% 58%,79% 95%,50% 72%,21% 95%,32% 58%,2% 36%,39% 36%)}
      #shooting-arena .ml-dizzy i:nth-child(2){animation-delay:-.29s}#shooting-arena .ml-dizzy i:nth-child(3){animation-delay:-.58s}#shooting-arena .ml-dizzy i:nth-child(4){animation-delay:-.86s}
      @keyframes mlStar{from{transform:rotate(0) translateX(46px) rotate(0)}to{transform:rotate(360deg) translateX(46px) rotate(-360deg)}}
      #shooting-arena .ml-resist{position:absolute;left:0;top:0;z-index:32;pointer-events:none}
      #shooting-arena .ml-resist b{position:absolute;left:0;top:-70px;transform:translateX(-50%);padding:3px 11px;border-radius:4px;background:rgba(126,26,24,.94);color:#fff;font:700 13px/1.3 "Noto Serif JP",serif;white-space:nowrap;animation:mlCall 1.2s ease-out both}
      #shooting-arena .ml-mark{position:absolute;left:0;top:0;width:0;height:0;z-index:9;pointer-events:none}
      #shooting-arena .ml-mark i{position:absolute;border-radius:50%}
      #shooting-arena .ml-mark .sh{left:-78px;top:-78px;width:156px;height:156px;background:radial-gradient(circle,rgba(12,2,10,.8) 0,rgba(20,4,14,.62) 34%,rgba(90,14,10,.26) 58%,transparent 72%);animation:mlShade 1s ease-in both}
      #shooting-arena .ml-mark .gl{left:-86px;top:-86px;width:172px;height:172px;background:radial-gradient(circle,transparent 46%,rgba(255,120,40,.6) 56%,rgba(255,70,20,.22) 66%,transparent 74%)}
      #shooting-arena .ml-mark .rg{left:-66px;top:-66px;width:132px;height:132px;box-sizing:border-box;border:2px solid #ffd79a;box-shadow:0 0 12px #ff7a2a,inset 0 0 12px rgba(255,122,42,.8);animation:mlClose 1.05s cubic-bezier(.3,0,.8,.7) both}
      #shooting-arena .ml-mark.is-lock .gl{animation:mlLock .1s linear infinite alternate}
      @keyframes mlShade{from{transform:scale(.45);opacity:.3}to{transform:none;opacity:1}}
      @keyframes mlClose{from{transform:scale(2.3);opacity:0}30%{opacity:1}to{transform:scale(1);opacity:1}}
      @keyframes mlLock{from{opacity:.5}to{opacity:1;transform:scale(1.05)}}
      #shooting-arena .ml-boom{position:absolute;left:0;top:0;width:170px;height:170px;margin:-85px 0 0 -85px;z-index:14;pointer-events:none}
      #shooting-arena .ml-boom i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#fff6dc 0 18%,rgba(255,176,72,.9) 34%,rgba(240,72,28,.5) 60%,transparent 72%);animation:mlBoom .42s ease-out both}
      #shooting-arena .ml-keeper{position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;z-index:20;pointer-events:none;filter:drop-shadow(0 0 8px #ff8a2a) drop-shadow(0 0 3px #fff2c4)}
      #shooting-arena .ml-keeper img{width:100%;height:100%;display:block}
      #shooting-arena .ml-after{position:absolute;left:0;top:0;z-index:10;pointer-events:none}
      #shooting-arena .ml-after img{display:block;opacity:.5;animation:mlAfter .34s ease-out both}
      @keyframes mlBoom{from{transform:scale(.3);opacity:1}to{transform:scale(1.2);opacity:0}}
      @keyframes mlAfter{to{opacity:0}}
      @keyframes mlCall{0%{opacity:0}12%,78%{opacity:1}100%{opacity:0}}
      @keyframes mlIn{from{opacity:0}to{opacity:1}}
    `;
    document.head.appendChild(st);
  }

  function start(a){
    stop(); api = a; ensureStyle();
    ['images/meilin_beast.webp', 'images/meilin_lamb_front.webp', 'images/meilin_lamb.webp', 'images/meilin_lamb_l.webp'].forEach(s => { const i = new Image(); i.src = s; });
    G = { T: 0, dense: api.isSuper() ? 1 : DENSE, puffRest: 0, para: 0, paraEl: null, paraSafe: 0, phase: 1, step: 0, next: 3400, nextPuff: 1500, nextLethal: 3000, puffs: [], lambs: [], wave: null, orbs: [], meteor: null, rings: [], spin: 0, press: null, safe: 0, charge: null, stomp: null, afterAt: 0, keepAt: KEEP_MS, keeper: null, kept: 0, stun: 0, dizzy: null, away: false,
      sleep: 0, sleepEl: null, dim: null, hitsAt: 0, resistAt: 0, el: new Set(), stats: { lambs: 0, rings: 0, meteors: 0, pushes: 0, charges: 0, ink: 0, edge: 0, hit: 0, sleeps: 0 } };
    api.root()?.addEventListener('pointerdown', onTap, true);
  }
  function stop(){
    if(!G) return;
    if(api){ api.root()?.removeEventListener('pointerdown', onTap, true); if(G.sleep > 0 || G.para > 0) api.unlock(); api.hide(false); api.form(false); }
    G.el.forEach(e => e.remove()); G = null;
  }
  function add(cls, html){ const e = document.createElement('div'); e.className = cls; if(html) e.innerHTML = html; api.arena()?.appendChild(e); G.el.add(e); return e; }
  function del(e){ if(e){ e.remove(); if(G) G.el.delete(e); } }
  function flash(e, ms){ setTimeout(() => del(e), ms); return e; }
  const at = (e, x, y) => { e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };

  // ---------------- 火の粉の綿毛 ----------------
  function puff(){
    const c = PHASE[G.phase], b = api.boss();
    const want = c.puffs * G.dense + G.puffRest, cnt = Math.floor(want + 1e-6); G.puffRest = want - cnt; // 端数は次の回へ
    for(let i = 0; i < cnt; i++){
      const a = Math.PI * (.06 + .88 * (i + rnd(.1, .9)) / cnt), v = rnd(58, 104), p = api.shoot(b.x + Math.cos(a) * 26, b.y + 14 + Math.sin(a) * 14, Math.cos(a) * v, Math.sin(a) * v, false);
      if(p) G.puffs.push({ p, vx: Math.cos(a) * v * .72, w: rnd(16, 34), o: Math.random() * 6.28 });
    }
  }
  function updatePuffs(){
    G.puffs = G.puffs.filter(q => q.p.el && api.alive(q.p));
    for(const q of G.puffs) q.p.vx = q.vx + q.w * Math.sin(G.T / 620 + q.o);
    if(G.stun > 0 || G.stomp || G.charge || (G.meteor && G.meteor.doom)) return; // 10連メテオの間は、ほかの弾を出さない
    const c = PHASE[G.phase];
    if(G.T >= G.nextPuff){ G.nextPuff = G.T + c.puffMs; puff(); }
    if(c.lethalMs && G.T >= G.nextLethal){
      G.nextLethal = G.T + c.lethalMs / G.dense; const b = api.boss(), p = api.player(), a = Math.atan2(p.y - b.y, p.x - b.x);
      for(let i = 0; i < c.lethal; i++){ const k = (i - (c.lethal - 1) / 2) * .27; api.shoot(b.x, b.y, Math.cos(a + k) * 192, Math.sin(a + k) * 192, true); }
    }
  }

  // ---------------- 炎の羊：自機へ向かってくる。当たると眠る ----------------
  function startWave(){
    G.wave = { left: PHASE[G.phase].lambs, at: G.T + 350, side: Math.random() < .5 ? 1 : -1 };
  }
  function updateLambs(dt){
    const { w, h } = api.size(), W = G.wave, c = PHASE[G.phase], p = api.player();
    if(W && G.T >= W.at){
      W.at = G.T + c.lambGap; W.left--; W.side = -W.side;
      if(G.lambs.length < 10){
        const x = W.side > 0 ? w * rnd(.72, .97) : w * rnd(.03, .28), e = api.spawnLamb('images/meilin_lamb_front.webp', LAMB_HP);
        if(e){ const y = h * rnd(.2, .36); e.x = x; e.y = y; G.lambs.push({ e, x, y, o: G.T + Math.random() * 400 }); api.place(e); G.stats.lambs++; }
      }
      if(W.left <= 0) G.wave = null;
    }
    const keep = [];
    for(const L of G.lambs){
      const e = L.e; if(!e.el || !(e.hp > 0)) continue;
      const dx = p.x - L.x, dy = p.y - L.y, d = Math.max(1, Math.hypot(dx, dy)), a = Math.atan2(dy, dx) + Math.sin((G.T - L.o) / 520) * (d > 90 ? .5 : 0), v = Math.min(d, c.lambSpeed * dt);
      const nx = L.x + Math.cos(a) * v, ny = L.y + Math.sin(a) * v;
      if(!api.inkHit(L.x, L.y, nx, ny, 18)){ L.x = nx; L.y = ny; } // 墨の壁の手前で止まる
      if(d < 34 && G.T >= G.safe && G.sleep <= 0 && !api.isInvincible() && fallAsleep()){ api.remove(e); G.stats.touched = (G.stats.touched || 0) + 1; continue; }
      e.x = L.x; e.y = L.y - Math.abs(Math.sin((G.T - L.o) / 210)) * 13; api.place(e); keep.push(L);
    }
    G.lambs = keep;
  }
  function fallAsleep(){
    if(!api.canTouch() || api.isLocked()) return false;
    G.sleep = SLEEP_MS; G.hitsAt = api.hits(); G.stats.sleeps++; api.lock();
    G.sleepEl = add('ml-sleep', '<span></span>'); G.dim = add('ml-dim'); return true;
  }
  function onTap(){ if(G && G.sleep > 0) G.sleep -= TAP_MS; }
  function updateSleep(ms){
    if(G.sleep <= 0 && !G.sleepEl) return;
    G.sleep -= ms;
    if(G.sleep <= 0 || api.hits() > G.hitsAt || !api.isLocked()){ wake(); return; }
    const p = api.player(), t = '連打！　' + Math.max(.1, G.sleep / 1000).toFixed(1); at(G.sleepEl, p.x, p.y);
    if(G.sleepEl._t !== t){ G.sleepEl._t = t; G.sleepEl.firstChild.innerHTML = t; }
  }
  function paralyze(){ // 突進に当たった時。連打では短くならない
    if(!api.canTouch() || G.para > 0 || G.T < G.paraSafe) return;
    if(G.sleepEl) wake();
    if(api.isLocked()) return;
    G.para = PARA_MS; G.stats.paras = (G.stats.paras || 0) + 1; api.lock(); api.stopShot(PARA_MS);
    G.paraEl = add('ml-para', '<svg viewBox="-50 -50 100 100"><path d="M-34 -20 -20 -8 -30 4 -14 16M34 -22 20 -10 31 2 15 15M-16 -36 -4 -27 6 -38 18 -28"/><path d="M-36 8 -22 14 -28 28 -10 32M36 6 24 16 29 28 10 34M-24 -30 -12 -20 -20 -10"/></svg><span></span>');
  }
  function endPara(){ if(!G.paraEl) return; G.para = 0; G.paraSafe = G.T + PARA_SAFE; G.safe = Math.max(G.safe, G.T + PARA_SAFE); api.unlock(); api.stopShot(0); del(G.paraEl); G.paraEl = null; }
  function updatePara(ms){
    if(!G.paraEl) return;
    G.para -= ms; if(G.para <= 0 || !api.isLocked()){ endPara(); return; }
    const p = api.player(), t = '麻痺　' + Math.max(.1, G.para / 1000).toFixed(1); at(G.paraEl, p.x, p.y);
    if(G.paraEl._t !== t){ G.paraEl._t = t; G.paraEl.lastChild.textContent = t; }
  }
  function wake(){ G.sleep = 0; G.safe = G.T + 1800; api.unlock(); del(G.sleepEl); del(G.dim); G.sleepEl = G.dim = null; }

  // ---------------- 燃える突進（bounces：画面の端で跳ね返る回数） ----------------
  function route(x, y, a, bounces){
    const { w, h } = api.size(), L = 46, R = w - 46, T = 70, B = h - 92, segs = []; let ux = Math.cos(a), uy = Math.sin(a);
    for(let i = 0; i <= bounces; i++){
      const tx = ux > .001 ? (R - x) / ux : ux < -.001 ? (L - x) / ux : 1e9, ty = uy > .001 ? (B - y) / uy : uy < -.001 ? (T - y) / uy : 1e9, len = Math.max(20, Math.min(tx, ty));
      segs.push({ x, y, ux, uy, len }); x += ux * len; y += uy * len; if(tx < ty) ux = -ux; else uy = -uy;
    }
    return segs;
  }
  // 予告：地面を熱が走る。やわらかく光る道に、火の粉が進む向きへ流れ、直前に白く明滅する
  function heatRoute(segs){
    const { w, h } = api.size(), cv = document.createElement('canvas'), q = 1; cv.className = 'ml-route'; cv.width = Math.round(w * q); cv.height = Math.round(h * q); cv.style.setProperty('width', w + 'px', 'important'); cv.style.setProperty('height', h + 'px', 'important'); api.arena()?.appendChild(cv); G.el.add(cv);
    const L = segs.reduce((a, s) => a + s.len, 0), n = Math.min(90, Math.round(L / 12));
    return { cv, g: cv.getContext('2d'), q, w, h, segs, L, dust: Array.from({ length: n }, () => ({ s: Math.random(), o: (Math.random() + Math.random() - 1) * 50, v: .5 + Math.random() * .9, l: 9 + Math.random() * 24, a: .35 + Math.random() * .65 })) };
  }
  function pointAt(segs, d){ for(const s of segs){ if(d <= s.len) return { x: s.x + s.ux * d, y: s.y + s.uy * d, ux: s.ux, uy: s.uy }; d -= s.len; } const s = segs[segs.length - 1]; return { x: s.x + s.ux * s.len, y: s.y + s.uy * s.len, ux: s.ux, uy: s.uy }; }
  function drawHeat(V, k, fade, from){
    const { g, q, w, h, segs, L } = V, a0 = 1 - fade; g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, w, h); if(a0 <= 0 && segs.length < 2) return;
    const grow = Math.min(1, k / .62), to = L * (1 - Math.pow(1 - grow, 2)), st = from || 0, last = k > .78 ? .5 + .5 * Math.sin((k - .78) / .22 * Math.PI * 7) : 0, A = segs.length > 1 && from ? Math.max(.55, a0) : Math.max(0, a0);
    if(to - st < 2) return;
    const path = () => { g.beginPath(); let d = 0, on = false; for(const s of segs){ const a = Math.max(0, st - d), b = Math.min(s.len, to - d); d += s.len; if(b <= a) continue; if(!on){ g.moveTo(s.x + s.ux * a, s.y + s.uy * a); on = true; } g.lineTo(s.x + s.ux * b, s.y + s.uy * b); } };
    g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
    [[112, .05, '255,60,16'], [94, .07, '255,72,18'], [74, .09, '255,92,24'], [52, .11, '255,124,36'], [30, .13, '255,166,64']].forEach(([lw, al, c]) => { path(); g.lineWidth = lw; g.strokeStyle = `rgba(${c},${(al * A * (.8 + .5 * k + last * 1.1)).toFixed(3)})`; g.stroke(); });
    path(); g.lineWidth = 2 + 3 * last; g.strokeStyle = `rgba(255,232,186,${(A * (.25 + .4 * k + .35 * last)).toFixed(3)})`; g.stroke();
    // 火の粉：道の上を、進む向きへ流れる
    const t = G.T / 1000;
    for(const p of V.dust){
      const d = ((p.s + t * p.v * 340 / L) % 1) * L; if(d < st || d > to) continue; const c = pointAt(segs, d), e = 1 - Math.abs(p.o) / 54, x = c.x - c.uy * p.o, y = c.y + c.ux * p.o, len = p.l * (1 + k);
      g.lineWidth = 1 + 2.2 * e; g.strokeStyle = `rgba(255,${Math.round(150 + 90 * e)},${Math.round(50 + 120 * e)},${(p.a * e * A * (.5 + .5 * k)).toFixed(3)})`; g.beginPath(); g.moveTo(x - c.ux * len, y - c.uy * len); g.lineTo(x, y); g.stroke();
    }
    const glow = (x, y, r, al) => { const z = g.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, `rgba(255,238,200,${al})`); z.addColorStop(.3, `rgba(255,150,60,${al * .6})`); z.addColorStop(1, 'rgba(255,60,10,0)'); g.fillStyle = z; g.fillRect(x - r, y - r, r * 2, r * 2); };
    if(grow < 1){ const c = pointAt(segs, to); glow(c.x, c.y, 66, .85); } // 走る火の先頭
    let d = 0; segs.forEach((s, i) => { d += s.len; if(d <= to + 1 && d >= st) glow(s.x + s.ux * s.len, s.y + s.uy * s.len, i === segs.length - 1 ? 74 + 14 * last : 54, A * (.34 + .3 * last)); }); // 跳ね返る所と、行き着く所
    g.globalCompositeOperation = 'source-over';
  }
  function startCharge(bounces){
    const b = api.boss(), p = api.player(); let a = Math.atan2(Math.max(60, p.y - b.y), p.x - b.x);
    if(bounces && Math.abs(Math.cos(a)) < .34) a = Math.atan2(.94, (b.x > api.size().w / 2 ? -1 : 1) * .34); // まっすぐ下だと往復するだけなので、少し斜めに
    const segs = route(b.x, b.y, a, bounces || 0);
    G.charge = { segs, i: 0, d: 0, at: G.T + WARN_MS + (segs.length - 1) * 200, warn: WARN_MS + (segs.length - 1) * 200, view: heatRoute(segs), run: false, hit: false }; G.stats.charges++;
  }
  function updateCharge(dt, now){
    const c = G.charge; if(!c) return;
    if(!c.run){
      const k = (G.T - c.at + c.warn) / c.warn, s = c.segs[0], m = 16 * Math.sin(Math.min(1, k) * Math.PI / 2); api.setBoss(s.x - s.ux * m, s.y - s.uy * m);
      if(k > .45 && !c.beast){ c.beast = true; api.form(true); }
      drawHeat(c.view, k, 0); if(G.T < c.at) return;
      c.run = true; G.away = true;
    }
    c.fade = (c.fade || 0) + dt; drawHeat(c.view, 1, Math.min(1, c.fade / .5), c.segs.slice(0, c.i).reduce((a, v) => a + v.len, 0) + c.d);
    let left = SPEED * (c.segs.length > 1 ? 1.08 : 1) * dt; const p = api.player();
    while(left > 0){
      const s = c.segs[c.i], d = Math.min(s.len, c.d + left), x0 = s.x + s.ux * c.d, y0 = s.y + s.uy * c.d, x1 = s.x + s.ux * d, y1 = s.y + s.uy * d; left -= Math.max(.01, d - c.d);
      if(api.inkHit(x0, y0, x1, y1, 34)){ G.stats.ink++; crash(STUN_INK); return; }
      const k = Math.max(0, Math.min(1, ((p.x - x0) * (x1 - x0) + (p.y - y0) * (y1 - y0)) / Math.max(1, (x1 - x0) ** 2 + (y1 - y0) ** 2)));
      if(!c.hit && Math.hypot(p.x - x0 - (x1 - x0) * k, p.y - y0 - (y1 - y0) * k) < HIT_R && !api.isInvincible()){ c.hit = true; G.stats.hit++; api.hurt(now, CHARGE_DAMAGE); paralyze(); }
      c.d = d; api.setBoss(x1, y1); after();
      if(d >= s.len){
        if(c.i >= c.segs.length - 1){ G.stats.edge++; crash(STUN_EDGE); return; }
        c.i++; c.d = 0; c.hit = false; ring(6, 78); api.shake();
      }
    }
  }
  function crash(ms){
    if(G.charge) del(G.charge.view.cv); if(G.stomp){ del(G.stomp.mark); G.stomp = null; } G.charge = null; G.stun = ms; api.shake();
    const b = api.boss(); G.dizzy = add('ml-dizzy', '<b><i></i><i></i><i></i><i></i></b>'); at(G.dizzy, b.x, b.y);
  }
  function updateStun(ms){
    if(G.stun <= 0) return;
    G.stun -= ms; const b = api.boss(); at(G.dizzy, b.x, b.y);
    if(G.stun <= 0){ G.stun = 0; del(G.dizzy); G.dizzy = null; api.form(false); G.nextPuff = G.T + 1100; G.next = Math.max(G.next, G.T + 1500); }
  }

  // ---------------- 弾の輪・残像 ----------------
  function ring(n, v, o){ n = more(n); const b = api.boss(), a0 = o == null ? Math.random() * 6.28 : o; for(let i = 0; i < n; i++){ const a = a0 + i / n * 6.283, p = api.shoot(b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 20, Math.cos(a) * v, Math.sin(a) * v, false); if(p) G.puffs.push({ p, vx: Math.cos(a) * v, w: 0, o: 0 }); } }
  function after(){ if(G.T - G.afterAt < 45) return; G.afterAt = G.T; const g = api.ghost(); if(!g) return; const e = add('ml-after', '<img src="' + g.src + '" alt="" style="width:' + g.w + 'px;margin:' + (-g.w / 2) + 'px 0 0 ' + (-g.w / 2) + 'px">'), b = api.boss(); at(e, b.x, b.y); flash(e, 350); }
  // ---------------- 炎の輪：切れ目を通って避ける ----------------
  function startRing(){ const n = PHASE[G.phase].rings, p = api.player(), b = api.boss(), a = Math.atan2(p.y - b.y, p.x - b.x); let s = Math.random() < .5 ? 1 : -1; for(let i = 0; i < n; i++){ G.rings.push({ at: G.T + 450 + i * 720, gap: a + s * rnd(.35, .75) }); s = -s; } return 450 + n * 720; }
  function updateRings(){
    G.rings = G.rings.filter(q => {
      if(G.T < q.at) return true;
      const b = api.boss(), n = more(44), half = .3; G.stats.rings++;
      for(let i = 0; i < n; i++){ const a = i / n * 6.283, d = Math.abs(Math.atan2(Math.sin(a - q.gap), Math.cos(a - q.gap))); if(d < half) continue; const p = api.shoot(b.x + Math.cos(a) * 46, b.y + Math.sin(a) * 46, Math.cos(a) * 138, Math.sin(a) * 138, false); if(p) G.puffs.push({ p, vx: Math.cos(a) * 138, w: 0, o: 0 }); }
      return false;
    });
  }
  // ---------------- 流星：8個ためて、1発ずつ高速で撃ち出す。3ゲージ目は WARNING → 10連メテオ（1発1000ダメージ） ----------------
  function startMeteor(){
    const c = PHASE[G.phase], K = c.doom ? DOOM : { ...METEOR, stock: more(METEOR.stock) }; G.meteor = { K, doom: !!c.doom, left: c.volleys, stocked: 0, next: G.T + (c.doom ? 900 : 250), st: 'stock' };
    if(c.doom){ flash(add('ml-warn', '<b>WARNING</b><span>10連メテオ</span>'), 1500); G.meteor.edge = add('ml-edge'); }
    return (c.doom ? 900 : 0) + c.volleys * (K.stock * (K.stockMs + K.shotMs) + K.holdMs + 250);
  }
  const orbPos = (o, K) => { const b = api.boss(), a = G.spin + o.i / K.stock * 6.283; return { x: b.x + Math.cos(a) * K.r, y: b.y + Math.sin(a) * K.r }; };
  function updateMeteor(){
    G.spin += .0021 * (G.T - (G.spinAt || G.T)); G.spinAt = G.T; const M = G.meteor; if(!M) return; const K = M.K;
    G.orbs.forEach(o => { const q = orbPos(o, K); at(o.el, q.x, q.y); });
    if(G.T < M.next) return;
    if(M.st === 'stock'){
      const o = { el: add('ml-orb' + (M.doom ? ' is-doom' : ''), '<i></i>'), i: M.stocked++ }, q = orbPos(o, K); G.orbs.push(o); at(o.el, q.x, q.y);
      M.next = G.T + K.stockMs; if(M.stocked >= K.stock){ M.st = 'fire'; M.next = G.T + K.holdMs; } return;
    }
    const o = G.orbs.shift(); if(o){
      const q = orbPos(o, K), p = api.player(), t = Math.atan2(p.y - q.y, p.x - q.x); del(o.el);
      api.shoot(q.x, q.y, Math.cos(t) * K.v, Math.sin(t) * K.v, false, M.doom ? 'doom' : true); G.stats.meteors++; M.next = G.T + K.shotMs;
    }
    if(!G.orbs.length){ M.left--; if(M.left <= 0){ del(M.edge); G.meteor = null; } else { M.st = 'stock'; M.stocked = 0; M.next = G.T + 260; } }
  }
  // ---------------- プレッシャー：近づくと突き飛ばす（実際に動かすのは shooting_core.js applyMeilinPressure） ----------------
  const pressing = () => !!(G && !G.charge && !G.stomp && G.stun <= 0 && !G.away);
  function pressure(){ if(!pressing() || !api) return null; const b = api.boss(); return { x: b.x, y: b.y, r: PRESS_R }; }
  function pushed(){ if(!G) return; G.stats.pushes++; const e = G.press; if(e){ e.classList.remove('is-hit'); void e.offsetWidth; e.classList.add('is-hit'); } }
  function updatePress(){ if(!G.press) G.press = add('ml-press', '<i></i>'); const b = api.boss(); at(G.press, b.x, b.y); G.press.classList.toggle('is-off', !pressing()); }

  // ---------------- 3ゲージ目：空から踏みつけ（4回） ----------------
  function startStomp(){ const b = api.boss(); G.stomp = { left: 4, st: 'up', at: G.T, x: b.x, y: b.y, y0: b.y, mark: null }; G.away = true; api.form(true); }
  function updateStomp(now){
    const s = G.stomp; if(!s) return; const t = G.T - s.at, p = api.player(), { w, h } = api.size();
    if(s.st === 'up'){ const k = Math.min(1, t / 340); api.setBoss(s.x, s.y0 - (s.y0 + 150) * k * k); after(); if(k >= 1){ api.hide(true); s.st = 'aim'; s.at = G.T; s.x = p.x; s.y = p.y; s.mark = add('ml-mark', '<i class="gl"></i><i class="sh"></i><i class="rg"></i>'); } return; }
    if(s.st === 'aim'){ // 影が自機を追い、最後の0.45秒は止まる
      const lock = t > 650; if(!lock){ s.x += (p.x - s.x) * .16; s.y += (p.y - s.y) * .16; } else s.mark.classList.add('is-lock');
      s.x = Math.max(50, Math.min(w - 50, s.x)); s.y = Math.max(h * .3, Math.min(h - 80, s.y)); at(s.mark, s.x, s.y); api.setBoss(s.x, -150);
      if(t >= 1100 - 210){ s.st = 'fall'; s.at = G.T; api.hide(false); } return;
    }
    if(s.st === 'fall'){
      const k = Math.min(1, t / 210); api.setBoss(s.x, -150 + (s.y + 150) * k * k); if(k < 1) return;
      del(s.mark); s.mark = null; const e = add('ml-boom', '<i></i>'); at(e, s.x, s.y); flash(e, 430); G.stats.stomps = (G.stats.stomps || 0) + 1;
      if(Math.hypot(p.x - s.x, p.y - s.y) < STOMP_R && !api.isInvincible()){ G.stats.hit++; api.hurt(now, STOMP_DAMAGE); }
      if(api.inkHit(s.x, s.y, s.x + 1, s.y, 40)){ G.stats.ink++; crash(STUN_INK); return; }
      ring(10, 92); api.shake(); s.left--; s.st = 'rest'; s.at = G.T; return;
    }
    if(t >= 380){ if(s.left <= 0){ crash(STUN_EDGE); return; } s.st = 'up'; s.at = G.T; s.y0 = s.y; }
  }
  // ---------------- 灯の子羊：剥がれた属性バリアを張り直す（5秒ごと） ----------------
  function updateKeeper(){
    const K = G.keeper, b = api.boss(), { w } = api.size();
    if(K){
      const k = Math.min(1, (G.T - K.at) / 1000), y = b.y + 20; at(K.el, K.x + (b.x - K.x) * k, y - Math.abs(Math.sin(k * Math.PI * 3)) * 30);
      if(k >= 1){ del(K.el); G.keeper = null; api.restoreBarrier(); G.kept++; }
      return;
    }
    if(G.T < G.keepAt) return; G.keepAt = G.T + KEEP_MS;
    if(!api.barrierDown()) return;
    const left = b.x > w / 2; G.keeper = { at: G.T, x: left ? -30 : w + 30, el: add('ml-keeper', '<img src="images/' + (left ? 'meilin_lamb' : 'meilin_lamb_l') + '.webp" alt="">') };
  }
  function tag(t){ const b = api.boss(), e = add('ml-resist', '<b></b>'); e.firstChild.textContent = t; at(e, b.x, Math.max(120, b.y) - (G.dizzy ? 32 : 0)); flash(e, 1200); }

  // ---------------- 進行 ----------------
  function resisted(){ // 吸い寄せ・行動停止を受けた時
    if(!G || performance.now() < G.resistAt) return; G.resistAt = performance.now() + 1500;
    tag('拘束無効');
  }
  function clearActs(){
    if(G.sleep > 0 || G.sleepEl) wake(); endPara();
    if(G.charge){ del(G.charge.view.cv); G.charge = null; } if(G.stomp){ del(G.stomp.mark); G.stomp = null; } G.orbs.forEach(o => del(o.el)); G.orbs = []; if(G.meteor) del(G.meteor.edge); G.meteor = null; G.rings = []; if(G.keeper){ del(G.keeper.el); G.keeper = null; } api.hide(false);
    G.stun = 0; del(G.dizzy); G.dizzy = null; api.form(false);
    G.lambs.forEach(L => api.remove(L.e)); G.lambs = []; G.wave = null; G.puffs = [];
  }
  function update(dt, now){
    if(!G || !api) return;
    const s = api.size(); if(!s.w || !s.h) return;
    const ms = dt * 1000;
    if(!api.canAct()){ clearActs(); G.next = G.T + 2200; G.nextPuff = G.T + 1000; return; }
    if(api.frozen(now)) return;
    updateSleep(ms); updatePara(ms);
    G.T += ms;
    const ph = Math.max(1, Math.min(3, api.phase()));
    if(ph !== G.phase){ clearActs(); G.phase = ph; G.step = 0; G.next = G.T + 2200; G.nextPuff = G.T + 1000;  }
    updatePress();
    updateStun(ms); updateCharge(dt, now); updateStomp(now); updateKeeper();
    if(!G.charge && !G.stomp && G.stun <= 0){ // 中央に鎮座。突進のあとは戻る
      const tx = s.w * SEAT.x, ty = s.h * SEAT.y + Math.sin(G.T / 900) * 3; api.moveBoss(tx, ty);
      if(G.away && Math.hypot(api.boss().x - tx, api.boss().y - ty) < 26) G.away = false;
    }
    updateRings(); updateMeteor();
    updateLambs(dt); updatePuffs();
    if(G.T < G.next || G.charge || G.stomp || G.stun > 0 || G.away) return;
    const c = PHASE[G.phase], k = c.loop[G.step % c.loop.length];
    if(G.sleep > 0 && k !== 'lamb') return; // 眠っている間は、次の大技を始めない
    G.step++;
    if(k === 'lamb'){ startWave(); G.next = G.T + 900 + c.gap; }
    else if(k === 'ring') G.next = G.T + startRing() + c.gap;
    else if(k === 'meteor') G.next = G.T + startMeteor() + c.gap;
    else if(k === 'stomp'){ startStomp(); G.next = G.T + 7200 + c.gap; }
    else { const n = k === 'bounce' ? 3 : k === 'rebound' ? 1 : 0; startCharge(n); G.next = G.T + 2600 + n * 550 + c.gap; }
  }
  window.MeilinBattle = Object.freeze({ start, update, stop, resisted, noContact: () => true, pressure, pushed, _debug: () => G });
})();
