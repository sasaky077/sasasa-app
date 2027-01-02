// Zeraphia Shooting - DOM/UI shell
(function () {
  'use strict';
  let savedNavDisplay = null;
  let savedFrameDisplay = null;

  function buildRoot(options) {
    const {
      ROOT_ID, PLAYER_ID, BOSS_ID, BOSS, SHOOTING_CHARACTERS, CHARACTER_ID,
      getShootingRosterHtml,
      onPointerDown, onPointerMove, onPointerUp,
      onNativeTouchStart, onNativeTouchMove, onNativeTouchEnd, onNativeTouchCancel
    } = options;
    let root = document.getElementById(ROOT_ID);
    if (root) return root;

    root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="shooting-stage" id="shooting-stage">
        <div class="shooting-bg" aria-hidden="true"></div>
        <div class="shooting-wash" aria-hidden="true"></div>

        <header class="shooting-hud">
          <button class="shooting-back" type="button" onclick="closeShootingEvent()" aria-label="戻る">‹</button>
          <div class="shooting-hud-title">
            <span id="shooting-hud-kicker">SPECIAL EVENT</span>
            <strong id="shooting-hud-stage-title">無貌の天使<i id="shooting-hud-difficulty" style="display:none"></i></strong>
            <small class="zpf-stage-subtitle" id="zpf-stage-subtitle"></small>
          </div>
          <div class="shooting-score" id="shooting-score">SCORE 000000</div>
        </header>

        <section class="shooting-boss-hud">
          <div class="shooting-boss-name">${BOSS.displayName || BOSS.name}</div>
          <div class="shooting-boss-bar phase-1" id="shooting-boss-bar"><i></i></div>
          <div class="shooting-boss-hp-value" id="shooting-boss-hp-value" aria-label="ボスの現在HPと最大HP">— / —</div>
          <div class="shooting-boss-phase" id="shooting-boss-phase">PHASE 1 / ${BOSS.gauges}</div>
        </section>
        <div class="shooting-battle-timer" id="shooting-battle-timer" aria-live="polite" aria-hidden="true">
          <small>TIME</small><strong id="shooting-battle-timer-value">00:00</strong>
        </div>
        <section class="shooting-mission-hud" id="shooting-mission-hud" aria-live="polite">
          <span id="shooting-stage-label">CHAPTER 01</span>
          <strong id="shooting-mission-text">MISSION</strong>
          <b id="shooting-mission-progress"></b>
        </section>

        <div class="shooting-arena" id="shooting-arena">
          <div class="shooting-combo" id="shooting-combo" aria-live="polite"><strong id="shooting-combo-count">0</strong><span>COMBO</span></div>
          <div class="shooting-ult-side" id="shooting-ult-side" aria-label="ULTゲージ">
            <div class="shooting-ult-side-copy" aria-hidden="true">
              <span>U L T I M A T E&nbsp;&nbsp;&nbsp;G A U G E</span>
            </div>
            <div class="shooting-ult-side-track">
              <i id="shooting-burst-gauge"></i>
            </div>
          </div>
          <!-- build1436: 操作キャラHPはULTゲージの対向側に縦表示（表示専用・タッチを奪わない） -->
          <div class="shooting-hp-side" id="shooting-hp-side" aria-label="HPゲージ">
            <div class="shooting-hp-side-copy" aria-hidden="true">
              <img class="shooting-player-element-icon" id="shooting-player-element-icon" src="images/type_light.webp" alt="" draggable="false">
              <span>H P</span>
            </div>
            <div class="shooting-hp-side-track">
              <i id="shooting-hp-side-gauge"></i>
            </div>
            <b class="shooting-hp-side-value" id="shooting-player-hp-text">670</b>
          </div>
          <div class="shooting-ult-full-notice" id="shooting-ult-full-notice" aria-live="polite" aria-hidden="true">
            <span>ULT FULL CHARGE</span>
            <small>ダブルタップでULTスキルの使用が可能</small>
          </div>
          <div class="shooting-start-copy" id="shooting-start-copy">
            <b id="shooting-start-character">ERI</b>
            <span>ドラッグ / WASD・矢印キーで移動</span>
            <small id="shooting-start-type">射撃は自動</small>
          </div>
          <div class="shooting-countdown" id="shooting-countdown" aria-hidden="true"><span>3</span></div>
          <div class="shooting-normal-enemy-layer" id="shooting-normal-enemy-layer" aria-hidden="true"></div>
          <div class="shooting-collectible-layer" id="shooting-collectible-layer" aria-hidden="true"></div>
          <img id="${BOSS_ID}" class="shooting-boss" src="${BOSS.image}" alt="${BOSS.name}" draggable="false">
          <div id="${PLAYER_ID}" class="shooting-player" data-character-id="">
            <img id="shooting-player-image" class="is-image-pending" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="" draggable="false">
            <span class="shooting-player-aura"></span>
            <span class="shooting-player-buff-ring" aria-hidden="true"></span>
            <div class="shooting-player-buff-badges" id="shooting-player-buff-badges" aria-hidden="true"></div>
            <span id="shooting-player-core" class="shooting-player-core" aria-label="被弾判定コア"></span>
          </div>
        </div>

          <div class="zpf-screen" id="shooting-character-select" aria-hidden="false">
            <div class="zpf-shell" role="region" aria-label="バトル前のパーティ編成">
              <header class="zpf-header" aria-label="ステージ情報">
                <button class="zpf-header-back" type="button" onclick="closeShootingEvent()" aria-label="戻る"><span aria-hidden="true">‹</span> 戻る</button>
                <div class="zpf-header-center">
                  <span class="zpf-header-chapter" id="zpf-header-chapter">CHAPTER 01</span>
                  <strong class="zpf-header-stage" id="zpf-header-stage">ステージ1</strong>
                  <small class="zpf-header-subtitle" id="zpf-header-subtitle">始まりの静寂</small>
                </div>
                <div class="zpf-header-score">
                  <span>HIGH SCORE</span>
                  <strong id="zpf-header-score">000000</strong>
                </div>
              </header>
              <div class="zpf-intro">
                <div class="zpf-intro-heading">
                  <span class="zpf-intro-mark" aria-hidden="true">✧</span>
                  <strong>パーティ編成</strong>
                  <span class="zpf-intro-english">— PARTY FORMATION —</span>
                </div>
                <div class="zpf-rule" id="shooting-party-rule-text">最大3人 · 1人から出撃可能</div>
                <button type="button" id="deinova-rank-criteria-button" class="zpf-deinova-rank-guide" onclick="openDeinovaRankCriteria()" hidden>◇ ランク基準を確認</button>
                <button type="button" class="zpf-popular-trigger" id="zpf-popular-trigger" onclick="openShootingStagePopular()" aria-label="使用キャラ TOP5を表示"><span>使用キャラ</span><small>TOP 5</small></button>
              </div>
              <div class="zpf-popular-overlay" id="zpf-popular-overlay" hidden aria-hidden="true">
                <div class="zpf-popular-panel" role="dialog" aria-modal="true" aria-label="使用キャラ TOP5" tabindex="-1">
                  <button type="button" class="zpf-popular-close" onclick="closeShootingStagePopular()" aria-label="閉じる">×</button>
                  <span class="zpf-popular-kicker">STAGE CHARACTER RANKING</span>
                  <h2>使用キャラ TOP5</h2>
                  <p class="zpf-popular-lead">このステージで使用されたキャラクター TOP 5</p>
                  <div class="zpf-popular-results" id="zpf-popular-results" aria-live="polite">集計しています…</div>
                  <p class="zpf-popular-foot">使用率は全キャラクターの使用記録に占める割合です。<br>勝率やクリア率ではありません。</p>
                </div>
              </div>
              <div class="zpf-slots" id="shooting-party-slots" aria-label="編成枠"></div>
              <section class="zpf-lastclear is-empty" id="shooting-last-clear-party" aria-label="前回のクリア編成">
                <div class="zpf-lastclear-info">
                  <div class="zpf-lastclear-heading"><span>LAST CLEAR</span><strong>前回のクリア編成</strong></div>
                  <div class="zpf-lastclear-members" id="shooting-last-clear-members">まだ記録がありません</div>
                  <small class="zpf-lastclear-detail" id="shooting-last-clear-detail">このステージで勝利すると記録されます</small>
                </div>
                <button type="button" class="zpf-lastclear-restore" id="shooting-last-clear-restore" onclick="restoreLastClearedShootingParty()" disabled>一括編成</button>
              </section>
              <div class="shooting-party-blessing" hidden aria-hidden="true" data-feature-state="reserved" style="display:none!important;">
                <div class="shooting-party-section-head"><span>加護</span><small>未実装</small></div>
                <button type="button" class="shooting-party-blessing-current disabled" id="shooting-party-blessing-current" onclick="toggleShootingBlessingPicker()">
                  <span class="shooting-party-blessing-plus">－</span>
                  <span><b id="shooting-party-blessing-name">未実装の機能です</b><small>現在準備中</small></span>
                </button>
                <div class="shooting-party-blessing-picker" id="shooting-party-blessing-picker"></div>
              </div>
              <div class="shooting-party-roster zpf-roster" role="list" aria-label="所持キャラクター">
                ${getShootingRosterHtml()}
              </div>
              <div class="zpf-actions">
                <button type="button" class="shooting-party-cancel zpf-btn-cancel" onclick="closeShootingEvent()">キャンセル</button>
                <button type="button" class="shooting-character-start zpf-btn-start" id="shooting-character-start" onclick="startSelectedShootingCharacter()">戦闘開始</button>
              </div>
            </div>
          </div>

        <!-- build1436: 交代ボタンは盤面に置かず、下部バーへまとめる。
             並び（標準）: [MENU][UI切替] キャラ1 キャラ2 ／ UI切替で左右反転。
             一時停止メニュー内の「UI反転」からも切り替え可能。 -->
        <footer class="shooting-footer shooting-footer-v1436">
          <div class="shooting-player-hud" aria-hidden="true" hidden>
            <div class="shooting-player-name" id="shooting-player-name">エリ</div>
          </div>
          <div class="shooting-switch-rail" id="shooting-switch-rail" aria-label="キャラクター切り替え"></div>
          <div class="shooting-battle-controls">
            <button class="shooting-battle-menu-btn" id="shooting-battle-menu-btn" type="button" onclick="openShootingPauseMenu()" aria-label="一時停止メニュー">
              <span class="sasaphia-menu-glyph" aria-hidden="true">☰</span>
            </button>
            <!-- build2072: UI切替ボタンは一時停止メニューの「UI反転」だけに。空いた所にお助けフレンドのボタンが入る -->
          </div>
        </footer>

        <div class="shooting-character-info-overlay" id="shooting-character-info-overlay" aria-hidden="true">
          <div class="shooting-character-info-panel" role="dialog" aria-modal="true" aria-labelledby="shooting-character-info-name">
            <button type="button" class="shooting-character-info-close" onclick="closeShootingCharacterInfo()" aria-label="閉じる">×</button>
            <div class="shooting-character-info-head">
              <img id="shooting-character-info-image" src="" alt="">
              <div>
                <small id="shooting-character-info-label">CHARACTER</small>
                <strong id="shooting-character-info-name">-</strong>
              </div>
            </div>
            <div class="shooting-character-info-stats">
              <div><span>HP</span><b id="shooting-character-info-hp">-</b></div>
              <div><span>ATK</span><b id="shooting-character-info-atk">-</b></div>
            </div>
            <div class="shooting-character-info-section">
              <small>NORMAL</small>
              <strong id="shooting-character-info-normal">-</strong>
            </div>
            <div class="shooting-character-info-section">
              <small>ULTIMATE</small>
              <strong id="shooting-character-info-ult">-</strong>
              <p id="shooting-character-info-desc">-</p>
            </div>
          </div>
        </div>

        <div class="shooting-result" id="shooting-result" aria-hidden="true">
          <div class="shooting-result-card">
            <span id="shooting-result-kicker">SPECIAL EVENT</span>
            <strong id="shooting-result-title">RESULT</strong>
            <div id="shooting-result-stage-label" class="shooting-result-stage-label" aria-label="挑戦ステージ"></div>
            <div class="shooting-result-rank-wrap">
              <small>RANK</small>
              <b class="shooting-result-rank" id="shooting-result-rank" data-rank="E">E</b>
            </div>
            <div class="shooting-result-stats">
              <div><span>SCORE</span><strong id="shooting-result-score">000000</strong></div>
              <div><span>MAX COMBO</span><strong id="shooting-result-combo">0</strong></div>
            </div>
            <div class="shooting-result-breakdown">
              <div class="shooting-result-detail-row">
                <span class="shooting-result-detail-label">総被弾回数</span>
                <div class="shooting-result-member-list" id="shooting-result-hit-details"></div>
                <strong id="shooting-result-hit-total">0回</strong>
              </div>
              <div class="shooting-result-detail-row">
                <span class="shooting-result-detail-label">生存キャラ</span>
                <div class="shooting-result-member-list" id="shooting-result-survivor-details"></div>
                <strong id="shooting-result-survivor-total">3/3</strong>
              </div>
              <div class="shooting-result-detail-row shooting-result-time-row">
                <span class="shooting-result-detail-label">クリアタイム</span>
                <strong id="shooting-result-clear-time">0.00秒</strong>
              </div>
              <div class="shooting-result-detail-row shooting-result-raid-row" id="shooting-result-raid-row" style="display:none">
                <span class="shooting-result-detail-label">RAID DAMAGE</span>
                <strong id="shooting-result-raid-damage">0</strong>
              </div>
            </div>
            <section class="shooting-result-rewards" id="shooting-result-rewards" aria-label="クリア報酬">
              <div class="shooting-result-reward-head"><span>REWARD</span><strong>報酬</strong></div>
              <div class="shooting-result-reward-list" id="shooting-result-reward-list"></div>
              <small class="shooting-result-reward-note" id="shooting-result-reward-note"></small>
            </section>
            <div class="shooting-result-actions">
              <button type="button" id="shooting-result-retry" onclick="restartShootingEvent()">RETRY</button>
              <button type="button" class="sub" onclick="closeShootingEvent()">戻る</button>
            </div>
          </div>
        </div>
      </div>
    `;
    // build2469: CSSの #shooting-event-root:has(...) の代わり（js/class_mirror.js）
    root.classList.add('zh-footer');
    window.zsMirrorClass?.(root.querySelector('#shooting-result'), 'show', root, 'zh-result');
    window.zsMirrorClass?.(root.querySelector('#' + BOSS_ID), 'defeated', root, 'zh-boss-down');
    document.body.appendChild(root);

    const arena = root.querySelector('#shooting-arena');

    // iOS Safari/PWAでスクロール・ズーム・長押し判定へタッチを奪われないよう、
    // バトル領域はゲーム専用の入力面として固定する。
    arena.style.touchAction = 'none';
    arena.style.overscrollBehavior = 'none';
    arena.style.webkitUserSelect = 'none';
    arena.style.userSelect = 'none';
    arena.style.webkitTouchCallout = 'none';

    arena.addEventListener('pointerdown', onPointerDown, { passive: false });
    arena.addEventListener('pointermove', onPointerMove, { passive: false });
    arena.addEventListener('pointerup', onPointerUp, { passive: false });
    arena.addEventListener('pointercancel', onPointerUp, { passive: false });
    arena.addEventListener('dragstart', ev => {
      try { ev.preventDefault(); } catch (_) {}
    }, { passive: false });

    // iOS Safari/PWAではPointer Eventsが実タッチ中でもcancelされることがある。
    // Touch Eventsを並行監視し、実際のtouchendまで操作を維持する。
    if (typeof onNativeTouchStart === 'function') {
      arena.addEventListener('touchstart', onNativeTouchStart, { passive: false });
      arena.addEventListener('touchmove', onNativeTouchMove, { passive: false });
      arena.addEventListener('touchend', onNativeTouchEnd, { passive: false });
      arena.addEventListener('touchcancel', onNativeTouchCancel, { passive: false });
    }
    // build1436: 下部バー（交代ボタン + MENU）
    // 交代ボタンは盤面の外へ移設した。自機が盤面下端にいる時は指がバーに掛かりやすいので、
    // バーの上（交代ボタン上を含む、MENUを除く）から始めたタッチも移動ドラッグとして受け付ける。
    // 交代は「ほぼ動かさずに短く離した」時だけ確定し、指を滑らせた場合は移動操作として扱う。
    const footer = root.querySelector('.shooting-footer');
    const switchRail = root.querySelector('#shooting-switch-rail');
    if (footer) {
      footer.style.touchAction = 'none';
      footer.style.webkitUserSelect = 'none';
      footer.style.userSelect = 'none';
      footer.style.webkitTouchCallout = 'none';

      footer.addEventListener('pointerdown', onPointerDown, { passive: false });
      footer.addEventListener('pointermove', onPointerMove, { passive: false });
      footer.addEventListener('pointerup', onPointerUp, { passive: false });
      footer.addEventListener('pointercancel', onPointerUp, { passive: false });
      if (typeof onNativeTouchStart === 'function') {
        footer.addEventListener('touchstart', onNativeTouchStart, { passive: false });
        footer.addEventListener('touchmove', onNativeTouchMove, { passive: false });
        footer.addEventListener('touchend', onNativeTouchEnd, { passive: false });
        footer.addEventListener('touchcancel', onNativeTouchCancel, { passive: false });
      }
    }

    if (footer && switchRail) {
      const TAP_MOVE_LIMIT = 12;   // px: これ以上動いたら交代せず移動操作とみなす
      const TAP_TIME_LIMIT = 450;  // ms: 指を置いたまま長く止めていた場合も交代しない
      let pending = null;

      const findSwitchButton = target => (
        target && target.closest ? target.closest('.shooting-switch-btn') : null
      );
      const beginTap = (target, x, y, key) => {
        const btn = findSwitchButton(target);
        if (!btn || btn.disabled) { pending = null; return; }
        const id = Number(btn.getAttribute('data-switch-id'));
        if (!Number.isFinite(id)) { pending = null; return; }
        pending = { id, btn, x: Number(x) || 0, y: Number(y) || 0, at: performance.now(), key };
        btn.classList.add('is-pressing');
      };
      const clearTap = () => {
        if (pending && pending.btn) pending.btn.classList.remove('is-pressing');
        pending = null;
      };
      const moveTap = (x, y) => {
        if (!pending) return;
        if (Math.hypot((Number(x) || 0) - pending.x, (Number(y) || 0) - pending.y) > TAP_MOVE_LIMIT) clearTap();
      };
      const finishTap = (x, y) => {
        if (!pending) return;
        const p = pending;
        moveTap(x, y);
        if (!pending) return;
        clearTap();
        if (performance.now() - p.at > TAP_TIME_LIMIT) return;
        if (!p.btn.isConnected || p.btn.disabled) return;
        if (typeof window.switchShootingCharacter === 'function') window.switchShootingCharacter(p.id);
      };

      // Touch端末はTouch Eventsを正とする（iOSのpointercancel対策）。
      // Pointer Eventsはマウス/ペン用。Touch系pointerは無視して二重発火を防ぐ。
      footer.addEventListener('touchstart', ev => {
        const t = ev.changedTouches && ev.changedTouches[0];
        if (!t) return;
        if (pending) { clearTap(); return; } // 2本目の指は交代に使わない
        beginTap(ev.target, t.clientX, t.clientY, 'touch:' + t.identifier);
      }, { passive: true, capture: true });
      footer.addEventListener('touchmove', ev => {
        if (!pending || !ev.touches) return;
        for (let i = 0; i < ev.touches.length; i += 1) {
          const t = ev.touches[i];
          if ('touch:' + t.identifier === pending.key) { moveTap(t.clientX, t.clientY); return; }
        }
      }, { passive: true, capture: true });
      footer.addEventListener('touchend', ev => {
        if (!pending || !ev.changedTouches) return;
        for (let i = 0; i < ev.changedTouches.length; i += 1) {
          const t = ev.changedTouches[i];
          if ('touch:' + t.identifier === pending.key) { finishTap(t.clientX, t.clientY); return; }
        }
      }, { passive: true, capture: true });
      footer.addEventListener('touchcancel', () => clearTap(), { passive: true, capture: true });

      footer.addEventListener('pointerdown', ev => {
        if (ev.pointerType === 'touch') return;
        if (ev.button != null && ev.button !== 0) return;
        beginTap(ev.target, ev.clientX, ev.clientY, 'pointer:' + ev.pointerId);
      }, { passive: true, capture: true });
      footer.addEventListener('pointermove', ev => {
        if (ev.pointerType === 'touch' || !pending || pending.key !== 'pointer:' + ev.pointerId) return;
        moveTap(ev.clientX, ev.clientY);
      }, { passive: true, capture: true });
      footer.addEventListener('pointerup', ev => {
        if (ev.pointerType === 'touch' || !pending || pending.key !== 'pointer:' + ev.pointerId) return;
        finishTap(ev.clientX, ev.clientY);
      }, { passive: true, capture: true });
      footer.addEventListener('pointercancel', ev => {
        if (ev.pointerType === 'touch') return;
        clearTap();
      }, { passive: true, capture: true });

      // 交代はtouchend/pointerupで確定済み。ボタン既定のclickでは二重に交代させない。
      // キーボード操作（detail===0）だけはclickで交代できるよう残す。
      switchRail.addEventListener('click', ev => {
        const btn = findSwitchButton(ev.target);
        if (!btn) return;
        if (ev.detail === 0 && !btn.disabled) return; // inline onclickへ通す
        ev.preventDefault();
        ev.stopPropagation();
      }, true);
    }

    // build592: パーティ選択画面の「一覧」と「編成中スロット」の両方で
    // 長押し=詳細を有効化。PC ChromeはPointer Events、touch端末はTouch Eventsを使う。
    // 長押し成立後は通常clickを抑止し、一覧の選択/上段スロットの解除を誤発火させない。
    const longPressSurfaces = [
      root.querySelector('.shooting-party-roster'),
      root.querySelector('#shooting-party-slots')
    ].filter(Boolean);

    longPressSurfaces.forEach(surface => {
      let longPressTimer = 0;
      let pressTarget = null;
      let pressCharacterId = 0;
      let pressStartX = 0;
      let pressStartY = 0;
      let longPressTriggered = false;
      let suppressClickCharacterId = 0;
      let pressRowId = 0; // build2630
      let activeInput = '';
      let activePointerId = null;

      surface.style.webkitTouchCallout = 'none';
      surface.style.webkitUserSelect = 'none';
      surface.style.userSelect = 'none';

      const getCharacterCard = function(target){
        const card = target && target.closest
          ? target.closest('.shooting-character-option[data-character-id], .shooting-party-slot.filled[data-character-id]')
          : null;
        if (!card) return null;
        // 一覧の未所持だけ除外。編成中スロットはbuttonでも常に所持済み。
        if (card.classList.contains('shooting-character-option') && (card.disabled || card.classList.contains('locked'))) return null;
        return card;
      };

      const clearLongPress = function(resetTriggered){
        if (longPressTimer) {
          window.clearTimeout(longPressTimer);
          longPressTimer = 0;
        }
        if (pressTarget) pressTarget.classList.remove('long-press-active');
        pressTarget = null;
        pressCharacterId = 0;
        activeInput = '';
        activePointerId = null;
        if (resetTriggered) longPressTriggered = false;
      };

      const beginLongPress = function(card, x, y, inputType, pointerId){
        if (!card) return;
        if (longPressTimer) window.clearTimeout(longPressTimer);
        pressTarget = card;
        pressCharacterId = Number(card.getAttribute('data-character-id') || 0);
        pressRowId = Number(card.getAttribute('data-row-id') || 0);
        if (!pressCharacterId) return;
        pressStartX = Number(x || 0);
        pressStartY = Number(y || 0);
        longPressTriggered = false;
        activeInput = inputType || '';
        activePointerId = pointerId == null ? null : pointerId;

        longPressTimer = window.setTimeout(() => {
          longPressTimer = 0;
          if (!pressTarget || !pressCharacterId) return;
          const id = pressCharacterId;
          longPressTriggered = true;
          suppressClickCharacterId = id;
          pressTarget.classList.add('long-press-active');
          try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
          openShootingCharacterInfo(id, Number(pressRowId || 0));
        }, 460);
      };

      const cancelIfMoved = function(x, y){
        if (!pressTarget || longPressTriggered) return;
        const dx = Number(x || 0) - pressStartX;
        const dy = Number(y || 0) - pressStartY;
        if (Math.hypot(dx, dy) > 12) clearLongPress(true);
      };

      const finishLongPress = function(ev){
        if (!pressTarget && !longPressTriggered) return;
        const id = pressCharacterId;
        const didLongPress = !!longPressTriggered;
        if (didLongPress && ev && ev.cancelable) ev.preventDefault();
        clearLongPress(false);
        longPressTriggered = false;
        if (didLongPress && id) {
          suppressClickCharacterId = id;
          window.setTimeout(() => {
            if (suppressClickCharacterId === id) suppressClickCharacterId = 0;
          }, 800);
        }
      };

      // PC Chrome / mouse / pen
      surface.addEventListener('pointerdown', ev => {
        if (ev.pointerType === 'touch') return;
        const card = getCharacterCard(ev.target);
        if (!card) return;
        ev.stopPropagation();
        // pointerupがモーダル表示後に別要素へ逃げないよう、可能ならcaptureする。
        try { if (card.setPointerCapture && ev.pointerId != null) card.setPointerCapture(ev.pointerId); } catch (_) {}
        beginLongPress(card, ev.clientX, ev.clientY, 'pointer', ev.pointerId);
      }, { passive: true });

      surface.addEventListener('pointermove', ev => {
        if (activeInput !== 'pointer' || !pressTarget) return;
        if (activePointerId != null && ev.pointerId !== activePointerId) return;
        ev.stopPropagation();
        cancelIfMoved(ev.clientX, ev.clientY);
      }, { passive: true });

      surface.addEventListener('pointerup', ev => {
        if (activeInput !== 'pointer' && !longPressTriggered) return;
        if (activePointerId != null && ev.pointerId !== activePointerId) return;
        ev.stopPropagation();
        finishLongPress(ev);
      }, { passive: false });

      surface.addEventListener('pointercancel', ev => {
        if (activeInput === 'pointer' || pressTarget) ev.stopPropagation();
        clearLongPress(true);
      }, { passive: true });

      // Touch端末
      surface.addEventListener('touchstart', ev => {
        if (!ev.touches || ev.touches.length !== 1) return;
        const card = getCharacterCard(ev.target);
        if (!card) return;
        ev.stopPropagation();
        const t = ev.touches[0];
        beginLongPress(card, t.clientX, t.clientY, 'touch', null);
      }, { passive: true });

      surface.addEventListener('touchmove', ev => {
        if (activeInput !== 'touch' || !pressTarget || !ev.touches || !ev.touches.length) return;
        ev.stopPropagation();
        const t = ev.touches[0];
        cancelIfMoved(t.clientX, t.clientY);
      }, { passive: true });

      surface.addEventListener('touchend', ev => {
        if (activeInput !== 'touch' && !longPressTriggered) return;
        ev.stopPropagation();
        finishLongPress(ev);
      }, { passive: false });

      surface.addEventListener('touchcancel', ev => {
        if (activeInput === 'touch' || pressTarget) ev.stopPropagation();
        clearLongPress(true);
      }, { passive: true });

      // 長押し後に生成されるclickをcapture段階で止める。
      surface.addEventListener('click', ev => {
        const card = getCharacterCard(ev.target);
        if (!card) return;
        const id = Number(card.getAttribute('data-character-id') || 0);
        if (suppressClickCharacterId && id === suppressClickCharacterId) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          suppressClickCharacterId = 0;
        }
      }, true);

      surface.addEventListener('contextmenu', ev => {
        const card = getCharacterCard(ev.target);
        if (!card) return;
        ev.preventDefault();
      }, { passive: false });
    });

    return root;
  }


  function setBattleHudVisible(rootId, visible) {
    const root = document.getElementById(rootId);
    if (!root) return;
    root.classList.toggle('battle-hud-visible', !!visible);
    const footer = root.querySelector('.shooting-footer');
    const switchRail = root.querySelector('.shooting-switch-rail');
    const combo = root.querySelector('.shooting-combo');
    if (footer) footer.style.display = visible ? 'flex' : 'none';
    if (switchRail) switchRail.style.display = visible ? '' : 'none';
    if (combo) combo.style.display = visible ? 'flex' : 'none';
  }

  function setCharacterSelectVisible(rootId, visible) {
    const panel = document.getElementById('shooting-character-select');
    if (!panel) return;
    panel.classList.toggle('show', visible);
    panel.setAttribute('aria-hidden', visible ? 'false' : 'true');
    // build1472: clear party search/filters only when leaving formation.
    if (!visible) window.ShootingPartyFilter?.reset?.();
    const root = document.getElementById(rootId);
    if (root) root.classList.toggle('zpf-party-open', !!visible);
    if (visible) setBattleHudVisible(rootId, false);
  }

  function setCommonUiVisible(open) {
    const nav = document.getElementById('bottom-nav-shared');
    const frame = document.getElementById('global-user-frame');
    if (open) {
      savedNavDisplay = nav ? nav.style.display : null;
      savedFrameDisplay = frame ? frame.style.display : null;
      if (nav) nav.style.display = 'none';
      if (frame) frame.style.display = 'none';
    } else {
      if (nav) nav.style.display = savedNavDisplay == null ? '' : savedNavDisplay;
      if (frame) frame.style.display = savedFrameDisplay == null ? '' : savedFrameDisplay;
      // Battle/formation screen closed without necessarily hiding the panel first.
      window.ShootingPartyFilter?.reset?.();
    }
  }


  function getShootingInfoProfile(charaId) {
    try {
      const api = window.ShootingCharacters;
      const map = api && api.SHOOTING_CHARACTERS;
      return map && map[Number(charaId)] ? map[Number(charaId)] : null;
    } catch (_) {
      return null;
    }
  }

  function getShotTypeText(profile) {
    if (!profile) return '-';
    const labels = {
      parallel: '平行射撃',
      spread: '拡散射撃',
      orbit_forward: '円環軌道射撃',
      laser: '連続レーザー',
      bomb: 'BOMB（着弾時に範囲爆発）',
      cluster: 'CLUSTER（着弾時に分裂）',
      rose_seed_splash: '種子拡散射撃',
      piercing: '貫通射撃',
      shotgun: '貫通射撃',
      precision: '貫通射撃'
    };
    const type = labels[String(profile.shotType || '')] || '標準射撃';
    const count = profile.shotType === 'laser' ? '' : ` / ${Number(profile.shotCount || 1)}発`;
    return `${type}${count}`;
  }

  function openShootingCharacterInfo(charaId, rowId) {
    // build588: パーティ選択の長押し詳細は、図鑑/キャラ一覧と同じ
    // 詳細UIへ統一する。所持個体のLv/共鳴/属性/ショット性能/ULT/共鳴効果まで
    // 一覧側と同じ情報量で確認できるようにする。
    if (typeof window.openShootingPartyCharacterDetail === 'function') {
      const opened = window.openShootingPartyCharacterDetail(charaId, rowId);
      if (opened) return true;
    }

    // bridge未初期化時のみ旧コンパクトUIへフォールバック。
    const profile = getShootingInfoProfile(charaId);
    const overlay = document.getElementById('shooting-character-info-overlay');
    if (!profile || !overlay) return false;

    const image = document.getElementById('shooting-character-info-image');
    const label = document.getElementById('shooting-character-info-label');
    const name = document.getElementById('shooting-character-info-name');
    const hp = document.getElementById('shooting-character-info-hp');
    const atk = document.getElementById('shooting-character-info-atk');
    const normal = document.getElementById('shooting-character-info-normal');
    const ult = document.getElementById('shooting-character-info-ult');
    const desc = document.getElementById('shooting-character-info-desc');

    if (image) {
      // build1743: 装備中の衣装のパネル画像
      const SC = window.ShootingCharacters;
      image.src = (SC && typeof SC.getShootingSkinPanelImage === 'function') ? SC.getShootingSkinPanelImage(profile) : (profile.panelImage || profile.image || '');
      image.alt = profile.name || '';
    }
    if (label) label.textContent = profile.label || 'CHARACTER';
    if (name) name.textContent = profile.name || '-';
    if (hp) hp.textContent = String(Math.floor(Number(profile.hp || 0)));
    if (atk) atk.textContent = String(Math.floor(Number(profile.atk || 0)));
    if (normal) normal.textContent = getShotTypeText(profile);
    if (ult) ult.textContent = profile.ultName || 'ULTIMATE';
    if (desc) desc.textContent = profile.description || '';

    overlay.style.display = 'flex';
    overlay.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => overlay.classList.add('show'));
    return true;
  }

  function closeShootingCharacterInfo() {
    const overlay = document.getElementById('shooting-character-info-overlay');
    if (!overlay) return;
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => {
      if (overlay.getAttribute('aria-hidden') === 'true') {
        overlay.style.display = 'none';
      }
    }, 160);
  }

  window.openShootingCharacterInfo = openShootingCharacterInfo;
  window.closeShootingCharacterInfo = closeShootingCharacterInfo;


  window.ShootingUI = Object.freeze({
    buildRoot,
    setBattleHudVisible,
    setCharacterSelectVisible,
    setCommonUiVisible,
  });
})();
