// =========================================================
// ZERAPHIA build2274 — 起動スプラッシュのアニメーション（3SA WORKS）
// ---------------------------------------------------------
// 白黒のまま約2.9秒（下の秒数は1倍速の値。SPEED＝0.7で再生）：
//   0.00–0.55s  狼のS（images/splash_emblem.webp）が墨のにじみのように浮かぶ
//   0.55–0.72s  ぐっと溜める（わずかに縮む）
//   0.70–1.10s  口元で「ボッ」と小さく火を噴く（一瞬ふくらんで、すぐ口から離れて消える・火の粉が少し）
//   1.05–1.55s  「3SA WORKS」（images/splash_text.webp）が下からスッと出る
//   ～2.00s     そのまま見せて終了 → 本編が暗転してタイトルへ
// ・タップで最後の絵まで飛ばす。
// ・画像が読めない（2.2秒待っても届かない）／「タイトルに戻る」の再読み込みでは動かさず、静止画（splash.webp）を出す。
//   省モーション設定（iOSの「視差効果を減らす」）でも動かす（build2278）。
// ・動いたか・動かなかった理由は localStorage の zeraphia_splash_last に残る（state:'animated'／'static'、reason）。
// ・静止画は最初から隠してある（index.html の .splash-anim-wait）。アニメーションが始まれば隠したまま、やめる時に出す。
// ・本編は window.zeraphiaSplashDone（Promise）を待つ（index.html のスプラッシュ待ち）。
// ・位置はロゴ画像（1169×1169）上の座標。エンブレム左上(324,157)、文字左上(107,815)、口元(824,257)。
// =========================================================
(function(){
  'use strict';
  var splash = document.getElementById('splash');
  if(!splash){ window.zeraphiaSplashDone = Promise.resolve(); return; }

  var finish;
  window.zeraphiaSplashDone = new Promise(function(r){ finish = r; });
  // build2276: アニメーションをやめる時は、隠しておいた静止画を出す
  // build2278: 動かなかった理由を記録（確認用：localStorage の zeraphia_splash_last ／ window.zeraphiaSplashInfo）
  var T0 = Date.now();
  function note(state, reason){
    var info = { state:state, reason:reason || '', ms:Date.now() - T0, ua:navigator.userAgent.slice(0, 120), at:new Date().toISOString() };
    window.zeraphiaSplashInfo = info;
    try{ localStorage.setItem('zeraphia_splash_last', JSON.stringify(info)); }catch(_){}
    try{ console.log('[splash]', state, reason || '', info.ms + 'ms'); }catch(_){}
  }
  function bail(reason){ note('static', reason); if(!window.zeraphiaSplashStarted) splash.classList.remove('splash-anim-wait'); finish(); }

  try{
    if(sessionStorage.getItem('sasaphia_return_to_title') === '1') return bail('return-to-title');
  }catch(_){}
  // build2278: 省モーション設定（iOSの「視差効果を減らす」）でも動かす（約3秒のロゴ演出。ゲーム本編の演出も同じ扱い）
  // 本編がすでにスプラッシュを閉じ始めていた／静止画で進めると決めていたら（読み込みが遅れた時）何もしない
  if(window.zeraphiaSplashStaticOnly || splash.style.display === 'none' || splash.style.opacity === '0') return bail('too-late');

  var LOGO = 1169;
  var EM = { x:324, y:157, src:'images/splash_emblem.webp?v=2274' };
  var TX = { x:107, y:815, src:'images/splash_text.webp?v=2274' };
  var MOUTH = { x:820, y:266 };
  var DUR = 2.0;
  var SPEED = 0.7;   // build2277: 再生の速さ（0.7倍速。下の秒数はすべて1倍速のときの値で、実際は約2.9秒）

  function load(src){
    return new Promise(function(res, rej){
      var im = new Image();
      im.decoding = 'async';
      im.onload = function(){ (im.decode ? im.decode() : Promise.resolve()).then(function(){ res(im); }, function(){ res(im); }); };
      im.onerror = rej;
      im.src = src;
    });
  }
  // build2278: 画像を待つのは最大2.2秒（iOSの初回・回線が遅い時の余裕）
  var timeout = new Promise(function(_, rej){ setTimeout(function(){ rej(new Error('image-timeout')); }, 2200); });

  Promise.race([Promise.all([load(EM.src), load(TX.src)]), timeout]).then(function(ims){
    if(window.zeraphiaSplashStaticOnly || splash.style.display === 'none' || splash.style.opacity === '0') return bail('too-late-after-images');
    try{ start(ims[0], ims[1]); }catch(e){ bail('start-error: ' + (e && e.message || e)); }
  }).catch(function(e){ bail((e && e.message) || 'image-error'); });

  // --- 小道具 ---
  function clamp(v,a,b){ return v < a ? a : v > b ? b : v; }
  function seg(t,a,b){ return clamp((t - a) / (b - a), 0, 1); }
  function easeOut(u){ return 1 - Math.pow(1 - u, 3); }
  function easeInOut(u){ return u < .5 ? 4*u*u*u : 1 - Math.pow(-2*u + 2, 3) / 2; }
  function easeOutBack(u){ var c = 1.6; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }
  // 決まった乱数（毎回同じ動き）
  var seed = 20261205;
  function rnd(){ seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

  function start(emImg, txImg){
    window.zeraphiaSplashStarted = true;   // build2276: 始まった印（静止画に切り替える保険のタイマーを止める）
    note('animated', '');
    var cv = document.createElement('canvas');
    cv.className = 'splash-anim';
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    splash.appendChild(cv);
    var img = splash.querySelector('img');
    var ctx = cv.getContext('2d');
    var fx = document.createElement('canvas'), fctx = fx.getContext('2d');   // 炎だけを描いて、白い切り込みを抜く
    var W = 0, H = 0, dpr = 1, S = 0, ox = 0, oy = 0;

    function layout(){
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = splash.clientWidth || window.innerWidth; H = splash.clientHeight || window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      fx.width = cv.width; fx.height = cv.height;
      // 今の静止画と同じ大きさ（幅72%・最大380px の正方形）
      S = Math.min(W * .72, 380);
      ox = (W - S) / 2; oy = (H - S) / 2;
    }
    layout();
    window.addEventListener('resize', layout);
    var L = function(v){ return v / LOGO * S; };   // ロゴ座標 → 画面

    // にじみの輪郭（ぎざぎざの円）
    var inkN = 56, inkR = [];
    for(var i = 0; i < inkN; i++) inkR.push(.86 + rnd() * .28);

    // 炎の舌：角度のずれ・長さ・太さ・揺れ方
    //   小さな火：3枚の舌。cut＝白い切り込みを入れる舌
    var tongues = [
      { off: -0.42, len:0.62, w:.016, ph:0.0, cut:false },
      { off:  0.00, len:1.00, w:.030, ph:2.1, cut:true  },
      { off:  0.40, len:0.55, w:.014, ph:4.2, cut:false }
    ];
    var A0 = -0.55;           // 吹く向き（右上）
    var FL = 0.19;            // 炎の長さ（ロゴの大きさに対して）。小さく「ボッ」
    var BURST = .70, POP = .78, LIFT0 = .84, LIFT1 = 1.10;   // 噴く→ふくらみきる→口から離れ始め→消える

    // 火の粉
    var embers = [], lastEmber = 0;
    function spawnEmber(t, mx, my, dir, len){
      var u = .6 + rnd() * .4, a = dir + (rnd() - .5) * 1.2, sp = (.18 + rnd() * .22) * S;
      embers.push({ x: mx + Math.cos(dir) * len * u, y: my + Math.sin(dir) * len * u,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - S * .05, born: t, life: .28 + rnd() * .22,
        size: (.007 + rnd() * .008) * S, rot: rnd() * 6.28, vr: (rnd() - .5) * 14 });
    }

    function flameShape(c, mx, my, tg, t, k, tail){
      // k：長さの倍率（0→1で伸びる）、tail：根元が口から離れる量（0→1で消える）
      var flick = 1 + .10 * Math.sin(t * 29 + tg.ph * 1.7) + .06 * Math.sin(t * 13 + tg.ph * 3);
      var len = FL * S * tg.len * k * flick;
      if(len < 2) return null;
      var dir = A0 + tg.off * (0.75 + 0.25 * k) + .04 * Math.sin(t * 9 + tg.ph);
      var cx = Math.cos(dir), cy = Math.sin(dir), px = -cy, py = cx;
      var N = 22, left = [], right = [], mid = [];
      var u0 = tail;
      for(var j = 0; j <= N; j++){
        var u = u0 + (1 - u0) * (j / N);
        // 揺れ＋先ほど上へ反る（炎は立ちのぼる）。px,py は右下向きなので、上へはマイナス
        var wob = Math.sin(u * 7 - t * 26 + tg.ph) * len * .10 * u - len * .35 * u * u;   // 揺れと反りは炎の長さに比例
        var bx = mx + cx * len * u + px * wob, by = my + cy * len * u + py * wob;
        // 口では細く、先へ行くほど太り、最後の3割でとがる
        // 口では細く、4割あたりでふくらみ、先はとがる（しずく形の炎）
        var prof = u < .38 ? .30 + .70 * Math.sin(u / .38 * Math.PI / 2) : Math.pow((1 - u) / .62, 1.15);
        var hw = tg.w * S * prof * (1 - .6 * tail);
        left.push([bx + px * hw, by + py * hw]); right.push([bx - px * hw, by - py * hw]); mid.push([bx, by, hw]);
      }
      c.beginPath();
      c.moveTo(left[0][0], left[0][1]);
      for(var a = 1; a < left.length; a++){ var p0 = left[a - 1], p1 = left[a]; c.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2); }
      var tip = mid[mid.length - 1]; c.lineTo(tip[0], tip[1]);
      for(var b = right.length - 1; b > 0; b--){ var q0 = right[b], q1 = right[b - 1]; c.quadraticCurveTo(q0[0], q0[1], (q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2); }
      c.closePath();
      return { mid: mid, px: px, py: py, len: len, dir: dir };
    }
    // ロゴの白い切り込みと同じ、細い三日月形
    function cutShape(c, info, side){
      var m = info.mid, n = m.length, from = Math.floor(n * .28), to = Math.floor(n * .82);
      if(to - from < 3) return;
      c.beginPath();
      for(var j = from; j <= to; j++){
        var r = (j - from) / (to - from), w = Math.sin(r * Math.PI) * m[j][2] * .26, o = m[j][2] * .30 * side;
        var x = m[j][0] + info.px * (o + w), y = m[j][1] + info.py * (o + w);
        if(j === from) c.moveTo(x, y); else c.lineTo(x, y);
      }
      for(var k2 = to; k2 >= from; k2--){
        var r2 = (k2 - from) / (to - from), w2 = Math.sin(r2 * Math.PI) * m[k2][2] * .26, o2 = m[k2][2] * .30 * side;
        c.lineTo(m[k2][0] + info.px * (o2 - w2), m[k2][1] + info.py * (o2 - w2));
      }
      c.closePath(); c.fill();
    }

    var t0 = performance.now(), skip = false, ended = false;
    splash.addEventListener('click', function(){ skip = true; }, { once:true });

    function frame(now){
      var t = skip ? DUR : (now - t0) / 1000 * SPEED;
      if(t > DUR) t = DUR;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // 炎を吹いた瞬間の小さな揺れ
      var sh = seg(t, BURST, BURST + .12), shake = (1 - sh) * (sh > 0 ? 1 : 0) * S * .003;
      var sx = shake ? (Math.sin(t * 97) * shake) : 0, sy = shake ? (Math.cos(t * 83) * shake) : 0;
      ctx.translate(sx, sy);

      // 1) 狼のS：墨のにじみ ＋ 溜め
      var ink = easeOut(seg(t, 0, .55));
      var charge = seg(t, .55, BURST), release = seg(t, BURST, BURST + .10);
      var sc = 1 - .035 * Math.sin(charge * Math.PI / 2) * (1 - release) + .02 * Math.sin(release * Math.PI);
      var ex = ox + L(EM.x), ey = oy + L(EM.y), ew = L(emImg.width), eh = L(emImg.height);
      var ecx = ex + ew * .45, ecy = ey + eh * .62;
      ctx.save();
      ctx.translate(ecx, ecy); ctx.scale(sc, sc); ctx.translate(-ecx, -ecy);
      if(ink < 1){
        var R = Math.hypot(ew, eh) * .75 * ink;
        ctx.beginPath();
        for(var i = 0; i < inkN; i++){
          var a = i / inkN * Math.PI * 2, rr = R * inkR[i];
          var x = ecx + Math.cos(a) * rr, y = ecy + Math.sin(a) * rr;
          if(i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.clip();
        ctx.globalAlpha = .25 + .75 * ink;
      }
      ctx.drawImage(emImg, ex, ey, ew, eh);
      ctx.restore();

      // 2) 炎
      var mx = ox + L(MOUTH.x), my = oy + L(MOUTH.y);
      var grow = t < BURST ? 0 : easeOutBack(seg(t, BURST, POP));
      var tail = easeInOut(seg(t, LIFT0, LIFT1));
      // 離れた火は少し上へ浮いて消える
      var lift = tail * S * .05;
      if(t >= BURST && t < LIFT1){
        fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        fctx.clearRect(0, 0, W, H);
        fctx.fillStyle = '#000';
        var infos = [];
        for(var g = 0; g < tongues.length; g++){
          var info = flameShape(fctx, mx, my - lift, tongues[g], t, grow * (1 - .35 * tail), tail);
          if(info){ fctx.fill(); infos.push([tongues[g], info]); }
        }
        fctx.globalCompositeOperation = 'destination-out';
        for(var h = 0; h < infos.length; h++) if(infos[h][0].cut) cutShape(fctx, infos[h][1], h % 2 ? 1 : -1);
        fctx.globalCompositeOperation = 'source-over';
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fx, sx * dpr, sy * dpr); ctx.restore();
        // 火の粉（炎の先から）
        // 火の粉：噴いた瞬間と、消える時に少しだけ
        var main = infos.length ? infos[1 < infos.length ? 1 : 0][1] : null;
        if(main && !lastEmber && t >= POP){ lastEmber = 1; for(var q = 0; q < 4; q++) spawnEmber(t, mx, my, main.dir, main.len); }
        if(main && lastEmber === 1 && t >= LIFT0 + .12){ lastEmber = 2; for(var q2 = 0; q2 < 3; q2++) spawnEmber(t, mx, my - lift, main.dir, main.len); }
      }
      // 火の粉：ひし形がくるくる回りながら小さくなって消える
      ctx.fillStyle = '#000';
      for(var e = embers.length - 1; e >= 0; e--){
        var em = embers[e], age = t - em.born;
        if(age < 0 || age > em.life){ if(age > em.life) embers.splice(e, 1); continue; }
        var lu = age / em.life, s2 = em.size * (1 - lu);
        var x2 = em.x + em.vx * age, y2 = em.y + em.vy * age;
        ctx.save(); ctx.translate(x2, y2); ctx.rotate(em.rot + em.vr * age);
        ctx.beginPath(); ctx.moveTo(0, -s2); ctx.lineTo(s2 * .55, 0); ctx.lineTo(0, s2); ctx.lineTo(-s2 * .55, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // 3) 3SA WORKS：下からスッと
      var tu = easeOut(seg(t, 1.05, 1.55));
      if(tu > 0){
        ctx.save();
        ctx.globalAlpha = tu;
        ctx.drawImage(txImg, ox + L(TX.x), oy + L(TX.y) + (1 - tu) * S * .045, L(txImg.width), L(txImg.height));
        ctx.restore();
      }

      if(t >= DUR){
        if(!ended){ ended = true; window.removeEventListener('resize', layout); finish(); }
        return;   // 最後の絵のまま止めておく（本編が暗転させて閉じる）
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
})();
