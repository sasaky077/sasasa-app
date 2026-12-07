// =========================================================
// ZERAPHIA build2335 — クリスマスイベント「影の射的屋」（4日目の謎解き）
// ---------------------------------------------------------
// ・コルク弾10発。3段の棚を景品が左右に流れていく。画面をタップした所へ撃つ。
// ・目的は、いちばん上の段の「銀の鈴」を落とすこと（2回当てると落ちる。1回目はぐらっと揺れる）。
//   ほかの景品も当たれば落ちるが、弾が減るだけ（ごほうびは物語の贈り物で渡す）。
// ・RPG の { call:'shooting' } から呼ぶ（js/xmas_event.js の callHandler）。
//   鈴を落とせたら { ok:true }、弾が切れたら { ok:false, message }（RPG側で中断 → 影に話しかけるともう一度）。
// ・端末の中だけで動く（サーバー不要。結果で付与するものは無い）。
// =========================================================
(function(){
  'use strict';

  const CORKS = 10;
  const IMG = {
    shadow: 'images/xmas_shadow_santa.webp',
    bell:   'rpg/images/obj_silver_bell.webp',
    gift:   'rpg/images/obj_gift_box.webp',
    hat:    'rpg/images/obj_santa_hat.webp',
    bag:    'rpg/images/obj_xmas_bag_drop.webp',
    snow:   'rpg/images/obj_snowman.webp',
    gbell:  'rpg/images/obj_xmas_bell_drop.webp?v=2302'
  };
  // 棚：y＝棚の高さ（%）、speed＝1秒に動く量（%）、items＝並ぶ景品
  const SHELVES = [
    { y: 30, speed: 15,  items: [ { k:'bell', w:11, hp:2, target:true }, { k:'gift', w:12 }, { k:'hat', w:12 }, { k:'gbell', w:10 } ] },
    { y: 54, speed: -11, items: [ { k:'bag', w:13 }, { k:'snow', w:12 }, { k:'gift', w:13 }, { k:'hat', w:13 } ] },
    { y: 78, speed: 8,   items: [ { k:'snow', w:14 }, { k:'bag', w:14 }, { k:'gift', w:15 } ] }
  ];

  function ensureStyle(){
    if(document.getElementById('xs-style-v2335')) return;
    const st = document.createElement('style'); st.id = 'xs-style-v2335';
    st.textContent = `
#xmas-shooting{position:fixed;inset:0;z-index:515000;display:flex;flex-direction:column;align-items:center;color:#5c4627;font-family:"Noto Serif JP",serif;
  background:radial-gradient(circle at 50% -8%,rgba(230,199,132,.35),transparent 52%),linear-gradient(180deg,#fbf8f1 0%,#f4ecdc 60%,#efe4cf 100%);
  padding:calc(env(safe-area-inset-top,0px) + 18px) 14px calc(env(safe-area-inset-bottom,0px) + 16px);opacity:0;transition:opacity .25s;-webkit-user-select:none;user-select:none;touch-action:manipulation}
#xmas-shooting.show{opacity:1}
#xmas-shooting .xs-close{position:absolute;top:calc(env(safe-area-inset-top,0px) + 10px);right:10px;width:40px;height:40px;border:0;padding:0;background:url(images/button_close.webp) center/contain no-repeat;cursor:pointer;z-index:2}
#xmas-shooting .xs-top{width:min(100%,440px);text-align:center;margin-bottom:8px}
#xmas-shooting .xs-top small{display:block;font-family:"Cinzel",serif;font-size:9px;letter-spacing:.3em;color:#b58b3d}
#xmas-shooting .xs-top b{font-size:19px;letter-spacing:.14em;font-weight:600;color:#705630}
#xmas-shooting .xs-top p{margin:4px 0 0;font-size:11px;color:#8f7a58}
#xmas-shooting .xs-stage{position:relative;width:min(100%,440px);aspect-ratio:3/3.7;overflow:hidden;border:1px solid rgba(183,145,75,.6);
  background:radial-gradient(ellipse at 50% 22%,rgba(40,30,40,.92),rgba(22,18,28,.97) 70%);box-shadow:0 12px 28px rgba(105,78,37,.2),inset 0 0 40px rgba(0,0,0,.6);cursor:crosshair}
#xmas-shooting .xs-stage::before{content:"";position:absolute;left:0;right:0;top:0;height:9%;z-index:4;pointer-events:none;
  background:repeating-linear-gradient(90deg,#b8323d 0 12.5%,#f6efe0 12.5% 25%);clip-path:polygon(0 0,100% 0,100% 70%,93.75% 100%,87.5% 70%,81.25% 100%,75% 70%,68.75% 100%,62.5% 70%,56.25% 100%,50% 70%,43.75% 100%,37.5% 70%,31.25% 100%,25% 70%,18.75% 100%,12.5% 70%,6.25% 100%,0 70%)}
#xmas-shooting .xs-shadow{position:absolute;left:50%;top:6%;width:46%;transform:translateX(-50%);opacity:.55;filter:blur(.4px);pointer-events:none;animation:xsSway 3.2s ease-in-out infinite}
@keyframes xsSway{0%,100%{translate:0 0}50%{translate:0 -4px}}
#xmas-shooting .xs-shelf{position:absolute;left:0;right:0;height:3.2%;z-index:2;pointer-events:none;
  background:linear-gradient(180deg,#a5733f,#6e4521);box-shadow:0 4px 8px rgba(0,0,0,.45)}
#xmas-shooting .xs-item{position:absolute;z-index:3;pointer-events:none;transform-origin:50% 100%}
#xmas-shooting .xs-item img{display:block;width:100%;height:auto;filter:drop-shadow(0 3px 3px rgba(0,0,0,.45))}
#xmas-shooting .xs-item.target img{filter:drop-shadow(0 0 6px rgba(230,240,255,.9)) drop-shadow(0 3px 3px rgba(0,0,0,.45))}
#xmas-shooting .xs-item.wobble{animation:xsWobble .5s ease-in-out}
@keyframes xsWobble{0%,100%{rotate:0deg}25%{rotate:-14deg}60%{rotate:10deg}}
#xmas-shooting .xs-item.fall{transition:transform .7s cubic-bezier(.5,0,.9,.6),opacity .7s;opacity:0}
#xmas-shooting .xs-cork{position:absolute;z-index:6;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle at 35% 35%,#f3d7a6,#b98a4c 60%,#7c5428);box-shadow:0 1px 3px rgba(0,0,0,.6)}
#xmas-shooting .xs-pop{position:absolute;z-index:7;pointer-events:none;font-family:"Cinzel",serif;font-size:13px;font-weight:700;color:#fff3c8;text-shadow:0 1px 4px rgba(0,0,0,.8);
  transform:translate(-50%,-50%);animation:xsPop .7s ease-out forwards}
@keyframes xsPop{0%{opacity:0;scale:.6}25%{opacity:1;scale:1.1}100%{opacity:0;translate:0 -24px}}
#xmas-shooting .xs-miss{position:absolute;z-index:5;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;pointer-events:none;border:2px solid rgba(255,240,210,.7);animation:xsMiss .45s ease-out forwards}
@keyframes xsMiss{0%{opacity:1;scale:.4}100%{opacity:0;scale:1.6}}
#xmas-shooting .xs-gun{position:absolute;left:50%;bottom:-2%;width:22%;height:16%;transform:translateX(-50%);z-index:5;pointer-events:none;
  background:linear-gradient(180deg,#7d5634,#4a2f19);clip-path:polygon(40% 0,60% 0,64% 55%,100% 72%,100% 100%,0 100%,0 72%,36% 55%);transition:transform .12s}
#xmas-shooting .xs-gun.kick{transform:translateX(-50%) translateY(6%)}
#xmas-shooting .xs-hud{width:min(100%,440px);display:flex;align-items:center;justify-content:space-between;margin-top:10px}
#xmas-shooting .xs-corks{display:flex;gap:4px}
#xmas-shooting .xs-corks i{width:13px;height:13px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#f3d7a6,#b98a4c 60%,#7c5428);box-shadow:0 1px 2px rgba(0,0,0,.3)}
#xmas-shooting .xs-corks i.used{background:rgba(183,145,75,.18);box-shadow:none}
#xmas-shooting .xs-hud b{font-family:"Cinzel",serif;font-size:13px;color:#8a6214;letter-spacing:.08em}
#xmas-shooting .xs-banner{position:absolute;left:50%;top:50%;z-index:9;transform:translate(-50%,-50%) scale(.7);opacity:0;pointer-events:none;white-space:nowrap;text-align:center;
  padding:14px 26px;background:rgba(255,253,247,.96);border:1px solid rgba(183,145,75,.6);box-shadow:0 12px 30px rgba(0,0,0,.35);
  font-family:"Cinzel","Noto Serif JP",serif;font-size:22px;letter-spacing:.12em;color:#8a6214;transition:transform .25s,opacity .25s}
#xmas-shooting .xs-banner small{display:block;font-family:"Noto Serif JP",serif;font-size:11px;letter-spacing:.04em;margin-top:4px;color:#8f7a58}
#xmas-shooting .xs-banner.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
`;
    document.head.appendChild(st);
  }

  let running = null;
  function play(){
    if(running) return running;
    running = new Promise(resolve => {
      ensureStyle();
      const root = document.createElement('div'); root.id = 'xmas-shooting';
      root.innerHTML = `<button type="button" class="xs-close" aria-label="閉じる" data-close></button><div class="xs-top"><small>SHOOTING GALLERY</small><b>影の射的屋</b><p>銀の鈴をねらって撃ち落とそう（タップで撃つ）</p></div>
        <div class="xs-stage" data-stage><img class="xs-shadow" src="${IMG.shadow}" alt=""><div class="xs-gun" data-gun></div></div>
        <div class="xs-hud"><div class="xs-corks" data-corks></div><b data-left></b></div>`;
      document.body.appendChild(root);
      requestAnimationFrame(() => root.classList.add('show'));
      const stage = root.querySelector('[data-stage]'), gun = root.querySelector('[data-gun]');
      const corksEl = root.querySelector('[data-corks]'), leftEl = root.querySelector('[data-left]');
      let left = CORKS, done = false, busy = false;
      const paintCorks = () => {
        corksEl.innerHTML = Array.from({ length: CORKS }, (_, i) => `<i class="${i < CORKS - left ? 'used' : ''}"></i>`).join('');
        leftEl.textContent = `のこり ${left} 発`;
      };
      paintCorks();

      // 棚と景品
      const items = [];
      SHELVES.forEach(sh => {
        const shelf = document.createElement('div'); shelf.className = 'xs-shelf'; shelf.style.top = sh.y + '%'; stage.appendChild(shelf);
        const n = sh.items.length;
        sh.items.forEach((it, i) => {
          const el = document.createElement('div'); el.className = 'xs-item' + (it.target ? ' target' : '');
          el.style.width = it.w + '%';
          el.innerHTML = `<img src="${IMG[it.k]}" alt="">`;
          stage.appendChild(el);
          items.push({ el, sh, w: it.w, x: (i / n) * 100 + Math.random() * 6, hp: it.hp || 1, target: !!it.target, down: false });
        });
      });

      // 動き（左右に流れて、端から反対へ回り込む）
      let last = performance.now(), raf = 0;
      const span = 100 + 18;
      function tick(now){
        const dt = Math.min(.05, (now - last) / 1000); last = now;
        items.forEach(o => {
          if(o.down) return;
          o.x += o.sh.speed * dt;
          if(o.x > 100 + 9) o.x -= span; if(o.x < -9 - o.w) o.x += span;
          o.el.style.left = (o.x - o.w / 2) + '%';
          const h = o.el.offsetHeight / stage.clientHeight * 100;
          o.el.style.top = (o.sh.y - h) + '%';
        });
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);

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

      root.querySelector('[data-close]').addEventListener('click', () => finish({ ok:false, message:'' }));

      stage.addEventListener('pointerdown', async e => {
        if(done || busy || left <= 0) return;
        const r = stage.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width * 100, py = (e.clientY - r.top) / r.height * 100;
        if(py < 8) return;
        busy = true; left--; paintCorks();
        gun.classList.add('kick'); setTimeout(() => gun.classList.remove('kick'), 120);
        // コルクが飛ぶ
        const cork = document.createElement('div'); cork.className = 'xs-cork';
        cork.style.left = '50%'; cork.style.top = '90%'; stage.appendChild(cork);
        cork.animate([{ left:'50%', top:'90%', transform:'scale(1.4)' }, { left: px + '%', top: py + '%', transform:'scale(.7)' }], { duration: 170, easing:'ease-out', fill:'forwards' });
        await new Promise(res => setTimeout(res, 170));
        cork.remove();
        // 当たり判定（タップした瞬間の景品の位置）
        const hit = items.filter(o => !o.down).find(o => {
          const b = o.el.getBoundingClientRect();
          const x = e.clientX, y = r.top + py / 100 * r.height, pad = 6;
          return x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad;
        });
        if(!hit){
          const m = document.createElement('div'); m.className = 'xs-miss'; m.style.left = px + '%'; m.style.top = py + '%'; stage.appendChild(m); setTimeout(() => m.remove(), 460);
        }else{
          hit.hp--;
          const pop = document.createElement('div'); pop.className = 'xs-pop'; pop.style.left = px + '%'; pop.style.top = py + '%';
          pop.textContent = hit.hp > 0 ? 'ぐらっ！' : 'HIT!'; stage.appendChild(pop); setTimeout(() => pop.remove(), 720);
          if(hit.hp > 0){
            hit.el.classList.remove('wobble'); void hit.el.offsetWidth; hit.el.classList.add('wobble');
          }else{
            hit.down = true;
            hit.el.style.transform = `translateY(${stage.clientHeight * .5}px) rotate(${(Math.random() > .5 ? 1 : -1) * 70}deg)`;
            hit.el.classList.add('fall');
            if(hit.target){
              await new Promise(res => setTimeout(res, 500));
              await banner('命中！', '銀の鈴を撃ち落とした', 1400);
              finish({ ok:true });
              busy = false; return;
            }
          }
        }
        if(left <= 0 && !done){
          await new Promise(res => setTimeout(res, 300));
          await banner('弾切れ', '銀の鈴は、棚に残ったまま……', 1400);
          finish({ ok:false, message:'コルクが切れた……影が黙って、新しいコルクを置いた' });
        }
        busy = false;
      });
    });
    return running;
  }

  window.XmasShooting = Object.freeze({ play, CORKS });
})();
