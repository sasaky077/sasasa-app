/* =========================================================
   build2572: ホームに出すキャラを、プロフィールのアイコンから選ぶ
   ・プロフィールのキャラアイコンをタップ → 所持キャラの一覧 → 選んで「ホームに設定」
   ・保存は、キャラ詳細の「ホーム画面に設定」と同じ setHomeCharacter（index.html）を使う
   build2575: フレンド使用キャラ（お助けでフレンドにスキルを貸すキャラ）も同じ画面で選ぶ。openFriend()
   ・役割：ホームのキャラ＝その人のアイコン（フレンドから見える顔）／フレンド使用キャラ＝お助けのスキル
   ・フレンド画面の一番上に枠を出す。まだ選んでいない人（support_char_id が null）は、ホームのキャラのスキル
   ・保存は RPC set_friend_support_character(p_character_id)
   build2582: カード・行・検索・しぼり込みは共通部品（js/chara_card.js）を使う
   ========================================================= */
(function(){
  'use strict';
  const CC = window.CharaCard, esc = CC.esc, isFav = CC.isFav;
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
#home-chara-picker .hc-list{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:8px 14px 16px}
#home-chara-picker .hc-foot{display:flex;gap:10px;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:rgba(252,247,236,.96);border-top:1px solid #c9ad73}
#home-chara-picker .hc-foot button{flex:1}
#home-chara-picker .hc-info{box-sizing:border-box;min-height:66px;padding:10px 16px 0;background:rgba(252,247,236,.96);border-top:1px solid #c9ad73;color:#483023;font-family:"Noto Serif JP",serif}#home-chara-picker .hc-info+.hc-foot{border-top:0}#home-chara-picker .hc-info b{display:block;margin-bottom:3px;font-size:13.5px}#home-chara-picker .hc-info span{font-size:12.5px;line-height:1.6;color:#5d4322}
#home-chara-picker .hc-foot .ok{flex:2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;
    document.head.appendChild(st);
  }

  const say = m => { if(typeof window.showToast === 'function') window.showToast(m); };
  // フレンドスキルの表示（行の中身）
  function skillHTML(id){
    const k = skillOf(id), F = window.FriendSupport;
    return k ? `<span class="sk"><span class="zcc-tag${k.type === 'passive' ? ' p' : ''}">${F.typeLabel(k)}</span>${esc(k.name)}</span><span class="ds">${esc(F.describeSkill(k))}</span>` : '';
  }
  const open = () => show('home');
  const openFriend = () => show('friend');
  function show(mode){
    const friend = mode === 'friend';
    ensureStyle();
    document.getElementById('home-chara-picker')?.remove();
    const cur = friend ? friendId() : currentId(), all = CC.owned(cur);
    if(!all.length){ say('キャラを読み込み中です。少し待ってからもう一度お試しください'); return; }
    let pick = 0;
    const root = document.createElement('div');
    const title = friend ? 'フレンド使用キャラを選ぶ' : 'ホームのキャラを選ぶ';
    root.id = 'home-chara-picker'; if(friend) root.className = 'is-friend';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', title);
    root.innerHTML = '<div class="hc-head"><h3>' + title + '</h3>' + CC.toolsHTML({ placeholder: friend ? 'キャラ名・スキル名で検索' : 'キャラ名で検索', extra: friend ? SKILL_GROUPS : null }) + '</div>' +
      '<div class="hc-list"><div class="' + (friend ? 'zcc-rows' : 'zcc-grid') + '"></div></div>' +
      '<div class="hc-foot"><button type="button" class="zcc-btn" data-cancel>やめる</button><button type="button" class="zcc-btn ok" data-ok disabled>キャラを選んでください</button></div>';
    const list = root.querySelector('.hc-list'), wrap = list.firstChild, ok = root.querySelector('[data-ok]');
    const draw = f => {
      const rows = all.filter(c => CC.match(c, f, friend ? [(skillOf(c.id) || {}).name] : []) && (!f.extra || inGroup(c.id, f.extra)));
      wrap.innerHTML = rows.map(c => {
        const o = { pick: Number(c.id) === pick, now: Number(c.id) === cur };
        return friend ? CC.rowHTML(c, Object.assign(o, { body: skillHTML(c.id) })) : CC.cardHTML(c, o);
      }).join('') || `<div class="zcc-empty">${f.fav && !f.word && !f.elem && !f.extra ? 'お気に入りのキャラがいません。<br>キャラ一覧で登録できます' : '見つかりませんでした'}</div>`;
      CC.fillImages(wrap);
      list.scrollTop = 0;
    };
    const close = () => { root.classList.remove('show'); setTimeout(() => root.remove(), 220); };
    const filter = CC.bindTools(root, draw);
    root.addEventListener('click', e => {
      const it = e.target.closest('[data-id]');
      if(it){
        pick = Number(it.dataset.id);
        list.querySelectorAll('[data-id]').forEach(b => b.setAttribute('aria-pressed', String(b === it)));
        const c = all.find(x => Number(x.id) === pick), same = pick === cur && (!friend || !!supportId());
        ok.disabled = same; ok.textContent = same ? (friend ? '今のフレンド使用キャラです' : '今のホームのキャラです') : c.name + (friend ? ' をフレンド使用に設定' : ' をホームに設定');
        return;
      }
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
    draw(filter);
    document.body.appendChild(root);
    requestAnimationFrame(() => root.classList.add('show'));
  }

  // ---------- ほかの画面から「使うキャラを1人選ぶ」（build2599：マルチバトル） ----------
  function pickFor(o){
    const all = CC.owned(Number(o.current) || 0); if(!all.length){ say('キャラ情報を読み込めませんでした'); return; }
    ensureStyle(); document.getElementById('home-chara-picker')?.remove();
    let pick = all.some(c => Number(c.id) === Number(o.current)) ? Number(o.current) : 0;
    const root = document.createElement('div'); root.id = 'home-chara-picker'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', o.title);
    root.innerHTML = '<div class="hc-head"><h3>' + esc(o.title) + '</h3>' + CC.toolsHTML({ placeholder: 'キャラ名で検索' }) + '</div><div class="hc-list"><div class="zcc-grid"></div></div>' + (o.info ? '<div class="hc-info" aria-live="polite"></div>' : '') +
      '<div class="hc-foot"><button type="button" class="zcc-btn" data-cancel>やめる</button><button type="button" class="zcc-btn ok" data-ok></button></div>';
    const list = root.querySelector('.hc-list'), ok = root.querySelector('[data-ok]');
    const label = () => { const c = all.find(x => Number(x.id) === pick); ok.disabled = !c; ok.textContent = c ? c.name + o.okText : 'キャラを選んでください'; if(o.info) root.querySelector('.hc-info').innerHTML = c ? o.info(pick) : '<span>キャラを選ぶと、ULTの効果が出ます</span>'; };
    const draw = f => { list.firstChild.innerHTML = all.filter(c => CC.match(c, f)).map(c => CC.cardHTML(c, { pick: Number(c.id) === pick })).join('') || '<div class="zcc-empty">見つかりませんでした</div>'; CC.fillImages(list); list.scrollTop = 0; };
    const filter = CC.bindTools(root, draw), close = () => { root.classList.remove('show'); setTimeout(() => root.remove(), 220); };
    root.addEventListener('click', e => {
      const it = e.target.closest('[data-id]');
      if(it){ pick = Number(it.dataset.id); list.querySelectorAll('[data-id]').forEach(b => b.setAttribute('aria-pressed', String(b === it))); label(); return; }
      if(e.target.closest('[data-cancel]')) return close();
      if(e.target.closest('[data-ok]') && pick && !ok.disabled){ ok.disabled = true; root.remove(); o.onPick(pick); }
    });
    label(); draw(filter); document.body.appendChild(root); requestAnimationFrame(() => root.classList.add('show'));
    const cur = pick && list.querySelector('[data-id="' + pick + '"]'); if(cur) cur.scrollIntoView({ block:'center' }); // 前回のキャラから始める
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
    const id = friendId(), own = supportId(), c = (window.CHARACTERS || []).find(x => Number(x.id) === id) || { id, name: nameOf(id) };
    const k = skillOf(id), F = window.FriendSupport, el = typeof window.getElementIconImage === 'function' ? window.getElementIconImage(c.element) : '';
    box.innerHTML = `<div class="friend-section-title"><i class="friend-title-emblem" aria-hidden="true"></i><span>フレンド使用キャラ</span></div>
      <button type="button" class="fmh" data-go aria-label="${esc(c.name)}。フレンド使用キャラを選ぶ"><span class="art"><img alt=""></span>
        <span class="tx"><span class="hd">${el ? `<img class="el" src="${el}" alt="">` : ''}<span class="nm">${esc(c.name)}</span>${CC.growthHTML(id)}</span>` +
        (k ? `<span class="sk"><span class="zcc-tag${k.type === 'passive' ? ' p' : ''}">${F.typeLabel(k)}</span>${esc(k.name)}</span><span class="ds">${esc(F.describeSkill(k))}</span>` : '') + `</span></button>
      <button type="button" class="fmgo" data-go><i aria-hidden="true">✦</i>${own ? 'キャラを変更する' : 'キャラを選ぶ'}<i aria-hidden="true">✦</i></button>
      <div class="fmn"><span>${own ? 'フレンドがお助けで連れていくキャラです' : 'フレンドがお助けで連れていくキャラを選べます'}</span></div>${own ? '' : '<p class="fmn2">選ぶまでは、ホームのキャラのスキルを貸します</p>'}`;
    // 大きく出すので、小さい絵（thumb）は使わない
    const art = box.querySelector('.art img'), q = CC.panels(id).filter(u => !u.includes('/thumb/'));
    art.onerror = () => { const n = q.shift(); if(n) art.src = n; else art.onerror = null; };
    art.src = q.shift();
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
  window.HomeCharaPicker = Object.freeze({ open, openFriend, renderFriendCard, pickFor });
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
