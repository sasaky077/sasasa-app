// =========================================================
// ZERAPHIA build2323 — トレジャーハンター（1人1回きりの結晶ゲーム）
// ---------------------------------------------------------
// ルール：100マスのパネルをめくる。リセット＝全パネルを伏せて並べ直す（結晶と進み具合はそのまま）。どくろ＝終了。
//   STAGE1：結晶×1 97枚・リセット2・どくろ1／STAGE2：結晶×2 96枚・リセット2・どくろ2／STAGE3：結晶×3 95枚・リセット2・どくろ3
//   STAGE1・2は、そのステージで結晶を100個集めたらクリアして次へ（STAGE1は結晶97枚なので、リセットを引かないとクリアできない）。
//   STAGE3はどくろを引くまで続く。合計1000個に届いたら COMPLETE で終了（最後の1枚は1000個ちょうどに切り詰める）。
//
// build2323：めくるたびにサーバーが決める作り（ズルができない）。
//   ・100枚の本当の並びは、ステージの始まりとリセットのたびにサーバーが決めて保存する。端末には送らない。
//   ・端末は「何番のマスをめくったか」だけ送る。サーバーがそのマスの中身を返し、結晶はその場でサーバーが付与する。
//   ・リセット／どくろの時だけ、終わった並びを全部返す（全オープンで見える「どくろの場所」は本物）。
//   ・同じマスを2回めくる・終わった後にめくる・同時に連打する、はサーバーで弾く（行ロック）。
//   RPC（仕様は treasure_hunter_gpt_prompt.txt）：
//     get_treasure_hunter()            → { ok, status:'none'|'playing'|'done', stage, prog, gems, board:[{i,t}], gem }
//     start_treasure_hunter()          → 同上（status:'playing'。もう始めていれば今の状態を返す）
//     flip_treasure_hunter(p_cell int) → { ok, t:'G'|'R'|'S', add, gems, stage, prog, event:null|'clear'|'complete', status, reveal, gem }
//        reveal：R／S の時だけ、終わった並びの100文字（'G'/'R'/'S'。マス番号順）。gem：付与後の結晶残高。
//   練習は、同じ仕組みを端末の中だけで動かす（報酬なし）。
// ・お知らせのリンク target:'treasure_hunter' から開く。
// ・build2433：🎄クリスマス版「クリスマス・トレジャー」（edition:'xmas'）。12/25の聖夜のログインボーナスで挑戦権（1回）。
//   遊べるのは 12/31 23:59（JST）まで。ルール・報酬（最大1000個）は通常版と同じで、見た目だけクリスマス仕様。
//   openTreasureHunter({ edition:'xmas' }) で開く。RPCは get/start/flip_treasure_hunter_xmas（通常版とは別の記録）。
//   get は挑戦権が無ければ status:'no_ticket'、期限切れなら status:'expired' を返す（xmas_treasure_gpt_prompt.txt）。
// =========================================================
(function(){
  'use strict';

  const NEED = 100, STAGES = 3, PANELS = 100, MAX_GEMS = 1000;
  // ステージごと：mult＝結晶1枚の数、gems/resets/skulls＝100枚の内訳
  const STAGE_DEF = [
    { mult:1, gems:97, resets:2, skulls:1 },
    { mult:2, gems:96, resets:2, skulls:2 },
    { mult:3, gems:95, resets:2, skulls:3 }
  ];
  const stDef = st => STAGE_DEF[Math.min(st, STAGES - 1)];
  // build2433：版ごとの違い（サーバーの記録・題名・見た目）
  const EDITIONS = {
    default: { rpc:{ get:'get_treasure_hunter', start:'start_treasure_hunter', flip:'flip_treasure_hunter' },
      title:'トレジャーハンター', en:'TREASURE HUNTER', theme:'' },
    xmas: { rpc:{ get:'get_treasure_hunter_xmas', start:'start_treasure_hunter_xmas', flip:'flip_treasure_hunter_xmas' },
      title:'クリスマス・トレジャー', en:'CHRISTMAS TREASURE', theme:'th-xmas', deadline:'2026-12-31T23:59:59+09:00' }
  };
  let ED = EDITIONS.default;

  function sb(){ return window.zsSupabase || null; }
  function toast(m){ if(typeof window.showToast === 'function') window.showToast(m); }
  function parse(d){ if(typeof d === 'string'){ try{ return JSON.parse(d); }catch(_){ return null; } } return Array.isArray(d) ? (d[0] || null) : d; }
  function isMissingRpc(err){
    const code = String(err && err.code || ''), msg = String(err && (err.message || err) || '');
    return code === 'PGRST202' || code === '42883' || /Could not find the function|does not exist/i.test(msg);
  }
  function shuffled(a){ for(let i = a.length - 1; i > 0; i--){ const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; }
  function makeArrangement(st){ const d = stDef(st); return shuffled([].concat(Array(d.skulls).fill('S'), Array(d.resets).fill('R'), Array(d.gems).fill('G'))); }

  // ---------- エンジン（本番＝サーバー／練習＝端末の中で同じ動き） ----------
  // 練習：サーバーの flip と同じ決め方
  function practiceEngine(){
    const st = { status:'playing', stage:0, prog:0, gems:0, arr:makeArrangement(0), opened:[] };
    const view = () => ({ ok:true, status:st.status, stage:st.stage, prog:st.prog, gems:st.gems, board:st.opened.map(i => ({ i, t:st.arr[i] })) });
    return {
      practice: true,
      state: async () => view(),
      flip: async cell => {
        cell = Number(cell);
        if(st.status !== 'playing') return { ok:false, message:'もう終わっています' };
        if(!(cell >= 0 && cell < PANELS) || st.opened.includes(cell)) return { ok:false, message:'そのマスはめくれません' };
        const t = st.arr[cell], d = stDef(st.stage);
        let add = 0, event = null, reveal = null;
        st.opened.push(cell);
        if(t === 'G'){
          add = Math.max(0, Math.min(d.mult, MAX_GEMS - st.gems)); st.gems += add; st.prog += add;
          if(st.gems >= MAX_GEMS){ st.status = 'done'; event = 'complete'; }
          else if(st.stage < STAGES - 1 && st.prog >= NEED){ event = 'clear'; st.stage++; st.prog = 0; st.arr = makeArrangement(st.stage); st.opened = []; }
        }else if(t === 'R'){
          reveal = st.arr.join(''); st.arr = makeArrangement(st.stage); st.opened = [];
        }else{
          reveal = st.arr.join(''); st.status = 'done';
        }
        return { ok:true, t, add, gems:st.gems, stage:st.stage, prog:event === 'clear' ? 0 : st.prog, event, status:st.status, reveal };
      }
    };
  }
  // 本番：サーバー
  function serverEngine(){
    const call = async (fn, args) => {
      const client = sb();
      if(!client || typeof client.rpc !== 'function') throw new Error('サーバーへ接続できません');
      const res = await client.rpc(fn, args || {});
      if(res && res.error) throw res.error;
      return parse(res && res.data) || {};
    };
    const syncGem = d => { if(window.userProfile && d && Number.isFinite(Number(d.gem))) window.userProfile.gem = Math.max(0, Number(d.gem)); };
    return {
      practice: false,
      state: async () => { const d = await call(ED.rpc.get); syncGem(d); return d; },
      start: async () => { const d = await call(ED.rpc.start); syncGem(d); return d; },
      flip: async cell => { const d = await call(ED.rpc.flip, { p_cell: Number(cell) }); syncGem(d); return d; }
    };
  }

  // ---------- 見た目 ----------
  function ensureStyle(){
    if(document.getElementById('th-style-v2322')) return;
    const st = document.createElement('style'); st.id = 'th-style-v2322';
    st.textContent = `
#treasure-hunter{position:fixed;inset:0;z-index:300500;display:flex;flex-direction:column;align-items:center;color:#5c4627;font-family:"Noto Serif JP",serif;
  background:radial-gradient(circle at 50% -8%,rgba(230,199,132,.35),transparent 52%),radial-gradient(circle at 50% 110%,rgba(214,180,110,.18),transparent 55%),
  linear-gradient(180deg,#fbf8f1 0%,#f4ecdc 60%,#efe4cf 100%);
  padding:calc(env(safe-area-inset-top,0px) + 22px) 18px calc(env(safe-area-inset-bottom,0px) + 18px);opacity:0;transition:opacity .25s;overflow:hidden;-webkit-user-select:none;user-select:none}
#treasure-hunter::before{content:"";position:absolute;inset:8px;border:1px solid rgba(183,145,75,.28);pointer-events:none}
#treasure-hunter.show{opacity:1}
#treasure-hunter .th-top{width:min(100%,440px);display:grid;grid-template-columns:38px 1fr 38px;align-items:center;gap:6px;position:relative;z-index:7}
#treasure-hunter .th-title{text-align:center}
#treasure-hunter .th-title small{display:block;font-family:"Cinzel",serif;font-size:9px;letter-spacing:.3em;color:#b58b3d}
#treasure-hunter .th-title b{display:block;font-size:17px;letter-spacing:.06em;font-weight:600;color:#705630;white-space:nowrap}
/* build2320：閉じるボタンは共通デザイン（images/button_close.webp。ガチャの提供割合などと同じ×） */
#treasure-hunter .th-close{appearance:none;-webkit-appearance:none;width:38px;height:38px;padding:0;margin:0;border:0;background:transparent;box-shadow:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#treasure-hunter .th-close img{display:block;width:100%;height:100%;object-fit:contain}
#treasure-hunter .th-close:active{transform:translateY(1px);filter:brightness(.96)}
#treasure-hunter .th-hud{width:min(100%,440px);display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0 6px;position:relative}
#treasure-hunter .th-stage{font-family:"Cinzel",serif;font-size:12px;letter-spacing:.14em;color:#9a6f1f;border:1px solid rgba(183,145,75,.45);background:rgba(255,255,255,.75);padding:5px 9px}
#treasure-hunter .th-mode{font-size:11px;letter-spacing:.1em;padding:4px 8px;border:1px solid rgba(183,145,75,.45);color:#8a6214;background:#fff6dc}
#treasure-hunter .th-mode[hidden]{display:none}
#treasure-hunter .th-hud .sp{flex:1}
#treasure-hunter .th-progress{width:min(100%,440px);position:relative;margin:2px 0 9px}
#treasure-hunter .th-progress .row{display:flex;align-items:baseline;justify-content:center;gap:8px;margin-bottom:5px}
#treasure-hunter .th-progress small{font-size:11px;letter-spacing:.1em;color:#9a835e}
#treasure-hunter .th-progress b{font-family:"Cinzel",serif;font-size:30px;line-height:1;color:#9b6a18;font-weight:600;min-width:1.6em;text-align:right}
#treasure-hunter .th-progress em{font-style:normal;font-family:"Cinzel",serif;font-size:18px;color:#b09468}
#treasure-hunter .th-bar{height:10px;background:rgba(183,145,75,.14);border:1px solid rgba(183,145,75,.4);position:relative;overflow:hidden}
#treasure-hunter .th-bar i{position:absolute;inset:0 auto 0 0;width:0;background:linear-gradient(90deg,#c9a14e,#f0d58c);transition:width .2s}
#treasure-hunter .th-gems{display:flex;align-items:center;gap:5px}
#treasure-hunter .th-gems img{width:24px;height:24px;object-fit:contain}
#treasure-hunter .th-gems b{font-family:"Cinzel",serif;font-size:24px;color:#9b6a18;min-width:2.4em;text-align:right}
#treasure-hunter .th-grid{width:min(100%,440px);aspect-ratio:1/1;display:grid;grid-template-columns:repeat(10,1fr);gap:4px;padding:8px;position:relative;
  border:1px solid rgba(183,145,75,.45);background:linear-gradient(145deg,rgba(255,255,255,.96),rgba(248,240,224,.94));
  box-shadow:0 12px 28px rgba(105,78,37,.12),inset 0 1px 0 #fff}
#treasure-hunter .th-grid::before{content:"";position:absolute;inset:3px;border:1px solid rgba(183,145,75,.18);pointer-events:none}
#treasure-hunter .th-cell{position:relative;border:0;padding:0;background:none;perspective:300px;cursor:pointer}
#treasure-hunter .th-cell .f,#treasure-hunter .th-cell .b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;transition:transform .3s}
#treasure-hunter .th-cell .f{background:#f3e6c8 url(images/th/th_card_back.webp) center/cover no-repeat;box-shadow:0 1px 3px rgba(105,78,37,.18)}
#treasure-hunter .th-cell .b{transform:rotateY(180deg);border:1px solid rgba(183,145,75,.4);background:#fffaf0}
#treasure-hunter .th-cell.open .f{transform:rotateY(180deg)}
#treasure-hunter .th-cell.open .b{transform:rotateY(0)}
#treasure-hunter .th-cell .b img{width:70%;height:70%;object-fit:contain}
#treasure-hunter .th-cell .b .x{position:absolute;right:1px;bottom:0;font-style:normal;font-family:"Cinzel",serif;font-size:9px;font-weight:700;color:#8a6214;text-shadow:0 0 2px #fff,0 0 2px #fff}
#treasure-hunter .th-progress small[data-th-mult]{padding:2px 7px;border:1px solid rgba(183,145,75,.5);background:#fff6dc;color:#8a6214;font-weight:600}
#treasure-hunter .th-cell.t-G .b{background:radial-gradient(circle,#fffdf6 40%,#f6ead0 100%)}
#treasure-hunter .th-cell.t-R .b{background:radial-gradient(circle,#fffaf0 40%,#f1dfb2 100%);border-color:#c9a14e}
#treasure-hunter .th-cell.t-S .b{background:radial-gradient(circle,#fbf3e4 40%,#d9c3a4 100%);border-color:#a07a52}
#treasure-hunter .th-cell.t-R .b img,#treasure-hunter .th-cell.t-S .b img{width:86%;height:86%}
#treasure-hunter .th-burst{position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden}
#treasure-hunter .th-burst .veil{position:absolute;inset:0;opacity:0}
#treasure-hunter .th-burst.r .veil{background:radial-gradient(circle at 50% 45%,rgba(255,246,214,.96),rgba(248,240,224,.9) 55%,rgba(244,234,214,.82))}
#treasure-hunter .th-burst.s .veil{background:radial-gradient(circle at 50% 45%,rgba(90,62,42,.35),rgba(40,28,20,.72) 70%)}
#treasure-hunter .th-burst .ring{position:absolute;left:50%;top:45%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;opacity:0}
#treasure-hunter .th-burst.r .ring{border:3px solid rgba(214,170,80,.85);box-shadow:0 0 30px rgba(255,220,140,.9)}
#treasure-hunter .th-burst.s .ring{border:3px solid rgba(160,110,70,.8);box-shadow:0 0 30px rgba(80,40,20,.7)}
#treasure-hunter .th-burst img{position:absolute;object-fit:contain;filter:drop-shadow(0 10px 30px rgba(105,78,37,.35))}
#treasure-hunter .th-burst .cap{position:absolute;left:0;right:0;top:calc(45% + min(36vw,170px) + 14px);text-align:center;opacity:0;
  font-family:"Cinzel","Noto Serif JP",serif;font-size:26px;letter-spacing:.16em;color:#8a6214;text-shadow:0 1px 0 #fff}
#treasure-hunter .th-burst .cap small{display:block;font-family:"Noto Serif JP",serif;font-size:12px;letter-spacing:.06em;margin-top:4px;color:#7d6a4c}
#treasure-hunter .th-burst.s .cap{color:#f6e8d0;text-shadow:0 2px 10px rgba(0,0,0,.6)}
#treasure-hunter .th-burst.s .cap small{color:#e8d8bc}
#treasure-hunter.th-shake{animation:thShake .45s}
@keyframes thShake{0%,100%{transform:none}20%{transform:translate(-6px,3px)}40%{transform:translate(5px,-4px)}60%{transform:translate(-4px,2px)}80%{transform:translate(3px,-1px)}}
#treasure-hunter .th-cell.open{cursor:default}
#treasure-hunter.is-busy .th-cell{cursor:default}
#treasure-hunter .th-grid.shuffle .th-cell{animation:thShuf .5s ease-in-out}
@keyframes thShuf{0%{transform:none}45%{transform:translate(var(--dx),var(--dy)) scale(.82) rotate(6deg)}100%{transform:none}}
#treasure-hunter .th-cell.danger .b{animation:thDanger .5s ease-in-out infinite alternate;z-index:2}
@keyframes thDanger{from{transform:rotateY(0) scale(1);box-shadow:0 0 0 2px rgba(150,60,40,.6)}to{transform:rotateY(0) scale(1.18);box-shadow:0 0 0 3px rgba(190,70,40,.95),0 0 16px rgba(190,70,40,.8)}}
#treasure-hunter .th-cell.peek .b{animation:thPeek .9s ease-in-out infinite alternate;z-index:1}
@keyframes thPeek{from{box-shadow:0 0 0 0 rgba(201,161,78,0)}to{box-shadow:0 0 0 2px rgba(201,161,78,.9),0 0 12px rgba(201,161,78,.8)}}
#treasure-hunter .th-banner{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.7);opacity:0;pointer-events:none;white-space:nowrap;text-align:center;z-index:3;
  padding:14px 26px;background:rgba(255,253,247,.96);border:1px solid rgba(183,145,75,.6);box-shadow:0 12px 30px rgba(105,78,37,.2);
  font-family:"Cinzel","Noto Serif JP",serif;font-size:24px;letter-spacing:.14em;color:#8a6214;transition:transform .25s,opacity .25s}
#treasure-hunter .th-banner small{display:block;font-family:"Noto Serif JP",serif;font-size:11px;letter-spacing:.06em;margin-top:4px;color:#8f7a58}
#treasure-hunter .th-banner.show{opacity:1;transform:translate(-50%,-50%) scale(1)}
#treasure-hunter .th-banner.below{top:auto;bottom:-14px;transform:translate(-50%,100%) scale(.7);font-size:18px;padding:10px 18px}
#treasure-hunter .th-banner.below.show{transform:translate(-50%,100%) scale(1)}
#treasure-hunter .th-foot{width:min(100%,440px);display:flex;gap:8px;margin-top:12px;position:relative}
#treasure-hunter .th-foot button{flex:1;min-height:44px;font-family:"Cinzel","Noto Serif JP",serif!important;border:1px solid rgba(183,145,75,.6);background:linear-gradient(180deg,#fffdf8,#f5ead2);color:#705630;font:inherit;font-size:14px;letter-spacing:.08em;box-shadow:0 3px 8px rgba(105,78,37,.08)}
#treasure-hunter .th-foot button.on{background:linear-gradient(180deg,#e8cc86,#c9a14e);color:#3a2a10;font-weight:700;border-color:#b58b3d}
#treasure-hunter .th-note{width:min(100%,440px);font-size:10.5px;line-height:1.7;color:#9b835f;margin-top:9px;text-align:center;position:relative}
#treasure-hunter .th-sheet{position:absolute;inset:0;padding-top:calc(env(safe-area-inset-top,0px) + 70px)!important;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(244,236,220,.7);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);z-index:5}
#treasure-hunter .th-card{position:relative;width:min(92vw,400px);max-height:84vh;overflow:auto;padding:22px 18px 16px;border:1px solid rgba(183,145,75,.55);
  background:radial-gradient(circle at 20% 0%,rgba(230,199,132,.18),transparent 36%),linear-gradient(145deg,#ffffff,#f8f0e0);box-shadow:0 18px 44px rgba(105,78,37,.18);text-align:center}
#treasure-hunter .th-card::before{content:"";position:absolute;inset:6px;border:1px solid rgba(183,145,75,.16);pointer-events:none}
#treasure-hunter .th-card small{font-family:"Cinzel",serif;font-size:9px;letter-spacing:.28em;color:#b58b3d}
#treasure-hunter .th-card h3{margin:4px 0 14px;font-size:20px;letter-spacing:.12em;font-weight:600;color:#705630}
#treasure-hunter .th-rules{text-align:left;font-size:12px;line-height:1.75;margin:0 0 14px;padding:0;list-style:none;color:#5c4627}
#treasure-hunter .th-rules li{display:flex;gap:9px;align-items:flex-start;margin-bottom:6px}
#treasure-hunter .th-rules b{color:#8a6214}
#treasure-hunter .th-rules em{flex:0 0 26px;height:26px;display:flex;align-items:center;justify-content:center;font-style:normal;border:1px solid rgba(183,145,75,.5);background:#fffaf0;font-size:13px;color:#8a6214;font-family:"Cinzel",serif}
#treasure-hunter .th-rules em img{width:18px;height:18px}
#treasure-hunter .th-rules em.r,#treasure-hunter .th-rules em.s{background:#fffaf0}
#treasure-hunter .th-rules em img{width:22px;height:22px;object-fit:contain}
#treasure-hunter .th-howto{margin:0 0 14px}
#treasure-hunter .th-howto p{font-size:12.5px;line-height:1.75;color:#5c4627;margin:0 0 8px}
#treasure-hunter .th-howto b{color:#8a6214}
#treasure-hunter .th-howto .lead{font-size:13.5px;font-weight:600;color:#8a6214;margin-top:12px}
#treasure-hunter .th-howto .hint{font-size:11.5px;color:#9a835e}
#treasure-hunter .th-big{font-family:"Cinzel",serif;font-size:48px;color:#9b6a18;line-height:1.1;margin:4px 0 6px}
#treasure-hunter .th-card p{font-size:12px;line-height:1.75;color:#7d6a4c;margin:0 0 14px}
#treasure-hunter .th-card button{position:relative;width:100%;min-height:46px;border:1px solid #b58b3d;background:linear-gradient(180deg,#f0d58c,#c9a14e);color:#3a2a10;font:inherit;font-size:15px;font-weight:700;letter-spacing:.14em;box-shadow:0 4px 12px rgba(155,106,24,.2)}
#treasure-hunter .th-card button.sub{margin-top:8px;background:linear-gradient(180deg,#fffdf8,#f5ead2);color:#705630;border-color:rgba(183,145,75,.55);font-weight:400;box-shadow:none}
#treasure-hunter .th-card button:disabled{opacity:.55}
/* ===== build2433：🎄クリスマス・トレジャー ===== */
#treasure-hunter.th-xmas{color:#f6efdf;background:radial-gradient(circle at 50% -10%,rgba(255,226,150,.28),transparent 50%),radial-gradient(circle at 50% 115%,rgba(190,40,52,.35),transparent 55%),linear-gradient(180deg,#1d3a2d 0%,#14281f 55%,#2a1216 100%)}
#treasure-hunter.th-xmas::before{border-color:rgba(232,204,140,.35)}
#treasure-hunter.th-xmas::after{content:"";position:absolute;inset:-40px 0 0;pointer-events:none;z-index:-1;opacity:.7;
  background-image:radial-gradient(2px 2px at 10% 10%,#fff 60%,transparent 61%),radial-gradient(1.5px 1.5px at 30% 30%,#fff 60%,transparent 61%),radial-gradient(2.5px 2.5px at 55% 15%,#fff 60%,transparent 61%),
    radial-gradient(1.6px 1.6px at 75% 40%,#fff 60%,transparent 61%),radial-gradient(2px 2px at 90% 20%,#fff 60%,transparent 61%),radial-gradient(1.4px 1.4px at 20% 60%,#fff 60%,transparent 61%),
    radial-gradient(2px 2px at 45% 70%,#fff 60%,transparent 61%),radial-gradient(1.8px 1.8px at 68% 85%,#fff 60%,transparent 61%),radial-gradient(1.5px 1.5px at 85% 65%,#fff 60%,transparent 61%);
  background-size:220px 220px;animation:thSnow 9s linear infinite}
@keyframes thSnow{from{background-position:0 0}to{background-position:-40px 220px}}
#treasure-hunter.th-xmas .th-title small{color:#e8c77a}
#treasure-hunter.th-xmas .th-title b{color:#fff6e0;text-shadow:0 2px 6px rgba(0,0,0,.4)}
#treasure-hunter.th-xmas .th-stage,#treasure-hunter.th-xmas .th-progress small[data-th-mult]{color:#ffe7a6;background:rgba(180,30,44,.55);border-color:rgba(255,215,122,.55)}
#treasure-hunter.th-xmas .th-mode{color:#ffe7a6;background:rgba(0,0,0,.25);border-color:rgba(255,215,122,.5)}
#treasure-hunter.th-xmas .th-progress small,#treasure-hunter.th-xmas .th-progress em{color:#d9e4d6}
#treasure-hunter.th-xmas .th-progress b,#treasure-hunter.th-xmas .th-gems b{color:#ffe08a}
#treasure-hunter.th-xmas .th-bar{background:rgba(255,255,255,.08);border-color:rgba(255,215,122,.45)}
#treasure-hunter.th-xmas .th-bar i{background:linear-gradient(90deg,#c0283a,#ffd77a)}
#treasure-hunter.th-xmas .th-grid{border-color:rgba(255,215,122,.5);background:linear-gradient(145deg,rgba(255,255,255,.08),rgba(255,255,255,.03));box-shadow:0 12px 28px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.1)}
#treasure-hunter.th-xmas .th-grid::before{border-color:rgba(255,215,122,.2)}
/* パネルの裏はプレゼントの箱（赤・緑を交互に、金のリボン） */
#treasure-hunter.th-xmas .th-cell .f{background:
    linear-gradient(90deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(0deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(150deg,#d8404e,#a51d2e);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),0 1px 3px rgba(0,0,0,.35)}
#treasure-hunter.th-xmas .th-cell:nth-child(even) .f{background:
    linear-gradient(90deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(0deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(150deg,#2f7a52,#1b5236)}
#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+11) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+13) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+15) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+17) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+19) .f{background:
    linear-gradient(90deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(0deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(150deg,#2f7a52,#1b5236)}
#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+12) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+14) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+16) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+18) .f,#treasure-hunter.th-xmas .th-grid .th-cell:nth-child(20n+20) .f{background:
    linear-gradient(90deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(0deg,transparent 42%,#f3cf6e 42%,#ffe9a8 50%,#d8a845 58%,transparent 58%),
    linear-gradient(150deg,#d8404e,#a51d2e)}
#treasure-hunter.th-xmas .th-cell .b{background:#fff8ec;border-color:rgba(255,215,122,.6)}
#treasure-hunter.th-xmas .th-cell.t-G .b{background:radial-gradient(circle,#fffdf6 40%,#f3e2c4 100%)}
#treasure-hunter.th-xmas .th-burst.r .veil{background:radial-gradient(circle at 50% 45%,rgba(255,246,214,.95),rgba(40,80,58,.85) 60%,rgba(20,40,30,.9))}
#treasure-hunter.th-xmas .th-burst.r .cap{color:#ffe7a6;text-shadow:0 2px 10px rgba(0,0,0,.6)}
#treasure-hunter.th-xmas .th-burst.r .cap small{color:#f6efdf}
#treasure-hunter.th-xmas .th-banner{background:linear-gradient(160deg,#1f3b2e,#16281f);color:#ffe7a6;border-color:rgba(255,215,122,.7);box-shadow:0 12px 30px rgba(0,0,0,.45)}
#treasure-hunter.th-xmas .th-banner small{color:#d9e4d6}
#treasure-hunter.th-xmas .th-foot button{background:linear-gradient(180deg,#2c5a43,#1d3d2e);color:#ffe7a6;border-color:rgba(255,215,122,.55)}
#treasure-hunter.th-xmas .th-foot button.on{background:linear-gradient(180deg,#d8404e,#a51d2e);color:#fff3d6;border-color:#ffd77a}
#treasure-hunter.th-xmas .th-note{color:#c9d6c8}
#treasure-hunter.th-xmas .th-sheet{background:rgba(14,28,20,.6)}
#treasure-hunter.th-xmas .th-card{color:#f6efdf;border-color:rgba(255,215,122,.6);background:radial-gradient(circle at 85% -10%,rgba(255,236,170,.22),transparent 40%),linear-gradient(160deg,#1f3b2e 0%,#16281f 60%,#3a1418 140%)}
#treasure-hunter.th-xmas .th-card::before{border-color:rgba(255,215,122,.22)}
#treasure-hunter.th-xmas .th-card small{color:#e8c77a}
#treasure-hunter.th-xmas .th-card h3{color:#fff6e0}
#treasure-hunter.th-xmas .th-howto p,#treasure-hunter.th-xmas .th-card p{color:#e6ece4}
#treasure-hunter.th-xmas .th-howto b,#treasure-hunter.th-xmas .th-howto .lead{color:#ffd77a}
#treasure-hunter.th-xmas .th-howto .hint{color:#c9d6c8}
#treasure-hunter.th-xmas .th-big{color:#ffe08a}
#treasure-hunter.th-xmas .th-card button{background:linear-gradient(180deg,#e04656,#a51d2e);color:#fff3d6;border-color:#ffd77a;box-shadow:0 4px 14px rgba(165,29,46,.4)}
#treasure-hunter.th-xmas .th-card button.sub{background:linear-gradient(180deg,#2c5a43,#1d3d2e);color:#ffe7a6;border-color:rgba(255,215,122,.5)}
#treasure-hunter.th-xmas .th-xmas-deadline{display:block;margin:-6px 0 12px;font-size:11px;color:#ffd1d6;letter-spacing:.04em}
`;
    document.head.appendChild(st);
  }

  const GEM_IMG = 'images/icon_gem.webp';
  const IMG = { reset:'images/th/th_reset.webp', skull:'images/th/th_skull.webp', resetBig:'images/th/th_reset_big.webp', skullBig:'images/th/th_skull_big.webp', back:'images/th/th_card_back.webp' };
  function preload(){ Object.keys(IMG).forEach(k => { const im = new Image(); im.decoding = 'async'; im.src = IMG[k]; }); }

  // build2308：リセット／どくろを引いた時、めくったマスからアイコンが画面いっぱいに「ブワァン」と大きくなる
  function burst(cell, kind, src, title, sub){
    return new Promise(res => {
      if(!root) return res();
      const r = cell.getBoundingClientRect();
      const el = document.createElement('div'); el.className = 'th-burst ' + kind;
      el.innerHTML = `<div class="veil"></div><div class="ring"></div><div class="ring"></div><img src="${src}" alt=""><div class="cap">${title}<small>${sub}</small></div>`;
      root.appendChild(el);
      const img = el.querySelector('img'), veil = el.querySelector('.veil'), rings = el.querySelectorAll('.ring'), cap = el.querySelector('.cap');
      const W = window.innerWidth, H = window.innerHeight, S = Math.min(W * .72, 340);
      const cx = W / 2, cy = H * .45;
      Object.assign(img.style, { left:(cx - S / 2) + 'px', top:(cy - S / 2) + 'px', width:S + 'px', height:S + 'px' });
      const k0 = r.width / S, dx = (r.left + r.width / 2) - cx, dy = (r.top + r.height / 2) - cy;
      const anim = (node, frames, opt) => node.animate ? node.animate(frames, Object.assign({ fill:'forwards' }, opt)) : null;
      anim(img, [
        { transform:`translate(${dx}px,${dy}px) scale(${k0})`, opacity:1 },
        { transform:'translate(0,0) scale(1.14)', opacity:1, offset:.62 },
        { transform:'translate(0,0) scale(.96)', offset:.82 },
        { transform:'translate(0,0) scale(1)', opacity:1 }
      ], { duration:620, easing:'cubic-bezier(.2,.8,.3,1)' });
      anim(veil, [{ opacity:0 }, { opacity:1 }], { duration:360, easing:'ease-out' });
      rings.forEach((g, i) => anim(g, [
        { transform:'scale(1)', opacity:0 }, { transform:'scale(6)', opacity:.9, offset:.25 }, { transform:`scale(${46 + i * 14})`, opacity:0 }
      ], { duration:900, delay:300 + i * 160, easing:'cubic-bezier(.1,.7,.3,1)' }));
      anim(cap, [{ opacity:0, transform:'translateY(10px)' }, { opacity:1, transform:'none' }], { duration:320, delay:420, easing:'ease-out' });
      if(kind === 's'){ setTimeout(() => { if(root){ root.classList.remove('th-shake'); void root.offsetWidth; root.classList.add('th-shake'); } }, 380); }
      const hold = kind === 's' ? 1500 : 1150;
      setTimeout(() => {
        anim(img, [{ transform:'scale(1)', opacity:1 }, { transform:'scale(1.25)', opacity:0 }], { duration:320, easing:'ease-in' });
        anim(veil, [{ opacity:1 }, { opacity:0 }], { duration:320 });
        anim(cap, [{ opacity:1 }, { opacity:0 }], { duration:240 });
        setTimeout(() => { el.remove(); if(root) root.classList.remove('th-shake'); res(); }, 340);
      }, hold);
    });
  }
  let root = null, game = null;

  function close(){
    if(!root) return;
    if(game && game.auto) game.auto = false;
    root.classList.remove('show');
    const r = root; root = null; game = null;
    setTimeout(() => r.remove(), 260);
    try{ if(typeof window.updateMainUI === 'function') window.updateMainUI(); }catch(_){}
    try{ if(typeof window.updateSummonGemUI === 'function') window.updateSummonGemUI(); }catch(_){}
  }

  function build(){
    ensureStyle(); preload();
    root = document.createElement('div'); root.id = 'treasure-hunter';
    if(ED.theme) root.className = ED.theme;
    root.innerHTML = `
      <div class="th-top"><span class="th-top-sp"></span>
        <div class="th-title"><small>${ED.en}</small><b>${ED.theme === 'th-xmas' ? '🎄 ' : ''}${ED.title}</b></div>
        <button type="button" class="th-close" data-th-close aria-label="閉じる"><img src="images/button_close.webp" alt=""></button></div>
      <div class="th-hud"><div class="th-stage" data-th-stage>STAGE 1/3</div><span class="th-mode" data-th-mode hidden>練習中（報酬なし）</span><span class="sp"></span>
        <div class="th-gems"><img src="${GEM_IMG}" alt="結晶"><b data-th-gems>0</b></div></div>
      <div class="th-progress"><div class="row"><small data-th-mult>結晶×1</small><small>このステージ</small><b data-th-prog>0</b><em data-th-need>/ ${NEED}</em></div><div class="th-bar"><i data-th-bar></i></div></div>
      <div class="th-grid" data-th-grid></div>
      <div class="th-foot"><button type="button" data-th-auto>AUTO PLAY</button></div>
      <div class="th-note">結晶を100個集めると、次のステージへ</div>`;
    document.body.appendChild(root);
    requestAnimationFrame(() => root && root.classList.add('show'));
    root.addEventListener('click', e => {
      if(e.target.closest('[data-th-close]')){ close(); return; }
      const c = e.target.closest('.th-cell'); if(c){ flip(c); return; }
      if(e.target.closest('[data-th-auto]')) toggleAuto();
    });
    const grid = root.querySelector('[data-th-grid]');
    for(let i = 0; i < PANELS; i++){
      const b = document.createElement('button'); b.type = 'button'; b.className = 'th-cell';
      b.innerHTML = '<span class="f"></span><span class="b"></span>';
      grid.appendChild(b);
    }
  }

  function sheet(html){
    if(!root) return null;
    const old = root.querySelector('.th-sheet'); if(old) old.remove();
    if(!html) return null;
    const el = document.createElement('div'); el.className = 'th-sheet';
    el.innerHTML = `<div class="th-card">${html}</div>`;
    root.appendChild(el); return el;
  }
  function banner(text, sub, ms, cls){
    return new Promise(res => {
      if(!root) return res();
      const el = document.createElement('div'); el.className = 'th-banner' + (cls ? ' ' + cls : '');
      el.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
      root.querySelector('[data-th-grid]').appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => { el.classList.remove('show'); setTimeout(() => { el.remove(); res(); }, 260); }, ms || 1100);
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- ゲームの進行 ----------
  const faceHtml = (t, mult) => `<img src="${t === 'G' ? GEM_IMG : t === 'R' ? IMG.reset : IMG.skull}" alt="">` + (t === 'G' && mult > 1 ? `<i class="x">×${mult}</i>` : '');
  function hud(){
    if(!root || !game) return;
    root.querySelector('[data-th-stage]').textContent = `STAGE ${Math.min(STAGES, game.stage + 1)}/${STAGES}`;
    const st = Math.min(game.stage, STAGES - 1), endless = st === STAGES - 1;
    root.querySelector('[data-th-mult]').textContent = '結晶×' + STAGE_DEF[st].mult;
    root.querySelector('[data-th-need]').textContent = endless ? '/ ∞' : '/ ' + NEED;
    root.querySelector('[data-th-bar]').style.width = (endless ? Math.min(100, game.gems / MAX_GEMS * 100) : Math.min(NEED, game.prog) / NEED * 100) + '%';
    root.querySelector('[data-th-prog]').textContent = String(endless ? game.prog : Math.min(NEED, game.prog));
    root.querySelector('.th-note').textContent = endless ? 'ステージ3はどくろを引くまで続く（1000個で COMPLETE）' : '結晶を100個集めると、次のステージへ';
    root.querySelector('[data-th-mode]').hidden = !game.practice;
    root.querySelector('[data-th-gems]').textContent = String(game.gems);
  }
  function resetBoard(){
    root.querySelectorAll('.th-cell').forEach(c => { c.className = 'th-cell'; c.querySelector('.b').innerHTML = ''; });
  }
  function setCell(c, t, mult, open){
    c.className = 'th-cell t-' + t + (open ? ' open' : '');
    c.querySelector('.b').innerHTML = faceHtml(t, mult);
  }

  // state：エンジンの状態（stage, prog, gems, board）から始める／続ける
  function begin(engine, state){
    game = { engine, practice: !!engine.practice, stage: Number(state.stage) || 0, prog: Number(state.prog) || 0, gems: Number(state.gems) || 0,
      busy: false, auto: false, done: false };
    if(!root) build();
    sheet(null); resetBoard(); hud();
    const board = Array.isArray(state.board) ? state.board : [];
    if(state.status === 'done'){ finish(); return; }
    if(board.length){
      // 途中で閉じた盤面を元に戻す（めくった場所と中身はサーバーの記録どおり）
      const cells = root.querySelectorAll('.th-cell'), mult = stDef(game.stage).mult;
      board.forEach(b => { const c = cells[Number(b.i)]; if(c) setCell(c, b.t, mult, true); });
      return;
    }
    shuffle('stage');
  }

  async function flip(cell){
    if(!game || game.busy || game.done || cell.classList.contains('open')) return;
    const idx = Array.prototype.indexOf.call(root.querySelectorAll('.th-cell'), cell);
    game.busy = true; root.classList.add('is-busy');
    const g0 = game, stageBefore = game.stage, mult = stDef(stageBefore).mult;
    let r;
    try{ r = await game.engine.flip(idx); }
    catch(err){
      console.warn('[treasure hunter] flip failed', err && (err.message || err));
      r = { ok:false, message:'通信に失敗しました。もう一度めくってください' };
    }
    if(game !== g0) return;                       // 待っている間に閉じた
    if(!r || r.ok === false){
      toast((r && r.message) || 'めくれませんでした');
      game.auto = false; syncAuto();
      if(r && r.status === 'done'){ game.done = true; finish(); }
      game.busy = false; root.classList.remove('is-busy'); return;
    }
    const t = r.t;
    setCell(cell, t, mult, false); void cell.offsetWidth; cell.classList.add('open');
    if(t === 'G'){
      game.gems = Number(r.gems) || game.gems + (Number(r.add) || 0);
      if(r.event === 'clear'){ game.prog = NEED; hud(); await sleep(350); if(game !== g0) return; game.stage = Number(r.stage) || stageBefore + 1; game.prog = 0; await stageClear(); }
      else { game.prog = Number(r.prog) || 0; hud(); await sleep(game.auto ? 120 : 60); if(game !== g0) return; if(r.event === 'complete' || r.status === 'done') await complete(); }
    }else if(t === 'R'){
      await sleep(280);
      await burst(cell, 'r', IMG.resetBig, 'RESET', 'パネルを並べ直します');
      if(game !== g0) return;
      await shuffle('reset', r.reveal);
    }else if(t === 'S'){
      game.auto = false; syncAuto();
      await sleep(280);
      await burst(cell, 's', IMG.skullBig, 'GAME OVER', 'どくろを引いた……');
      if(game !== g0) return;
      await revealAll(r.reveal, mult);
      if(game !== g0) return;
      game.done = true; finish();
    }
    if(game === g0){ game.busy = false; root && root.classList.remove('is-busy'); }
  }

  // 終わった並びを全部見せる（reveal：マス番号順の 'G'/'R'/'S'）。めくった所はそのまま
  async function revealAll(reveal, mult){
    if(!root || !reveal) return;
    const cells = Array.from(root.querySelectorAll('.th-cell'));
    const wave = i => (i % 10 + Math.floor(i / 10)) * 20;
    cells.forEach((c, i) => {
      if(c.classList.contains('open')) return;
      const t = String(reveal)[i] || 'G'; setCell(c, t, mult, false);
      setTimeout(() => c.classList.add('open'), wave(i));
    });
    await sleep(420 + 18 * 20);
    if(!root) return;
    root.querySelectorAll('.th-cell.t-S').forEach(c => c.classList.add('danger'));
    await sleep(1700);
    if(!root) return;
    root.querySelectorAll('.th-cell.danger').forEach(c => c.classList.remove('danger'));
  }

  // 並べ直しの演出
  //   mode='stage'：新しいステージ。100枚を表で見せる（見た目だけ。本当の並びはサーバーが持っていて、このあとシャッフルする）→ 伏せる → シャッフル → START
  //   mode='reset'：リセット。終わった並びを全部見せる（本物の場所）→ 伏せる → シャッフル → START
  async function shuffle(mode, reveal){
    if(!root || !game) return;
    const g0 = game, busyBefore = game.busy; game.busy = true; root.classList.add('is-busy');
    const grid = root.querySelector('[data-th-grid]');
    const cells = Array.from(root.querySelectorAll('.th-cell'));
    const d = stDef(game.stage);
    const wave = (i, rev) => ((rev ? 9 - i % 10 : i % 10) + Math.floor(i / 10)) * 20;
    if(mode === 'reset'){
      await revealAll(reveal, d.mult);
      if(game !== g0) return;
    }else{
      if(cells.some(c => c.classList.contains('open'))){ cells.forEach(c => c.classList.remove('open')); await sleep(320); }
      const types = makeArrangement(game.stage);
      cells.forEach((c, i) => setCell(c, types[i], d.mult, false));
      cells.forEach((c, i) => setTimeout(() => c.classList.add('open'), wave(i)));
      await sleep(420 + 18 * 20);
      if(game !== g0) return;
      root.querySelectorAll('.th-cell.t-R,.th-cell.t-S').forEach(c => c.classList.add('peek'));
      await sleep(1300);
      if(game !== g0) return;
      root.querySelectorAll('.th-cell.peek').forEach(c => c.classList.remove('peek'));
    }
    if(game !== g0) return;
    cells.forEach((c, i) => setTimeout(() => c.classList.remove('open'), wave(i, true)));
    await sleep(380 + 18 * 20);
    if(game !== g0) return;
    resetBoard();
    for(let n = 0; n < 2; n++){
      cells.forEach(c => {
        c.style.setProperty('--dx', ((Math.random() - .5) * 90).toFixed(1) + 'px');
        c.style.setProperty('--dy', ((Math.random() - .5) * 90).toFixed(1) + 'px');
      });
      grid.classList.remove('shuffle'); void grid.offsetWidth; grid.classList.add('shuffle'); await sleep(540);
      if(game !== g0) return;
    }
    grid.classList.remove('shuffle');
    await banner('START', '', 700);
    if(game === g0 && root){ game.busy = busyBefore; if(!busyBefore) root.classList.remove('is-busy'); }
  }

  async function stageClear(){
    const g0 = game; hud();
    const d = stDef(game.stage);
    await sleep(250);
    await banner('STAGE CLEAR', `STAGE${game.stage + 1} へ　結晶×${d.mult}`, 1700);
    if(game !== g0) return;
    hud(); await shuffle('stage');
  }
  async function complete(){
    const g0 = game; game.auto = false; syncAuto();
    await sleep(250);
    await banner('COMPLETE!!', `${MAX_GEMS}個 達成！`, 1800);
    if(game !== g0) return;
    game.done = true; finish();
  }

  function finish(){
    if(!game) return;
    game.done = true; game.auto = false; syncAuto();
    const practice = game.practice, all = game.gems >= MAX_GEMS;
    if(!practice){ menu.main = 'played'; menu.gems = game.gems; }
    sheet(`<small>${practice ? 'PRACTICE' : 'RESULT'}</small><h3>${practice ? '練習の結果' : (all ? 'パーフェクト！' : ED.title + ' 終了')}</h3>
      <div class="th-big">${game.gems}</div><p>${practice ? `練習では ${game.gems}個 まで集められました。<br>（練習のため、結晶は届きません）`
        : `結晶を ${game.gems}個 手に入れました。<br>結晶はすでに受け取り済みです。`}</p>
      ${practice ? '<button type="button" data-th-menu>もどる</button><button type="button" class="sub" data-th-practice>もう一度練習する</button>'
        : '<button type="button" data-th-close>とじる</button><button type="button" class="sub" data-th-practice>練習する（報酬なし）</button>'}`);
    bindMenuButtons();
  }

  function syncAuto(){ const b = root && root.querySelector('[data-th-auto]'); if(b){ b.classList.toggle('on', !!(game && game.auto)); b.textContent = game && game.auto ? 'STOP' : 'AUTO PLAY'; } }
  async function toggleAuto(){
    if(!game || game.done) return;
    game.auto = !game.auto; syncAuto();
    const g0 = game;
    while(game === g0 && game.auto && !game.done){
      if(game.busy){ await sleep(40); continue; }
      const cells = Array.from(root.querySelectorAll('.th-cell:not(.open)'));
      if(!cells.length){ await sleep(60); continue; }
      await flip(cells[Math.floor(Math.random() * cells.length)]);
      await sleep(220);   // オートはゆっくりめ（1枚あたり約0.35秒）
    }
  }

  // ---------- 開く ----------
  // menu.main：'ready'（まだ）／'playing'（途中）／'played'（終わった）／'off'（サーバー準備中・通信失敗）
  const menu = { main:'off', gems:0 };
  function bindMenuButtons(){
    if(!root) return;
    const q = sel => root.querySelector(sel);
    const pr = q('.th-sheet [data-th-practice]'); if(pr) pr.onclick = () => { const e = practiceEngine(); e.state().then(st => begin(e, st)); };
    const mn = q('.th-sheet [data-th-menu]'); if(mn) mn.onclick = () => { game = null; resetBoard(); intro(); };
    const go = q('.th-sheet [data-th-main]'); if(go) go.onclick = e => { e.target.disabled = true; playMain(e.target); };
  }
  function intro(){
    const m = menu.main;
    const mainBtn = m === 'ready' ? '<button type="button" data-th-main>本番に挑戦する（1回きり）</button>'
      : m === 'playing' ? '<button type="button" data-th-main>本番の続きをする</button>'
      : m === 'played' ? '<button type="button" data-th-main>本番の結果を見る</button>'
      : m === 'no_ticket' ? '<button type="button" disabled>挑戦権がありません</button>'
      : m === 'expired' ? '<button type="button" disabled>挑戦期間は終了しました</button>'
      : '<button type="button" disabled>本番は準備中です</button>';
    const isXmas = ED.theme === 'th-xmas';
    const xmasNote = !isXmas ? '' : m === 'no_ticket'
      ? '<span class="th-xmas-deadline">挑戦権は 12/25 の「🎄聖夜のログインボーナス」でもらえます</span>'
      : '<span class="th-xmas-deadline">🎁 クリスマスプレゼント！ 挑戦できるのは 12/31 23:59 まで</span>';
    sheet(`<small>${ED.en}</small><h3>${isXmas ? '🎄 ' : ''}${ED.title}</h3>${xmasNote}
      <div class="th-howto">
        <p>100マスの${isXmas ? 'プレゼントの箱' : 'パネル'}をめくる。<br><b>結晶マス</b>を当てると結晶をゲット。</p>
        <p><b>リセット</b>をめくると全パネルが伏せられ、<br>改めて並べ直される。</p>
        <p><b>どくろ</b>をめくると終了。</p>
        <p>結晶を100個集めると、次のステージに進める。<br>ステージが進むと結晶マスの結晶の数が増える。</p>
        <p class="lead">ステージ3まで進め、<br>大量の結晶をゲットしよう！</p>
        <p class="hint">まずは練習してみよう。</p>
      </div>
      ${mainBtn}
      <button type="button" class="sub" data-th-practice>練習する（報酬なし）</button>`);
    bindMenuButtons();
  }
  async function playMain(btn){
    const eng = serverEngine();
    if(btn) btn.textContent = '準備しています…';
    try{
      const st = menu.main === 'ready' ? await eng.start() : await eng.state();
      if(st.ok === false) throw Object.assign(new Error(st.message || '開始できませんでした'), { user:true });
      menu.main = st.status === 'done' ? 'played' : 'playing';
      begin(eng, st);
    }catch(err){
      console.warn('[treasure hunter] main failed', err && (err.message || err));
      toast(err && err.user ? err.message : '通信に失敗しました。もう一度お試しください');
      if(btn){ btn.disabled = false; btn.textContent = menu.main === 'ready' ? '本番に挑戦する（1回きり）' : '本番の続きをする'; }
    }
  }

  async function open(opts){
    if(root) return;
    ED = EDITIONS[(opts && opts.edition) || 'default'] || EDITIONS.default;
    menu.main = 'off';
    let st = null;
    try{
      st = await serverEngine().state();
      if(st && st.ok !== false) menu.main = st.status === 'done' ? 'played' : st.status === 'playing' ? 'playing'
        : st.status === 'no_ticket' ? 'no_ticket' : st.status === 'expired' ? 'expired' : 'ready';
    }catch(err){
      if(!isMissingRpc(err)) console.warn('[treasure hunter] status failed', err && (err.message || err));
    }
    build();
    if(menu.main === 'playing'){ begin(serverEngine(), st); return; }   // 本番の途中なら、そのまま続きから
    intro();
  }

  window.openTreasureHunter = open;
  // build2433：🎄クリスマス・トレジャー（12/25の聖夜ログボの挑戦権。12/31 23:59まで）
  window.openXmasTreasureHunter = () => open({ edition:'xmas' });
  window.TreasureHunter = Object.freeze({ open, close, practiceEngine, NEED, STAGES, MAX_GEMS, STAGE_DEF });
})();
