/* build2678: RESULTを上から順番に開く（ソロ・マルチ共通）
   SCORE → MAX COMBO（数え上げ）→ ランク（ドン）→ 内訳（タンタンタン）→ 報酬（ボン）。画面をタップすると全部開く。
   使う側は「開く物の一覧」を渡すだけ。付けるクラスは rv（隠す）／on（開いた）／rv-pop（ボン）／rv-hit（当たり）／still（描き直し。動かさない） */
(function(){
  'use strict';
  const SCORE = '#shooting-result-score', COMBO = '#shooting-result-combo', now = () => performance.now();
  let R = null;
  const shown = e => !!e && getComputedStyle(e).display !== 'none';

  // ---------- 音（お正月の太鼓と当たりの音） ----------
  const SE = {}, seOn = () => { try{ return localStorage.getItem('zeraphia_bgm_enabled') !== 'false'; }catch(_){ return true; } };
  function ready(){ if(!seOn()) return; ['don', 'win'].forEach(k => { if(SE[k]) return; try{ const a = SE[k] = new Audio('audio/se_newyear_' + k + '.mp3'); a.preload = 'auto'; a.muted = true; const q = a.play(); if(q) q.then(() => { if(a.muted){ a.pause(); a.currentTime = 0; } }).catch(() => {}); }catch(_){} }); } // iPhoneは、タップした時に一度鳴らしておかないと後から鳴らせない
  function se(k, v, rate){ const a = SE[k]; if(!a || !seOn()) return; try{ a.muted = false; a.volume = Math.min(1, v); a.playbackRate = rate || 1; a.currentTime = 0; const q = a.play(); if(q) q.catch(() => {}); }catch(_){} }
  document.addEventListener('click', e => { if(!(SE.don && SE.win) && e.target && e.target.closest && e.target.closest('#shooting-event-root,#shooting-character-select')) ready(); }, true);

  // ---------- 一番上の3つ（どのRESULTでも同じ） ----------
  const tops = el => [{ k:'s', e:[el.querySelector(SCORE)] }, { k:'c', e:[el.querySelector(COMBO)] }, { k:'r', e:[el.querySelector('.shooting-result-rank-wrap')] }];
  const put = (el, k, t) => { const e = el.querySelector(k === 's' ? SCORE : COMBO); if(e && e.textContent !== t) e.textContent = t; };
  function texts(el, s, c){ // 数字を入れる。まだ開いていない・数え上げている間は、開き終わりの値だけ覚える
    const live = R && R.el === el; el._rv = { s:String(s), c:String(c) }; ['s', 'c'].forEach(k => { if(!live || (R.op.has(k) && R.cnt !== k)) put(el, k, el._rv[k]); });
  }
  function count(k, ms){
    const r = R, goal = Number(r.el._rv[k]), pad = k === 's' ? 6 : 1; if(!(goal > 0)){ put(r.el, k, r.el._rv[k]); return; } r.cnt = k; const t0 = now();
    const f = () => { if(R !== r || r.cnt !== k) return; const p = Math.min(1, (now() - t0) / ms); if(p >= 1){ r.cnt = ''; put(r.el, k, r.el._rv[k]); return; } put(r.el, k, String(Math.round(Number(r.el._rv[k]) * (1 - Math.pow(1 - p, 3)))).padStart(pad, '0')); requestAnimationFrame(f); }; f();
  }
  const hide = el => tops(el).forEach(x => x.e.forEach(e => e && e.classList.add('rv')));
  const time = [[300, 500, 380], [540, 300], [400, 0]]; // 待ち・数え上げ（ソロは少し短く）
  function list(){
    const q = R.cfg.quick ? .72 : 1, L = tops(R.el).filter(x => shown(x.e[0])).map((x, i) => { const n = 'scr'.indexOf(x.k); return Object.assign(x, { top:true, t:(i ? time[n][0] * q : R.first), ms:time[n][1] * q }); });
    return L.concat(R.cfg.list(R.el).filter(x => x.e.length && x.e[0]));
  }

  // ---------- 順番に開く ----------
  function open(x){ R.op.add(x.k); if(x.hit){ R.hits++; x.e[0].style.setProperty('--h', R.hits); reach(x.e[0]); } x.e.forEach(e => e.classList.add('on')); }
  function reach(e){ for(let p = e.parentElement; p && p !== R.el; p = p.parentElement) if(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)){ const a = e.getBoundingClientRect(), b = p.getBoundingClientRect(); if(a.bottom > b.bottom) p.scrollTop += a.bottom - b.bottom + 6; return; } } // 当たりが枠の下に隠れている時だけ、見える所まで送る
  function next(){
    if(!R || R.T) return; const r = R, x = list().find(v => !r.op.has(v.k)); if(!x || (x.pick && r.cfg.wait && r.cfg.wait())) return;
    r.T = setTimeout(() => {
      r.T = 0; if(R !== r) return; if(!r.cfg.alive()){ stop(r.el); return; } const y = list().find(v => v.k === x.k); if(!y || r.op.has(y.k)){ next(); return; } open(y);
      if(y.ms) count(y.k, y.ms); if(y.k === 'r') se('don', .7, .92);
      if(y.hit){ se('don', 1); se('win', .6 + Math.min(3, r.hits) * .13, 1 + (Math.min(3, r.hits) - 1) * .08); try{ navigator.vibrate && navigator.vibrate([30, 40, 60]); }catch(_){} r.T = setTimeout(() => { r.T = 0; if(R === r) next(); }, r.cfg.quick ? 420 : 700); return; }
      if(y.pick && !y.mute) se('don', .6, 1.15); next();
    }, x.t);
  }
  function all(){
    if(!R) return; const r = R; clearTimeout(r.T); r.T = 0; r.cnt = ''; let hit = 0, got = 0; list().forEach(x => { if(r.op.has(x.k) || (x.pick && r.cfg.wait && r.cfg.wait())) return; open(x); if(x.pick) got++; if(x.hit) hit++; });
    ['s', 'c'].forEach(k => put(r.el, k, r.el._rv[k])); if(hit) se('win', .8); else if(got) se('don', .8);
  }
  function start(el, cfg){
    halt(el); if(!el._rv) el._rv = { s:el.querySelector(SCORE).textContent, c:el.querySelector(COMBO).textContent }; R = { el, cfg, op:new Set(), T:0, cnt:'', hits:0, first:cfg.first || 550 }; hide(el); ['s', 'c'].forEach(k => put(el, k, k === 's' ? '000000' : '0'));
    if(!el._rvTap){ el._rvTap = true; el.addEventListener('click', e => { if(R && R.el === el && !e.target.closest('button,a')) all(); }); }
    if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) all(); else next();
  }
  function halt(el){ if(R && R.el === el){ clearTimeout(R.T); if(R.obs) R.obs.disconnect(); R = null; } }
  function stop(el){ halt(el); el.querySelectorAll('.rv,.rv-list').forEach(e => e.classList.remove('rv', 'rv-list', 'on', 'still')); }
  const still = () => { if(R) list().forEach(x => { if(!x.top && R.op.has(x.k)) x.e.forEach(e => e.classList.add('on', 'still')); }); }; // 描き直した時、開いた物はそのまま見せる

  // ---------- ソロ：標準のRESULTの行と報酬を、そのまま順番に開く ----------
  function solo(el, first){
    stop(el);
    const rows = [...el.querySelectorAll('.shooting-result-po-floor,#party-score-breakdown,.shooting-result-breakdown>.shooting-result-detail-row')].filter(shown), box = el.querySelector('#shooting-result-reward-list'); delete el._rv; if(box) box.scrollTop = box.parentElement.scrollTop = 0;
    start(el, { quick:true, first, alive:() => el.classList.contains('show'), list:() => {
      const L = rows.map((e, i) => ({ k:e, e:[e], t:i ? 90 : 280 }));
      if(box) [...box.children].forEach((e, i) => { const img = e.querySelector('img'), hit = !!img && /\/chara_\d+/.test(img.getAttribute('src') || ''), gem = e.matches('.shooting-result-first-clear-bar,.shooting-result-reward-gem'); e.classList.add('rv-pop'); if(hit) e.classList.add('rv-hit'); L.push({ k:e, e:[e], t:hit ? 420 : gem ? 300 : i ? 110 : 320, pick:true, hit, mute:i > 0 && !gem }); });
      return L;
    } });
    if(!R) return; rows.forEach(e => e.classList.add('rv')); if(R.op.size) rows.forEach(e => e.classList.add('on'));
    if(box){ box.classList.add('rv-list'); R.obs = new MutationObserver(() => { if(R && R.el === el) next(); }); R.obs.observe(box, { childList:true }); } // サーバーの返事が後から来た報酬も、届いた順にボン
  }

  const X = 'html body #shooting-event-root #shooting-result ', st = document.createElement('style'); st.id = 'result-reveal-style';
  st.textContent = `X.rv,X.rv-list>*:not(.on){opacity:0!important}X.rv.on{opacity:1!important;animation:rvLine .16s ease-out!important}X.shooting-result-rank-wrap.rv.on{animation:rvRank .42s cubic-bezier(.3,.9,.4,1)!important}
X.rv-pop{position:relative}X.rv-pop.on{z-index:1;animation:rvPop .46s cubic-bezier(.2,1.7,.45,1)}X.rv-hit.on{z-index:2;animation:rvHit .62s cubic-bezier(.2,1.6,.4,1)}X.rv-list>.rv-pop{--p:1.04;--p0:.7}X.rv-list>.rv-hit{--p:1.1}
X.rv-pop.on::after{content:'';position:absolute;z-index:-1;left:50%;top:42%;width:64px;height:64px;margin:-32px;border-radius:50%;background:radial-gradient(circle,rgba(255,250,226,.95) 10%,rgba(240,201,110,.55) 45%,transparent 70%);pointer-events:none;opacity:0;animation:rvBoom .5s ease-out}X.rv-hit.on::after{--z:calc(2.6 + var(--h,1)*.7);background:radial-gradient(circle,#fff 12%,rgba(255,214,104,.9) 36%,rgba(226,150,40,.4) 56%,transparent 70%);animation-duration:.85s}X.rv-list>.rv-pop.on::after{left:10%;top:50%}
X.still{animation:none!important}X.still::after{content:none!important}
@keyframes rvLine{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}@keyframes rvRank{0%{opacity:0;transform:scale(2.3)}55%{opacity:1;transform:scale(.92)}78%{transform:scale(1.05)}100%{opacity:1;transform:none}}@keyframes rvBoom{0%{opacity:0;transform:scale(.3)}25%{opacity:1}100%{opacity:0;transform:scale(var(--z,2.1))}}
@keyframes rvPop{0%{opacity:0;transform:scale(var(--p0,.2))}55%{opacity:1;transform:scale(var(--p,1.18))}100%{opacity:1;transform:none}}@keyframes rvHit{0%{opacity:0;transform:scale(.15) rotate(var(--r0,0deg))}50%{opacity:1;transform:scale(var(--p,1.42)) rotate(var(--r1,0deg))}72%{transform:scale(.96)}100%{opacity:1;transform:none}}`.replace(/X(?=\.)/g, X);
  document.head.appendChild(st);
  window.ResultReveal = { ready, texts, hide, start, stop, still, next, all, solo, on:el => !!R && R.el === el };
})();
