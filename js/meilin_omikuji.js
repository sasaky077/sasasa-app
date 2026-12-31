// =========================================================
// ZERAPHIA build2542 — 正月特別降臨「焔羊の眠り姫」のおみくじ（券1枚で1回。景品は結晶）
// ---------------------------------------------------------
// ・券は正月特別降臨の討伐報酬（1日1回。Aで1枚・Sで2枚）。付与・抽選・結晶の加算はすべてサーバー
//     get_meilin_omikuji_status()            → { ok, tickets, chihaya_rate }
//     draw_meilin_omikuji(p_request_id uuid) → { ok, grade, qty, tickets, gem, is_new }
// ・開発者モードでサーバーがまだ無い間は、端末の中だけで試せる（結晶は増えない）
// ・演出：札は小吉から始まり、羊がぶつかるたびに1つ昇格する。羊が寝たら確定。大吉→超大吉は大羊
//   羊が顔を出す動きと長さは、昇格する時もしない時も同じ（途中で結果が分からないように）
//   筆文字のフォントと札の絵は正月イベントのおみくじ（js/newyear_omikuji.js）の物を使う
// =========================================================
(function(){
  'use strict';
  const ITEM = 'meilin_omikuji_ticket', IMG = 'images/item_meilin_omikuji.webp';
  // 表示用の確率。実際の抽選はサーバー（変える時は両方そろえる）
  // build2550: チハヤ5%（小吉を35→30%に）。サーバーが chihaya_rate を返した時だけ、確率の表に出す（サーバーより先に表示が変わらないように）
  const CHIHAYA = Object.freeze({ grade:'chihaya', name:'チハヤ', qty:0, id:61 });
  const lots = () => { const c = Number(st.chihaya || 0); return c > 0 ? [Object.assign({ w:c }, CHIHAYA)].concat(LOTS.map((x, i) => i === 3 ? Object.assign({}, x, { w:x.w - c }) : x)) : LOTS; };
  const LOTS = Object.freeze([
    { grade:'tokusho',  name:'超大吉', qty:100, w:10 },
    { grade:'daikichi', name:'大吉',   qty:50,  w:20 },
    { grade:'chukichi', name:'中吉',   qty:20,  w:35 },
    { grade:'shokichi', name:'小吉',   qty:10,  w:35 }
  ]);
  const isAdmin = () => !!window.SasaphiaAdmin?.isEnabled?.();
  const st = { tickets:0, chihaya:0, ready:false, local:false };
  let busy = false, reqId = '';
  const toast = m => { if(typeof window.showToast === 'function') window.showToast(m); else alert(m); };
  const missing = e => String(e?.code || '') === 'PGRST202' || String(e?.code || '') === '42883' || /Could not find the function|does not exist/i.test(String(e?.message || ''));
  async function call(name, args){
    const c = window.zsSupabase; if(!c || typeof c.rpc !== 'function') throw new Error('通信の準備ができていません');
    const r = await c.rpc(name, args || {}); if(r?.error) throw r.error; const d = r?.data; return typeof d === 'string' ? JSON.parse(d) : d;
  }
  async function load(){
    if(st.local) return st;
    try{ const d = await call('get_meilin_omikuji_status'); if(d && d.ok !== false){ st.tickets = Math.max(0, Number(d.tickets || 0)); st.chihaya = Math.max(0, Math.min(30, Number(d.chihaya_rate || 0))); st.ready = true; } }
    catch(e){ if(missing(e) && isAdmin()){ st.local = st.ready = true; st.tickets = 4; st.chihaya = 5; } else if(!missing(e)) console.warn('[meilin omikuji] status', e); }
    refresh(); return st;
  }
  function uuid(){ try{ return crypto.randomUUID(); }catch(_){ return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)); } }
  function localDraw(){ let r = Math.random() * 100; const x = lots().find(v => (r -= v.w) < 0) || LOTS[3]; st.tickets--; return { ok:true, grade:x.grade, qty:x.qty, tickets:st.tickets }; }

  async function draw(){
    if(busy) return; if(st.tickets < 1){ toast('おみくじ券がありません'); return; }
    busy = true; refresh(); unlock(); window.NewYearOmikuji?.preload?.();
    try{
      let d = null; reqId = reqId || uuid(); // 通信が切れて押し直しても、同じ番号なら二重に引かない
      if(st.local) d = localDraw();
      else for(let i = 0; i < 3 && !d; i++){ try{ d = await call('draw_meilin_omikuji', { p_request_id:reqId }); }catch(e){ if(i === 2 || missing(e)) throw e; await new Promise(f => setTimeout(f, 700)); } }
      if(!d || d.ok === false){ reqId = ''; toast(d?.error === 'no_ticket' ? 'おみくじ券がありません' : 'おみくじを引けませんでした'); await load(); return; }
      reqId = ''; st.tickets = Math.max(0, Number(d.tickets ?? st.tickets - 1));
      if(window.userProfile && Number.isFinite(Number(d.gem)) && d.gem != null) window.userProfile.gem = Number(d.gem);
      const done = () => { try{ window.updateMainUI?.(); window.updateSummonGemUI?.(); }catch(_){} try{ void window.loadInventoryFromSupabase?.(String(localStorage.getItem('zukan_user_id') || '')); }catch(_){} refresh(); };
      const x = d.grade === 'chihaya' ? CHIHAYA : LOTS.find(v => v.grade === d.grade) || LOTS[3];
      if(d.grade === 'chihaya' && !st.local) try{ void window.syncOwnedCharacterById?.(CHIHAYA.id); }catch(_){} // 所持キャラへすぐ反映
      if(typeof Element.prototype.animate === 'function') play(x, Number(d.qty || x.qty), done, false, d);
      else { toast(x === CHIHAYA ? 'チハヤを手に入れた！' : x.name + '！ 結晶 ×' + (d.qty || x.qty)); done(); }
    }catch(e){ console.warn('[meilin omikuji] draw', e); toast('通信できませんでした。もう一度押してください'); }
    finally{ busy = false; refresh(); }
  }

  // ---------------- 演出 ----------------
  const SND = {}, soundOn = () => { try{ return localStorage.getItem('zeraphia_bgm_enabled') !== 'false'; }catch(_){ return true; } };
  function unlock(){ // iPhoneは、タップした時に一度鳴らしておかないと後から鳴らせない
    if(!soundOn()) return; ['bell','paper','beat','don','win'].forEach(k => { if(SND[k]) return; try{ const a = SND[k] = new Audio('audio/se_newyear_' + k + '.mp3'); a.preload = 'auto'; a.muted = true; a.play()?.then(() => { if(a.muted){ a.pause(); a.currentTime = 0; } }).catch(() => {}); }catch(_){} });
  }
  const se = (k, v, rate) => { const a = SND[k]; if(!a || !soundOn()) return; try{ a.muted = false; a.volume = v; a.playbackRate = rate || 1; a.currentTime = 0; a.play()?.catch(() => {}); }catch(_){} };
  const buzz = v => { try{ navigator.vibrate?.(v); }catch(_){} };
  let show = null;
  function play(result, qty, onDone, demo, info){
    show?.end(false); style(); window.NewYearOmikuji?.preload?.();
    const goal = result.grade === 'chihaya' ? 4 : Math.max(0, 3 - LOTS.findIndex(v => v.grade === result.grade)), RANK = [LOTS[3], LOTS[2], LOTS[1], LOTS[0]]; // 0=小吉 … 3=超大吉
    const root = document.createElement('div'); root.id = 'meilin-draw'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', '焔羊のおみくじ');
    root.innerHTML = '<div class="md-bg"></div><div class="md-rays"></div><div class="md-stage"><img class="md-hime" src="images/raid_enemy_06_battle.webp" alt=""><div class="md-slip"><span class="hd">御神籤</span><div class="gr"></div><div class="pr"><img src="images/icon_gem.webp" alt=""><b></b></div></div></div>' +
      '<div class="md-veil"></div><img class="md-lamb" src="images/meilin_lamb_front.webp" alt=""><div class="md-zzz"><i>z</i><i>z</i><i>z</i></div><img class="md-beast" src="images/meilin_beast.webp" alt=""><div class="md-flash"></div><p class="md-say" aria-live="polite"></p><span class="md-skip">タップで結果へ</span>';
    document.body.appendChild(root);
    const q = c => root.querySelector(c), slip = q('.md-slip'), lamb = q('.md-lamb'), veil = q('.md-veil'), flash = q('.md-flash'), say = q('.md-say'), hime = q('.md-hime');
    const me = show = { dead:false, end(cb){ if(me.dead) return; me.dead = true; root.remove(); if(show === me) show = null; if(cb) try{ onDone && onDone(); }catch(_){} } };
    let skip = false, wakeUp = null, finished = false, secret = false;
    const STOP = {}, wait = ms => new Promise((ok, ng) => { if(me.dead || skip) return ng(STOP); const t = setTimeout(() => { wakeUp = null; me.dead ? ng(STOP) : ok(); }, ms); wakeUp = () => { clearTimeout(t); ng(STOP); }; });
    const an = (el, k, ms, ease, fill) => el.animate(k, { duration:ms, easing:ease || 'ease-out', fill:fill === undefined ? 'forwards' : fill });
    const setRank = n => { const x = RANK[n]; slip.className = 'md-slip r' + n; q('.gr').innerHTML = x.name.split('').map(c => '<i>' + c + '</i>').join(''); q('.pr b').textContent = '結晶 ×' + (n === goal ? qty : x.qty); root.dataset.rank = n; };
    const tell = t => { say.textContent = t; an(say, [{ opacity:0, translate:'0 8px' }, { opacity:1, translate:'0 0' }], 220); };
    const hush = () => an(say, [{ opacity:1 }, { opacity:0 }], 160);

    async function run(){
      // メイリンが鈴を鳴らし、札が降りてくる
      an(hime, [{ opacity:0, scale:.92 }, { opacity:1, scale:1 }], 420); await wait(480);
      se('bell', .8, 1.25); buzz(20); an(hime, [{ rotate:'0deg' }, { rotate:'-4deg' }, { rotate:'4deg' }, { rotate:'0deg' }], 700, 'ease-in-out', 'none'); tell('……羊を、数えましょう'); await wait(1150);
      hush(); an(hime, [{ opacity:1, scale:1 }, { opacity:.16, scale:1.12 }], 420); setRank(0); slip.style.visibility = 'visible'; se('paper', .8);
      an(slip, [{ opacity:0, transform:'translateY(-120vh)' }, { opacity:1, transform:'translateY(14px)', offset:.75 }, { opacity:1, transform:'none' }], 620, 'cubic-bezier(.3,.7,.3,1)'); await wait(1300);
      for(let n = 0; n < 3; n++){
        // 羊が顔を出す：ここまでは、昇格する時もしない時もまったく同じ
        const side = n % 2 ? -1 : 1, W = innerWidth, out = side * (W / 2 + 110), peek = side * (W / 2 - 34), hold = [1150, 1500, 2000][n];
        an(veil, [{ opacity:n ? .35 : 0 }, { opacity:.35 + n * .16 }], 400); lamb.style.visibility = 'visible'; lamb.getAnimations().forEach(a => a.cancel());
        an(lamb, [{ transform:`translate(${out}px,70px) rotate(${side * -8}deg)` }, { transform:`translate(${peek}px,70px) rotate(${side * -14}deg)` }], 420, 'cubic-bezier(.2,1.3,.4,1)'); tell(['羊が一匹……', '羊が二匹……', '羊が、三匹……？'][n]);
        let left = hold, gap = 430; while(left > 0){ buzz(12); se('beat', Math.min(1, .6 + n * .15), 1 + (hold - left) / hold * .3); an(slip, [{ scale:1 }, { scale:1.018 }, { scale:1 }], 240, 'ease-in-out', 'none'); an(lamb, [{ translate:'0 0' }, { translate:`${-side * 7}px -9px` }, { translate:'0 0' }], 260, 'ease-in-out', 'none'); await wait(gap); left -= gap; gap = Math.max(210, gap - 45); }
        if(goal <= n){ await sleepNow(side, peek); return finish(); }
        hush();
        if(n === 2) await giant(); else await bump(side, peek, n + 1);
      }
      if(goal === 4){ secret = true; await chihaya(); }
      finish();
    }
    async function bump(side, peek, n){
      an(lamb, [{ transform:`translate(${peek}px,70px) rotate(${side * -14}deg)` }, { transform:`translate(${peek + side * 26}px,74px) rotate(${side * 6}deg)`, offset:.35 }, { transform:`translate(${side * 66}px,20px) rotate(${side * -20}deg) scale(1.35)` }], 430, 'cubic-bezier(.5,0,.9,.6)'); await wait(430);
      se('don', 1); buzz([40, 30, 60]); an(flash, [{ opacity:.95 }, { opacity:0 }], 420); setRank(n);
      an(slip, [{ transform:`translate(${-side * 38}px,0) rotate(${-side * 9}deg) scale(1.12)` }, { transform:`translate(${side * 14}px,0) rotate(${side * 3}deg) scale(1.03)`, offset:.45 }, { transform:'none' }], 560, 'cubic-bezier(.2,.8,.3,1)');
      an(q('.gr'), [{ scale:2, opacity:0 }, { scale:1, opacity:1 }], 300, 'cubic-bezier(.2,1.3,.4,1)'); spark(n === 2 ? 26 : 14);
      an(lamb, [{ transform:`translate(${side * 66}px,20px) rotate(${side * -20}deg) scale(1.35)` }, { transform:`translate(${side * 150}px,-190px) rotate(${side * 260}deg) scale(1)`, offset:.5 }, { transform:`translate(${side * 280}px,${innerHeight * .6}px) rotate(${side * 520}deg) scale(.9)` }], 900, 'ease-in');
      an(veil, [{ opacity:.5 }, { opacity:.1 }], 300); tell(RANK[n].name + 'に上がった！'); await wait(1450);
    }
    async function giant(){
      const B = q('.md-beast'); an(lamb, [{ opacity:1 }, { opacity:0 }], 180); an(veil, [{ opacity:.67 }, { opacity:.93 }], 300); await wait(520);
      se('don', 1, .7); buzz([30, 60, 30, 60, 30, 60, 200]); an(q('.md-stage'), Array.from({ length:13 }, (_, i) => ({ transform:`translate(${i % 2 ? 5 : -5}px,${i % 3 - 1}px)` })).concat([{ transform:'none' }]), 900, 'linear', 'none');
      B.style.visibility = 'visible'; an(B, [{ transform:'translate(-50%,-50%) scale(.1)', opacity:0 }, { transform:'translate(-50%,-50%) scale(.95)', opacity:1, offset:.42 }, { transform:'translate(-50%,-50%) scale(1.02)', opacity:1, offset:.68 }, { transform:'translate(-50%,-50%) scale(5.6)', opacity:1 }], 1650, 'linear'); await wait(700); se('don', 1, .85); await wait(900);
      setRank(3); root.classList.add('is-god'); B.style.visibility = 'hidden'; se('win', 1); se('bell', .8); buzz([120, 50, 220]); an(flash, [{ opacity:1 }, { opacity:1, offset:.25 }, { opacity:0 }], 1300); an(veil, [{ opacity:.9 }, { opacity:0 }], 200);
      an(slip, [{ transform:'scale(2.4)', opacity:0 }, { transform:'none', opacity:1 }], 620, 'cubic-bezier(.2,1.1,.4,1)'); spark(46); tell('超大吉！！'); await wait(1500);
    }
    async function sleepNow(side, peek){
      hush(); an(lamb, [{ transform:`translate(${peek}px,70px) rotate(${side * -14}deg)` }, { transform:`translate(${peek - side * 18}px,84px) rotate(${side * 22}deg)`, offset:.4 }, { transform:`translate(${peek - side * 26}px,118px) rotate(${side * 84}deg)` }], 900, 'ease-in-out'); await wait(620);
      const z = q('.md-zzz'); z.style.left = `calc(50% + ${peek - side * 50}px)`; z.classList.add('is-on'); tell('……すやすや'); an(veil, [{ opacity:.6 }, { opacity:.12 }], 500); await wait(1050);
    }
    // ---------------- チハヤ：止まる → 墨が落ちる → 筆が画面を塗りつぶす → 目元 → 降臨 ----------------
    async function chihaya(){
      ['images/chara_61_up.webp','images/chara_61_cutin.webp','images/chihaya_brush.webp'].forEach(u => { const i = new Image(); i.src = u; });
      if(root.dataset.rank === '3') await wait(700);
      // ブツッと止まる
      Object.values(SND).forEach(a => { try{ a.pause(); }catch(_){} }); root.getAnimations?.({ subtree:true }).forEach(a => { try{ if(a.playState === 'running') a.pause(); }catch(_){} });
      hush(); lamb.style.visibility = 'hidden'; root.classList.add('is-freeze'); q('.md-skip').hidden = true; await wait(1500);
      // 墨が一滴
      const ink = document.createElement('div'); ink.className = 'md-ink'; ink.innerHTML = '<canvas></canvas><i class="drop"></i><i class="rip"></i><i class="rip"></i><img class="brush" src="images/chihaya_brush.webp" alt="">'; root.appendChild(ink);
      const drop = ink.querySelector('.drop'); an(drop, [{ transform:'translate(-50%,-60vh) scale(.6,1.5)' }, { transform:'translate(-50%,-50%) scale(1)' }], 620, 'cubic-bezier(.6,0,.9,.5)'); await wait(610);
      se('bell', .7, .6); buzz(60); drop.style.visibility = 'hidden'; blot(ink); ink.querySelectorAll('.rip').forEach((e, i) => e.animate([{ transform:'translate(-50%,-50%) scale(.1)', opacity:.9 }, { transform:'translate(-50%,-50%) scale(1)', opacity:0 }], { duration:1300, delay:i * 230, easing:'ease-out', fill:'both' }));
      say.style.zIndex = 9; tell('……墨？'); await wait(1450); hush();
      // 筆が走る
      const W = innerWidth, H = innerHeight, P = [[-.15, .16, 1.15, .06], [1.15, .32, -.15, .5], [-.15, .74, 1.15, .6], [1.15, .86, -.15, .97]];
      for(let i = 0; i < P.length; i++){ se('slash', .95, 1 - i * .06); se('paper', .7); buzz(35); await stroke(ink, P[i].map((v, k) => v * (k % 2 ? H : W)), H * .19, 330 - i * 18); }
      an(ink.querySelector('.brush'), [{ opacity:1 }, { opacity:0 }], 160); const g = pad(ink); g.fillStyle = '#0b0a10'; g.fillRect(0, 0, innerWidth, innerHeight); await wait(520);
      // 目元が3回、近づく
      const cut = document.createElement('div'); cut.className = 'md-cut'; cut.innerHTML = '<img src="images/chara_61_cutin.webp" alt="">'; root.appendChild(cut);
      for(let i = 0; i < 3; i++){ se('beat', 1, .8 + i * .15); se('don', .75 + i * .12, 1 - i * .08); buzz([30 + i * 20]); cut.style.height = [15, 25, 42][i] + 'vh'; an(cut, [{ opacity:1, transform:`translate(${i % 2 ? 60 : -60}px,-50%)` }, { opacity:1, transform:'translate(0,-50%)' }], 180, 'cubic-bezier(.1,.9,.2,1)', 'both'); an(cut.firstChild, [{ transform:`translate(-50%,-36%) scale(${1 + i * .22})` }, { transform:`translate(-50%,-36%) scale(${1.1 + i * .24})` }], 620, 'linear'); await wait([480, 480, 820][i]); }
      descend(); ink.remove(); cut.remove(); await wait(2300);
    }
    function pad(ink){ const cv = ink.querySelector('canvas'); if(cv.width !== innerWidth || cv.height !== innerHeight){ cv.width = innerWidth; cv.height = innerHeight; } return cv.getContext('2d'); }
    function blot(ink){ // 紙に落ちてにじむ、いびつな墨のしみ
      const g = pad(ink), cx = innerWidth / 2, cy = innerHeight * .44, N = 72, seed = Array.from({ length:N }, () => Math.random()), arm = Array.from({ length:N }, (_, i) => .86 + seed[i] * .16 + (seed[i] > .86 ? .28 + seed[(i + 7) % N] * .5 : 0)), dots = Array.from({ length:26 }, () => ({ a:Math.random() * 6.283, d:1.25 + Math.random() * 1.5, r:2 + Math.random() * Math.random() * 11 })); let t0 = 0;
      const step = t => { if(me.dead || !ink.isConnected || ink._go) return; if(!t0) t0 = t; const k = Math.min(1, (t - t0) / 1000), R = 16 + 66 * (1 - Math.pow(1 - k, 3)); g.fillStyle = '#0b0a10';
        g.beginPath(); for(let i = 0; i <= N; i++){ const a = i / N * 6.283, p = R * (1 + (arm[i % N] - 1) * k); const x = cx + Math.cos(a) * p, y = cy + Math.sin(a) * p; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.fill();
        if(k < .3) for(const d of dots){ g.beginPath(); g.arc(cx + Math.cos(d.a) * d.d * 70, cy + Math.sin(d.a) * d.d * 70, d.r, 0, 6.283); g.fill(); }
        if(k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
    }
    function stroke(ink, [ax, ay, bx, by], w, ms){ // 毛のかすれが残る、太いひと筆
      ink._go = true; const g = pad(ink), brush = ink.querySelector('.brush');
      const n = 90, hair = Array.from({ length:n }, (_, i) => ({ o:(i / (n - 1) - .5) * w * 2 + (Math.random() - .5) * 5, a:.72 + Math.random() * .28, r:2.5 + Math.random() * 5, d:Math.random() })), L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
      brush.style.opacity = 1; brush.style.transform = 'none'; let k0 = 0, t0 = 0;
      return new Promise((ok, ng) => { const step = t => {
        if(me.dead || skip) return ng(STOP); if(!t0) t0 = t; const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 1.7), bow = v => Math.sin(v * Math.PI) * w * .22;
        for(const h of hair){ if(h.d > .86 && Math.sin(k * 40 + h.o) > .2) continue; const u = h.o + bow(k0), v = h.o + bow(e); g.strokeStyle = 'rgba(11,10,16,' + h.a + ')'; g.lineWidth = h.r * 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(ax + (bx - ax) * k0 + nx * u, ay + (by - ay) * k0 + ny * u); g.lineTo(ax + (bx - ax) * e + nx * v, ay + (by - ay) * e + ny * v); g.stroke(); }
        const x = ax + (bx - ax) * e, y = ay + (by - ay) * e; brush.style.left = x + 'px'; brush.style.top = y + 'px'; k0 = e; k < 1 ? requestAnimationFrame(step) : ok();
      }; requestAnimationFrame(step); });
    }
    function descend(){ // 降臨（飛ばした時もここから）
      if(root.querySelector('.md-chi')) return; root.classList.remove('is-freeze'); root.classList.add('is-chihaya'); setRank(3); root.dataset.rank = '4'; say.getAnimations().forEach(a => a.cancel()); say.style.opacity = 0; say.textContent = '';
      const c = document.createElement('div'); c.className = 'md-chi'; const isNew = !info || info.is_new !== false;
      c.innerHTML = '<div class="sun"></div><img class="art" src="images/chara_61_up.webp" alt="チハヤ"><div class="gl"></div><div class="nm"><small>' + (isNew ? '新たな仲間' : 'ふたたび、降臨') + '</small><h2><i>チ</i><i>ハ</i><i>ヤ</i></h2><p><span>SR</span>水属性</p></div>'; root.appendChild(c); root.appendChild(flash);
      flash.getAnimations().forEach(a => a.cancel()); an(flash, [{ opacity:1 }, { opacity:1, offset:.22 }, { opacity:0 }], 1500); se('win', 1); se('don', 1, .7); setTimeout(() => { if(!me.dead) se('bell', 1); }, 380); buzz([200, 60, 90, 60, 90, 60, 400]);
      an(c.querySelector('.art'), [{ transform:'translateX(-50%) scale(1.42)', filter:'brightness(2)' }, { transform:'translateX(-50%) scale(1.04)', filter:'brightness(1)', offset:.55 }, { transform:'translateX(-50%) scale(1)', filter:'brightness(1)' }], 2600, 'cubic-bezier(.1,.8,.3,1)');
      c.querySelectorAll('h2 i').forEach((e, i) => { e.animate([{ transform:'scale(4.2)', opacity:0 }, { transform:'scale(.92)', opacity:1, offset:.75 }, { transform:'none', opacity:1 }], { duration:360, delay:620 + i * 240, easing:'cubic-bezier(.5,0,.6,1)', fill:'both' }); setTimeout(() => { if(!me.dead) se('don', .8, 1.1); }, 880 + i * 240); });
      ['small','p'].forEach((t, i) => c.querySelector('.nm > ' + t).animate([{ opacity:0, translate:'0 12px' }, { opacity:1, translate:'0 0' }], { duration:400, delay:i ? 1550 : 480, easing:'ease-out', fill:'both' }));
      for(let i = 0; i < 26; i++){ const e = document.createElement('i'); e.className = 'md-petal' + (i % 3 ? '' : ' is-gold'); e.style.cssText = `left:${Math.random() * 100}%;animation-duration:${(3.6 + Math.random() * 3.4).toFixed(2)}s;animation-delay:-${(Math.random() * 6).toFixed(2)}s`; c.appendChild(e); }
      spark(70); [500, 1000].forEach(t => setTimeout(() => { if(!me.dead) spark(36); }, t));
    }
    function spark(n){ for(let i = 0; i < n; i++){ const e = document.createElement('i'), a = Math.random() * 6.283, d = 90 + Math.random() * 190; e.className = 'md-spark'; root.appendChild(e); an(e, [{ transform:'translate(0,0) scale(1)', opacity:1 }, { transform:`translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.2)`, opacity:0 }], 600 + Math.random() * 500).onfinish = () => e.remove(); } }
    function finish(){
      if(finished || me.dead) return; finished = true; q('.md-skip').hidden = true;
      if(goal === 4 && !root.querySelector('.md-chi')){ root.querySelectorAll('.md-ink,.md-cut').forEach(e => e.remove()); descend(); }
      if(skip && goal < 4){ setRank(goal); slip.style.visibility = 'visible'; slip.getAnimations().forEach(a => a.cancel()); [lamb, q('.md-beast')].forEach(e => { e.style.visibility = 'hidden'; }); veil.getAnimations().forEach(a => a.cancel()); hime.getAnimations().forEach(a => a.cancel()); hime.style.opacity = .16; flash.getAnimations().forEach(a => a.cancel()); q('.md-stage').getAnimations().forEach(a => a.cancel()); hush(); if(goal === 3) root.classList.add('is-god'); se(goal === 3 ? 'win' : 'don', .9); an(slip, [{ transform:'scale(1.5)', opacity:0 }, { transform:'none', opacity:1 }], 340); if(goal > 1) spark(30); }
      if(goal < 4) hush(); const b = document.createElement('div'); b.className = 'md-end'; b.innerHTML = (st.local || demo ? '<p>お試し：何も増えません</p>' : '') + (!demo && st.tickets > 0 ? '<button type="button" class="again">もう1枚引く（残り' + st.tickets + '枚）</button>' : '') + '<button type="button" class="ok">受け取る</button>'; root.appendChild(b); an(b, [{ opacity:0, translate:'0 14px' }, { opacity:1, translate:'0 0' }], 260);
    }
    root.addEventListener('click', e => {
      if(e.target.closest('.ok')){ me.end(true); return; }
      if(e.target.closest('.again')){ me.end(true); void draw(); return; }
      if(!finished && !skip){ skip = true; const w = wakeUp; wakeUp = null; if(w) w(); }
    });
    run().catch(e => { if(e !== STOP) console.warn('[meilin omikuji] play', e); if(me.dead) return;
      // チハヤの時は、飛ばしてもいきなり結果にせず、止まる所から見せる（もう一度タップで飛ばせる）
      if(goal === 4 && !secret){ secret = true; skip = false; veil.getAnimations().forEach(a => a.cancel()); slip.style.visibility = 'visible'; if(root.dataset.rank === undefined) setRank(0); chihaya().catch(() => { skip = true; }).then(() => { if(!me.dead) finish(); }); return; }
      skip = true; finish(); });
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
      #meilin-omikuji .mo-dev{margin:10px 0 0;font-size:11px;color:#7a4a40}
      #meilin-omikuji .mo-dev span{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
      #meilin-omikuji .mo-dev button{width:auto;flex:1 0 28%;height:34px;font-size:12px;border:1px solid #c9a08a;border-radius:4px;background:#fff;color:#5a1c1e}
      #meilin-draw{position:fixed;inset:0;z-index:9800;overflow:hidden;cursor:pointer;background:#1a0c1c;font-family:"Noto Serif JP",serif;color:#fff;user-select:none;-webkit-user-select:none;touch-action:manipulation}
      #meilin-draw .md-bg{position:absolute;inset:0;background:linear-gradient(180deg,rgba(24,10,34,.55),rgba(40,12,26,.72)),url(images/meilin_bg.webp) center/cover}
      #meilin-draw .md-rays{position:absolute;left:50%;top:46%;width:1100px;height:1100px;margin:-550px 0 0 -550px;opacity:0;border-radius:50%;background:repeating-conic-gradient(rgba(255,214,120,.55) 0 7deg,transparent 7deg 18deg);-webkit-mask:radial-gradient(closest-side,#000 0,rgba(0,0,0,.45) 50%,transparent 96%);mask:radial-gradient(closest-side,#000 0,rgba(0,0,0,.45) 50%,transparent 96%);transition:opacity .4s;animation:mdTurn 24s linear infinite}
      #meilin-draw[data-rank="2"] .md-rays{opacity:.5}#meilin-draw.is-god .md-rays{opacity:1}
      #meilin-draw.is-god .md-bg{background:radial-gradient(90% 62% at 50% 44%,#fff0b8 0,#e8963b 36%,#a3301c 72%,#3a0c14 100%)}
      @keyframes mdTurn{to{transform:rotate(360deg)}}
      #meilin-draw .md-stage{position:absolute;inset:0}
      #meilin-draw .md-hime{position:absolute;left:50%;top:44%;width:min(96vw,430px);aspect-ratio:1;object-fit:contain;margin-left:calc(min(96vw,430px) / -2);margin-top:calc(min(96vw,430px) / -2);opacity:0}
      #meilin-draw .md-slip{visibility:hidden;position:absolute;left:50%;top:44%;width:176px;height:470px;margin:-235px 0 0 -88px;color:#1c0f0c;text-align:center;background:url(images/newyear_omikuji_slip.webp) center/100% 100% no-repeat;filter:drop-shadow(0 8px 18px rgba(0,0,0,.45))}
      #meilin-draw .md-slip .hd{position:absolute;left:0;right:0;top:38px;font-size:13px;letter-spacing:.5em;text-indent:.5em;color:#b3202c;font-weight:700}
      #meilin-draw .md-slip .gr{position:absolute;left:0;right:0;top:74px;font:400 96px/1.06 "NYFude","Noto Serif JP",serif}
      #meilin-draw .md-slip .gr i{display:block;font-style:normal}
      #meilin-draw .md-slip.r2 .gr{color:#b0101f}#meilin-draw .md-slip.r3 .gr{color:#b0101f;font-size:78px;top:66px}
      #meilin-draw .md-slip .pr{position:absolute;left:20px;right:20px;bottom:34px;padding-top:11px;border-top:1px solid rgba(179,32,44,.45)}
      #meilin-draw .md-slip .pr img{display:block;width:48px;height:48px;margin:0 auto 4px;object-fit:contain}
      #meilin-draw .md-slip .pr b{font-size:17px}
      #meilin-draw .md-veil{position:absolute;inset:0;background:radial-gradient(circle at 50% 44%,rgba(10,4,16,.25),rgba(8,2,12,.95) 74%);opacity:0;pointer-events:none}
      #meilin-draw .md-lamb{visibility:hidden;position:absolute;left:50%;top:46%;width:150px;height:150px;margin:-75px 0 0 -75px;pointer-events:none;filter:drop-shadow(0 6px 10px rgba(0,0,0,.4))}
      #meilin-draw .md-beast{visibility:hidden;position:absolute;left:50%;top:46%;width:360px;height:360px;pointer-events:none}
      #meilin-draw .md-flash{position:absolute;inset:0;background:#fff8e2;opacity:0;pointer-events:none}
      #meilin-draw .md-zzz{position:absolute;top:48%;opacity:0;pointer-events:none;font:700 26px/1 "Noto Serif JP",serif;color:#dfe6ff}
      #meilin-draw .md-zzz.is-on{opacity:1}#meilin-draw .md-zzz i{display:inline-block;font-style:normal;animation:mdZ 1.5s ease-in-out infinite}#meilin-draw .md-zzz i:nth-child(2){animation-delay:.2s;font-size:20px}#meilin-draw .md-zzz i:nth-child(3){animation-delay:.4s;font-size:15px}
      @keyframes mdZ{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-9px);opacity:1}}
      #meilin-draw .md-say{position:absolute;left:0;right:0;top:calc(44% + 252px);margin:0;text-align:center;font-size:21px;font-weight:700;letter-spacing:.08em;opacity:0;text-shadow:0 2px 4px #000,0 0 12px #000;pointer-events:none}
      #meilin-draw .md-skip{position:absolute;left:0;right:0;bottom:calc(26px + env(safe-area-inset-bottom,0px));text-align:center;font-size:12px;color:#e9d3c4;pointer-events:none}
      #meilin-draw .md-skip[hidden]{display:none}
      #meilin-draw .md-spark{position:absolute;left:50%;top:44%;width:9px;height:9px;margin:-5px;border-radius:50%;background:radial-gradient(circle,#fffbe8 0 30%,#ffb23e 60%,transparent 72%);pointer-events:none}
      #meilin-omikuji .is-chi td{background:linear-gradient(90deg,#fff0c4,#ffe0d6);color:#a3202a!important;font-weight:700}
      #meilin-draw.is-freeze .md-bg,#meilin-draw.is-freeze .md-rays,#meilin-draw.is-freeze .md-stage{filter:grayscale(1) brightness(.62) contrast(1.15)}
      #meilin-draw.is-freeze .md-rays{animation-play-state:paused}
      #meilin-draw .md-ink,#meilin-draw .md-ink canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;display:block!important;opacity:1!important;visibility:visible!important}
      #meilin-draw .md-ink i{position:absolute;left:50%;top:44%;border-radius:50%}
      #meilin-draw .md-ink .drop{width:30px;height:30px;background:#0b0a10;box-shadow:0 0 0 2px rgba(255,255,255,.35)}
      #meilin-draw .md-ink .rip{width:150vmax;height:150vmax;border:5px solid #dcefff;opacity:0;box-sizing:border-box}
      #meilin-draw .md-ink .brush{position:absolute;width:230px;height:auto;margin:-16px 0 0 -30px;opacity:0;filter:drop-shadow(0 10px 18px rgba(0,0,0,.6))}
      #meilin-draw .md-cut{position:absolute;left:0;right:0;top:46%;height:20vh;overflow:hidden;border-top:3px solid #fff;border-bottom:3px solid #fff;box-shadow:0 0 40px rgba(170,220,255,.8);transform:translateY(-50%);opacity:0;background:#fff}
      #meilin-draw .md-cut img{position:absolute;left:50%;top:50%;height:auto;width:max(150vw,75vh);max-width:none;transform:translate(-50%,-36%)}
      #meilin-draw .md-chi{position:absolute;inset:0;overflow:hidden;background:#fbf8f2}
      #meilin-draw .md-chi .art{position:absolute;left:50%;top:0;height:100%;min-width:100%;width:auto;max-width:none;object-fit:cover;object-position:50% 18%;transform:translateX(-50%);transform-origin:50% 26%}
      #meilin-draw .md-chi .gl{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,0) 46%,rgba(18,22,44,.42) 66%,rgba(12,14,30,.9) 100%)}
      #meilin-draw .md-chi .nm{position:absolute;left:0;right:0;bottom:calc(142px + env(safe-area-inset-bottom,0px));text-align:center;color:#fff}
      #meilin-draw .md-chi small{display:block;font-size:16px;font-weight:700;letter-spacing:.3em;text-indent:.3em;text-shadow:0 1px 6px #0b1430}
      #meilin-draw .md-chi h2{margin:4px 0 6px;font:900 74px/1.08 "Noto Serif JP",serif;letter-spacing:.06em;text-indent:.06em;color:#fff;text-shadow:0 0 5px #0f3a66,0 0 20px #57b4f0,0 4px 0 #14294a}
      #meilin-draw .md-chi h2 i{display:inline-block;font-style:normal}
      #meilin-draw .md-chi .nm p{margin:0;font-size:15px;font-weight:700;text-shadow:0 1px 5px #0b1430}
      #meilin-draw .md-chi .nm p span{display:inline-block;margin-right:9px;padding:3px 12px;border-radius:3px;background:linear-gradient(180deg,#ffeaa6,#d79a36);color:#3b1d0d;text-shadow:none}
      #meilin-draw .md-petal{position:absolute;top:-26px;width:16px;height:12px;border-radius:80% 10% 80% 10%;background:linear-gradient(135deg,#fff,#f4a8b4);animation:mdFall linear infinite}
      #meilin-draw .md-petal.is-gold{width:11px;height:11px;border-radius:2px;background:linear-gradient(135deg,#fff4c2,#d9a13a)}
      @keyframes mdFall{to{transform:translate3d(64px,112vh,0) rotate(540deg)}}
      #meilin-draw .md-end{z-index:10;position:absolute;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));width:min(84vw,310px);margin-left:calc(min(84vw,310px) / -2);display:grid;gap:9px;text-align:center}
      #meilin-draw .md-end p{margin:0;font-size:12px;color:#fff}
      #meilin-draw .md-end button{height:48px;border:0;border-radius:6px;font:700 16px/1 "Noto Serif JP",serif;cursor:pointer}
      #meilin-draw .md-end .ok{background:linear-gradient(180deg,#fbe5a6,#cf9a43);color:#3b1d0d}
      #meilin-draw .md-end .again{background:linear-gradient(180deg,#c8333c,#8f1a26);color:#fff}
      html body #daily-raid-root .meilin-chip{display:flex!important;align-items:center;gap:3px;width:auto!important;min-width:0!important;height:36px!important;margin:0!important;padding:0 9px 0 4px!important;border:1px solid #d9a25a!important;border-radius:4px!important;background:#fffaf2!important;color:#5a1c1e!important;-webkit-text-fill-color:#5a1c1e!important;font:700 13px/1 "Noto Serif JP",serif!important;white-space:nowrap!important;writing-mode:horizontal-tb!important;cursor:pointer}
      html body #daily-raid-root .meilin-chip[hidden]{display:none!important}
      html body #daily-raid-root .meilin-chip img{width:26px;height:26px;object-fit:contain}
      html body #daily-raid-root .meilin-chip b{color:#a3202a!important;-webkit-text-fill-color:#a3202a!important}
      html body #daily-raid-root .meilin-chip.has-ticket{background:linear-gradient(180deg,#ffe9b4,#f3c566)!important}
      html body #daily-raid-root .meilin-omi{display:flex!important;align-items:center;gap:10px;width:100%;margin:0 0 8px!important;padding:8px 12px 8px 8px!important;border:1px solid #d9a25a!important;border-radius:4px!important;background:linear-gradient(180deg,#fffaf2,#ffeede)!important;color:#5a1c1e!important;text-align:left;font-family:"Noto Serif JP",serif;cursor:pointer;box-shadow:0 2px 10px rgba(90,30,30,.14)!important}
      html body #daily-raid-root .meilin-omi[hidden]{display:none!important}
      html body #daily-raid-root .meilin-omi img{width:50px;height:50px;object-fit:contain;flex:none}
      html body #daily-raid-root .meilin-omi span{flex:1;min-width:0;font-size:14px;font-weight:700;line-height:1.4;color:#5a1c1e!important;-webkit-text-fill-color:#5a1c1e!important}
      html body #daily-raid-root .meilin-omi small{display:block;font-size:11.5px;font-weight:500;color:#7a4038!important;-webkit-text-fill-color:#7a4038!important}
      html body #daily-raid-root .meilin-omi b{flex:none;font-size:15px;color:#a3202a!important;-webkit-text-fill-color:#a3202a!important}
    `;
    document.head.appendChild(s);
  }
  const rule2 = () => typeof window.isMeilinRaidRule2 === 'function' && window.isMeilinRaidRule2();
  const howTo = () => rule2() ? 'A討伐で券1枚、Sなら2枚' : 'S討伐で券1枚（超は2枚）';
  function html(){
    return '<div class="mo-card" role="dialog" aria-modal="true" aria-label="焔羊のおみくじ"><img src="' + IMG + '" alt=""><h3>焔羊のおみくじ</h3><p class="mo-have">おみくじ券 <b>' + st.tickets + '</b>枚</p>' +
      '<table>' + lots().map(x => '<tr' + (x.grade === 'chihaya' ? ' class="is-chi"' : '') + '><td>' + x.name + '</td><td>' + (x.grade === 'chihaya' ? 'SRキャラクター' : '結晶 ×' + x.qty) + '</td><td>' + x.w + '%</td></tr>').join('') + '</table>' +
      '<p class="mo-note">正月特別降臨：' + howTo() + '</p>' +
      '<button type="button" class="mo-draw"' + (busy || st.tickets < 1 ? ' disabled' : '') + '>' + (st.tickets < 1 ? '券がありません' : '1枚使って引く') + '</button><button type="button" class="mo-close">閉じる</button>' + (isAdmin() ? '<p class="mo-dev">DEV：演出だけ試す<span>' + [CHIHAYA].concat(LOTS).map((x, i) => '<button type="button" data-mo-demo="' + i + '">' + x.name + '</button>').join('') + '</span></p>' : '') + '</div>';
  }
  function open(){
    style(); close(); const r = document.createElement('div'); r.id = 'meilin-omikuji'; r.innerHTML = html(); document.body.appendChild(r);
    r.addEventListener('click', e => { if(e.target === r || e.target.closest('.mo-close')) close(); else if(e.target.closest('.mo-draw')) void draw(); else { const d = e.target.closest('[data-mo-demo]'); if(d && isAdmin()){ unlock(); const x = [CHIHAYA].concat(LOTS)[Number(d.dataset.moDemo)]; play(x, x.qty, null, true); } } });
    void load();
  }
  function close(){ document.getElementById('meilin-omikuji')?.remove(); }
  function refresh(){ const r = document.getElementById('meilin-omikuji'); if(r) r.innerHTML = html(); paint(); }
  // レイドのロビー（レイド情報ページ）の入口。特別レイドの間と、券が残っている間だけ出す
  let isMeilin = false;
  function paint(){
    // 画面上部のボタン（どのタブでも見える）
    const box = document.querySelector('#daily-raid-root .raid-head-right');
    if(box){
      let c = box.querySelector('.meilin-chip');
      if(!c){ c = document.createElement('button'); c.type = 'button'; c.className = 'meilin-chip'; c.innerHTML = '<img src="' + IMG + '" alt=""><span>おみくじ</span><b></b>'; c.addEventListener('click', open); box.insertBefore(c, box.firstChild); }
      c.hidden = !(isMeilin || st.tickets > 0); c.classList.toggle('has-ticket', st.tickets > 0); c.querySelector('b').textContent = '×' + st.tickets; c.setAttribute('aria-label', '焔羊のおみくじ　券' + st.tickets + '枚');
    }
    const b = document.querySelector('#daily-raid-root .meilin-omi'); if(!b) return;
    b.hidden = !(isMeilin || st.tickets > 0); b.querySelector('small').textContent = howTo() + '。' + (st.chihaya > 0 ? '結晶、' + st.chihaya + '%でチハヤ！' : '結晶が最大100個'); b.querySelector('b').textContent = st.tickets > 0 ? st.tickets + '枚' : '確率';
  }
  function mount(root, bossKey){
    const page = root?.querySelector('.daily-raid-info-page'); if(!page) return; style(); isMeilin = bossKey === 'meilin';
    let b = page.querySelector('.meilin-omi');
    if(!b){ b = document.createElement('button'); b.type = 'button'; b.className = 'meilin-omi'; b.innerHTML = '<img src="' + IMG + '" alt=""><span>焔羊のおみくじ<small></small></span><b></b>'; b.addEventListener('click', open); }
    if(page.firstChild !== b) page.insertBefore(b, page.firstChild);
    paint(); if(!st.ready || !st.local) void load();
  }
  window.MeilinOmikuji = Object.freeze({ ITEM, IMG, open, close, mount, load, count:() => st.tickets });
})();
