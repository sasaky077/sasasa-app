/* =========================================================
   build2599: マルチバトルの招待（アプリの中だけで完結。リンクも番号もいらない）
   ・フレンド一覧のカード「一緒に戦う」→ 使うキャラを選ぶ → 招待を送って、部屋で待つ
   ・誘われた人：ゲームを開いた時と、開いている間は12秒ごとに確認して、どの画面でも「○○が待っています」を出す
     （戦闘中は出さない。終わってから出る）
   ・サーバー：create_multi_invite / get_my_multi_invites / respond_multi_invite / get_my_multi_room
     まだ無い間は、画面に何も出さない
   戦闘そのものは js/multi_test.js（openMultiBattle）
   ========================================================= */
(function(){
  'use strict';
  const EVERY = 12000, LAST = 'zeraphia_multi_chara_v1';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const say = t => { if(typeof window.showToast === 'function') window.showToast(t); };
  const charaOf = id => (window.CHARACTERS || []).find(c => c && Number(c.id) === Number(id)) || null;
  const myName = () => String((window.userProfile && window.userProfile.display_name) || 'プレイヤー');
  const snoozed = new Set();
  let ready = false, missing = false, busy = false, asking = false, timer = 0;

  async function rpc(name, args){
    const sb = window.zsSupabase; if(!sb || typeof sb.rpc !== 'function') throw new Error('no client');
    const res = await sb.rpc(name, args);
    if(res && res.error) throw res.error;
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }
  function ensureStyle(){
    if(document.getElementById('multi-lobby-style')) return;
    const st = document.createElement('style'); st.id = 'multi-lobby-style';
    st.textContent = `
#screen-friend .ml-go{grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:10px;box-sizing:border-box;width:100%;height:42px;margin:9px 0 0;padding:0;border:1px solid #8d6a2c;border-radius:21px!important;background:linear-gradient(180deg,#d3ae60 0,#b88d3d 48%,#a37a2e 100%);box-shadow:inset 0 0 0 2px rgba(255,241,201,.5),0 2px 6px rgba(110,78,26,.25);color:#fffdf4;font:700 15px/1 "Noto Serif JP",serif;letter-spacing:.1em;text-shadow:0 1px 1px rgba(90,62,16,.55);touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#screen-friend .ml-go:active{filter:brightness(.94)}#screen-friend .ml-go i{font-style:normal;font-size:13px;color:#fff3cc}
#ml-pop{position:fixed;inset:0;z-index:2147482400;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(30,22,12,.55);animation:mlIn .25s ease-out both}
#ml-pop section{box-sizing:border-box;width:min(330px,100%);padding:24px 20px 18px;border:1px solid #b89350;border-radius:6px;background:#f8f3e8 url(images/bg_setting.webp) center/cover;color:#483023;text-align:center;box-shadow:0 14px 34px rgba(40,26,8,.45)}
#ml-pop .en{margin:0;font:600 10px/1 Cinzel,serif;letter-spacing:.34em;color:#8c6a2f}
#ml-pop .face{width:132px;margin:14px auto 12px;padding:4px;border:1px solid #b89350;border-radius:5px;background:rgba(255,253,247,.7);box-shadow:0 0 22px rgba(214,170,70,.45)}
#ml-pop .face img{display:block;width:100%;aspect-ratio:1;object-fit:cover;object-position:50% 16%;border-radius:2px}
#ml-pop h3{margin:0;font:700 19px/1.55 "Noto Serif JP",serif}#ml-pop h3 b{font-size:22px}
#ml-pop p{margin:6px 0 18px;font:500 13px/1.7 "Noto Serif JP",serif;color:#5d4322}
#ml-pop .bt{display:flex;gap:8px}#ml-pop .bt button{flex:1;padding:0}#ml-pop .bt .ok{flex:1.4}
@keyframes mlIn{from{opacity:0}to{opacity:1}}`;
    document.head.appendChild(st);
  }

  // ---------- 誘う ----------
  function decorateCard(card, userId, name){
    if(!ready || !card || card.querySelector('.ml-go')) return;
    ensureStyle();
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ml-go'; b.innerHTML = '<i aria-hidden="true">✦</i>一緒に戦う<i aria-hidden="true">✦</i>';
    b.addEventListener('click', e => { e.stopPropagation(); invite(String(userId), String(name || 'フレンド')); });
    card.appendChild(b);
  }
  function decorateAll(){ document.querySelectorAll('#friend-list [data-activity-user]').forEach(c => decorateCard(c, c.dataset.activityUser, (c.querySelector('.friend-card-name') || {}).title)); }
  function pickChara(title, okText, done){
    let last = 0; try{ last = Number(localStorage.getItem(LAST)) || 0; }catch(_){}
    window.HomeCharaPicker.pickFor({ title, okText, current:last, onPick:id => { try{ localStorage.setItem(LAST, String(id)); }catch(_){} done(id); } });
  }
  function invite(userId, name){
    if(busy) return;
    pickChara(name + 'と戦うキャラを選ぶ', 'で誘う', async id => {
      busy = true; let d = null;
      try{ d = await rpc('create_multi_invite', { p_friend_user_id:userId }); }catch(err){ console.warn('[multi] invite', err && (err.message || err)); }
      busy = false;
      if(!d || d.ok !== true){ say((d && d.message) || '誘えませんでした。通信状態を確認してください'); return; }
      let poll = 0, joined = false;
      const stop = close => { clearInterval(poll); if(close) rpc('get_my_multi_room', { p_invite_id:d.invite_id, p_close:true }).catch(() => {}); };
      const room = window.openMultiBattle({ host:true, room:d.room_key, name:myName(), chara:id, wait:name + 'を待っています',
        note:'ゲームを開いていれば、すぐに知らせが届きます。<br>いない時は、LINEで呼んでみましょう。', line:'ゼラフィア開いて！ マルチで待ってるよ',
        onPeer(){ joined = true; clearInterval(poll); }, onClose(){ stop(true); } });
      poll = setInterval(async () => {
        if(joined) return;
        try{
          const r = await rpc('get_my_multi_room', { p_invite_id:d.invite_id, p_close:false });
          if(joined || !r) return;
          if(r.status === 'accepted') room.status(name + 'が来ます！');
          else if(r.status === 'declined'){ room.status(name + 'は、いまは難しいみたいです'); stop(false); }
          else if(r.status === 'expired' || r.status === 'closed'){ room.status('時間が過ぎました。もう一度誘ってください'); stop(false); }
        }catch(_){}
      }, 3500);
    });
  }

  // ---------- 誘われる ----------
  const blocked = () => document.hidden || window.__zsBattleRunning || document.getElementById('multi-test-root') || document.getElementById('ml-pop') || document.getElementById('home-chara-picker') || asking;
  async function check(){
    if(missing || busy || blocked() || !window.zsSupabase || window._profileLoadState !== 'ready') return;
    try{
      const list = await rpc('get_my_multi_invites');
      if(!Array.isArray(list)) return;
      if(!ready){ ready = true; decorateAll(); }
      const v = list.find(x => x && !snoozed.has(x.invite_id));
      const shown = document.getElementById('ml-pop');
      if(v && !shown && !blocked()) pop(v);
    }catch(err){ if(err && (err.code === 'PGRST202' || err.code === '42883')) missing = true; }
  }
  function pop(v){
    ensureStyle();
    const el = document.createElement('div'); el.id = 'ml-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'マルチバトルの招待');
    el.innerHTML = `<section><p class="en">INVITATION</p><div class="face"><img data-zcc="${Number(v.host_char_id) || 1}" alt=""></div><h3><b>${esc(v.host_name || 'フレンド')}</b>が<br>待っています</h3><p>マルチバトル、一緒に戦おう！</p>
      <div class="bt"><button type="button" class="zcc-btn" data-no>いまは無理</button><button type="button" class="zcc-btn ok" data-yes>参加する</button></div></section>`;
    const left = Date.parse(v.expires_at) - Date.now(), dead = setTimeout(() => el.remove(), left > 0 ? Math.min(left, 600000) : 600000);
    el.addEventListener('click', e => {
      if(e.target.closest('[data-no]')){ clearTimeout(dead); el.remove(); snoozed.add(v.invite_id); rpc('respond_multi_invite', { p_invite_id:v.invite_id, p_accept:false }).catch(() => {}); }
      else if(e.target.closest('[data-yes]')){
        clearTimeout(dead); el.remove(); snoozed.add(v.invite_id);
        pickChara((v.host_name || 'フレンド') + 'と戦うキャラを選ぶ', 'で参加する', async id => {
          asking = true; let d = null;
          try{ d = await rpc('respond_multi_invite', { p_invite_id:v.invite_id, p_accept:true }); }catch(err){ console.warn('[multi] accept', err && (err.message || err)); }
          asking = false;
          if(!d || d.ok !== true){ say((d && d.message) || '参加できませんでした。通信状態を確認してください'); return; }
          window.openMultiBattle({ host:false, room:d.room_key, name:myName(), chara:id, wait:(d.host_name || v.host_name || 'フレンド') + 'の部屋に入っています', note:'つながるまで、このまま待ってください' });
        });
      }
    });
    document.body.appendChild(el);
    if(window.CharaCard) window.CharaCard.fillBase(el);
  }
  window.MultiLobby = Object.freeze({ decorateCard, decorateAll, check, ready:() => ready });
  function start(){ setTimeout(check, 2500); timer = setInterval(check, EVERY); document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(check, 600); }); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once:true }); else start();
})();
