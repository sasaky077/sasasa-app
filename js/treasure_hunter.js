// =========================================================
// ZERAPHIA build2306 — トレジャーハンター（1人1回きりの結晶ゲーム）
// ---------------------------------------------------------
// ・build2310 ルール：100マスのパネルをめくる。リセット＝めくった所を伏せて並べ直す（結晶と進み具合はそのまま）。どくろ＝終了。
//     STAGE1：結晶×1 97枚・リセット2・どくろ1／STAGE2：結晶×2 96枚・リセット2・どくろ2／STAGE3：結晶×3 95枚・リセット2・どくろ3
//   STAGE1・2は、そのステージで結晶を100個集めたらクリアして次へ（STAGE1は結晶97枚なので、リセットを引かないとクリアできない）。STAGE3はどくろを引くまで続く（青天井）。
//   合計1000個に届いたら COMPLETE で終了（最後の1枚は1000個ちょうどになるように切り詰める）。
// ・結果はサーバーが最初にすべて決め、その場で結晶を付与する（ゲーム側は結果をめくる演出で見せるだけ）。
//     get_treasure_hunter()   → { ok, played, seq, gems, stages }
//     play_treasure_hunter()  → { ok, already, seq, gems, stages, gem }   gem＝付与後の結晶残高
//   seq：めくった順の結果。'G'＝結晶（そのステージの倍率）'R'＝リセット 'S'＝どくろ 'C'＝ステージクリア（自動）'F'＝1000個で COMPLETE（自動）
// ・途中で閉じても、続きから見られる（進み具合は端末に保存。結晶はもう付与済み）。
// ・お知らせのリンク target:'treasure_hunter' から開く。
// =========================================================
(function(){
  'use strict';

  const NEED = 100, STAGES = 3, PANELS = 100, MAX_GEMS = 1000;
  // ステージごと：mult＝結晶1枚の数、gems/resets/skulls＝100枚の内訳
  const STAGE_DEF = [
    { mult:1, gems:97, resets:2, skulls:1 },
    { mult:2, gems:96, resets:2, skulls:2 },
    { mult:3, gems:95, resets:2, skulls:3 }
  ];
  const gain = (stage, total) => Math.max(0, Math.min(STAGE_DEF[Math.min(stage, STAGES - 1)].mult, MAX_GEMS - total));
  const KEY = 'zeraphia_treasure_hunter_v1_';

  function sb(){ return window.zsSupabase || null; }
  function uid(){ return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase() || 'guest'; }
  function toast(m){ if(typeof window.showToast === 'function') window.showToast(m); }
  function parse(d){ if(typeof d === 'string'){ try{ return JSON.parse(d); }catch(_){ return null; } } return Array.isArray(d) ? (d[0] || null) : d; }
  function isMissingRpc(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === 'PGRST202' || code === '42883' || /Could not find the function|does not exist/i.test(msg);
  }
  function isAdmin(){
    if(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled()) return true;
    try{ return localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){ return false; }
  }
  function readLocal(){ try{ return JSON.parse(localStorage.getItem(KEY + uid()) || 'null'); }catch(_){ return null; } }
  function writeLocal(v){ try{ localStorage.setItem(KEY + uid(), JSON.stringify(v)); }catch(_){} }

  // サーバーと同じ決め方（練習用。報酬なし）
  function simulate(){
    let seq = '', gems = 0, stages = 0;
    for(let st = 0; st < STAGES; st++){
      const d = STAGE_DEF[st], last = st === STAGES - 1;
      let prog = 0, next = false;
      while(!next){
        let s = d.skulls, r = d.resets, g = d.gems;
        for(;;){
          const x = Math.random() * (s + r + g);
          if(x < s){ seq += 'S'; return { seq, gems, stages }; }
          if(x < s + r){ seq += 'R'; break; }
          seq += 'G'; g--; const add = gain(st, gems); gems += add; prog += add;
          if(gems >= MAX_GEMS){ seq += 'F'; return { seq, gems, stages }; }
          if(!last && prog >= NEED){ seq += 'C'; stages++; next = true; break; }   // build2312：100個でクリア（ボーナスなし）
        }
      }
    }
    return { seq, gems, stages };
  }

  // ---------- 見た目 ----------
  function ensureStyle(){
    if(document.getElementById('th-style-v2320')) return;
    const st = document.createElement('style'); st.id = 'th-style-v2320';
    st.textContent = `
#treasure-hunter{position:fixed;inset:0;z-index:300500;display:flex;flex-direction:column;align-items:center;color:#5c4627;font-family:"Noto Serif JP",serif;
  background:radial-gradient(circle at 50% -8%,rgba(230,199,132,.35),transparent 52%),radial-gradient(circle at 50% 110%,rgba(214,180,110,.18),transparent 55%),
  linear-gradient(180deg,#fbf8f1 0%,#f4ecdc 60%,#efe4cf 100%);
  padding:calc(env(safe-area-inset-top,0px) + 22px) 18px calc(env(safe-area-inset-bottom,0px) + 18px);opacity:0;transition:opacity .25s;overflow:hidden;-webkit-user-select:none;user-select:none}
#treasure-hunter::before{content:"";position:absolute;inset:8px;border:1px solid rgba(183,145,75,.28);pointer-events:none}
#treasure-hunter.show{opacity:1}
#treasure-hunter .th-top{width:min(100%,440px);display:grid;grid-template-columns:38px 1fr 38px;align-items:center;gap:6px;position:relative;z-index:7}
#treasure-hunter .th-title{text-align:center}
#treasure-hunter .th-title small{display:block;font-family:"Cinzel",serif;font-size:9px;letter-spacing:.3em;color:#b58b3d}
#treasure-hunter .th-title b{display:block;font-size:17px;letter-spacing:.06em;font-weight:600;color:#705630;white-space:nowrap}
/* build2320：閉じるボタンは共通デザイン（images/button_close.webp。ガチャの提供割合などと同じ×） */
#treasure-hunter .th-close{appearance:none;-webkit-appearance:none;width:38px;height:38px;padding:0;margin:0;border:0;background:transparent;box-shadow:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#treasure-hunter .th-close img{display:block;width:100%;height:100%;object-fit:contain}
#treasure-hunter .th-close:active{transform:translateY(1px);filter:brightness(.96)}
#treasure-hunter .th-hud{width:min(100%,440px);display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0 6px;position:relative}
#treasure-hunter .th-stage{font-family:"Cinzel",serif;font-size:12px;letter-spacing:.14em;color:#9a6f1f;border:1px solid rgba(183,145,75,.45);background:rgba(255,255,255,.75);padding:5px 9px}
#treasure-hunter .th-mode{font-size:11px;letter-spacing:.1em;padding:4px 8px;border:1px solid rgba(183,145,75,.45);color:#8a6214;background:#fff6dc}
#treasure-hunter .th-mode[hidden]{display:none}
#treasure-hunter .th-hud .sp{flex:1}
#treasure-hunter .th-progress{width:min(100%,440px);position:relative;margin:2px 0 9px}
#treasure-hunter .th-progress .row{display:flex;align-items:baseline;justify-content:center;gap:8px;margin-bottom:5px}
#treasure-hunter .th-progress small{font-size:11px;letter-spacing:.1em;color:#9a835e}
#treasure-hunter .th-progress b{font-family:"Cinzel",serif;font-size:30px;line-height:1;color:#9b6a18;font-weight:600;min-width:1.6em;text-align:right}
#treasure-hunter .th-progress em{font-style:normal;font-family:"Cinzel",serif;font-size:18px;color:#b09468}
#treasure-hunter .th-bar{height:10px;background:rgba(183,145,75,.14);border:1px solid rgba(183,145,75,.4);position:relative;overflow:hidden}
#treasure-hunter .th-bar i{position:absolute;inset:0 auto 0 0;width:0;background:linear-gradient(90deg,#c9a14e,#f0d58c);transition:width .2s}
#treasure-hunter .th-gems{display:flex;align-items:center;gap:5px}
#treasure-hunter .th-gems img{width:24px;height:24px;object-fit:contain}
#treasure-hunter .th-gems b{font-family:"Cinzel",serif;font-size:24px;color:#9b6a18;min-width:2.4em;text-align:right}
#treasure-hunter .th-grid{width:min(100%,440px);aspect-ratio:1/1;display:grid;grid-template-columns:repeat(10,1fr);gap:4px;padding:8px;position:relative;
  border:1px solid rgba(183,145,75,.45);background:linear-gradient(145deg,rgba(255,255,255,.96),rgba(248,240,224,.94));
  box-shadow:0 12px 28px rgba(105,78,37,.12),inset 0 1px 0 #fff}
#treasure-hunter .th-grid::before{content:"";position:absolute;inset:3px;border:1px solid rgba(183,145,75,.18);pointer-events:none}
#treasure-hunter .th-cell{position:relative;border:0;padding:0;background:none;perspective:300px;cursor:pointer}
#treasure-hunter .th-cell .f,#treasure-hunter .th-cell .b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;transition:transform .3s}
#treasure-hunter .th-cell .f{background:#f3e6c8 url(images/th/th_card_back.webp) center/cover no-repeat;box-shadow:0 1px 3px rgba(105,78,37,.18)}
#treasure-hunter .th-cell .b{transform:rotateY(180deg);border:1px solid rgba(183,145,75,.4);background:#fffaf0}
#treasure-hunter .th-cell.open .f{transform:rotateY(180deg)}
#treasure-hunter .th-cell.open .b{transform:rotateY(0)}
#treasure-hunter .th-cell .b img{width:70%;height:70%;object-fit:contain}
#treasure-hunter .th-cell .b .x{position:absolute;right:1px;bottom:0;font-style:normal;font-family:"Cinzel",serif;font-size:9px;font-weight:700;color:#8a6214;text-shadow:0 0 2px #fff,0 0 2px #fff}
#treasure-hunter .th-progress small[data-th-mult]{padding:2px 7px;border:1px solid rgba(183,145,75,.5);background:#fff6dc;color:#8a6214;font-weight:600}
#treasure-hunter .th-cell.t-G .b{background:radial-gradient(circle,#fffdf6 40%,#f6ead0 100%)}
#treasure-hunter .th-cell.t-R .b{background:radial-gradient(circle,#fffaf0 40%,#f1dfb2 100%);border-color:#c9a14e}
#treasure-hunter .th-cell.t-S .b{background:radial-gradient(circle,#fbf3e4 40%,#d9c3a4 100%);border-color:#a07a52}
#treasure-hunter .th-cell.t-R .b img,#treasure-hunter .th-cell.t-S .b img{width:86%;height:86%}
#treasure-hunter .th-burst{position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden}
#treasure-hunter .th-burst .veil{position:absolute;inset:0;opacity:0}
#treasure-hunter .th-burst.r .veil{background:radial-gradient(circle at 50% 45%,rgba(255,246,214,.96),rgba(248,240,224,.9) 55%,rgba(244,234,214,.82))}
#treasure-hunter .th-burst.s .veil{background:radial-gradient(circle at 50% 45%,rgba(90,62,42,.35),rgba(40,28,20,.72) 70%)}
#treasure-hunter .th-burst .ring{position:absolute;left:50%;top:45%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;opacity:0}
#treasure-hunter .th-burst.r .ring{border:3px solid rgba(214,170,80,.85);box-shadow:0 0 30px rgba(255,220,140,.9)}
#treasure-hunter .th-burst.s .ring{border:3px solid rgba(160,110,70,.8);box-shadow:0 0 30px rgba(80,40,20,.7)}
#treasure-hunter .th-burst img{position:absolute;object-fit:contain;filter:drop-shadow(0 10px 30px rgba(105,78,37,.35))}
#treasure-hunter .th-burst .cap{position:absolute;left:0;right:0;top:calc(45% + min(36vw,170px) + 14px);text-align:center;opacity:0;
  font-family:"Cinzel","Noto Serif JP",serif;font-size:26px;letter-spacing:.16em;color:#8a6214;text-shadow:0 1px 0 #fff}
#treasure-hunter .th-burst .cap small{display:block;font-family:"Noto Serif JP",serif;font-size:12px;letter-spacing:.06em;margin-top:4px;color:#7d6a4c}
#treasure-hunter .th-burst.s .cap{color:#f6e8d0;text-shadow:0 2px 10px rgba(0,0,0,.6)}
#treasure-hunter .th-burst.s .cap small{color:#e8d8bc}
#treasure-hunter.th-shake{animation:thShake .45s}
@keyframes thShake{0%,100%{transform:none}20%{transform:translate(-6px,3px)}40%{transform:translate(5px,-4px)}60%{transform:translate(-4px,2px)}80%{transform:translate(3px,-1px)}}
#treasure-hunter .th-cell.open{cursor:default}
#treasure-hunter.is-busy .th-cell{cursor:default}
#treasure-hunter .th-grid.shuffle .th-cell{animation:thShuf .5s ease-in-out}
@keyframes thShuf{0%{transform:none}45%{transform:translate(var(--dx),var(--dy)) scale(.82) rotate(6deg)}100%{transform:none}}
#treasure-hunter .th-cell.danger .b{animation:thDanger .5s ease-in-out infinite alternate;z-index:2}
@keyframes thDanger{from{transform:rotateY(0) scale(1);box-shadow:0 0 0 2px rgba(150,60,40,.6)}to{transform:rotateY(0) scale(1.18);box-shadow:0 0 0 3px rgba(190,70,40,.95),0 0 16px rgba(190,70,40,.8)}}
#treasure-hunter .th-cell.peek .b{animation:thPeek .9s ease-in-out infinite alternate;z-index:1}
@keyframes thPeek{from{box-shadow:0 0 0 0 rgba(201,161,78,0)}to{box-shadow:0 0 0 2px rgba(201,161,78,.9),0 0 12px rgba(201,161,78,.8)}}
#treasure-hunter .th-banner{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.7);opacity:0;pointer-events:none;white-space:nowrap;text-align:center;z-index:3;
  padding:14px 26px;background:rgba(255,253,247,.96);border:1px solid rgba(183,145,75,.6);box-shadow:0 12px 30px rgba(105,78,37,.2);
  font-family:"Cinzel","Noto Serif JP",serif;font-size:24px;letter-spacing:.14em;color:#8a6214;transition:transform .25s,opacity .25s}
#treasure-hunter .th-banner small{display:block;font-family:"Noto Serif JP",serif;font-size:11px;letter-spacing:.06em;margin-top:4px;color:#8f7a58}
#treasure-hunter .th-banner.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
#treasure-hunter .th-banner.below{top:auto;bottom:-14px;transform:translate(-50%,100%) scale(.7);font-size:18px;padding:10px 18px}
#treasure-hunter .th-banner.below.show{transform:translate(-50%,100%) scale(1)}
#treasure-hunter .th-foot{width:min(100%,440px);display:flex;gap:8px;margin-top:12px;position:relative}
#treasure-hunter .th-foot button{flex:1;min-height:44px;font-family:"Cinzel","Noto Serif JP",serif!important;border:1px solid rgba(183,145,75,.6);background:linear-gradient(180deg,#fffdf8,#f5ead2);color:#705630;font:inherit;font-size:14px;letter-spacing:.08em;box-shadow:0 3px 8px rgba(105,78,37,.08)}
#treasure-hunter .th-foot button.on{background:linear-gradient(180deg,#e8cc86,#c9a14e);color:#3a2a10;font-weight:700;border-color:#b58b3d}
#treasure-hunter .th-note{width:min(100%,440px);font-size:10.5px;line-height:1.7;color:#9b835f;margin-top:9px;text-align:center;position:relative}
#treasure-hunter .th-sheet{position:absolute;inset:0;padding-top:calc(env(safe-area-inset-top,0px) + 70px)!important;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(244,236,220,.7);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);z-index:5}
#treasure-hunter .th-card{position:relative;width:min(92vw,400px);max-height:84vh;overflow:auto;padding:22px 18px 16px;border:1px solid rgba(183,145,75,.55);
  background:radial-gradient(circle at 20% 0%,rgba(230,199,132,.18),transparent 36%),linear-gradient(145deg,#ffffff,#f8f0e0);box-shadow:0 18px 44px rgba(105,78,37,.18);text-align:center}
#treasure-hunter .th-card::before{content:"";position:absolute;inset:6px;border:1px solid rgba(183,145,75,.16);pointer-events:none}
#treasure-hunter .th-card small{font-family:"Cinzel",serif;font-size:9px;letter-spacing:.28em;color:#b58b3d}
#treasure-hunter .th-card h3{margin:4px 0 14px;font-size:20px;letter-spacing:.12em;font-weight:600;color:#705630}
#treasure-hunter .th-rules{text-align:left;font-size:12px;line-height:1.75;margin:0 0 14px;padding:0;list-style:none;color:#5c4627}
#treasure-hunter .th-rules li{display:flex;gap:9px;align-items:flex-start;margin-bottom:6px}
#treasure-hunter .th-rules b{color:#8a6214}
#treasure-hunter .th-rules em{flex:0 0 26px;height:26px;display:flex;align-items:center;justify-content:center;font-style:normal;border:1px solid rgba(183,145,75,.5);background:#fffaf0;font-size:13px;color:#8a6214;font-family:"Cinzel",serif}
#treasure-hunter .th-rules em img{width:18px;height:18px}
#treasure-hunter .th-rules em.r,#treasure-hunter .th-rules em.s{background:#fffaf0}
#treasure-hunter .th-rules em img{width:22px;height:22px;object-fit:contain}
#treasure-hunter .th-howto{margin:0 0 14px}
#treasure-hunter .th-howto p{font-size:12.5px;line-height:1.75;color:#5c4627;margin:0 0 8px}
#treasure-hunter .th-howto b{color:#8a6214}
#treasure-hunter .th-howto .lead{font-size:13.5px;font-weight:600;color:#8a6214;margin-top:12px}
#treasure-hunter .th-howto .hint{font-size:11.5px;color:#9a835e}
#treasure-hunter .th-big{font-family:"Cinzel",serif;font-size:48px;color:#9b6a18;line-height:1.1;margin:4px 0 6px}
#treasure-hunter .th-card p{font-size:12px;line-height:1.75;color:#7d6a4c;margin:0 0 14px}
#treasure-hunter .th-card button{position:relative;width:100%;min-height:46px;border:1px solid #b58b3d;background:linear-gradient(180deg,#f0d58c,#c9a14e);color:#3a2a10;font:inherit;font-size:15px;font-weight:700;letter-spacing:.14em;box-shadow:0 4px 12px rgba(155,106,24,.2)}
#treasure-hunter .th-card button.sub{margin-top:8px;background:linear-gradient(180deg,#fffdf8,#f5ead2);color:#705630;border-color:rgba(183,145,75,.55);font-weight:400;box-shadow:none}
#treasure-hunter .th-card button:disabled{opacity:.55}
`;
    document.head.appendChild(st);
  }

  const GEM_IMG = 'images/icon_gem.webp';
  const IMG = { reset:'images/th/th_reset.webp', skull:'images/th/th_skull.webp', resetBig:'images/th/th_reset_big.webp', skullBig:'images/th/th_skull_big.webp', back:'images/th/th_card_back.webp' };
  function preload(){ Object.keys(IMG).forEach(k => { const im = new Image(); im.decoding = 'async'; im.src = IMG[k]; }); }

  // build2308：リセット／どくろを引いた時、めくったマスからアイコンが画面いっぱいに「ブワァン」と大きくなる
  function burst(cell, kind, src, title, sub){
    return new Promise(res => {
      if(!root) return res();
      const r = cell.getBoundingClientRect();
      const el = document.createElement('div'); el.className = 'th-burst ' + kind;
      el.innerHTML = `<div class="veil"></div><div class="ring"></div><div class="ring"></div><img src="${src}" alt=""><div class="cap">${title}<small>${sub}</small></div>`;
      root.appendChild(el);
      const img = el.querySelector('img'), veil = el.querySelector('.veil'), rings = el.querySelectorAll('.ring'), cap = el.querySelector('.cap');
      const W = window.innerWidth, H = window.innerHeight, S = Math.min(W * .72, 340);
      const cx = W / 2, cy = H * .45;
      Object.assign(img.style, { left:(cx - S / 2) + 'px', top:(cy - S / 2) + 'px', width:S + 'px', height:S + 'px' });
      const k0 = r.width / S, dx = (r.left + r.width / 2) - cx, dy = (r.top + r.height / 2) - cy;
      const anim = (node, frames, opt) => node.animate ? node.animate(frames, Object.assign({ fill:'forwards' }, opt)) : null;
      anim(img, [
        { transform:`translate(${dx}px,${dy}px) scale(${k0})`, opacity:1 },
        { transform:'translate(0,0) scale(1.14)', opacity:1, offset:.62 },
        { transform:'translate(0,0) scale(.96)', offset:.82 },
        { transform:'translate(0,0) scale(1)', opacity:1 }
      ], { duration:620, easing:'cubic-bezier(.2,.8,.3,1)' });
      anim(veil, [{ opacity:0 }, { opacity:1 }], { duration:360, easing:'ease-out' });
      rings.forEach((g, i) => anim(g, [
        { transform:'scale(1)', opacity:0 }, { transform:'scale(6)', opacity:.9, offset:.25 }, { transform:`scale(${46 + i * 14})`, opacity:0 }
      ], { duration:900, delay:300 + i * 160, easing:'cubic-bezier(.1,.7,.3,1)' }));
      anim(cap, [{ opacity:0, transform:'translateY(10px)' }, { opacity:1, transform:'none' }], { duration:320, delay:420, easing:'ease-out' });
      if(kind === 's'){ setTimeout(() => { if(root){ root.classList.remove('th-shake'); void root.offsetWidth; root.classList.add('th-shake'); } }, 380); }
      const hold = kind === 's' ? 1500 : 1150;
      setTimeout(() => {
        anim(img, [{ transform:'scale(1)', opacity:1 }, { transform:'scale(1.25)', opacity:0 }], { duration:320, easing:'ease-in' });
        anim(veil, [{ opacity:1 }, { opacity:0 }], { duration:320 });
        anim(cap, [{ opacity:1 }, { opacity:0 }], { duration:240 });
        setTimeout(() => { el.remove(); if(root) root.classList.remove('th-shake'); res(); }, 340);
      }, hold);
    });
  }
  let root = null, game = null;

  function close(){
    if(!root) return;
    if(game && game.auto) game.auto = false;
    root.classList.remove('show');
    const r = root; root = null; game = null;
    setTimeout(() => r.remove(), 260);
    try{ if(typeof window.updateMainUI === 'function') window.updateMainUI(); }catch(_){}
    try{ if(typeof window.updateSummonGemUI === 'function') window.updateSummonGemUI(); }catch(_){}
  }

  function build(){
    ensureStyle(); preload();
    root = document.createElement('div'); root.id = 'treasure-hunter';
    root.innerHTML = `
      <div class="th-top"><span class="th-top-sp"></span>
        <div class="th-title"><small>TREASURE HUNTER</small><b>トレジャーハンター</b></div>
        <button type="button" class="th-close" data-th-close aria-label="閉じる"><img src="images/button_close.webp" alt=""></button></div>
      <div class="th-hud"><div class="th-stage" data-th-stage>STAGE 1/3</div><span class="th-mode" data-th-mode hidden>練習中（報酬なし）</span><span class="sp"></span>
        <div class="th-gems"><img src="${GEM_IMG}" alt="結晶"><b data-th-gems>0</b></div></div>
      <div class="th-progress"><div class="row"><small data-th-mult>結晶×1</small><small>このステージ</small><b data-th-prog>0</b><em data-th-need>/ ${NEED}</em></div><div class="th-bar"><i data-th-bar></i></div></div>
      <div class="th-grid" data-th-grid></div>
      <div class="th-foot"><button type="button" data-th-auto>AUTO PLAY</button></div>
      <div class="th-note">どくろ1・リセット2・結晶97。リセットをめくると、パネルが並べ直されます（結晶と進み具合はそのまま）。</div>`;
    document.body.appendChild(root);
    requestAnimationFrame(() => root && root.classList.add('show'));
    root.addEventListener('click', e => {
      if(e.target.closest('[data-th-close]')){ close(); return; }
      const c = e.target.closest('.th-cell'); if(c){ flip(c); return; }
      if(e.target.closest('[data-th-auto]')) toggleAuto();
    });
    const grid = root.querySelector('[data-th-grid]');
    for(let i = 0; i < PANELS; i++){
      const b = document.createElement('button'); b.type = 'button'; b.className = 'th-cell';
      b.innerHTML = '<span class="f"></span><span class="b"></span>';
      grid.appendChild(b);
    }
  }

  function sheet(html){
    if(!root) return null;
    const old = root.querySelector('.th-sheet'); if(old) old.remove();
    if(!html) return null;
    const el = document.createElement('div'); el.className = 'th-sheet';
    el.innerHTML = `<div class="th-card">${html}</div>`;
    root.appendChild(el); return el;
  }
  function banner(text, sub, ms, cls){
    return new Promise(res => {
      if(!root) return res();
      const el = document.createElement('div'); el.className = 'th-banner' + (cls ? ' ' + cls : '');
      el.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
      root.querySelector('[data-th-grid]').appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => { el.classList.remove('show'); setTimeout(() => { el.remove(); res(); }, 260); }, ms || 1100);
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- ゲームの進行 ----------
  function hud(){
    if(!root || !game) return;
    root.querySelector('[data-th-stage]').textContent = `STAGE ${Math.min(STAGES, game.stage + 1)}/${STAGES}`;
    const st = Math.min(game.stage, STAGES - 1), endless = st === STAGES - 1;
    root.querySelector('[data-th-mult]').textContent = '結晶×' + STAGE_DEF[st].mult;
    root.querySelector('[data-th-need]').textContent = endless ? '/ ∞' : '/ ' + NEED;
    root.querySelector('[data-th-bar]').style.width = (endless ? Math.min(100, game.gems / MAX_GEMS * 100) : Math.min(NEED, game.prog) / NEED * 100) + '%';
    root.querySelector('[data-th-prog]').textContent = String(endless ? game.prog : Math.min(NEED, game.prog));
    root.querySelector('.th-note').textContent = endless ? 'ステージ3はどくろを引くまで続く（1000個で COMPLETE）' : '結晶を100個集めると、次のステージへ';
    root.querySelector('[data-th-mode]').hidden = !game.test;
    root.querySelector('[data-th-gems]').textContent = String(game.gems);
  }
  function resetBoard(){
    root.querySelectorAll('.th-cell').forEach(c => { c.className = 'th-cell'; c.querySelector('.b').innerHTML = ''; });
  }
  function save(){ if(game && !game.test) writeLocal({ seq: game.seq, idx: game.idx, gems: game.total, stages: game.stagesTotal, test: !!game.test }); }

  // 保存済みの位置まで、状態を数え直す（盤面は伏せた状態から）
  function replayTo(idx){
    game.stage = 0; game.prog = 0; game.gems = 0;
    for(let i = 0; i < idx; i++){
      const t = game.seq[i];
      if(t === 'G'){ const a = gain(game.stage, game.gems); game.gems += a; game.prog += a; }
      else if(t === 'C'){ game.stage++; game.prog = 0; }
    }
  }

  function start(data, test){
    game = { seq: String(data.seq || ''), idx: 0, total: Number(data.gems) || 0, stagesTotal: Number(data.stages) || 0,
      stage: 0, prog: 0, gems: 0, busy: false, auto: false, test: !!test, done: false };
    const saved = test ? null : readLocal();
    if(saved && saved.seq === game.seq) game.idx = Math.min(game.seq.length, Math.max(0, Number(saved.idx) || 0));
    replayTo(game.idx);
    if(!root) build();
    sheet(null); resetBoard(); hud();
    if(game.idx >= game.seq.length){ finish(); return; }
    const g0 = game;
    (async () => {
      // 'C'（ステージクリア）で止まっていたら、ここで進める（並べ直しの演出もそこで）
      if(g0.seq[g0.idx] === 'C'){ await stageClear(); return; }
      if(g0.seq[g0.idx] === 'F'){ await complete(); return; }
      await shuffle('stage');
    })();
  }

  async function flip(cell){
    if(!game || game.busy || game.done || cell.classList.contains('open')) return;
    const t = game.seq[game.idx]; if(!t){ finish(); return; }
    game.busy = true; root.classList.add('is-busy');
    game.idx++; save();
    const back = cell.querySelector('.b');
    cell.classList.add('t-' + t);
    const mult = STAGE_DEF[Math.min(game.stage, STAGES - 1)].mult;
    back.innerHTML = `<img src="${t === 'G' ? GEM_IMG : t === 'R' ? IMG.reset : IMG.skull}" alt="">` + (t === 'G' && mult > 1 ? `<i class="x">×${mult}</i>` : '');
    cell.classList.add('open');
    if(t === 'G'){
      const a = gain(game.stage, game.gems); game.gems += a; game.prog += a; hud();
      await sleep(game.auto ? 120 : 60);
      if(game.seq[game.idx] === 'C'){ await stageClear(); }
      else if(game.seq[game.idx] === 'F'){ await complete(); }
    }else if(t === 'R'){
      await sleep(280);
      await burst(cell, 'r', IMG.resetBig, 'RESET', 'パネルを並べ直します');
      await shuffle('reset');
    }else if(t === 'S'){
      game.auto = false; syncAuto();
      await sleep(280);
      await burst(cell, 's', IMG.skullBig, 'GAME OVER', 'どくろを引いた……');
      finish();
    }
    if(game){ game.busy = false; root && root.classList.remove('is-busy'); }
  }

  // build2311/2312：並べ直しの演出。
  //   mode='stage'（ステージの始まり）：新しい100枚を全部表で見せる → 伏せる → シャッフル → START
  //   mode='reset'（リセットを引いた時）：今の並びの残りを全部表にして、どくろの場所を見せる（危なかった！）→ 伏せる → シャッフル → START
  //   並びは見た目だけ（結果はサーバーが決めた順のまま）。残りの中身は、今の並びの残り枚数どおり。
  const faceHtml = (t, mult) => `<img src="${t === 'G' ? GEM_IMG : t === 'R' ? IMG.reset : IMG.skull}" alt="">` + (t === 'G' && mult > 1 ? `<i class="x">×${mult}</i>` : '');
  function shuffled(a){ for(let i = a.length - 1; i > 0; i--){ const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; }
  async function shuffle(mode){
    if(!root || !game) return;
    const busyBefore = game.busy; game.busy = true; root.classList.add('is-busy');
    const grid = root.querySelector('[data-th-grid]');
    const cells = Array.from(root.querySelectorAll('.th-cell'));
    const d = STAGE_DEF[Math.min(game.stage, STAGES - 1)];
    const wave = (i, rev) => ((rev ? 9 - i % 10 : i % 10) + Math.floor(i / 10)) * 20;
    if(mode === 'reset'){
      // 1) 残りのパネルを表にする（めくった所はそのまま）
      const closed = cells.filter(c => !c.classList.contains('open'));
      const openG = cells.filter(c => c.classList.contains('open') && c.classList.contains('t-G')).length;
      const openR = cells.filter(c => c.classList.contains('open') && c.classList.contains('t-R')).length;
      const rest = shuffled([].concat(Array(d.skulls).fill('S'), Array(Math.max(0, d.resets - openR)).fill('R'), Array(Math.max(0, d.gems - openG)).fill('G')));
      closed.forEach((c, k) => { const t = rest[k] || 'G'; c.className = 'th-cell t-' + t; c.querySelector('.b').innerHTML = faceHtml(t, d.mult); });
      closed.forEach(c => { const i = cells.indexOf(c); setTimeout(() => c.classList.add('open'), wave(i)); });
      await sleep(420 + 18 * 20);
      // どくろの場所を強調
      root.querySelectorAll('.th-cell.t-S').forEach(c => c.classList.add('danger'));
      await sleep(1700);   // build2315：言葉は出さず、見せるだけ
      root.querySelectorAll('.th-cell.danger').forEach(c => c.classList.remove('danger'));
    }else{
      // 1) いったん全部伏せる → このステージの100枚を表にして見せる
      if(cells.some(c => c.classList.contains('open'))){ cells.forEach(c => c.classList.remove('open')); await sleep(320); }
      const types = shuffled([].concat(Array(d.skulls).fill('S'), Array(d.resets).fill('R'), Array(d.gems).fill('G')));
      cells.forEach((c, i) => { const t = types[i]; c.className = 'th-cell t-' + t; c.querySelector('.b').innerHTML = faceHtml(t, d.mult); });
      cells.forEach((c, i) => setTimeout(() => c.classList.add('open'), wave(i)));
      await sleep(420 + 18 * 20);
      root.querySelectorAll('.th-cell.t-R,.th-cell.t-S').forEach(c => c.classList.add('peek'));
      await sleep(1300);
      root.querySelectorAll('.th-cell.peek').forEach(c => c.classList.remove('peek'));
    }
    // 2) 伏せる
    cells.forEach((c, i) => setTimeout(() => c.classList.remove('open'), wave(i, true)));
    await sleep(380 + 18 * 20);
    resetBoard();
    // 3) シャッフル（2回まぜる）
    for(let n = 0; n < 2; n++){
      cells.forEach(c => {
        c.style.setProperty('--dx', ((Math.random() - .5) * 90).toFixed(1) + 'px');
        c.style.setProperty('--dy', ((Math.random() - .5) * 90).toFixed(1) + 'px');
      });
      grid.classList.remove('shuffle'); void grid.offsetWidth; grid.classList.add('shuffle'); await sleep(540);
    }
    grid.classList.remove('shuffle');
    // 4) START
    await banner('START', '', 700);
    if(game){ game.busy = busyBefore; if(!busyBefore) root.classList.remove('is-busy'); }
  }

  async function stageClear(){
    game.idx++; save();               // 'C'
    hud();   // 100/100 を見せてから次のステージへ
    await sleep(350);
    game.stage++; game.prog = 0;
    const d = STAGE_DEF[Math.min(game.stage, STAGES - 1)];
    await sleep(250);
    await banner('STAGE CLEAR', `STAGE${game.stage + 1} へ　結晶×${d.mult}`, 1700);
    hud(); await shuffle('stage');
  }
  async function complete(){
    game.idx++; save();               // 'F'
    game.auto = false; syncAuto();
    await sleep(250);
    await banner('COMPLETE!!', `${MAX_GEMS}個 達成！`, 1800);
    finish();
  }

  function finish(){
    if(!game || game.done) return;
    game.done = true; game.auto = false; syncAuto();
    save();
    const all = game.gems >= MAX_GEMS, practice = game.test;
    sheet(`<small>${practice ? 'PRACTICE' : 'RESULT'}</small><h3>${practice ? '練習の結果' : (all ? 'パーフェクト！' : 'トレジャーハンター 終了')}</h3>
      <div class="th-big">${game.gems}</div><p>${practice ? `練習では ${game.gems}個 まで集められました。<br>（練習のため、結晶は届きません）`
        : `結晶を ${game.gems}個 手に入れました。<br>結晶はすでに受け取り済みです。`}${game.stage > 0 ? `<br>ステージクリア ${game.stage}回` : ''}</p>
      ${practice ? '<button type="button" data-th-menu>もどる</button><button type="button" class="sub" data-th-practice>もう一度練習する</button>'
        : '<button type="button" data-th-close>とじる</button><button type="button" class="sub" data-th-practice>練習する（報酬なし）</button>'}`);
    bindMenuButtons();
  }

  function syncAuto(){ const b = root && root.querySelector('[data-th-auto]'); if(b){ b.classList.toggle('on', !!(game && game.auto)); b.textContent = game && game.auto ? 'STOP' : 'AUTO PLAY'; } }
  async function toggleAuto(){
    if(!game || game.done) return;
    game.auto = !game.auto; syncAuto();
    while(game && game.auto && !game.done){
      if(game.busy){ await sleep(40); continue; }
      const cells = Array.from(root.querySelectorAll('.th-cell:not(.open)'));
      if(!cells.length){ await sleep(60); continue; }
      await flip(cells[Math.floor(Math.random() * cells.length)]);
      await sleep(220);   // build2307：オートはゆっくりめ（1枚あたり約0.35秒）
    }
  }

  // ---------- 開く ----------
  // menu.main：'ready'（まだ）／'played'（遊んだ）／'off'（サーバー準備中・通信失敗）
  const menu = { main:'off', status:null };
  function bindMenuButtons(){
    if(!root) return;
    const q = sel => root.querySelector(sel);
    const pr = q('.th-sheet [data-th-practice]'); if(pr) pr.onclick = () => start(simulate(), true);
    const mn = q('.th-sheet [data-th-menu]'); if(mn) mn.onclick = () => { game = null; resetBoard(); intro(); };
    const go = q('.th-sheet [data-th-main]'); if(go) go.onclick = e => { e.target.disabled = true; playMain(e.target); };
  }
  function intro(){
    const m = menu.main;
    const mainBtn = m === 'ready' ? '<button type="button" data-th-main>本番に挑戦する（1回きり）</button>'
      : m === 'played' ? '<button type="button" data-th-main>本番の結果を見る</button>'
      : '<button type="button" disabled>本番は準備中です</button>';
    sheet(`<small>TREASURE HUNTER</small><h3>トレジャーハンター</h3>
      <div class="th-howto">
        <p>100マスのパネルをめくる。<br><b>結晶マス</b>を当てると結晶をゲット。</p>
        <p><b>リセット</b>をめくると全パネルが伏せられ、<br>改めて並べ直される。</p>
        <p><b>どくろ</b>をめくると終了。</p>
        <p>結晶を100個集めると、次のステージに進める。<br>ステージが進むと結晶マスの結晶の数が増える。</p>
        <p class="lead">ステージ3まで進め、<br>大量の結晶をゲットしよう！</p>
        <p class="hint">まずは練習してみよう。</p>
      </div>
      ${mainBtn}
      <button type="button" class="sub" data-th-practice>練習する（報酬なし）</button>`);
    bindMenuButtons();
  }
  async function playMain(btn){
    if(menu.main === 'played' && menu.status){ start(menu.status, false); return; }
    if(menu.main !== 'ready') return;
    if(btn) btn.textContent = '準備しています…';
    try{
      const res = await sb().rpc('play_treasure_hunter');
      if(res && res.error) throw res.error;
      const d = parse(res && res.data) || {};
      if(d.ok === false) throw Object.assign(new Error(d.message || '開始できませんでした'), { user:true });
      if(window.userProfile && Number.isFinite(Number(d.gem))) window.userProfile.gem = Math.max(0, Number(d.gem));
      menu.main = 'played'; menu.status = d;
      start(d, false);
    }catch(err){
      console.warn('[treasure hunter] play failed', err && (err.message || err));
      toast(err && err.user ? err.message : '通信に失敗しました。もう一度お試しください');
      if(btn){ btn.disabled = false; btn.textContent = '本番に挑戦する（1回きり）'; }
    }
  }

  async function open(){
    if(root) return;
    menu.main = 'off'; menu.status = null;
    const client = sb();
    try{
      if(!client || typeof client.rpc !== 'function') throw new Error('no client');
      const res = await client.rpc('get_treasure_hunter');
      if(res && res.error) throw res.error;
      const st = parse(res && res.data) || {};
      if(st.ok !== false){ menu.main = st.played ? 'played' : 'ready'; if(st.played) menu.status = st; }
    }catch(err){
      if(!isMissingRpc(err)) console.warn('[treasure hunter] status failed', err && (err.message || err));
    }
    build();
    // 本番を途中まで見ていたら、続きから
    const saved = readLocal();
    if(menu.main === 'played' && menu.status && saved && saved.seq === menu.status.seq && Number(saved.idx) < String(menu.status.seq).length){
      start(menu.status, false); return;
    }
    intro();
  }

  window.openTreasureHunter = open;
  window.TreasureHunter = Object.freeze({ open, close, simulate, NEED, STAGES, MAX_GEMS });
})();
