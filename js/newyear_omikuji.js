// =========================================================
// ZERAPHIA build2500 — 正月イベント「百八ノ鐘」おみくじの演出（見た目だけ。抽選と付与はサーバー）
// ---------------------------------------------------------
// ・NewYearOmikuji.play(results, { names, grades, icon, note, onDone })
//     1本：筒を振る → 棒が出る（先の色：白＝末・小／赤＝中／金＝大）→ 札が開く
//     10本：札が並び、順にめくれる。いちばん良い札が最後
//     超大吉：末吉の札が出る → 鎌が札を斬る → 暗転して鐘 → 金の光と花びら → 衣装
// ・画面をタップすると先へ飛ばせる。超大吉だけは、飛ばしても衣装の画面で止まる
// ・動かすのは transform と opacity だけ（光や影は描き直さない）
// =========================================================
(function(){
  'use strict';
  const ORDER = { suekichi:0, shokichi:1, chukichi:2, daikichi:3, tokusho:4 };
  const TIP = { suekichi:'white', shokichi:'white', chukichi:'red', daikichi:'gold', tokusho:'white' }; // 超大吉は、わざと白（末吉に見せる）
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // 音：ゲーム共通の playSE は現在すべて無音なので、ここだけ自前で鳴らす。BGMをOFFにしている人には鳴らさない
  const SOUNDS = {}, soundOn = () => { try{ return localStorage.getItem('zeraphia_bgm_enabled') !== 'false'; }catch(_){ return true; } };
  const se = (id, v) => { const a = SOUNDS[id]; if(!a || !soundOn()) return; try{ a.muted = false; a.volume = v; a.currentTime = 0; a.play()?.catch(() => {}); }catch(_){} };
  // iPhoneは、タップした時に一度鳴らしておかないと後から鳴らせない。おみくじを開いた／引いたタップで、消音のまま準備する
  function unlock(){ if(!soundOn()) return; ['bell','shake','paper','slash'].forEach(k => { const id = 'newyear_' + k; if(SOUNDS[id]) return; try{ const a = SOUNDS[id] = new Audio('audio/se_newyear_' + k + '.mp3'); a.preload = 'auto'; a.muted = true; a.play()?.then(() => { if(a.muted){ a.pause(); a.currentTime = 0; } }).catch(() => {}); }catch(_){} }); }
  const CSS = `
@font-face{font-family:"NYFude";src:url(data:font/woff2;base64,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) format("woff2");font-display:block}
#ny-omi{position:fixed;inset:0;z-index:9800;overflow:hidden;cursor:pointer;background:radial-gradient(120% 80% at 50% 45%,#5b1420 0,#2c0a14 48%,#12060c 100%);font-family:"Noto Serif JP",serif;color:#fff3d6;-webkit-user-select:none;user-select:none;touch-action:manipulation}
#ny-omi *{box-sizing:border-box}
#ny-omi .skip{position:absolute;left:50%;bottom:calc(34px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:9;color:#e6cdb0;font-size:12px;letter-spacing:.08em}
#ny-omi .wrap{position:absolute;left:50%;top:50%;width:0;height:0}
/* 筒と棒 */
#ny-omi .tube{position:absolute;left:-61px;top:-120px;width:122px;height:316px;transform-origin:50% 60%;animation:nomShake 1s linear both}
#ny-omi .tube>img{position:absolute;inset:0;width:100%;height:100%}
#ny-omi .tube>b{position:absolute;left:24px;width:74px;top:88px;font:400 42px/1.12 "NYFude","Noto Serif JP",serif;color:#24100a;text-align:center}
#ny-omi .tube>b i{display:block;font-style:normal}
#ny-omi .hole{position:absolute;left:55.5px;top:-160px;width:15px;height:182px;overflow:hidden;border-radius:0 0 8px 8px/0 0 4px 4px}
#ny-omi .stick{position:absolute;left:2px;top:0;width:11px;height:200px;border-radius:3px 3px 0 0;background:linear-gradient(90deg,#c99a56,#f3d49a 45%,#b98543);animation:nomStick .42s cubic-bezier(.2,1.2,.4,1) 1.02s both}
#ny-omi .stick::before{content:"";position:absolute;left:0;right:0;top:0;height:44px;border-radius:3px 3px 0 0;background:#fffdf6}
#ny-omi .stick.red::before{background:linear-gradient(90deg,#a3121f,#e8404c 45%,#8f0d1a)}
#ny-omi .stick.gold::before{background:linear-gradient(90deg,#b77a12,#fff0a8 45%,#c98a1a)}
#ny-omi .glint{position:absolute;left:-27px;top:-196px;width:180px;height:180px;border-radius:50%;opacity:0;background:radial-gradient(closest-side,rgba(255,240,190,.95),rgba(255,214,110,.4) 40%,rgba(255,200,80,0));animation:nomGlint .7s ease-out 1.3s both}
#ny-omi .glint.red{background:radial-gradient(closest-side,rgba(255,190,180,.9),rgba(255,70,80,.4) 40%,rgba(255,50,60,0))}
#ny-omi .glint.white{display:none}
@keyframes nomShake{0%,100%{transform:rotate(0)}10%{transform:translateY(-16px) rotate(-13deg)}22%{transform:translateY(5px) rotate(11deg)}34%{transform:translateY(-14px) rotate(-12deg)}46%{transform:translateY(5px) rotate(12deg)}58%{transform:translateY(-15px) rotate(-11deg)}70%{transform:translateY(4px) rotate(9deg)}84%{transform:translateY(-6px) rotate(-5deg)}}
@keyframes nomStick{from{transform:translateY(184px)}to{transform:translateY(36px)}}
@keyframes nomGlint{0%{opacity:0;transform:scale(.2)}35%{opacity:1}100%{opacity:0;transform:scale(1.5)}}
#ny-omi .tube.is-out{animation:nomOut .28s ease-in both}
@keyframes nomOut{to{opacity:0;transform:translateY(60px) scale(.9)}}
/* 札 */
#ny-omi .slip{position:absolute;left:-92px;top:-288px;width:184px;height:530px;color:#2b1712;text-align:center;background:url(images/newyear_omikuji_slip.webp) center/100% 100% no-repeat}
#ny-omi .slip.is-open{animation:nomOpen .42s cubic-bezier(.2,.9,.3,1) both}
@keyframes nomOpen{from{transform:scaleY(.04);opacity:.4}to{transform:none;opacity:1}}
#ny-omi .slip .hd{position:absolute;left:0;right:0;top:42px;font-size:13px;letter-spacing:.5em;text-indent:.5em;color:#b3202c;font-weight:700}
#ny-omi .slip .gr{position:absolute;left:0;right:0;top:84px;font:400 104px/1.06 "NYFude","Noto Serif JP",serif;color:#1c0f0c;animation:nomGr .34s cubic-bezier(.2,1.2,.4,1) .3s both}
#ny-omi .slip .gr i{display:block;font-style:normal}
#ny-omi .g-daikichi .gr,#ny-omi .g-tokusho .gr{color:#b0101f}
@keyframes nomGr{from{opacity:0;transform:scale(1.7)}to{opacity:1;transform:none}}
#ny-omi .slip .pr{position:absolute;left:20px;right:20px;bottom:40px;padding-top:14px;border-top:1px solid rgba(179,32,44,.45);animation:nomFade .3s ease-out .62s both}
#ny-omi .slip .pr img{display:block;width:54px;height:54px;margin:0 auto 5px;object-fit:contain}
#ny-omi .slip .pr b{display:block;font-size:14.5px;line-height:1.4}
@keyframes nomFade{from{opacity:0}to{opacity:1}}
#ny-omi .rays{position:absolute;left:-420px;top:-420px;width:840px;height:840px;border-radius:50%;opacity:.55;background:repeating-conic-gradient(rgba(255,220,130,.55) 0 7deg,rgba(255,220,130,0) 7deg 18deg);-webkit-mask:radial-gradient(closest-side,#000 0,rgba(0,0,0,.5) 45%,transparent 95%);mask:radial-gradient(closest-side,#000 0,rgba(0,0,0,.5) 45%,transparent 95%);animation:nomTurn 26s linear infinite}
@keyframes nomTurn{to{transform:rotate(360deg)}}
/* 10本 */
#ny-omi .ten{position:absolute;left:50%;top:50%;width:min(94vw,440px);transform:translate(-50%,-52%);display:grid;grid-template-columns:repeat(5,1fr);gap:12px 7px}
#ny-omi .mini{position:relative;aspect-ratio:9/22;animation:nomDeal .3s ease-out both}
@keyframes nomDeal{from{opacity:0;translate:0 -40px}to{opacity:1;translate:0 0}}
#ny-omi .mini.is-up{animation:nomFlip .3s ease-in-out both}
@keyframes nomFlip{0%{transform:scaleX(1)}50%{transform:scaleX(.03) translateY(-6px)}100%{transform:scaleX(1)}}
#ny-omi .mini.is-up .bk{opacity:0;transition:opacity 0s .15s}
#ny-omi .mini.is-up .fr{opacity:1;transition:opacity 0s .15s}
#ny-omi .mini>span{position:absolute;inset:0;border-radius:3px;overflow:hidden}
#ny-omi .mini .bk{display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#a81c29,#76101c);color:#f6d68c;font:400 30px/1 "NYFude","Noto Serif JP",serif}
#ny-omi .mini .bk::after{content:"";position:absolute;inset:4px;border:1px solid rgba(246,214,140,.7)}
#ny-omi .mini .fr{opacity:0;display:flex;flex-direction:column;align-items:center;padding:12px 3px 11px;background:url(images/newyear_omikuji_slip.webp) center/100% 100% no-repeat;color:#1c0f0c}
#ny-omi .mini .fr em{flex:1;display:flex;flex-direction:column;justify-content:center;font:400 clamp(27px,8.4vw,40px)/1.02 "NYFude","Noto Serif JP",serif}
#ny-omi .mini .fr em i{font-style:normal}
#ny-omi .mini .fr img{width:27px;height:27px;object-fit:contain}
#ny-omi .mini .fr small{font-size:11px;font-weight:700;margin-top:2px}
#ny-omi .mini.g-chukichi .fr{background-color:#f4bfae;background-blend-mode:multiply}
#ny-omi .mini.g-daikichi .fr{background-color:#ffdf80;background-blend-mode:multiply}
#ny-omi .mini.g-daikichi .fr em{color:#b0101f}
#ny-omi .sum{position:absolute;left:0;right:0;bottom:calc(26px + env(safe-area-inset-bottom,0px));text-align:center;animation:nomFade .3s ease-out both}
#ny-omi .ok{min-width:200px;height:48px;border:0;border-radius:6px;background:linear-gradient(180deg,#fbe5a6,#cf9a43);color:#3b1d0d;font:700 16px/1 "Noto Serif JP",serif;letter-spacing:.1em}
#ny-omi .skip[hidden]{display:none}
#ny-omi .got{display:flex;flex-wrap:wrap;justify-content:center;gap:5px 6px;max-width:430px;margin:0 auto 14px;padding:0 14px}
#ny-omi .got span{padding:4px 9px;border-radius:12px;background:rgba(255,240,205,.13);font-size:12px;font-weight:700}
#ny-omi .note{margin:0 0 9px;font-size:11px;color:#e6cdb0}
/* 超大吉：鎌 → 暗転 → 鐘 → 衣装 */
#ny-omi .cut{position:absolute;left:-92px;top:-288px;width:184px;height:530px}
#ny-omi .cut .slip{left:0;top:0;animation:none}
#ny-omi .cut .slip *{animation:none}
#ny-omi .cut.a{clip-path:polygon(0 0,100% 0,100% 45%,0 64%);animation:nomA .7s cubic-bezier(.4,0,.8,.6) .2s both}
#ny-omi .cut.b{clip-path:polygon(0 64%,100% 45%,100% 100%,0 100%);animation:nomB .7s cubic-bezier(.4,0,.8,.6) .2s both}
@keyframes nomA{0%{transform:none;opacity:1}100%{transform:translate(70px,-90px) rotate(20deg);opacity:0}}
@keyframes nomB{0%{transform:none;opacity:1}100%{transform:translate(-60px,170px) rotate(-16deg);opacity:0}}
#ny-omi .kama{position:absolute;left:-310px;top:-310px;width:620px;height:620px;animation:nomKama .42s cubic-bezier(.4,0,.3,1) both}
@keyframes nomKama{0%{transform:translate(250px,-190px) rotate(80deg);opacity:0}18%{opacity:1}80%{opacity:1}100%{transform:translate(-190px,150px) rotate(-120deg);opacity:0}}
#ny-omi .slash{position:absolute;left:-520px;top:-4px;width:1040px;height:8px;border-radius:50%;background:linear-gradient(90deg,rgba(255,60,90,0),#ff7d95 22%,#fff 50%,#ff7d95 78%,rgba(255,60,90,0));transform:rotate(-28deg);animation:nomSlash .5s ease-out .16s both}
@keyframes nomSlash{0%{transform:rotate(-28deg) scaleX(0);opacity:1}40%{transform:rotate(-28deg) scale(1,2.4);opacity:1}100%{transform:rotate(-28deg) scale(1.05,.1);opacity:0}}
#ny-omi .dark{position:absolute;inset:0;background:#050206;animation:nomFade .5s ease-out both}
#ny-omi .ring{position:absolute;left:-60px;top:-60px;width:120px;height:120px;border-radius:50%;border:2px solid #ffdf94;opacity:0;animation:nomRing 1.9s ease-out both}
@keyframes nomRing{0%{transform:scale(.2);opacity:.95}100%{transform:scale(8);opacity:0}}
#ny-omi .god{position:absolute;inset:0;background:radial-gradient(90% 62% at 50% 40%,#fff0b8 0,#e0a53b 34%,#7a3112 70%,#2a0b10 100%);animation:nomFade .7s ease-out both}
#ny-omi .god .rays{left:50%;top:42%;margin:-420px 0 0 -420px;opacity:.75}
#ny-omi .god .art{position:absolute;left:50%;top:0;height:86%;width:auto;max-width:none;transform:translateX(-50%);animation:nomArt 1s cubic-bezier(.2,.8,.3,1) .15s both;-webkit-mask:linear-gradient(180deg,#000 80%,transparent 100%);mask:linear-gradient(180deg,#000 80%,transparent 100%)}
@keyframes nomArt{from{opacity:0;transform:translateX(-50%) translateY(26px) scale(1.07)}to{opacity:1;transform:translateX(-50%)}}
#ny-omi .god .txt{position:absolute;left:0;right:0;bottom:0;padding:60px 16px calc(24px + env(safe-area-inset-bottom,0px));text-align:center;background:linear-gradient(180deg,rgba(40,8,14,0),rgba(40,8,14,.88) 42%);animation:nomFade .5s ease-out .8s both}
#ny-omi .god h2{margin:0;font:400 62px/1 "NYFude","Noto Serif JP",serif;letter-spacing:.08em;text-indent:.08em;color:#fff0b4;text-shadow:0 2px 0 #8a1420,0 0 18px #ffb52e;animation:nomGr .45s cubic-bezier(.2,1.2,.4,1) .85s both}
#ny-omi .god p{margin:10px 0 14px;font-size:13px;line-height:1.6;color:#ffe9bd}
#ny-omi .god p b{display:block;font-size:18px;color:#fff}
#ny-omi .petal{position:absolute;top:-24px;width:15px;height:11px;border-radius:80% 10% 80% 10%;background:linear-gradient(135deg,#fff3f4,#f39aae);animation:nomPetal linear infinite both}
@keyframes nomPetal{from{transform:translate3d(0,0,0) rotate(0)}to{transform:translate3d(70px,110vh,0) rotate(560deg)}}
@media (prefers-reduced-motion:reduce){#ny-omi .tube,#ny-omi .rays{animation-duration:.01s;animation-iteration-count:1}}
`;
  const TUBE = '<img src="images/newyear_omikuji_tube.webp" alt=""><b><i>御</i><i>神</i><i>籤</i></b>';

  let cur = null;
  function style(){ if(document.getElementById('ny-omi-style')) return; const s = document.createElement('style'); s.id = 'ny-omi-style'; s.textContent = CSS; document.head.appendChild(s); }
  // 開いた時の引っかかりを避けるため、使う絵を先に読んでおく
  function preload(){ style();
unlock();
    try{ document.fonts?.load('40px NYFude', '超大吉'); }catch(_){} ['images/newyear_omikuji_tube.webp','images/newyear_omikuji_slip.webp','images/chara_28_b_cut.webp','images/newyear_ex_scythe_long.webp'].forEach(u => { const i = new Image(); i.src = u; i.decode?.().catch(() => {}); }); }

  function play(results, opt){
    close(false); style();
    const list = (results || []).slice().sort((a, b) => (ORDER[a.grade] || 0) - (ORDER[b.grade] || 0)); if(!list.length) return;
    const o = opt || {}, grades = o.grades || {}, name = x => (o.names || {})[x.item_id] || x.item_name || x.item_id, icon = x => (o.icon && o.icon(x)) || '';
    const root = document.createElement('div'); root.id = 'ny-omi'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'おみくじ');
    root.innerHTML = '<div class="wrap"></div><span class="skip">タップで進む</span>'; document.body.appendChild(root);
    const me = cur = { root, timers:[], step:null, done:false, onDone:o.onDone }, wrap = root.querySelector('.wrap'), skip = root.querySelector('.skip');
    const later = (ms, f) => me.timers.push(setTimeout(() => { if(cur === me) f(); }, ms));
    // タップで「今の場面を飛ばした後」へ進む
    const go = (f, next) => { me.timers.forEach(clearTimeout); me.timers = []; me.step = next; f(); };
    const big = g => (grades[g] || g).split('').map(c => '<i>' + esc(c) + '</i>').join('');
    const note = o.note ? '<p class="note">' + esc(o.note) + '</p>' : '';
    const top = list[list.length - 1], win = top.grade === 'tokusho', fake = { grade:'suekichi', item_id:'level_exp_small', qty:5 };
    const tally = {}; list.slice().reverse().forEach(x => { tally[x.item_id] = tally[x.item_id] || { x, q:0 }; tally[x.item_id].q += Number(x.qty || 1); });
    const got = list.length > 1 ? '<div class="got">' + Object.values(tally).map(v => '<span>' + esc(name(v.x)) + ' ×' + v.q + '</span>').join('') + '</div>' : '';
    const prize = x => { const u = icon(x); return '<div class="pr">' + (u ? '<img src="' + esc(u) + '" alt="">' : '') + '<b>' + esc(name(x)) + '<br>×' + Number(x.qty || 1) + '</b></div>'; };
    const slip = (x, cls) => '<div class="slip g-' + x.grade + (cls || '') + '"><span class="hd">御神籤</span><div class="gr">' + big(x.grade) + '</div>' + prize(x) + '</div>';
    const finishBar = () => { skip.hidden = true; const s = document.createElement('div'); s.className = 'sum'; s.innerHTML = got + note + '<button type="button" class="ok">OK</button>'; root.appendChild(s); me.step = null; me.done = true; };

    // ---- 1本 ----
    const shake = () => { const tip = TIP[top.grade] || 'white'; wrap.innerHTML = '<div class="tube">' + TUBE + '<div class="hole"><div class="stick ' + tip + '"></div></div><div class="glint ' + tip + '"></div></div>'; se('newyear_shake', .8); };
    const showSlip = () => go(() => {
      wrap.innerHTML = (top.grade === 'daikichi' ? '<div class="rays"></div>' : '') + slip(win ? fake : top, ' is-open'); se('newyear_paper', .8);
      if(win) later(1500, scythe); else { me.step = null; later(420, finishBar); }
    }, win ? scythe : null);
    // ---- 10本 ----
    const ten = () => go(() => {
      wrap.innerHTML = ''; const g = document.createElement('div'); g.className = 'ten';
      g.innerHTML = list.map((x, i) => { const v = x.grade === 'tokusho' ? fake : x, u = icon(v); return '<div class="mini g-' + v.grade + '" style="animation-delay:' + i * 40 + 'ms"><span class="bk">吉</span><span class="fr"><em>' + big(v.grade) + '</em>' + (u ? '<img src="' + esc(u) + '" alt="">' : '') + '<small>×' + Number(v.qty || 1) + '</small></span></div>'; }).join('');
      root.appendChild(g); const cards = [...g.children];
      let t = 620; cards.forEach((c, i) => { const last = i === cards.length - 1; if(last) t += 420; later(t, () => { c.classList.add('is-up'); se('newyear_paper', .6); }); t += 170; });
      later(t + 420, () => endTen(cards));
      me.cards = cards;
    }, () => endTen(me.cards));
    const endTen = cards => go(() => { cards.forEach(c => c.classList.add('is-up')); if(win) later(700, () => { cards[0].parentNode.remove(); wrap.innerHTML = slip(fake, ''); later(350, scythe); }); else finishBar(); }, win ? () => { cards[0].parentNode?.remove(); scythe(); } : null);
    // ---- 超大吉 ----
    function scythe(){ go(() => {
      root.querySelector('.ten')?.remove(); const s = slip(fake, '');
      wrap.innerHTML = '<div class="cut a">' + s + '</div><div class="cut b">' + s + '</div><div class="slash"></div><img class="kama" src="images/newyear_ex_scythe_long.webp" alt="">'; later(60, () => se('newyear_slash', .9));
      later(950, bell);
    }, outfit); }
    function bell(){ go(() => {
      wrap.innerHTML = ''; const d = document.createElement('div'); d.className = 'dark'; root.insertBefore(d, wrap);
      later(520, () => { se('newyear_bell', 1); wrap.innerHTML = '<div class="ring"></div><div class="ring" style="animation-delay:.28s"></div><div class="ring" style="animation-delay:.6s"></div>'; });
      later(2300, outfit);
    }, outfit); }
    function outfit(){ go(() => {
      root.querySelector('.dark')?.remove(); root.querySelector('.ten')?.remove(); wrap.innerHTML = ''; skip.hidden = true;
      const g = document.createElement('div'); g.className = 'god';
      g.innerHTML = '<div class="rays"></div><img class="art" src="images/chara_28_b_cut.webp" alt="ミモザ（晴れの日）">' + Array.from({ length:16 }, (_, i) => '<i class="petal" style="left:' + (i * 6.4 - 6).toFixed(1) + '%;animation-duration:' + (5 + (i * 37 % 40) / 10).toFixed(1) + 's;animation-delay:-' + ((i * 53 % 80) / 10).toFixed(1) + 's"></i>').join('') +
        '<div class="txt"><h2>' + esc(grades.tokusho || '超大吉') + '</h2><p><b>' + esc(name(top)) + '</b>' + (list.length > 1 ? 'ほか ' + (list.length - 1) + '本の景品も受け取りました' : 'を手に入れました') + '</p>' + note + '<button type="button" class="ok">OK</button></div>';
      root.appendChild(g); me.done = false; later(900, () => { me.done = true; });
    }, null); }

    root.addEventListener('click', e => {
      if(e.target.closest('.ok')){ close(true); return; }
      if(me.step){ const f = me.step; me.step = null; f(); }
    });
    if(list.length > 1) ten(); else { shake(); me.step = showSlip; later(1950, showSlip); }
  }
  function close(cb){ const c = cur; if(!c) return; cur = null; c.timers.forEach(clearTimeout); c.root.remove(); if(cb && c.onDone) try{ c.onDone(); }catch(_){} }
  window.NewYearOmikuji = Object.freeze({ play, close:() => close(false), preload, isOpen:() => !!cur });
})();
