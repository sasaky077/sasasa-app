// =========================================================
// ZERAPHIA build2483 — キャラ厳選ガチャ券
// ---------------------------------------------------------
// 好きなSRを5体選び、そのうち1体が必ず出る（各20%）。抽選と付与はサーバー（draw_select_gacha_ticket）。
// ここは5体を選ぶ画面だけ。演出は通常の邂逅（単発）と同じものを使う（index.html の startSelectGachaDraw）。
// 選べるキャラは index.html の SELECT_GACHA_IDS。
// =========================================================
(function(){
  'use strict';
  const NEED = 5, KEY = 'zeraphia_select_gacha_v1';
  let pick = [], dev = false;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = m => { if(typeof window.showToast === 'function') window.showToast(m); };
  const ids = () => (window.SELECT_GACHA_IDS || []).map(Number).sort((a, b) => window.compareZukanBaseOrder ? window.compareZukanBaseOrder({ id:a }, { id:b }) : 0); // build2641: キャラ一覧と同じ順
  const chara = id => (window.CHARACTERS || []).find(c => c && Number(c.id) === id) || { id, name:'?' };
  const img = id => { const c = chara(id); return c.panelImg || c.img || 'images/chara_' + String(id).padStart(2, '0') + '_panel.webp'; };
  const ELEMENT = { fire:'火', aqua:'水', water:'水', wood:'木', light:'光', dark:'闇' };
  const uid = () => { try{ return String(localStorage.getItem('zukan_user_id') || '').toLowerCase(); }catch(_){ return ''; } };
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
  // 通信が切れて結果が分からない時は、同じ依頼番号で送り直す（サーバーは券を二重に使わず、同じ結果を返す）
  const readPending = () => { try{ const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.user === uid() && Array.isArray(v.ids) && v.ids.length === NEED ? v : null; }catch(_){ return null; } };

  function style(){
    if(document.getElementById('select-gacha-style')) return;
    const s = document.createElement('style'); s.id = 'select-gacha-style';
    s.textContent = `
#select-gacha{position:fixed;inset:0;z-index:9600;display:flex;flex-direction:column;background:#f6f0e4;color:#4a3a28;font-family:"Noto Serif JP",serif;padding-top:env(safe-area-inset-top,0px)}
#select-gacha header{padding:16px 16px 10px;text-align:center;border-bottom:1px solid #d9c49a}
#select-gacha h2{margin:0;font-size:20px;letter-spacing:.06em}
#select-gacha header p{margin:6px 0 0;font-size:13px;color:#6d5a42}
#select-gacha .sg-grid{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));align-content:start;gap:9px;padding:12px 14px}
#select-gacha .sg-c{position:relative;padding:0;border:1px solid #d5c29b;border-radius:6px;overflow:hidden;background:#fffaf0;color:inherit;font:inherit;text-align:center}
#select-gacha .sg-c img{display:block;width:100%;aspect-ratio:1/1.12;object-fit:cover;object-position:50% 12%}
#select-gacha .sg-c b{display:block;padding:5px 0 1px;font-size:11.5px;line-height:1.25;white-space:nowrap;letter-spacing:-.05em}
#select-gacha .sg-c small{display:block;padding-bottom:5px;font-size:11px;color:#806b4e}
#select-gacha .sg-c.is-on{border-color:#a8402f;box-shadow:0 0 0 2px #a8402f}
#select-gacha .sg-c em{position:absolute;right:4px;top:4px;width:24px;height:24px;border-radius:50%;background:#a8402f;color:#fff;font:900 13px/24px "Cinzel",serif}
#select-gacha .sg-c:disabled{opacity:.45}
#select-gacha footer{display:grid;grid-template-columns:96px 1fr;gap:10px;padding:10px 14px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid #d9c49a;background:#fbf6ea}
#select-gacha footer button{height:52px;border:0;border-radius:6px;font:700 15px/1.2 "Noto Serif JP",serif}
#select-gacha .sg-back{background:#e6dac0;color:#4a3a28}
#select-gacha .sg-go{background:linear-gradient(180deg,#f7e6b6,#d6ab5c 60%,#a87a2e);color:#3b2508}
#select-gacha .sg-go:disabled{filter:grayscale(.7);opacity:.65}
#select-gacha .sg-ask{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(40,28,14,.62)}
#select-gacha .sg-card{width:min(100%,360px);padding:20px 16px 16px;border-radius:8px;background:#fffaf0;text-align:center}
#select-gacha .sg-card h3{margin:0 0 12px;font-size:17px}
#select-gacha .sg-five{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}
#select-gacha .sg-five img{width:100%;aspect-ratio:1/1.2;object-fit:cover;object-position:50% 12%;border-radius:4px}
#select-gacha .sg-five span{font-size:9.5px;line-height:1.3;white-space:nowrap;letter-spacing:-.08em}
#select-gacha .sg-card p{margin:12px 0;font-size:13px;line-height:1.7}
#select-gacha .sg-btns{display:grid;grid-template-columns:1fr 1fr;gap:9px}
#select-gacha .sg-btns button{height:48px;border:0;border-radius:6px;font:700 14px/1.2 "Noto Serif JP",serif}
#select-gacha .sg-hit{width:62%;border-radius:8px}`;
    document.head.appendChild(s);
  }
  function close(){ document.getElementById('select-gacha')?.remove(); }
  function sync(root){
    root.querySelectorAll('.sg-c').forEach(b => { const n = pick.indexOf(Number(b.dataset.id)), on = n >= 0; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = !on && pick.length >= NEED; const e = b.querySelector('em'); e.hidden = !on; e.textContent = on ? n + 1 : ''; });
    const go = root.querySelector('.sg-go'); go.disabled = pick.length !== NEED; go.textContent = pick.length === NEED ? 'この5体で引く' : 'あと' + (NEED - pick.length) + '体選ぶ';
  }
  const five = list => '<div class="sg-five">' + list.map(i => '<div><img src="' + esc(img(i)) + '" alt=""><span>' + esc(chara(i).name) + '</span></div>').join('') + '</div>';
  function ask(root, list, resend){
    const o = document.createElement('div'); o.className = 'sg-ask';
    o.innerHTML = '<div class="sg-card"><h3>' + (resend ? '前回の結果を確認します' : 'この5体から1体') + '</h3>' + five(list) + '<p>' + (resend ? '前回、通信が切れて結果を受け取れていません。<br>券を余分に使うことはありません。' : '各20％で、どれか1体が必ず出ます。<br>券を1枚使います。') + '</p><div class="sg-btns"><button type="button" class="sg-back">やめる</button><button type="button" class="sg-go">' + (resend ? '確認する' : '引く') + '</button></div></div>';
    o.addEventListener('click', e => {
      e.stopPropagation();
      if(e.target === o || e.target.closest('.sg-back')){ if(resend) close(); else o.remove(); return; }
      if(!e.target.closest('.sg-go')) return;
      if(dev){ const id = list[Math.floor(Math.random() * list.length)]; o.innerHTML = '<div class="sg-card"><h3>' + esc(chara(id).name) + '</h3><img class="sg-hit" src="' + esc(img(id)) + '" alt=""><p>DEVのお試しです。キャラは増えません。<br>本番は、いつもの邂逅の演出で出ます。</p><div class="sg-btns"><button type="button" class="sg-back" style="grid-column:1/-1">閉じる</button></div></div>'; return; }
      const p = resend || { ids:list.slice(), id:uuid(), user:uid() };
      try{ localStorage.setItem(KEY, JSON.stringify(p)); }catch(_){}
      if(window.startSelectGachaDraw && window.startSelectGachaDraw(p.ids, p.id)) close(); else toast('邂逅の準備中です。少し待ってからもう一度お試しください');
    });
    root.appendChild(o);
  }
  function open(opt){
    dev = !!(opt && opt.dev); style(); close(); pick = [];
    const root = document.createElement('div'); root.id = 'select-gacha'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'キャラ厳選ガチャ');
    root.innerHTML = '<header><h2>キャラ厳選ガチャ</h2><p>好きなキャラを5体選ぶと、そのうちの1体が必ず出ます</p></header><div class="sg-grid">' + ids().map(i => {
      const c = chara(i); let own = null; try{ own = window.getRepresentativeOwnedInstance?.(i) || null; }catch(_){}
      const lb = own ? Number(own.limitBreak ?? own.limit_break ?? 0) || 0 : 0, el = ELEMENT[String(c.element || c.attribute || '').toLowerCase()] || '';
      return '<button type="button" class="sg-c" data-id="' + i + '"><img loading="lazy" src="' + esc(img(i)) + '" alt=""><em hidden></em><b>' + esc(c.name) + '</b><small>' + [el, own ? (lb ? lb + '凸' : '所持') : '未所持'].filter(Boolean).join('・') + '</small></button>';
    }).join('') + '</div><footer><button type="button" class="sg-back">戻る</button><button type="button" class="sg-go" disabled></button></footer>';
    root.addEventListener('click', e => {
      if(e.target.closest('.sg-back')){ close(); return; }
      if(e.target.closest('.sg-go')){ if(pick.length === NEED) ask(root, pick); return; }
      const b = e.target.closest('.sg-c'); if(!b) return;
      const i = Number(b.dataset.id), n = pick.indexOf(i); if(n >= 0) pick.splice(n, 1); else if(pick.length < NEED) pick.push(i); sync(root);
    });
    document.body.appendChild(root); sync(root);
    const p = !dev && readPending(); if(p) ask(root, p.ids, p);
  }
  // 結果を受け取った時に呼ばれる
  function done(){ try{ localStorage.removeItem(KEY); }catch(_){} try{ window.dispatchEvent(new CustomEvent('sasaphia:growth-resources-changed')); }catch(_){} }
  window.SelectGacha = Object.freeze({ open, done });
})();
