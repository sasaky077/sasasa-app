// =========================================================
// build2456: ミニゲーム「ノーツ・オブ・ゼラフィア」（テスト版）
//   ― 夜空の切なさを楽しむ、星空のリズムゲーム ―
// ---------------------------------------------------------
// ・管理者パネルの「テスト：ノーツ・オブ・ゼラフィア」から開く。window.openNotesOfZeraphia()
//   （build2454〜2455 の「ビーツ・オブ・ゼラフィア」を作り直したもの。beats_of_zeraphia.js は使わない）
// ・星空に浮かぶ光の道（遠近感のあるワインディングロード）を、遠くから手前へ光の粒（ノーツ）が流れてくる。
//   道は4本の光の筋。手前の光の輪に来た瞬間に、その筋の色のボタン（月・薔薇・空・翠）をタップ。
// ・指を離さずにボタンの上を滑らせると、指が入ったボタンがそのまま反応する（タップと同じ判定）。
// ・判定：PERFECT ±45ms / GOOD ±90ms / NICE ±140ms / それより外・押し忘れは MISS。
// ・「星明かり」：MISSすると星明かりが弱まり、道の先が夜に溶けて遠くのノーツが見えにくくなる。PERFECT・GOODで戻る。
// ・曲と譜面は、ディスク・パッションと同じもの（window.ZeraphiaRhythmSong。disc_passion.js）。
// ・描画は canvas（空・道・ノーツ・光）。ボタン・文字は HTML。PCはキーボード D F J K でも押せる。
// =========================================================
(function(){
  'use strict';
  const ROOT_ID = 'noz-root';
  const WIN = { perfect:45, good:90, nice:140 };
  const SCORE = { perfect:1000, good:600, nice:300, miss:0 };
  const LOOKAHEAD_MS = 2100;
  const K_DEPTH = 7;
  const LIGHT = { start:100, miss:-14, perfect:+5, good:+2, nice:0 };
  // 淡い4色（月の金・薔薇・夜明けの空・翠）
  const COLORS = [
    { name:'月',  rgb:[255,228,160], key:'d' },
    { name:'薔薇', rgb:[255,168,196], key:'f' },
    { name:'空',  rgb:[160,196,255], key:'j' },
    { name:'翠',  rgb:[160,238,208], key:'k' }
  ];
  const rgba = (c, a) => `rgba(${c.rgb[0]},${c.rgb[1]},${c.rgb[2]},${a})`;
  const LANE_U = [-0.75, -0.25, 0.25, 0.75];

  let root = null, game = null, level = 1, useSaved = false;
  const held = new Map(); // 指（pointerId／キー）→ 押さえているボタン
  let canvas = null, ctx = null, bg = null, W = 0, H = 0, DPR = 1;
  let stars = [], motes = [], shoot = null;
  const S = () => window.ZeraphiaRhythmSong;

  // ---------------------------------------------------------
  // 見た目（HTML）
  // ---------------------------------------------------------
  function css(){
    if(document.getElementById('noz-style')) return;
    const st = document.createElement('style'); st.id = 'noz-style';
    st.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147482500;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:#03040d;color:#f2f4ff;
  font-family:"Cormorant Garamond","Cinzel","Noto Serif JP","Hiragino Mincho ProN",serif}
#${ROOT_ID} *{box-sizing:border-box}
#${ROOT_ID} canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#${ROOT_ID} .nz-hud{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 12px);display:flex;align-items:flex-start;justify-content:space-between;padding:0 16px;z-index:5;pointer-events:none}
#${ROOT_ID} .nz-score small{display:block;font-size:9px;letter-spacing:.45em;color:rgba(220,228,255,.55)}
#${ROOT_ID} .nz-score b{font-size:19px;letter-spacing:.18em;font-weight:400;color:rgba(248,250,255,.92);text-shadow:0 0 12px rgba(170,190,255,.45)}
#${ROOT_ID} .nz-right{display:flex;align-items:center;gap:12px;pointer-events:auto}
#${ROOT_ID} .nz-light{display:flex;align-items:center;gap:7px;font-family:"Noto Serif JP",serif;font-size:10px;color:rgba(230,236,255,.7);letter-spacing:.15em}
#${ROOT_ID} .nz-light i{display:block;width:64px;height:2px;background:rgba(255,255,255,.12)}
#${ROOT_ID} .nz-light i b{display:block;height:100%;width:100%;background:rgba(240,244,255,.9);box-shadow:0 0 8px rgba(200,215,255,.9);transition:width .3s}
#${ROOT_ID} .nz-x{width:34px;height:34px;border-radius:50%;border:1px solid rgba(220,228,255,.35);background:rgba(255,255,255,.03);color:rgba(240,244,255,.8);font-size:14px;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
#${ROOT_ID} .nz-combo{position:absolute;left:0;right:0;top:26%;text-align:center;z-index:4;pointer-events:none;opacity:0;transition:opacity .3s}
#${ROOT_ID} .nz-combo.on{opacity:1}
#${ROOT_ID} .nz-combo b{display:block;font-size:38px;font-weight:300;line-height:1;color:rgba(250,251,255,.85);text-shadow:0 0 18px rgba(170,190,255,.7)}
#${ROOT_ID} .nz-combo small{font-size:9px;letter-spacing:.5em;color:rgba(210,220,255,.55)}
#${ROOT_ID} .nz-jt{position:absolute;left:50%;top:57%;transform:translateX(-50%);font-size:24px;font-style:italic;font-weight:400;letter-spacing:.2em;white-space:nowrap;pointer-events:none;z-index:4;animation:nzJt .7s ease-out forwards}
#${ROOT_ID} .nz-jt.perfect{color:rgba(255,246,220,.95);text-shadow:0 0 16px rgba(255,225,160,.9)}
#${ROOT_ID} .nz-jt.good{color:rgba(220,232,255,.9);text-shadow:0 0 14px rgba(160,196,255,.85)}
#${ROOT_ID} .nz-jt.nice{color:rgba(220,250,236,.85);text-shadow:0 0 12px rgba(160,238,208,.8)}
#${ROOT_ID} .nz-jt.miss{color:rgba(170,176,200,.55);text-shadow:none}
@keyframes nzJt{0%{transform:translate(-50%,6px);opacity:0;filter:blur(4px)}22%{transform:translate(-50%,0);opacity:1;filter:blur(0)}70%{opacity:1}100%{transform:translate(-50%,-16px);opacity:0;filter:blur(2px)}}
#${ROOT_ID} .nz-pads{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 20px);display:flex;justify-content:center;gap:12px;z-index:6;touch-action:none}
#${ROOT_ID} .nz-pad{width:74px;height:74px;border-radius:50%;padding:0;position:relative;border:1px solid rgba(var(--c),.55);
  background:radial-gradient(circle at 50% 50%,rgba(var(--c),.16) 0,rgba(var(--c),.06) 55%,rgba(255,255,255,.02) 100%);
  box-shadow:0 0 18px rgba(var(--c),.18),inset 0 0 16px rgba(var(--c),.14);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:box-shadow .12s,background .12s,transform .08s}
#${ROOT_ID} .nz-pad::before{content:"";position:absolute;inset:14px;border-radius:50%;border:1px solid rgba(var(--c),.28)}
#${ROOT_ID} .nz-pad::after{content:"";position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:rgba(var(--c),.95);box-shadow:0 0 10px 3px rgba(var(--c),.7)}
#${ROOT_ID} .nz-pad.down{transform:scale(.95);background:radial-gradient(circle at 50% 50%,rgba(var(--c),.42) 0,rgba(var(--c),.14) 60%,rgba(255,255,255,.03) 100%);
  box-shadow:0 0 30px rgba(var(--c),.55),inset 0 0 22px rgba(var(--c),.4)}
#${ROOT_ID} .nz-card{position:absolute;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(3,4,13,.35)}
#${ROOT_ID} .nz-card-in{width:min(84vw,330px);padding:28px 22px 20px;text-align:center;border:1px solid rgba(220,228,255,.18);
  background:linear-gradient(180deg,rgba(30,36,80,.38),rgba(8,10,28,.55));backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 0 50px rgba(120,140,255,.12)}
#${ROOT_ID} .nz-title{font-size:12px;letter-spacing:.6em;color:rgba(220,228,255,.6);margin-left:.6em}
#${ROOT_ID} .nz-title b{display:block;font-size:30px;letter-spacing:.2em;font-weight:300;color:rgba(250,251,255,.95);margin:8px 0 4px .2em;text-shadow:0 0 22px rgba(180,195,255,.6)}
#${ROOT_ID} .nz-sub{font-family:"Noto Serif JP",serif;font-size:10px;letter-spacing:.35em;color:rgba(210,220,255,.5);margin:2px 0 18px}
#${ROOT_ID} .nz-howto{font-family:"Noto Serif JP",serif;font-size:11.5px;line-height:1.9;color:rgba(232,236,255,.78);text-align:left;margin:0 0 16px}
#${ROOT_ID} .nz-howto i{display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 2px;vertical-align:0}
#${ROOT_ID} .nz-lv{display:flex;gap:6px}
#${ROOT_ID} .nz-btn{display:block;width:100%;padding:11px 0;margin-top:8px;border:1px solid rgba(220,228,255,.28);background:rgba(255,255,255,.04);color:rgba(240,244,255,.9);
  font-family:"Noto Serif JP",serif;font-size:13px;letter-spacing:.2em}
#${ROOT_ID} .nz-btn.on{border-color:rgba(255,238,200,.7);background:rgba(255,236,190,.12);box-shadow:0 0 14px rgba(255,225,160,.25)}
#${ROOT_ID} .nz-btn.main{border-color:rgba(200,214,255,.55);background:rgba(170,190,255,.14);box-shadow:0 0 18px rgba(160,180,255,.25);letter-spacing:.4em}
#${ROOT_ID} .nz-res{display:grid;grid-template-columns:1fr auto;gap:5px 10px;font-size:15px;margin:10px 0 16px;text-align:left;color:rgba(235,240,255,.85)}
#${ROOT_ID} .nz-res span:nth-child(odd){letter-spacing:.15em;font-size:13px}
#${ROOT_ID} .nz-big{font-size:28px;letter-spacing:.18em;font-weight:300;color:rgba(250,251,255,.95);text-shadow:0 0 16px rgba(180,195,255,.55);margin:6px 0}
#${ROOT_ID} .nz-loading{position:absolute;left:0;right:0;top:44%;text-align:center;z-index:9;font-size:11px;letter-spacing:.7em;color:rgba(220,228,255,.6);animation:nzBlink 1.4s ease-in-out infinite}
@keyframes nzBlink{50%{opacity:.3}}
`;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------
  // 画面
  // ---------------------------------------------------------
  function open(){
    if(root) return;
    if(!S()){ alert('曲のデータを読み込めませんでした（disc_passion.js が必要です）'); return; }
    css();
    root = document.createElement('div'); root.id = ROOT_ID;
    root.innerHTML = `<canvas></canvas>
      <div class="nz-hud"><div class="nz-score"><small>SCORE</small><b data-score>0000000</b></div>
        <div class="nz-right"><div class="nz-light">星明かり<i><b data-light></b></i></div><button type="button" class="nz-x" data-close aria-label="とじる">✕</button></div></div>
      <div class="nz-combo" data-combo><b data-combo-n>0</b><small>COMBO</small></div>
      <div class="nz-pads">${COLORS.map((c, i) => `<button type="button" class="nz-pad" data-pad="${i}" style="--c:${c.rgb.join(',')}" aria-label="${c.name}"></button>`).join('')}</div>`;
    document.body.appendChild(root);
    canvas = root.querySelector('canvas'); ctx = canvas.getContext('2d');
    resize(); window.addEventListener('resize', resize);
    syncMainBgm();
    root.querySelector('[data-close]').addEventListener('click', close);
    // ボタン：押さえている間は光る。指を離さずに別のボタンへ滑らせると、入ったボタンがそのまま反応する
    const pads = root.querySelector('.nz-pads');
    const laneAt = (x, y) => { const el = document.elementFromPoint(x, y); const b = el && el.closest && el.closest('[data-pad]'); return b && root.contains(b) ? Number(b.dataset.pad) : -1; };
    pads.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-pad]'); if(!b) return;
      e.preventDefault();
      try{ b.releasePointerCapture(e.pointerId); }catch(_){}
      const lane = Number(b.dataset.pad);
      held.set('p' + e.pointerId, lane); paintHeld(); press(lane);
    });
    root.addEventListener('pointermove', e => {
      const key = 'p' + e.pointerId; if(!held.has(key)) return;
      const lane = laneAt(e.clientX, e.clientY);
      if(lane === held.get(key)) return;
      held.set(key, lane); paintHeld();
      if(lane >= 0) press(lane);
    });
    const up = e => { if(held.delete('p' + e.pointerId)) paintHeld(); };
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp);
    idleLoop();
    showTitle();
  }
  function close(){
    if(!root) return;
    stopGame(); cancelAnimationFrame(idleRaf);
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', resize);
    held.clear();
    root.remove(); root = null; canvas = null; ctx = null; bg = null;
    syncMainBgm();
  }
  function syncMainBgm(){ try{ if(typeof window.syncMainBgmToHome === 'function') window.syncMainBgmToHome(); }catch(_){} }
  function onKey(e){
    if(!root || e.repeat) return;
    const i = COLORS.findIndex(c => c.key === String(e.key).toLowerCase()); if(i < 0) return;
    held.set('k' + i, i); paintHeld(); press(i);
  }
  function onKeyUp(e){ const i = COLORS.findIndex(c => c.key === String(e.key).toLowerCase()); if(i >= 0 && held.delete('k' + i)) paintHeld(); }
  function paintHeld(){
    if(!root) return;
    const on = new Set(held.values());
    root.querySelectorAll('[data-pad]').forEach(b => b.classList.toggle('down', on.has(Number(b.dataset.pad))));
  }
  const $ = s => root.querySelector(s);
  function card(html){
    const old = root.querySelector('.nz-card'); if(old) old.remove();
    const el = document.createElement('div'); el.className = 'nz-card';
    el.innerHTML = `<div class="nz-card-in">${html}</div>`;
    root.appendChild(el); return el;
  }
  function showTitle(){
    const saved = S().savedNotes && S().savedNotes();
    const dot = c => `<i style="background:${rgba(COLORS[c], 1)};box-shadow:0 0 6px ${rgba(COLORS[c], .9)}"></i>`;
    const el = card(`
      <div class="nz-title">NOTES of<b>ZERAPHIA</b></div><div class="nz-sub">夜空に、音を灯す</div>
      <p class="nz-howto">星の海に浮かぶ道を、光の音が渡ってくる。<br>
      手前の光の輪に届いた瞬間に、その色のボタン（${dot(0)}${dot(1)}${dot(2)}${dot(3)}）に触れて。<br>
      指を離さずに滑らせれば、触れたボタンがそのまま応える。<br>
      音を取りこぼすと<span style="color:#fff">星明かり</span>が弱まり、道の先が夜に溶けていく。</p>
      <div class="nz-lv">${S().levels.map((n, i) => `<button type="button" class="nz-btn${!useSaved && i === level ? ' on' : ''}" data-lv="${i}">${n}</button>`).join('')}</div>
      ${saved ? `<button type="button" class="nz-btn${useSaved ? ' on' : ''}" data-saved>譜面エディタで保存した譜面</button>` : ''}
      <button type="button" class="nz-btn main" data-start>START</button>`);
    const paint = () => {
      el.querySelectorAll('[data-lv]').forEach(b => b.classList.toggle('on', !useSaved && Number(b.dataset.lv) === level));
      const sv = el.querySelector('[data-saved]'); if(sv) sv.classList.toggle('on', useSaved);
    };
    el.querySelectorAll('[data-lv]').forEach(b => b.addEventListener('click', () => { level = Number(b.dataset.lv); useSaved = false; paint(); }));
    const sv = el.querySelector('[data-saved]'); if(sv) sv.addEventListener('click', () => { useSaved = true; paint(); });
    el.querySelector('[data-start]').addEventListener('click', () => { el.remove(); startGame(); });
  }

  // ---------------------------------------------------------
  // 曲・効果音
  // ---------------------------------------------------------
  function makeSong(){
    const el = new Audio(S().src);
    el.preload = 'auto'; el.volume = 0.9; el.setAttribute('playsinline', '');
    const clk = { ms:0, lastPerf:0, started:false, failed:false };
    el.addEventListener('error', () => { clk.failed = true; });
    return {
      el, clk,
      play(){ const r = el.play(); if(r && r.catch) r.catch(() => { clk.failed = true; }); },
      now(){
        const p = performance.now(), dt = clk.lastPerf ? Math.min(100, p - clk.lastPerf) : 0; clk.lastPerf = p;
        if(!el.paused && el.readyState >= 2){
          const raw = el.currentTime * 1000;
          if(!clk.started){ clk.started = true; clk.ms = raw; }
          else { const pred = clk.ms + dt; clk.ms = Math.abs(raw - pred) > 60 ? raw : pred + (raw - pred) * 0.15; }
        }
        return clk.ms;
      },
      ended(){ return el.ended; },
      stop(){ try{ el.pause(); el.removeAttribute('src'); el.load(); }catch(_){} }
    };
  }
  // 触れた時の音：グラスハープのような、短く澄んだ音
  function makeSfx(){
    const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return null;
    const ac = new AC(); const g0 = ac.createGain(); g0.gain.value = 0.22; g0.connect(ac.destination);
    const NOTE = [76, 79, 83, 88];
    function bell(midi, peak, dec){
      const t = ac.currentTime;
      [1, 2.01, 3.02].forEach((m, k) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12) * m;
        const pk = peak / (1 + k * 2.2);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec / (1 + k * 0.6));
        o.connect(g); g.connect(g0); o.start(t); o.stop(t + dec + 0.05);
      });
    }
    return { ac, tap:(c) => bell(NOTE[c], 0.3, 0.45), close:() => { try{ ac.close(); }catch(_){} } };
  }

  // ---------------------------------------------------------
  // ゲーム
  // ---------------------------------------------------------
  function startGame(){
    stopGame();
    const song = makeSong(), sfx = makeSfx();
    const slots = S().slotsMs;
    const src = useSaved && S().savedNotes() ? S().savedNotes() : S().autoNotes(level);
    const chart = src.map(([slot, color]) => ({ slot, t: slots[slot], lane: color, judged:null, jAt:0 }));
    game = { song, sfx, chart, raf:0, score:0, combo:0, maxCombo:0, light:LIGHT.start, lightShown:LIGHT.start,
      count:{ perfect:0, good:0, nice:0, miss:0 }, ended:false, waitMs:0, lastPerf:performance.now(), fx:[], sparks:[], lanePulse:[0,0,0,0],
      endT: chart.length ? chart[chart.length - 1].t + 2500 : 3000 };
    if(sfx){ try{ sfx.ac.resume(); }catch(_){} }
    song.play(); setLoading(true); updateHud();
    cancelAnimationFrame(idleRaf);
    game.raf = requestAnimationFrame(loop);
  }
  function stopGame(){
    if(!game) return;
    cancelAnimationFrame(game.raf);
    game.song.stop(); if(game.sfx) game.sfx.close();
    game = null; setLoading(false);
  }
  function setLoading(on){
    if(!root) return;
    let el = root.querySelector('.nz-loading');
    if(on && !el){ el = document.createElement('div'); el.className = 'nz-loading'; el.textContent = 'LOADING'; root.appendChild(el); }
    if(!on && el) el.remove();
  }
  function loop(){
    if(!game || !root) return;
    const g = game;
    if(!g.song.clk.started){
      const p = performance.now(); g.waitMs += p - g.lastPerf; g.lastPerf = p;
      g.song.now();
      if(g.song.clk.failed || g.waitMs > 8000){ stopGame(); showError(); return; }
      draw(0, null); g.raf = requestAnimationFrame(loop); return;
    }
    setLoading(false);
    const now = g.song.now();
    for(const n of g.chart){
      if(n.judged) continue;
      if(now - n.t > WIN.nice) judge(n, 'miss', now); else break;
    }
    g.lightShown += (g.light - g.lightShown) * 0.08;
    draw(now, g);
    if(!g.ended && (now > g.endT || g.song.ended())){ g.ended = true; setTimeout(showResult, 900); }
    g.raf = requestAnimationFrame(loop);
  }
  function press(lane){
    if(!game || game.ended || !game.song.clk.started) return;
    const now = game.song.now();
    game.lanePulse[lane] = 1;
    let best = null, bestD = Infinity;
    for(const n of game.chart){
      if(n.judged) continue;
      const d = n.t - now;
      if(d > WIN.nice) break;
      if(n.lane !== lane) continue;
      if(Math.abs(d) <= WIN.nice && Math.abs(d) < bestD){ best = n; bestD = Math.abs(d); }
    }
    if(!best) return;
    const kind = bestD <= WIN.perfect ? 'perfect' : bestD <= WIN.good ? 'good' : 'nice';
    if(game.sfx) game.sfx.tap(lane);
    judge(best, kind, now);
  }
  function judge(n, kind, now){
    const g = game; if(!g) return;
    n.judged = kind; n.jAt = now;
    g.count[kind]++;
    g.score += SCORE[kind] + (kind === 'miss' ? 0 : Math.min(g.combo, 100) * 5);
    if(kind === 'miss') g.combo = 0; else { g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); }
    g.light = Math.max(0, Math.min(100, g.light + LIGHT[kind]));
    if(kind !== 'miss'){
      const t = performance.now();
      g.fx.push({ lane: n.lane, t, kind });
      const cnt = kind === 'perfect' ? 14 : 8;
      for(let i = 0; i < cnt; i++) g.sparks.push({ lane: n.lane, t, dx: (Math.random() - .5) * 1.6, dy: -(0.6 + Math.random() * 1.4), r: 0.8 + Math.random() * 1.6, life: 600 + Math.random() * 600 });
    }
    const jt = document.createElement('div'); jt.className = 'nz-jt ' + kind; jt.textContent = kind;
    root.querySelectorAll('.nz-jt').forEach(e => e.remove());
    root.appendChild(jt); setTimeout(() => jt.remove(), 750);
    updateHud();
  }
  function updateHud(){
    if(!root || !game) return;
    $('[data-score]').textContent = String(game.score).padStart(7, '0');
    $('[data-combo-n]').textContent = game.combo;
    $('[data-combo]').classList.toggle('on', game.combo >= 5);
    $('[data-light]').style.width = game.light + '%';
  }

  // ---------------------------------------------------------
  // 描画
  // ---------------------------------------------------------
  function resize(){
    if(!canvas) return;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = root.clientWidth; H = root.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    buildSky();
  }
  // 動かない空（夜空のグラデーション・星雲・天の川）は一度だけ描いておく
  function buildSky(){
    bg = document.createElement('canvas'); bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext('2d'); b.setTransform(DPR, 0, 0, DPR, 0, 0);
    const sky = b.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#03040f'); sky.addColorStop(0.45, '#0a0e2a'); sky.addColorStop(0.75, '#0d1034'); sky.addColorStop(1, '#05061a');
    b.fillStyle = sky; b.fillRect(0, 0, W, H);
    const neb = (x, y, r, c, a) => { const g = b.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); b.fillStyle = g; b.fillRect(x - r, y - r, r * 2, r * 2); };
    neb(W * 0.2, H * 0.2, W * 0.7, '90,80,200', 0.16);
    neb(W * 0.85, H * 0.38, W * 0.6, '60,140,200', 0.11);
    neb(W * 0.5, H * 0.62, W * 0.8, '140,90,190', 0.08);
    // 天の川（斜めの淡い帯と、細かい星）
    b.save(); b.translate(W * 0.5, H * 0.3); b.rotate(-0.55);
    const mw = b.createLinearGradient(0, -H * 0.09, 0, H * 0.09);
    mw.addColorStop(0, 'rgba(180,190,255,0)'); mw.addColorStop(0.5, 'rgba(200,205,255,.09)'); mw.addColorStop(1, 'rgba(180,190,255,0)');
    b.fillStyle = mw; b.fillRect(-W, -H * 0.09, W * 2, H * 0.18);
    for(let i = 0; i < 520; i++){
      const x = (Math.random() - 0.5) * W * 2, y = (Math.random() + Math.random() - 1) * H * 0.07;
      b.fillStyle = `rgba(230,234,255,${(Math.random() * 0.5 + 0.1).toFixed(2)})`; b.fillRect(x, y, 0.8, 0.8);
    }
    b.restore();
    for(let i = 0; i < 260; i++){
      b.fillStyle = `rgba(235,238,255,${(Math.random() * 0.35 + 0.05).toFixed(2)})`; b.fillRect(Math.random() * W, Math.random() * H, 0.9, 0.9);
    }
    stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.95, r: Math.random() * 1.2 + 0.5, p: Math.random() * 6.28, sp: 500 + Math.random() * 1500 }));
    motes = Array.from({ length: 26 }, () => ({ x: Math.random() * W, y: Math.random() * H, vy: 0.05 + Math.random() * 0.12, r: Math.random() * 1.6 + 0.6, p: Math.random() * 6.28 }));
  }
  const S1 = 1 / (1 + K_DEPTH);
  function geo(){
    const horizonY = H * 0.27, judgeY = H - (Math.min(160, H * 0.2) + 26);
    return { horizonY, judgeY, roadHalf: W * 0.44 };
  }
  function proj(z, G){
    const s = 1 / (1 + K_DEPTH * Math.max(-0.12, z));
    const k = (s - S1) / (1 - S1);
    return { y: G.horizonY + (G.judgeY - G.horizonY) * k, s: Math.max(0.015, k) };
  }
  function curveAt(now){ return 0.5 * Math.sin(now / 3400) + 0.25 * Math.sin(now / 1500 + 1.3); }
  function centerX(z, cv){ return W / 2 + cv * W * 0.6 * z * z; }

  let idleRaf = 0;
  function idleLoop(){ if(!root || game) return; draw(performance.now() * 0.6, null); idleRaf = requestAnimationFrame(idleLoop); }

  function glowDot(x, y, r, c, a){
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function draw(now, g){
    if(!ctx || !bg) return;
    const G = geo(), t = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const light = g ? g.lightShown / 100 : 1;
    // またたく星（星明かりが弱いと、星も少し暗い）
    for(const st of stars){
      const a = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t / st.sp + st.p))) * (0.45 + 0.55 * light);
      glowDot(st.x, st.y, st.r * 3.2, '225,232,255', a * 0.5);
      ctx.fillStyle = `rgba(245,247,255,${a.toFixed(2)})`; ctx.fillRect(st.x - st.r / 2, st.y - st.r / 2, st.r, st.r);
    }
    // 流れ星（ときどき）
    if(!shoot && Math.random() < 0.004) shoot = { x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.25, t };
    if(shoot){
      const k = (t - shoot.t) / 900;
      if(k > 1) shoot = null;
      else {
        const x = shoot.x - k * 160, y = shoot.y + k * 70;
        const gr = ctx.createLinearGradient(x, y, x + 60, y - 26);
        gr.addColorStop(0, `rgba(255,255,255,${(0.8 * (1 - k)).toFixed(2)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = gr; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 60, y - 26); ctx.stroke();
      }
    }
    // 漂う光の粒
    for(const m of motes){
      m.y -= m.vy; if(m.y < -5){ m.y = H + 5; m.x = Math.random() * W; }
      glowDot(m.x + Math.sin(t / 2000 + m.p) * 6, m.y, m.r * 4, '200,210,255', 0.12 * (0.5 + 0.5 * Math.sin(t / 900 + m.p)));
    }

    // 光の道
    const cv = curveAt(now);
    const slotAt = S().slotAt;
    const slotNow = g ? slotAt(now) : now / 300;
    const lookSlots = g ? slotAt(now + LOOKAHEAD_MS) - slotNow : LOOKAHEAD_MS / 300;
    const N = 60, pts = [];
    for(let i = 0; i <= N; i++){
      const z = 1 - i / N * 1.08;
      const p = proj(z, G);
      pts.push({ z, y: p.y, cx: centerX(Math.max(0, z), cv), hw: G.roadHalf * p.s, s: p.s });
    }
    const vis = 0.22 + light * 0.85;
    // 道の面：ごく淡い光のヴェール（手前ほど少し明るい）
    for(let i = 0; i < N; i++){
      const a = pts[i], b = pts[i + 1], zm = (a.z + b.z) / 2;
      let al = 0.035 + 0.075 * (1 - Math.max(0, Math.min(1, zm)));
      if(zm > vis) al *= Math.max(0, 1 - (zm - vis) / 0.15);
      ctx.fillStyle = `rgba(170,185,255,${al.toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(a.cx - a.hw, a.y); ctx.lineTo(a.cx + a.hw, a.y); ctx.lineTo(b.cx + b.hw, b.y); ctx.lineTo(b.cx - b.hw, b.y); ctx.closePath(); ctx.fill();
    }
    // 道の縁：やわらかく光る細い線（遠い所と、星明かりの届かない所は消える）
    const strokeU = (u, alpha, width, blur) => {
      ctx.save(); ctx.lineWidth = width; ctx.lineCap = 'round';
      if(blur){ ctx.shadowColor = 'rgba(190,205,255,.9)'; ctx.shadowBlur = blur; }
      for(let i = 0; i < N; i++){
        const a = pts[i], b = pts[i + 1], zm = (a.z + b.z) / 2;
        let al = alpha * Math.min(1, (1.02 - zm) / 0.25);
        if(zm > vis) al *= Math.max(0, 1 - (zm - vis) / 0.12);
        if(al <= 0.01) continue;
        ctx.strokeStyle = `rgba(225,232,255,${al.toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(a.cx + u * a.hw, a.y); ctx.lineTo(b.cx + u * b.hw, b.y); ctx.stroke();
      }
      ctx.restore();
    };
    strokeU(-1, 0.55, 1.4, 8); strokeU(1, 0.55, 1.4, 8);
    // 4本の光の筋：拍ごとに小さな星の粒が並ぶ（流れてくる）
    for(let sl = Math.ceil(slotNow); sl < slotNow + lookSlots; sl++){
      const z = (sl - slotNow) / lookSlots; if(z < 0 || z > vis + 0.05) continue;
      const p = proj(z, G), cx = centerX(z, cv), hw = G.roadHalf * p.s;
      const bar = sl % 6 === 0;
      const fade = Math.min(1, (1.02 - z) / 0.3) * (z > vis ? Math.max(0, 1 - (z - vis) / 0.05) : 1);
      for(let l = 0; l < 4; l++){
        ctx.fillStyle = rgba(COLORS[l], ((bar ? 0.38 : 0.16) * fade).toFixed(3));
        const r = Math.max(0.6, (bar ? 2.2 : 1.4) * p.s * 1.6);
        ctx.beginPath(); ctx.arc(cx + LANE_U[l] * hw, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
      if(bar){
        ctx.strokeStyle = `rgba(220,228,255,${(0.08 * fade).toFixed(3)})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx - hw, p.y); ctx.lineTo(cx + hw, p.y); ctx.stroke();
      }
    }
    // 道の果ての星（消失点）
    glowDot(pts[0].cx, pts[0].y, 26, '220,228,255', 0.35 * Math.min(1, light + 0.2));

    // 判定の光の輪
    const jp = proj(0, G), jcx = centerX(0, cv), jhw = G.roadHalf * jp.s;
    const lg = ctx.createLinearGradient(jcx - jhw, 0, jcx + jhw, 0);
    lg.addColorStop(0, 'rgba(230,236,255,0)'); lg.addColorStop(0.15, 'rgba(230,236,255,.55)'); lg.addColorStop(0.85, 'rgba(230,236,255,.55)'); lg.addColorStop(1, 'rgba(230,236,255,0)');
    ctx.save(); ctx.shadowColor = 'rgba(200,215,255,.9)'; ctx.shadowBlur = 10;
    ctx.strokeStyle = lg; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(jcx - jhw, jp.y); ctx.lineTo(jcx + jhw, jp.y); ctx.stroke(); ctx.restore();
    const pulse = g ? g.lanePulse : [0, 0, 0, 0];
    for(let l = 0; l < 4; l++){
      const x = jcx + LANE_U[l] * jhw, rw = jhw * 0.17, c = COLORS[l];
      ctx.save(); ctx.shadowColor = rgba(c, .9); ctx.shadowBlur = 8 + pulse[l] * 14;
      ctx.strokeStyle = rgba(c, (0.4 + pulse[l] * 0.5).toFixed(2)); ctx.lineWidth = 1 + pulse[l];
      ctx.beginPath(); ctx.ellipse(x, jp.y, rw, rw * 0.3, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      if(pulse[l] > 0.02) glowDot(x, jp.y, rw * 1.8, c.rgb.join(','), 0.25 * pulse[l]);
      if(g) pulse[l] *= 0.88;
    }

    // ノーツ：光の粒（白い芯・淡い色の光・道に落ちる光の楕円）
    if(g){
      const list = [];
      for(const n of g.chart){
        const z = (n.t - now) / LOOKAHEAD_MS;
        if(z > 1.02) break;
        if(n.judged && n.judged !== 'miss') continue;
        if(z < -0.12) continue;
        list.push([z, n]);
      }
      for(let i = list.length - 1; i >= 0; i--){
        const [z, n] = list[i];
        const p = proj(z, G), cx = centerX(Math.max(0, z), cv), hw = G.roadHalf * p.s;
        const x = cx + LANE_U[n.lane] * hw, y = p.y, c = COLORS[n.lane];
        let alpha = z <= vis ? 1 : Math.max(0, 1 - (z - vis) / 0.08);
        if(z > 0.9) alpha *= Math.max(0, (1.02 - z) / 0.12);
        const missed = n.judged === 'miss';
        if(missed) alpha *= Math.max(0, 0.6 - (now - n.jAt) / 500);
        if(alpha <= 0.01) continue;
        const R = Math.max(2.5, 20 * p.s);
        const col = missed ? '150,155,180' : c.rgb.join(',');
        // 道に落ちる光
        ctx.save(); ctx.globalAlpha = alpha;
        const eg = ctx.createRadialGradient(x, y, 0, x, y, R * 1.9);
        eg.addColorStop(0, `rgba(${col},.35)`); eg.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(x, y, R * 1.9, R * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        // 光の輪（道に寝かせた）
        ctx.strokeStyle = `rgba(${col},.75)`; ctx.lineWidth = Math.max(0.8, 1.6 * p.s + 0.4);
        ctx.beginPath(); ctx.ellipse(x, y, R, R * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
        // 浮かぶ光の粒
        const fy = y - R * 0.55;
        const og = ctx.createRadialGradient(x, fy, 0, x, fy, R * 1.1);
        og.addColorStop(0, missed ? 'rgba(200,204,220,.7)' : 'rgba(255,255,255,.95)'); og.addColorStop(0.25, `rgba(${col},.85)`); og.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = og; ctx.fillRect(x - R * 1.1, fy - R * 1.1, R * 2.2, R * 2.2);
        ctx.restore();
      }
      // 触れた時：光の輪が広がり、星屑が舞い上がる
      g.fx = g.fx.filter(f => t - f.t < 600);
      for(const f of g.fx){
        const k = (t - f.t) / 600, x = jcx + LANE_U[f.lane] * jhw, c = COLORS[f.lane];
        const r = jhw * (0.16 + k * 0.42);
        ctx.strokeStyle = rgba(c, ((1 - k) * 0.8).toFixed(2)); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(x, jp.y, r, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
        glowDot(x, jp.y - 10, jhw * 0.3 * (1 - k * 0.5), c.rgb.join(','), 0.35 * (1 - k));
      }
      g.sparks = g.sparks.filter(sp => t - sp.t < sp.life);
      for(const sp of g.sparks){
        const k = (t - sp.t) / sp.life, x = jcx + LANE_U[sp.lane] * jhw + sp.dx * 40 * k, y = jp.y - 8 + sp.dy * 90 * k;
        glowDot(x, y, sp.r * 3, COLORS[sp.lane].rgb.join(','), 0.7 * (1 - k));
        ctx.fillStyle = `rgba(255,255,255,${(0.9 * (1 - k)).toFixed(2)})`; ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      }
    }
    // 星明かりが届かない所は、道・光の筋・ノーツが遠くから淡く消える（上の各描画で vis を使う）
  }

  function showError(){
    const el = card(`<div class="nz-title">NOTES of<b>ZERAPHIA</b></div><p class="nz-howto">曲を読み込めませんでした。通信の状態を確かめて、もう一度お試しください。</p>
      <button type="button" class="nz-btn main" data-back>もどる</button>`);
    el.querySelector('[data-back]').addEventListener('click', () => { el.remove(); idleLoop(); showTitle(); });
  }
  function showResult(){
    if(!root || !game) return;
    const g = game, total = g.chart.length;
    const rate = total ? Math.round((g.count.perfect * 100 + g.count.good * 70 + g.count.nice * 40) / total) : 0;
    const rank = rate >= 95 ? 'S' : rate >= 85 ? 'A' : rate >= 70 ? 'B' : rate >= 50 ? 'C' : 'D';
    const res = { score:g.score, count:Object.assign({}, g.count), maxCombo:g.maxCombo, light:Math.round(g.light) };
    stopGame(); idleLoop();
    const el = card(`
      <div class="nz-title">RESULT<b>RANK ${rank}</b></div>
      <div class="nz-big">${String(res.score).padStart(7, '0')}</div>
      <div class="nz-res">
        <span>PERFECT</span><span>${res.count.perfect}</span>
        <span>GOOD</span><span>${res.count.good}</span>
        <span>NICE</span><span>${res.count.nice}</span>
        <span>MISS</span><span>${res.count.miss}</span>
        <span>MAX COMBO</span><span>${res.maxCombo}</span>
        <span>星明かり</span><span>${res.light}%</span>
      </div>
      <button type="button" class="nz-btn main" data-retry>もう一度</button>
      <button type="button" class="nz-btn" data-title>タイトルへ</button>
      <button type="button" class="nz-btn" data-close2>とじる</button>`);
    el.querySelector('[data-retry]').addEventListener('click', () => { el.remove(); startGame(); });
    el.querySelector('[data-title]').addEventListener('click', () => { el.remove(); showTitle(); });
    el.querySelector('[data-close2]').addEventListener('click', close);
  }

  window.openNotesOfZeraphia = open;
  window.NotesOfZeraphia = Object.freeze({ open, close, _game: () => game, _now: () => game ? game.song.now() : 0 });
})();
