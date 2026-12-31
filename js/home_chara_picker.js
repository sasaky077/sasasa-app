/* =========================================================
   build2572: ホームに出すキャラを、プロフィールのアイコンから選ぶ
   ・プロフィールのキャラアイコンをタップ → 所持キャラの一覧 → 選んで「ホームに設定」
   ・保存は、キャラ詳細の「ホーム画面に設定」と同じ setHomeCharacter（index.html）を使う
   ========================================================= */
(function(){
  'use strict';
  const ELEMENTS = [['fire','火'],['aqua','水'],['wood','木'],['light','光'],['dark','闇']];
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const kana = v => String(v || '').normalize('NFKC').toLowerCase().replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const isFav = id => { try{ return !!(window.CharaFavorites && window.CharaFavorites.has(id)); }catch(_){ return false; } };
  const currentId = () => Number(window.favoriteId || (window.userProfile && window.userProfile.favorite_char_id) || 1);

  function ownedCharas(){
    const ids = new Set((Array.isArray(window.box) ? window.box : []).map(b => Number(b && b.id)).filter(Boolean));
    const cur = currentId();
    return (window.CHARACTERS || []).filter(c => c && ids.has(Number(c.id)))
      .sort((a, b) => (Number(b.id) === cur) - (Number(a.id) === cur) || isFav(b.id) - isFav(a.id) || Number(a.id) - Number(b.id));
  }
  // 着ている衣装の絵を優先。無ければ小さい絵 → ふつうのパネル絵
  function panels(id){
    const base = 'chara_' + String(id).padStart(2, '0') + '_panel.webp', out = [];
    try{ const p = window.CharacterSkins && window.CharacterSkins.getPanelImage(id); if(p && !p.includes(base)) out.push(p); }catch(_){}
    out.push('images/thumb/' + base, 'images/' + base);
    return out;
  }

  function ensureStyle(){
    if(document.getElementById('home-chara-picker-style')) return;
    const st = document.createElement('style'); st.id = 'home-chara-picker-style';
    st.textContent = `
#zs-player-profile .zpp-avatar-btn{position:relative;flex:0 0 auto;padding:0;border:0;background:none;border-radius:17px;cursor:pointer;-webkit-tap-highlight-color:transparent;line-height:0}
#zs-player-profile .zpp-avatar-btn:active{opacity:.75}
#zs-player-profile .zpp-avatar-btn .chg{position:absolute;right:-7px;bottom:-7px;width:25px;height:25px;border-radius:50%;background:#8f6c2e;border:1.5px solid #fff6df;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 5px rgba(30,16,8,.4)}
#zs-player-profile .zpp-avatar-btn .chg svg{width:13px;height:13px}
#home-chara-picker{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;background:#f8f3e8 url(images/bg_setting.webp) center/cover no-repeat;color:#4a3a28;font-family:"Noto Serif JP",serif;opacity:0;transition:opacity .2s;-webkit-user-select:none;user-select:none}
#home-chara-picker.show{opacity:1}
#home-chara-picker .hc-head{padding:calc(env(safe-area-inset-top,0px) + 14px) 14px 8px}
#home-chara-picker h3{margin:0 0 10px;font-size:18px;font-weight:700;letter-spacing:.06em}
#home-chara-picker input{width:100%;box-sizing:border-box;height:42px;padding:0 12px;border:1px solid #c9ad73;border-radius:4px;background:#fffdf7;color:#4a3a28;font:inherit;font-size:16px;-webkit-user-select:text;user-select:text}
#home-chara-picker .hc-chips{display:flex;gap:6px;margin-top:8px}
#home-chara-picker .hc-chips button{flex:1;min-width:0;height:36px;padding:0;border:1px solid #c9ad73;border-radius:4px;background:#fffdf7;color:#5d4a32;font:inherit;font-size:14px;font-weight:600}
#home-chara-picker .hc-chips button.fav{flex:1.3}
#home-chara-picker .hc-chips button[aria-pressed="true"]{background:#8f6c2e;border-color:#8f6c2e;color:#fff}
#home-chara-picker .hc-list{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-content:start;padding:6px 14px 14px}
#home-chara-picker .hc-item{position:relative;min-width:0;padding:0;border:0;background:none;color:inherit;font:inherit;touch-action:manipulation}
#home-chara-picker .hc-item img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;background:#efe6d4;outline:1px solid rgba(143,108,46,.45)}
#home-chara-picker .hc-item span{display:block;margin-top:5px;font-size:12px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#home-chara-picker .hc-item[aria-pressed="true"] img{outline:3px solid #b8934a}
#home-chara-picker .hc-item[aria-pressed="true"] span{font-weight:700;color:#8f6c2e}
#home-chara-picker .hc-item em{position:absolute;left:4px;top:4px;padding:3px 6px;border-radius:3px;background:rgba(74,58,40,.88);color:#fff;font-style:normal;font-size:11px;line-height:1}
#home-chara-picker .hc-item i{position:absolute;right:5px;top:4px;font-style:normal;font-size:14px;line-height:1;color:#ffcf55;text-shadow:0 0 3px #5a3a08,0 0 2px #5a3a08}
#home-chara-picker .hc-empty{grid-column:1/-1;padding:40px 0;text-align:center;font-size:14px;color:#7d6748}
#home-chara-picker .hc-foot{display:flex;gap:10px;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:rgba(252,247,236,.96);border-top:1px solid #c9ad73}
#home-chara-picker .hc-foot button{flex:1;height:48px;border-radius:4px;border:1px solid #b8934a;background:#fffaf0;color:#4a3a28;font:inherit;font-size:15px;font-weight:700;letter-spacing:.06em}
#home-chara-picker .hc-foot .ok{flex:2;background:#8f6c2e;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#home-chara-picker .hc-foot .ok:disabled{opacity:.5}
`;
    document.head.appendChild(st);
  }

  function open(){
    ensureStyle();
    document.getElementById('home-chara-picker')?.remove();
    const all = ownedCharas(), cur = currentId();
    if(!all.length){ if(typeof window.showToast === 'function') window.showToast('キャラを読み込み中です。少し待ってからもう一度お試しください'); return; }
    let pick = 0, word = '', elem = '', fav = false;
    const root = document.createElement('div');
    root.id = 'home-chara-picker'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'ホームのキャラを選ぶ');
    root.innerHTML = '<div class="hc-head"><h3>ホームのキャラを選ぶ</h3><input type="search" placeholder="キャラ名で検索" aria-label="キャラ名で検索">' +
      '<div class="hc-chips"><button type="button" class="fav" data-fav aria-pressed="false" aria-label="お気に入りだけ">★</button>' +
      ELEMENTS.map(e => `<button type="button" data-el="${e[0]}" aria-pressed="false">${e[1]}</button>`).join('') + '</div></div>' +
      '<div class="hc-list"></div><div class="hc-foot"><button type="button" data-cancel>やめる</button><button type="button" class="ok" data-ok disabled>キャラを選んでください</button></div>';
    const list = root.querySelector('.hc-list'), ok = root.querySelector('[data-ok]');
    const draw = () => {
      const rows = all.filter(c => (!fav || isFav(c.id)) && (!elem || String(c.element || 'neutral') === elem) && (!word || kana(c.name).includes(kana(word))));
      list.innerHTML = rows.map(c => `<button type="button" class="hc-item" data-id="${Number(c.id)}" aria-pressed="${Number(c.id) === pick}"><img alt="" loading="lazy" decoding="async"><span>${esc(c.name)}</span>${Number(c.id) === cur ? '<em>設定中</em>' : ''}${isFav(c.id) ? '<i aria-label="お気に入り">★</i>' : ''}</button>`).join('') ||
        `<div class="hc-empty">${fav && !word && !elem ? 'お気に入りのキャラがいません。<br>キャラ一覧で登録できます' : '見つかりませんでした'}</div>`;
      list.querySelectorAll('.hc-item').forEach(el => {
        const im = el.querySelector('img'), q = panels(Number(el.dataset.id));
        im.onerror = () => { const n = q.shift(); if(n) im.src = n; else im.onerror = null; };
        im.src = q.shift();
      });
      list.scrollTop = 0;
    };
    const close = () => { root.classList.remove('show'); setTimeout(() => root.remove(), 220); };
    root.querySelector('input').addEventListener('input', e => { word = e.target.value.trim(); draw(); });
    root.addEventListener('click', e => {
      const it = e.target.closest('[data-id]');
      if(it){
        pick = Number(it.dataset.id);
        list.querySelectorAll('.hc-item').forEach(b => b.setAttribute('aria-pressed', String(b === it)));
        const c = all.find(x => Number(x.id) === pick), same = pick === cur;
        ok.disabled = same; ok.textContent = same ? '今のホームのキャラです' : c.name + ' をホームに設定';
        return;
      }
      const el = e.target.closest('[data-el]');
      if(el){ elem = elem === el.dataset.el ? '' : el.dataset.el; root.querySelectorAll('[data-el]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.el === elem))); return draw(); }
      const fv = e.target.closest('[data-fav]');
      if(fv){ fav = !fav; fv.setAttribute('aria-pressed', String(fav)); return draw(); }
      if(e.target.closest('[data-cancel]')) return close();
      if(e.target.closest('[data-ok]') && pick && !ok.disabled){
        ok.disabled = true;
        const inst = typeof window.getRepresentativeOwnedInstance === 'function' ? window.getRepresentativeOwnedInstance(pick) : null;
        const c = window.setHomeCharacter(inst || all.find(x => Number(x.id) === pick));
        close();
        if(!c){ if(typeof window.showToast === 'function') window.showToast('設定できませんでした'); return; }
        document.querySelector('#zs-player-profile.is-open .zpp-close')?.click(); // ホームで見られるように
        if(typeof window.showToast === 'function') window.showToast((c.name || 'このキャラ') + ' をホームに設定しました');
      }
    });
    draw();
    document.body.appendChild(root);
    requestAnimationFrame(() => root.classList.add('show'));
  }

  // プロフィールのアイコンをボタンにする
  function init(){
    const im = document.getElementById('zpp-avatar');
    if(!im || im.closest('.zpp-avatar-btn')) return;
    ensureStyle();
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'zpp-avatar-btn'; b.setAttribute('aria-label', 'ホームのキャラを変更');
    im.before(b); b.appendChild(im);
    b.insertAdjacentHTML('beforeend', '<span class="chg" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h14l-4-4M20 15H6l4 4"/></svg></span>');
    b.addEventListener('click', open);
  }
  window.HomeCharaPicker = Object.freeze({ open });
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
