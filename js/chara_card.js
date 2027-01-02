/* =========================================================
   build2582: キャラを選ぶ画面の共通部品（見た目は css/chara_card.css）
   window.CharaCard
     .cardHTML(chara, { pick, now })            … カード（属性・名前・Lv・凸・★）
     .rowHTML(chara, { pick, now, body })       … 横長の行（body にスキルなどのHTML）
     .toolsHTML({ placeholder, extra })         … 検索欄と［★｜属性5つ］。extra は2段目の絞り込み [[id,名前]…]
     .bindTools(root, onChange)                 … 操作をつなぐ。onChange(filter)。filter = { word, elem, fav, extra }
     .match(chara, filter, words)               … 検索・★・属性に合うか（words＝名前以外に検索する文字）
     .fillImages(root)                          … 絵を入れる（着ている衣装 → 小さい絵 → ふつうの絵）
     .fillBase(root)                            … 同じ。自分の衣装は使わない（フレンドのキャラ用）
     .owned()                                   … 所持キャラ（キャラ一覧と同じ順）
   ========================================================= */
(function(){
  'use strict';
  const ELEMENTS = [['fire','火'],['aqua','水'],['wood','木'],['light','光'],['dark','闇']];
  const VER = { 60:'?v=2576', 8:'?v=2624' }; // 絵を差し替えたキャラ
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const kana = v => String(v || '').normalize('NFKC').toLowerCase().replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const elementOf = c => String((Array.isArray(c.element) ? c.element[0] : c.element) || 'neutral').toLowerCase();
  const isFav = id => { try{ return !!(window.CharaFavorites && window.CharaFavorites.has(id)); }catch(_){ return false; } };
  // build2630: どの1体かは CharaRows が決める。row を渡すとその個体で描く
  const inst = id => window.CharaRows ? window.CharaRows.current(id) : typeof window.getRepresentativeOwnedInstance === 'function' ? window.getRepresentativeOwnedInstance(id) : null;

  function panels(id){
    const base = 'chara_' + String(id).padStart(2, '0') + '_panel.webp', out = [], v = VER[id] || '';
    try{ const p = window.CharacterSkins && window.CharacterSkins.getPanelImage(id); if(p && !p.includes(base)) out.push(p); }catch(_){}
    out.push('images/thumb/' + base + v, 'images/' + base + v);
    return out;
  }
  const at = (id, row, fn) => window.CharaRows && row ? window.CharaRows.withRow(id, row, fn) : fn();
  // build2669: 限界突破の宝石（見た目は css/chara_index_card.css の .cl-gems）。どの画面も必ずこれを使う
  const gemsHTML = lb => { lb = Math.max(0, Math.min(4, Number(lb) || 0)); return `<span class="cl-gems lb-${lb}" role="img" aria-label="${lb >= 4 ? '完凸' : lb + '凸'}">${lb >= 4 ? '<i></i>' : ''}</span>`; };
  // 完凸の光は、画面に見えている物だけ動かす
  let gemObs = null;
  function watchGems(root){
    if(typeof IntersectionObserver !== 'function' || !root) return;
    if(!gemObs) gemObs = new IntersectionObserver(l => l.forEach(e => e.target.classList.toggle('is-seen', e.isIntersecting)));
    root.querySelectorAll('.cl-gems.lb-4:not([data-w])').forEach((el, i) => { if(!el.firstChild) return; el.dataset.w = '1'; el.firstChild.style.animationDelay = (-(i % 5) * .9) + 's'; gemObs.observe(el); });
  }
  const rareOf = c => String(c.rarity || '').toLowerCase() === 'sr' ? 'sr' : 'r';
  function parts(c, o){ return at(c.id, o && o.row, () => partsNow(c, o)); }
  function partsNow(c, o){
    const id = Number(c.id), i = inst(id), el = elementOf(c), name = String(c.name || '');
    const lv = i ? Math.max(1, Math.floor(Number(i.characterLevel || 1))) : 0, lb = i ? Math.max(0, Math.min(4, Number(i.limitBreak || 0))) : 0;
    const icon = typeof window.getElementIconImage === 'function' ? window.getElementIconImage(el) : '';
    return {
      attr: `type="button" data-id="${id}"${o && o.row ? ` data-row-id="${o.row}"` : ''} aria-pressed="${!!(o && o.pick)}" aria-label="${esc(name)}"`,
      rare: rareOf(c),
      face: `<span class="zcc-face"><img class="ph" data-zcc="${id}"${o && o.row ? ` data-zcc-row="${o.row}"` : ''} alt="" loading="lazy" decoding="async">` + (icon ? `<img class="el" src="${icon}" alt="">` : '') +
        (c.rarity ? `<b class="cl-rare">${rareOf(c).toUpperCase()}</b>` : '') + (isFav(id) ? '<i class="fav">★</i>' : '') + (o && o.now ? `<b class="now">${esc(o.now === true ? '設定中' : o.now)}</b>` : '') + '</span>',
      name: `<span class="zcc-name${name.length > 6 ? ' xlong' : name.length > 5 ? ' long' : ''}">${esc(name)}</span>`,
      lv: lv ? `<span class="zcc-lv">Lv.${lv}</span>` : '',
      lb: lv ? gemsHTML(lb) : ''
    };
  }
  function cardHTML(c, o){ const p = parts(c, o); return `<button ${p.attr} class="zcc-card rarity-${p.rare}">${p.face}<span class="zcc-meta">${p.name}${p.lv}${p.lb}</span></button>`; }
  function rowHTML(c, o){ const p = parts(c, o); return `<button ${p.attr} class="zcc-row rarity-${p.rare}">${p.face}<span class="tx"><span class="hd">${p.name}${p.lv}${p.lb}</span>${(o && o.body) || ''}</span></button>`; }

  const growthHTML = (id, row) => { const p = parts({ id, name:'' }, { row }); return p.lv + p.lb; };
  function toolsHTML(o){
    const icon = e => typeof window.getElementIconImage === 'function' ? window.getElementIconImage(e) : '';
    return '<div class="zcc-tools"><input type="search" placeholder="' + esc((o && o.placeholder) || 'キャラ名で検索') + '" aria-label="検索">' +
      '<div class="zcc-chips"><button type="button" data-zcc-fav aria-pressed="false" aria-label="お気に入りだけ"><span class="st">★</span></button>' +
      ELEMENTS.map(e => `<button type="button" data-zcc-el="${e[0]}" aria-pressed="false" aria-label="${e[1]}属性">${icon(e[0]) ? `<img src="${icon(e[0])}" alt="">` : e[1]}</button>`).join('') + '</div>' +
      (o && o.extra ? '<div class="zcc-chips">' + o.extra.map(e => `<button type="button" data-zcc-ex="${esc(e[0])}" aria-pressed="false">${esc(e[1])}</button>`).join('') + '</div>' : '') + '</div>';
  }
  function bindTools(root, onChange){
    const f = { word:'', elem:'', fav:false, extra:'' };
    const press = (sel, key, val) => root.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[key] === val)));
    root.querySelector('.zcc-tools input').addEventListener('input', e => { f.word = e.target.value.trim(); onChange(f); });
    root.querySelector('.zcc-tools').addEventListener('click', e => {
      const b = e.target.closest('button'); if(!b) return;
      if('zccFav' in b.dataset){ f.fav = !f.fav; b.setAttribute('aria-pressed', String(f.fav)); }
      else if(b.dataset.zccEl){ f.elem = f.elem === b.dataset.zccEl ? '' : b.dataset.zccEl; press('[data-zcc-el]', 'zccEl', f.elem); }
      else if(b.dataset.zccEx){ f.extra = f.extra === b.dataset.zccEx ? '' : b.dataset.zccEx; press('[data-zcc-ex]', 'zccEx', f.extra); }
      onChange(f);
    });
    return f;
  }
  function match(c, f, words){
    if(f.fav && !isFav(c.id)) return false;
    if(f.elem && elementOf(c) !== f.elem) return false;
    return !f.word || [c.name].concat(words || []).some(w => kana(w).includes(kana(f.word)));
  }
  // 他の人のキャラ：自分の着せ替えは使わず、ふつうの絵を入れる
  // build2623: その人が着ている衣装が分かる時は data-sk="衣装ID" を付けておくと、その絵になる
  function fillBase(root){ fillImages(root, true); }
  function skinPanel(id, sk){ try{ const k = sk && window.CharacterSkins.getSkin(id, sk); return k && k.panel ? (window.zsPanelThumb ? window.zsPanelThumb(k.panel) : k.panel) : ''; }catch(_){ return ''; } }
  function fillImages(root, base){
    watchGems(root);
    root.querySelectorAll('img[data-zcc]').forEach(im => {
      const q = at(Number(im.dataset.zcc), Number(im.dataset.zccRow || 0), () => panels(Number(im.dataset.zcc))); if(base){ while(q.length > 2) q.shift(); const s = skinPanel(Number(im.dataset.zcc), im.dataset.sk); if(s) q.unshift(s); im.setAttribute('data-skin-ignore', ''); } im.removeAttribute('data-zcc');
      im.onerror = () => { const n = q.shift(); if(n) im.src = n; else im.onerror = null; };
      im.src = q.shift();
    });
  }
  function owned(){
    const ids = new Set((Array.isArray(window.box) ? window.box : []).map(b => Number(b && b.id)).filter(Boolean));
    return (window.CHARACTERS || []).filter(c => c && ids.has(Number(c.id)))
      .sort((a, b) => typeof window.compareZukanBaseOrder === 'function' ? window.compareZukanBaseOrder(a, b) : Number(a.id) - Number(b.id));
  }
  window.CharaCard = Object.freeze({ gemsHTML, watchGems, growthHTML, cardHTML, rowHTML, toolsHTML, bindTools, match, fillImages, fillBase, owned, panels, isFav, esc });
})();
