/* build2400: Android の戻るジェスチャー（ブラウザの「戻る」）で、アプリが閉じないようにする。
   ゼラフィアは1枚のページの中で画面を切り替えているので、履歴が積まれておらず、
   戻るジェスチャーで即アプリが閉じていた。履歴に「見張り」を1つ積み、戻る操作を受け取って振り分ける。

   振り分け（上から順に）：
     1. 戦闘中：ポーズメニューを開く（開いていれば閉じて再開）
     2. ダイアログ・詳細画面など：いちばん上に見えている「閉じる／戻る」ボタンを押したのと同じにする
     3. 巡行・キャラ・邂逅などの画面：ホームへ戻る
     4. ホーム：「もう一度戻ると終了します」→ 2秒以内にもう一度戻ると終了

   ・ホーム画面に追加したアプリ（PWA）として開いている時だけ動く。ブラウザのタブでは何もしない。
   ・Chrome は「ユーザー操作の前に積んだ履歴」を戻る操作で読み飛ばすことがあるため、
     見張りは最初のタップ（とその後の操作）で積み直す。 */
(function () {
  'use strict';

  function isStandalone() {
    try {
      if (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches ||
          window.matchMedia('(display-mode: fullscreen)').matches ||
          window.matchMedia('(display-mode: minimal-ui)').matches)) return true;
    } catch (_) {}
    return window.navigator.standalone === true;
  }
  if (!isStandalone() || !window.history || typeof window.history.pushState !== 'function') return;

  const GUARD = { zsBackGuard: 1 };
  let armed = false;          // 見張りの履歴が積まれているか
  let exitArmedUntil = 0;     // ホームで1回目の戻るを受けた時刻＋2秒
  let exitTimer = 0;

  function pushGuard() {
    try { history.pushState(GUARD, '', location.href); armed = true; } catch (_) {}
  }
  function armOnInteraction() {
    if (!armed && Date.now() >= exitArmedUntil) pushGuard();
  }
  ['pointerdown', 'touchstart', 'keydown'].forEach(type => {
    window.addEventListener(type, armOnInteraction, { capture: true, passive: true });
  });

  function toast(text) {
    try { if (typeof window.showToast === 'function') { window.showToast(text); return; } } catch (_) {}
  }

  // ---------- 1. 戦闘 ----------
  function handleBattle() {
    const root = document.getElementById('shooting-event-root');
    if (!root || !root.classList.contains('open')) return false;
    // build2405: 出撃前のパーティ編成画面は戦闘中ではない。ポーズメニューは開かず、
    //  いちばん手前の「閉じる／戻る」（絞り込み・キャラ詳細などが開いていればそれ、なければ編成画面の「戻る」）を押す
    const party = document.getElementById('shooting-character-select');
    if (root.classList.contains('zpf-party-open') || (party && party.classList.contains('show'))) {
      const btn = findTopBackButton(document) || root.querySelector('.zpf-header-back');
      if (btn) btn.click();
      return true;
    }
    const menu = document.getElementById('shooting-pause-menu');
    if (menu && menu.classList.contains('show')) {
      // ポーズメニューの上にさらに確認ダイアログなどが出ていれば、そちらを先に閉じる
      const inner = findTopBackButton(menu);
      if (inner) { inner.click(); return true; }
      if (typeof window.closeShootingPauseMenu === 'function') { window.closeShootingPauseMenu(); return true; }
    }
    const result = document.getElementById('shooting-result');
    const resultShown = !!(result && result.classList.contains('show'));
    if (!resultShown && typeof window.openShootingPauseMenu === 'function') {
      window.openShootingPauseMenu();
      if (menu && menu.classList.contains('show')) return true;
      const m2 = document.getElementById('shooting-pause-menu');
      if (m2 && m2.classList.contains('show')) return true;
    }
    // 戦闘前の編成画面・RESULT など：画面の中の「閉じる／戻る」を押す。なければ何もしない（戦闘画面は閉じない）
    const btn = findTopBackButton(root);
    if (btn) btn.click();
    return true;
  }

  // ---------- 2. いちばん上に見えている「閉じる／戻る」ボタン ----------
  const LABEL_RE = /閉じる|戻る|とじる|もどる|^×$|^✕$|^close$|^back$/i;
  const CLASS_RE = /(^|[-_\s])(close|back|closer)([-_\s]|$)/i;
  const IMG_RE = /button_close|button_back|btn_close|btn_back|icon_close/i;
  const EXCLUDE_RE = /リトライ|もう一度|再挑戦|購入|引く|出撃|削除|終了する|ログアウト/;

  function labelOf(el) {
    const t = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
    if (t) return t;
    const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    return txt.length <= 12 ? txt.replace(/^[〈<‹]\s*/, '') : '';
  }
  function isBackLike(el) {
    const label = labelOf(el);
    if (label && EXCLUDE_RE.test(label)) return false;
    if (label && LABEL_RE.test(label)) return true;
    const cls = typeof el.className === 'string' ? el.className : '';
    if (CLASS_RE.test(cls)) return true;
    const img = el.matches('img') ? el : el.querySelector('img');
    if (img && IMG_RE.test(img.getAttribute('src') || '')) return true;
    return false;
  }
  function clickableOf(el) {
    return el.closest('button, a, [role="button"], [onclick]') || null;
  }
  function isVisibleAndOnTop(el) {
    if (!el || !el.isConnected || el.disabled) return false;
    if (el.closest('#bottom-nav-shared, [hidden], [aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return false;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || Number(cs.opacity) < 0.05) return false;
    const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    const hit = document.elementFromPoint(cx, cy);
    return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
  }
  function stackScore(el) {
    let z = 0;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.position !== 'static') {
        const v = parseInt(cs.zIndex, 10);
        if (Number.isFinite(v) && v > z) z = v;
      }
    }
    return z;
  }
  function findTopBackButton(scope) {
    const base = scope || document;
    const seen = new Set();
    const list = [];
    base.querySelectorAll('button, a, [role="button"], [onclick], img').forEach(node => {
      const el = node.matches('img') ? clickableOf(node) : node;
      if (!el || seen.has(el)) return;
      seen.add(el);
      if (!isBackLike(el) && !(node.matches('img') && IMG_RE.test(node.getAttribute('src') || ''))) return;
      if (!isVisibleAndOnTop(el)) return;
      list.push(el);
    });
    if (!list.length) return null;
    // いちばん手前（z-index が大きい）→ 同じならDOMの後ろにあるもの（後から開いたもの）
    list.sort((a, b) => {
      const d = stackScore(b) - stackScore(a);
      if (d) return d;
      return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : -1;
    });
    return list[0];
  }

  // ---------- 3・4. 画面 ----------
  function activeScreenId() {
    const s = document.querySelector('.screen.active');
    return s ? s.id : '';
  }

  function onBack() {
    // 1. 戦闘
    if (handleBattle()) return true;
    // 2. ダイアログ・詳細画面
    const btn = findTopBackButton(document);
    if (btn) { btn.click(); return true; }
    // 3. ホーム以外の画面
    const id = activeScreenId();
    if (id && id !== 'screen-main' && typeof window.showMainTab === 'function') {
      window.showMainTab('main');
      return true;
    }
    return false; // ホーム
  }

  window.addEventListener('popstate', () => {
    armed = false;
    const now = Date.now();
    // ホームで「もう一度戻ると終了」を出している間の2回目：見張りを積まずに、そのまま戻る（＝アプリ終了）
    if (now < exitArmedUntil) {
      exitArmedUntil = 0;
      clearTimeout(exitTimer);
      try { history.back(); } catch (_) {}
      return;
    }
    let handled = false;
    try { handled = onBack(); } catch (err) { console.warn('[back gesture]', err); handled = true; }
    if (handled) { pushGuard(); return; }
    // 4. ホーム：1回目は案内だけ。2秒たったら見張りを積み直す
    exitArmedUntil = now + 2000;
    toast('もう一度戻ると終了します');
    clearTimeout(exitTimer);
    exitTimer = setTimeout(() => {
      if (Date.now() >= exitArmedUntil && !armed) pushGuard();
      exitArmedUntil = 0;
    }, 2050);
  });

  window.ZeraphiaBackGesture = { findTopBackButton, onBack };
})();
