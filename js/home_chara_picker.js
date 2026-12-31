/* =========================================================
   build2572: ホームに出すキャラを、プロフィールのアイコンから選ぶ
   ・プロフィールのキャラアイコンをタップ → 所持キャラの一覧 → 選んで「ホームに設定」
   ・保存は、キャラ詳細の「ホーム画面に設定」と同じ setHomeCharacter（index.html）を使う
   build2575: フレンド使用キャラ（お助けでフレンドにスキルを貸すキャラ）も同じ画面で選ぶ。openFriend()
   ・役割：ホームのキャラ＝その人のアイコン（フレンドから見える顔）／フレンド使用キャラ＝お助けのスキル
   ・フレンド画面の一番上に枠を出す。まだ選んでいない人（support_char_id が null）は、ホームのキャラのスキル
   ・保存は RPC set_friend_support_character(p_character_id)
   ========================================================= */
(function(){
  'use strict';
  const ELEMENTS = [['fire','火'],['aqua','水'],['wood','木'],['light','光'],['dark','闇']];
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const kana = v => String(v || '').normalize('NFKC').toLowerCase().replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const isFav = id => { try{ return !!(window.CharaFavorites && window.CharaFavorites.has(id)); }catch(_){ return false; } };
  const currentId = () => Number(window.favoriteId || (window.userProfile && window.userProfile.favorite_char_id) || 1);

  // フレンドスキルのしぼり込み（kind → 種類）
  const SKILL_GROUPS = [
    ['atk','攻撃',['atk','p_atk','smilebox']], ['ult','ULT',['ult','p_ult']], ['guard','守り',['inv','shield','clear','stealth','field','ink','p_cut']],
    ['stop','敵停止',['stop']], ['heal','回復',['heal','cleanse']], ['passive','常時',null]
  ];
  const skillOf = id => window.FriendSupport && window.FriendSupport.getSkill ? window.FriendSupport.getSkill(id) : null;
  const inGroup = (id, g) => { const k = skillOf(id), d = SKILL_GROUPS.find(x => x[0] === g); return !!(k && d && (d[2] ? d[2].includes(k.kind) : k.type === 'passive')); };
  const supportId = () => Number((window.userProfile && window.userProfile.support_char_id) || 0);
  const friendId = () => supportId() || currentId();

  function ownedCharas(cur){
    const ids = new Set((Array.isArray(window.box) ? window.box : []).map(b => Number(b && b.id)).filter(Boolean));
    return (window.CHARACTERS || []).filter(c => c && ids.has(Number(c.id)))
      .sort((a, b) => (Number(b.id) === cur) - (Number(a.id) === cur) || isFav(b.id) - isFav(a.id) || Number(a.id) - Number(b.id));
  }
  // 着ている衣装の絵を優先。無ければ小さい絵 → ふつうのパネル絵
  function panels(id){
    const base = 'chara_' + String(id).padStart(2, '0') + '_panel.webp', out = [];
    try{ const p = window.CharacterSkins && window.CharacterSkins.getPanelImage(id); if(p && !p.includes(base)) out.push(p); }catch(_){}
    const ver = Number(id) === 60 ? '?v=2576' : ''; // 絵を差し替えたキャラ
    out.push('images/thumb/' + base + ver, 'images/' + base + ver);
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
#home-chara-picker.is-friend .hc-list{grid-template-columns:minmax(0,1fr);gap:8px}
#home-chara-picker.is-friend .hc-item{display:flex;align-items:center;gap:12px;padding:8px 10px;border:1px solid rgba(201,173,115,.75);border-radius:6px;background:rgba(255,253,247,.92);text-align:left}
#home-chara-picker.is-friend .hc-item[aria-pressed="true"]{border-color:#8f6c2e;box-shadow:inset 0 0 0 1.5px #8f6c2e;background:#fff6df}
#home-chara-picker.is-friend .hc-item img{flex:0 0 62px;width:62px;height:62px}
#home-chara-picker.is-friend .hc-item .tx{display:block;flex:1;min-width:0;margin:0;white-space:normal;overflow:visible;font-weight:400;color:#4a3a28}
#home-chara-picker.is-friend .hc-item .tx span{margin:0;font-size:14px;font-weight:700;color:#4a3a28}
#home-chara-picker.is-friend .hc-item .tx small{margin-left:6px;font-size:11px;font-weight:500;color:#7d6748}
#home-chara-picker.is-friend .hc-item .tx .sk{display:flex;align-items:center;gap:6px;margin-top:4px;font-size:13px;color:#5d4322}
#home-chara-picker.is-friend .hc-item .tx .sk b{font-weight:700}
#home-chara-picker.is-friend .hc-item .tx .ds{margin-top:3px;font-size:12px;font-weight:400;line-height:1.5;color:#6b573b;white-space:normal}
#home-chara-picker .hc-tag{flex:none;padding:3px 6px;border-radius:2px;background:#8c6a3c;color:#fff;font:700 9px/1 "Cinzel",serif;letter-spacing:.1em}
#home-chara-picker .hc-tag.p{background:#536f88}
#home-chara-picker.is-friend .hc-item .tx .hc-tag{font-size:9px}
#friend-my-support .fms{display:flex;align-items:center;gap:12px}
#friend-my-support .fms img{flex:0 0 72px;width:72px;height:72px;object-fit:cover;border-radius:10px;background:#efe6d4;outline:1px solid rgba(143,108,46,.5)}
#friend-my-support .fms .t{flex:1;min-width:0;color:#4a3a28}
#friend-my-support .fms .n{font-size:15px;font-weight:700}
#friend-my-support .fms .n small{margin-left:7px;font-size:11.5px;font-weight:500;color:#7d6748}
#friend-my-support .fms .s{display:flex;align-items:center;gap:6px;margin-top:4px;font-size:13px;font-weight:700}
#friend-my-support .fms .s i{flex:none;padding:3px 6px;border-radius:2px;background:#8c6a3c;color:#fff;font:700 9px/1 "Cinzel",serif;letter-spacing:.1em}
#friend-my-support .fms .s i.p{background:#536f88}
#friend-my-support .fms .d{margin-top:3px;font-size:12px;line-height:1.5;color:#6b573b}
#friend-my-support .fmb{display:flex;gap:8px;margin-top:10px}
#friend-my-support .fmb button{flex:1;height:42px;border:1px solid #b8934a;border-radius:4px;background:#fffaf0;color:#4a3a28;font:700 13px/1 "Noto Serif JP",serif;white-space:nowrap}
#friend-my-support .fmb .go{flex:1.1;font-size:14px;background:#8f6c2e;color:#fff}
#friend-my-support .fmn{margin-top:8px;font-size:11.5px;line-height:1.6;color:#7d6748}
#home-chara-picker .hc-empty{grid-column:1/-1;padding:40px 0;text-align:center;font-size:14px;color:#7d6748}
#home-chara-picker .hc-foot{display:flex;gap:10px;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:rgba(252,247,236,.96);border-top:1px solid #c9ad73}
#home-chara-picker .hc-foot button{flex:1;height:48px;border-radius:4px;border:1px solid #b8934a;background:#fffaf0;color:#4a3a28;font:inherit;font-size:15px;font-weight:700;letter-spacing:.06em}
#home-chara-picker .hc-foot .ok{flex:2;background:#8f6c2e;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#home-chara-picker .hc-foot .ok:disabled{opacity:.5}
`;
    document.head.appendChild(st);
  }

  const say = m => { if(typeof window.showToast === 'function') window.showToast(m); };
  function growth(id){
    const i = typeof window.getRepresentativeOwnedInstance === 'function' ? window.getRepresentativeOwnedInstance(id) : null;
    return i ? `Lv.${Math.max(1, Number(i.characterLevel || 1))}　凸${Math.max(0, Number(i.limitBreak || 0))}` : '';
  }
  const open = () => show('home');
  const openFriend = () => show('friend');
  function show(mode){
    const friend = mode === 'friend';
    ensureStyle();
    document.getElementById('home-chara-picker')?.remove();
    const cur = friend ? friendId() : currentId(), all = ownedCharas(cur);
    if(!all.length){ say('キャラを読み込み中です。少し待ってからもう一度お試しください'); return; }
    let pick = 0, word = '', elem = '', fav = false, group = '';
    const root = document.createElement('div');
    const title = friend ? 'フレンド使用キャラを選ぶ' : 'ホームのキャラを選ぶ';
    root.id = 'home-chara-picker'; if(friend) root.className = 'is-friend';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', title);
    root.innerHTML = '<div class="hc-head"><h3>' + title + '</h3><input type="search" placeholder="' + (friend ? 'キャラ名・スキル名で検索' : 'キャラ名で検索') + '" aria-label="検索">' +
      '<div class="hc-chips"><button type="button" class="fav" data-fav aria-pressed="false" aria-label="お気に入りだけ">★</button>' +
      ELEMENTS.map(e => `<button type="button" data-el="${e[0]}" aria-pressed="false">${e[1]}</button>`).join('') + '</div>' +
      (friend ? '<div class="hc-chips">' + SKILL_GROUPS.map(e => `<button type="button" data-gr="${e[0]}" aria-pressed="false">${e[1]}</button>`).join('') + '</div>' : '') + '</div>' +
      '<div class="hc-list"></div><div class="hc-foot"><button type="button" data-cancel>やめる</button><button type="button" class="ok" data-ok disabled>キャラを選んでください</button></div>';
    const list = root.querySelector('.hc-list'), ok = root.querySelector('[data-ok]');
    const body = c => {
      if(!friend) return `<span>${esc(c.name)}</span>`;
      const k = skillOf(c.id), F = window.FriendSupport;
      return `<span class="tx"><span>${esc(c.name)}<small>${growth(Number(c.id))}</small></span>` + (k ? `<span class="sk"><span class="hc-tag${k.type === 'passive' ? ' p' : ''}" style="color:#fff;margin:0">${F.typeLabel(k)}</span><b>${esc(k.name)}</b></span><span class="ds">${esc(F.describeSkill(k))}</span>` : '') + '</span>';
    };
    const draw = () => {
      const rows = all.filter(c => (!fav || isFav(c.id)) && (!elem || String(c.element || 'neutral') === elem) && (!group || inGroup(c.id, group)) && (!word || kana(c.name).includes(kana(word)) || (friend && kana((skillOf(c.id) || {}).name).includes(kana(word)))));
      list.innerHTML = rows.map(c => `<button type="button" class="hc-item" data-id="${Number(c.id)}" aria-pressed="${Number(c.id) === pick}"><img alt="" loading="lazy" decoding="async">${body(c)}${Number(c.id) === cur ? '<em>設定中</em>' : ''}${isFav(c.id) ? '<i aria-label="お気に入り">★</i>' : ''}</button>`).join('') ||
        `<div class="hc-empty">${fav && !word && !elem && !group ? 'お気に入りのキャラがいません。<br>キャラ一覧で登録できます' : '見つかりませんでした'}</div>`;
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
        const c = all.find(x => Number(x.id) === pick), same = pick === cur && (!friend || !!supportId());
        ok.disabled = same; ok.textContent = same ? (friend ? '今のフレンド使用キャラです' : '今のホームのキャラです') : c.name + (friend ? ' をフレンド使用に設定' : ' をホームに設定');
        return;
      }
      const el = e.target.closest('[data-el]');
      if(el){ elem = elem === el.dataset.el ? '' : el.dataset.el; root.querySelectorAll('[data-el]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.el === elem))); return draw(); }
      const gp = e.target.closest('[data-gr]');
      if(gp){ group = group === gp.dataset.gr ? '' : gp.dataset.gr; root.querySelectorAll('[data-gr]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gr === group))); return draw(); }
      const fv = e.target.closest('[data-fav]');
      if(fv){ fav = !fav; fv.setAttribute('aria-pressed', String(fav)); return draw(); }
      if(e.target.closest('[data-cancel]')) return close();
      if(e.target.closest('[data-ok]') && pick && !ok.disabled){
        ok.disabled = true;
        if(friend){ void saveSupport(pick).then(done => { if(done) close(); else ok.disabled = false; }); return; }
        const inst = typeof window.getRepresentativeOwnedInstance === 'function' ? window.getRepresentativeOwnedInstance(pick) : null;
        const c = window.setHomeCharacter(inst || all.find(x => Number(x.id) === pick));
        close();
        if(!c){ say('設定できませんでした'); return; }
        document.querySelector('#zs-player-profile.is-open .zpp-close')?.click(); // ホームで見られるように
        say((c.name || 'このキャラ') + ' をホームに設定しました');
      }
    });
    draw();
    document.body.appendChild(root);
    requestAnimationFrame(() => root.classList.add('show'));
  }

  // ---------- フレンド使用キャラ ----------
  const nameOf = id => ((window.CHARACTERS || []).find(c => Number(c.id) === Number(id)) || {}).name || 'このキャラ';
  async function saveSupport(id){
    try{
      const res = await window.zsSupabase.rpc('set_friend_support_character', { p_character_id: id });
      if(res && res.error) throw res.error;
      const d = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      if(!d || d.ok !== true){ say((d && d.message) || '設定できませんでした'); return false; }
      window.userProfile.support_char_id = d.support_char_id == null ? null : Number(d.support_char_id);
      renderFriendCard();
      say(nameOf(id) + ' をフレンド使用キャラに設定しました');
      return true;
    }catch(err){
      console.warn('[friend chara] save failed', err && (err.message || err));
      say('設定できませんでした。通信状態を確認してください');
      return false;
    }
  }
  // フレンド画面の一番上の枠。サーバーが対応するまで（support_ready になるまで）は出さない
  function renderFriendCard(){
    const scroll = document.querySelector('#screen-friend .friend-screen-scroll'); if(!scroll) return;
    let box = document.getElementById('friend-my-support');
    if(!(window.userProfile && window.userProfile.support_ready)){ if(box) box.remove(); return; }
    ensureStyle();
    if(!box){
      box = document.createElement('div'); box.id = 'friend-my-support'; box.className = 'friend-section';
      scroll.prepend(box);
      box.addEventListener('click', e => { if(e.target.closest('[data-go]')) openFriend(); });
    }
    const id = friendId(), own = supportId(), k = skillOf(id), F = window.FriendSupport;
    box.innerHTML = `<div class="friend-section-title"><i class="friend-title-emblem" aria-hidden="true"></i><span>フレンド使用キャラ</span></div>
      <div class="fms"><img alt=""><div class="t"><div class="n">${esc(nameOf(id))}<small>${growth(id)}</small></div>` +
      (k ? `<div class="s"><i class="${k.type === 'passive' ? 'p' : ''}">${F.typeLabel(k)}</i>${esc(k.name)}</div><div class="d">${esc(F.describeSkill(k))}</div>` : '') + `</div></div>
      <div class="fmb"><button type="button" class="go" data-go>${own ? '変更する' : 'キャラを選ぶ'}</button></div>
      <div class="fmn">${own ? 'フレンドがお助けで連れていくキャラです。このキャラのスキルを貸します。' : 'フレンドがお助けで連れていくキャラを選べます。選ぶまでは、ホームのキャラのスキルを貸します。'}</div>`;
    const im = box.querySelector('img'), q = panels(id);
    im.onerror = () => { const n = q.shift(); if(n) im.src = n; else im.onerror = null; };
    im.src = q.shift();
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
  window.HomeCharaPicker = Object.freeze({ open, openFriend, renderFriendCard });
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
