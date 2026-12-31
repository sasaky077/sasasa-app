// =========================================================
// ZERAPHIA build2542 — 正月特別降臨「焔羊の眠り姫」のおみくじ（券1枚で1回。景品は結晶）
// ---------------------------------------------------------
// ・券はレイドのSランク討伐報酬（1日1回。通常1枚・超レイド2枚）。付与・抽選・結晶の加算はすべてサーバー
//     get_meilin_omikuji_status()            → { ok, tickets }
//     draw_meilin_omikuji(p_request_id uuid) → { ok, grade, qty, tickets, gem }
// ・開発者モードでサーバーがまだ無い間は、端末の中だけで試せる（結晶は増えない）
// ・演出は正月イベントと共通（js/newyear_omikuji.js）
// =========================================================
(function(){
  'use strict';
  const ITEM = 'meilin_omikuji_ticket', IMG = 'images/item_meilin_omikuji.webp';
  // 表示用の確率。実際の抽選はサーバー（変える時は両方そろえる）
  const LOTS = Object.freeze([
    { grade:'tokusho',  name:'超大吉', qty:100, w:10 },
    { grade:'daikichi', name:'大吉',   qty:50,  w:20 },
    { grade:'chukichi', name:'中吉',   qty:20,  w:35 },
    { grade:'shokichi', name:'小吉',   qty:10,  w:35 }
  ]);
  const isAdmin = () => !!window.SasaphiaAdmin?.isEnabled?.();
  const st = { tickets:0, ready:false, local:false };
  let busy = false, reqId = '';
  const toast = m => { if(typeof window.showToast === 'function') window.showToast(m); else alert(m); };
  const missing = e => String(e?.code || '') === 'PGRST202' || String(e?.code || '') === '42883' || /Could not find the function|does not exist/i.test(String(e?.message || ''));
  async function call(name, args){
    const c = window.zsSupabase; if(!c || typeof c.rpc !== 'function') throw new Error('通信の準備ができていません');
    const r = await c.rpc(name, args || {}); if(r?.error) throw r.error; const d = r?.data; return typeof d === 'string' ? JSON.parse(d) : d;
  }
  async function load(){
    if(st.local) return st;
    try{ const d = await call('get_meilin_omikuji_status'); if(d && d.ok !== false){ st.tickets = Math.max(0, Number(d.tickets || 0)); st.ready = true; } }
    catch(e){ if(missing(e) && isAdmin()){ st.local = st.ready = true; st.tickets = 4; } else if(!missing(e)) console.warn('[meilin omikuji] status', e); }
    refresh(); return st;
  }
  function uuid(){ try{ return crypto.randomUUID(); }catch(_){ return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)); } }
  function localDraw(){ let r = Math.random() * 100; const x = LOTS.find(v => (r -= v.w) < 0) || LOTS[3]; st.tickets--; return { ok:true, grade:x.grade, qty:x.qty, tickets:st.tickets }; }

  async function draw(){
    if(busy) return; if(st.tickets < 1){ toast('おみくじ券がありません'); return; }
    busy = true; refresh(); window.NewYearOmikuji?.preload?.();
    try{
      let d = null; reqId = reqId || uuid(); // 通信が切れて押し直しても、同じ番号なら二重に引かない
      if(st.local) d = localDraw();
      else for(let i = 0; i < 3 && !d; i++){ try{ d = await call('draw_meilin_omikuji', { p_request_id:reqId }); }catch(e){ if(i === 2 || missing(e)) throw e; await new Promise(f => setTimeout(f, 700)); } }
      if(!d || d.ok === false){ reqId = ''; toast(d?.error === 'no_ticket' ? 'おみくじ券がありません' : 'おみくじを引けませんでした'); await load(); return; }
      reqId = ''; st.tickets = Math.max(0, Number(d.tickets ?? st.tickets - 1));
      if(window.userProfile && Number.isFinite(Number(d.gem)) && d.gem != null) window.userProfile.gem = Number(d.gem);
      const done = () => { try{ window.updateMainUI?.(); window.updateSummonGemUI?.(); }catch(_){} try{ void window.loadInventoryFromSupabase?.(String(localStorage.getItem('zukan_user_id') || '')); }catch(_){} refresh(); };
      const x = LOTS.find(v => v.grade === d.grade) || LOTS[3];
      if(window.NewYearOmikuji) window.NewYearOmikuji.play([{ grade:x.grade, item_id:'gem', item_name:'結晶', qty:Number(d.qty || x.qty) }], { plain:true, names:{ gem:'結晶' }, grades:Object.fromEntries(LOTS.map(v => [v.grade, v.name])), icon:() => 'images/icon_gem.webp', note:st.local ? 'お試し：結晶は増えません' : '', onDone:done });
      else { toast(x.name + '！ 結晶 ×' + (d.qty || x.qty)); done(); }
    }catch(e){ console.warn('[meilin omikuji] draw', e); toast('通信できませんでした。もう一度押してください'); }
    finally{ busy = false; refresh(); }
  }

  function style(){
    if(document.getElementById('meilin-omikuji-style')) return; const s = document.createElement('style'); s.id = 'meilin-omikuji-style';
    s.textContent = `
      #meilin-omikuji{position:fixed;inset:0;z-index:9700;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(30,12,24,.72);font-family:"Noto Serif JP",serif}
      #meilin-omikuji .mo-card{position:relative;width:min(100%,340px);max-height:calc(100dvh - 40px);overflow:auto;padding:22px 20px 18px;border-radius:8px;background:#fff8ee;color:#3c1a16;text-align:center;box-shadow:0 14px 50px rgba(0,0,0,.45)}
      #meilin-omikuji .mo-card>img{display:block;width:104px;height:104px;margin:0 auto 6px;object-fit:contain}
      #meilin-omikuji h3{margin:0 0 4px;font-size:20px;line-height:1.35}
      #meilin-omikuji .mo-have{margin:0 0 14px;font-size:14px}
      #meilin-omikuji .mo-have b{font-size:22px;color:#a3202a;margin:0 2px}
      #meilin-omikuji table{width:100%;border-collapse:collapse;margin:0 0 14px;font-size:14px}
      #meilin-omikuji td{padding:7px 4px;border-top:1px solid rgba(150,70,50,.22);text-align:left}
      #meilin-omikuji tr:last-child td{border-bottom:1px solid rgba(150,70,50,.22)}
      #meilin-omikuji td:nth-child(2){text-align:right}#meilin-omikuji td:last-child{width:56px;text-align:right;color:#7a4a40}
      #meilin-omikuji .mo-note{margin:0 0 14px;font-size:12px;line-height:1.6;color:#7a4a40}
      #meilin-omikuji button{display:block;width:100%;border:0;font:700 16px/1 "Noto Serif JP",serif;cursor:pointer}
      #meilin-omikuji .mo-draw{height:50px;border-radius:6px;background:linear-gradient(180deg,#c8333c,#8f1a26);color:#fff;letter-spacing:.08em}
      #meilin-omikuji .mo-draw:disabled{background:#c9b9ae;color:#fff}
      #meilin-omikuji .mo-close{height:44px;margin-top:4px;background:none;color:#7a4a40;font-size:14px}
      html body #daily-raid-root .meilin-omi{display:flex!important;align-items:center;gap:10px;width:100%;margin:0 0 8px!important;padding:8px 12px 8px 8px!important;border:1px solid #d9a25a!important;border-radius:4px!important;background:linear-gradient(180deg,#fffaf2,#ffeede)!important;color:#5a1c1e!important;text-align:left;font-family:"Noto Serif JP",serif;cursor:pointer;box-shadow:0 2px 10px rgba(90,30,30,.14)!important}
      html body #daily-raid-root .meilin-omi[hidden]{display:none!important}
      html body #daily-raid-root .meilin-omi img{width:50px;height:50px;object-fit:contain;flex:none}
      html body #daily-raid-root .meilin-omi span{flex:1;min-width:0;font-size:14px;font-weight:700;line-height:1.4;color:#5a1c1e!important;-webkit-text-fill-color:#5a1c1e!important}
      html body #daily-raid-root .meilin-omi small{display:block;font-size:11.5px;font-weight:500;color:#7a4038!important;-webkit-text-fill-color:#7a4038!important}
      html body #daily-raid-root .meilin-omi b{flex:none;font-size:15px;color:#a3202a!important;-webkit-text-fill-color:#a3202a!important}
    `;
    document.head.appendChild(s);
  }
  function html(){
    return '<div class="mo-card" role="dialog" aria-modal="true" aria-label="焔羊のおみくじ"><img src="' + IMG + '" alt=""><h3>焔羊のおみくじ</h3><p class="mo-have">おみくじ券 <b>' + st.tickets + '</b>枚</p>' +
      '<table>' + LOTS.map(x => '<tr><td>' + x.name + '</td><td>結晶 ×' + x.qty + '</td><td>' + x.w + '%</td></tr>').join('') + '</table>' +
      '<p class="mo-note">券は正月特別降臨のS討伐で1枚（超レイドは2枚）</p>' +
      '<button type="button" class="mo-draw"' + (busy || st.tickets < 1 ? ' disabled' : '') + '>' + (st.tickets < 1 ? '券がありません' : '1枚使って引く') + '</button><button type="button" class="mo-close">閉じる</button></div>';
  }
  function open(){
    style(); close(); const r = document.createElement('div'); r.id = 'meilin-omikuji'; r.innerHTML = html(); document.body.appendChild(r);
    r.addEventListener('click', e => { if(e.target === r || e.target.closest('.mo-close')) close(); else if(e.target.closest('.mo-draw')) void draw(); });
    void load();
  }
  function close(){ document.getElementById('meilin-omikuji')?.remove(); }
  function refresh(){ const r = document.getElementById('meilin-omikuji'); if(r) r.innerHTML = html(); paint(); }
  // レイドのロビー（レイド情報ページ）の入口。特別レイドの間と、券が残っている間だけ出す
  let isMeilin = false;
  function paint(){
    const b = document.querySelector('#daily-raid-root .meilin-omi'); if(!b) return;
    b.hidden = !(isMeilin || st.tickets > 0); b.querySelector('b').textContent = st.tickets > 0 ? st.tickets + '枚' : '確率';
  }
  function mount(root, bossKey){
    const page = root?.querySelector('.daily-raid-info-page'); if(!page) return; style(); isMeilin = bossKey === 'meilin';
    let b = page.querySelector('.meilin-omi');
    if(!b){ b = document.createElement('button'); b.type = 'button'; b.className = 'meilin-omi'; b.innerHTML = '<img src="' + IMG + '" alt=""><span>焔羊のおみくじ<small>S討伐で券1枚（超は2枚）。結晶が最大100個</small></span><b></b>'; b.addEventListener('click', open); }
    if(page.firstChild !== b) page.insertBefore(b, page.firstChild);
    paint(); if(!st.ready || !st.local) void load();
  }
  window.MeilinOmikuji = Object.freeze({ ITEM, IMG, open, close, mount, load, count:() => st.tickets });
})();
