/* =========================================================
   build2594: マルチバトルの通信テスト（管理者だけ。管理者パネルの「テスト：マルチ通信」）
   ・2台で同じ部屋に入り、同じ弾幕が同時に出るか・仲間がなめらかに動くか・どれくらい遅れるかを見る。勝敗や報酬はない
   ・つなぎ方は2つ。Supabase Realtime（サーバー経由）で出会い、WebRTC（スマホ同士の直通）が開けばそちらを使う
   ・弾は送らない。部屋を立てた側が「何秒後に・どの弾幕を・どの種で」という合図（cue）だけを送り、2台が同じ計算をする
   ・当たったかどうかは自分の画面で決める
   ・時計は、往復の時間（ping）から相手の時計とのずれを出して、部屋を立てた側に合わせる
   window.openMultiTest()
   build2595: 友達は multi.html?r=番号 のリンクから入る（管理者でなくてよい・ゲームのアカウントは使わない）。openMultiTest({ guest:true, code, name, chara })
   ========================================================= */
(function(){
  'use strict';
  const ROOT = 'multi-test-root', W = 360, H = 600, LEAD = 1300, CUE_EVERY = 3000, POS_MS = 100;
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
      if(first){ startPlay(); if(S.host) void offer(); }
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
      const p = S.peer, age = Math.max(0, clock() - d.t);
      if(d.n > p.lastSeq){ if(p.lastSeq) p.lost += Math.max(0, Math.min(20, d.n - p.lastSeq - 1)); p.lastSeq = d.n; p.got++; }
      p.buf.push({ t:d.t, x:d.x, y:d.y }); p.buf.sort((a, b) => a.t - b.t); while(p.buf.length > 40) p.buf.shift();
      S.age.push(age); if(S.age.length > 60) S.age.shift(); S.ageAll.push(age); return;
    }
    if(m.t === 'cue'){ if(S.host || S.synced) S.margin.push(d.t0 - clock()); addCue(d); return; }
    if(m.t === 'hit'){ S.peer.flash = now() + 500; return; }
    if(m.t === 'ult'){ S.ultLag.push(Math.max(0, clock() - d.t)); clearCues(d.ids); flash(`${S.peer.name || '仲間'}が、守ってくれた`, true); return; }
    if(m.t === 'thx'){ S.hearts.push({ at:now(), x:W / 2 }); flash('「ありがとう」が届いた'); return; }
    if(m.t === 'bye'){ setStatus('仲間が部屋を出ました'); S.peer.seen = -1e9; }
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
  function hostTick(t){
    if(!S.host || t < S.nextCue) return;
    S.nextCue = t + CUE_EVERY;
    const n = ++S.cueNo, aim = n % 2 && S.peer ? S.peer : S.my;
    const c = { id:n, p:n % 3, t0:t + LEAD, seed:(Math.random() * 4294967296) >>> 0, tx:Math.round(aim.x), ty:Math.round(aim.y) };
    addCue(c); send('cue', c);
  }

  // ---------- 画面 ----------
  function loadChara(o){ const id = String(o.chara || 1).padStart(2, '0'); if(o.src === id) return; o.src = id; o.img = new Image(); o.img.src = 'images/chara_' + id + '_battle_back.webp'; }
  function flash(text, thanks){
    const el = S.root.querySelector('.mt-flash'); el.innerHTML = '<b>' + esc(text) + '</b>' + (thanks ? '<button type="button" data-thx>ありがとう</button>' : ''); el.hidden = false;
    clearTimeout(S.flashT); S.flashT = setTimeout(() => { el.hidden = true; }, thanks ? 3500 : 1800);
  }
  function setStatus(t){ const e = S && S.root.querySelector('.mt-status'); if(e) e.textContent = t; }
  function drawUnit(g, o, x, y, mine){
    g.save(); if(!mine) g.globalAlpha = .62;
    if(o.img && o.img.complete && o.img.naturalWidth){ const h = 84, w = h * o.img.naturalWidth / o.img.naturalHeight; g.drawImage(o.img, x - w / 2, y - h * .42, w, h); }
    else { g.fillStyle = mine ? '#ffe9a8' : '#9fd0ff'; g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if((o.flash || 0) > now()){ g.strokeStyle = '#ff5a6e'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 30, 0, 7); g.stroke(); }
    g.fillStyle = mine ? '#d51f2f' : '#4aa8ff'; g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
    g.font = '700 11px "Noto Serif JP",serif'; g.textAlign = 'center'; g.fillStyle = mine ? '#ffe9a8' : '#bfe0ff'; g.fillText(mine ? 'あなた' : (o.name || '仲間'), x, y + 58); g.restore();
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
    const live = S.peer && n - S.peer.seen < 3000;
    if(S.playing && live){
      hostTick(t);
      if((S.host || S.synced) && n - S.posAt >= POS_MS){ /* 入った側は、時計が合ってから送る */ S.posAt = n; send('pos', { n:++S.posNo, t:Math.round(t), x:Math.round(S.my.x * 10) / 10, y:Math.round(S.my.y * 10) / 10 }, true); }
    }
    if(S.playing && n - S.pingAt >= 1000){ S.pingAt = n; if(direct()) S.fast.send(JSON.stringify(wire('ping', { a:n, w:'direct' }))); viaServer(wire('ping', { a:n, w:'server' })); }
    const g = S.g, k = S.scale; g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = '#0c1130'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(170,185,255,.13)'; g.lineWidth = 1; g.beginPath(); for(let i = 1; i < 6; i++){ g.moveTo(i * 60, 0); g.lineTo(i * 60, H); } for(let i = 1; i < 10; i++){ g.moveTo(0, i * 60); g.lineTo(W, i * 60); } g.stroke();
    g.strokeStyle = 'rgba(255,224,150,.3)'; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
    if(!S.playing) return;
    // 2台の時計が合っているか：同じ瞬間に、同じ数字で輪が広がる
    const beat = Math.floor(t / 1000), ph = ((t % 1000) + 1000) % 1000 / 1000;
    g.strokeStyle = `rgba(255,224,150,${(1 - ph) * .9})`; g.lineWidth = 3; g.beginPath(); g.arc(W - 30, 32, 8 + ph * 20, 0, 7); g.stroke();
    g.fillStyle = '#ffe9a8'; g.font = '700 19px Cinzel,serif'; g.textAlign = 'center'; g.fillText(String(((beat % 10) + 10) % 10), W - 30, 39);
    const bx = bossX(t);
    if(S.boss.complete && S.boss.naturalWidth){ const h = 132, w = h * S.boss.naturalWidth / S.boss.naturalHeight; g.drawImage(S.boss, bx - w / 2, BOSS_Y - h / 2, w, h); } else { g.fillStyle = '#c9a4ff'; g.beginPath(); g.arc(bx, BOSS_Y, 26, 0, 7); g.fill(); }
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
        if(!c.dead && n > S.safeUntil && Math.hypot(x - S.my.x, y - S.my.y) < 9){ S.safeUntil = n + 1100; S.my.flash = n + 500; S.hits++; send('hit'); if(navigator.vibrate) try{ navigator.vibrate(40); }catch(_){} }
      });
      g.fill(); g.globalAlpha = 1;
    });
    S.hearts = S.hearts.filter(h => n - h.at < 1600);
    S.hearts.forEach(h => { const q = (n - h.at) / 1600; g.globalAlpha = 1 - q; g.fillStyle = '#ff7f9c'; g.font = '46px serif'; g.fillText('♥', h.x, H * .55 - q * 130); g.globalAlpha = 1; });
    if(!live){ g.fillStyle = 'rgba(6,8,24,.7)'; g.fillRect(0, H / 2 - 34, W, 68); g.fillStyle = '#fff'; g.font = '700 16px "Noto Serif JP",serif'; g.fillText('仲間が戻るのを待っています', W / 2, H / 2 + 6); }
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
    el.innerHTML = `<div class="big"><span>仲間の遅れ</span><b>${q.delay == null || !S.age.length ? '―' : (q.delay / 1000).toFixed(2) + '秒'}</b><em>${verdict(S.age.length ? q.delay : null)}</em></div>
      <div class="sm"><span>${q.mode}</span><span>往復 直通 ${ms(q.rttDirect)}／サーバー ${ms(q.rttServer)}</span><span>取りこぼし ${q.lost == null ? '―' : q.lost.toFixed(1) + '%'}</span><span>ULTの遅れ ${ms(q.ult)}</span><span>${q.fps}fps</span><span>被弾 ${S.hits}</span></div>`;
    const b = S.root.querySelector('[data-path]'); b.hidden = !direct(); b.textContent = S.forceServer ? '直通にする' : 'サーバー経由にする';
  }
  function report(){
    const q = numbers(), f = a => a.length ? `中央${ms(pick(a, .5))}・遅い時${ms(pick(a, .95))}（${a.length}回）` : 'なし';
    return ['【マルチ通信テスト】' + (S.host ? '部屋を作った側' : '入った側'), '時間：' + Math.round((now() - S.startAt) / 1000) + '秒', 'いまのつなぎ方：' + q.mode,
      '往復（直通）：' + f(S.all.direct), '往復（サーバー）：' + f(S.all.server), '位置が届くまで：' + f(S.ageAll), '仲間の見た目の遅れ：' + ms(q.delay), 'ULTの遅れ：' + f(S.ultLag),
      '合図の余裕（最小）：' + ms(q.margin), '取りこぼし：' + (q.lost == null ? '―' : q.lost.toFixed(1) + '%'), 'なめらかさ：' + q.fps + 'fps', '被弾：' + S.hits, '送った数：直通' + S.sent.direct + '／サーバー' + S.sent.server, '端末：' + navigator.userAgent.replace(/.*?\(([^)]*)\).*/, '$1')].join('\n');
  }
  function startPlay(){
    S.playing = true; S.startAt = now(); S.nextCue = now() + 2500;
    S.root.classList.add('is-play'); setStatus('部屋 ' + S.code); resize();
  }
  function resize(){
    if(!S) return; const box = S.root.querySelector('.mt-field').getBoundingClientRect(), cv = S.cv, dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = Math.max(.2, Math.min(box.width / W, box.height / H)); cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; cv.width = W * s * dpr; cv.height = H * s * dpr; S.scale = s * dpr;
  }
  function join(host, code){
    const sb = window.zsSupabase; if(!sb || typeof sb.channel !== 'function'){ setStatus('サーバーにつながっていません'); return; }
    if(S.ch) try{ sb.removeChannel(S.ch); }catch(_){}
    Object.assign(S, { host, code, joined:false, peer:null });
    S.root.querySelector('.mt-code').textContent = host ? code : '';
    S.root.querySelector('.mt-invite').hidden = !host;
    if(host) S.root.querySelector('[data-make]').hidden = S.root.querySelector('.mt-lobby .row').hidden = true;
    setStatus('つないでいます…');
    connect();
  }
  function connect(){
    const sb = window.zsSupabase, host = S.host, code = S.code, mine = S.chNo = (S.chNo || 0) + 1;
    S.ch = sb.channel('zeraphia-multi-test-' + code, { config:{ broadcast:{ self:false, ack:false } } });
    S.ch.on('broadcast', { event:'m' }, e => onMessage(e.payload, 'server')).subscribe((st, err) => {
      if(!S || S.chNo !== mine) return;
      if(st === 'SUBSCRIBED'){ S.joined = true; setStatus(S.peer ? '部屋 ' + code : host ? '仲間を待っています' : '部屋を探しています…'); viaServer(wire('hello', me()));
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
#${ROOT} .mt-hud{flex:none;display:none;padding:6px 2px;font-size:11.5px;color:#cfd4ec}#${ROOT}.is-play .mt-hud,#${ROOT}.is-play .mt-foot{display:block}
#${ROOT} .mt-hud .big{display:flex;align-items:baseline;gap:9px;font-size:13px}#${ROOT} .mt-hud .big b{font:700 23px/1.1 Cinzel,serif;color:#ffe6a4}#${ROOT} .mt-hud .big em{font-style:normal;font-weight:700;color:#9fe3b4}
#${ROOT} .mt-hud .sm{display:flex;flex-wrap:wrap;gap:1px 11px;margin-top:3px}
#${ROOT} .mt-foot{display:none;flex:none}#${ROOT}.is-play .mt-foot{display:flex;gap:7px}
#${ROOT} .mt-foot button{flex:1;padding:0 4px;font-size:13px;white-space:nowrap}`;
  function open(opts){
    const guest = !!(opts && opts.guest), A = window.SasaphiaAdmin; if(!guest && !(A && typeof A.isEnabled === 'function' && A.isEnabled())) return;
    if(S) close();
    const root = document.createElement('div'); root.id = ROOT;
    root.innerHTML = `<style>${CSS}</style><div class="mt-top"><span class="mt-status">マルチ通信テスト</span><button type="button" data-close>やめる</button></div>
      <div class="mt-lobby"><h2>マルチ通信テスト</h2><p>部屋を作ると、リンクで友達を呼べます。<br>自分の2台で試す時は、番号を入れて「入る」。</p><div class="mt-code"></div><div class="mt-invite" hidden><button type="button" class="line" data-line>LINEで誘う</button><button type="button" data-link>リンクをコピー</button></div>
        <button type="button" class="ok" data-make>部屋を作る</button><div class="row"><input type="text" inputmode="numeric" maxlength="4" placeholder="番号" aria-label="部屋の番号"><button type="button" data-join>入る</button></div></div>
      <div class="mt-field"><canvas></canvas><div class="mt-flash" hidden></div></div><div class="mt-hud"></div>
      <div class="mt-foot"><button type="button" class="ok" data-ult>ULT（弾を消す）</button><button type="button" data-path hidden></button><button type="button" data-copy>記録をコピー</button></div>`;
    document.body.appendChild(root);
    const cv = root.querySelector('canvas'), chara = Number((guest && opts.chara) || window.favoriteId || (window.userProfile && window.userProfile.favorite_char_id) || 1);
    S = { root, cv, g:cv.getContext('2d'), scale:1, id:Math.random().toString(36).slice(2, 10), seq:0, name:String((guest && opts.name) || (window.userProfile && window.userProfile.display_name) || 'プレイヤー').slice(0, 10), chara, host:false, offset:0,
      my:{ chara, x:W / 2, y:H - 110 }, cues:[], cueNo:0, nextCue:0, rtt:{ direct:[], server:[] }, all:{ direct:[], server:[] }, age:[], ageAll:[], margin:[], ultLag:[], sent:{ direct:0, server:0 }, ice:[], hearts:[], frames:[], hits:0,
      posNo:0, posAt:0, pingAt:0, hudAt:0, safeUntil:0, ultAt:-1e9, boss:new Image() };
    S.boss.src = 'images/cosmos_boss_battle.webp'; loadChara(S.my);
    root.addEventListener('click', e => {
      const q = s => e.target.closest(s);
      if(q('[data-close]')){ close(); if(guest && typeof opts.onClose === 'function') opts.onClose(); }
      else if(q('[data-line]')) window.open('https://line.me/R/share?text=' + encodeURIComponent('ゼラフィアのマルチ、一緒に試そう！\n' + inviteUrl()), '_blank');
      else if(q('[data-link]')){ const u = inviteUrl(), ok = () => setStatus('リンクをコピーしました'); if(navigator.clipboard) navigator.clipboard.writeText(u).then(ok, () => window.prompt('長押しでコピー', u)); else window.prompt('長押しでコピー', u); }
      else if(q('[data-make]')) join(true, String(1000 + Math.floor(Math.random() * 9000)));
      else if(q('[data-join]')){ const v = root.querySelector('input').value.normalize('NFKC').replace(/\D/g, ''); if(v.length === 4) join(false, v); else setStatus('4けたの番号を入れてください'); }
      else if(q('[data-thx]')){ send('thx'); root.querySelector('.mt-flash').hidden = true; }
      else if(q('[data-path]')){ S.forceServer = !S.forceServer; S.age = []; hud(); }
      else if(q('[data-ult]')){ if(now() - S.ultAt < 4000) return; S.ultAt = now(); const t = clock(), ids = S.cues.filter(c => !c.dead && c.t0 < t + 200).map(c => c.id); clearCues(ids); send('ult', { t, ids }); flash('弾を消した'); }
      else if(q('[data-copy]')){ const t = report(); const ok = () => flash('記録をコピーしました'); if(navigator.clipboard) navigator.clipboard.writeText(t).then(ok, () => window.prompt('長押しでコピー', t)); else window.prompt('長押しでコピー', t); }
    });
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { id:e.pointerId, x:e.clientX, y:e.clientY, mx:S.my.x, my:S.my.y }; try{ cv.setPointerCapture(e.pointerId); }catch(_){} });
    cv.addEventListener('pointermove', e => { if(!drag || e.pointerId !== drag.id || !S) return; const k = W / cv.getBoundingClientRect().width; S.my.x = Math.max(12, Math.min(W - 12, drag.mx + (e.clientX - drag.x) * k)); S.my.y = Math.max(150, Math.min(H - 20, drag.my + (e.clientY - drag.y) * k)); });
    ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { drag = null; }));
    window.addEventListener('resize', resize); document.addEventListener('visibilitychange', onVisible); frame();
    if(guest){ root.querySelector('[data-make]').hidden = true; root.querySelector('.mt-lobby .row').hidden = true; root.querySelector('.mt-lobby p').innerHTML = 'つながるまで、このまま待ってください'; join(false, String(opts.code)); }
  }
  window.openMultiTest = open;
  window.__multiTestReport = () => S ? { text:report(), n:numbers(), cues:S.cues.map(c => c.id), clock:clock(), my:S.my, peer:S.peer && { x:S.peer.x, y:S.peer.y }, bullets:S.cues.flatMap(c => c.b.slice(0, 3).map(b => [c.id, +b.x.toFixed(3), +b.vx.toFixed(3), b.at])) } : null;
})();
