/* =========================================================
   build2594: マルチバトルの通信テスト（管理者だけ。管理者パネルの「テスト：マルチ通信」）
   ・2台で同じ部屋に入り、同じ弾幕が同時に出るか・仲間がなめらかに動くか・どれくらい遅れるかを見る。勝敗や報酬はない
   ・つなぎ方は2つ。Supabase Realtime（サーバー経由）で出会い、WebRTC（スマホ同士の直通）が開けばそちらを使う
   ・弾は送らない。部屋を立てた側が「何秒後に・どの弾幕を・どの種で」という合図（cue）だけを送り、2台が同じ計算をする
   ・当たったかどうかは自分の画面で決める
   ・時計は、往復の時間（ping）から相手の時計とのずれを出して、部屋を立てた側に合わせる
   window.openMultiTest()
   build2596: 遊べる形に。攻撃・ボスのHP・左右のコア・復活・勝敗を追加
     与えたダメージは「自分の合計」を位置と一緒に送り続け、2人分を足してボスのHPにする（途中で1通消えても、次で追いつく）
     進行（弾幕・コア・成功と失敗）は部屋を立てた側が決めて送る。勝ち負けは、どちらの画面でも同じ条件で決まる
   build2595: 友達は multi.html?r=番号 のリンクから入る（管理者でなくてよい・ゲームのアカウントは使わない）。openMultiTest({ guest:true, code, name, chara })
   ========================================================= */
(function(){
  'use strict';
  const ROOT = 'multi-test-root', W = 360, H = 600, LEAD = 1300, CUE_EVERY = 3000, POS_MS = 100;
  const BOSS_HP = 8000, SHOT_MS = 125, SHOT = 10, CORE_HP = 320, CORE_DUR = 6500, CORE_Y = 205, CORE_X = { l:58, r:W - 58 }, STUN_MS = 4500, HIT = 20, ULT_MS = 15000, REVIVE_MS = 1800;
  const SIGNS = { l:'左やる！', r:'右やる！', d:'危ない！', h:'助けて！' };
  const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const now = () => performance.now();
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pick = (a, q) => { if(!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * q))]; };
  const ms = v => v == null ? '―' : Math.round(v) + 'ms';
  let S = null; // 1回のテストの状態

  // ---------- 通信 ----------
  function wire(type, d){ return { f: S.id, t: type, s: ++S.seq, d: d || {} }; }
  function viaServer(m){ if(S && S.ch && S.joined){ try{ void S.ch.send({ type:'broadcast', event:'m', payload:m }); S.sent.server++; }catch(_){} } }
  function direct(){ return S && S.fast && S.fast.readyState === 'open' && S.safe && S.safe.readyState === 'open'; }
  function useDirect(){ return direct() && !S.forceServer; }
  function send(type, d, fast){
    const m = wire(type, d);
    if(useDirect()){ try{ (fast ? S.fast : S.safe).send(JSON.stringify(m)); S.sent.direct++; return; }catch(_){} }
    viaServer(m);
  }
  function onMessage(m, path){
    if(!S || !m || m.f === S.id) return;
    if(S.peer && m.f !== S.peer.id) return;              // 3人目は無視
    if(S.peer) S.peer.seen = now();
    const d = m.d || {};
    if(m.t === 'hello' || m.t === 'hi'){
      if(d.host === S.host) { if(m.t === 'hello') setStatus('同じ番号の部屋がもうあります。別の番号で作り直してください'); return; }
      const first = !S.peer;
      S.peer = S.peer || { id:m.f, x:W / 2, y:H - 130, buf:[], lastSeq:0, got:0, lost:0 };
      Object.assign(S.peer, { name:d.name, chara:d.chara, seen:now() });
      loadChara(S.peer);
      if(m.t === 'hello') viaServer(wire('hi', me()));
      if(first){ startPlay(); if(S.app && typeof S.app.onPeer === 'function') S.app.onPeer(); if(S.host) void offer(); }
      return;
    }
    if(!S.peer) return;
    if(m.t === 'rtc'){ void onRtc(d); return; }
    if(m.t === 'ping'){ const p = wire('pong', { a:d.a, b:now(), w:d.w }); if(d.w === 'direct' && direct()) S.fast.send(JSON.stringify(p)); else viaServer(p); return; }
    if(m.t === 'pong'){
      const r = now() - d.a, L = S.rtt[d.w]; L.push({ r, o:d.b - (d.a + now()) / 2 }); if(L.length > 15) L.shift(); S.all[d.w].push(r);
      const best = S.rtt.direct.concat(S.rtt.server).reduce((a, b) => !a || b.r < a.r ? b : a, null);
      S.offset = S.host ? 0 : best.o; S.synced = true; return;
    }
    if(m.t === 'pos'){
      if(!S.host && !S.synced) return;
      peerState(d);
      const p = S.peer, age = Math.max(0, clock() - d.t);
      if(d.n > p.lastSeq){ if(p.lastSeq) p.lost += Math.max(0, Math.min(20, d.n - p.lastSeq - 1)); p.lastSeq = d.n; p.got++; }
      p.buf.push({ t:d.t, x:d.x, y:d.y }); p.buf.sort((a, b) => a.t - b.t); while(p.buf.length > 40) p.buf.shift();
      S.age.push(age); if(S.age.length > 60) S.age.shift(); S.ageAll.push(age); return;
    }
    if(m.t === 'cue'){ if(S.host || S.synced) S.margin.push(d.t0 - clock()); if(S.q && d.g === S.q.g) addCue(d); return; }
    if(m.t === 'hit'){ S.peer.flash = now() + 500; return; }
    if(m.t === 'start'){ if(!S.q || S.q.g !== d.g) newGame(d.g, d.t0); return; }
    if(m.t === 'again'){ if(S.host && S.q && S.q.over) hostStart(); return; }
    if(m.t === 'sig'){ S.peer.sign = { k:d.k, at:now() }; if(d.k === 'd' || d.k === 'h') flash(`${S.peer.name || '仲間'}「${SIGNS[d.k]}」`); return; }
    if(m.t === 'thx'){ S.hearts.push({ at:now(), x:S.my.x }); flash('「ありがとう」が届いた'); return; }
    if(m.t === 'bye'){ setStatus('仲間が部屋を出ました'); S.peer.seen = -1e9; return; }
    const q = S.q; if(!q || q.over) return;
    if(m.t === 'ult'){
      S.ultLag.push(Math.max(0, clock() - d.t));
      let near = q.hp <= 40 && S.cues.some(c => !c.dead); eachBullet(clock(), (x, y) => { if(Math.hypot(x - S.my.x, y - S.my.y) < 75) near = true; });
      clearCues(d.ids); S.ring = { at:now(), x:S.peer.x, y:S.peer.y };
      if(near && !q.down){ flash(`${S.peer.name || '仲間'}が、守ってくれた`, true); send('saved'); } else flash(`${S.peer.name || '仲間'}のULT`);
      return;
    }
    if(m.t === 'saved'){ q.saves++; flash(`${S.peer.name || '仲間'}を守った！`); return; }
    if(m.t === 'revive'){ if(!q.down) return; q.down = false; q.hp = 50; S.safeUntil = now() + 2200; flash(`${S.peer.name || '仲間'}が、起こしてくれた`, true); return; }
    if(m.t === 'core'){ if(d.g === q.g) setCore(d); return; }
    if(m.t === 'coreEnd'){ if(d.g === q.g) endCore(d); return; }
    if(m.t === 'end'){ if(d.g === q.g) finish(d.win); }
  }
  const inviteUrl = () => new URL('multi.html?r=' + S.code, location.href).href;
  const me = () => ({ name:S.name, chara:S.chara, host:S.host });

  async function onRtc(d){
    try{
      if(d.offer){ makePc(); await S.pc.setRemoteDescription(d.offer); const a = await S.pc.createAnswer(); await S.pc.setLocalDescription(a); viaServer(wire('rtc', { answer:S.pc.localDescription })); await drain(); }
      else if(d.answer && S.pc){ await S.pc.setRemoteDescription(d.answer); await drain(); }
      else if(d.ice){ if(S.pc && S.pc.remoteDescription) await S.pc.addIceCandidate(d.ice); else S.ice.push(d.ice); }
    }catch(err){ console.warn('[multi] rtc', err && (err.message || err)); }
  }
  async function drain(){ const q = S.ice.splice(0); for(const c of q){ try{ await S.pc.addIceCandidate(c); }catch(_){} } }
  function makePc(){
    if(S.pc) try{ S.pc.close(); }catch(_){}
    const pc = S.pc = new RTCPeerConnection({ iceServers:STUN });
    pc.onicecandidate = e => { if(e.candidate && S) viaServer(wire('rtc', { ice:e.candidate.toJSON() })); };
    pc.ondatachannel = e => bindDc(e.channel);
    return pc;
  }
  function bindDc(c){ S[c.label === 'fast' ? 'fast' : 'safe'] = c; c.onmessage = e => { try{ onMessage(JSON.parse(e.data), 'direct'); }catch(_){} }; }
  async function offer(){
    if(typeof RTCPeerConnection !== 'function') return;
    try{
      const pc = makePc();
      bindDc(pc.createDataChannel('fast', { ordered:false, maxRetransmits:0 })); bindDc(pc.createDataChannel('safe'));
      await pc.setLocalDescription(await pc.createOffer());
      viaServer(wire('rtc', { offer:pc.localDescription }));
    }catch(err){ console.warn('[multi] offer', err && (err.message || err)); }
  }

  // ---------- 弾幕（時刻だけで位置が決まる） ----------
  const clock = () => now() + (S ? S.offset : 0);        // 部屋を立てた側の時計
  const bossX = t => W / 2 + 84 * Math.sin(t / 2100), BOSS_Y = 104;
  function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function addCue(c){
    if(S.cues.some(q => q.id === c.id)) return;
    const r = rng(c.seed), b = [];
    const shot = (dt, a, v) => b.push({ at:dt, x:bossX(c.t0 + dt), y:BOSS_Y, vx:Math.cos(a) * v, vy:Math.sin(a) * v });
    if(c.p === 0){ const a0 = r() * 6.28, s = r() < .5 ? 1 : -1; for(let i = 0; i < 54; i++) for(let k = 0; k < 2; k++) shot(i * 42, a0 + s * i * .33 + k * Math.PI, 118); }
    else if(c.p === 1){ for(let n = 0; n < 3; n++){ const o = Math.atan2(c.ty - BOSS_Y, c.tx - bossX(c.t0 + n * 520)); for(let i = 0; i < 20; i++) shot(n * 520, o + i * Math.PI / 10, 140); } }
    else for(let n = 0; n < 4; n++){ const gap = Math.floor(r() * 11); for(let i = 0; i < 14; i++) if(i < gap || i > gap + 3) b.push({ at:n * 620, x:(i + .5) * W / 14, y:-8, vx:0, vy:150 }); }
    S.cues.push({ id:c.id, t0:c.t0, p:c.p, b });
  }
  function clearCues(ids){ S.cues.forEach(c => { if(ids.includes(c.id)){ c.dead = now(); } }); }
  function eachBullet(t, fn){
    S.cues.forEach(c => { if(c.dead) return; c.b.forEach(b => { const dt = (t - c.t0 - b.at) / 1000; if(dt < 0) return; const x = b.x + b.vx * dt, y = b.y + b.vy * dt; if(x > -10 && x < W + 10 && y < H + 10 && y > -20) fn(x, y); }); });
  }
  // ---------- 勝負の中身 ----------
  function newGame(g, t0){
    S.q = { g, t0, over:null, hp:100, down:false, peerHp:100, my:{ b:0, k:0, l:0, r:0 }, pe:{ b:0, k:0, l:0, r:0 }, core:null, stun:0, ult:0, saves:0, revives:0, hits:0, rev:0, revAt:0, n:0, last:0 };
    S.cues = []; S.shots = []; S.nextCue = t0 + 400; S.safeUntil = 0; S.ring = null; S.boom = null;
    S.root.querySelector('.mt-result').hidden = true; S.root.querySelector('.mt-flash').hidden = true;
  }
  function hostStart(){ newGame(Math.random().toString(36).slice(2, 8), Math.round(clock() + 3600)); S.startSent = 0; }
  const remain = () => S.q ? Math.max(0, BOSS_HP - S.q.my.b - S.q.pe.b) : BOSS_HP;
  const coreLeft = k => { const q = S.q; return Math.max(0, CORE_HP - (q.my.k === q.core.id ? q.my[k] : 0) - (q.pe.k === q.core.id ? q.pe[k] : 0)); };
  const coreOn = t => !!(S.q && S.q.core && t >= S.q.core.t0);
  function peerState(d){
    const q = S.q; if(!q || d.g !== q.g){ S.peer.ack = ''; return; }
    S.peer.ack = d.g; q.pe.b = Math.max(q.pe.b, d.b || 0);
    if(d.k > q.pe.k) Object.assign(q.pe, { k:d.k, l:0, r:0 });
    if(d.k === q.pe.k){ q.pe.l = Math.max(q.pe.l, d.l || 0); q.pe.r = Math.max(q.pe.r, d.r || 0); }
    if(now() - q.revAt > 900){ if(q.peerHp > 0 && d.h <= 0) flash(`${S.peer.name || '仲間'}が倒れた！ 近づいて起こそう`); q.peerHp = d.h; }
  }
  function setCore(d){ const q = S.q; if(q.core && q.core.id === d.id) return; q.core = d; Object.assign(q.my, { k:d.id, l:0, r:0 }); flash('左右のコアを、手分けして壊せ！'); }
  function endCore(d){
    const q = S.q; if(!q.core || q.core.id !== d.id) return; q.core = null; clearCues(S.cues.map(c => c.id));
    if(d.ok){ q.stun = d.at + STUN_MS; if(!q.down) q.hp = Math.min(100, q.hp + 10); flash('両方こわした！ いまのうちに攻撃！'); }
    else { S.boom = now(); flash('間に合わなかった…'); hurt(40, true); }
  }
  function hurt(v, force){
    const q = S.q, n = now(); if(!q || q.over || q.down || (!force && n < S.safeUntil)) return;
    q.hp = Math.max(0, q.hp - v); q.hits++; S.hits++; S.safeUntil = n + 1100; S.my.flash = n + 500; send('hit');
    if(navigator.vibrate) try{ navigator.vibrate(q.hp ? 40 : 160); }catch(_){}
    if(!q.hp){ q.down = true; q.ult = 0; flash('倒れた… 仲間が来るのを待とう'); }
  }
  function finish(win){
    const q = S.q; if(!q || q.over) return; q.over = win ? 'win' : 'lose'; q.endAt = clock(); clearCues(S.cues.map(c => c.id)); q.core = null; send('end', { g:q.g, win:!!win });
    setTimeout(() => { if(S && S.q === q) result(); }, win ? 1500 : 900);
  }
  function result(){
    const q = S.q, a = q.my.b, b = q.pe.b, sum = Math.max(1, a + b), el = S.root.querySelector('.mt-result'), sec = Math.max(0, (q.endAt - q.t0) / 1000);
    const bar = (name, v, c) => `<div class="rb"><span>${esc(name)}</span><i><u style="width:${Math.round(v / sum * 100)}%;background:${c}"></u></i><b>${Math.round(v / sum * 100)}%</b></div>`;
    el.innerHTML = `<section><h2>${q.over === 'win' ? '二人で、撃破！' : 'あと少し…'}</h2><p>${q.over === 'win' ? `タイム ${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}` : `ボスの残りHP ${Math.ceil(remain() / BOSS_HP * 100)}%`}</p>
      ${bar('あなた', a, '#ffd98a')}${bar(S.peer.name || '仲間', b, '#8fc8ff')}<p class="st">守った ${q.saves}回　起こした ${q.revives}回　被弾 ${q.hits}回</p>
      <button type="button" class="ok" data-again>もう一度</button><div class="two"><button type="button" data-copy>記録をコピー</button><button type="button" data-path hidden></button></div></section>`;
    el.hidden = false; hud();
  }
  function useUlt(){
    const q = S.q; if(!q || q.over || q.down || q.ult < 1 || clock() < q.t0) return; q.ult = 0;
    const t = clock(), ids = S.cues.filter(c => !c.dead && c.t0 < t + 300).map(c => c.id); clearCues(ids); S.ring = { at:now(), x:S.my.x, y:S.my.y };
    if(!coreOn(t)) q.my.b += 150 * (t < q.stun ? 2 : 1);
    send('ult', { t, ids });
  }
  function hostTick(t){
    const q = S.q; if(!S.host) return;
    if(!q){ if(S.synced && now() - S.startAt > 1200) hostStart(); return; }
    if(S.peer.ack !== q.g && now() - (S.startSent || 0) > 700){ S.startSent = now(); send('start', { g:q.g, t0:q.t0 }); }
    if(q.over || t < q.t0) return;
    if(q.core){
      const ok = coreOn(t) && !coreLeft('l') && !coreLeft('r');
      if(ok || t > q.core.t0 + CORE_DUR + 250){ const e = { g:q.g, id:q.core.id, ok, at:Math.round(t) }; send('coreEnd', e); endCore(e); S.nextCue = t + (ok ? STUN_MS - LEAD + 500 : 900); }
      return;
    }
    if(t < S.nextCue) return;
    const half = remain() < BOSS_HP / 2, n = ++q.n, base = { g:q.g, seed:(Math.random() * 4294967296) >>> 0 };
    const cue = (p, t0) => { const aim = Math.random() < .5 && q.peerHp > 0 ? S.peer : S.my, c = Object.assign({ id:++S.cueNo, p, t0:Math.round(t0), tx:Math.round(aim.x), ty:Math.round(aim.y) }, base); addCue(c); send('cue', c); };
    if(n % 4 === 0){ const c = { g:q.g, id:n, t0:Math.round(t + LEAD + 500) }; send('core', c); setCore(c); cue(half ? 0 : 2, c.t0 + 900); S.nextCue = t + 1e6; return; }
    cue(Math.floor(Math.random() * 3), t + LEAD); if(half && n % 2) cue(1, t + LEAD + 900);
    S.nextCue = t + (half ? 2500 : 3000);
  }
  // 自分の弾は自分の画面で当てる。仲間の弾は見た目だけ
  function fight(t, n, dt, live){
    const q = S.q; if(!q || q.over || t < q.t0) return;
    if(!q.down && live) q.ult = Math.min(1, q.ult + dt / ULT_MS);
    if(n - q.last >= SHOT_MS){ q.last = n; if(!q.down) S.shots.push({ x:S.my.x, y:S.my.y - 34, mine:true }); if(live && q.peerHp > 0) S.shots.push({ x:S.peer.x, y:S.peer.y - 34 }); }
    if(!S.host && q.core && t > q.core.t0 + CORE_DUR + 2500) q.core = null; // 終わりの合図が届かなかった時
    const core = coreOn(t), bx = bossX(t);
    S.shots = S.shots.filter(s => {
      s.y -= dt * .78; if(s.y < -10) return false;
      if(core) for(const k of ['l', 'r']) if(s.y <= CORE_Y + 14 && s.y > CORE_Y - 30 && Math.abs(s.x - CORE_X[k]) < 27 && coreLeft(k) > 0){ if(s.mine) q.my[k] += SHOT; S.sparks.push({ x:s.x, y:CORE_Y + 12, at:n }); return false; }
      if(s.y <= BOSS_Y + 26 && Math.abs(s.x - bx) < 46){ if(s.mine && !core){ q.my.b += SHOT * (t < q.stun ? 2 : 1); q.ult = Math.min(1, q.ult + .0012); } S.sparks.push({ x:s.x, y:BOSS_Y + 24, at:n, no:core }); return false; }
      return true;
    });
    if(live && !q.down && q.peerHp <= 0 && n - q.revAt > 900){
      if(Math.hypot(S.peer.x - S.my.x, S.peer.y - S.my.y) < 56){ q.rev += dt / REVIVE_MS; if(q.rev >= 1){ q.rev = 0; q.revAt = n; q.peerHp = 50; q.revives++; send('revive'); flash(`${S.peer.name || '仲間'}を起こした！`); } }
      else q.rev = Math.max(0, q.rev - dt / REVIVE_MS);
    }
    if(remain() <= 0) finish(true); else if(q.down && q.peerHp <= 0 && live) finish(false);
  }

  // ---------- 画面 ----------
  function loadChara(o){ const id = String(o.chara || 1).padStart(2, '0'); if(o.src === id) return; o.src = id; o.img = new Image(); o.img.src = 'images/chara_' + id + '_battle_back.webp'; }
  function flash(text, thanks){
    const el = S.root.querySelector('.mt-flash'); el.innerHTML = '<b>' + esc(text) + '</b>' + (thanks ? '<button type="button" data-thx>ありがとう</button>' : ''); el.hidden = false;
    clearTimeout(S.flashT); S.flashT = setTimeout(() => { el.hidden = true; }, thanks ? 3500 : 1800);
  }
  function setStatus(t){ const e = S && S.root.querySelector('.mt-status'); if(e) e.textContent = t; }
  function drawUnit(g, o, x, y, mine){
    g.save(); const fallen = S.q && (mine ? S.q.down : S.q.peerHp <= 0); g.globalAlpha = fallen ? .35 : mine ? 1 : .68;
    if(o.img && o.img.complete && o.img.naturalWidth){ const h = 84, w = h * o.img.naturalWidth / o.img.naturalHeight; g.drawImage(o.img, x - w / 2, y - h * .42, w, h); }
    else { g.fillStyle = mine ? '#ffe9a8' : '#9fd0ff'; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if((o.flash || 0) > now()){ g.strokeStyle = '#ff5a6e'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 30, 0, 7); g.stroke(); }
    g.fillStyle = mine ? '#d51f2f' : '#4aa8ff'; g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
    const q = S.q, hp = q ? (mine ? q.hp : q.peerHp) : 100;
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x - 24, y + 44, 48, 6); g.fillStyle = hp > 40 ? '#7fd89a' : '#ff7f8f'; g.fillRect(x - 23, y + 45, 46 * Math.max(0, hp) / 100, 4);
    g.font = '700 11px "Noto Serif JP",serif'; g.textAlign = 'center'; g.fillStyle = mine ? '#ffe9a8' : '#bfe0ff'; g.fillText(hp <= 0 ? (mine ? '倒れている' : '起こして！') : mine ? 'あなた' : (o.name || '仲間'), x, y + 63);
    if(hp <= 0){ g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 56, 0, 7); g.stroke(); if(!mine && q.rev > 0){ g.strokeStyle = '#8ff0b0'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 56, -1.57, -1.57 + q.rev * 6.283); g.stroke(); } }
    if(o.sign && now() - o.sign.at < 2200){ const w = 78; g.fillStyle = mine ? '#fff3d2' : '#d9ecff'; g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - 74, w, 25, 7) : g.rect(x - w / 2, y - 74, w, 25); g.fill(); g.fillStyle = '#1c2148'; g.font = '700 13px "Noto Serif JP",serif'; g.fillText(SIGNS[o.sign.k], x, y - 57); }
    g.restore();
  }
  // 仲間は、遅れて届く分だけ「少し前」を見せて、点と点の間をつなぐ
  function peerAt(t){
    const b = S.peer.buf; if(!b.length) return S.peer;
    const q = pick(S.age, .9); S.delay = Math.max(POS_MS + 20, Math.min(700, (q == null ? 200 : q) + POS_MS + 10));
    const v = t - S.delay; let a = b[0], c = b[b.length - 1];
    for(let i = 0; i < b.length - 1; i++) if(b[i].t <= v && b[i + 1].t >= v){ a = b[i]; c = b[i + 1]; break; }
    if(v >= b[b.length - 1].t) a = c = b[b.length - 1]; else if(v <= b[0].t) c = a = b[0];
    const k = c.t > a.t ? (v - a.t) / (c.t - a.t) : 1;
    S.peer.x = a.x + (c.x - a.x) * k; S.peer.y = a.y + (c.y - a.y) * k; return S.peer;
  }
  function frame(){
    if(!S) return;
    S.raf = requestAnimationFrame(frame);
    const t = clock(), n = now(); S.frames.push(n); while(S.frames[0] < n - 1000) S.frames.shift();
    const live = S.peer && n - S.peer.seen < 3000, dt = Math.min(60, n - (S.prev || n)); S.prev = n;
    if(S.playing && live){
      hostTick(t);
      if((S.host || S.synced) && n - S.posAt >= POS_MS){ /* 入った側は、時計が合ってから送る */ S.posAt = n; send('pos', { n:++S.posNo, t:Math.round(t), x:Math.round(S.my.x * 10) / 10, y:Math.round(S.my.y * 10) / 10, ...(S.q ? { g:S.q.g, b:S.q.my.b, h:S.q.hp, k:S.q.my.k, l:S.q.my.l, r:S.q.my.r } : {}) }, true); }
      fight(t, n, dt, live);
    }
    if(S.playing && n - S.pingAt >= 1000){ S.pingAt = n; if(direct()) S.fast.send(JSON.stringify(wire('ping', { a:n, w:'direct' }))); viaServer(wire('ping', { a:n, w:'server' })); }
    const g = S.g, k = S.scale; g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = '#0c1130'; g.fillRect(0, 0, W, H);
    if(S.bg.complete && S.bg.naturalWidth){ const r = Math.max(W / S.bg.naturalWidth, H / S.bg.naturalHeight); g.globalAlpha = .55; g.drawImage(S.bg, (W - S.bg.naturalWidth * r) / 2, 0, S.bg.naturalWidth * r, S.bg.naturalHeight * r); g.globalAlpha = 1; }
    g.strokeStyle = 'rgba(255,224,150,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(W / 2, 150); g.lineTo(W / 2, H); g.stroke();
    if(!S.playing) return;
    const q = S.q, stunned = q && t < q.stun && !q.over, core = coreOn(t);
    const bx = bossX(t);
    if(S.boss.complete && S.boss.naturalWidth){ const h = 132, w = h * S.boss.naturalWidth / S.boss.naturalHeight; g.save(); if(q && q.over === 'win') g.globalAlpha = Math.max(0, 1 - (t - q.endAt) / 1300); const sh = stunned ? Math.sin(n / 30) * 2 : 0; g.drawImage(S.boss, bx - w / 2 + sh, BOSS_Y - h / 2, w, h); g.restore(); } else { g.fillStyle = '#c9a4ff'; g.beginPath(); g.arc(bx, BOSS_Y, 26, 0, 7); g.fill(); }
    if(core){ g.strokeStyle = 'rgba(150,200,255,.85)'; g.lineWidth = 3; g.beginPath(); g.arc(bx, BOSS_Y, 62, 0, 7); g.stroke(); g.fillStyle = 'rgba(110,160,255,.16)'; g.fill(); }
    if(stunned){ g.fillStyle = '#ffe28a'; g.font = '700 15px "Noto Serif JP",serif'; g.textAlign = 'center'; g.fillText('ダメージ2倍', bx, BOSS_Y + 84); }
    if(q && q.core) ['l', 'r'].forEach(k => {
      const x = CORE_X[k], left = core ? coreLeft(k) / CORE_HP : 1, a = core ? 1 : .35 + .2 * Math.sin(n / 90); if(left <= 0) return;
      g.save(); g.globalAlpha = a; g.translate(x, CORE_Y); g.rotate(Math.PI / 4); g.fillStyle = k === 'l' ? '#ff8f6b' : '#6bb8ff'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fillRect(-15, -15, 30, 30); g.strokeRect(-15, -15, 30, 30); g.restore();
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 26, CORE_Y - 36, 52, 6); g.fillStyle = '#ffe28a'; g.fillRect(x - 25, CORE_Y - 35, 50 * left, 4);
    });
    if(core){ const lt = Math.max(0, (q.core.t0 + CORE_DUR - t) / 1000); g.fillStyle = lt < 2 ? '#ff8f9f' : '#fff'; g.font = '700 26px Cinzel,serif'; g.textAlign = 'center'; g.fillText(lt.toFixed(1), W / 2, CORE_Y + 9); }
    g.lineCap = 'round'; [0, 1].forEach(m => { g.strokeStyle = m ? '#fff1b8' : 'rgba(150,205,255,.6)'; g.lineWidth = 3; g.beginPath(); S.shots.forEach(s => { if(!!s.mine === !!m){ g.moveTo(s.x - 5, s.y); g.lineTo(s.x - 5, s.y - 13); g.moveTo(s.x + 5, s.y); g.lineTo(s.x + 5, s.y - 13); } }); g.stroke(); });
    S.sparks = S.sparks.filter(s => n - s.at < 160); S.sparks.forEach(s => { g.fillStyle = s.no ? 'rgba(150,200,255,.8)' : 'rgba(255,240,180,.9)'; g.beginPath(); g.arc(s.x, s.y, 2 + (n - s.at) / 22, 0, 7); g.fill(); });
    if(S.peer) { const p = peerAt(t); drawUnit(g, p, p.x, p.y, false); }
    drawUnit(g, S.my, S.my.x, S.my.y, true);
    S.cues = S.cues.filter(c => t < c.t0 + 8500 && !(c.dead && n - c.dead > 350));
    S.cues.forEach(c => {
      if(t < c.t0 && t > c.t0 - 700){ g.strokeStyle = 'rgba(255,110,130,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(bx, BOSS_Y, 74 - (1 - (c.t0 - t) / 700) * 44, 0, 7); g.stroke(); }
      g.globalAlpha = c.dead ? Math.max(0, 1 - (n - c.dead) / 350) : 1;
      g.fillStyle = ['#ff8fa3', '#ffd27a', '#8fd0ff'][c.p]; g.beginPath();
      c.b.forEach(b => {
        const dt = (t - c.t0 - b.at) / 1000; if(dt < 0) return;
        const x = b.x + b.vx * dt, y = b.y + b.vy * dt; if(x < -10 || x > W + 10 || y > H + 10 || y < -20) return;
        g.moveTo(x + 5.5, y); g.arc(x, y, 5.5, 0, 7);
        if(live && !c.dead && Math.hypot(x - S.my.x, y - S.my.y) < 9) hurt(HIT);
      });
      g.fill(); g.globalAlpha = 1;
    });
    if(S.ring && n - S.ring.at < 600){ const k2 = (n - S.ring.at) / 600; g.strokeStyle = `rgba(255,240,190,${1 - k2})`; g.lineWidth = 10 * (1 - k2) + 1; g.beginPath(); g.arc(S.ring.x, S.ring.y, 20 + k2 * 430, 0, 7); g.stroke(); }
    if(S.boom && n - S.boom < 500){ g.fillStyle = `rgba(255,90,110,${.6 * (1 - (n - S.boom) / 500)})`; g.fillRect(0, 0, W, H); }
    if(q){
      const r = remain() / BOSS_HP; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(14, 12, W - 28, 11); g.fillStyle = r > .5 ? '#e7c87a' : '#ff8a7a'; g.fillRect(15.5, 13.5, (W - 31) * r, 8);
      g.strokeStyle = 'rgba(255,240,200,.7)'; g.lineWidth = 1; g.strokeRect(14, 12, W - 28, 11);
      if(t < q.t0){ const c = Math.ceil((q.t0 - t) / 1000); g.fillStyle = '#fff3d2'; g.textAlign = 'center'; g.font = '700 74px Cinzel,serif'; g.fillText(c > 3 ? '' : String(c), W / 2, H * .5); g.font = '700 15px "Noto Serif JP",serif'; g.fillText('声をかけ合って、倒そう', W / 2, H * .5 + 40); }
    }
    S.hearts = S.hearts.filter(h => n - h.at < 1600);
    S.hearts.forEach(h => { const q = (n - h.at) / 1600; g.globalAlpha = 1 - q; g.fillStyle = '#ff7f9c'; g.font = '46px serif'; g.fillText('♥', h.x, H * .55 - q * 130); g.globalAlpha = 1; });
    if(!live){ g.fillStyle = 'rgba(6,8,24,.7)'; g.fillRect(0, H / 2 - 34, W, 68); g.fillStyle = '#fff'; g.font = '700 16px "Noto Serif JP",serif'; g.fillText('仲間が戻るのを待っています', W / 2, H / 2 + 6); }
    { const u = S.root.querySelector('[data-ult]'), v = q ? q.ult : 0; u.style.setProperty('--u', Math.round(v * 100) + '%'); u.classList.toggle('is-full', v >= 1); }
    if(n - S.hudAt > 400){ S.hudAt = n; hud(); }
  }
  function verdict(d){ return d == null ? '測っています' : d < 260 ? 'とても良い' : d < 420 ? '遊べる' : '厳しい'; }
  function numbers(){
    const s = pick(S.all.server, .5), d = pick(S.all.direct, .5), p = S.peer || { got:0, lost:0 };
    return { mode:useDirect() ? '直通' : 'サーバー経由', rttDirect:d, rttServer:s, delay:S.delay, ult:S.ultLag.length ? S.ultLag[S.ultLag.length - 1] : null,
      lost:p.got + p.lost ? p.lost / (p.got + p.lost) * 100 : null, margin:S.margin.length ? Math.min(...S.margin) : null, fps:S.frames.length };
  }
  function hud(){
    const q = numbers(), el = S.root.querySelector('.mt-hud');
    el.innerHTML = `<span>仲間の遅れ <b>${q.delay == null || !S.age.length ? '―' : (q.delay / 1000).toFixed(2) + '秒'}</b>（${verdict(S.age.length ? q.delay : null)}）</span><span>${q.mode}</span><span>${q.fps}fps</span>`;
    const b = S.root.querySelector('[data-path]'); if(b){ b.hidden = !direct(); b.textContent = S.forceServer ? '直通にする' : 'サーバー経由にする'; }
  }
  function report(){
    const q = numbers(), f = a => a.length ? `中央${ms(pick(a, .5))}・遅い時${ms(pick(a, .95))}（${a.length}回）` : 'なし';
    return ['【マルチ通信テスト】' + (S.host ? '部屋を作った側' : '入った側'), '時間：' + Math.round((now() - S.startAt) / 1000) + '秒', 'いまのつなぎ方：' + q.mode,
      '往復（直通）：' + f(S.all.direct), '往復（サーバー）：' + f(S.all.server), '位置が届くまで：' + f(S.ageAll), '仲間の見た目の遅れ：' + ms(q.delay), 'ULTの遅れ：' + f(S.ultLag),
      '合図の余裕（最小）：' + ms(q.margin), '取りこぼし：' + (q.lost == null ? '―' : q.lost.toFixed(1) + '%'), 'なめらかさ：' + q.fps + 'fps', '被弾：' + S.hits, '勝負：' + (S.q ? (S.q.over || '途中') + '・ボス残り' + Math.round(remain() / BOSS_HP * 100) + '%・守った' + S.q.saves + '・起こした' + S.q.revives : '―'), '送った数：直通' + S.sent.direct + '／サーバー' + S.sent.server, '端末：' + navigator.userAgent.replace(/.*?\(([^)]*)\).*/, '$1')].join('\n');
  }
  function startPlay(){
    S.playing = true; S.startAt = now(); S.nextCue = now() + 2500;
    S.root.classList.add('is-play'); setStatus((S.app ? 'マルチバトル' : '部屋 ' + S.code)); resize();
  }
  function resize(){
    if(!S) return; const box = S.root.querySelector('.mt-field').getBoundingClientRect(), cv = S.cv, dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = Math.max(.2, Math.min(box.width / W, box.height / H)); cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; cv.width = W * s * dpr; cv.height = H * s * dpr; S.scale = s * dpr;
  }
  function join(host, code){
    const sb = window.zsSupabase; if(!sb || typeof sb.channel !== 'function'){ setStatus('サーバーにつながっていません'); return; }
    if(S.ch) try{ sb.removeChannel(S.ch); }catch(_){}
    Object.assign(S, { host, code, joined:false, peer:null });
    S.my.x = host ? W * .32 : W * .68; // build2599: 始まりは左右に分かれて立つ
    if(!S.app){ S.root.querySelector('.mt-code').textContent = host ? code : ''; S.root.querySelector('.mt-invite').hidden = !host; }
    if(host && !S.app) S.root.querySelector('[data-make]').hidden = S.root.querySelector('.mt-lobby .row').hidden = true;
    setStatus('つないでいます…');
    connect();
  }
  function connect(){
    const sb = window.zsSupabase, host = S.host, code = S.code, mine = S.chNo = (S.chNo || 0) + 1;
    S.ch = sb.channel('zeraphia-multi-test2-' + code, { config:{ broadcast:{ self:false, ack:false } } });
    S.ch.on('broadcast', { event:'m' }, e => onMessage(e.payload, 'server')).subscribe((st, err) => {
      if(!S || S.chNo !== mine) return;
      if(st === 'SUBSCRIBED'){ S.joined = true; setStatus(S.app ? 'マルチバトル' : S.peer ? '部屋 ' + code : host ? '仲間を待っています' : '部屋を探しています…'); viaServer(wire('hello', me()));
        clearInterval(S.helloT); S.helloT = setInterval(() => { if(!S || S.peer){ clearInterval(S && S.helloT); return; } viaServer(wire('hello', me())); }, 2000); }
      else if(st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') setStatus('つながりませんでした（' + st + (err && err.message ? '：' + err.message : '') + '）');
    });
  }
  // LINEなどに切り替えて戻った時：スマホが通信を止めていることがあるので、つなぎ直す（仲間や弾幕はそのまま）
  let hiddenAt = 0;
  async function onVisible(){
    if(document.hidden){ hiddenAt = now(); return; }
    if(!S || !S.ch || now() - hiddenAt < 1500) return;
    const sb = window.zsSupabase, old = S.ch; S.joined = false;
    try{ await Promise.race([sb.removeChannel(old), new Promise(r => setTimeout(r, 400))]); }catch(_){}
    try{ if(sb.realtime && typeof sb.realtime.disconnect === 'function') await sb.realtime.disconnect(); }catch(_){}
    if(S) connect();
  }
  function close(){
    document.removeEventListener('visibilitychange', onVisible);
    if(!S) return; const s = S; try{ send('bye'); }catch(_){}
    cancelAnimationFrame(s.raf); clearInterval(s.helloT); clearTimeout(s.flashT); window.removeEventListener('resize', resize);
    setTimeout(() => { try{ s.pc && s.pc.close(); }catch(_){} try{ s.ch && window.zsSupabase.removeChannel(s.ch); }catch(_){} }, 200);
    s.root.remove(); S = null;
  }
  const CSS = `
#${ROOT}{position:fixed;inset:0;z-index:2147482600;display:flex;flex-direction:column;background:#060818;color:#eef0fb;font-family:"Noto Serif JP",serif;-webkit-user-select:none;user-select:none;padding:calc(env(safe-area-inset-top,0px) + 8px) 8px calc(env(safe-area-inset-bottom,0px) + 8px);box-sizing:border-box}
#${ROOT} button,#${ROOT} input{font:700 15px/1 "Noto Serif JP",serif;box-sizing:border-box}
#${ROOT} button{height:46px;padding:0 14px;border:1px solid #d8bd84;border-radius:5px;background:rgba(30,38,86,.9);color:#ffe9b8;touch-action:manipulation}
#${ROOT} button.ok{background:linear-gradient(180deg,#f4f1ff,#cfcbe6);color:#1c2148}
#${ROOT} [hidden]{display:none!important}
#${ROOT} .mt-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none}
#${ROOT} .mt-status{font-size:13px;color:#cfd4ec}
#${ROOT} .mt-top button{height:36px;font-size:13px}
#${ROOT} .mt-lobby{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center}
#${ROOT} .mt-lobby h2{margin:0;font-size:22px;letter-spacing:.08em}
#${ROOT} .mt-lobby p{margin:0;font-size:13.5px;line-height:1.8;color:#d6dbf3}
#${ROOT} .mt-code{min-height:60px;font:700 54px/60px Cinzel,serif;letter-spacing:.16em;color:#ffe6a4}
#${ROOT} .mt-lobby .row{display:flex;gap:8px}
#${ROOT} .mt-lobby input{width:130px;height:46px;border:1px solid #d8bd84;border-radius:5px;background:#fff;color:#1c2148;text-align:center;font-size:22px;letter-spacing:.2em;-webkit-user-select:text;user-select:text}
#${ROOT} .mt-invite{display:flex;flex-direction:column;gap:9px}#${ROOT} .mt-invite .line{width:230px;border-color:#06c755;background:#06c755;color:#fff}
#${ROOT} .mt-field{flex:1;min-height:0;display:none;align-items:center;justify-content:center;position:relative}
#${ROOT}.is-play .mt-field{display:flex}#${ROOT}.is-play .mt-lobby{display:none}
#${ROOT} canvas{display:block;border:1px solid rgba(216,189,132,.6);touch-action:none}
#${ROOT} .mt-flash{position:absolute;left:0;right:0;top:38%;display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 0;background:linear-gradient(90deg,transparent,rgba(10,14,40,.88) 20%,rgba(10,14,40,.88) 80%,transparent);font-size:17px;color:#fff3d2;pointer-events:none}
#${ROOT} .mt-flash button{pointer-events:auto}
#${ROOT} .mt-hud,#${ROOT} .mt-sig,#${ROOT} .mt-foot{display:none;flex:none}
#${ROOT}.is-play .mt-hud{display:flex;flex-wrap:wrap;gap:0 12px;padding:5px 2px;font-size:12px;color:#cfd4ec}#${ROOT} .mt-hud b{color:#ffe6a4}
#${ROOT}.is-play .mt-sig{display:flex;gap:6px;margin-bottom:6px}#${ROOT} .mt-sig button{flex:1;height:40px;padding:0;font-size:13.5px;white-space:nowrap}#${ROOT} .mt-sig button:active{background:#56629c}
#${ROOT}.is-play .mt-foot{display:flex}
#${ROOT} [data-ult]{position:relative;flex:1;height:58px;display:flex;align-items:center;justify-content:center;gap:12px;overflow:hidden;border-radius:29px;background:linear-gradient(90deg,#7c6530 var(--u,0%),rgba(24,30,70,.95) var(--u,0%));color:#d9d3c2}
#${ROOT} [data-ult] span{font:700 22px/1 Cinzel,serif;letter-spacing:.14em}#${ROOT} [data-ult] small{font-size:12.5px;font-weight:500}
#${ROOT} [data-ult].is-full{background:linear-gradient(180deg,#fff6d8,#e5bf62);color:#3a2708;box-shadow:0 0 16px rgba(255,220,130,.75)}
#${ROOT} .mt-face{width:150px;margin:0 auto 20px;padding:4px;border:1px solid #b89350;border-radius:5px;box-shadow:0 0 26px rgba(214,170,70,.4);animation:mtWait 2.4s ease-in-out infinite}#${ROOT} .mt-face img{display:block;width:100%;aspect-ratio:1;object-fit:cover;object-position:50% 16%;border-radius:2px}@keyframes mtWait{50%{box-shadow:0 0 42px rgba(240,205,120,.7)}}
#${ROOT} .mt-result{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,6,20,.72)}
#${ROOT} .mt-result section{width:min(340px,100%);padding:24px 18px 18px;border:1px solid #d8bd84;border-radius:6px;background:#0d1438;text-align:center}
#${ROOT} .mt-result h2{margin:0 0 4px;font-size:26px;letter-spacing:.08em;color:#ffe6a4}#${ROOT} .mt-result p{margin:0 0 14px;font-size:15px}#${ROOT} .mt-result .st{margin:12px 0 16px;font-size:13px;color:#cfd4ec}
#${ROOT} .rb{display:grid;grid-template-columns:88px 1fr 42px;align-items:center;gap:8px;margin-top:7px;font-size:13px}#${ROOT} .rb span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}#${ROOT} .rb i{height:9px;border-radius:5px;background:rgba(255,255,255,.14);overflow:hidden}#${ROOT} .rb u{display:block;height:100%}
#${ROOT} .mt-result button.ok{width:100%;height:50px;font-size:17px}#${ROOT} .mt-result .two{display:flex;gap:7px;margin-top:8px}#${ROOT} .mt-result .two button{flex:1;height:40px;padding:0;font-size:12.5px;white-space:nowrap}`;
  // opts.room があれば、アプリの中の招待（js/multi_lobby.js）から開いた部屋。管理者でなくても開ける
  function open(opts){
    const app = !!(opts && opts.room), guest = !!(opts && (opts.guest || app)), A = window.SasaphiaAdmin; if(!guest && !(A && typeof A.isEnabled === 'function' && A.isEnabled())) return;
    if(S) close();
    const root = document.createElement('div'); root.id = ROOT;
    root.innerHTML = `<style>${CSS}</style><div class="mt-top"><span class="mt-status">マルチバトル（お試し）</span><button type="button" data-close>やめる</button></div>
      <div class="mt-lobby"><h2>マルチバトル（お試し）</h2><p>2人で1体のボスを倒します。<br>部屋を作ると、リンクで友達を呼べます。<br>自分の2台で試す時は、番号を入れて「入る」。</p><div class="mt-code"></div><div class="mt-invite" hidden><button type="button" class="line" data-line>LINEで誘う</button><button type="button" data-link>リンクをコピー</button></div>
        <button type="button" class="ok" data-make>部屋を作る</button><div class="row"><input type="text" inputmode="numeric" maxlength="4" placeholder="番号" aria-label="部屋の番号"><button type="button" data-join>入る</button></div></div>
      <div class="mt-field"><canvas></canvas><div class="mt-flash" hidden></div></div><div class="mt-hud"></div>
      <div class="mt-sig">${Object.keys(SIGNS).map(k => `<button type="button" data-sig="${k}">${SIGNS[k]}</button>`).join('')}</div>
      <div class="mt-foot"><button type="button" data-ult><span>ULT</span><small>2人の弾を消す</small></button></div><div class="mt-result" hidden></div>`;
    document.body.appendChild(root);
    const cv = root.querySelector('canvas'), chara = Number((guest && opts.chara) || window.favoriteId || (window.userProfile && window.userProfile.favorite_char_id) || 1);
    S = { root, cv, g:cv.getContext('2d'), scale:1, id:Math.random().toString(36).slice(2, 10), seq:0, name:String((guest && opts.name) || (window.userProfile && window.userProfile.display_name) || 'プレイヤー').slice(0, 10), chara, host:false, offset:0,
      my:{ chara, x:W / 2, y:H - 130 }, cues:[], cueNo:0, nextCue:0, rtt:{ direct:[], server:[] }, all:{ direct:[], server:[] }, age:[], ageAll:[], margin:[], ultLag:[], sent:{ direct:0, server:0 }, ice:[], hearts:[], frames:[], hits:0,
      q:null, shots:[], sparks:[], bg:new Image(), posNo:0, posAt:0, pingAt:0, hudAt:0, safeUntil:0, ultAt:-1e9, boss:new Image() };
    S.bg.src = 'images/cosmos_bg.webp'; S.boss.src = 'images/cosmos_boss_battle.webp'; loadChara(S.my);
    root.addEventListener('click', e => {
      const q = s => e.target.closest(s);
      if(q('[data-close]')){ close(); if(guest && typeof opts.onClose === 'function') opts.onClose(); }
      else if(q('[data-line]')) window.open('https://line.me/R/share?text=' + encodeURIComponent(app ? opts.line : 'ゼラフィアのマルチ、一緒に試そう！\n' + inviteUrl()), '_blank');
      else if(q('[data-link]')){ const u = inviteUrl(), ok = () => setStatus('リンクをコピーしました'); if(navigator.clipboard) navigator.clipboard.writeText(u).then(ok, () => window.prompt('長押しでコピー', u)); else window.prompt('長押しでコピー', u); }
      else if(q('[data-make]')) join(true, String(1000 + Math.floor(Math.random() * 9000)));
      else if(q('[data-join]')){ const v = root.querySelector('input').value.normalize('NFKC').replace(/\D/g, ''); if(v.length === 4) join(false, v); else setStatus('4けたの番号を入れてください'); }
      else if(q('[data-thx]')){ send('thx'); root.querySelector('.mt-flash').hidden = true; }
      else if(q('[data-path]')){ S.forceServer = !S.forceServer; S.age = []; hud(); }
      else if(q('[data-ult]')) useUlt();
      else if(q('[data-sig]')){ const k = q('[data-sig]').dataset.sig; if(now() - (S.sigAt || 0) < 500) return; S.sigAt = now(); S.my.sign = { k, at:now() }; send('sig', { k }); }
      else if(q('[data-again]')){ if(S.host) hostStart(); else { send('again'); q('[data-again]').textContent = '待っています…'; } }
      else if(q('[data-copy]')){ const t = report(); const ok = () => flash('記録をコピーしました'); if(navigator.clipboard) navigator.clipboard.writeText(t).then(ok, () => window.prompt('長押しでコピー', t)); else window.prompt('長押しでコピー', t); }
    });
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { id:e.pointerId, x:e.clientX, y:e.clientY, mx:S.my.x, my:S.my.y }; try{ cv.setPointerCapture(e.pointerId); }catch(_){} });
    cv.addEventListener('pointermove', e => { if(!drag || e.pointerId !== drag.id || !S || (S.q && S.q.down)) return; const k = W / cv.getBoundingClientRect().width; S.my.x = Math.max(12, Math.min(W - 12, drag.mx + (e.clientX - drag.x) * k)); S.my.y = Math.max(270, Math.min(H - 70, drag.my + (e.clientY - drag.y) * k)); });
    ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { drag = null; }));
    window.addEventListener('resize', resize); document.addEventListener('visibilitychange', onVisible); frame();
    if(app){
      S.app = opts; root.querySelector('.mt-lobby h2').textContent = opts.wait || ''; root.querySelector('.mt-lobby p').innerHTML = opts.note || ''; root.querySelector('.mt-status').textContent = 'マルチバトル';
      ['[data-make]', '.mt-lobby .row', '.mt-code', '[data-link]'].forEach(q => { root.querySelector(q).hidden = true; });
      root.querySelector('.mt-invite').hidden = !(opts.host && opts.line); root.querySelector('[data-line]').textContent = 'LINEで呼ぶ';
      const face = document.createElement('div'); face.className = 'mt-face'; face.innerHTML = `<img data-zcc="${chara}" alt="">`; root.querySelector('.mt-lobby').prepend(face); if(window.CharaCard) window.CharaCard.fillBase(face);
      join(!!opts.host, String(opts.room));
      return { status(t){ if(S && S.app === opts && !S.peer) root.querySelector('.mt-lobby h2').textContent = t; } };
    }
    if(guest){ root.querySelector('[data-make]').hidden = true; root.querySelector('.mt-lobby .row').hidden = true; root.querySelector('.mt-lobby p').innerHTML = 'つながるまで、このまま待ってください'; join(false, String(opts.code)); }
  }
  window.openMultiTest = open;
  window.openMultiBattle = open; // build2599
  window.__multiTestReport = () => S ? { text:report(), n:numbers(), cues:S.cues.map(c => c.id), clock:clock(), my:S.my, peer:S.peer && { x:S.peer.x, y:S.peer.y }, q:S.q, remain:remain(), bossX:bossX(clock()), ult:useUlt, sync:S.synced, bullets:S.cues.flatMap(c => c.b.slice(0, 3).map(b => [c.id, +b.x.toFixed(3), +b.vx.toFixed(3), b.at])) } : null;
})();
