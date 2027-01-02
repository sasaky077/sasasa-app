/* =========================================================
   build1878 — HOME v2（キャラ主役のレイアウト）
   既存ホームのボタン（onclick・ロック・通知）はそのまま残して画面外へ退避し、
   新しいボタンは押されたら既存ボタンの click() を呼ぶだけ。通知とロックも既存ボタンから写す。
   ヘッダー（RANK・名前・コイン・結晶）と下部ナビは共通UIを見た目だけ作り替える（css/home_v2.css）。
   ========================================================= */
(function(){
  'use strict';
  var SIDE = [
    { key:'mail',   label:'お知らせ', src:'.home-notice-btn.home-type-entry', dots:['.home-notice-badge'] },
    { key:'gift',   label:'ボーナス', src:'#bonus-home-entry',  dots:['#bonus-home-entry-notice'] },
    { key:'friend', label:'フレンド', src:'#friend-home-entry', dots:['.friend-notice-dot'] },
    { key:'chest',  label:'アイテム', src:'#item-home-entry',   dots:[] },
    { key:'tree',   label:'神聖樹',   src:'#shinju-home-entry', dots:['.shinju-home-entry-badge','[class*="notice"]','[class*="badge"]'] },
    { key:'music',  label:'楽曲',     src:'#music-home-entry', dots:[] }
  ];
  var RIGHT = [
    { key:'tower',  en:'ECHO TOWER',   label:'残響の塔',   src:'#resonance-tower-home-entry', dots:['.towa-memory-notice-dot'], art:'images/home_bg.webp' },
    { key:'swords', en:'DAILY RAID',   label:'レイドバトル',     src:'#raid-home-entry',            dots:['.raid-notice-dot'] },
    { key:'podium', en:'SCORE ATTACK', label:'スコアアタック', src:'#score-attack-home-entry',    dots:[] }
  ];
  // キャラのひと言（キャラ別のセリフが用意できるまでの共通文）
  var LINES = [
    '……おかえり。<br>次は、どこへ行こう。',
    '準備はできてる。<br>行こう、次の巡行へ。',
    '少しは休めた？<br>じゃあ、出発しよう。'
  ];
  var NAV_ICON = { 'bnav-ninmu':'story', 'bnav-zukan':'chara', 'bnav-main':'home', 'bnav-summon':'gacha', 'bnav-setting':'menu' };

  var root = null, built = false, hitCanvas = null;
  // build1957: 手動更新する新曲通知の版。新曲公開時はこの値を変更する。
  var MUSIC_NOTICE_VERSION = 'release-2026-11-14-01';
  var MUSIC_NOTICE_PREFIX = 'zeraphia_music_notice_seen_v1:';
  function musicNoticeKey(){
    var id = '';
    try { id = String(localStorage.getItem('zukan_user_id') || '').trim(); } catch(_){}
    return MUSIC_NOTICE_PREFIX + (id || 'guest');
  }
  function musicIsUnread(){
    try { return localStorage.getItem(musicNoticeKey()) !== MUSIC_NOTICE_VERSION; }
    catch(_) { return true; }
  }
  function markMusicRead(){
    try { localStorage.setItem(musicNoticeKey(), MUSIC_NOTICE_VERSION); } catch(_){}
    if (root) {
      var btn = root.querySelector('.hv2-sbtn[data-i="5"]');
      if (btn) { var dot = btn.querySelector('.hv2-dot'); if(dot){dot.hidden = true;dot.textContent = '';} }
    }
  }


  function $(sel, base){ return (base || document).querySelector(sel); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }

  function partner(){
    var id = 0;
    try { id = Number(window.favoriteId || 0); } catch(_){}
    var master = null;
    try {
      var api = window.ShootingCharacters;
      var m = api && (api.SHOOTING_CHARACTER_MASTER || null);
      if (m && id && m[id]) master = m[id];
      if (!master && api && typeof api.getShootingCharacterMaster === 'function') master = api.getShootingCharacterMaster(id || 1);
    } catch(_){}
    if (!master) master = { id:1, name:'エリ', homeImage:'images/chara_01_cut.webp', panelImage:'images/chara_01_panel.webp' };
    return master;
  }

  function build(){
    var main = document.getElementById('screen-main');
    if (!main || built) return;
    built = true;
    document.documentElement.classList.add('home-v2');
    root = document.createElement('div');
    root.id = 'home-v2';
    root.innerHTML =
      '<div class="hv2-bg"></div><div class="hv2-halo"></div><div class="hv2-grain"></div>' +
      '<img class="hv2-chara" alt="" decoding="async">' +
      '<nav class="hv2-side">' + SIDE.map(function(s, i){
        return '<button type="button" class="hv2-sbtn" data-i="' + i + '"><span class="hv2-hex"><img src="images/home_icon_' + s.key + '.webp" alt=""><span class="t">' + s.label + '</span></span><i class="hv2-dot" hidden></i><i class="hv2-lock" aria-hidden="true"></i></button>';
      }).join('') + '</nav>' +
      '<section class="hv2-right">' + RIGHT.map(function(s, i){
        return '<button type="button" class="hv2-rbtn" data-r="' + i + '"><img class="ic" src="images/home_icon_' + s.key + '.webp" alt=""><span><small>' + s.en + '</small>' + s.label + '</span>' +
          (s.art ? '<i class="art" style="background-image:url(' + s.art + ')"></i>' : '') + '<i class="hv2-dot" hidden></i><i class="hv2-lock" aria-hidden="true"></i></button>';
      }).join('') + '</section>' +
      '<div class="hv2-talk is-out"><h4></h4><p></p></div>' +
      '<button type="button" class="hv2-sortie"><span class="txt"><b>出撃<i>»</i></b><small>巡行に出発</small></span><span class="shine"></span></button>';
    main.insertBefore(root, main.firstChild);

    root.querySelectorAll('.hv2-sbtn').forEach(function(b){
      b.addEventListener('click', function(){ var spec=SIDE[Number(b.dataset.i)]; if(spec.key==='music') markMusicRead(); forward(spec.src); });
    });
    root.querySelectorAll('.hv2-rbtn').forEach(function(b){
      b.addEventListener('click', function(){ forward(RIGHT[Number(b.dataset.r)].src); });
    });
    // 立ち絵のタップ：透明な部分は無視（不透明な画素の上だけ反応）
    var chara = root.querySelector('.hv2-chara');
    chara.addEventListener('click', function(ev){
      try {
        var r = chara.getBoundingClientRect();
        var c = hitCanvas || (hitCanvas = document.createElement('canvas'));
        c.width = 1; c.height = 1;
        var g = c.getContext('2d', { willReadFrequently:true });
        g.clearRect(0, 0, 1, 1);
        var sx = (ev.clientX - r.left) / r.width * chara.naturalWidth;
        var sy = (ev.clientY - r.top) / r.height * chara.naturalHeight;
        g.drawImage(chara, sx, sy, 1, 1, 0, 0, 1, 1);
        if (g.getImageData(0, 0, 1, 1).data[3] < 30) return;
      } catch(_){}
      nextLine();
    });
    root.querySelector('.hv2-sortie').addEventListener('click', function(){
      if (typeof window.showMainTab === 'function') window.showMainTab('ninmu');
    });
    // 下部ナビのアイコンを差し替え
    Object.keys(NAV_ICON).forEach(function(id){
      var img = document.querySelector('#' + id + ' > img');
      if (img) img.src = 'images/home_nav_' + NAV_ICON[id] + '.webp';
    });
    // ヘッダーに推しキャラの顔（ひし形）とEXPバーを足す
    var hl = document.querySelector('#global-user-frame .hud-left');
    if (hl && !hl.querySelector('.hv2-face')) {
      var face = document.createElement('span');
      face.className = 'hv2-face';
      face.innerHTML = '<img alt="">';
      hl.insertBefore(face, hl.firstChild);
      var info = hl.querySelector('.hud-info');
      if (info && !info.querySelector('.hv2-exp')) {
        var exp = document.createElement('span');
        exp.className = 'hv2-exp';
        exp.innerHTML = '<span class="bar"><i></i></span><span class="nums"><span>EXP</span><span class="v"></span></span>';
        info.appendChild(exp);
      }
    }
    // ホームを開いている間だけヘッダーを新デザインに
    var syncHome = function(){
      var on = main.classList.contains('active');
      document.documentElement.classList.toggle('hv2-home', on);
      if (on) refresh(false);
    };
    new MutationObserver(syncHome).observe(main, { attributes:true, attributeFilter:['class'] });
    syncHome();
    refresh(true);
    // お気に入りキャラの変更（updateMainUI）をすぐ反映
    if (typeof window.updateMainUI === 'function' && !window.updateMainUI.__hv2) {
      var orig = window.updateMainUI;
      window.updateMainUI = function(){ var r = orig.apply(this, arguments); try { refresh(false); } catch(_){} return r; };
      window.updateMainUI.__hv2 = true;
    }
    setInterval(function(){ if (document.documentElement.classList.contains('hv2-home')) refresh(false); }, 1500);
    // Update immediately after a saved outfit change and after loading owned outfits.
    window.addEventListener('zeraphia:skin-changed', function(){ refresh(false); });
    window.addEventListener('zeraphia:skins-loaded', function(){ refresh(false); });
  }

  function forward(sel){
    var el = document.querySelector(sel);
    if (el) el.click();
  }

  function visible(el){
    if (!el || el.hidden) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    return true;
  }
  function dotState(spec){
    if (spec.key === 'music') return musicIsUnread() ? '!' : null;
    var src = document.querySelector(spec.src);
    if (!src) return null;
    for (var i = 0; i < spec.dots.length; i++) {
      var d = src.querySelector(spec.dots[i]) || (spec.dots[i].charAt(0) === '.' ? document.querySelector(spec.src + ' ' + spec.dots[i]) : null);
      if (d && d !== src && visible(d)) {
        var txt = String(d.textContent || '').trim();
        return /^\d+$/.test(txt) ? txt : '!';
      }
    }
    return null;
  }
  function syncButton(btn, spec){
    var src = document.querySelector(spec.src);
    var locked = !!(src && (src.classList.contains('is-ch03-locked') || src.getAttribute('aria-disabled') === 'true'));
    btn.classList.toggle('is-locked', locked);
    var dot = btn.querySelector('.hv2-dot');
    var v = locked ? null : dotState(spec);
    if (dot) { dot.hidden = !v; if (v) dot.textContent = v; }
  }

  // build1886: キャラ別のひと言（js/home_lines.js）。立ち絵タップで次のセリフへ
  var lineSet = LINES, lineIdx = 0;
  function getLines(id){
    var all = window.HOME_LINES || {};
    var list = all[Number(id)] || all.DEFAULT || LINES;
    return (Array.isArray(list) && list.length) ? list : LINES;
  }
  // build1890: セリフは文字だけ じわっとフェードアウト → 差し替え → フェードイン。
  //  ホーム表示中は一定間隔で自動送り。タップした時はその場で送り、自動送りのタイマーを数え直す。
  var LINE_AUTO_MS = 9000, LINE_FADE_MS = 1400;
  var lineTimer = 0, lineFading = false;
  function nextLine(){
    if (!root || !lineSet.length || lineFading) return;
    var talk = root.querySelector('.hv2-talk');
    var pp = talk && talk.querySelector('p');
    if (!pp) return;
    // build1902: 吹き出しごと消えて → 少し間をおいて → 新しいセリフで現れる
    lineFading = true;
    talk.classList.add('is-out');
    setTimeout(function(){
      lineIdx = (lineIdx + 1) % lineSet.length;
      pp.innerHTML = lineSet[lineIdx];
      setTimeout(function(){
        talk.classList.remove('is-out');
        setTimeout(function(){ lineFading = false; }, LINE_FADE_MS);
      }, 400);
    }, LINE_FADE_MS);
    scheduleAutoLine();
  }
  function scheduleAutoLine(){
    clearTimeout(lineTimer);
    lineTimer = setTimeout(function(){
      if (document.documentElement.classList.contains('hv2-home') && !document.hidden) nextLine();
      else scheduleAutoLine();
    }, LINE_AUTO_MS);
  }


  // build1889: 立ち絵は裏で読み込みを終えてから、画像と配置クラスを同時に切り替える。
  //  以前は src を差し替えた瞬間に配置クラスを外していたため、新しい画像が届くまで
  //  「前のキャラ」が「中央寄せ」で見えていた。読み込み中は前の絵をフェードアウトして隠す。
  var artToken = 0;
  // build2630: ホームに置いた個体の衣装（個体の指定がなければ代表の1体）
  function homeSkinId(skins, id){
    var R = window.CharaRows, get = function(){ return skins.getEquippedSkinId(id); };
    return !R ? get() : R.home(id) ? R.withRow(id, R.rowId(R.home(id)), get) : R.withBest(id, get);
  }
  function loadPartnerArt(img, p){
    var token = ++artToken;
    var number = String(p.id).padStart(2, '0');
    var homeArt = 'images/chara_' + number + '_home.webp' + ({ '60':'?v=2576', '08':'?v=2624', '02':'?v=2640' }[number] || ''); // build2576: 絵を差し替えたキャラは番号を付ける
    var skins = window.CharacterSkins;
    var skinId = skins && typeof skins.getEquippedSkinId === 'function' ? homeSkinId(skins, p.id) : 'default';
    var skin = skinId !== 'default' && skins && typeof skins.getSkin === 'function' ? skins.getSkin(p.id, skinId) : null;
    var hasSkin = !!(skin && skins && typeof skins.isOwned === 'function' && skins.isOwned(p.id, skinId));
    img.classList.add('is-loading');
    var apply = function(src, isHome){
      if (token !== artToken) return;
      img.classList.toggle('is-home-art', isHome);
      img.classList.toggle('is-cut-art', !isHome);
      img.src = src;
      requestAnimationFrame(function(){ if (token === artToken) img.classList.remove('is-loading'); });
    };
    var tryLoad = function(src, ok, ng){
      var t = new Image();
      t.decoding = 'async';
      t.onload = function(){
        var done = function(){ ok(src); };
        if (t.decode) t.decode().then(done, done); else done();
      };
      t.onerror = ng;
      t.src = src;
    };
    // Build 1897: outfit artwork takes precedence, with safe fallbacks for older skin assets.
    // "_b_home" is the new home-v2 portrait; "_b_cut" is the existing skin asset.
    var candidates = [];
    if (hasSkin) {
      if (skinId === 'limited_01') candidates.push(['images/chara_' + number + '_b_home.webp?v=2571', true]);
      if (skin.home) candidates.push([skin.home, false]);
      if (skin.img) candidates.push([skin.img, false]);
    }
    candidates.push([homeArt, true]);
    if (p.homeImage) candidates.push([p.homeImage, false]);
    var seen = Object.create(null);
    function tryNext(){
      if (token !== artToken) return;
      while (candidates.length) {
        var entry = candidates.shift();
        if (!entry[0] || seen[entry[0]]) continue;
        seen[entry[0]] = true;
        tryLoad(entry[0], function(src){ apply(src, entry[1]); }, tryNext);
        return;
      }
      img.classList.remove('is-loading');
    }
    tryNext();
  }

  // build1895: 吹き出しの名前は枠の上のタブ（枠画像の左〜約52%）に収める。長い名前は字間→文字サイズの順に縮める
  function fitTalkName(h4){
    var talk = h4 && h4.parentNode;
    if (!talk) return;
    h4.style.fontSize = ''; h4.style.letterSpacing = ''; talk.style.removeProperty('width');
    requestAnimationFrame(function(){
      var base = parseFloat(getComputedStyle(h4).fontSize) || 13;
      var minFs = Math.max(10, base * 0.82);
      // 枠画像 900px のうちタブの右端は約 x=470（左右の固定枠 90px、中央は伸縮）
      var avail = function(){
        var tr = talk.getBoundingClientRect();
        var bw = parseFloat(getComputedStyle(talk).getPropertyValue('--tb')) || 26;
        var tabRight = bw + (470 - 90) / 720 * Math.max(0, tr.width - bw * 2) - 10;
        return tabRight - (h4.getBoundingClientRect().left - tr.left);
      };
      // build1907: タブの右端に余白 10px を残す（ギリギリに見えないように）
      var fits = function(){ return h4.scrollWidth + 10 <= avail(); };
      // ① 字間を詰める ② 文字を少し小さく（下限10px） ③ それでも入らなければ吹き出しを横に広げる
      var tries = [['.08em', base], ['.02em', base], ['0', base * 0.92], ['-.02em', minFs]];
      for (var i = 0; i < tries.length; i++) {
        h4.style.letterSpacing = tries[i][0];
        h4.style.fontSize = tries[i][1].toFixed(1) + 'px';
        if (fits()) return;
      }
      var maxW = Math.min(window.innerWidth, 560) * 0.72;
      var w = talk.getBoundingClientRect().width;
      while (!fits() && w < maxW) { w += 6; talk.style.setProperty('width', w + 'px', 'important'); }
    });
  }

  var lastPartner = '';
  function refresh(force){
    if (!root) return;
    SIDE.forEach(function(s, i){ var b = root.querySelector('.hv2-sbtn[data-i="' + i + '"]'); if (b) syncButton(b, s); });
    RIGHT.forEach(function(s, i){ var b = root.querySelector('.hv2-rbtn[data-r="' + i + '"]'); if (b) syncButton(b, s); });
    var p = partner();
    var skins = window.CharacterSkins;
    var skinId = skins && typeof skins.getEquippedSkinId === 'function' ? homeSkinId(skins, p.id) : 'default';
    var skinOwned = skinId !== 'default' && skins && typeof skins.isOwned === 'function' && skins.isOwned(p.id, skinId);
    var key = String(p.id) + '|' + (p.homeImage || '') + '|' + (skinOwned ? skinId : 'default');
    if (force || key !== lastPartner) {
      lastPartner = key;
      var img = root.querySelector('.hv2-chara');
      if (img) loadPartnerArt(img, p);
      var h4 = root.querySelector('.hv2-talk h4');
      var pp = root.querySelector('.hv2-talk p');
      if (h4) { h4.textContent = p.name || ''; fitTalkName(h4); }
      lineSet = getLines(p.id);
      lineIdx = Math.floor(Math.random() * lineSet.length);
      if (pp) pp.innerHTML = lineSet[lineIdx];
      scheduleAutoLine();
      // build1904: 最初の表示もトランジションでじわっと（アニメーションは使わない）
      var talkEl = root.querySelector('.hv2-talk');
      if (talkEl) requestAnimationFrame(function(){ requestAnimationFrame(function(){ talkEl.classList.remove('is-out'); }); });
      var fimg = document.querySelector('#global-user-frame .hv2-face img');
      if (fimg && p.panelImage) fimg.src = p.panelImage;
    }
    // EXP
    try {
      var score = Number((window.userProfile && window.userProfile.total_score) || 0);
      var bar = document.querySelector('#global-user-frame .hv2-exp .bar i');
      var vEl = document.querySelector('#global-user-frame .hv2-exp .v');
      if (typeof window.calcExpProgress === 'function') {
        var e = window.calcExpProgress(score);
        var pctv = Math.max(0, Math.min(100, Number(e.pct || 0)));
        if (bar) bar.style.width = pctv + '%';
        // build2142: 顔アイコンの円形EXPリング
        var faceEl = document.querySelector('#global-user-frame .hv2-face');
        if (faceEl) faceEl.style.setProperty('--hv2-exp', String(pctv));
        if (vEl) vEl.textContent = Number(e.current || 0).toLocaleString('ja-JP') + ' / ' + Number(e.max || 0).toLocaleString('ja-JP');
      } else {
        var circle = document.getElementById('hud-lv-circle');
        var deg = circle ? parseFloat(getComputedStyle(circle).getPropertyValue('--rank-exp')) || 0 : 0;
        if (bar) bar.style.width = Math.max(0, Math.min(100, deg / 3.6)) + '%';
        var faceEl2 = document.querySelector('#global-user-frame .hv2-face');
        if (faceEl2) faceEl2.style.setProperty('--hv2-exp', String(Math.max(0, Math.min(100, deg / 3.6))));
      }
    } catch(_){}
  }

  var refitName = function(){ var h = root && root.querySelector('.hv2-talk h4'); if (h) fitTalkName(h); };
  window.addEventListener('resize', refitName);
  // build1901: 見出しフォント（しっぽり明朝）の読み込み前に測ると幅を小さく見積もるので、読み込み後に測り直す
  try { if (document.fonts) { document.fonts.ready.then(refitName); document.fonts.addEventListener('loadingdone', refitName); } } catch(_){}
  window.HomeV2 = { refresh: function(){ refresh(true); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build, { once:true });
  else build();
})();
