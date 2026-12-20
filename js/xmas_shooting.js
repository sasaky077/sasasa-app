// =========================================================
// ZERAPHIA build2335 / build2372 — クリスマスイベント「影の射的屋」（4日目の謎解き）
// ---------------------------------------------------------
// build2372: 目押し式に変更。1発ごとに
//   ① 左右（縦の線が左右に動く）→ ② 高さ（横の線が上下に動く）→ ③ 威力（ゲージが伸び縮みする）
//   をタップで止めて撃つ。景品ごとに「落とすのに必要な威力」があり、足りないと当たっても揺れるだけ。
//   威力がとても弱いとコルクが届かずに手前で落ちる。
// ・コルク弾10発。景品は3段の棚に止まって並ぶ（銀の鈴の位置は毎回変わる）。
// ・目的は、いちばん上の段の「銀の鈴」を落とすこと（威力75以上で当てる）。
//   ほかの景品も落とせるが、弾が減るだけ（ごほうびは物語の贈り物で渡す）。
// ・RPG の { call:'shooting' } から呼ぶ（js/xmas_event.js の callHandler）。
//   鈴を落とせたら { ok:true }、弾が切れたら { ok:false, message }（RPG側で中断 → 影に話しかけるともう一度）。
// ・端末の中だけで動く（サーバー不要。結果で付与するものは無い）。
// ・build2372: RPGより必ず前に出す（z-index を最前面に。RPG表示中に裏へ回り「始まっていない」ように見えた）
// ・build2440: 景品モード play({ mode:'prize', prizes }) を追加（射的券で遊ぶ）。
//   射的券1枚でコルク3発。7段階の景品が棚に並び、上の段・小さい・必要な威力が高いほど難しい。
//   景品をひとつ落とした時点で終わり → { ok:true, prize:'景品ID' }。3発とも外したら { ok:false, prize:null }。
//   途中で閉じると券がむだになるので、景品モードでは閉じるボタンを出さない。
// =========================================================
(function(){
  'use strict';

  const CORKS_STORY = 10;
  // 目押しの速さ（端から端までのミリ秒）。小さいほど速い
  const SWEEP_X_MS = 1250, SWEEP_Y_MS = 1100, SWEEP_P_MS = 800;
  const SHORT_POWER = 15;    // これ未満はコルクが届かない
  const BELL_POWER = 75;     // 銀の鈴を落とすのに必要な威力
  const IMG = {
    shadow: 'images/xmas_shadow_santa.webp',
    bell:   'rpg/images/obj_silver_bell.webp',
    gift:   'rpg/images/obj_gift_box.webp',
    hat:    'rpg/images/obj_santa_hat.webp',
    bag:    'rpg/images/obj_xmas_bag_drop.webp',
    snow:   'rpg/images/obj_snowman.webp',
    gbell:  'rpg/images/obj_xmas_bell_drop.webp?v=2302'
  };
  // 棚：y＝棚の高さ（%）、items＝並ぶ景品（w＝幅%、need＝落とすのに必要な威力）
  const SHELVES = [
    { y: 34, items: [ { k:'bell', w:11, need:BELL_POWER, target:true }, { k:'gift', w:12, need:45 }, { k:'hat', w:12, need:35 }, { k:'gbell', w:10, need:50 } ] },
    { y: 58, items: [ { k:'bag', w:13, need:40 }, { k:'snow', w:12, need:55 }, { k:'gift', w:13, need:45 } ] },
    { y: 82, items: [ { k:'snow', w:14, need:55 }, { k:'bag', w:14, need:40 }, { k:'gift', w:15, need:45 }, { k:'hat', w:13, need:35 } ] }
  ];
  const X_MIN = 4, X_MAX = 96, Y_MIN = 12, Y_MAX = 90;

  function ensureStyle(){
    if(document.getElementById('xs-style-v2372')) return;
    const st = document.createElement('style'); st.id = 'xs-style-v2372';
    st.textContent = `
#xmas-shooting{position:fixed!important;inset:0!important;z-index:2147483000!important;visibility:visible!important;display:flex;flex-direction:column;align-items:center;color:#5c4627;font-family:"Noto Serif JP",serif;
  background:radial-gradient(circle at 50% -8%,rgba(230,199,132,.35),transparent 52%),linear-gradient(180deg,#fbf8f1 0%,#f4ecdc 60%,#efe4cf 100%);
  padding:calc(env(safe-area-inset-top,0px) + 14px) 14px calc(env(safe-area-inset-bottom,0px) + 12px);opacity:0;transition:opacity .25s;-webkit-user-select:none;user-select:none;touch-action:manipulation;overflow:hidden}
#xmas-shooting.show{opacity:1}
#xmas-shooting .xs-close{position:absolute;top:calc(env(safe-area-inset-top,0px) + 8px);right:10px;width:40px;height:40px;border:0;padding:0;background:url(images/button_close.webp) center/contain no-repeat;cursor:pointer;z-index:2}
#xmas-shooting .xs-top{width:min(100%,440px);text-align:center;margin-bottom:6px}
#xmas-shooting .xs-top small{display:block;font-family:"Cinzel",serif;font-size:9px;letter-spacing:.3em;color:#b58b3d}
#xmas-shooting .xs-top b{font-size:19px;letter-spacing:.14em;font-weight:600;color:#705630}
#xmas-shooting .xs-top p{margin:3px 0 0;font-size:11px;color:#8f7a58}
#xmas-shooting .xs-steps{width:min(100%,440px);display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:6px}
#xmas-shooting .xs-step{border:1px solid rgba(183,145,75,.45);background:rgba(255,253,247,.7);padding:4px 2px;text-align:center;font-size:11px;color:#a08a66;letter-spacing:.06em;transition:background .15s,color .15s}
#xmas-shooting .xs-step em{display:block;font-style:normal;font-family:"Cinzel",serif;font-size:12px;color:#8a6214;min-height:15px}
#xmas-shooting .xs-step.on{background:linear-gradient(180deg,#b8923f,#8a6214);color:#fff8e6;border-color:#8a6214}
#xmas-shooting .xs-step.on em{color:#fff3c8}
#xmas-shooting .xs-stage{position:relative;width:min(100%,440px,calc((100dvh - 300px) * .81));aspect-ratio:3/3.7;overflow:hidden;border:1px solid rgba(183,145,75,.6);
  background:radial-gradient(ellipse at 50% 22%,rgba(40,30,40,.92),rgba(22,18,28,.97) 70%);box-shadow:0 12px 28px rgba(105,78,37,.2),inset 0 0 40px rgba(0,0,0,.6);cursor:pointer}
#xmas-shooting .xs-stage::before{content:"";position:absolute;left:0;right:0;top:0;height:9%;z-index:4;pointer-events:none;
  background:repeating-linear-gradient(90deg,#b8323d 0 12.5%,#f6efe0 12.5% 25%);clip-path:polygon(0 0,100% 0,100% 70%,93.75% 100%,87.5% 70%,81.25% 100%,75% 70%,68.75% 100%,62.5% 70%,56.25% 100%,50% 70%,43.75% 100%,37.5% 70%,31.25% 100%,25% 70%,18.75% 100%,12.5% 70%,6.25% 100%,0 70%)}
#xmas-shooting .xs-shadow{position:absolute;left:50%;top:6%;width:46%;transform:translateX(-50%);opacity:.55;filter:blur(.4px);pointer-events:none;animation:xsSway 3.2s ease-in-out infinite}
@keyframes xsSway{0%,100%{translate:0 0}50%{translate:0 -4px}}
#xmas-shooting .xs-shelf{position:absolute;left:0;right:0;height:3.2%;z-index:2;pointer-events:none;background:linear-gradient(180deg,#a5733f,#6e4521);box-shadow:0 4px 8px rgba(0,0,0,.45)}
#xmas-shooting .xs-item{position:absolute;z-index:3;pointer-events:none;transform-origin:50% 100%}
#xmas-shooting .xs-item img{display:block;width:100%;height:auto;filter:drop-shadow(0 3px 3px rgba(0,0,0,.45))}
#xmas-shooting .xs-item.target img{filter:drop-shadow(0 0 6px rgba(230,240,255,.9)) drop-shadow(0 3px 3px rgba(0,0,0,.45))}
#xmas-shooting .xs-prize img{filter:drop-shadow(0 0 5px rgba(255,236,180,.55)) drop-shadow(0 3px 3px rgba(0,0,0,.45))!important}
#xmas-shooting .xs-tag{position:absolute;left:50%;top:100%;transform:translateX(-50%);margin-top:3px;white-space:nowrap;font-family:"Noto Serif JP",serif;font-size:8.5px;line-height:1.2;color:#fff3c8;text-align:center;text-shadow:0 1px 2px rgba(0,0,0,.9)}
#xmas-shooting .xs-tag i{display:block;font-style:normal;color:#ffd36a;font-size:7.5px;letter-spacing:-.5px}
#xmas-shooting .xs-item.wobble{animation:xsWobble .5s ease-in-out}
@keyframes xsWobble{0%,100%{rotate:0deg}25%{rotate:-14deg}60%{rotate:10deg}}
#xmas-shooting .xs-item.fall{transition:transform .7s cubic-bezier(.5,0,.9,.6),opacity .7s;opacity:0}
#xmas-shooting .xs-vline,#xmas-shooting .xs-hline{position:absolute;z-index:5;pointer-events:none;background:rgba(255,236,190,.85);box-shadow:0 0 6px rgba(255,220,150,.9)}
#xmas-shooting .xs-vline{top:9%;bottom:0;width:2px;margin-left:-1px}
#xmas-shooting .xs-hline{left:0;right:0;height:2px;margin-top:-1px}
#xmas-shooting .xs-vline.lock,#xmas-shooting .xs-hline.lock{background:rgba(255,120,110,.9);box-shadow:0 0 6px rgba(255,90,80,.9)}
#xmas-shooting .xs-aim{position:absolute;z-index:6;width:26px;height:26px;margin:-13px 0 0 -13px;border:2px solid #ff7a6e;border-radius:50%;pointer-events:none;box-shadow:0 0 8px rgba(255,90,80,.8)}
#xmas-shooting .xs-aim::before,#xmas-shooting .xs-aim::after{content:"";position:absolute;left:50%;top:50%;background:#ff7a6e}
#xmas-shooting .xs-aim::before{width:2px;height:8px;margin:-4px 0 0 -1px}
#xmas-shooting .xs-aim::after{width:8px;height:2px;margin:-1px 0 0 -4px}
#xmas-shooting .xs-cork{position:absolute;z-index:7;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle at 35% 35%,#f3d7a6,#b98a4c 60%,#7c5428);box-shadow:0 1px 3px rgba(0,0,0,.6)}
#xmas-shooting .xs-pop{position:absolute;z-index:8;pointer-events:none;font-family:"Cinzel","Noto Serif JP",serif;font-size:13px;font-weight:700;color:#fff3c8;text-shadow:0 1px 4px rgba(0,0,0,.8);white-space:nowrap;
  transform:translate(-50%,-50%);animation:xsPop .9s ease-out forwards}
@keyframes xsPop{0%{opacity:0;scale:.6}20%{opacity:1;scale:1.1}100%{opacity:0;translate:0 -26px}}
#xmas-shooting .xs-miss{position:absolute;z-index:6;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;pointer-events:none;border:2px solid rgba(255,240,210,.7);animation:xsMiss .45s ease-out forwards}
@keyframes xsMiss{0%{opacity:1;scale:.4}100%{opacity:0;scale:1.6}}
#xmas-shooting .xs-gun{position:absolute;left:50%;bottom:-2%;width:22%;height:16%;transform:translateX(-50%);z-index:5;pointer-events:none;
  background:linear-gradient(180deg,#7d5634,#4a2f19);clip-path:polygon(40% 0,60% 0,64% 55%,100% 72%,100% 100%,0 100%,0 72%,36% 55%);transition:transform .12s}
#xmas-shooting .xs-gun.kick{transform:translateX(-50%) translateY(6%)}
#xmas-shooting .xs-power{width:min(100%,440px);margin-top:8px}
#xmas-shooting .xs-power-head{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;color:#8f7a58;margin-bottom:3px}
#xmas-shooting .xs-power-head b{font-family:"Cinzel",serif;font-size:13px;color:#8a6214}
#xmas-shooting .xs-bar{position:relative;height:16px;border:1px solid rgba(183,145,75,.6);background:linear-gradient(90deg,#efe6d2,#f7f1e4);overflow:visible}
#xmas-shooting .xs-bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#d9b56a,#c9862f 60%,#c0392b)}
#xmas-shooting .xs-bar.idle i{opacity:.35}
#xmas-shooting .xs-bar .xs-mark{position:absolute;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:#8a6214}
#xmas-shooting .xs-bar .xs-mark span{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:2px;font-size:9px;white-space:nowrap;color:#8a6214}
#xmas-shooting .xs-bar .xs-short{position:absolute;left:0;top:0;bottom:0;background:repeating-linear-gradient(135deg,rgba(120,100,80,.18) 0 4px,transparent 4px 8px)}
#xmas-shooting .xs-hud{width:min(100%,440px);display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:16px}
#xmas-shooting .xs-corks{display:flex;flex-wrap:wrap;gap:3px;max-width:58%}
#xmas-shooting .xs-corks i{width:12px;height:12px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#f3d7a6,#b98a4c 60%,#7c5428);box-shadow:0 1px 2px rgba(0,0,0,.3)}
#xmas-shooting .xs-corks i.used{background:rgba(183,145,75,.18);box-shadow:none}
#xmas-shooting .xs-hud b{font-family:"Cinzel","Noto Serif JP",serif;font-size:13px;color:#8a6214;letter-spacing:.06em;white-space:nowrap}
#xmas-shooting .xs-stop{width:min(100%,440px);margin-top:10px;height:50px;border:1px solid #8a6214;background:linear-gradient(180deg,#c9a24f,#8a6214);color:#fff8e6;
  font-family:"Noto Serif JP",serif;font-size:18px;letter-spacing:.3em;box-shadow:0 6px 14px rgba(105,78,37,.3);cursor:pointer}
#xmas-shooting .xs-stop:active{transform:translateY(1px)}
#xmas-shooting .xs-stop[disabled]{opacity:.5}
#xmas-shooting .xs-banner{position:absolute;left:50%;top:50%;z-index:9;transform:translate(-50%,-50%) scale(.7);opacity:0;pointer-events:none;white-space:nowrap;text-align:center;
  padding:14px 26px;background:rgba(255,253,247,.96);border:1px solid rgba(183,145,75,.6);box-shadow:0 12px 30px rgba(0,0,0,.35);
  font-family:"Cinzel","Noto Serif JP",serif;font-size:22px;letter-spacing:.12em;color:#8a6214;transition:transform .25s,opacity .25s}
#xmas-shooting .xs-banner small{display:block;font-family:"Noto Serif JP",serif;font-size:11px;letter-spacing:.04em;margin-top:4px;color:#8f7a58}
#xmas-shooting .xs-banner.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
`;
    document.head.appendChild(st);
  }

  // 往復（三角波）0..1
  function tri(t, ms){ const u = (t / ms) % 2; return u < 1 ? u : 2 - u; }
  function shuffle(a){ for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  let running = null;
  function play(opts){
    if(running) return running;
    const prizeMode = !!(opts && opts.mode === 'prize' && Array.isArray(opts.prizes) && opts.prizes.length);
    const CORKS = prizeMode ? 3 : CORKS_STORY;
    running = new Promise(resolve => {
      ensureStyle();
      const old = document.getElementById('xmas-shooting'); if(old) old.remove();
      const root = document.createElement('div'); root.id = 'xmas-shooting'; root.className = 'zr-over-rpg';
      root.innerHTML = `<button type="button" class="xs-close" aria-label="閉じる" data-close></button>
        <div class="xs-top"><small>SHOOTING GALLERY</small><b>影の射的屋</b><p>${prizeMode ? '射的券1枚で3発。景品をひとつ落とすまで' : '左右 → 高さ → 威力 の順に、タップでゲージを止めて撃つ'}</p></div>
        <div class="xs-steps"><div class="xs-step" data-step="x">① 左右<em data-v="x">―</em></div><div class="xs-step" data-step="y">② 高さ<em data-v="y">―</em></div><div class="xs-step" data-step="p">③ 威力<em data-v="p">―</em></div></div>
        <div class="xs-stage" data-stage><img class="xs-shadow" src="${IMG.shadow}" alt=""><div class="xs-gun" data-gun></div>
          <div class="xs-vline" data-vline></div><div class="xs-hline" data-hline hidden></div><div class="xs-aim" data-aim hidden></div></div>
        <div class="xs-power"><div class="xs-power-head"><span>威力</span><b data-pval>―</b></div>
          <div class="xs-bar idle" data-bar><div class="xs-short" style="width:${SHORT_POWER}%"></div><i data-fill></i>
            ${prizeMode ? '' : `<div class="xs-mark" style="left:${BELL_POWER}%"><span>銀の鈴</span></div>`}</div></div>
        <div class="xs-hud"><div class="xs-corks" data-corks></div><b data-left></b></div>
        <button type="button" class="xs-stop" data-stop>とめる</button>`;
      if(prizeMode) root.querySelector('[data-close]').remove();
      document.body.appendChild(root);
      requestAnimationFrame(() => root.classList.add('show'));
      const $ = s => root.querySelector(s);
      const stage = $('[data-stage]'), gun = $('[data-gun]'), vline = $('[data-vline]'), hline = $('[data-hline]'), aim = $('[data-aim]');
      const bar = $('[data-bar]'), fill = $('[data-fill]'), pval = $('[data-pval]'), stopBtn = $('[data-stop]');
      const corksEl = $('[data-corks]'), leftEl = $('[data-left]');
      let left = CORKS, done = false;
      let step = 'x', stepStart = performance.now(), phase0 = Math.random() * 2;
      let ax = 50, ay = 50, pw = 0;
      const paintCorks = () => {
        corksEl.innerHTML = Array.from({ length: CORKS }, (_, i) => `<i class="${i < CORKS - left ? 'used' : ''}"></i>`).join('');
        leftEl.textContent = `のこり ${left} 発`;
      };
      const paintSteps = () => {
        root.querySelectorAll('[data-step]').forEach(el => el.classList.toggle('on', el.dataset.step === step));
      };
      paintCorks();

      // 棚と景品（止まって並ぶ。いちばん上の段は毎回並びを入れ替える）
      const items = [];
      if(prizeMode){
        // build2440: 景品の棚。段（shelf 0=上 1=中 2=下）ごとに並べ、毎回左右の並びを入れ替える
        const ys = [34, 58, 82];
        [0, 1, 2].forEach(si => {
          const shelf = document.createElement('div'); shelf.className = 'xs-shelf'; shelf.style.top = ys[si] + '%'; stage.appendChild(shelf);
          const list = shuffle(opts.prizes.filter(pz => (pz.shelf | 0) === si));
          const n = list.length;
          list.forEach((pz, i) => {
            const el = document.createElement('div'); el.className = 'xs-item xs-prize';
            const cx = (i + .5) / n * 100 + (Math.random() * 6 - 3);
            el.style.width = pz.w + '%';
            el.style.left = Math.max(1, Math.min(99 - pz.w, cx - pz.w / 2)) + '%';
            el.style.bottom = (100 - ys[si]) + '%';
            el.innerHTML = `<img src="${pz.img}" alt=""><span class="xs-tag"><i>${'★'.repeat(pz.tier)}</i>${pz.qty > 1 ? `×${pz.qty}　` : ''}威力${pz.need}</span>`;
            stage.appendChild(el);
            items.push({ el, need: pz.need, target: true, prize: pz, down: false });
          });
        });
      }
      if(!prizeMode) SHELVES.forEach((sh, si) => {
        const shelf = document.createElement('div'); shelf.className = 'xs-shelf'; shelf.style.top = sh.y + '%'; stage.appendChild(shelf);
        const list = si === 0 ? shuffle(sh.items.slice()) : sh.items;
        const n = list.length;
        list.forEach((it, i) => {
          const el = document.createElement('div'); el.className = 'xs-item' + (it.target ? ' target' : '');
          const cx = (i + .5) / n * 100 + (Math.random() * 4 - 2);
          el.style.width = it.w + '%';
          el.style.left = (cx - it.w / 2) + '%';
          el.style.bottom = (100 - sh.y) + '%';
          el.innerHTML = `<img src="${IMG[it.k]}" alt="">`;
          stage.appendChild(el);
          items.push({ el, need: it.need || 40, target: !!it.target, down: false });
        });
      });

      function startStep(s){
        step = s; stepStart = performance.now(); phase0 = Math.random() * 2;
        paintSteps();
        if(s === 'x'){
          root.querySelector('[data-v="x"]').textContent = '―'; root.querySelector('[data-v="y"]').textContent = '―'; root.querySelector('[data-v="p"]').textContent = '―';
          vline.hidden = false; vline.classList.remove('lock'); hline.hidden = true; hline.classList.remove('lock'); aim.hidden = true;
          bar.classList.add('idle'); fill.style.width = '0%'; pval.textContent = '―';
        }
        if(s === 'y'){ hline.hidden = false; }
        if(s === 'p'){ bar.classList.remove('idle'); }
        stopBtn.disabled = s === 'fire';
      }

      // 目押しのゲージを動かす
      let raf = 0;
      function tick(now){
        const t = now - stepStart;
        if(step === 'x'){
          const ms = SWEEP_X_MS; ax = X_MIN + (X_MAX - X_MIN) * tri(t + phase0 * ms, ms);
          vline.style.left = ax + '%';
        }else if(step === 'y'){
          const ms = SWEEP_Y_MS; ay = Y_MIN + (Y_MAX - Y_MIN) * tri(t + phase0 * ms, ms);
          hline.style.top = ay + '%';
        }else if(step === 'p'){
          const ms = SWEEP_P_MS; pw = Math.round(100 * tri(t, ms)); // 威力は毎回0から伸びる
          fill.style.width = pw + '%'; pval.textContent = pw;
        }
        raf = requestAnimationFrame(tick);
      }
      startStep('x');
      raf = requestAnimationFrame(tick);

      function pop(text, x, y){
        const el = document.createElement('div'); el.className = 'xs-pop'; el.style.left = x + '%'; el.style.top = y + '%';
        el.textContent = text; stage.appendChild(el); setTimeout(() => el.remove(), 920);
      }
      function banner(text, sub, ms){
        return new Promise(res => {
          const b = document.createElement('div'); b.className = 'xs-banner'; b.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
          stage.appendChild(b); requestAnimationFrame(() => b.classList.add('show'));
          setTimeout(() => { b.classList.remove('show'); setTimeout(() => { b.remove(); res(); }, 260); }, ms || 1200);
        });
      }
      function finish(result){
        if(done) return; done = true;
        setTimeout(() => {
          cancelAnimationFrame(raf);
          root.classList.remove('show');
          setTimeout(() => { root.remove(); running = null; resolve(result); }, 260);
        }, 200);
      }
      const wait = ms => new Promise(res => setTimeout(res, ms));

      async function fire(){
        startStep('fire');
        left--; paintCorks();
        gun.classList.add('kick'); setTimeout(() => gun.classList.remove('kick'), 120);
        const x = ax, y = ay, power = pw;
        const cork = document.createElement('div'); cork.className = 'xs-cork'; stage.appendChild(cork);
        if(power < SHORT_POWER){
          // 届かない：手前でぽとっと落ちる
          const ex = 50 + (x - 50) * .3, ey = 90 - (90 - y) * .3;
          await cork.animate([{ left:'50%', top:'90%', transform:'scale(1.4)' }, { left: ex + '%', top: ey + '%', transform:'scale(1)' }, { left: ex + '%', top:'104%', transform:'scale(1)' }],
            { duration: 520, easing:'ease-in', fill:'forwards' }).finished.catch(() => {});
          cork.remove(); pop('とどかない…', ex, Math.min(85, ey));
        }else{
          await cork.animate([{ left:'50%', top:'90%', transform:'scale(1.4)' }, { left: x + '%', top: y + '%', transform:'scale(.7)' }],
            { duration: 150 + (100 - power) * 1.5, easing:'ease-out', fill:'forwards' }).finished.catch(() => {});
          cork.remove();
          // 当たり判定（狙った点が景品の絵に入っているか）
          const r = stage.getBoundingClientRect();
          const px = r.left + x / 100 * r.width, py = r.top + y / 100 * r.height, pad = 3;
          const hit = items.filter(o => !o.down).find(o => {
            const b = o.el.getBoundingClientRect();
            return px >= b.left - pad && px <= b.right + pad && py >= b.top - pad && py <= b.bottom + pad;
          });
          if(!hit){
            const m = document.createElement('div'); m.className = 'xs-miss'; m.style.left = x + '%'; m.style.top = y + '%'; stage.appendChild(m); setTimeout(() => m.remove(), 460);
          }else if(power < hit.need){
            hit.el.classList.remove('wobble'); void hit.el.offsetWidth; hit.el.classList.add('wobble');
            pop(hit.target ? `ぐらっ…（威力${hit.need}が必要）` : 'ぐらっ…', x, y);
          }else{
            hit.down = true;
            pop(power >= 95 ? '会心！' : 'HIT!', x, y);
            hit.el.style.transform = `translateY(${stage.clientHeight * .5}px) rotate(${(Math.random() > .5 ? 1 : -1) * 70}deg)`;
            hit.el.classList.add('fall');
            if(hit.prize){
              await wait(500);
              await banner('命中！', `${hit.prize.name} ×${hit.prize.qty}`, 1500);
              finish({ ok:true, prize: hit.prize.id });
              return;
            }
            if(hit.target){
              await wait(500);
              await banner('命中！', '銀の鈴を撃ち落とした', 1400);
              finish({ ok:true });
              return;
            }
          }
        }
        if(left <= 0 && !done){
          await wait(300);
          if(prizeMode){
            await banner('弾切れ', '今回は、なにも落ちなかった……', 1500);
            finish({ ok:false, prize:null });
            return;
          }
          await banner('弾切れ', '銀の鈴は、棚に残ったまま……', 1400);
          finish({ ok:false, message:'コルクが切れた……影が黙って、新しいコルクを置いた' });
          return;
        }
        await wait(450);
        if(!done) startStep('x');
      }

      function press(){
        if(done || left <= 0) return;
        if(step === 'x'){
          vline.classList.add('lock'); root.querySelector('[data-v="x"]').textContent = 'OK';
          startStep('y');
        }else if(step === 'y'){
          hline.classList.add('lock'); root.querySelector('[data-v="y"]').textContent = 'OK';
          aim.hidden = false; aim.style.left = ax + '%'; aim.style.top = ay + '%';
          startStep('p');
        }else if(step === 'p'){
          root.querySelector('[data-v="p"]').textContent = String(pw);
          fire();
        }
      }

      const closeBtn = root.querySelector('[data-close]');
      if(closeBtn) closeBtn.addEventListener('click', () => finish({ ok:false, message:'' }));
      stage.addEventListener('pointerdown', e => { e.preventDefault(); press(); });
      stopBtn.addEventListener('pointerdown', e => { e.preventDefault(); press(); });
      stopBtn.addEventListener('click', e => e.preventDefault());
    });
    return running;
  }

  window.XmasShooting = Object.freeze({ play, CORKS: CORKS_STORY, BELL_POWER });
})();
