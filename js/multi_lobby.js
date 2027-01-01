/* =========================================================
   build2605: 巡行「マルチプレイ」の入口と、募集の一覧
   ・巡行 → マルチプレイ → エクリプス → 「募集する」か「参加する」を選ぶ
     募集する：キャラを選ぶ → 部屋で待つ（2人以上そろうと「バトル開始」が押せる。3人まで）
     参加する：募集している人の一覧 → 選ぶ → キャラを選ぶ → 部屋に入る
   ・一覧は Supabase Realtime の共通の部屋（BOARD）で、その場で聞いて集める。サーバーに記録は残さない
     見る側が who を送り、募集中の端末が open で答える。答えが止まった部屋（アプリを閉じた等）は一覧から消える
   ・フレンド画面の「一緒に戦う」と招待の通知（build2599）はやめた
   待機の部屋と戦闘は js/coop_battle.js（openMultiBattle）
   ========================================================= */
(function(){
  'use strict';
  const BOARD = 'zeraphia-multi-board-1', VER = 2605, MAX = 3, LAST = 'zeraphia_multi_chara_v1', ROOT = 'ml-page';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const myName = () => String((window.userProfile && window.userProfile.display_name) || 'プレイヤー');
  const nameOf = id => ((window.CHARACTERS || []).find(c => c && Number(c.id) === Number(id)) || {}).name || '';
  const key = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

  // ---------- 共通の部屋 ----------
  function board(onMsg, onState){
    const sb = window.zsSupabase; let ch = null, ready = false, dead = false, no = 0;
    function open(){
      if(dead || !sb || typeof sb.channel !== 'function'){ if(onState) onState(false); return; } const mine = ++no; ready = false;
      ch = sb.channel(BOARD, { config:{ broadcast:{ self:false, ack:false } } });
      ch.on('broadcast', { event:'b' }, e => { if(!dead && e && e.payload) onMsg(e.payload); }).subscribe(s => { if(dead || mine !== no) return; if(s === 'SUBSCRIBED'){ ready = true; if(onState) onState(true); } else if(s === 'CHANNEL_ERROR' || s === 'TIMED_OUT'){ ready = false; if(onState) onState(false); } });
    }
    open();
    return {
      send(t, d){ if(ready && !dead) try{ void ch.send({ type:'broadcast', event:'b', payload:{ t, ...d } }); }catch(_){} },
      async renew(){ const old = ch; no++; ready = false; try{ await Promise.race([sb.removeChannel(old), new Promise(r => setTimeout(r, 400))]); }catch(_){} open(); },
      async close(){ if(dead) return; dead = true; try{ await Promise.race([sb.removeChannel(ch), new Promise(r => setTimeout(r, 400))]); }catch(_){} }
    };
  }
  // 募集中であることを、聞かれた時と人数が変わった時に知らせる
  function advertise(room, chara){
    let n = 1, last = 0, wait = 0; const info = () => ({ k:room, v:VER, n:myName().slice(0, 10), c:Number(chara), m:n });
    const tell = () => { last = Date.now(); b.send('open', info()); };
    const b = board(m => { if(m.t !== 'who' || wait) return; const d = Math.max(0, 900 - (Date.now() - last)); wait = setTimeout(() => { wait = 0; tell(); }, d + Math.random() * 250); }, ok => { if(ok) tell(); });
    return { count(v){ n = v; tell(); }, renew(){ void b.renew(); }, stop(){ clearTimeout(wait); wait = 1; b.send('end', { k:room }); return new Promise(r => setTimeout(r, 120)).then(() => b.close()); } };
  }

  // ---------- 画面 ----------
  let P = null; // { root, view, b, list, timer }
  function ensureStyle(){
    if(document.getElementById('multi-lobby-style')) return;
    const st = document.createElement('style'); st.id = 'multi-lobby-style'; const R = '#' + ROOT;
    st.textContent = `
${R}{position:fixed;inset:0;z-index:2147481500;display:flex;flex-direction:column;background:#f8f3e8 url(images/bg_setting.webp) center/cover;color:#483023;font-family:"Noto Serif JP",serif;-webkit-user-select:none;user-select:none}${R} *{box-sizing:border-box}${R} :is(h2,p){margin:0}
${R} button{height:46px;padding:0 14px;border:1px solid #b89350;border-radius:4px;background:#fffdf7;color:#483023;font:700 15px/1 "Noto Serif JP",serif;touch-action:manipulation;-webkit-tap-highlight-color:transparent}${R} button:active{filter:brightness(.94)}
${R} .hero{position:absolute;inset:0;background:url(images/eclipse_battle_start.webp) 50% 0/cover}${R} .hero::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,10,26,.05) 34%,rgba(18,10,26,.82) 74%,rgba(18,10,26,.92))}
${R} .back{position:absolute;z-index:2;left:12px;top:calc(env(safe-area-inset-top,0px) + 12px);height:40px;font-size:14px}
${R} .top{position:relative;margin-top:auto;padding:0 24px calc(env(safe-area-inset-bottom,0px) + 28px);color:#fff9ea;text-align:center}${R} .top .en{font:600 11px/1 Cinzel,serif;letter-spacing:.34em;color:#e9cf96}${R} .top h2{margin:9px 0 7px;font-size:36px;line-height:1.25;letter-spacing:.06em;text-shadow:0 2px 14px rgba(0,0,0,.7)}${R} .top p.tx{margin-bottom:20px;font-size:14px;line-height:1.8;color:#f0e6d2}
${R} .bt{display:flex;flex-direction:column;gap:10px;width:min(340px,100%);margin:0 auto}${R} .bt button{height:58px;font-size:18px;letter-spacing:.08em}${R} .bt .ok{border-color:#e4c37a;background:linear-gradient(180deg,#d3ae60,#b88d3d 48%,#a37a2e);color:#fffdf4;text-shadow:0 1px 1px rgba(90,62,16,.55)}
${R} .hd{display:flex;align-items:center;gap:12px;padding:calc(env(safe-area-inset-top,0px) + 12px) 12px 10px}${R} .hd button{height:40px;font-size:14px}${R} .hd h2{font-size:18px}
${R} .ls{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 14px calc(env(safe-area-inset-bottom,0px) + 20px)}
${R} .rw{display:flex;align-items:center;gap:12px;margin-bottom:10px;padding:10px;border:1px solid #c4a062;border-radius:6px;background:rgba(255,253,247,.88)}${R} .rw>img{flex:none;width:66px;height:66px;border:1px solid #b89350;border-radius:4px;object-fit:cover;object-position:50% 16%}${R} .rw>div{flex:1;min-width:0}${R} .rw b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:17px;line-height:1.4}${R} .rw span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:1.5;color:#6d4f2a}${R} .rw em{font:700 15px/1 Cinzel,serif;color:#8d6420}${R} .rw button{flex:none;border-color:#8d6a2c;background:#8f6b2c;color:#fffdf4}${R} .rw button:disabled{filter:grayscale(1);opacity:.5}
${R} .no{padding:22vh 20px 0;text-align:center;font-size:15px;line-height:2;color:#5d4322}${R} .no button{display:block;margin:18px auto 0;padding:0 26px}
#screen-ninmu.junkou-rebuilt[data-junkou-cat="multi"] .junkou-panel-column{overflow-y:auto!important;overflow-x:hidden!important}`;
    document.head.appendChild(st);
  }
  function stopList(){ if(!P) return Promise.resolve(); clearInterval(P.timer); const b = P.b; P.b = null; return b ? b.close() : Promise.resolve(); }
  function shut(){ const r = stopList(); document.removeEventListener('visibilitychange', onVisible); if(P){ P.root.remove(); P = null; } return r; }
  function onVisible(){ if(P && P.b && !document.hidden){ P.list.clear(); setTimeout(() => P && P.b && P.b.renew(), 500); } }

  function open(view){
    if(window.__zsBattleRunning || document.getElementById('coop-root')) return; ensureStyle(); void shut();
    const root = document.createElement('div'); root.id = ROOT; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'マルチプレイ エクリプス'); document.body.appendChild(root);
    P = { root, list:new Map(), b:null, timer:0 }; document.addEventListener('visibilitychange', onVisible);
    root.addEventListener('click', e => {
      const q = s => e.target.closest(s);
      if(q('[data-close]')) void shut(); else if(q('[data-top]')) top(); else if(q('[data-host]')) recruit(); else if(q('[data-list]')) list();
      else if(q('[data-join]')) join(q('[data-join]').dataset.join);
    });
    view === 'list' ? list() : top();
  }
  function top(){
    void stopList(); P.view = 'top';
    P.root.innerHTML = `<div class="hero"></div><button type="button" class="back" data-close>〈 戻る</button><div class="top"><p class="en">MULTI BATTLE</p><h2>エクリプス</h2><p class="tx">2〜3人で、同じ戦場に立つ</p><div class="bt"><button type="button" class="ok" data-host>募集する</button><button type="button" data-list>参加する</button></div></div>`;
  }
  function list(){
    P.view = 'list'; P.list.clear(); P.error = false; P.at = Date.now();
    P.root.innerHTML = '<div class="hd"><button type="button" data-top>〈 戻る</button><h2>募集している人</h2></div><div class="ls" aria-live="polite"></div>'; draw();
    const ask = () => { if(P && P.b) P.b.send('who', {}); };
    void stopList().then(() => {
      if(!P || P.view !== 'list' || P.b) return;
      P.b = board(m => {
        if(!P || !/^[0-9a-f]{24}$/.test(String(m.k || ''))) return;
        if(m.t === 'end') P.list.delete(m.k); else if(m.t === 'open' && P.list.size < 60) P.list.set(m.k, { k:m.k, v:Number(m.v), n:String(m.n || '').slice(0, 10) || 'プレイヤー', c:Math.max(1, Math.min(9999, Math.floor(Number(m.c)) || 1)), m:Math.max(1, Math.min(MAX, Math.floor(Number(m.m)) || 1)), at:Date.now() }); else return; draw();
      }, ok => { if(!P) return; P.error = !ok; if(ok) ask(); draw(); });
      clearInterval(P.timer); P.timer = setInterval(() => { if(!P) return; ask(); const t = Date.now(); let c = 0; P.list.forEach((r, k) => { if(t - r.at > 11000){ P.list.delete(k); c++; } }); if(c || !P.list.size) draw(); }, 3500);
    });
  }
  function draw(){
    const el = P && P.view === 'list' && P.root.querySelector('.ls'); if(!el) return;
    const h = [...P.list.values()].map(r => { const old = r.v !== VER, full = r.m >= MAX; return `<div class="rw"><img data-zcc="${r.c}" alt=""><div><b>${esc(r.n)}</b><span>${esc(nameOf(r.c))}</span><em>${r.m} / ${MAX}</em></div><button type="button" data-join="${r.k}"${old || full ? ' disabled' : ''}>${old ? '版が違います' : full ? '満員' : '参加する'}</button></div>`; }).join('')
      || `<div class="no">${P.error ? 'つながりませんでした。<br>通信状態を確認してください' : Date.now() - P.at < 2500 ? '探しています' : 'いま募集している人はいません<button type="button" data-host>自分で募集する</button>'}</div>`;
    if(h === P.html && el.firstChild) return; P.html = h; el.innerHTML = h; if(window.CharaCard) window.CharaCard.fillBase(el);
    if(!P.list.size && !P.error) setTimeout(() => draw(), 2600);
  }
  function pickChara(title, okText, done){
    let last = 0; try{ last = Number(localStorage.getItem(LAST)) || 0; }catch(_){}
    window.HomeCharaPicker.pickFor({ title, okText, current:last, onPick:id => { try{ localStorage.setItem(LAST, String(id)); }catch(_){} done(id); } });
  }
  function recruit(){
    pickChara('エクリプスに挑むキャラを選ぶ', 'で募集する', async id => {
      await shut(); const room = key(); let ad = advertise(room, id); const stop = () => { const a = ad; ad = null; return a ? a.stop() : Promise.resolve(); };
      const ok = window.openMultiBattle({ host:true, room, name:myName(), chara:id, onRoster(n){ if(ad) ad.count(n); }, onStart(){ void stop(); }, onReconnect(){ if(ad) ad.renew(); }, onClose(started){ void stop(); if(!started) open(); } });
      if(!ok) void stop();
    });
  }
  function join(k){
    const r = P && P.list.get(k); if(!r) return;
    pickChara(r.n + 'と戦うキャラを選ぶ', 'で参加する', async id => { await shut(); window.openMultiBattle({ host:false, room:k, name:myName(), chara:id, onClose(started){ if(!started) open('list'); } }); });
  }
  window.MultiLobby = Object.freeze({ open:() => open() });
})();
