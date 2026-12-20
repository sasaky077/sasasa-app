// =========================================================
// build2454: ミニゲーム「ビーツ・オブ・ゼラフィア」（テスト版）
// ---------------------------------------------------------
// ・管理者パネルの「テスト：ビーツ・オブ・ゼラフィア」から開く。window.openBeatsOfZeraphia()
// ・遠くの地平線から手前へ、くねくね曲がる道（ワインディングロード）の上をディスクが流れてくる。
//   道は4車線。ディスクが手前の判定ラインに来た瞬間に、同じ車線・同じ色のボタン（黄・赤・青・緑）をタップ。
// ・判定：PERFECT ±45ms / GOOD ±90ms / NICE ±140ms / それより外・押し忘れは MISS。
// ・「灯（ともしび）」：MISSすると灯りが減り、道の先が闇に沈んで遠くのディスクが見えにくくなる。
//   PERFECT・GOOD で灯りが戻る（トラッシュの代わり。仮の仕組み）。
// ・曲と譜面は、ディスク・パッションと同じもの（window.ZeraphiaRhythmSong。disc_passion.js）。
//   お任せ譜面（やさしい／ふつう／むずかしい）か、ディスク・パッションの譜面エディタで保存した譜面で遊ぶ。
// ・描画は canvas（道・ディスク・光）。ボタン・文字は HTML。
// ・PCで試す時はキーボード D F J K でも押せる。
// =========================================================
(function(){
  'use strict';
  const ROOT_ID = 'boz-root';
  const WIN = { perfect:45, good:90, nice:140 };
  const SCORE = { perfect:1000, good:600, nice:300, miss:0 };
  const LOOKAHEAD_MS = 2000;   // 地平線から判定ラインまでにかかる時間
  const K_DEPTH = 7;           // 遠近の強さ（大きいほど遠くが小さい）
  const LIGHT = { start:100, miss:-14, perfect:+5, good:+2, nice:0 };
  const COLORS = [
    { name:'黄', base:'#f4c21c', light:'#ffe680', dark:'#a87a00', glow:'255,214,80',  key:'d' },
    { name:'赤', base:'#e2343f', light:'#ff8b8b', dark:'#8f1220', glow:'255,90,100',  key:'f' },
    { name:'青', base:'#2f6ff0', light:'#8fb4ff', dark:'#143a9a', glow:'90,150,255',  key:'j' },
    { name:'緑', base:'#2fbf55', light:'#9af0a8', dark:'#11722c', glow:'90,230,130',  key:'k' }
  ];
  const LANE_U = [-0.75, -0.25, 0.25, 0.75]; // 車線の中心（道の半分の幅に対する位置）

  let root = null, game = null, level = 1, useSaved = false;
  let canvas = null, ctx = null, W = 0, H = 0, DPR = 1;
  let stars = [];

  const S = () => window.ZeraphiaRhythmSong;

  // ---------------------------------------------------------
  // 見た目（HTML部分）
  // ---------------------------------------------------------
  function css(){
    if(document.getElementById('boz-style')) return;
    const st = document.createElement('style'); st.id = 'boz-style';
    st.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147482500;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:#05040f;color:#fff;
  font-family:"Cinzel","Noto Serif JP","Hiragino Mincho ProN",serif}
#${ROOT_ID} *{box-sizing:border-box}
#${ROOT_ID} canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#${ROOT_ID} .bz-hud{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 10px);display:flex;align-items:flex-start;justify-content:space-between;padding:0 14px;z-index:5;pointer-events:none}
#${ROOT_ID} .bz-score small{display:block;font-size:9px;letter-spacing:.35em;color:#d9b96a}
#${ROOT_ID} .bz-score b{font-size:20px;letter-spacing:.12em;font-weight:500;color:#fff5dc;text-shadow:0 0 10px rgba(255,210,120,.45)}
#${ROOT_ID} .bz-right{display:flex;align-items:center;gap:10px;pointer-events:auto}
#${ROOT_ID} .bz-light{display:flex;align-items:center;gap:6px;font-family:"Noto Serif JP",serif;font-size:11px;color:#ffe3a3;letter-spacing:.1em}
#${ROOT_ID} .bz-light i{display:block;width:70px;height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}
#${ROOT_ID} .bz-light i b{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff9a3c,#ffe7a0);box-shadow:0 0 8px #ffc86a;transition:width .25s}
#${ROOT_ID} .bz-x{width:36px;height:36px;border-radius:50%;border:1.5px solid rgba(255,230,180,.5);background:rgba(10,8,24,.5);color:#ffeccc;font-size:16px}
#${ROOT_ID} .bz-combo{position:absolute;left:0;right:0;top:27%;text-align:center;z-index:4;pointer-events:none;opacity:0;transition:opacity .15s}
#${ROOT_ID} .bz-combo.on{opacity:1}
#${ROOT_ID} .bz-combo b{display:block;font-size:40px;font-weight:500;line-height:1;color:#fff;text-shadow:0 0 16px rgba(150,120,255,.8)}
#${ROOT_ID} .bz-combo small{font-size:10px;letter-spacing:.4em;color:#cdbcff}
#${ROOT_ID} .bz-jt{position:absolute;left:50%;top:58%;transform:translateX(-50%);font-size:30px;font-style:italic;font-weight:600;letter-spacing:.08em;white-space:nowrap;pointer-events:none;z-index:4;animation:bzJt .55s ease-out forwards}
#${ROOT_ID} .bz-jt.perfect{color:#ffe7a0;text-shadow:0 0 14px rgba(255,190,80,.95),0 0 2px #fff}
#${ROOT_ID} .bz-jt.good{color:#a9d4ff;text-shadow:0 0 12px rgba(80,150,255,.9)}
#${ROOT_ID} .bz-jt.nice{color:#a6f0b6;text-shadow:0 0 12px rgba(60,200,110,.9)}
#${ROOT_ID} .bz-jt.miss{color:#9a95b8;text-shadow:0 0 8px rgba(0,0,0,.9)}
@keyframes bzJt{0%{transform:translateX(-50%) scale(1.4);opacity:0}18%{transform:translateX(-50%) scale(1);opacity:1}75%{opacity:1}100%{transform:translate(-50%,-20px);opacity:0}}
#${ROOT_ID} .bz-pads{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);display:flex;justify-content:center;gap:10px;z-index:6}
#${ROOT_ID} .bz-pad{width:76px;height:76px;border-radius:50%;padding:0;position:relative;border:2px solid rgba(255,255,255,.75);
  background:radial-gradient(circle at 50% 38%,var(--l) 0,var(--b) 48%,var(--d) 100%);box-shadow:0 0 0 4px rgba(10,8,24,.65),0 0 18px rgba(var(--g),.45),inset 0 -6px 10px rgba(0,0,0,.35);transition:transform .05s,filter .05s}
#${ROOT_ID} .bz-pad::before{content:"";position:absolute;inset:9px;border-radius:50%;border:1.5px solid rgba(255,255,255,.45)}
#${ROOT_ID} .bz-pad::after{content:"";position:absolute;left:26%;top:12%;width:48%;height:22%;border-radius:50%;background:rgba(255,255,255,.5)}
#${ROOT_ID} .bz-pad.down{transform:scale(.93);filter:brightness(1.35)}
#${ROOT_ID} .bz-card{position:absolute;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(4,3,12,.55)}
#${ROOT_ID} .bz-card-in{width:min(86vw,340px);padding:26px 20px 18px;text-align:center;background:linear-gradient(180deg,rgba(26,20,52,.96),rgba(10,8,24,.97));border:1px solid rgba(217,185,106,.6);box-shadow:0 0 40px rgba(120,90,220,.35)}
#${ROOT_ID} .bz-title{font-size:13px;letter-spacing:.55em;color:#d9b96a;margin-left:.55em}
#${ROOT_ID} .bz-title b{display:block;font-size:30px;letter-spacing:.14em;font-weight:500;color:#fff5dc;margin:6px 0 2px;text-shadow:0 0 18px rgba(170,140,255,.6)}
#${ROOT_ID} .bz-sub{font-size:9px;letter-spacing:.4em;color:#9d93c9;margin:0 0 14px}
#${ROOT_ID} .bz-howto{font-family:"Noto Serif JP",serif;font-size:12px;line-height:1.8;color:#e6defa;text-align:left;margin:0 0 14px}
#${ROOT_ID} .bz-howto i{display:inline-block;width:10px;height:10px;border-radius:50%;margin:0 1px;vertical-align:-1px}
#${ROOT_ID} .bz-lv{display:flex;gap:6px}
#${ROOT_ID} .bz-btn{display:block;width:100%;padding:12px 0;margin-top:8px;border:1px solid rgba(217,185,106,.7);background:linear-gradient(180deg,#5b3fb0,#2b1d63);color:#fff5dc;font-family:"Noto Serif JP",serif;font-size:14px;letter-spacing:.12em}
#${ROOT_ID} .bz-btn.sub{background:transparent;border-color:rgba(217,185,106,.4);font-size:13px}
#${ROOT_ID} .bz-btn.on{background:linear-gradient(180deg,#d9b96a,#9c7a32);color:#1a1230}
#${ROOT_ID} .bz-res{display:grid;grid-template-columns:1fr auto;gap:4px 10px;font-size:15px;margin:10px 0 14px;text-align:left}
#${ROOT_ID} .bz-res .p{color:#ffe7a0}#${ROOT_ID} .bz-res .g{color:#a9d4ff}#${ROOT_ID} .bz-res .n{color:#a6f0b6}#${ROOT_ID} .bz-res .m{color:#9a95b8}
#${ROOT_ID} .bz-big{font-size:30px;letter-spacing:.1em;color:#fff5dc;text-shadow:0 0 14px rgba(255,210,120,.5);margin:6px 0}
#${ROOT_ID} .bz-loading{position:absolute;left:0;right:0;top:44%;text-align:center;z-index:9;font-size:13px;letter-spacing:.5em;color:#d9b96a;animation:bzBlink 1s ease-in-out infinite}
@keyframes bzBlink{50%{opacity:.35}}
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
      <div class="bz-hud"><div class="bz-score"><small>SCORE</small><b data-score>0000000</b></div>
        <div class="bz-right"><div class="bz-light">灯<i><b data-light></b></i></div><button type="button" class="bz-x" data-close aria-label="とじる">✕</button></div></div>
      <div class="bz-combo" data-combo><b data-combo-n>0</b><small>COMBO</small></div>
      <div class="bz-pads">${COLORS.map((c, i) => `<button type="button" class="bz-pad" data-pad="${i}" style="--l:${c.light};--b:${c.base};--d:${c.dark};--g:${c.glow}" aria-label="${c.name}"></button>`).join('')}</div>`;
    document.body.appendChild(root);
    canvas = root.querySelector('canvas'); ctx = canvas.getContext('2d');
    resize(); window.addEventListener('resize', resize);
    syncMainBgm();
    root.querySelector('[data-close]').addEventListener('click', close);
    root.querySelectorAll('[data-pad]').forEach(b => {
      const i = Number(b.dataset.pad);
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); press(i); });
      const up = () => b.classList.remove('down');
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
    window.addEventListener('keydown', onKey);
    stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.24, r: Math.random() * 1.3 + 0.3, p: Math.random() * 6.28 }));
    idleLoop();
    showTitle();
  }
  function close(){
    if(!root) return;
    stopGame();
    cancelAnimationFrame(idleRaf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    root.remove(); root = null; canvas = null; ctx = null;
    syncMainBgm();
  }
  function syncMainBgm(){ try{ if(typeof window.syncMainBgmToHome === 'function') window.syncMainBgmToHome(); }catch(_){} }
  function resize(){
    if(!canvas) return;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = root.clientWidth; H = root.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  }
  function onKey(e){
    if(!root || e.repeat) return;
    const i = COLORS.findIndex(c => c.key === String(e.key).toLowerCase());
    if(i < 0) return;
    const b = root.querySelector(`[data-pad="${i}"]`);
    if(b){ b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 90); }
    press(i);
  }
  const $ = s => root.querySelector(s);
  function card(html){
    const old = root.querySelector('.bz-card'); if(old) old.remove();
    const el = document.createElement('div'); el.className = 'bz-card';
    el.innerHTML = `<div class="bz-card-in">${html}</div>`;
    root.appendChild(el); return el;
  }
  function showTitle(){
    const saved = S().savedNotes && S().savedNotes();
    const dot = c => `<i style="background:${COLORS[c].base};box-shadow:0 0 6px ${COLORS[c].base}"></i>`;
    const el = card(`
      <div class="bz-title">BEATS of<b>ZERAPHIA</b></div><div class="bz-sub">TEST VERSION</div>
      <p class="bz-howto">遠くから、道の上をディスクが流れてくる。<br>
      手前の光のラインに来た瞬間に、その車線の色のボタン（${dot(0)}${dot(1)}${dot(2)}${dot(3)}）をタップ。<br>
      MISS すると<b style="color:#ffe3a3">灯</b>が消えていき、道の先が闇に沈む。PERFECT で灯りが戻る。</p>
      <div class="bz-lv">${S().levels.map((n, i) => `<button type="button" class="bz-btn sub${!useSaved && i === level ? ' on' : ''}" data-lv="${i}">${n}</button>`).join('')}</div>
      ${saved ? `<button type="button" class="bz-btn sub${useSaved ? ' on' : ''}" data-saved>譜面エディタで保存した譜面</button>` : ''}
      <button type="button" class="bz-btn" data-start>START</button>`);
    const paint = () => {
      el.querySelectorAll('[data-lv]').forEach(b => b.classList.toggle('on', !useSaved && Number(b.dataset.lv) === level));
      const sv = el.querySelector('[data-saved]'); if(sv) sv.classList.toggle('on', useSaved);
    };
    el.querySelectorAll('[data-lv]').forEach(b => b.addEventListener('click', () => { level = Number(b.dataset.lv); useSaved = false; paint(); }));
    const sv = el.querySelector('[data-saved]'); if(sv) sv.addEventListener('click', () => { useSaved = true; paint(); });
    el.querySelector('[data-start]').addEventListener('click', () => { el.remove(); startGame(); });
  }

  // ---------------------------------------------------------
  // 曲（<audio>となめらかな時計）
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
  // 効果音（押した時の短い音）
  function makeSfx(){
    const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return null;
    const ac = new AC(); const g0 = ac.createGain(); g0.gain.value = 0.35; g0.connect(ac.destination);
    const TAP = [72, 76, 79, 84];
    function tone(midi, type, peak, dec){
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g); g.connect(g0); o.start(t); o.stop(t + dec + 0.05);
    }
    return { ac, tap:(c) => tone(TAP[c], 'triangle', 0.25, 0.12), miss:() => tone(38, 'sawtooth', 0.12, 0.18), close:() => { try{ ac.close(); }catch(_){} } };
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
      count:{ perfect:0, good:0, nice:0, miss:0 }, ended:false, waitMs:0, lastPerf:performance.now(), fx:[], lanePulse:[0,0,0,0],
      endT: chart.length ? chart[chart.length - 1].t + 2500 : 3000 };
    if(sfx){ try{ sfx.ac.resume(); }catch(_){} }
    song.play();
    setLoading(true);
    updateHud();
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
    let el = root.querySelector('.bz-loading');
    if(on && !el){ el = document.createElement('div'); el.className = 'bz-loading'; el.textContent = 'LOADING'; root.appendChild(el); }
    if(!on && el) el.remove();
  }

  function loop(){
    if(!game || !root) return;
    const g = game;
    if(!g.song.clk.started){
      const p = performance.now(); g.waitMs += p - g.lastPerf; g.lastPerf = p;
      g.song.now();
      if(g.song.clk.failed || g.waitMs > 8000){ setLoading(false); stopGame(); showError(); return; }
      draw(0, null); g.raf = requestAnimationFrame(loop); return;
    }
    setLoading(false);
    const now = g.song.now();
    for(const n of g.chart){
      if(n.judged) continue;
      if(now - n.t > WIN.nice) judge(n, 'miss', false, now);
      else break;
    }
    g.lightShown += (g.light - g.lightShown) * 0.12;
    draw(now, g);
    if(!g.ended && (now > g.endT || g.song.ended())){ g.ended = true; setTimeout(showResult, 700); }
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
    if(!best) return; // その車線に近いディスクが無ければ何もしない（MISSにしない）
    const kind = bestD <= WIN.perfect ? 'perfect' : bestD <= WIN.good ? 'good' : 'nice';
    if(game.sfx) game.sfx.tap(lane);
    judge(best, kind, true, now);
  }

  function judge(n, kind, pressed, now){
    const g = game; if(!g) return;
    n.judged = kind; n.jAt = now;
    g.count[kind]++;
    g.score += SCORE[kind] + (kind === 'miss' ? 0 : Math.min(g.combo, 100) * 5);
    if(kind === 'miss'){ g.combo = 0; }
    else { g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); }
    g.light = Math.max(0, Math.min(100, g.light + LIGHT[kind]));
    if(kind !== 'miss') g.fx.push({ lane: n.lane, t: performance.now(), kind });
    const jt = document.createElement('div'); jt.className = 'bz-jt ' + kind; jt.textContent = kind;
    root.querySelectorAll('.bz-jt').forEach(e => e.remove());
    root.appendChild(jt); setTimeout(() => jt.remove(), 600);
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
  // 描画（遠近の道）
  // ---------------------------------------------------------
  const S1 = 1 / (1 + K_DEPTH);
  function geo(){
    const horizonY = H * 0.24, judgeY = H - (Math.min(160, H * 0.2) + 24);
    return { horizonY, judgeY, roadHalf: W * 0.46 };
  }
  // 奥行き z（0＝判定ライン、1＝地平線）→ 画面の y と、大きさ s
  function proj(z, G){
    const s = 1 / (1 + K_DEPTH * Math.max(-0.12, z));
    const k = (s - S1) / (1 - S1);
    return { y: G.horizonY + (G.judgeY - G.horizonY) * k, s: Math.max(0.02, k) };
  }
  // 道のくねり：曲の時刻で曲がり方がゆっくり変わる。手前（z=0）は画面の真ん中に固定
  function curveAt(now){ return 0.55 * Math.sin(now / 3100) + 0.28 * Math.sin(now / 1370 + 1.3); }
  function centerX(z, cv){ return W / 2 + cv * W * 0.62 * z * z; }

  let idleRaf = 0;
  function idleLoop(){ if(!root || game) return; draw(performance.now() * 0.6, null); idleRaf = requestAnimationFrame(idleLoop); }

  function draw(now, g){
    if(!ctx) return;
    const G = geo();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // 空
    const sky = ctx.createLinearGradient(0, 0, 0, G.horizonY + 30);
    sky.addColorStop(0, '#07051a'); sky.addColorStop(0.65, '#1c1450'); sky.addColorStop(1, '#4a2a7a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, G.horizonY + 2);
    for(const st of stars){
      const a = 0.45 + 0.45 * Math.sin(now / 700 + st.p);
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`; ctx.fillRect(st.x * W, st.y * H, st.r, st.r);
    }
    // 月
    ctx.fillStyle = 'rgba(255,236,190,.92)'; ctx.beginPath(); ctx.arc(W * 0.8, H * 0.09, 16, 0, Math.PI * 2); ctx.fill();
    const moonG = ctx.createRadialGradient(W * 0.8, H * 0.09, 10, W * 0.8, H * 0.09, 60);
    moonG.addColorStop(0, 'rgba(255,220,150,.35)'); moonG.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = moonG; ctx.fillRect(W * 0.8 - 60, H * 0.09 - 60, 120, 120);
    // 地面
    const ground = ctx.createLinearGradient(0, G.horizonY, 0, H);
    ground.addColorStop(0, '#1a0f38'); ground.addColorStop(1, '#05030d');
    ctx.fillStyle = ground; ctx.fillRect(0, G.horizonY, W, H - G.horizonY);
    // 遠くの山（くねりに合わせて少し流れる）
    const cv = curveAt(now);
    ctx.fillStyle = '#120a2c';
    ctx.beginPath(); ctx.moveTo(0, G.horizonY);
    for(let x = 0; x <= W; x += 8){
      const h = 14 + 10 * Math.sin((x + cv * 120) / 37) + 8 * Math.sin((x + cv * 80) / 13);
      ctx.lineTo(x, G.horizonY - Math.max(4, h));
    }
    ctx.lineTo(W, G.horizonY); ctx.closePath(); ctx.fill();

    // 道（遠い方から手前へ帯を描く）
    const slotAt = S().slotAt;
    const slotNow = g ? slotAt(now) : now / 300;
    const lookSlots = g ? slotAt(now + LOOKAHEAD_MS) - slotNow : LOOKAHEAD_MS / 300;
    const N = 56;
    const pts = [];
    for(let i = 0; i <= N; i++){
      const z = 1 - i / N * 1.1; // 少し手前（判定ラインの先）まで
      const p = proj(z, G), cx = centerX(Math.max(0, z), cv), hw = G.roadHalf * p.s;
      pts.push({ z, y: p.y, cx, hw, s: p.s });
    }
    const light = g ? g.lightShown / 100 : 1;
    for(let i = 0; i < N; i++){
      const a = pts[i], b = pts[i + 1];
      const zMid = (a.z + b.z) / 2;
      const slotHere = slotNow + zMid * lookSlots;
      const stripe = Math.floor(slotHere) & 1;
      const barLine = Math.floor(slotHere) % 6 === 0;
      const base = stripe ? [44, 30, 92] : [36, 24, 78];
      const shade = 0.55 + 0.45 * (1 - Math.max(0, zMid));
      ctx.fillStyle = `rgb(${Math.round(base[0] * shade + (barLine ? 18 : 0))},${Math.round(base[1] * shade + (barLine ? 14 : 0))},${Math.round(base[2] * shade + (barLine ? 30 : 0))})`;
      ctx.beginPath();
      ctx.moveTo(a.cx - a.hw, a.y); ctx.lineTo(a.cx + a.hw, a.y); ctx.lineTo(b.cx + b.hw, b.y); ctx.lineTo(b.cx - b.hw, b.y);
      ctx.closePath(); ctx.fill();
    }
    // 道の縁（光るライン）と車線の線
    const edge = (u, color, width) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      pts.forEach((p, i) => { const x = p.cx + u * p.hw; if(i) ctx.lineTo(x, p.y); else ctx.moveTo(x, p.y); });
      ctx.stroke();
    };
    ctx.save(); ctx.shadowColor = 'rgba(190,150,255,.9)'; ctx.shadowBlur = 10;
    edge(-1, 'rgba(210,180,255,.9)', 2.5); edge(1, 'rgba(210,180,255,.9)', 2.5);
    ctx.restore();
    edge(-0.5, 'rgba(255,255,255,.10)', 1); edge(0, 'rgba(255,255,255,.14)', 1); edge(0.5, 'rgba(255,255,255,.10)', 1);
    // 道ばたの灯（小節ごと）。灯りが少ないと、遠くから消えていく
    for(let sl = Math.ceil(slotNow / 6) * 6; sl < slotNow + lookSlots; sl += 6){
      const z = (sl - slotNow) / lookSlots; if(z < 0 || z > 1) continue;
      const p = proj(z, G), cx = centerX(z, cv), hw = G.roadHalf * p.s;
      const lit = z < 0.2 + light * 0.85;
      for(const side of [-1, 1]){
        const x = cx + side * hw * 1.12, y = p.y - 26 * p.s;
        ctx.fillStyle = 'rgba(40,30,70,.9)'; ctx.fillRect(x - 1, y, 2, 26 * p.s);
        if(lit){
          const r = Math.max(2, 14 * p.s);
          const lg = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
          lg.addColorStop(0, 'rgba(255,230,160,.95)'); lg.addColorStop(0.35, 'rgba(255,170,70,.45)'); lg.addColorStop(1, 'rgba(255,150,50,0)');
          ctx.fillStyle = lg; ctx.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
        }
      }
    }
    // 判定ライン（光の帯）と、車線の受け皿
    const J = pts.find(p => p.z <= 0) || pts[pts.length - 1];
    const jp = proj(0, G), jcx = centerX(0, cv), jhw = G.roadHalf * jp.s;
    ctx.save(); ctx.shadowColor = 'rgba(255,220,150,.95)'; ctx.shadowBlur = 16;
    ctx.strokeStyle = 'rgba(255,240,200,.95)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(jcx - jhw, jp.y); ctx.lineTo(jcx + jhw, jp.y); ctx.stroke(); ctx.restore();
    const pulse = g ? g.lanePulse : [0, 0, 0, 0];
    for(let l = 0; l < 4; l++){
      const x = jcx + LANE_U[l] * jhw, rw = jhw * 0.22;
      ctx.strokeStyle = `rgba(${COLORS[l].glow},${0.55 + pulse[l] * 0.45})`; ctx.lineWidth = 2 + pulse[l] * 2;
      ctx.beginPath(); ctx.ellipse(x, jp.y, rw, rw * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
      if(g) pulse[l] *= 0.86;
    }
    // ディスク（遠いものから）
    if(g){
      const list = [];
      for(const n of g.chart){
        const z = (n.t - now) / LOOKAHEAD_MS;
        if(z > 1.02) break;
        if(n.judged && n.judged !== 'miss') continue;
        if(z < -0.1) continue;
        list.push([z, n]);
      }
      for(let i = list.length - 1; i >= 0; i--){
        const [z, n] = list[i];
        const p = proj(z, G), cx = centerX(Math.max(0, z), cv), hw = G.roadHalf * p.s;
        const x = cx + LANE_U[n.lane] * hw, w = hw * 0.44, h = Math.max(4, 24 * p.s);
        // 闇（灯りが少ないと、遠くのディスクが見えない）
        const vis = 0.22 + light * 0.85;
        let alpha = z <= vis ? 1 : Math.max(0, 1 - (z - vis) / 0.1);
        if(z > 0.92) alpha *= Math.max(0, (1.02 - z) / 0.1);
        if(n.judged === 'miss') alpha *= 0.55;
        if(alpha <= 0.01) continue;
        const c = COLORS[n.lane];
        ctx.globalAlpha = alpha;
        if(n.judged !== 'miss'){
          ctx.save(); ctx.shadowColor = `rgba(${c.glow},.9)`; ctx.shadowBlur = 14 * p.s + 4;
        }
        const gr = ctx.createLinearGradient(0, p.y - h / 2, 0, p.y + h / 2);
        if(n.judged === 'miss'){ gr.addColorStop(0, '#8a8f9e'); gr.addColorStop(1, '#3a3e4a'); }
        else { gr.addColorStop(0, c.light); gr.addColorStop(0.45, c.base); gr.addColorStop(1, c.dark); }
        ctx.fillStyle = gr;
        roundRect(x - w / 2, p.y - h / 2, w, h, Math.min(h / 2, 6 * p.s + 2)); ctx.fill();
        if(n.judged !== 'miss') ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        roundRect(x - w * 0.3, p.y - h * 0.32, w * 0.6, Math.max(1, h * 0.22), 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // はじける光
      const t = performance.now();
      g.fx = g.fx.filter(f => t - f.t < 420);
      for(const f of g.fx){
        const k = (t - f.t) / 420, x = jcx + LANE_U[f.lane] * jhw, c = COLORS[f.lane];
        const r = jhw * (0.18 + k * 0.5);
        ctx.strokeStyle = `rgba(${c.glow},${(1 - k).toFixed(2)})`; ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath(); ctx.ellipse(x, jp.y, r, r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
        const lg = ctx.createLinearGradient(0, jp.y - 90 * (1 - k * 0.5), 0, jp.y);
        lg.addColorStop(0, `rgba(${c.glow},0)`); lg.addColorStop(1, `rgba(${c.glow},${(0.55 * (1 - k)).toFixed(2)})`);
        ctx.fillStyle = lg; ctx.fillRect(x - jhw * 0.11, jp.y - 90, jhw * 0.22, 90);
      }
    }
    // 闇の霧：灯りが少ないほど、道の先が暗い
    const vis = 0.22 + light * 0.85;
    if(vis < 1){
      const pv = proj(Math.min(1, vis), G), pv2 = proj(Math.max(0, vis - 0.18), G);
      const fog = ctx.createLinearGradient(0, pv.y, 0, pv2.y);
      fog.addColorStop(0, `rgba(5,3,14,${(0.92).toFixed(2)})`); fog.addColorStop(1, 'rgba(5,3,14,0)');
      ctx.fillStyle = 'rgba(5,3,14,.92)'; ctx.fillRect(0, G.horizonY - 30, W, Math.max(0, pv.y - G.horizonY + 30));
      ctx.fillStyle = fog; ctx.fillRect(0, pv.y, W, pv2.y - pv.y);
    }
  }
  function roundRect(x, y, w, h, r){
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function showError(){
    const el = card(`<div class="bz-title">BEATS of<b>ZERAPHIA</b></div><p class="bz-howto">曲を読み込めませんでした。通信の状態を確かめて、もう一度お試しください。</p>
      <button type="button" class="bz-btn" data-back>もどる</button>`);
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
      <div class="bz-title">RESULT<b>RANK ${rank}</b></div>
      <div class="bz-big">${String(res.score).padStart(7, '0')}</div>
      <div class="bz-res">
        <span class="p">PERFECT</span><span>${res.count.perfect}</span>
        <span class="g">GOOD</span><span>${res.count.good}</span>
        <span class="n">NICE</span><span>${res.count.nice}</span>
        <span class="m">MISS</span><span>${res.count.miss}</span>
        <span>MAX COMBO</span><span>${res.maxCombo}</span>
        <span>残った灯</span><span>${res.light}%</span>
      </div>
      <button type="button" class="bz-btn" data-retry>もう一度</button>
      <button type="button" class="bz-btn sub" data-title>タイトルへ</button>
      <button type="button" class="bz-btn sub" data-close2>とじる</button>`);
    el.querySelector('[data-retry]').addEventListener('click', () => { el.remove(); startGame(); });
    el.querySelector('[data-title]').addEventListener('click', () => { el.remove(); showTitle(); });
    el.querySelector('[data-close2]').addEventListener('click', close);
  }

  window.openBeatsOfZeraphia = open;
  window.BeatsOfZeraphia = Object.freeze({ open, close, _game: () => game, _now: () => game ? game.song.now() : 0 });
})();
