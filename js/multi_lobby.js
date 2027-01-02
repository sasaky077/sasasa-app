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
  const BOARD = 'zeraphia-multi-board-1', VER = 2670, MAX = 3, LAST = 'zeraphia_multi_chara_v1', ROOT = 'ml-page', STAGE = 'shooting_multi_eclipse';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const now = () => Date.now(), int = (v, a, b) => Math.max(a, Math.min(b, Math.floor(Number(v)) || a));
  const MAN = ['<path d="M8 1.500a3.700 3.700 0 1 1 0 7.400 3.700 3.700 0 0 1 0-7.400zM1.300 17.500c0-5 2.700-7 6.700-7s6.700 2 6.700 7z" fill="none" stroke="#a87c31" stroke-width="1.200" stroke-linejoin="round"/>', '<path d="M8 1.500a3.700 3.700 0 1 1 0 7.400 3.700 3.700 0 0 1 0-7.400zM1.300 17.500c0-5 2.700-7 6.700-7s6.700 2 6.700 7z" fill="#b88a3c" stroke="#a87c31" stroke-width="1.200" stroke-linejoin="round"/>']; // 参加人数の人型
  const badge = r => r.ti && window.ZeraphiaTitles ? window.ZeraphiaTitles.badgeHTML(r.ti, r.tl) : ''; // 称号は共通の札
  const myName = () => String((window.userProfile && window.userProfile.display_name) || 'プレイヤー');
  const skinOf = id => { try{ const k = window.CharacterSkins, s = k.getEquippedSkinId(id); return s && s !== 'default' && k.isOwned(id, s) ? s : ''; }catch(_){ return ''; } };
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
    const C = window.ShootingCharacters, own = (C && C.getOwnedShootingInstance(Number(chara))) || {}, Z = window.ZeraphiaTitles, ti = Z ? String(Z.getEquipped() || '') : '';
    let n = 1, cs = [Number(chara)], last = 0, wait = 0; const info = () => ({ k:room, cs, v:VER, n:myName().slice(0, 10), c:Number(chara), m:n, lv:Math.max(1, Number(own.characterLevel || own.character_level) || 1), lb:Math.max(0, Math.min(4, Number(own.limitBreak ?? own.limit_break) || 0)), ti, tl:ti ? Z.getLevel(ti) : 0, sk:skinOf(Number(chara)) });
    const tell = () => { last = Date.now(); b.send('open', info()); };
    const b = board(m => { if(m.t !== 'who' || wait) return; const d = Math.max(0, 900 - (Date.now() - last)); wait = setTimeout(() => { wait = 0; tell(); }, d + Math.random() * 250); }, ok => { if(ok) tell(); });
    return { count(v, ids){ n = v; cs = ids || cs; tell(); }, renew(){ void b.renew(); }, stop(){ clearTimeout(wait); wait = 1; b.send('end', { k:room }); return new Promise(r => setTimeout(r, 120)).then(() => b.close()); } };
  }

  // ---------- 画面 ----------
  // 更新ボタンはアイテム画面と同じ部品（item-refresh-btn）、ロードの絵は共通の loading-img
  const REFRESH = '<button type="button" class="item-refresh-btn" data-refresh aria-label="募集を更新"><svg class="item-refresh-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9.5A8 8 0 0 0 5.2 7.6M4.5 14.5a8 8 0 0 0 14.3 1.9" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M20.4 3.8v6.1h-6.1M3.6 20.2v-6.1h6.1" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg><span>更新</span></button>';
  let P = null; // { root, view, b, list, timer }
  function ensureStyle(){
    if(document.getElementById('multi-lobby-style')) return;
    const st = document.createElement('style'); st.id = 'multi-lobby-style'; const R = '#' + ROOT;
    st.textContent = `
${R}{position:fixed;inset:0;z-index:2147481500;display:flex;flex-direction:column;background:#f8f3e8 url(images/bg_setting.webp) center/cover;color:#483023;font-family:"Noto Serif JP",serif;-webkit-user-select:none;user-select:none}${R} *{box-sizing:border-box}${R} [hidden]{display:none!important}${R} i{font-style:normal}${R} :is(h2,p){margin:0}
${R} button{height:46px;padding:0 14px;border:1px solid #b89350;border-radius:4px;background:#fffdf7;color:#483023;font:700 15px/1 "Noto Serif JP",serif;touch-action:manipulation;-webkit-tap-highlight-color:transparent}${R} button:active{filter:brightness(.94)}
${R} .hero{position:absolute;inset:0;background:url(images/eclipse_battle_start.webp) 50% 0/cover}${R} .hero::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,10,26,.05) 34%,rgba(18,10,26,.82) 74%,rgba(18,10,26,.92))}
${R} .hero+.ml-back{position:absolute;z-index:2;left:12px;top:calc(env(safe-area-inset-top,0px) + 12px)}
${R} .top{position:relative;margin-top:auto;padding:0 24px calc(env(safe-area-inset-bottom,0px) + 28px);color:#fff9ea;text-align:center}${R} .top .en{font:600 11px/1 Cinzel,serif;letter-spacing:.34em;color:#e9cf96}${R} .top h2{margin:9px 0 7px;font-size:36px;line-height:1.25;letter-spacing:.06em;text-shadow:0 2px 14px rgba(0,0,0,.7)}${R} .top p.tx{margin-bottom:20px;font-size:14px;line-height:1.8;color:#f0e6d2}
${R} .bt{display:flex;flex-direction:column;gap:10px;width:min(340px,100%);margin:0 auto}${R} .bt button{height:58px;font-size:18px;letter-spacing:.08em}${R} .bt .ok{border-color:#e4c37a;background:linear-gradient(180deg,#d3ae60,#b88d3d 48%,#a37a2e);color:#fffdf4;text-shadow:0 1px 1px rgba(90,62,16,.55)}
${R} .ls-page{display:contents}${R} .bg{position:absolute;inset:0;background:#f8f1e7 url(images/multi_list_bg.webp) 50% 100%/cover no-repeat}${R} .hd{position:relative;display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 0}${R} .hd h2{position:absolute;left:96px;right:96px;bottom:-5px;padding-bottom:13px;background:url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%20180%2012%22%3E%3Cg%20fill=%22none%22%20stroke=%22%23bf9550%22%20stroke-width=%22.8%22%3E%3Cpath%20d=%22M4%206h72M176%206h-72%22/%3E%3Cpath%20d=%22M76%206c4-4%208-4%2014%200%206-4%2010-4%2014%200-4%204-8%204-14%200-6%204-10%204-14%200z%22/%3E%3C/g%3E%3Cpath%20d=%22M90%20.5l1.600%203.900L95.500%206l-3.900%201.600L90%2011.500l-1.600-3.900L84.500%206l3.900-1.600z%22%20fill=%22%23bf9550%22/%3E%3Cpath%20d=%22M4%206l3-1.600L10%206%207%207.600zM170%206l3-1.600L176%206l-3%201.600z%22%20fill=%22%23bf9550%22/%3E%3C/svg%3E") 50% 100%/min(178px,100%) 12px no-repeat;font:800 25px/1.3 "Shippori Mincho B1","Noto Serif JP",serif;letter-spacing:.03em;text-align:center;white-space:nowrap;color:#40231a}
${R} .hd .item-refresh-btn{min-width:80px!important;height:35px!important;padding:0!important;border:10px solid transparent!important;border-width:0 10px!important;border-image:url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2260%22%20height=%2240%22%3E%3Cdefs%3E%3ClinearGradient%20id=%22a%22%20x2=%220%22%20y2=%221%22%3E%3Cstop%20stop-color=%22%23fffefa%22/%3E%3Cstop%20offset=%221%22%20stop-color=%22%23f6ebd7%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath%20d=%22M9%201H51L59%209V31L51%2039H9L1%2031V9Z%22%20fill=%22url(%23a)%22%20stroke=%22%23bf9550%22%20stroke-width=%221.400%22/%3E%3Cpath%20d=%22M10.500%204H49.500L56%2010.500V29.500L49.500%2036H10.500L4%2029.500V10.500Z%22%20fill=%22none%22%20stroke=%22%23dcc28e%22%20stroke-width=%22.7%22/%3E%3C/svg%3E") 12 12 fill/12px!important;background:none!important;box-shadow:none!important;color:#40231a!important;font-size:14px!important;letter-spacing:.04em!important}${R} .sb{position:relative;display:flex;align-items:center;justify-content:center;margin:24px 12px 8px;height:30px}${R} .sb::before{content:'';position:absolute;left:8px;right:8px;top:50%;height:1px;background:linear-gradient(90deg,transparent,#bf9550 12%,#bf9550 88%,transparent);opacity:.75}${R} .sb span{position:relative;width:200px;height:28.4px;background:url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%20190%2027%22%3E%3Cdefs%3E%3ClinearGradient%20id=%22a%22%20x2=%220%22%20y2=%221%22%3E%3Cstop%20stop-color=%22%23fffefa%22/%3E%3Cstop%20offset=%221%22%20stop-color=%22%23f7ecd8%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath%20d=%22M13%201H177L189%2013.500%20177%2026H13L1%2013.500Z%22%20fill=%22url(%23a)%22%20stroke=%22%23bf9550%22%20stroke-width=%221.200%22/%3E%3Cpath%20d=%22M14.500%203.800H175.500L185%2013.500%20175.500%2023.200H14.500L5%2013.500Z%22%20fill=%22none%22%20stroke=%22%23bf9550%22%20stroke-width=%22.5%22/%3E%3Cpath%20transform=%22translate(17%2013.5)%20scale(0.75)%22%20d=%22M0-7l1.800%205.200L7%200%201.800%201.800%200%207l-1.800-5.200L-7%200l5.200-1.800z%22%20fill=%22%23bf9550%22/%3E%3Cpath%20transform=%22translate(173%2013.5)%20scale(0.75)%22%20d=%22M0-7l1.800%205.200L7%200%201.800%201.800%200%207l-1.800-5.200L-7%200l5.200-1.800z%22%20fill=%22%23bf9550%22/%3E%3C/svg%3E") 50%/100% 100% no-repeat;font:700 15px/28px "Noto Serif JP",serif;text-align:center;color:#40231a}${R} .sb b{position:absolute;right:10px;top:50%;transform:translateY(-50%);padding:0 7px;background:#f9f2e8;font:700 16px/1 "Noto Serif JP",serif;color:#40231a}
${R} .ls{position:relative;flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 8px calc(env(safe-area-inset-bottom,0px) + 20px)}${R} .rw{display:flex;align-items:stretch;gap:10px;padding:3px 4px;margin-bottom:8px;border:14px solid transparent;border-width:9px 10px 10px;border-image:url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2290%22%20height=%2290%22%3E%3Cpath%20d=%22M15%202H75C76%208%2082%2014%2088%2015V75C82%2076%2076%2082%2075%2088H15C14%2082%208%2076%202%2075V15C8%2014%2014%208%2015%202Z%22%20fill=%22%23fffcf5%22%20fill-opacity=%22.93%22%20stroke=%22%23bf9550%22%20stroke-width=%222%22/%3E%3Cpath%20d=%22M18.500%206H71.500C73%2011.500%2078.500%2017%2084%2018.500V71.500C78.500%2073%2073%2078.500%2071.500%2084H18.500C17%2078.500%2011.500%2073%206%2071.500V18.500C11.500%2017%2017%2011.500%2018.500%206Z%22%20fill=%22none%22%20stroke=%22%23bf9550%22%20stroke-width=%22.8%22%20stroke-opacity=%22.8%22/%3E%3C/svg%3E") 20 fill/20px;filter:drop-shadow(0 2px 4px rgba(110,80,35,.16))}${R} .rw .ph{position:relative;flex:none;width:92px;height:98px;align-self:center}${R} .rw .ph img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 14%;clip-path:polygon(9px 0,calc(100% - 9px) 0,100% 9px,100% calc(100% - 9px),calc(100% - 9px) 100%,9px 100%,0 calc(100% - 9px),0 9px)}${R} .rw .ph::after{content:'';position:absolute;inset:-1px;border:18px solid transparent;border-image:url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2260%22%20height=%2260%22%3E%3Cg%20fill=%22none%22%20stroke=%22%23bf9550%22%3E%3Cpath%20d=%22M8%201.500H52L58.500%208V52L52%2058.500H8L1.500%2052V8Z%22%20stroke-width=%221.800%22/%3E%3Cpath%20d=%22M9.500%204.500H50.500L55.500%209.500V50.500L50.500%2055.500H9.500L4.500%2050.500V9.500Z%22%20stroke=%22%23fffaf0%22%20stroke-width=%221.600%22/%3E%3Cpath%20d=%22M5%2017C12%2016%2016%2012%2017%205M43%205C44%2012%2048%2016%2055%2017M55%2043C48%2044%2044%2048%2043%2055M17%2055C16%2048%2012%2044%205%2043%22%20stroke-width=%22.9%22/%3E%3C/g%3E%3C/svg%3E") 18/18px}${R} .rw .in{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:3px}${R} .rw .in>*{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}${R} .rw .in b{font-size:19px;line-height:1.3;color:#40231a}${R} .rw .in .zt-title-badge{align-self:flex-start;max-width:100%;margin:1px 0;overflow:visible}${R} .rw .in>span:not(.zt-title-badge){font-size:14.5px;line-height:1.4;color:#5d4322}${R} .rw .in .lv{display:flex;gap:16px;font-size:15.5px!important;color:#40231a!important}
${R} .rw .jn{flex:none;width:117px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding-left:10px;border-left:1px solid rgba(191,149,80,.4)}${R} .rw .jn em{font:600 20px/1 Cinzel,serif;letter-spacing:.04em;color:#40231a}${R} .rw .jn p{display:flex;gap:8px}${R} .rw .jn svg{width:14px;height:17px}${R} .rw button{width:106px;height:40px;margin-top:3px;padding:0;border:0 solid transparent;border-width:0 13px;border-image:url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2260%22%20height=%2240%22%3E%3Cdefs%3E%3ClinearGradient%20id=%22a%22%20x2=%220%22%20y2=%221%22%3E%3Cstop%20stop-color=%22%23c69c48%22/%3E%3Cstop%20offset=%221%22%20stop-color=%22%238c6624%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath%20d=%22M9%201H51L59%209V31L51%2039H9L1%2031V9Z%22%20fill=%22url(%23a)%22%20stroke=%22%238a6425%22%20stroke-width=%221.400%22/%3E%3Cpath%20d=%22M10.500%204H49.500L56%2010.500V29.500L49.500%2036H10.500L4%2029.500V10.500Z%22%20fill=%22none%22%20stroke=%22%23f6e2ad%22%20stroke-width=%22.7%22/%3E%3C/svg%3E") 12 12 fill/12px;background:none;color:#fffaf0;font-size:16px;letter-spacing:.02em;white-space:nowrap;text-shadow:0 1px 2px rgba(70,44,8,.6)}${R} .rw button:disabled{filter:grayscale(.9);opacity:.6;font-size:13px}@media (max-width:380px){${R} .rw{gap:8px}${R} .rw .ph{width:78px;height:92px}${R} .rw .jn{width:99px;padding-left:7px}${R} .rw button{width:91px;height:37px;font-size:14.5px}${R} .rw button:disabled{font-size:11.5px}}
${R} .no{padding:20vh 20px 0;text-align:center;font-size:15px;line-height:2;color:#5d4322}${R} .no img{display:block;margin:0 auto 14px}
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
      if(q('[data-close]')) void shut(); else if(q('[data-top]')) top(); else if(q('[data-host]')) recruit(); else if(q('[data-list]')) list(); else if(q('[data-refresh]')) refresh();
      else if(q('[data-join]')) join(q('[data-join]').dataset.join);
    });
    view === 'list' ? list() : top();
  }
  function top(){
    void stopList(); P.view = 'top';
    P.root.innerHTML = `<div class="hero"></div><button type="button" class="ml-back" data-close>戻る</button><div class="top"><p class="en">MULTI BATTLE</p><h2>エクリプス</h2><p class="tx">最大3名で挑戦可能</p><div class="bt"><button type="button" class="ok" data-host>募集する</button><button type="button" data-list>参加する</button></div></div>`;
  }
  function list(){
    P.view = 'list'; P.list.clear(); P.error = false; P.hold = 0;
P.root.innerHTML = '<div class="bg"></div><div class="hd"><button type="button" class="ml-back" data-top>戻る</button><h2>エクリプス</h2>' + REFRESH + '</div><div class="sb"><span>マルチバトル募集</span><b></b></div><div class="ls" aria-live="polite"></div>'; P.html = ''; draw();
    const ask = () => { if(P && P.b) P.b.send('who', {}); };
    void stopList().then(() => {
      if(!P || P.view !== 'list' || P.b) return;
      P.b = board(m => {
        if(!P || !/^[0-9a-f]{24}$/.test(String(m.k || ''))) return;
        if(m.t === 'end') P.list.delete(m.k); else if(m.t === 'open' && P.list.size < 60) P.list.set(m.k, { k:m.k, v:Number(m.v), n:String(m.n || '').slice(0, 10) || 'プレイヤー', c:Math.max(1, Math.min(9999, Math.floor(Number(m.c)) || 1)), cs:(Array.isArray(m.cs) ? m.cs.slice(0, MAX) : []).map(Number).filter(Number.isInteger), m:Math.max(1, Math.min(MAX, Math.floor(Number(m.m)) || 1)), lv:int(m.lv, 1, 99), lb:int(m.lb, 0, 4), ti:String(m.ti || '').slice(0, 60), tl:int(m.tl, 0, 9999), sk:/^\w{1,24}$/.test(String(m.sk || '')) ? String(m.sk) : '', at:Date.now() }); else return; draw();
      }, ok => { if(!P) return; P.error = !ok; if(ok) ask(); draw(); });
      clearInterval(P.timer); P.timer = setInterval(() => { if(!P) return; ask(); const t = Date.now(); let c = 0; P.list.forEach((r, k) => { if(t - r.at > 11000){ P.list.delete(k); c++; } }); if(c || !P.list.size) draw(); }, 3500);
    });
  }
  function draw(){
    const el = P && P.view === 'list' && P.root.querySelector('.ls'); if(!el) return;
    const h = (now() < P.hold ? [] : [...P.list.values()]).map(r => { const old = r.v !== VER, full = r.m >= MAX; return `<div class="rw"><div class="ph"><img data-zcc="${r.c}" data-sk="${r.sk}" alt=""></div><div class="in"><b>${esc(r.n)}</b>${badge(r)}<span>${esc(nameOf(r.c))}</span><span class="lv"><i>Lv.${r.lv}</i>${window.CharaCard ? window.CharaCard.gemsHTML(r.lb) : ''}</span></div><div class="jn"><em>${r.m} / ${MAX}</em><p aria-hidden="true">${[0, 1, 2].map(i => `<svg viewBox="0 0 16 19">${i < r.m ? MAN[1] : MAN[0]}</svg>`).join('')}</p><button type="button" data-join="${r.k}"${old || full ? ' disabled' : ''}>${old ? '版が違います' : full ? '満員' : '参加する'}</button></div></div>`; }).join('')
      || (P.error ? '<div class="no">つながりませんでした。<br>通信状態を確認して、更新してください</div>' : '<div class="no"><img class="loading-img" src="images/op_loading.webp" alt=""><p>募集を探しています...</p></div>');
    const ct = P.root.querySelector('.sb b'), c = now() < P.hold ? 0 : P.list.size, tx = c ? c + '件' : ''; if(ct && ct.textContent !== tx){ ct.textContent = tx; ct.hidden = !c; } if(h === P.html && el.firstChild) return; P.html = h; el.innerHTML = h; if(window.CharaCard) window.CharaCard.fillBase(el);
  }
  // 一覧を空にして、いま募集している人に聞き直す
  function refresh(){
    if(!P || P.view !== 'list' || now() < P.hold) return; P.list.clear(); P.hold = now() + 700; draw(); setTimeout(() => draw(), 720);
    if(P.error || !P.b){ P.error = false; if(P.b) void P.b.renew(); } else P.b.send('who', {});
  }
  // キャラ選びは、ほかのバトルと同じ編成画面（ShootingCoop.pick）
  async function pickChara(okText, back, done, ban){
    await shut(); let last = 0; try{ last = Number(localStorage.getItem(LAST)) || 0; }catch(_){}
    window.ShootingCoop.pick({ stageId:STAGE, last, okText, ban, onPick(id){ try{ localStorage.setItem(LAST, String(id)); }catch(_){} done(id); }, onCancel(){ open(back); } });
  }
  function recruit(){
    void pickChara('募集する', '', id => {
      const room = key(); let ad = advertise(room, id); const stop = () => { const a = ad; ad = null; return a ? a.stop() : Promise.resolve(); };
      const ok = window.openMultiBattle({ host:true, room, name:myName(), chara:id, onRoster(n, ids){ if(ad) ad.count(n, ids); }, onStart(){ void stop(); }, onReconnect(){ if(ad) ad.renew(); }, onClose(started){ void stop(); if(!started) open(); } });
      if(!ok) void stop();
    });
  }
  function join(k){
    const r = P && P.list.get(k); if(!r) return;
    void pickChara('参加する', 'list', id => window.openMultiBattle({ host:false, room:k, name:myName(), chara:id, onClose(started){ if(!started) open('list'); } }), [r.c, ...r.cs]); // build2654: 部屋の人が使っているキャラは選べない
  }
  window.MultiLobby = Object.freeze({ open:() => open() });
})();
