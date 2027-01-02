/* =========================================================
   build2631: キャラ一覧・詳細の「1体ずつ」の部品（鍵・サブショットの印・同じキャラの切り替え・BOXの枠）
   どの個体かは js/character_rows.js。見た目は css/chara_box.css
   ========================================================= */
(function(){
  'use strict';
  const R = window.CharaRows, say = m => { if(typeof window.showToast === 'function') window.showToast(m); };
  const KEY = on => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (on ? 'M7 10V7.5a5 5 0 0 1 10 0V10' : 'M7 10V7.5a5 5 0 0 1 9.6-2') + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="4.5" y="10" width="15" height="10.5" rx="2" fill="currentColor"/></svg>';

  // 個体のサブショット（なければ空）
  const subOf = e => window.SubShotLab && window.SubShotLab.getLearnedSub && window.SubShotLab.hasSubRow(R.rowId(e)) ? R.withRow(e.id, R.rowId(e), () => window.SubShotLab.getSubBadge(Number(e.id))) : null;
  const subHTML = e => { const s = subOf(e); return s ? `<span class="cbx-sub"><img src="images/type_${s.icon}.webp" alt="">${s.type}<b>${s.pct}%</b></span>` : ''; };

  // 一覧のカードに重ねる印
  function cardMarks(chara, e){
    if(chara.__single) return (e.isLocked ? `<span class="cbx-lock" aria-label="鍵あり">${KEY(true)}</span>` : '') + subHTML(e);
    return chara.__count > 1 ? `<span class="cbx-count">×${chara.__count}</span>` : '';
  }

  // 詳細：鍵のボタン（お気に入り★の下）
  const lockButtonHTML = e => `<button type="button" class="cd-fav-toggle cbx-lock-btn${e.isLocked ? ' is-on' : ''}" aria-pressed="${!!e.isLocked}" aria-label="鍵をかける" onclick="event.stopPropagation();CharaBox.toggleLock(${Number(e.id)},${R.rowId(e)})">${KEY(e.isLocked)}</button>`;
  let busy = false;
  async function toggleLock(id, row){
    const e = R.find(id, row); if(!e || busy) return;
    busy = true;
    try{ await R.setLock([row], !e.isLocked); window.renderBoxDetail(id); say(e.isLocked ? '鍵をかけました。売却と素材から守ります' : '鍵を外しました'); }
    catch(err){ console.warn('[chara box] lock', err && (err.message || err)); say(R.missing(err) ? '鍵は準備中です' : '鍵を変更できませんでした。通信状態を確認してください'); }
    finally{ busy = false; }
  }

  // 詳細：同じキャラが2体以上いる時の切り替え
  function copiesHTML(id, row){
    const list = R.list(id); if(list.length < 2) return '';
    return '<div class="cbx-copies" role="group" aria-label="同じキャラの切り替え">' + list.map(e => {
      const on = R.rowId(e) === Number(row), lb = R.lbOf(e);
      return `<button type="button" class="${on ? 'is-on' : ''}" aria-pressed="${on}" onclick="event.stopPropagation();CharaBox.show(${Number(id)},${R.rowId(e)})">${e.isLocked ? KEY(true) : ''}<b>Lv.${R.lvOf(e)}</b><span class="zcc-lb" aria-label="${lb}凸">${[1,2,3,4].map(n => `<i${n <= lb ? ' class="on"' : ''}></i>`).join('')}</span></button>`;
    }).join('') + '</div>';
  }
  function show(id, row){ window.currentZukanDetailRowId = Number(row); window.renderBoxDetail(Number(id)); }

  // 消える個体の注意（凸の素材・売却で共通）
  function warnHTML(list, what){
    const grown = list.filter(e => R.lvOf(e) > 1 || R.lbOf(e) > 0 || subOf(e));
    return grown.length ? `<div class="cbx-warn">${what}に、強化済みのキャラが含まれています<ul>` + grown.map(e => { const s = subOf(e); const c = (window.CHARACTERS || []).find(x => Number(x.id) === Number(e.id)); return `<li>${c ? c.name + ' ' : ''}Lv.${R.lvOf(e)} / ${R.lbOf(e)}凸${s ? ' / サブ ' + s.type + ' ' + s.pct + '%' : ''}</li>`; }).join('') + '</ul></div>' : '';
  }

  // ---------- BOXの枠 ----------
  let st = null, asked = 0;
  let unseen = 0, synced = -1; // unseen＝画面に出さない（未公開の）キャラの数。枠には数える
  const inBox = () => Array.isArray(window.box) ? window.box.length : 0;
  const owned = () => inBox() + unseen;
  const released = () => !!(st && st.released === true);
  const isFull = () => released() && owned() >= Number(st.capacity);
  async function loadStatus(){
    asked = Date.now();
    try{
      const d = await R.rpc('get_character_box_status'); if(!d || d.ok !== true) return;
      const first = d.released === true && !released(), n = Number(d.owned);
      st = d;
      // サーバーの所持数と違う時は、所持キャラを読み直して合わせる（おみくじ・交換・チケットの後など）
      if(n !== owned() && n !== synced && typeof window.syncOwnedCharacterBox === 'function' && await window.syncOwnedCharacterBox()){
        synced = n; unseen = Math.max(0, n - inBox());
        if(document.getElementById('screen-zukan')?.classList.contains('active') && window.currentZukanDetailCharaId == null && !mode) window.renderBox();
      }
      if(first) window.dispatchEvent(new CustomEvent('zeraphia:same-chara-release'));
      renderBar();
    }catch(err){ if(!R.missing(err)) console.warn('[chara box] status', err && (err.message || err)); }
  }
  function renderBar(){
    const bar = document.getElementById('chara-box-bar'); if(!bar) return;
    if(Date.now() - asked > (st ? 20000 : 60000)) void loadStatus();
    bar.hidden = !st || mode || window.currentZukanDetailCharaId != null; if(!st) return;
    const n = owned();
    bar.innerHTML = `<span>BOX</span><b class="${n >= st.capacity ? 'is-full' : ''}">${n}<small> / ${st.capacity}</small></b><button type="button" onclick="CharaBox.setMode(true)">${released() ? '売却・鍵' : '鍵'}</button><button type="button" onclick="CharaBox.openExpand()">枠を増やす</button>`;
  }

  // ---------- まとめて選ぶ（売却・鍵） ----------
  let mode = false, wasGrouped = false;
  const picked = new Set();
  const entries = () => (window.box || []).filter(b => b && picked.has(R.rowId(b)));
  const rarityOf = e => { const c = (window.CHARACTERS || []).find(x => Number(x.id) === Number(e.id)); return String(c && c.rarity || e.rarity || 'r').toLowerCase() === 'sr' ? 'sr' : 'r'; };
  const blockOf = e => Number(e.id) === 1 || Number(e.id) === 52 ? (Number(e.id) === 1 ? 'エリ' : 'ノア') + 'は売却できません' : e.isLocked ? '鍵のかかったキャラが入っています。先に鍵を外してください' : R.inUse(e) ? (R.useLabel(e) || 'ホーム') + 'に使っているキャラが入っています。先に外してください' : '';
  function setMode(on){
    if(mode === !!on) return;
    mode = !!on; picked.clear();
    const f = window.zukanIndexFilter;
    if(f){ if(on){ wasGrouped = f.grouped; f.grouped = false; } else f.grouped = wasGrouped; }
    document.body.classList.toggle('cbx-selecting', mode);
    document.getElementById('cbx-foot')?.remove();
    if(mode){
      const el = document.createElement('div'); el.id = 'cbx-foot';
      el.innerHTML = '<p></p><div><button type="button" class="zcc-btn" data-no>やめる</button><button type="button" class="zcc-btn" data-lock></button>' + (released() ? '<button type="button" class="zcc-btn ok" data-sell></button>' : '') + '</div>';
      el.addEventListener('click', e => { if(e.target.closest('[data-no]')) setMode(false); else if(e.target.closest('[data-lock]')) void lockPicked(); else if(e.target.closest('[data-sell]')) confirmSell(); });
      document.body.appendChild(el); syncFoot();
    }
    window.renderBox();
  }
  function syncFoot(){
    const el = document.getElementById('cbx-foot'); if(!el) return;
    const list = entries(), n = list.length, allLocked = n > 0 && list.every(e => e.isLocked), lock = el.querySelector('[data-lock]'), sell = el.querySelector('[data-sell]');
    el.querySelector('p').textContent = n ? n + '体を選択中' : 'キャラを選んでください';
    lock.textContent = allLocked ? '鍵を外す' : '鍵をかける'; lock.disabled = !n || busy;
    if(sell){ sell.textContent = '売却する'; sell.disabled = !n || busy; }
  }
  function paint(){ document.querySelectorAll('#box-grid .primoa-index-card').forEach(c => { const on = picked.has(Number(c.dataset.rowId)); c.classList.toggle('cbx-picked', on); if(mode) c.setAttribute('aria-pressed', String(on)); else c.removeAttribute('aria-pressed'); }); }
  // 選んでいる間は、カードを押しても詳細を開かない
  document.addEventListener('click', e => {
    if(!mode) return;
    const card = e.target.closest('#box-grid .primoa-index-card'); if(!card) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const row = Number(card.dataset.rowId); if(!row || busy) return;
    if(picked.has(row)) picked.delete(row);
    else if(picked.size >= 200){ say('一度に選べるのは200体までです'); return; }
    else picked.add(row);
    paint(); syncFoot();
  }, true);
  new MutationObserver(() => { if(mode) paint(); }).observe(document.getElementById('box-grid'), { childList:true });
  // ほかの画面へ移ったら、選ぶのをやめる
  const zukan = document.getElementById('screen-zukan');
  new MutationObserver(() => { if(mode && !zukan.classList.contains('active')) setMode(false); }).observe(zukan, { attributes:true, attributeFilter:['class'] });

  async function lockPicked(){
    const list = entries(); if(!list.length || busy) return;
    const on = !list.every(e => e.isLocked), top = document.querySelector('#screen-zukan .zukan-screen-scroll')?.scrollTop || 0;
    busy = true; syncFoot();
    try{ await R.setLock(list.map(R.rowId), on); busy = false; setMode(false); say(list.length + '体の鍵を' + (on ? 'かけました' : '外しました')); }
    catch(err){ busy = false; syncFoot(); console.warn('[chara box] lock', err && (err.message || err)); say('鍵を変更できませんでした。通信状態を確認してください'); }
    void top;
  }
  const FLOWER = { sr:['聖霊花(SR)', 'images/item_flower_sr.webp'], r:['聖霊花(R)', 'images/item_flower_r.webp'] };
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
  function confirmSell(){
    const list = entries(); if(!list.length) return;
    const why = list.map(blockOf).find(Boolean); if(why){ say(why); return; }
    const sr = list.filter(e => rarityOf(e) === 'sr').length, r = list.length - sr, ids = [...new Set(list.map(e => Number(e.id)))];
    const last = ids.filter(id => R.list(id).every(e => picked.has(R.rowId(e))));
    const nameOf = id => ((window.CHARACTERS || []).find(c => Number(c.id) === id) || {}).name || '';
    const request = newId(), el = document.createElement('div'); let sending = false;
    document.getElementById('cbx-sell')?.remove();
    el.id = 'cbx-sell'; el.className = 'modal-overlay active cbx-modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="modal"><div class="modal-inner"><h2>本当に売却しますか？</h2><p class="cbx-sell-n"><b>' + list.length + '</b>体</p>' +
      (sr ? '<div class="cbx-warn">SRのキャラが含まれています（' + sr + '体）</div>' : '') + warnHTML(list, '売却するキャラ') +
      (last.length ? '<div class="cbx-warn">最後の1体が含まれています<ul>' + last.map(id => '<li>' + nameOf(id) + '</li>').join('') + '</ul></div>' : '') +
      '<div class="cbx-sell-get"><span>もらえるもの</span>' + [['sr', sr], ['r', r]].filter(x => x[1]).map(x => '<div><img src="' + FLOWER[x[0]][1] + '" alt="">' + FLOWER[x[0]][0] + '<b>×' + x[1] + '</b></div>').join('') + '</div>' +
      '<p class="cbx-sell-note">売却は取り消せません。育成に使った素材は戻りません。</p><div class="cbx-ex-foot"><button type="button" class="zcc-btn" data-no>やめる</button><button type="button" class="zcc-btn ok" data-ok>売却する</button></div></div></div>';
    el.addEventListener('click', async e => {
      if((e.target === el || e.target.closest('[data-no]')) && !sending){ el.remove(); return; }
      const ok = e.target.closest('[data-ok]'); if(!ok || sending) return;
      sending = busy = true; ok.disabled = true; ok.textContent = '処理中…'; syncFoot();
      try{
        const d = await R.rpc('sell_characters', { p_character_row_ids:list.map(R.rowId), p_request_id:request });
        if(!d || d.ok !== true) throw new Error(d && (d.error || d.message) || 'failed');
        busy = false; el.remove(); setMode(false);
        if(typeof window.syncOwnedCharacterBox === 'function') await window.syncOwnedCharacterBox();
        st = Object.assign({}, st, { owned:Number(d.owned), capacity:Number(d.capacity || st.capacity) });
        try{ if(typeof window.loadInventoryFromSupabase === 'function') await window.loadInventoryFromSupabase(uidNow()); }catch(_){}
        try{ window.dispatchEvent(new CustomEvent('sasaphia:growth-resources-changed')); }catch(_){}
        window.renderBox();
        say(list.length + '体を売却して、' + [[d.flower_sr, 'sr'], [d.flower_r, 'r']].filter(x => Number(x[0])).map(x => FLOWER[x[1]][0] + '×' + Number(x[0])).join('、') + 'を獲得しました');
      }catch(err){
        sending = busy = false; ok.disabled = false; ok.textContent = '売却する'; syncFoot();
        const m = String(err && (err.message || err)); console.warn('[chara box] sell', m);
        say(/locked|in_use|protected/.test(m) ? '鍵付き・ホーム・フレンド使用のキャラは売却できません' : /not_owned/.test(m) ? 'キャラの状態が変わっています。一覧を開き直してください' : '売却できませんでした。もう一度押してください');
        if(/not_owned/.test(m)){ synced = -1; void loadStatus(); }
      }
    });
    document.body.appendChild(el);
  }
  const uidNow = () => { try{ return String(localStorage.getItem('zukan_user_id') || '').trim(); }catch(_){ return ''; } };

  // ガチャの前：BOXがいっぱいの案内
  function openFull(){
    document.getElementById('cbx-full')?.remove();
    const el = document.createElement('div'); el.id = 'cbx-full'; el.className = 'modal-overlay active cbx-modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="modal"><div class="modal-inner"><h2>BOXがいっぱいです</h2><p class="cbx-ex-cap"><b>' + owned() + '</b> / ' + (st ? st.capacity : '') + '</p><p class="cbx-sell-note">BOXを空けてから引いてください。</p><div class="cbx-full-go"><button type="button" class="zcc-btn ok" data-sell>キャラを売却する</button><button type="button" class="zcc-btn" data-more>BOXの枠を増やす</button><button type="button" class="zcc-btn" data-no>閉じる</button></div></div></div>';
    el.addEventListener('click', e => {
      if(e.target === el || e.target.closest('[data-no]')) el.remove();
      else if(e.target.closest('[data-more]')){ el.remove(); openExpand(); }
      else if(e.target.closest('[data-sell]')){ el.remove(); window.showMainTab('zukan'); setTimeout(() => setMode(true), 60); }
    });
    document.body.appendChild(el);
  }

  // ノア・イノリの6周目からの報酬（サーバーの reward）
  function lapReward(d){
    const r = d && d.reward; if(!r) return '';
    const name = { raid_reset_ticket:'レイドリセット券', flower_r:'聖霊花(R)', shinju_pt:'創世pt', sub_shot_points:'再構成pt' }[r.id]; if(!name) return '';
    try{ if(typeof window.loadInventoryFromSupabase === 'function') void window.loadInventoryFromSupabase(uidNow()); if(r.id === 'sub_shot_points' && window.SubShotLab) void window.SubShotLab.refresh(); }catch(_){}
    return Number(d.completed_lap) + '周目クリア！ ' + name + (r.type === 'point' ? ' ＋' : ' ×') + Number(r.quantity) + ' を獲得';
  }
  function openExpand(){
    if(!st) return;
    document.getElementById('cbx-expand')?.remove();
    const cost = Number(st.gem_cost || 1), slots = Number(st.slots_per_purchase || 5), el = document.createElement('div');
    let request = newId(), n = 1, gem = Number(window.userProfile && window.userProfile.gem != null ? window.userProfile.gem : st.gem || 0), sending = false;
    const max = () => Math.max(1, Math.min(100, Math.floor(gem / cost)));
    el.id = 'cbx-expand'; el.className = 'modal-overlay active cbx-modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="modal"><div class="modal-inner"><h2>BOXの枠を増やす</h2><p class="cbx-ex-cap"></p><div class="cbx-ex-step"><button type="button" data-d="-10">−10</button><button type="button" data-d="-1">−</button><strong></strong><button type="button" data-d="1">＋</button><button type="button" data-d="10">＋10</button></div><p class="cbx-ex-cost"></p><div class="cbx-ex-foot"><button type="button" class="zcc-btn" data-no>やめる</button><button type="button" class="zcc-btn ok" data-ok>増やす</button></div></div></div>';
    const q = s => el.querySelector(s);
    const draw = () => {
      n = Math.max(1, Math.min(max(), n));
      q('.cbx-ex-cap').innerHTML = `${st.capacity} <i>→</i> <b>${st.capacity + n * slots}</b>`;
      q('strong').textContent = '＋' + n * slots + '枠';
      q('.cbx-ex-cost').innerHTML = `<img src="images/icon_gem.webp" alt="結晶">${n * cost}<small>（所持 ${gem.toLocaleString()}）</small>`;
      q('[data-ok]').disabled = sending || gem < cost;
      q('[data-ok]').textContent = gem < cost ? '結晶が足りません' : sending ? '処理中…' : '増やす';
    };
    el.addEventListener('click', async e => {
      const d = e.target.closest('[data-d]'); if(d && !sending){ n += Number(d.dataset.d); draw(); return; }
      if((e.target === el || e.target.closest('[data-no]')) && !sending){ el.remove(); return; }
      if(!e.target.closest('[data-ok]') || sending) return;
      sending = true; draw();
      try{
        const r = await R.rpc('expand_character_box', { p_times:n, p_request_id:request });
        if(!r || r.ok !== true) throw new Error(r && (r.message || r.error) || 'failed');
        st = Object.assign({}, st, { capacity:Number(r.capacity), gem:Number(r.gem) });
        if(window.userProfile) window.userProfile.gem = Number(r.gem);
        if(typeof window.updateMainUI === 'function') window.updateMainUI();
        el.remove(); renderBar(); say('BOXの枠が ' + st.capacity + ' になりました');
      }catch(err){ sending = false; if(/not_enough_gem|bad_request/.test(String(err && err.message))) request = newId(); draw(); // 断られた結果は同じ番号に残るので、次は新しい番号で送る
        console.warn('[chara box] expand', err && (err.message || err)); say(/not_enough_gem/.test(String(err && err.message)) ? '結晶が足りません' : '増やせませんでした。もう一度押してください'); }
    });
    draw(); document.body.appendChild(el);
  }

  window.CharaBox = Object.freeze({ cardMarks, lockButtonHTML, toggleLock, copiesHTML, show, warnHTML, subHTML, renderBar, openExpand, setMode, isFull, openFull, lapReward, released, status:() => st, reload:loadStatus });
  window.addEventListener('zeraphia:rows-loaded', () => void loadStatus());
})();
