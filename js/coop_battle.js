/* =========================================================
   build2605: みんなで遊ぶ（2〜3人。ソロの戦闘をそのまま全員の端末で動かす）
   ・戦闘は js/shooting_core.js のもの。キャラ・射撃・ULT・衣装・属性・サブ・BGM・HUDはソロと同じ
   ・募集した人（host＝1番）の画面がボスと弾の基準。全員へ「ボスの位置とHP」「撃たれた弾」を送る
   ・消えた弾はお互いに伝える。だから、前に出て当たれば後ろの人には届かず、弾を消すULTは仲間の画面の弾も消す
   ・与えたダメージは「自分の合計」を送り続け、hostがボスのHPに足す
   ・仲間のULT・攻撃も、自分の画面でソロと同じ処理で動く（core の asPeer。仲間の番号 1〜3 を渡す）
   ・みんなで遊ぶ時だけあるもの：拘束（触れて解く）、戦闘不能（触れて起こす）
   ・画面では答えを教えない。起きたことだけを短く出す（ゆうこす方針：攻略はプレイヤーに委ねる）
     理想の遊び方（手元のメモ）：巨大な手は、指先のすき間を抜けて外へ。拘束された仲間が間にいたら、触れて解くか、ボスを止める／拘束の玉は、動きの速い人・HPの多い人が先に受ける／拘束された人の前に立って弾を受ける／
       1人がボスを止めている間にほかの人が撃つ／弾を消すULTは、仲間が拘束された時まで取っておく
   ・スコア＝与えたダメージ×100。勝った時は、タイム・ダウンの少なさ・最大コンボ・救助の回数を足す（bonus）。ランクは全員の合計で決まる（rankOf）
   ・通信：Supabase Realtime（サーバー経由）で出会い、WebRTC（端末同士の直通）が開けばそちらを使う。直通は全員どうしで張る
   window.openMultiBattle({ host, room, name, chara, onRoster, onStart, onReconnect, onClose })  … js/multi_lobby.js から
   ========================================================= */
(function(){
  'use strict';
  const VER = 2617, MAX = 3, ROOT = 'coop-root', POS_MS = 66, REVIVE_MS = 1700, FREE_MS = 420, BIND_MS = 7000, HP3 = 1.4;
  const BOSSES = [{ id:'shooting_multi_eclipse', n:'エクリプス', img:'images/multi_eclipse.webp' }];
  const SIGNS = { thx:'ありがと！', sorry:'ごめん！', nice:'ナイス！', dm:'ドンマイ！', l:'左やる！', r:'右やる！', two:'一緒に！', h:'助けて！' };
  const COLOR = { fire:'#ff7a52', aqua:'#63c2ff', wood:'#74dc93', light:'#ffe189', dark:'#b995ff', neutral:'#e9e6f5' };
  const SELF = new Set(['wolf_berserk', 'speed_storm', 'aina_stealth', 'nina_output_max', 'align_sync']), STOP = new Set(['arno_thousand_slash', 'painter_palette', 'nightshade_barrage', 'chihaya_ink']);
  const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const now = () => performance.now(), K = () => window.ShootingCoop;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
  const rd = (v, k) => Math.round(v * k) / k, pic = (v, d) => /^images\/[\w./-]+(\?v=[\w-]+)?$/.test(String(v || '')) ? String(v) : d;
  let S = null; // 1回の部屋の状態
  const all = () => [...S.peers.values()], live = () => all().filter(p => !p.left);
  const bySlot = n => all().find(p => p.slot === n) || null;
  const fine = (p, n) => !p.left && !p.down && !(p.bound > n) && n - p.seen < 3000; // 動ける仲間

  // ---------- 通信 ----------
  const wire = (type, d) => ({ f:S.id, t:type, s:++S.seq, d:d || {} });
  function viaServer(m){ if(S && S.ch && S.joined){ try{ void S.ch.send({ type:'broadcast', event:'m', payload:m }); }catch(_){} } }
  const opened = p => p.fast && p.fast.readyState === 'open' && p.safe && p.safe.readyState === 'open';
  // 直通が開いている人へは直通で、残りの人がいればサーバー経由でも送る（直通で届いた人は no に入れて、二重に受け取らせない）
  function send(type, d, fast){
    const m = wire(type, d), text = JSON.stringify(m), done = []; let rest = 0;
    live().forEach(p => { if(opened(p)){ try{ (fast ? p.fast : p.safe).send(text); done.push(p.id); return; }catch(_){} } rest++; });
    if(rest){ if(done.length) m.no = done; viaServer(m); }
  }
  function sendTo(p, type, d){ const m = wire(type, d); m.to = p.id || p; viaServer(m); }
  const card = () => ({ v:VER, name:S.name, c:S.card });
  function cardOf(d){ const c = d.c || {}; return { name:String(d.name || '仲間').slice(0, 10), c:{ id:num(c.id, 1, 9999, 1), n:String(c.n || '').slice(0, 20), lv:num(c.lv, 1, 99, 1), el:COLOR[c.el] ? c.el : 'neutral', img:pic(c.img, 'images/chara_01_battle_back.webp'), cut:pic(c.cut, 'images/chara_01_cutin.webp'), ult:String(c.ult || 'ULT').slice(0, 40), type:String(c.type || 'parallel'), lb:num(c.lb, 0, 4, 0) } }; }
  function addPeer(id, slot, d){
    const o = cardOf(d), P = { id, slot, name:o.name, c:o.c, seen:now(), x:.5, y:.8, buf:[], hp:1, ug:0, rtt:{ direct:[], server:[] }, ice:[], tries:0, tryAt:0 };
    P.ghost = K().ghost(P.c.id, P.c.lb); P.pic = new Image(); P.pic.src = P.c.img; new Image().src = P.c.cut; S.peers.set(id, P); return P;
  }
  function dropPeer(P){ try{ P.pc && P.pc.close(); }catch(_){} S.peers.delete(P.id); }

  // ---------- 待機：名簿は募集した人が持つ ----------
  const roster = () => ({ l:[[S.id, S.slot, S.name, S.card], ...live().map(p => [p.id, p.slot, p.name, p.c])], g:S.g || '' });
  function changed(){ viaServer(wire('room', roster())); room(); if(S.opts.onRoster) S.opts.onRoster(live().length + 1); }
  function hostHello(m, P){
    const d = m.d || {};
    if(d.v !== VER){ sendTo(m.f, 'no', { w:'ver' }); return; }
    if(P && !P.left){ sendTo(P, 'room', roster()); return; }
    if(S.g){ sendTo(m.f, 'no', { w:'go' }); return; }
    if(live().length >= MAX - 1){ sendTo(m.f, 'no', { w:'full' }); return; }
    const used = live().map(p => p.slot); let n = 2; while(used.includes(n)) n++; addPeer(m.f, n, d); changed();
  }
  function onRoom(m){
    const d = m.d || {}, l = Array.isArray(d.l) ? d.l.slice(0, MAX) : []; if(S.hostId && m.f !== S.hostId) return; const mine = l.find(x => x && x[0] === S.id);
    if(!mine || S.g) return; S.hostId = m.f; S.slot = num(mine[1], 2, MAX, 2); S.seenHost = now();
    const ids = new Set(l.map(x => x[0])); all().forEach(p => { if(!ids.has(p.id)) dropPeer(p); });
    l.forEach(x => { if(x[0] === S.id) return; const P = S.peers.get(x[0]); if(!P) addPeer(String(x[0]), num(x[1], 1, MAX, 1), { name:x[2], c:x[3] }); else P.seen = now(); }); room();
  }
  const REASON = { ver:'ゲームの版が違います。ゲームを閉じて開き直してから、もう一度参加してください', go:'この部屋は、もう始まっています', full:'この部屋は、もういっぱいです' };
  function lobbyTick(){
    if(!S || S.g) return; const n = now();
    if(S.host){ let c = 0; live().forEach(p => { if(n - p.seen > 9000){ dropPeer(p); c++; } }); if(c) changed(); return; }
    if(S.refused || S.hostGone) return; if(S.joined) viaServer(wire('hello', card()));
    if(n - (S.seenHost || S.openedAt) > 12000) status(S.seenHost ? '募集した人の通信を待っています' : '部屋が見つかりませんでした。戻って選び直してください');
  }
  function onMessage(m){
    if(!S || !m || m.f === S.id || (m.to && m.to !== S.id) || (Array.isArray(m.no) && m.no.includes(S.id))) return;
    const P = S.peers.get(m.f), d = m.d || {}; if(P) P.seen = now();
    if(m.t === 'hello'){ if(S.host) hostHello(m, P); return; }
    if(m.t === 'room'){ if(!S.host) onRoom(m); return; }
    if(m.t === 'no'){ if(!S.host && !S.slot && REASON[d.w]){ S.refused = true; status(REASON[d.w]); } return; }
    if(!P || P.left) return;
    if(m.t === 'rtc'){ void onRtc(P, d); return; }
    if(m.t === 'ping'){ const p = wire('pong', { a:d.a, w:d.w }); if(d.w === 'direct' && opened(P)) try{ P.fast.send(JSON.stringify(p)); }catch(_){} else { p.to = P.id; viaServer(p); } return; }
    if(m.t === 'pong'){ const L = P.rtt[d.w]; if(L){ L.push(now() - d.a); if(L.length > 9) L.shift(); } return; }
    if(m.t === 'start'){ if(P.slot !== 1) return; if(S.g !== d.g) void launch(d.g, d.b); else if(S.ready) send('ready', { g:S.g }); return; }
    if(m.t === 'ready'){ P.ready = d.g; tryGo(); return; }
    if(m.t === 'go'){ if(d.g === S.g && !S.going){ S.going = true; K().go(); } return; }
    if(m.t === 'sig'){ if(SIGNS[d.k]) P.sign = { k:d.k, at:now() }; return; }
    if(m.t === 'bye'){ gone(P); return; }
    if(m.t === 'gone'){ const Q = S.peers.get(d.i); if(Q && P.slot === 1) gone(Q); return; }
    if(d.g !== S.g) return;
    if(m.t === 'again'){ P.again = true; againCheck(); return; }
    if(m.t === 'score'){ P.res = { score:num(d.s, 0, 1e12, 0), combo:num(d.c, 0, 1e7, 0), down:num(d.h, 0, 1e5, 0), help:num(d.p, 0, 1e5, 0) }; if(S.over) result(); return; }
    if(!S.playing) return;
    if(m.t === 'pos'){ onPos(P, d); return; }
    if(m.t === 'b'){ if(P.slot === 1) onBullets(P, d); return; }
    if(m.t === 'x'){ (d.i || []).forEach(i => { const e = S.map.get(i); if(e){ S.map.delete(i); K().removeBullet(e.p); } }); return; }
    if(m.t === 'ult'){ onUlt(P, num(d.s, 0, 4294967295, 1)); return; }
    if(m.t === 'def'){ if(!P.defs.has(d.n)) P.defs.set(d.n, d.v); return; }
    if(m.t === 'item'){ K().dropItem(d.n); return; }
    if(m.t === 'fx'){ onFx(P, d.k, d.a || []); return; }
    if(m.t === 'warn'){ if(P.slot === 1) d.on ? K().warn() : K().unwarn(); return; }
    if(m.t === 'hand'){ if(P.slot === 1) handStart(d.i, num(d.x, 0, 1, .5), num(d.y, 0, 1, .7), num(d.s, -.1, .1, 0)); return; }
    if(m.t === 'clap'){ if(P.slot === 1 && S.hand && S.hand.i === d.i) handClap(); return; }
    if(m.t === 'handoff'){ if(P.slot === 1 && S.hand && S.hand.i === d.i) handOff(); return; }
    if(m.t === 'orb'){ S.orbs.push({ id:d.i, x:d.x, y:d.y, to:d.to, at:now() }); return; }
    if(m.t === 'bind'){ S.orbs = S.orbs.filter(o => o.id !== d.i); P.bound = now() + BIND_MS; return; }
    if(m.t === 'free'){ P.bound = 0; if(d.by === S.slot) S.n.free++; return; }
    if(m.t === 'down'){ P.down = true; P.bound = 0; say(`${P.name}　DOWN`); return; }
    if(m.t === 'up'){ P.down = false; if(d.by === S.slot) S.n.up++; return; }
    if(m.t === 'pause'){ S.holds.add(P.slot); S.heldAt = now(); pauseSync(); hold(); return; }
    if(m.t === 'resume'){ if(d.all) S.holds.clear(); else S.holds.delete(P.slot); pauseSync(); hold(); return; }
    if(m.t === 'win'){ if(P.slot !== 1) return; S.winning = true; S.sec = num(d.sec, 0, 1e6, 0); all().forEach(p => { p.stop = false; }); S.holds.clear(); hold(); K().setPaused(false); K().winNow(); return; }
    if(m.t === 'lose'){ S.losing = true; S.holds.clear(); hold(); K().setPaused(false); const st = K().state; if(st && st.player) st.player.invulnUntil = 0; K().loseNow(); return; }
  }
  function onUlt(P, seed){
    const G = P.ghost, g = S.g;
    K().peerCut({ id:P.c.id, name:P.c.n, element:P.c.el, ultName:P.c.ult, cutinImage:P.c.cut }, () => {
      if(!S || S.g !== g || !S.playing) return;
      if(SELF.has(G.ultType)) P.aura = now() + (Number(G.berserkDurationMs || G.ultInvincibleDurationMs || G.ainaStealthDurationMs || G.ninaOutputMaxDurationMs || G.alignSyncDurationMs) || 7000);
      else if(!STOP.has(G.ultType)) K().peerUlt(P.slot, G, seed);
    });
  }
  async function onRtc(P, d){
    try{
      if(d.offer){ makePc(P); await P.pc.setRemoteDescription(d.offer); const a = await P.pc.createAnswer(); await P.pc.setLocalDescription(a); sendTo(P, 'rtc', { answer:P.pc.localDescription }); await drain(P); }
      else if(d.answer && P.pc){ await P.pc.setRemoteDescription(d.answer); await drain(P); }
      else if(d.ice){ if(P.pc && P.pc.remoteDescription) await P.pc.addIceCandidate(d.ice); else P.ice.push(d.ice); }
    }catch(err){ console.warn('[multi] rtc', err && (err.message || err)); }
  }
  async function drain(P){ const q = P.ice.splice(0); for(const c of q){ try{ await P.pc.addIceCandidate(c); }catch(_){} } }
  function makePc(P){
    if(P.pc) try{ P.pc.close(); }catch(_){}
    const pc = P.pc = new RTCPeerConnection({ iceServers:STUN });
    pc.onicecandidate = e => { if(e.candidate && S) sendTo(P, 'rtc', { ice:e.candidate.toJSON() }); };
    pc.ondatachannel = e => bindDc(P, e.channel);
    return pc;
  }
  function bindDc(P, c){ P[c.label === 'fast' ? 'fast' : 'safe'] = c; c.onmessage = e => { try{ const m = JSON.parse(e.data); if(m.f === P.id) onMessage(m); }catch(_){} }; }
  async function offer(P){
    if(typeof RTCPeerConnection !== 'function') return;
    try{
      const pc = makePc(P);
      bindDc(P, pc.createDataChannel('fast', { ordered:false, maxRetransmits:0 })); bindDc(P, pc.createDataChannel('safe'));
      await pc.setLocalDescription(await pc.createOffer()); sendTo(P, 'rtc', { offer:pc.localDescription });
    }catch(err){ console.warn('[multi] offer', err && (err.message || err)); }
  }
  // 直通が開いていない人とは、番号の小さい側から張り直す
  function links(n){ live().forEach(P => { if(S.slot && S.slot < P.slot && !opened(P) && P.tries < 5 && n - P.tryAt > 7000 && n - P.seen < 4000){ P.tries++; P.tryAt = n; void offer(P); } }); }

  // ---------- 始まりと終わり ----------
  function hostStart(){
    if(!S || !S.host || !live().length) return; const g = Math.random().toString(36).slice(2, 8), b = S.boss; clearInterval(S.startT); let k = 0;
    void launch(g, b); send('start', { g, b }); if(S.opts.onStart) S.opts.onStart();
    S.startT = setInterval(() => {
      if(!S || S.g !== g || S.going){ clearInterval(S && S.startT); return; } send('start', { g, b });
      if(++k > 14) live().filter(p => p.ready !== g).forEach(p => { send('gone', { i:p.id }); gone(p); }); tryGo(); // 始められない人を待ち続けない
    }, 1200);
  }
  async function launch(g, b){
    const boss = BOSSES.find(x => x.id === b) || BOSSES[0]; all().forEach(p => { if(p.left) S.peers.delete(p.id); }); S.g = g; S.boss = boss.id; S.ready = S.going = S.over = S.winning = S.losing = S.playing = S.again = false;
    Object.assign(S, { holds:new Set(), map:new Map(), no:0, orbs:[], orbNo:0, orbAt:0, dealt:0, hpSet:null, hostHp:null, hostAck:0, me:{ bound:0, down:false, free:0, rev:0 }, defNo:new Map(), shotNo:0, itemNo:0, n:{ up:0, free:0, down:0 }, t0:0, sec:0, bp:[], aimSlot:0, aimAt:0, posAt:0, inkQ:[], res:null, win:false, hand:null, handAtT:0, handNo:0, handPos:null });
    all().forEach(P => Object.assign(P, { hp:1, ug:0, bound:0, down:false, buf:[], rev:0, dealt:0, done:0, sign:null, stop:false, aura:0, body:null, ready:P.ready === g ? g : '', again:false, res:null, defs:new Map(), pshots:new Map(), props:new Map(), ink:[], fire:false, y:.8, x:[0, .5, .22, .78][P.slot], seen:now() })); K().resetPeer(); S.sign = null;
    K().cover(true); C.active = true; C.host = S.host; S.root.classList.add('is-play'); // 開幕の絵が出るまで、戦闘画面は見せない
    const ok = await K().start(S.boss, S.card.id, all().length >= 2 ? HP3 : 1); if(!S || S.g !== g) return; if(!ok){ K().cover(false); status('始められませんでした'); S.root.classList.remove('is-play'); return; }
    dress(); K().prepPeers(); K().measure(); { const st = K().state, z = K().size(); S.hpMax = st.boss.hpMax; st.player.x = z.w * (all().length >= 2 ? [0, .5, .22, .78] : [0, .32, .68, .68])[S.slot]; } S.playing = true; S.ready = true; send('ready', { g }); tryGo();
  }
  function tryGo(){ if(!S.host || !S.ready || S.going) return; const l = live(); if(!l.length || l.some(p => p.ready !== S.g)) return; S.going = true; send('go', { g:S.g }); setTimeout(() => S && K().go(), Math.min(200, Math.max(...l.map(lag)))); }
  const lag = P => { const a = P.rtt.direct.length ? P.rtt.direct : P.rtt.server; return a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] / 2 : 40; };
  // 下段のセリフと、仲間を描く面を、ソロの画面に足す
  function dress(){
    const root = K().root(), arena = K().arena(), foot = root.querySelector('.shooting-footer'); undress(root); root.classList.add('is-coop');
    const st = document.createElement('div'); st.className = 'coop-x mt-stamps'; st.innerHTML = Object.keys(SIGNS).map(k => `<button type="button" data-sig="${k}">${SIGNS[k]}</button>`).join(''); foot.appendChild(st);
    st.addEventListener('pointerdown', e => { const b = e.target.closest('[data-sig]'); if(!b) return; e.preventDefault(); e.stopPropagation(); if(now() - (S.sigAt || 0) < 500) return; S.sigAt = now(); S.sign = { k:b.dataset.sig, at:now() }; send('sig', { k:b.dataset.sig }); });
    S.cv = document.createElement('canvas'); S.cv.className = 'coop-x coop-cv'; arena.appendChild(S.cv); S.gx = S.cv.getContext('2d'); S.top = document.createElement('canvas'); S.top.className = 'coop-x coop-cv coop-top'; arena.appendChild(S.top); S.tx = S.top.getContext('2d');
    S.handEl = document.createElement('div'); S.handEl.className = 'coop-x coop-hands'; S.handEl.hidden = true; S.handEl.innerHTML = HAND_IMG.map(u => `<img src="${u}" alt="" decoding="async">`).join(''); arena.appendChild(S.handEl);
    S.sayEl = document.createElement('div'); S.sayEl.className = 'coop-x mt-say'; arena.appendChild(S.sayEl);
    // 仲間のHPとULT：弾の下の面に、透かして置く（弾が隠れない）
    const box = document.createElement('div'); box.className = 'coop-x coop-peers'; all().sort((a, b) => a.slot - b.slot).forEach(P => { const pn = P.panel = document.createElement('div'); pn.className = 'coop-peer'; pn.innerHTML = `<span class="fc"><img data-zcc="${P.c.id}" alt=""></span><div><p>${esc(P.name)}</p><i class="h"><u></u></i><i class="g"><u></u></i></div>`; box.appendChild(pn); }); arena.appendChild(box); S.box = box; faces(box);
    S.holdEl = document.createElement('div'); S.holdEl.className = 'coop-x coop-hold'; S.holdEl.hidden = true; root.appendChild(S.holdEl);
  }
  function undress(root, keep){ root.querySelectorAll('.coop-shot').forEach(e => e.remove()); root.querySelectorAll('.coop-x').forEach(e => { if(!keep || !e.closest('#shooting-result')) e.remove(); }); if(!keep){ const r = root.querySelector('#shooting-result'); if(r) r.classList.remove('is-coop-result'); } }
  function say(text){ if(!S.sayEl) return; const el = document.createElement('div'); el.className = 'sy'; el.innerHTML = `<i></i><i></i><b style="--n:${Math.max(7, text.length)}">${esc(text)}</b>`; S.sayEl.replaceChildren(el); setTimeout(() => el.remove(), 1900); }
  function hold(){
    const h = S.holdEl, who = [...S.holds].filter(n => n !== S.slot).map(n => (bySlot(n) || {}).name).filter(Boolean); if(!h) return; h.hidden = !who.length || S.holds.has(S.slot); if(h.hidden) return;
    h.innerHTML = `<section><p>${who.map(esc).join('と')}が<br>メニューを開いています</p>${now() - S.heldAt > 20000 ? '<button type="button" data-go>再開する</button>' : ''}<button type="button" data-quit>終了する</button></section>`;
    h.onclick = e => { if(e.target.closest('[data-go]')){ S.holds.clear(); pauseSync(); send('resume', { g:S.g, all:1 }); hold(); } else if(e.target.closest('[data-quit]')) void window.closeShootingEvent(); };
  }
  // 止まるのは、誰かがメニューを開いた時と、仲間が時間を止めるULTを使っている時
  function pauseSync(){ if(!S || !S.playing || S.holds.has(S.slot)) return; K().setPaused(S.holds.size > 0 || live().some(p => p.stop)); }
  const allDown = () => live().every(p => p.down);
  function loseAll(){ if(S.losing || S.over) return; S.losing = true; send('lose', { g:S.g }); const st = K().state; if(st && st.player) st.player.invulnUntil = 0; K().loseNow(); }

  // ---------- ソロの戦闘から呼ばれる所 ----------
  const C = window.CoopBattle = {
    active:false, host:false,
    peers(){ return S && S.playing ? live().map(p => p.slot) : []; },
    // 2発目の即死弾が狙う、もう1人
    aimOther(){ if(!S || !S.playing || !S.host) return null; const can = [S.me.down ? 0 : 1, ...live().filter(p => !p.down).map(p => p.slot)].filter(n => n && n !== S.aimSlot); if(!can.length) return null; const k = can[Math.floor(Math.random() * can.length)], P = k === 1 ? null : bySlot(k), z = K().size(), me = K().state.player; return P ? { x:P.x * z.w, y:P.y * z.h } : { x:me.x, y:me.y }; },
    // 狙う相手（数秒ごとに入れ替わる。倒れている人は狙わない）
    aim(){
      if(!S || !S.playing || !S.host) return null; const n = now(), can = [S.me.down ? 0 : 1, ...live().filter(p => !p.down).map(p => p.slot)].filter(Boolean);
      if(n > S.aimAt || !can.includes(S.aimSlot)){ S.aimAt = n + 1800 + Math.random() * 1600; S.aimSlot = can.length ? can[Math.floor(Math.random() * can.length)] : 1; }
      const P = S.aimSlot === 1 ? null : bySlot(S.aimSlot); if(!P) return null; const z = K().size(); return { x:P.x * z.w, y:P.y * z.h };
    },
    solid(p){ if(S && S.playing) handSolid(p); },
    lockPos(){ return S && S.playing && (S.me.down || S.me.bound > now()) ? S.me.at : null; },
    blocked(){ return !!(S && S.playing && (S.me.down || S.me.bound > now())); },
    bossPos(){
      const b = S && S.bp; if(!b || !b.length) return null; const z = K().size(), q = lerp(b, now() - 110); return { x:q.x * z.w, y:q.y * z.h };
    },
    seed:1,
    onUlt(){ if(!S || !S.playing) return; C.seed = (Math.random() * 4294967296) >>> 0; send('ult', { g:S.g, s:C.seed }); },
    // 仲間の体（ソロの処理が「自機」として読む）・キャラ・撃っているか・弾
    body(pid){ const P = S && S.playing && bySlot(pid); if(!P) return null; const z = K().size(); if(!P.body) P.body = { invulnUntil:0, hitInvulnUntil:0 }; P.body.x = P.x * z.w; P.body.y = P.y * z.h; return P.body; },
    ghostChar(pid){ const P = S && bySlot(pid); return P && P.ghost; },
    peerFiring(pid){ const P = S && bySlot(pid); return !!(P && P.fire && !P.down && !P.left && !(P.bound > now())); },
    picked(n){ if(S && S.playing) send('item', { g:S.g, n }); },
    shotList(){ return S && S.playing && S.list || null; },
    fx(k, a){ if(!S || !S.playing) return; const z = K().size(), W = z.w, H = z.h, q4 = q => [rd(q[0] / W, 1e4), rd(q[1] / H, 1e4), rd(q[2] / W, 1e4), rd(q[3] / H, 1e4)]; if(k === 'inkpt'){ S.inkQ.push(rd(a[0] / W, 1e4), rd(a[1] / H, 1e4), a[2]); return; } if(k === 'boom'){ const n = now(); if(n - (S.boomAt || 0) < 70) return; S.boomAt = n; } const q2 = q => [rd(q[0] / W, 1e4), rd(q[1] / H, 1e4), ...q.slice(2)]; send('fx', { g:S.g, k, a:k === 'boom' || k === 'web' ? q2(a) : k === 'zap' ? [a[0], ...a.slice(1).map(q2)] : k === 'pellet' ? q4(a) : k === 'ink' ? a.map(q4) : a }); },
    // HPが0になった時。仲間が動けるなら、倒れて待つ
    onDefeat(){
      if(!S || !S.playing || S.losing || S.over) return false; if(S.me.down) return true;
      const st = K().state; S.me.down = true; S.n.down++; S.me.bound = 0; S.me.rev = 0; S.me.at = { x:st.player.x, y:st.player.y }; st.player.invulnUntil = st.player.hitInvulnUntil = 1e15; K().hitFx(st.player.x, st.player.y, true); send('down', { g:S.g });
      if(allDown()){ S.losing = true; send('lose', { g:S.g }); st.player.invulnUntil = 0; return false; }
      say('DOWN'); return true;
    },
    onBossDown(){ if(!S) return true; if(S.host){ if(!S.winning){ S.winning = true; S.sec = sec(); send('win', { g:S.g, sec:rd(S.sec, 100) }); } return true; } return !!S.winning; },
    onEnd(win){ S.win = !!win; S.over = true; S.playing = false; if(!S.sec) S.sec = sec(); S.res = mine(); send('score', { g:S.g, s:S.res.score, c:S.res.combo, h:S.res.down, p:S.res.help }); result(); setTimeout(() => S && S.over && result(), 4200); },
    onPause(){ if(S && S.playing){ S.holds.add(S.slot); send('pause', { g:S.g }); hold(); } },
    onResume(){ if(S && S.playing && S.holds.has(S.slot)){ S.holds.delete(S.slot); send('resume', { g:S.g }); setTimeout(() => { if(S && S.playing){ pauseSync(); hold(); } }, 30); } },
    onClose(){ if(S && !S.closing) close(); },
  };
  const sec = () => S.t0 ? Math.max(0, (now() - S.t0) / 1000) : 0;
  function lerp(b, v){ let a = b[0], c = b[b.length - 1]; for(let i = 0; i < b.length - 1; i++) if(b[i].t <= v && b[i + 1].t >= v){ a = b[i]; c = b[i + 1]; break; } if(v >= b[b.length - 1].t) a = c; const k = c.t > a.t ? Math.max(0, Math.min(1, (v - a.t) / (c.t - a.t))) : 1; return { x:a.x + (c.x - a.x) * k, y:a.y + (c.y - a.y) * k }; }
  function onFx(P, k, a){
    const z = K().size(), W = z.w, H = z.h; if(k === 'slash') K().peerSlash(P.slot, num(a[0], 0, 99, 1)); else if(k === 'pellet') K().peerPellet(P.slot, [a[0] * W, a[1] * H, a[2] * W, a[3] * H]);
    else if(k === 'boom') K().peerBoom([a[0] * W, a[1] * H, a[2], COLOR[a[3]] ? a[3] : 'neutral', num(a[4], 0, 400, 60), /^[A-Za-z]{1,8}$/.test(String(a[5])) ? a[5] : undefined]); else if(k === 'web') K().peerWeb(a[0] * W, a[1] * H, num(a[2], 0, 5000, 0)); else if(k === 'zap') K().peerZap(a.slice(1, 7).map(q => [num(q[0], -1, 2, 0) * W, num(q[1], -1, 2, 0) * H]), COLOR[a[0]] ? a[0] : 'neutral');
    else if(k === 'inkpts'){ for(let i = 0; i + 2 < a.length; i += 3) P.ink.push({ x:a[i], y:a[i + 1], n:a[i + 2] }); } else if(k === 'ink'){ P.ink = []; K().peerInk(P.slot, P.ghost, a.slice(0, 400).map(q => ({ ax:q[0] * W, ay:q[1] * H, bx:q[2] * W, by:q[3] * H }))); }
  }

  // ---------- 毎フレーム ----------
  function loop(){
    if(!S) return; S.raf = requestAnimationFrame(loop); const st = K() && K().state, n = now(), dt = Math.min(60, n - (S.prev || n)); S.prev = n;
    if(n - (S.pingAt || 0) > 1000 && S.peers.size){
      S.pingAt = n; links(n); live().forEach(P => { if(opened(P)) try{ P.fast.send(JSON.stringify(wire('ping', { a:n, w:'direct' }))); return; }catch(_){} const m = wire('ping', { a:n, w:'server' }); m.to = P.id; viaServer(m); });
      if(S.holds && S.holds.size && !S.holds.has(S.slot) && n - S.heldAt > 20000 && S.holdEl && !S.holdEl.querySelector('[data-go]')) hold();
    }
    if(!S.playing || !st || !st.player || !st.boss) return;
    const z = K().size(), mem = K().member(), me = S.me, run = st.running && !st.paused && !st.countdown && !st.ultCutinActive, PS = all(); if(!mem) return;
    if(run && !S.t0){ S.t0 = n; S.orbAt = n + 11000; }
    PS.forEach(P => { if(P.buf.length){ const q = lerp(P.buf, n - 90); P.x = q.x; P.y = q.y; } });
    // ボスのHP：前に決めた値からの減りが、自分の与えたダメージ
    if(S.hpSet != null && st.boss.hp < S.hpSet) S.dealt += S.hpSet - st.boss.hp;
    if(S.host){
      if(!st.phaseTransition) for(const P of PS) if(P.dealt > P.done){ const d = P.dealt - P.done; P.done = P.dealt; K().hitBoss(d); if(!S || S.over || st.finishing) break; }
    } else if(S.hostHp != null && !S.winning) K().setBossHp(S.hostHp - Math.max(0, S.dealt - S.hostAck));
    S.hpSet = st.boss.hp; st.score = Math.round(S.dealt * 100); if(!S || S.over) return;
    if(S.host && me.down && allDown()){ loseAll(); return; }
    syncBullets(st, z); K().items().forEach(t => { if(t && !t.coopNo) t.coopNo = ++S.itemNo; });
    if(S.host){ const w = !!(st.bossDangerExecuteAt > 0); if(w !== S.warn){ S.warn = w; send('warn', { g:S.g, on:w }); } }
    // 自分の体
    const x = st.player.x, y = st.player.y; let by = 0, near = 1e9; PS.forEach(P => { if(!fine(P, n)) return; const L = Math.hypot(P.x * z.w - x, P.y * z.h - y); if(L < near){ near = L; by = P.slot; } });
    if(me.down){ st.player.invulnUntil = 1e15; if(run){ me.rev = near < 54 ? me.rev + dt / REVIVE_MS : Math.max(0, me.rev - dt / REVIVE_MS); if(me.rev >= 1){ me.down = false; me.rev = 0; mem.hp = Math.round(mem.hpMax / 2); st.player.invulnUntil = st.player.hitInvulnUntil = n + 2200; send('up', { g:S.g, by }); hot(); K().hud(); } } }
    else if(me.bound > n){ if(run){ me.free = near < 48 ? me.free + dt : 0; if(me.free > FREE_MS){ me.bound = 0; send('free', { g:S.g, by }); hot(); } } else me.bound += dt; }
    if(run) orbs(n, dt, z, x, y); hands(n, dt, z, run, st); if(!S || S.over || !S.playing) return;
    if(n - S.posAt >= POS_MS){
      S.posAt = n; const ch = K().character(); if(S.inkQ.length){ send('fx', { g:S.g, k:'inkpts', a:S.inkQ }); S.inkQ = []; }
      const ack = {}; if(S.host) PS.forEach(P => { ack[P.slot] = P.done; });
      send('pos', { g:S.g, x:rd(x / z.w, 1e4), y:rd(y / z.h, 1e4), h:rd(mem.hp / mem.hpMax, 1e3), u:rd(Math.min(1, mem.burst / Math.max(1, ch.burstNeed)), 100), f:K().firing() && !C.blocked() ? 1 : 0, d:me.down ? 1 : 0, k:me.bound > n ? 1 : 0, r:rd(me.rev, 100), D:Math.round(S.dealt), t:K().timeStop() ? 1 : 0, s:shots(z), o:props(z), ...(S.host ? { b:[rd(st.boss.x / z.w, 1e4), rd(st.boss.y / z.h, 1e4), Math.round(st.boss.hp)], a:ack } : {}) }, true);
    }
    S.list = []; PS.forEach(P => { peerShots(P, n, z); peerProps(P, n, z); }); draw(n, dt, z, st); panels(n, PS);
    for(const P of PS) if(!P.left && n - P.seen > 20000){ if(S.host) send('gone', { i:P.id }); gone(P); if(!S || S.over) return; }
  }
  function panels(n, PS){ if(n - (S.panAt || 0) < 80) return; S.panAt = n; const bs = K().state.boss; if(S.box && bs) S.box.classList.toggle('over', bs.x < 215); PS.forEach(P => { const e = P.panel; if(!e) return; const [h, g] = e.querySelectorAll('u'), w = Math.round(P.hp * 1000) / 10 + '%', u = Math.round(P.ug * 100) + '%'; if(h.style.width !== w){ if(parseFloat(w) < parseFloat(h.style.width || '100')){ e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); } h.style.width = w; } if(g.style.width !== u) g.style.width = u; e.classList.toggle('low', P.hp > 0 && P.hp <= .3); e.classList.toggle('full', P.ug >= 1); e.classList.toggle('out', !!P.down); }); }
  // ---------- お互いの弾（位置を送り、同じ絵で描く） ----------
  function shots(z){
    const out = []; K().shots().slice(-70).forEach(p => { const d = K().shotDef(p); if(!d) return; if(!p.coopShot) p.coopShot = ++S.shotNo; out.push(p.coopShot, defOf(d), Math.round(p.x / z.w * 2000), Math.round(p.y / z.h * 2000), Math.round(Number(p.el._shotFxRot || 0) * 50)); }); return out;
  }
  // 見た目は最初の1回だけ送り、あとは番号で呼ぶ
  function defOf(d){ let n = S.defNo.get(d.y); if(!n){ n = S.defNo.size + 1; S.defNo.set(d.y, n); const { y, ...v } = d; send('def', { g:S.g, n, v }); } return n; }
  // 設置物（砲台・大砲と光線・蜘蛛・設置弾・サブの光線）：[番号, 種類, x, y, 向き, 付加] の並び
  function props(z){
    const out = []; K().props().slice(0, 12).forEach(([o, k, x, y, a, v]) => { if(!o.coopShot) o.coopShot = ++S.shotNo; out.push(o.coopShot, k, Math.round(x / z.w * 2000), Math.round(y / z.h * 2000), k === 5 ? defOf(K().laserDef(o)) : Math.round(a * 50), k === 5 ? Math.round(v / z.h * 2000) : v); }); return out;
  }
  function onProps(P, a, n){
    if(!Array.isArray(a)) a = []; const seen = new Set(); for(let i = 0; i + 5 < a.length && i < 72; i += 6){ const id = a[i]; seen.add(id); let q = P.props.get(id); if(!q) P.props.set(id, q = { k:a[i + 1], b:[] }); q.b.push({ t:n, x:a[i + 2] / 2000, y:a[i + 3] / 2000 }); if(q.b.length > 5) q.b.shift(); q.a = a[i + 4]; q.v = a[i + 5]; } for(const [id, q] of P.props) if(!seen.has(id) && !q.end) q.end = n;
  }
  function peerProps(P, n, z){
    for(const [id, q] of P.props){
      if((q.end && n - 90 > q.end - 40) || n - q.b[q.b.length - 1].t > 1500){ if(q.el) q.el.remove(); P.props.delete(id); continue; }
      const c = lerp(q.b, n - 90), x = q.x = c.x * z.w, y = q.y = c.y * z.h; if(q.k === 3) continue; // 蜘蛛は draw で描く
      if(q.k === 5){ if(!q.el){ const d = P.defs.get(q.a); if(!d) continue; q.el = domOf(d); } q.el.style.left = x + 'px'; q.el.style.top = y + 'px'; q.el.style.height = q.v / 2000 * z.h + 'px'; continue; }
      if(!q.el){ q.el = K().propView(P.ghost, q.k, x, y); if(!q.el){ P.props.delete(id); continue; } } if(q.px !== x || q.py !== y){ q.px = x; q.py = y; K().place(q.el, x, y); } if(q.k === 1 && q.pa !== q.a){ q.pa = q.a; q.el.firstChild.style.rotate = q.a / 50 + 'rad'; }
    }
  }
  function domOf(d){ let el; if(d.b) el = K().boomerang(clsOf(d.c)); else { el = document.createElement('div'); el.className = clsOf(d.c); el.append(clean(d.h)); } const i = String(d.i || ''); if(i && !/url|expression|[<>{}\\]/i.test(i)) el.style.cssText = i; el.classList.add('coop-shot'); K().arena().appendChild(el); return el; }
  const clsOf = c => String(c || '').replace(/[^\w\s-]/g, '');
  function onShots(P, a, n){ if(!Array.isArray(a)) return; const seen = new Set(); for(let i = 0; i + 4 < a.length; i += 5){ const id = a[i]; seen.add(id); let q = P.pshots.get(id); if(!q) P.pshots.set(id, q = { d:a[i + 1], b:[] }); if(q.d !== a[i + 1]){ q.d = a[i + 1]; if(q.o && q.o.node) q.o.node.remove(); q.o = null; } q.b.push({ t:n, x:a[i + 2] / 2000, y:a[i + 3] / 2000 }); if(q.b.length > 5) q.b.shift(); q.r = a[i + 4] / 50; } for(const [id, q] of P.pshots) if(!seen.has(id) && !q.end) q.end = n; }
  // 相手から届いた弾の中身は、絵の要素だけにして使う
  function clean(h){ const t = document.createElement('template'); t.innerHTML = String(h || ''); t.content.querySelectorAll('*').forEach(e => { if(!/^(svg|g|path|use|circle|ellipse|rect|polygon|defs|lineargradient|radialgradient|stop|i|b|span|div|img)$/i.test(e.localName)){ e.remove(); return; } [...e.attributes].forEach(x => { if(/^on/i.test(x.name) || (/href|src/i.test(x.name) && !/^#/.test(x.value) && !(x.name === 'src' && pic(x.value, '')))) e.removeAttribute(x.name); }); }); return t.content; }
  function peerShots(P, n, z){
    const v = n - 90, L = S.list; for(const [id, q] of P.pshots){
      const b = q.b; if((q.end && v > q.end - 40) || b.length === 0 || n - b[b.length - 1].t > 1500){ if(q.o && q.o.node) q.o.node.remove(); P.pshots.delete(id); continue; }
      if(!q.o){ const d = P.defs.get(q.d); if(!d) continue; q.o = K().makeShot(d); if(!q.o) q.o = { none:1 }; if(q.o.dom) q.o.node = domOf(d); }
      if(q.o.none || v < b[0].t) continue; let A = b[0], B = b[b.length - 1]; for(let i = 0; i < b.length - 1; i++) if(b[i].t <= v && b[i + 1].t >= v){ A = b[i]; B = b[i + 1]; break; }
      const k = Math.min(1.6, B.t > A.t ? (v - A.t) / (B.t - A.t) : 1), x = (A.x + (B.x - A.x) * k) * z.w, y = (A.y + (B.y - A.y) * k) * z.h; if(q.o.node) K().place(q.o.node, x, y); else { q.o.x = x; q.o.y = y; q.o.el._shotFxRot = q.r; L.push(q.o); }
    }
  }
  function onPos(P, d){
    const n = now(); P.buf.push({ t:n, x:num(d.x, 0, 1, .5), y:num(d.y, 0, 1, .8) }); if(P.buf.length > 12) P.buf.shift();
    P.hp = num(d.h, 0, 1, 1); P.ug = num(d.u, 0, 1, 0); P.fire = !!d.f; P.rev = num(d.r, 0, 1, 0); const stop = !!d.t; if(stop !== P.stop){ P.stop = stop; pauseSync(); if(!stop) P.ink = []; } onShots(P, d.s, n); onProps(P, d.o, n); P.dealt = Math.max(P.dealt || 0, num(d.D, 0, 1e12, 0)); P.down = !!d.d; if(!d.k) P.bound = 0; else if(!(P.bound > n)) P.bound = n + 1500;
    if(P.slot === 1 && Array.isArray(d.b)){ S.bp.push({ t:n, x:num(d.b[0], -1, 2, .5), y:num(d.b[1], -1, 2, .2) }); if(S.bp.length > 12) S.bp.shift(); S.hostHp = num(d.b[2], 0, 1e12, 1); S.hostAck = num(d.a && d.a[S.slot], 0, 1e12, 0); }
  }
  function hot(){ const b = K().root().querySelector('[data-sig=thx]'); if(!b) return; b.classList.add('hot'); setTimeout(() => b.classList.remove('hot'), 4500); }

  // ---------- 弾 ----------
  const SKIP = new Set(['el', 'x', 'y', 'vx', 'vy', 'damage', 'coopId', 'canvasRendered', 'ownerId', 'originX', 'originY']);
  function syncBullets(st, z){
    const set = new Set(st.enemyBullets), rem = [], add = new Map();
    for(const [i, e] of S.map){ if(set.has(e.p) && e.p.el && e.p.el.isConnected !== false){ e.x = e.p.x; e.y = e.p.y; continue; } S.map.delete(i); if(e.x > 8 && e.x < z.w - 8 && e.y > 8 && e.y < z.h - 8 && !st.phaseTransition) rem.push(i); }
    st.enemyBullets.forEach(p => {
      if(!p || p.coopId) return; if(!S.host){ if(!st.finishing) p.coopId = -1; return; }
      p.coopId = ++S.no; S.map.set(p.coopId, { p, x:p.x, y:p.y });
      const ex = {}; for(const k in p){ const v = p[k]; if(SKIP.has(k) || k.startsWith('canvas') || v == null || typeof v === 'object' || typeof v === 'function') continue; if(typeof v === 'number' && !Number.isFinite(v)) continue; ex[k] = v; }
      const c = String(p.el && p.el.className || 'shooting-enemy-bullet'), key = c + JSON.stringify(ex); let q = add.get(key); if(!q) add.set(key, q = { c, e:ex, l:[] });
      q.l.push([p.coopId, rd(p.x / z.w, 1e4), rd(p.y / z.h, 1e4), rd(p.vx / z.w, 1e4), rd(p.vy / z.h, 1e4), rd(p.damage, 10)]);
    });
    if(add.size) send('b', { g:S.g, q:[...add.values()] }); if(rem.length) send('x', { g:S.g, i:rem });
  }
  function onBullets(P, d){
    const st = K().state; if(!st || st.ended || st.finishing) return; const z = K().size(), t = Math.min(.25, lag(P) / 1000);
    (d.q || []).forEach(q => { const c = String(q.c).replace(/[^\w\s-]/g, ''); if(!c.includes('bullet') && !c.includes('laser')) return; (q.l || []).forEach(a => { const vx = a[3] * z.w, vy = a[4] * z.h, p = K().addBullet(c, a[1] * z.w + vx * t, a[2] * z.h + vy * t, vx, vy, a[5], q.e); if(p){ p.coopId = a[0]; S.map.set(a[0], { p, x:p.x, y:p.y }); } }); });
  }

  // ---------- 拘束の玉（hostが出す。当たったかどうかは自分の画面で決める） ----------
  function orbs(n, dt, z, x, y){
    const st = K().state;
    if(S.host && n > S.orbAt && !st.phaseTransition){
      S.orbAt = n + 15000 + Math.random() * 8000; const can = live().filter(p => !p.down && !(p.bound > n)).map(p => p.slot); if(!S.me.down && !(S.me.bound > n)) can.push(1);
      if(can.length >= 2){ const o = { id:++S.orbNo, x:st.boss.x / z.w, y:st.boss.y / z.h, to:can[Math.floor(Math.random() * can.length)], at:n }; S.orbs.push(o); send('orb', { g:S.g, i:o.id, x:rd(o.x, 1e3), y:rd(o.y, 1e3), to:o.to }); }
    }
    S.orbs = S.orbs.filter(o => {
      const age = n - o.at; if(age > 9000) return false; const T = o.to === S.slot ? null : bySlot(o.to), tx = T ? T.x : x / z.w, ty = T ? T.y : y / z.h, dx = (tx - o.x) * z.w, dy = (ty - o.y) * z.h, L = Math.hypot(dx, dy) || 1, sp = Math.min(250, 70 + age * .045) * dt / 1000;
      if(age > 700){ o.x += dx / L * sp / z.w; o.y += dy / L * sp / z.h; }
      if(age > 700 && !S.me.down && !(S.me.bound > n) && Math.hypot(o.x * z.w - x, o.y * z.h - y) < 27){ S.me.bound = n + BIND_MS; S.me.free = 0; S.me.at = { x, y }; send('bind', { g:S.g, i:o.id }); if(navigator.vibrate) try{ navigator.vibrate(120); }catch(_){} return false; }
      return true;
    });
  }
  // ---------- エクリプスの巨大な手（build2612） ----------
  // ・host が狙う人と場所を決める。その人の左右から手が出て、HAND.wait の後に閉じる。閉じた手の絵に重なっていた人は 1000 ダメージ
  // ・手は HP のない障害物。絵の描かれている所は通り抜けられない。指の間や指先のすき間は通れる（判定は自機の赤い点）
  // ・触れてもダメージは無い。自分の弾も手に当たると消える（光線は通る）。ボスを止めると引っ込む。範囲は画面に描かない（ゆうこす方針）
  // ・挟まれたかどうかは、自分の画面で決める。閉じる合図（clap）は host が出す
  const HAND = { in:450, wait:2000, dmg:1000, first:18000, every:[0, 21000, 16000, 12000], rand:5000, w:.775, h:.538, gap:[.085, .055], r:5 };
  const HAND_IN = [.785, .864, .897, .915, .918, .879, .933, .966, .986, .999, 1, .848, .879, .902, .915, .922, .923, .765, .775, .776, .775, .797, .786, .743]; // 手の内側のおおまかな形（上から24段）。押し出す向きを決めるのに使う
  // 絵の形そのまま（手は左手。右手は左右を返して使う）
  const bits = (w, t) => { const m = t.split('.').map(q => q.split('').map(c => parseInt(c, 16).toString(2).padStart(4, '0')).join('').slice(0, w)); return (u, v) => u >= 0 && u < 1 && v >= 0 && v < 1 && m[Math.floor(v * m.length)][Math.floor(u * w)] === '1'; };
  const HAND_L = bits(96, '0000000000000000f8000000.0000000000000007fe000000.0000000000003fffffe00000.000000000000fffffffc0000.000000000001ffffffff8000.000000000003ffffffffe000.000000000007fffffffff000.000000000007fffffffff800.00000000000ffffe1ff83c00.00000000001fffe003c00e00.00000000003fff8000000300.00000000007ff80e00000000.0000000000fff03fe0000000.0000000003fff07ffffe0000.0000000007ffe1ffffff0000.000000001fffc3ffffffc000.000000007fff8ffffffff000.00000001ffff7ffffffffc00.00000001ffffffffffffff00.00000003ffffffffffffffc0.00000003fffffff8004fffe0.00000007fffffff00007fff0.0000000fffffffc00001fff8.0000001fffffff000000387c.0000003ffffffc078000001c.0000007fffffe03fe0000006.000000fffffffffff8000002.000003ffffffffffff000001.000007fffffffffffff00000.00000ffffffffffffffc0000.00001ffffffffffffffe0000.00007ffffffffffffffe0000.0000fffffffffff0ffff0000.0001fffffffffe0007ff8000.0007fffffffff00001ffc000.000ffffffffff000003ff000.001ffffffffffe10003ff800.007ffffffffffffc001ffc00.01fffffffffffffe0007fc00.07ffffffffffffff0000be00.7fffffffffffffff80000e00.ffffffffffffffffe0000700.fffffffffffffffff8000300.ffffffffffff001ffc000100.fffffffffffc000ffc000080.fffffffffff00003fc000000.ffffffffffe00000fe000000.ffffffffffc000007f000000.ffffffffff8000007f000000.ffffffffff0000003f800000.ffffffffff8000001fc00000.ffffffffffc0000003c00000.ffffffffffe0000000c00000.fffffffffff0000000c00000.fffffffffffc000000600000.ffffffffffffc00000400000.ffffffffffffffc000000000.fff81ffffffffff800000000.ffc007fffffffffe00000000.ff0001ffffffffff00000000.f8000003ffffffff00100000.e00000009fffffffffe00000.c000000000ffffffffc00000.00000000003fffffff800000.00000000000ffffffe000000.000000000007fffff0000000.000000000001f1f000000000'), HAND_C = bits(160, '00000000000000003f80003c0000000000000000.0000000000000001ffff87ff0000000000000000.0000000000000003ffffffffc000000000000000.000000000000000fffffffffe000000000000000.000000000000001e0ffffffff000000000000000.00000000000000101ffffff81800000000000000.00000000000000007ffffff00000000000000000.0000000000000001fffffffc0000000000000000.0000000000000007fffffffe0000000000000000.000000000000007fffffffff8000000000000000.00000000000001fffffffffffc00000000000000.00000000000003fffffffffffe00000000000000.00000000000007ffffffffffff00000000000000.0000000000000fffffffffffff80000000000000.0000000000001fffffffffffffc0000000000000.0000000000001fffffffffffffe0000000000000.0000000000003ffffffffffffff0000000000000.0000000000007ffffffffffffff8000000000000.000000000000fffffffffffffffc000000000000.000000000001ffffffffffffffff000000000000.000000000007ffffffffffffffff800000000000.00000000000fffffffffffffffffc00000000000.00000000001ffffffffffffffffff00000000000.00000000003ffffffffffffffffff80000000000.0000000000fffffffffffffffffffc0000000000.0000000003ffffffffffffffffffff0000000000.000000000fffffffffffffffffffffe000000000.800000003ffffffffffffffffffffffc00000003.f8000000ffffffffffffffffffffffff0000003f.ffc00007ffffffffffffffffffffffffe00007ff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffffffffff.ffffffffffffffffffffffffffffffffff01ffff.ffc000ffffffffffffffffffffff0ffe000000ff.f00000001fc00ffffffffffffff001e00000000f.00000000030003fffffffffff800000000000000.0000000000000007ffffffffe000000000000000.0000000000000001fffffff00000000000000000.000000000000000071ffff800000000000000000.0000000000000000000078000000000000000000');
  const HAND_IMG = ['l', 'r', 'clap'].map(k => `images/eclipse_hand_${k}.webp?v=2612`);
  const ease = v => 1 - Math.pow(1 - Math.max(0, Math.min(1, v)), 3);
  // いまの手の位置。l・r は、それぞれの手の「指先がいちばん出ている所」の x
  function handAt(e, z){ const W = z.w, out = 1 - ease(e.t / HAND.in), back = e.off ? ease((now() - e.off) / 420) : 0, c = e.clap ? ease((now() - e.clap) / 90) : 0, k = Math.max(0, Math.min(1, (e.t - HAND.in) / HAND.wait)), gap = W * (HAND.gap[0] + (HAND.gap[1] - HAND.gap[0]) * k) * (1 - c) - W * .06 * c + W * (out + back * .7), s = W * (e.s || 0) * (1 - c); return { cx:e.x * W, cy:e.y * z.h, l:e.x * W - gap, r:e.x * W + gap, yl:e.y * z.h + s, yr:e.y * z.h - s, w:W * HAND.w, h:W * HAND.h }; }
  // その高さでの、手の内側の端（左の手の右端・右の手の左端）。手の無い高さなら null
  function handEdge(q, y){ const v = (y - q.cy) / q.h + .5; if(v < 0 || v >= 1) return null; const d = q.w * (1 - HAND_IN[Math.floor(v * 24)]); return [q.l - d, q.r + d]; }
  const handHard = e => e && !e.off && !e.clap;
  const onHand = (q, x, y) => HAND_L((x - q.l + q.w) / q.w, (y - q.yl) / q.h + .5) || HAND_L((q.r + q.w - x) / q.w, (y - q.yr) / q.h + .5);
  const DIR = Array.from({ length:16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
  const inHand = (q, x, y, m) => onHand(q, x, y) || (m > 0 && DIR.some((d, i) => !(i & 1) && onHand(q, x + d[0] * m, y + d[1] * m)));
  // 自機を手の外に保つ。前の位置から少しずつ動かして、途中に手があればそこで止める
  function handSolid(p){
    const e = S.hand, last = S.handPos, dy = K().coreDy(); let x = p.x, y = p.y + dy; if(!handHard(e)){ S.handPos = { x, y }; return; } const z = K().size(), q = handAt(e, z), M = HAND.r;
    let a = last ? last.x : x, b = last ? last.y : y;
    const up = b - (q.cy - q.h / 2) + 24, dn = q.cy + q.h / 2 + 24 - b, okUp = q.cy - q.h / 2 > 50, okDn = q.cy + q.h / 2 < z.h - 50, v = Math.min(okUp ? up : 1e9, okDn ? dn : 1e9);
    if(e.push == null && inHand(q, a, b, M)){ const f = handEdge(handAt({ x:e.x, y:e.y, s:e.s, t:HAND.in }, z), b) || [a, a]; e.push = Math.max(f[0] - a, a - f[1]) > 28 && v < 1e8 ? (v === up && okUp ? -1 : 1) : 0; } // 手の通り道の奥にいただけの人は、上か下の外へ逃がす
    if(e.push){ const o = q.cy + e.push * (q.h / 2 + 20); b = e.push < 0 ? Math.max(Math.min(b, Math.max(o, b - 15)), 40) : Math.min(Math.max(b, Math.min(o, b + 15)), z.h - 40); if(e.t > HAND.in + 80 && Math.abs(b - o) < 2) e.push = 0; } // 手が出そろうまで、外で待たせる
    else if(inHand(q, a, b, M)){ let best = null; for(let d = 3; d <= 60 && !best; d += 3) for(const t of DIR) if(!inHand(q, a + t[0] * d, b + t[1] * d, M)){ best = [t[0], t[1], d]; break; } if(best){ const d = Math.min(best[2], 18); a += best[0] * d; b += best[1] * d; } } // 手の方が動いて重なった：いちばん近いすき間へ
    else { const L = Math.hypot(x - a, y - b), n = Math.min(140, Math.ceil(L / 3)); for(let i = n; i > 0; i--){ const sx = (x - a) / i, sy = (y - b) / i; if(!inHand(q, a + sx, b + sy, M)){ a += sx; b += sy; } else if(!inHand(q, a + sx, b, M)) a += sx; else if(!inHand(q, a, b + sy, M)) b += sy; else break; } }
    p.x = a; p.y = b - dy; S.handPos = { x:a, y:b };
  }
  const bossHeld = () => K().bossHeld() || K().timeStop() || live().some(p => p.stop);
  function handStart(i, x, y, s){ S.hand = { i, x, y, s, t:0 }; if(navigator.vibrate) try{ navigator.vibrate(40); }catch(_){} }
  function handOff(){ const e = S.hand; if(e && !e.off && !e.clap) e.off = now(); }
  function handClap(){
    const e = S.hand; if(!handHard(e)) return; const z = K().size(), p = K().state.player, W = z.w * 1.63, H = W * 0.3563, u = (p.x - e.x * z.w) / W + .5, v = (p.y + K().coreDy() - e.y * z.h) / H + .5, k = 7 / W, g = [[0, 0], [k, 0], [-k, 0], [0, 7 / H], [0, -7 / H]].some(o => HAND_C(u + o[0], v + o[1])); e.clap = now(); K().shake();
    if(g && !S.me.down && K().hurt(HAND.dmg) && navigator.vibrate) try{ navigator.vibrate(220); }catch(_){}
  }
  function hands(n, dt, z, run, st){
    let e = S.hand; const dir = S.host && S.boss === BOSSES[0].id;
    if(dir && e && handHard(e) && (bossHeld() || st.phaseTransition)){ handOff(); send('handoff', { g:S.g, i:e.i }); }
    if(run){
      if(dir && !S.handAtT) S.handAtT = n + HAND.first;
      if(dir && !e && n > S.handAtT && !st.phaseTransition && !bossHeld()){
        const can = live().filter(p => !p.down && p.seen > n - 1500).map(p => p.slot); if(!S.me.down) can.push(1);
        if(can.length){ const k = can[Math.floor(Math.random() * can.length)], T = k === 1 ? null : bySlot(k), h = z.w * HAND.h / 2 / z.h, x = Math.max(.24, Math.min(.76, T ? T.x : st.player.x / z.w)), y = Math.max(h + .12, Math.min(1 - h * .8, (T ? T.y : st.player.y / z.h) + K().coreDy() / z.h)); handStart(++S.handNo, rd(x, 1e3), rd(y, 1e3), rd((Math.random() - .5) * .11, 1e3)); e = S.hand; send('hand', { g:S.g, i:e.i, x:e.x, y:e.y, s:e.s }); S.handAtT = n + HAND.in + HAND.wait + HAND.every[Math.max(1, Math.min(3, Number(st.boss.phase) || 1))] + Math.random() * HAND.rand; }
      }
      if(e && handHard(e)){ e.t += dt; const end = HAND.in + HAND.wait; if(S.host ? e.t >= end : e.t >= end + 700){ if(S.host) send('clap', { g:S.g, i:e.i }); handClap(); } }
    }
    if(handHard(e)){ const q = handAt(e, z); K().absorb((x, y) => inHand(q, x, y, 0)); }
    handDraw(n, z);
  }
  function handDraw(n, z){
    const e = S.hand, b = S.handEl; if(!b) return; if(!e){ if(!b.hidden) b.hidden = true; return; }
    const dead = e.off ? n - e.off > 430 : e.clap ? n - e.clap > 820 : false; if(dead){ S.hand = null; b.hidden = true; return; }
    const q = handAt(e, z), [L, R, C] = b.children, left = HAND.in + HAND.wait - e.t, hit = e.clap && n - e.clap > 80, tr = !e.off && !e.clap && left < 800 ? Math.sin(n / 17) * 3 * (1 - left / 900) : 0;
    if(b.hidden){ b.hidden = false; L.style.width = R.style.width = q.w + 'px'; C.style.width = z.w * 1.63 + 'px'; }
    L.style.transform = `translate3d(${q.l - q.w + tr}px,${q.yl - q.h / 2}px,0)`; R.style.transform = `translate3d(${q.r - tr}px,${q.yr - q.h / 2}px,0)`; L.style.opacity = R.style.opacity = hit ? 0 : e.off ? 1 - Math.min(1, (n - e.off) / 400) : 1;
    if(hit){ const k = n - e.clap - 80, sc = 1.16 - .16 * ease(k / 130); C.style.transform = `translate3d(${q.cx - z.w * .815}px,${q.cy}px,0) translateY(-50%) scale(${sc})`; C.style.opacity = k > 480 ? Math.max(0, 1 - (k - 480) / 250) : 1; } else C.style.opacity = 0;
  }
  // ---------- 仲間・玉・セリフを描く ----------
  const glow = {};
  function sprite(color, bolt){ const key = color + bolt; if(glow[key]) return glow[key]; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = bolt ? 28 : 64; c.height = 64;
    if(bolt){ g.shadowColor = color; g.shadowBlur = 9; g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(14, 14); g.lineTo(14, 50); g.stroke(); g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); }
    else { const q = g.createRadialGradient(32, 32, 2, 32, 32, 30); q.addColorStop(0, '#fff'); q.addColorStop(.35, '#fff'); q.addColorStop(.55, color); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } return glow[key] = c; }
  function chains(g, x, y, n, a){ g.save(); g.translate(x, y); g.globalAlpha = a; g.lineWidth = 3; for(let k = 0; k < 2; k++){ g.strokeStyle = k ? '#f2d9ff' : '#7a2fc0'; g.lineWidth = k ? 1.4 : 5; for(let i = 0; i < 3; i++){ g.save(); g.rotate(i * 1.047 + Math.sin(n / 260) * .05); g.setLineDash([9, 5]); g.beginPath(); g.ellipse(0, 0, 41, 15, 0, 0, 7); g.stroke(); g.restore(); } } g.restore(); }
  function ring(g, x, y, r, v, c){ if(!(v > 0)) return; g.save(); g.strokeStyle = c; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, -1.57, -1.57 + v * 6.283); g.stroke(); g.restore(); }
  function bubble(g, s, x, y, n, w0){
    if(!s || n - s.at > 2400) return; const a = (n - s.at) / 2400, k = a < .07 ? .5 + a / .07 * .65 : a < .12 ? 1.15 - (a - .07) / .05 * .15 : 1; g.save(); g.globalAlpha = a > .85 ? (1 - a) / .15 : 1; g.translate(Math.max(70, Math.min(w0 - 70, x)), Math.max(30, y)); g.scale(k, k); g.textAlign = 'center';
    g.font = '700 18px "Noto Serif JP",serif'; const w = g.measureText(SIGNS[s.k]).width + 28; const h = w / 2 - 18; g.fillStyle = 'rgba(255,253,246,.42)'; g.strokeStyle = 'rgba(184,147,80,.75)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-h, -18); g.lineTo(h, -18); g.arc(h, 0, 18, -1.5708, 1.5708); g.lineTo(6, 18); g.lineTo(0, 26); g.lineTo(-6, 18); g.lineTo(-h, 18); g.arc(-h, 0, 18, 1.5708, 4.7124); g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(72,48,35,.9)'; g.textBaseline = 'middle'; g.fillText(SIGNS[s.k], 0, 1); g.restore();
  }
  // 状態（BIND・DOWN）は、キャラの上に小さく出す
  function tag(g, t, x, y, k){ if(!t) return; const c = label(t, '700 12px Cinzel,"Noto Serif JP",serif', t === 'BIND' ? '#6a2aa8' : '#8f2231', '2px', k); g.drawImage(c, x - c.w / 2 + 1, y - c.h / 2, c.w, c.h); }
  // ぼかし付きの文字は重いので、1回だけ描いて絵として使い回す
  const labels = new Map();
  function label(t, font, color, sp, k){
    const key = [t, font, color, k, document.fonts && document.fonts.status].join('|'); let c = labels.get(key); if(c) return c; if(labels.size > 60) labels.clear(); c = document.createElement('canvas'); let g = c.getContext('2d'); g.font = font; if('letterSpacing' in g) g.letterSpacing = sp;
    c.w = Math.ceil(g.measureText(t).width) + 24; c.h = 32; c.width = c.w * k; c.height = c.h * k; g = c.getContext('2d'); g.scale(k, k); g.font = font; if('letterSpacing' in g) g.letterSpacing = sp; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.shadowColor = 'rgba(255,251,243,1)'; g.shadowBlur = 7 * k; for(let i = 0; i < 3; i++) g.fillText(t, c.w / 2, 16); labels.set(key, c); return c;
  }
  const stateOf = (o, n) => o.down ? 'DOWN' : o.bound > n ? 'BIND' : '';
  // 仲間の絵の大きさ：ソロの自機と同じ枠（幅70×高さ122に収める）× キャラごとの倍率
  function unitSize(P){ const im = P.pic; if(!im || !im.complete || !im.naturalWidth) return null; if(!P.scale) P.scale = K().playerScale(P.c.id); const b = S.unit, k = Math.min(b.w / im.naturalWidth, b.h / im.naturalHeight, 1) * P.scale; return [im.naturalWidth * k, im.naturalHeight * k]; }
  function draw(n, dt, z, st){
    if(!S.unit || n - S.unitAt > 2000){ S.unit = K().playerBox(); S.unitAt = n; if(!S.scale) S.scale = K().playerScale(S.card.id); S.half = S.unit.own * S.scale / 2; }
    const cv = S.cv, g = S.gx, dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(z.w * dpr), H = Math.round(z.h * dpr); if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, z.w, z.h); const PS = live(), x = st.player.x, y = st.player.y;
    PS.forEach(P => { if(!P.ink.length) return; g.save(); g.strokeStyle = '#0a0a12'; g.lineWidth = 20; g.lineCap = g.lineJoin = 'round'; g.beginPath(); P.ink.forEach((p, i) => { if(p.n || !i) g.moveTo(p.x * z.w, p.y * z.h); g.lineTo(p.x * z.w, p.y * z.h); }); g.stroke(); g.restore(); });
    S.orbs.forEach(o => { const a = Math.min(1, (n - o.at) / 500), ox = o.x * z.w, oy = o.y * z.h; g.save(); g.globalAlpha = a; g.translate(ox, oy); g.rotate(n / 300); g.drawImage(sprite('#a04bff', 0), -24, -24, 48, 48); g.strokeStyle = '#e7c8ff'; g.lineWidth = 2; g.setLineDash([7, 5]); g.beginPath(); g.arc(0, 0, 19, 0, 7); g.stroke(); g.beginPath(); g.ellipse(0, 0, 26, 9, 0, 0, 7); g.stroke(); g.restore(); });
    PS.forEach(P => P.props.forEach(q => { if(q.k !== 3 || q.x == null) return; const im = K().spiderImage(P.ghost); if(!im) return; const w = 40 * (q.v ? 1.18 : 1); g.save(); g.translate(q.x, q.y); g.rotate(q.a / 50 + 1.5708); g.drawImage(im, -w / 2, -w / 2, w, w); g.restore(); }));
    PS.forEach(P => {
      const px = P.x * z.w, py = P.y * z.h, lostNow = n - P.seen > 3000;
      if(P.aura > n){ g.save(); g.globalAlpha = .55 + .25 * Math.sin(n / 110); g.strokeStyle = COLOR[P.c.el]; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 44 + Math.sin(n / 90) * 3, 0, 7); g.stroke(); g.globalAlpha *= .25; g.fillStyle = COLOR[P.c.el]; g.fill(); g.restore(); }
      g.save(); g.globalAlpha = lostNow ? .2 : P.down ? .32 : .86; const q = unitSize(P); P.half = q ? q[1] / 2 : 52; if(q) g.drawImage(P.pic, px - q[0] / 2, py - q[1] / 2, q[0], q[1]); g.restore();
      if(P.bound > n) chains(g, px, py, n, .95); ring(g, px, py, 48, P.rev, '#9df5b8');
      // 名前だけを、にじむ明朝で（HPは左上の表示で見る）
      { const t = label(P.name, '700 12.5px "Shippori Mincho B1","Noto Serif JP",serif', P.hp > .3 || P.down ? '#4a3423' : '#a3192b', '1px', dpr); g.globalAlpha = lostNow ? .35 : .95; g.drawImage(t, px - t.w / 2, Math.min(z.h - 6, py + P.half + 13) - t.h / 2 - 4, t.w, t.h); g.globalAlpha = 1; }
      if(lostNow && n - (P.goneAt || 0) > 4000){ P.goneAt = n; say(`${P.name}の通信が止まっています`); }
    });
    if(S.me.bound > n) chains(g, x, y, n, 1); ring(g, x, y, 48, S.me.rev, '#9df5b8'); if(S.me.bound > n) ring(g, x, y, 46, S.me.free / FREE_MS, '#e7c8ff');
    const pe = document.getElementById('shooting-player'); if(pe) pe.style.opacity = S.me.down ? '.32' : '';
    const k = cv.width / z.w, mt = stateOf(S.me, n), tv = S.top, G = S.tx, on = [S, ...PS].some(o => o.sign && n - o.sign.at < 2500);
    // 吹き出しは弾より手前の面に、透かして描く（出ていない時は何もしない）
    if(tv.width !== W || tv.height !== H){ tv.width = W; tv.height = H; } else if(on || S.topOn){ G.setTransform(1, 0, 0, 1, 0, 0); G.clearRect(0, 0, W, H); } if(on !== S.topOn) tv.style.visibility = on ? 'visible' : 'hidden'; S.topOn = on; G.setTransform(dpr, 0, 0, dpr, 0, 0);
    PS.forEach(P => { const t = stateOf(P, n); const ty = P.y * z.h - P.half; tag(g, t, P.x * z.w, ty - 7, k); bubble(G, P.sign, P.x * z.w, ty - (t ? 44 : 26), n, z.w); }); const ty = y - S.half; tag(g, mt, x, ty - 7, k); bubble(G, S.sign, x, ty - (mt ? 44 : 26), n, z.w);
  }
  // 仲間がいなくなった時。ボスを動かしていた人（1番）がいなくなったら、そこで終わり
  function gone(P){
    if(!S || P.left) return;
    if(!S.g){ if(S.host){ dropPeer(P); changed(); } else if(P.slot === 1){ S.hostGone = true; status('募集した人が、部屋を閉じました'); dropPeer(P); room(); } else { dropPeer(P); room(); } return; }
    P.left = true; try{ P.pc && P.pc.close(); }catch(_){} if(S.holds) S.holds.delete(P.slot);
    if(S.over){ result(); againCheck(); return; }
    if(!S.playing){ tryGo(); if(!live().length || P.slot === 1){ const t = '仲間が部屋を出たので、始められませんでした'; quit(); if(window.showToast) window.showToast(t); } return; }
    P.down = true; P.stop = false; say(`${P.name}が部屋を出ました`); pauseSync(); hold(); if(P.panel) P.panel.classList.add('out');
    if(!S.going){ tryGo(); return; }
    if(P.slot === 1 || (S.me.down && allDown())){ K().setPaused(false); loseAll(); }
  }

  // ---------- 結果（ソロのRESULTの枠に、全員分を並べる） ----------
  const HELP = 50000, sum = a => a.reduce((x, y) => x + y, 0);
  function bonus(t, down, combo, help){ return Math.round(1e6 * Math.max(0, Math.min(1, 1 - (t - 120) / 300))) + Math.max(0, 5e5 - down * 100000) + Math.min(5e5, combo * 1000) + Math.min(3e5, help * HELP); }
  function mine(){ const st = K().state, r = { combo:Math.round(Number(st && st.maxCombo) || 0), down:S.n.down, help:S.n.up + S.n.free }; r.score = Math.round(S.dealt * 100) + (S.win ? bonus(S.sec, r.down, r.combo, r.help) : 0); return r; }
  function rankOf(total, n){ if(!S.win) return 'E'; const v = (total - S.hpMax * 100) / n; return v >= 1.7e6 ? 'S' : v >= 1.1e6 ? 'A' : v >= 5e5 ? 'B' : 'C'; }
  function result(){
    const root = K().root(), el = root && root.querySelector('#shooting-result'), box = el && el.querySelector('.shooting-result-card'); if(!box) return;
    const rows = [{ n:S.slot, name:S.name, c:S.card, r:S.res, me:true }, ...all().map(p => ({ n:p.slot, name:p.name, c:p.c, r:p.res || { score:Math.round((p.dealt || 0) * 100), none:1 }, left:p.left, again:p.again }))].sort((a, b) => a.n - b.n), wait = rows.some(x => x.r.none && !x.left), total = sum(rows.map(x => x.r.score)), rk = rankOf(total, rows.length), put = (id, t) => { const e = el.querySelector(id); if(e){ e.textContent = t; e.style.display = t ? '' : 'none'; } };
    put('#shooting-result-kicker', S.win ? '' : 'MISSION FAILED'); put('#shooting-result-title', 'RESULT'); put('#shooting-result-stage-label', 'MULTI BATTLE ｜ ' + BOSSES.find(x => x.id === S.boss).n); const re = el.querySelector('#shooting-result-rank'); if(re && !(wait && S.win)){ re.textContent = rk; re.setAttribute('data-rank', rk); } else if(re) re.textContent = '…';
    const v = (x, k) => x.r.none ? '―' : Number(x.r[k]).toLocaleString(), t = `${Math.floor(S.sec / 60)}:${String(Math.floor(S.sec % 60)).padStart(2, '0')}`;
    let b = box.querySelector('.coop-res'); if(!b){ b = document.createElement('div'); b.className = 'coop-x coop-res'; box.appendChild(b); b.addEventListener('click', e => { if(e.target.closest('[data-close]')) quit(); else if(e.target.closest('[data-again]') && S && !S.again && live().length){ S.again = true; send('again', { g:S.g }); result(); againCheck(); } }); }
    const L = live(), dn = (S.again ? 1 : 0) + L.filter(p => p.again).length;
    b.innerHTML = `<div class="shooting-result-stats"><div><span>TOTAL SCORE</span><strong>${total.toLocaleString()}</strong></div><div><span>${S.win ? 'CLEAR TIME' : 'TIME'}</span><strong>${t}</strong></div></div>
      ${rows.map(x => `<article class="${x.me ? 'me' : ''}${x.left ? ' left' : ''}"><img data-zcc="${x.c.id}" alt=""><div><p><b>${esc(x.name)}</b><small>${x.left ? '途中で退出' : S.over && (x.me ? S.again : x.again) ? 'もう一度！' : esc(x.c.n)}</small></p><strong>${x.r.score.toLocaleString()}</strong><dl><div><dt>コンボ</dt><dd>${v(x, 'combo')}</dd></div><div><dt>ダウン</dt><dd>${v(x, 'down')}</dd></div><div><dt>救助</dt><dd>${v(x, 'help')}</dd></div></dl></div></article>`).join('')}
      <div class="shooting-result-actions"><button type="button" class="sub" data-again${S.again || !L.length ? ' disabled' : ''}>${!L.length ? '仲間が部屋を出ました' : S.again ? `待っています ${dn}/${L.length + 1}` : 'もう一度'}</button><button type="button" class="sub" data-close>戻る</button></div>`;
    faces(b); el.classList.add('is-coop-result', 'show'); el.setAttribute('aria-hidden', 'false');
  }
  function againCheck(){ if(!S || !S.over) return; const L = live(); if(S.host && S.again && L.length && L.every(p => p.again)){ hostStart(); return; } result(); }
  const faces = el => { if(window.CharaCard) window.CharaCard.fillBase(el); };

  // ---------- 待機の画面 ----------
  function status(t){ const e = S && S.root.querySelector('.mt-status'); if(e && e.textContent !== t) e.textContent = t; }
  function room(){
    if(!S || S.g) return; const r = S.root, L = live(), n = L.length + 1, face = (c, name, lv, me) => `<figure class="${me ? 'me' : ''}"><span><img data-zcc="${c.id}" alt=""></span><figcaption>${esc(name)}<small>${esc(c.n)}　Lv.${lv}</small></figcaption></figure>`;
    const list = [{ s:S.slot || 9, h:face(S.card, S.name, S.card.lv, true) }, ...L.map(p => ({ s:p.slot, h:face(p.c, p.name, p.c.lv) }))].sort((a, b) => a.s - b.s).map(x => x.h); while(list.length < MAX) list.push('<figure class="wait"><span>?</span><figcaption>募集中</figcaption></figure>');
    const box = r.querySelector('.mt-vs'); box.innerHTML = list.join(''); faces(box); const go = r.querySelector('[data-start]'); if(go) go.disabled = n < 2;
    if(S.refused || S.hostGone) return; status(S.host ? (n < 2 ? '参加する人を待っています' : n < MAX ? 'もう1人待つことも、このまま始めることもできます' : '3人そろいました') : S.slot ? '募集した人が始めるのを待っています' : '部屋に入っています');
  }
  function connect(){
    const sb = window.zsSupabase, no = S.chNo = (S.chNo || 0) + 1; if(!sb || typeof sb.channel !== 'function'){ status('サーバーにつながっていません'); return; }
    S.ch = sb.channel('zeraphia-multi-room-' + S.code, { config:{ broadcast:{ self:false, ack:false } } });
    S.ch.on('broadcast', { event:'m' }, e => onMessage(e.payload)).subscribe((st, err) => {
      if(!S || S.chNo !== no) return;
      if(st === 'SUBSCRIBED'){ S.joined = true; if(S.host) changed(); else if(!S.g) viaServer(wire('hello', card())); }
      else if(st === 'CHANNEL_ERROR' || st === 'TIMED_OUT'){ status('つながりませんでした。通信状態を確認して、やり直してください'); console.warn('[multi] channel', st, err && err.message); }
    });
  }
  // アプリを離れたら全員止め、戻ったらつなぎ直す
  let hiddenAt = 0;
  async function onVisible(){
    if(!S) return; if(document.hidden){ hiddenAt = now(); if(S.playing && !S.holds.size && K().state && K().state.running) window.openShootingPauseMenu(); return; }
    if(!S.ch || now() - hiddenAt < 1500) return; const sb = window.zsSupabase, old = S.ch; S.joined = false; live().forEach(p => { p.seen = now(); p.tries = 0; }); S.seenHost = S.seenHost && now();
    try{ await Promise.race([sb.removeChannel(old), new Promise(r => setTimeout(r, 400))]); }catch(_){}
    try{ if(sb.realtime && typeof sb.realtime.disconnect === 'function') await sb.realtime.disconnect(); }catch(_){}
    if(!S) return; connect(); if(!S.g && S.opts.onReconnect) S.opts.onReconnect();
  }
  function close(){
    document.removeEventListener('visibilitychange', onVisible); if(!S) return; const s = S, started = !!S.g; s.closing = true; if(!s.going && K()) K().cover(false); try{ send('bye'); if(!s.peers.size) viaServer(wire('bye')); }catch(_){} C.active = false;
    cancelAnimationFrame(s.raf); clearInterval(s.lobbyT); clearInterval(s.startT); setTimeout(() => { s.peers.forEach(p => { try{ p.pc && p.pc.close(); }catch(_){} }); try{ s.ch && window.zsSupabase.removeChannel(s.ch); }catch(_){} }, 250);
    const r = K() && K().root(); if(r){ undress(r, true); r.classList.remove('is-coop'); const p = r.querySelector('#shooting-player'); if(p) p.style.opacity = ''; setTimeout(() => { if(!S) undress(r); }, 2600); } // 結果は、戻る時の白いフェードが終わるまで残す
    s.root.remove(); S = null; if(typeof s.opts.onClose === 'function') s.opts.onClose(started);
  }
  function quit(){ const open = K() && K().root() && K().root().classList.contains('open') && S && S.g; close(); if(open) void window.closeShootingEvent(); }
  const R = '#' + ROOT, PL = R + ' :is(.mt-lobby,.mt-result,.mt-top)', CSS = `
${R}{position:fixed;inset:0;z-index:2147482600;display:flex;flex-direction:column;box-sizing:border-box;padding:calc(env(safe-area-inset-top,0px) + 8px) 8px calc(env(safe-area-inset-bottom,0px) + 8px);background:#f8f3e8 url(images/bg_setting.webp) center/cover;color:#483023;font-family:"Noto Serif JP",serif;-webkit-user-select:none;user-select:none}
${R}.is-play{background:none;pointer-events:none}${R}.is-play :is(.mt-top,.mt-lobby){display:none}${R} .mt-result{pointer-events:auto}${R} [hidden]{display:none!important}${R} *{box-sizing:border-box}${PL} p,${PL} h2{margin:0}
${PL} button{height:46px;padding:0 14px;border:1px solid #b89350;border-radius:4px;background:#fffdf7;color:#483023;font:700 15px/1 "Noto Serif JP",serif;touch-action:manipulation;-webkit-tap-highlight-color:transparent}${PL} button:active{filter:brightness(.93)}${PL} button.ok{border-color:#8d6a2c;background:#8f6b2c;color:#fffdf4}
${R} .mt-x{flex:none;width:40px;height:40px;padding:0;font-size:19px}${R} .mt-top{display:flex;min-height:44px;justify-content:flex-end}
${R} .mt-boss{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;width:min(330px,100%)}${R} .mt-boss button{display:flex;flex-direction:column;align-items:center;gap:4px;height:auto;padding:5px 2px 8px;font-size:12.5px;letter-spacing:-.02em}${R} .mt-boss img{width:100%;height:70px;object-fit:contain}${R} .mt-boss button[aria-pressed=true]{border-color:#8d6a2c;background:#f6e3ad;box-shadow:inset 0 0 0 1px #a37a2e}
#shooting-event-root.is-coop .coop-cv{display:block!important;position:absolute;inset:0;width:100%;height:100%;z-index:13;pointer-events:none}
html body #shooting-event-root.is-coop .shooting-footer.shooting-footer-v1436{height:calc(88px + env(safe-area-inset-bottom,0px))!important;display:flex!important;flex-direction:row!important;justify-content:flex-start!important;gap:8px!important;padding-left:8px!important;padding-right:8px!important}html body #shooting-event-root.is-coop.ui-type-2 .shooting-footer.shooting-footer-v1436{flex-direction:row-reverse!important}html body #shooting-event-root.is-coop.zh-footer .shooting-arena{bottom:calc(88px + env(safe-area-inset-bottom,0px))!important}
html body #shooting-event-root.is-coop :is(.shooting-switch-rail,.zfs-battle){display:none!important}html body #shooting-event-root.is-coop .shooting-footer .shooting-battle-controls{flex:0 0 52px!important;width:52px!important;height:72px!important;min-width:0!important}html body #shooting-event-root.is-coop .shooting-footer .shooting-battle-controls .shooting-battle-menu-btn{flex:none!important;width:52px!important;max-width:52px!important;height:72px!important;min-width:0!important}
#shooting-event-root.is-coop .coop-cv.coop-top{z-index:19}
#shooting-event-root.is-coop .mt-stamps{flex:1;min-width:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}#shooting-event-root.is-coop .mt-stamps button{height:33px;min-width:0;padding:0;border:1px solid var(--zb-gold,#c4a062);border-radius:4px;background:linear-gradient(180deg,#fffefa,#f3e9d6);color:#2e2316;font:700 12.5px/1 "Noto Serif JP",serif;letter-spacing:-.05em;white-space:nowrap;touch-action:manipulation;-webkit-tap-highlight-color:transparent}#shooting-event-root.is-coop .mt-stamps button:active{filter:brightness(.9)}#shooting-event-root.is-coop .mt-stamps button.hot{background:linear-gradient(180deg,#fff1bd,#edc55f);box-shadow:0 0 0 2px rgba(255,226,138,.9),0 0 14px rgba(255,210,100,.9)}
#shooting-event-root.is-coop .coop-peers{position:absolute;left:6px;top:108px;z-index:10;display:flex;flex-direction:column;gap:5px;pointer-events:none}#shooting-event-root.is-coop .coop-peers.over{z-index:21}#shooting-event-root.is-coop .coop-peer{display:flex;align-items:center;gap:6px;box-sizing:border-box;width:124px;padding:3px 7px 3px 3px;border:1px solid rgba(196,160,98,.45);border-radius:20px 5px 5px 20px;background:rgba(255,252,244,.34)}#shooting-event-root.is-coop .coop-peer .fc{flex:none;width:32px;height:32px;overflow:hidden;border:1px solid rgba(196,160,98,.8);border-radius:50%;opacity:.82}#shooting-event-root.is-coop .coop-peer img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 14%}#shooting-event-root.is-coop .coop-peer div{flex:1;min-width:0}#shooting-event-root.is-coop .coop-peer p{margin:0 0 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 11.5px/1.1 "Noto Serif JP",serif;color:#3b2d18;text-shadow:0 0 3px #fff,0 0 3px #fff}#shooting-event-root.is-coop .coop-peer i{display:block;overflow:hidden;border-radius:2px;background:rgba(40,30,16,.32)}#shooting-event-root.is-coop .coop-peer .h{height:7px}#shooting-event-root.is-coop .coop-peer .g{height:4px;margin-top:2px}#shooting-event-root.is-coop .coop-peer u{display:block;width:100%;height:100%;background:#5dab71;opacity:.9;transition:width .15s linear}#shooting-event-root.is-coop .coop-peer .g u{width:0;background:#d6a847}#shooting-event-root.is-coop .coop-peer.full .g u{background:#fff0b0;box-shadow:0 0 6px #ffd867}#shooting-event-root.is-coop .coop-peer.low .h u{background:#e0435a}#shooting-event-root.is-coop .coop-peer.out{filter:grayscale(1);opacity:.6}#shooting-event-root.is-coop .coop-peer.hit .fc{animation:coopHit .35s ease-out}@keyframes coopHit{0%{transform:translateX(-4px);box-shadow:0 0 0 3px rgba(226,40,66,.8)}40%{transform:translateX(4px)}100%{transform:none;box-shadow:none}}
#shooting-event-root.is-coop .coop-hands{position:absolute;inset:0;z-index:14;overflow:hidden;pointer-events:none}#shooting-event-root.is-coop .coop-hands[hidden]{display:none!important}#shooting-event-root.is-coop .coop-hands>*{position:absolute;left:0;top:0;max-width:none;will-change:transform,opacity}
#shooting-event-root.is-coop .mt-say{position:absolute;left:0;right:0;top:36%;z-index:30;overflow:hidden;pointer-events:none}#shooting-event-root.is-coop .sy{position:relative;display:flex;align-items:center;justify-content:center;height:62px;animation:coopSyOut 1.9s linear both}#shooting-event-root.is-coop .sy::before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgba(14,10,6,0) 0%,rgba(14,10,6,.5) 16%,rgba(14,10,6,.64) 50%,rgba(14,10,6,.5) 84%,rgba(14,10,6,0) 100%);transform-origin:0 50%;animation:coopBand .34s cubic-bezier(.16,.84,.32,1) both}#shooting-event-root.is-coop .sy i{position:absolute;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent 4%,rgba(232,196,120,.95) 50%,transparent 96%)}#shooting-event-root.is-coop .sy i:nth-of-type(1){top:5px;animation:coopLineL .6s cubic-bezier(.16,.84,.32,1) both}#shooting-event-root.is-coop .sy i:nth-of-type(2){bottom:5px;animation:coopLineR .6s cubic-bezier(.16,.84,.32,1) both}#shooting-event-root.is-coop .sy b{position:relative;font-family:"Cinzel","Noto Serif JP",serif;font-size:min(25px,calc(66vw / var(--n)));line-height:1.2;font-weight:700;letter-spacing:.16em;text-indent:.16em;white-space:nowrap;color:#fff6e2;text-shadow:0 1px 2px rgba(20,12,4,.9),0 0 12px rgba(255,210,130,.45);animation:coopSyIn 1.9s both}
@keyframes coopBand{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes coopLineL{from{transform:translateX(-100%)}to{transform:none}}@keyframes coopLineR{from{transform:translateX(100%)}to{transform:none}}@keyframes coopSyIn{0%,6%{opacity:0;transform:translateX(46vw);animation-timing-function:cubic-bezier(.16,.84,.3,1)}26%{opacity:1;transform:translateX(5px);animation-timing-function:linear}80%{opacity:1;transform:translateX(-5px);animation-timing-function:cubic-bezier(.6,0,.9,.4)}100%{opacity:0;transform:translateX(-46vw)}}@keyframes coopSyOut{0%,82%{opacity:1}100%{opacity:0}}
#shooting-event-root.is-coop .coop-hold{position:absolute;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;background:rgba(244,239,227,.55);backdrop-filter:blur(6px)}#shooting-event-root.is-coop .coop-hold[hidden]{display:none}#shooting-event-root.is-coop .coop-hold section{display:flex;flex-direction:column;gap:12px;width:min(300px,82vw);padding:26px 22px 20px;background:#fffdf8;box-shadow:0 12px 34px rgba(60,40,10,.25);text-align:center}#shooting-event-root.is-coop .coop-hold p{margin:0 0 6px;font-size:16px;line-height:1.8;color:#5b4527}#shooting-event-root.is-coop .coop-hold button{height:46px;border:1px solid #d9cdb4;background:#fff;color:#5b4527;font:600 14px/1 "Noto Serif JP",serif}
${R} .mt-lobby{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;align-items:center;gap:13px;padding:0 12px 12px;text-align:center}${R} .mt-lobby>*{flex:none}${R} .mt-lobby>:first-child{margin-top:auto}${R} .mt-lobby>:last-child{margin-bottom:auto}${R} .mt-lobby h2{font-size:21px;line-height:1.5}${R} .mt-status{font-size:13.5px;line-height:1.75;color:#5d4322}
${R} .mt-vs{display:flex;align-items:flex-start;justify-content:center;gap:9px;width:min(372px,100%)}${R} .mt-vs .me>span{border-width:2px;border-color:#a37a2e}${R} .mt-vs figure{flex:1;min-width:0;max-width:118px;margin:0}${R} .mt-vs figure>span{display:flex;align-items:center;justify-content:center;aspect-ratio:1;overflow:hidden;padding:4px;border:1px solid #b89350;border-radius:5px;background:rgba(255,253,247,.75);font:600 46px/1 Cinzel,serif;color:#c9ab6c}${R} .mt-vs img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 16%;border-radius:2px}${R} .mt-vs figcaption{margin-top:7px;font-size:14px;line-height:1.5}${R} .mt-vs figcaption small{display:block;font-size:12px;color:#7a5a30}${R} .mt-vs .wait>span{animation:mtWait 2s ease-in-out infinite}@keyframes mtWait{50%{box-shadow:0 0 24px rgba(214,170,70,.75)}}${R} .mt-vs>b{font:600 20px/1 Cinzel,serif;color:#a37a2e}
${R} .mt-lobby .line{width:min(330px,100%);border-color:#05a548;background:#06c755;color:#fff}
${R} .mt-lobby .en{font:600 11px/1 Cinzel,serif;letter-spacing:.34em;color:#8c6a2f}${R} .mt-lobby>button{width:min(330px,100%)}${R} .mt-lobby .ok{height:54px;font-size:18px}${R} .mt-lobby button:disabled{filter:grayscale(1);opacity:.5}${R} .mt-status{min-height:24px}
html body #shooting-event-root #shooting-result.is-coop-result .shooting-result-card>:is(.shooting-result-stats,.shooting-result-breakdown,.shooting-result-rewards,.shooting-result-actions){display:none!important}
html body #shooting-event-root #shooting-result.is-coop-result .coop-res{width:100%}html body #shooting-event-root #shooting-result.is-coop-result .coop-res .shooting-result-stats{margin-bottom:12px!important}html body #shooting-event-root #shooting-result.is-coop-result .coop-res [data-again]:not(:disabled){background:linear-gradient(180deg,#f6e3ad,#e2c079)!important;color:#4a3210!important}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article{display:flex;align-items:center;gap:10px;box-sizing:border-box;width:100%;margin:0 0 7px;padding:8px 10px 8px 8px;border:1px solid rgba(184,147,80,.5);border-radius:5px;background:rgba(255,253,247,.75);text-align:left;color:#483023}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article.me{border-color:#a37a2e;background:rgba(250,236,198,.72)}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article.left{opacity:.6}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article>img{flex:none;width:58px;height:58px;border:1px solid #b89350;border-radius:4px;object-fit:cover;object-position:50% 16%}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article>div{flex:1;min-width:0}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article p{display:flex;align-items:baseline;gap:8px;margin:0;font:700 14px/1.3 "Noto Serif JP",serif}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article small{font-size:12px;font-weight:500;color:#7a5a30;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html body #shooting-event-root #shooting-result.is-coop-result .coop-res article strong{display:block;margin:1px 0 3px;font:700 21px/1.15 Cinzel,serif;color:#5b3d12;font-variant-numeric:tabular-nums}html body #shooting-event-root #shooting-result.is-coop-result .coop-res dl{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:4px;margin:0}html body #shooting-event-root #shooting-result.is-coop-result .coop-res dl div{display:flex;align-items:baseline;gap:4px}html body #shooting-event-root #shooting-result.is-coop-result .coop-res dt{font-size:12.5px;color:#7a5a30;white-space:nowrap}html body #shooting-event-root #shooting-result.is-coop-result .coop-res dd{margin:0;font:700 16px/1 Cinzel,serif}html body #shooting-event-root #shooting-result.is-coop-result .coop-res .shooting-result-actions button:disabled{opacity:.6}`;


  function open(opts){
    if(!K() || !opts || !opts.room) return null; if(S) close();
    const id = Number(opts.chara || window.favoriteId || 1), name = String(opts.name || 'プレイヤー').slice(0, 10), C0 = window.ShootingCharacters, p = K().profile(id) || C0.SHOOTING_CHARACTERS[id], own = C0.getOwnedShootingInstance(id) || {}, lv = Math.max(1, Number(own.characterLevel || own.character_level) || 1);
    const root = document.createElement('div'); root.id = ROOT;
    { const old = document.getElementById('coop-style'); if(!old){ const e = document.createElement('style'); e.id = 'coop-style'; e.textContent = CSS; document.head.appendChild(e); } } // 部屋を閉じても、結果画面が消え切るまで見た目の指定を残す
    root.innerHTML = `<div class="mt-lobby"><p class="en">MULTI BATTLE</p><h2>${esc(BOSSES[0].n)}</h2><div class="mt-vs"></div><p class="mt-status" aria-live="polite"></p>
      ${opts.host ? '<button type="button" class="ok" data-start disabled>バトル開始</button><button type="button" class="line" data-line>LINEで呼ぶ</button>' : ''}<button type="button" data-close>部屋を出る</button></div>`;
    document.body.appendChild(root);
    S = { root, opts, peers:new Map(), id:Math.random().toString(36).slice(2, 10), seq:0, name, host:!!opts.host, slot:opts.host ? 1 : 0, boss:BOSSES[0].id, code:String(opts.room), g:'', openedAt:now(), card:{ lb:Math.max(0, Math.min(4, Number(own.limitBreak ?? own.limit_break) || 0)), id, n:p.name, lv, el:p.element, img:pic(K().image(p), ''), cut:pic(K().cutin(p), ''), ult:p.ultName, type:p.shotType } };
    root.addEventListener('click', e => { const q = s => e.target.closest(s); if(q('[data-close]')) quit(); else if(q('[data-start]')) hostStart(); else if(q('[data-line]')) window.open('https://line.me/R/share?text=' + encodeURIComponent('ゼラフィアで待ってるよ！「巡行」→「マルチプレイ」→「エクリプス」→「参加する」から来てね'), '_blank'); });
    document.addEventListener('visibilitychange', onVisible); room(); connect(); S.lobbyT = setInterval(lobbyTick, 2000); loop(); return true;
  }
  window.openMultiBattle = open;
  window.openMultiTest = () => { if(window.MultiLobby) window.MultiLobby.open(); }; // 管理者パネルのボタンも、同じ入口へ
  window.__coop = () => S;
})();
