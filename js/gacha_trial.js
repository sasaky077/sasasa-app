/* ZERAPHIA Gacha Trial — bridge to the genuine ShootingCore engine. No separate simulator. */
(function () {
  'use strict';
  let pending = false;
  // 試遊できるキャラ。js/shooting_core.js の openShootingTrial の一覧とそろえる
  //  36=ニーナ／40=オリビア／56=スマイル／57=ナイトシェード／58=レクシア／59=ウィステリア
  //  build2538: 特別邂逅の6人（61=チハヤ／33=レイ／9=ロゼ／8=マグダレーナ／4=ハヤテ／41=シャオラン）
  const TRIAL_IDS = [36, 40, 56, 57, 58, 59, 61, 33, 9, 8, 4, 41];
  async function start(characterId) {
    const id = Number(characterId);
    if (TRIAL_IDS.indexOf(id) < 0 || pending) return false;
    pending = true;
    try {
      if (window.__sasaphiaShootingModulesReady) await window.__sasaphiaShootingModulesReady;
      if (typeof window.openShootingTrial !== 'function') throw new Error('ShootingCore trial entry not loaded');
      const result = window.openShootingTrial(id);
      if (result === false) throw new Error('Trial start rejected');
      return true;
    } catch (error) {
      console.error('[gacha trial] failed to start', error);
      if (typeof window.showToast === 'function') window.showToast('試遊を開始できませんでした');
      return false;
    } finally {
      pending = false;
    }
  }
  // build2538: ピックアップが複数いる邂逅では、先に「使ってみるキャラ」を選ぶ
  const EL = { fire:['火','#d9563b'], aqua:['水','#3f86c6'], wood:['木','#4d9a5b'], light:['光','#c79a2e'], dark:['闇','#7b55a8'] };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function ensureChooserStyle() {
    if (document.getElementById('gacha-trial-choose-style')) return;
    const st = document.createElement('style');
    st.id = 'gacha-trial-choose-style';
    st.textContent = `
      #gacha-trial-choose{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(24,18,12,.62);animation:gtcIn .18s ease-out both;font-family:"Noto Serif JP",serif}
      @keyframes gtcIn{from{opacity:0}to{opacity:1}}
      #gacha-trial-choose .gtc-card{position:relative;box-sizing:border-box;width:min(100%,370px);max-height:calc(100dvh - 36px);overflow:auto;padding:22px 16px 16px;border-radius:10px;background:linear-gradient(180deg,#fffdf7,#f3ead9);
        border:1.5px solid #c39b55;box-shadow:inset 0 0 0 3px #fffdf7,inset 0 0 0 4px rgba(195,155,85,.55),0 14px 40px rgba(0,0,0,.4);text-align:center;color:#4a3420}
      #gacha-trial-choose small.gtc-k{display:block;font:600 10px/1 "Cinzel",serif;letter-spacing:.3em;color:#a5813f}
      #gacha-trial-choose h3{margin:9px 0 14px;font-size:16px;font-weight:700;line-height:1.5;letter-spacing:.04em}
      #gacha-trial-choose .gtc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
      #gacha-trial-choose .gtc-c{appearance:none;position:relative;padding:0 0 8px;border:1px solid #cdb07a;border-radius:8px;background:#fffaf0;color:#4a3420;font:inherit;overflow:hidden;cursor:pointer;box-shadow:0 2px 6px rgba(90,60,20,.16);-webkit-tap-highlight-color:transparent}
      #gacha-trial-choose .gtc-c:active{transform:scale(.97)}
      #gacha-trial-choose .gtc-c img{display:block!important;width:100%;aspect-ratio:1/1;object-fit:cover;object-position:50% 12%;background:linear-gradient(180deg,#efe6d4,#fff9ec)}
      #gacha-trial-choose .gtc-c b{display:block;margin-top:7px;padding:0 3px;font-size:12px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #gacha-trial-choose .gtc-c i{position:absolute;left:5px;top:5px;width:22px;height:22px;border-radius:50%;font:700 12px/22px "Noto Serif JP",serif;color:#fff;background:var(--el,#8a7458);box-shadow:0 0 0 1.5px #fff}
      #gacha-trial-choose .gtc-x{appearance:none;margin-top:14px;min-width:150px;min-height:42px;border-radius:99px;border:1px solid #c39b55;background:#fffaf0;color:#6d4f28;font:700 13px/1 "Noto Serif JP",serif;cursor:pointer}
    `;
    document.head.appendChild(st);
  }
  function closeChooser() { document.getElementById('gacha-trial-choose')?.remove(); }
  function choose(ids) {
    const list = (Array.isArray(ids) ? ids : [ids]).map(Number).filter(id => TRIAL_IDS.indexOf(id) >= 0 && (typeof window.isCharacterPublished !== 'function' || window.isCharacterPublished(id)));
    if (!list.length) return false;
    if (list.length === 1) return start(list[0]);
    ensureChooserStyle();
    closeChooser();
    const all = Array.isArray(window.CHARACTERS) ? window.CHARACTERS : [];
    const ov = document.createElement('div');
    ov.id = 'gacha-trial-choose';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '使ってみるキャラを選択');
    ov.innerHTML = '<div class="gtc-card"><small class="gtc-k">TRIAL BATTLE</small><h3>使ってみるキャラを<br>選択してください</h3><div class="gtc-grid">' + list.map(id => {
      const c = all.find(x => x && Number(x.id) === id) || {}, el = EL[String(Array.isArray(c.element) ? c.element[0] : c.element || '').toLowerCase()] || ['', '#8a7458'];
      const img = c.panelImg || c.img || '';
      const src = typeof window.zsPanelThumb === 'function' ? window.zsPanelThumb(img) : img;
      return '<button type="button" class="gtc-c" data-id="' + id + '" style="--el:' + el[1] + '"><img src="' + esc(src) + '" alt="" onerror="this.onerror=null;this.src=\'' + esc(img) + '\'">' + (el[0] ? '<i>' + el[0] + '</i>' : '') + '<b>' + esc(c.name || 'No.' + id) + '</b></button>';
    }).join('') + '</div><button type="button" class="gtc-x">やめる</button></div>';
    ov.addEventListener('click', e => {
      const b = e.target.closest('.gtc-c');
      if (b) { closeChooser(); void start(Number(b.dataset.id)); return; }
      if (e.target === ov || e.target.closest('.gtc-x')) closeChooser();
    });
    document.body.appendChild(ov);
    return true;
  }
  function close() {
    if (typeof window.closeShootingEvent === 'function') return window.closeShootingEvent();
    return false;
  }
  window.ZeraphiaGachaTrial = { start, close, choose };
})();
