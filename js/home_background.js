/* =========================================================
   build2571: ホームの背景の着せ替え
   ・プロフィール →「HOME DESIGN」。選んだ背景は端末に保存（ユーザーごと）
   ・増やす時は LIST に1行足し、images/home_bg_thumb/<id>.webp（168×298）を置く
   ・tone：light＝今までの暖かい光／cool＝白い光・茶色い影なし／dark＝光をごく弱く
   ========================================================= */
(function(){
  'use strict';
  const LIST = [
    { id:'dawn',       name:'暁の浮遊都市', tone:'light', bg:'images/home_bg.webp' },
    { id:'dusk',       name:'黄昏の鐘楼',   tone:'light', bg:'images/home_bg_dusk.webp' },
    { id:'azure',      name:'蒼天の水都',   tone:'cool',  bg:'images/home_bg_azure.webp' },
    { id:'snow',       name:'銀雪の廃都',   tone:'cool',  bg:'images/home_bg_snow.webp' },
    { id:'starnight',  name:'星月夜の都',   tone:'cool',  bg:'images/home_bg_starnight.webp' },
    { id:'twilight',   name:'宵闇の庭',     tone:'cool',  bg:'images/home_bg_twilight.webp' }, // build2577
    { id:'yozakura',   name:'夜桜の庭',     tone:'cool',  bg:'images/home_bg_yozakura.webp' }, // build2578
    { id:'moonshadow', name:'月影の都',     tone:'dark',  bg:'images/home_bg_moonshadow.webp' },
    { id:'crimson',    name:'紅蓮の谷',     tone:'dark',  bg:'images/home_bg_crimson.webp' }
  ];
  const KEY = 'zs_home_background_v1';
  const uid = () => String(localStorage.getItem('zukan_user_id') || 'guest').trim().toLowerCase() || 'guest';
  const get = id => LIST.find(b => b.id === id) || LIST[0];
  function current(){ try{ return get((JSON.parse(localStorage.getItem(KEY) || '{}') || {})[uid()]); }catch(_){ return LIST[0]; } }
  function save(id){
    try{ const all = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; all[uid()] = id; localStorage.setItem(KEY, JSON.stringify(all)); }catch(_){}
  }
  const url = p => 'url("' + new URL(p, document.baseURI).href + '")';
  let applied = '';
  function apply(){
    const b = current();
    const el = document.querySelector('#home-v2 .hv2-bg');
    if(!el || applied === b.id) return !!el;
    applied = b.id;
    el.style.backgroundImage = b.id === 'dawn' ? '' : url(b.bg);
    document.getElementById('home-v2').dataset.bgTone = b.tone;
    return true;
  }

  function ensureStyle(){
    if(document.getElementById('home-background-style')) return;
    const st = document.createElement('style'); st.id = 'home-background-style';
    st.textContent = `
#home-v2[data-bg-tone="cool"] .hv2-halo{opacity:.55;background:radial-gradient(circle,rgba(255,255,255,.8) 0,rgba(244,248,255,.4) 28%,rgba(240,246,255,0) 58%)}
#home-v2[data-bg-tone="dark"] .hv2-halo{opacity:.35;background:radial-gradient(circle,rgba(255,248,250,.6) 0,rgba(250,240,244,.25) 28%,rgba(250,240,244,0) 58%)}
#home-v2[data-bg-tone="cool"] .hv2-grain,#home-v2[data-bg-tone="dark"] .hv2-grain{display:none}
#home-v2[data-bg-tone="cool"] .hv2-bg::after{background:linear-gradient(180deg,rgba(60,80,130,0) 72%,rgba(60,80,130,.18) 100%)}
#home-v2[data-bg-tone="dark"] .hv2-bg::after{background:linear-gradient(180deg,rgba(12,8,20,0) 72%,rgba(12,8,20,.24) 100%)}
#home-bg-picker{position:fixed;inset:0;z-index:2147482000;background:#efe4cd center 20%/cover no-repeat;opacity:0;transition:opacity .2s;overflow:hidden;font-family:"Noto Serif JP",serif;-webkit-user-select:none;user-select:none}
#home-bg-picker.show{opacity:1}
#home-bg-picker .hb-chara{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 200px);height:calc(100% - 240px - env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:none;pointer-events:none;filter:drop-shadow(0 8px 18px rgba(40,26,16,.35))}
#home-bg-picker .hb-panel{position:absolute;left:0;right:0;bottom:0;padding:14px 0 calc(env(safe-area-inset-bottom,0px) + 14px);background:rgba(252,247,236,.96);border-top:1px solid #c9ad73;box-shadow:0 -8px 24px rgba(40,26,16,.25)}
#home-bg-picker h3{margin:0 16px 10px;font-size:16px;font-weight:700;letter-spacing:.08em;color:#4a3a28;display:flex;justify-content:space-between;align-items:baseline}
#home-bg-picker h3 small{font-size:13px;font-weight:600;color:#8f6c2e}
#home-bg-picker .hb-list{display:flex;gap:10px;overflow-x:auto;-webkit-overflow-scrolling:touch;padding:3px 16px 8px;scrollbar-width:none}
#home-bg-picker .hb-list::-webkit-scrollbar{display:none}
#home-bg-picker .hb-item{flex:0 0 74px;padding:0;border:0;background:none;font:inherit;color:#4a3a28;touch-action:manipulation}
#home-bg-picker .hb-item img{display:block;width:74px;height:118px;object-fit:cover;border-radius:6px;outline:1px solid rgba(143,108,46,.45)}
#home-bg-picker .hb-item span{display:block;margin-top:5px;font-size:11px;line-height:1.3;white-space:nowrap}
#home-bg-picker .hb-item[aria-pressed="true"] img{outline:3px solid #b8934a}
#home-bg-picker .hb-item[aria-pressed="true"] span{font-weight:700;color:#8f6c2e}
#home-bg-picker .hb-btns{display:flex;gap:10px;margin:6px 16px 0}
#home-bg-picker .hb-btns button{flex:1;height:48px;border-radius:4px;border:1px solid #b8934a;background:#fffaf0;color:#4a3a28;font:inherit;font-size:15px;font-weight:700;letter-spacing:.1em}
#home-bg-picker .hb-btns .ok{flex:1.6;background:#8f6c2e;color:#fff}
`;
    document.head.appendChild(st);
  }

  function open(){
    ensureStyle();
    document.getElementById('home-bg-picker')?.remove();
    let pick = current();
    const root = document.createElement('div');
    root.id = 'home-bg-picker'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'ホームの背景');
    const chara = document.querySelector('#home-v2 .hv2-chara')?.getAttribute('src') || '';
    root.innerHTML = (chara ? '<img class="hb-chara" alt="">' : '') +
      '<div class="hb-panel"><h3>ホームの背景<small></small></h3><div class="hb-list">' +
      LIST.map(b => `<button type="button" class="hb-item" data-bg="${b.id}"><img src="images/home_bg_thumb/${b.id}.webp" alt=""><span>${b.name}</span></button>`).join('') +
      '</div><div class="hb-btns"><button type="button" data-cancel>やめる</button><button type="button" class="ok" data-ok>この背景にする</button></div></div>';
    if(chara) root.querySelector('.hb-chara').src = chara;
    const show = () => {
      root.style.backgroundImage = `${url(pick.bg)},${url('images/home_bg_thumb/' + pick.id + '.webp')}`; // 大きい絵が届くまでは小さい絵
      root.style.backgroundSize = 'cover,cover'; root.style.backgroundPosition = 'center 20%,center 20%';
      root.querySelector('h3 small').textContent = pick.name;
      root.querySelectorAll('.hb-item').forEach(e => e.setAttribute('aria-pressed', String(e.dataset.bg === pick.id)));
    };
    const close = () => { root.classList.remove('show'); setTimeout(() => root.remove(), 220); };
    root.addEventListener('click', e => {
      const it = e.target.closest('[data-bg]');
      if(it){ pick = get(it.dataset.bg); show(); return; }
      if(e.target.closest('[data-cancel]')) return close();
      if(e.target.closest('[data-ok]')){
        save(pick.id); apply(); close();
        document.querySelector('#zs-player-profile.is-open .zpp-close')?.click(); // ホームで見られるように
        if(typeof window.showToast === 'function') window.showToast('ホームの背景を「' + pick.name + '」に変えました');
      }
    });
    document.body.appendChild(root);
    show();
    root.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline:'center', block:'nearest' });
    requestAnimationFrame(() => root.classList.add('show'));
  }

  window.HomeBackground = Object.freeze({ LIST, open, apply, current });
  ensureStyle();
  // ホームが組み立てられたら当てる。ログインでユーザーが変わった時にも合わせる
  apply(); setInterval(apply, 1500);
})();
