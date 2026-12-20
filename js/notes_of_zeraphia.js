// =========================================================
// build2456: ミニゲーム「ノーツ・オブ・ゼラフィア」（テスト版）
//   ― 夜空の切なさを楽しむ、星空のリズムゲーム ―
// ---------------------------------------------------------
// ・管理者パネルの「テスト：ノーツ・オブ・ゼラフィア」から開く。window.openNotesOfZeraphia()
//   （build2454〜2455 の「ビーツ・オブ・ゼラフィア」を作り直したもの。beats_of_zeraphia.js は使わない）
// ・星空に浮かぶ光の道（遠近感のあるワインディングロード）を、遠くから手前へ光の粒（ノーツ）が流れてくる。
//   道は4本の光の筋。手前の光の輪に来た瞬間に、その筋の色のボタン（月・薔薇・空・翠）をタップ。
// ・指を離さずにボタンの上を滑らせると、指が入ったボタンがそのまま反応する（タップと同じ判定）。
// ・判定：PERFECT ±45ms / GOOD ±90ms / NICE ±140ms / それより外・押し忘れは MISS。
// ・build2457: ノーツは、ボタンの真ん中に重なった瞬間がベストタイミング（道の手前の端＝ボタンの位置）。
// ・「星明かり」ゲージ（上部に大きく）：30%から。PERFECT +2目盛り／GOOD +1／NICE そのまま／MISS -1。
//   100%＝ノーツ総数の1/4目盛り（60〜200）。曲の終わりに70%以上でクリア。0%になったらその場でGAME OVER。
//   ゲージが少ないほど、道・光の筋・ノーツが遠い方から夜に溶けて見えにくくなる。
// ・build2460: 動いている時にノーツが2つに見える件の対策。時計は画面の時計でなめらかに進め、曲の位置とのずれは
//   ゆっくり直す（戻る方向には動かさない）。光の粒・星の光は最初に作った絵を貼るだけにし、重いぼかし（shadowBlur）をやめた。
// ・build2458: 消したノーツの演出。PERFECT＝手元ではじけ、大きな光の玉が小さな星を連れて尾を引きながらゲージへ吸い込まれる（届くとゲージが伸びて光る）。
//   GOOD＝小さな光の玉がゲージへ。NICE＝手元ではじけるだけ。MISS＝何もなく消える。ゲージの見た目は光の玉が届いた時に伸びる。
// ・build2465: お試し公開。お知らせの「遊んでみる」から開く（NOTICE_LINK_TARGETS.notes_of_zeraphia）。
//   トップ（遊ぶ）→ 曲選択（律動 ⇔ トワイライトを左右スワイプで切替・PLAY）→ プレイ。むずかしさは「むずかしい」だけ（選ぶ画面はない）。
//   プレイ中の右上ボタン＝メニュー（最初から／終了する）。最初から＝成績をリセットして曲の頭から。終了する＝トップへ。
//   ハイスコアは曲ごとに端末に記録（localStorage 'noz_best_v1'）。更新したらリザルトに NEW RECORD。
// ・曲と譜面は、ディスク・パッションと同じもの（window.ZeraphiaRhythmSong。disc_passion.js）。
// ・描画は canvas（空・道・ノーツ・光）。ボタン・文字は HTML。PCはキーボード D F J K でも押せる。
// =========================================================
(function(){
  'use strict';
  const ROOT_ID = 'noz-root';
  const WIN = { perfect:45, good:90, nice:140 };
  const SCORE = { perfect:1000, good:600, nice:300, miss:0 };
  const LOOKAHEAD_MS = 2100;
  const K_DEPTH = 7;
  const GAUGE_STEP = { perfect:2, good:1, nice:0, miss:-10 }; // 目盛り（build2462: MISS -1 → -3、build2464: -3 → -10）
  const GAUGE_START = 0.3, GAUGE_CLEAR = 0.7;
  // 淡い4色（月の金・薔薇・夜明けの空・翠）
  const COLORS = [
    { name:'月',  rgb:[255,228,160], key:'d' },
    { name:'薔薇', rgb:[255,168,196], key:'f' },
    { name:'空',  rgb:[160,196,255], key:'j' },
    { name:'翠',  rgb:[160,238,208], key:'k' }
  ];
  const rgba = (c, a) => `rgba(${c.rgb[0]},${c.rgb[1]},${c.rgb[2]},${a})`;
  const LANE_U = [-0.75, -0.25, 0.25, 0.75];
  // ---------------------------------------------------------
  // build2463: 曲の一覧。1曲目「律動」はディスク・パッションと同じ（disc_passion.js）。
  //   2曲目「トワイライト」は audio/bgm_battle_tower_03.mp3（4拍子・約139.5BPM・約3分38秒）。
  //   拍の位置は曲を分析して1拍ずつ取ったもの（506拍）。半拍マスごとの音の立ち上がり（ONSET）・メロディの高さ（LANE）・
  //   音量（ENERGY）と、小節ごとの音量から決めた曲の区切り（SECTIONS：[開始小節, 多さ]）でお任せ譜面を作る。
  // ---------------------------------------------------------
  const TWILIGHT = Object.freeze({
    beatsMs: Object.freeze([0,406,807,1213,1649,2090,2537,2978,3419,3866,4307,4748,5190,5637,6072,6519,6960,7401,7860,8301,8742,9183,9625,10066,10507,10948,11395,11836,12278,12719,13160,13601,14042,14478,14919,15360,15795,16231,16666,17107,17543,17984,18425,18866,19302,19731,20172,20608,21037,21478,21920,22349,22785,23226,23661,24097,24532,24973,25420,25850,26285,26720,27156,27591,28026,28462,28903,29344,29780,30215,30650,31080,31515,31951,32392,32827,33263,33698,34133,34569,35004,35434,35869,36304,36740,37175,37611,38040,38475,38911,39346,39782,40217,40647,41082,41511,41947,42382,42818,43247,43683,44112,44547,44983,45418,45848,46283,46719,47154,47583,48019,48454,48890,49319,49755,50184,50620,51049,51484,51914,52349,52785,53220,53650,54085,54515,54950,55380,55815,56245,56680,57109,57545,57980,58416,58845,59281,59710,60145,60575,61010,61440,61875,62305,62735,63164,63599,64029,64459,64894,65329,65759,66194,66624,67059,67489,67918,68348,68783,69219,69648,70078,70513,70937,71367,71796,72231,72661,73091,73520,73956,74385,74815,75244,75674,76109,76545,76974,77404,77833,78263,78692,79128,79557,79987,80417,80852,81276,81711,82141,82570,83000,83429,83853,84283,84712,85142,85571,86007,86430,86866,87290,87725,88149,88584,89014,89443,89867,90302,90726,91156,91585,92015,92444,92874,93304,93733,94163,94598,95033,95463,95893,96328,96758,97187,97622,98058,98487,98929,99364,99799,100229,100659,101088,101518,101953,102388,102818,103248,103683,104112,104542,104972,105401,105831,106260,106696,107119,107549,107973,108408,108832,109261,109691,110126,110550,110980,111409,111839,112268,112698,113128,113563,113993,114422,114846,115287,115711,116135,116564,116994,117423,117853,118282,118712,119142,119571,120001,120436,120866,121289,121713,122143,122572,123002,123431,123861,124291,124720,125150,125579,126003,126433,126862,127292,127721,128151,128575,129010,129434,129863,130293,130723,131146,131576,132005,132435,132865,133294,133718,134147,134577,135007,135430,135854,136284,136713,137143,137567,137996,138426,138850,139279,139703,140138,140562,140992,141415,141845,142269,142698,143122,143552,143981,144411,144834,145264,145694,146123,146547,146977,147400,147830,148254,148683,149107,149537,149954,150384,150808,151237,151661,152091,152520,152950,153374,153803,154227,154657,155080,155510,155934,156363,156787,157217,157640,158064,158488,158917,159341,159771,160194,160624,161048,161477,161901,162331,162754,163184,163608,164037,164461,164885,165309,165738,166168,166592,167021,167451,167880,168310,168739,169175,169610,170046,170481,170916,171352,171787,172222,172658,173093,173529,173970,174405,174840,175276,175711,176147,176576,177012,177447,177882,178318,178753,179183,179624,180053,180489,180924,181354,181789,182224,182654,183084,183519,183954,184390,184819,185249,185678,186114,186549,186979,187414,187844,188273,188703,189132,189568,189997,190427,190856,191286,191716,192151,192580,193010,193440,193869,194293,194723,195152,195576,196005,196441,196870,197306,197735,198171,198600,199036,199471,199912,200348,200789,201230,201671,202106,202548,202989,203430,203865,204312,204759,205206,205653,206095,206541,206983,207424,207865,208318,208771,209218,209665,210117,210564,211011,211458,211905,212352,212805,213252,213699,214140,214570,214994,215417,215841,216265,216689,217112,217536,217966,218395]),
    downbeat: 1, beatsPerBar: 4,
    onset: '070101979061515471203150105097569893303120211120009020031051021032104235720200749353001202931410975500103020204084600003239614205691323033200000202022433130204002913291444032900191350321400063148200505290218032732640723000560672109586820090136042833340926003960051441111205140909026931342028014324224048000960250865103800040448797301492209010302261138000464986052140630541037220606390467096749460033001930140133202930146924251000350707037425090518051425890512112201031000000902230209473702042013282460191915700308582120331360070713620339422003002233010404020905383817126946050709054224650405212900491507010504092203021920500221110232428099964300100002140502490169006718424354003804080328000833743257498914160002011410550019406600293358445300060318093301094374201744564212010204160709061902250405010987370102010402111145020304160709965411120406320002853133012948096535000313080111237907090545848764440010000696833452140332050807640704491409175809540001110600030126012400091839075937366567342818421411500000001001',
    lane: '300031113330212122000001112122333132012010101033332102211020002212321023332101032231102100302210123031102120312023321010002121223330212032310032001233012321201020211333221000123131102321303220212010213100002132210020233311310230033121200200033130212112310012110133233110100021302332310001123220312003002211300233221112120032111120202023213202310232010300121212102313032110022131313010002221320020223321103310201033221033102132100010012333322110010011332331000111003321211000213201123213321321100020102130223132200032113332211000003322201030123220201130323121020130102131002021330211231030231112000203332212000132002112332012002302313212300100102213330132122202001100331322100210223321121313200011002322300002301122202233131010122013021000132313012111322300110310333220100210103322123111000131222000133332010013202220002132201301332012300031221133200010112033232011321100203022321132303020113021323321110000012123132032232211221122100010211022310132302010313133211020001222233032103122232110100013332201011032103',
    energy: '123322222222223222222232222221223676655556666656556666656554445555567777787543345799865444654344446754434343335566776544446554445577655555433333445455667787666655775455556665655576556777765566556655655565657644545466778666665566666666667666656556666666557655765565556567666665546554556666667767777787767766776676677666776676667677876677777777767665667666767677778777777777767777776677667677777787777776777676777766766677777677764443333223333343444344323344677655655556656666655566556666777787755456767554667664546577777777777666788777778777877677677776777543433343334333434343334343434576656665666576566655666565556566766777777677878876567777987787778877878788777777887787788777877787777776877786778777888888888888888888878887888888888888887888878888877888778887888788887543434343323232332332222221334355655675555555557766777777777777766666767777767788877776777788877776777788777788866677767778888887666688989999999753332232222222223222222233336899878787878887778889888888889999999999999998776655444333322211111',
    sections: Object.freeze([[0,"rest"],[4,"step"],[20,"waltz"],[52,"walk"],[56,"step"],[60,"waltz"],[68,"walk"],[72,"step"],[76,"waltz"],[80,"full"],[96,"walk"],[100,"waltz"],[108,"full"],[112,"waltz"],[116,"walk"],[120,"full"],[124,"rest"]])
  });
  // お任せ譜面の決まり（disc_passion.js の AUTO_LEVELS と同じ）
  const AUTO_LEVELS = Object.freeze([
    { name:'やさしい',   on:{ walk:5, step:4, waltz:4, full:3 }, off:{ walk:99, step:7,  waltz:6,  full:5 }, maxRun:4 },
    { name:'ふつう',     on:{ walk:4, step:3, waltz:2, full:2 }, off:{ walk:99, step:4,  waltz:3,  full:2 }, maxRun:6 },
    { name:'むずかしい', on:{ walk:3, step:1, waltz:1, full:0 }, off:{ walk:5,  step:2,  waltz:2,  full:1 }, maxRun:10 }
  ]);
  function makeAnalyzedSong(id, title, src, data){
    const B = data.beatsMs, slots = [];
    for(let i = 0; i < B.length; i++){ slots.push(B[i]); if(i + 1 < B.length) slots.push((B[i] + B[i + 1]) / 2); }
    const sd = data.downbeat * 2, spb = data.beatsPerBar * 2;
    const section = bar => { let k = 'rest'; for(const e of data.sections) if(bar >= e[0]) k = e[1]; return k; };
    const slotAt = ms => {
      const n = slots.length;
      if(ms <= slots[0]) return (ms - slots[0]) / (slots[1] - slots[0]);
      if(ms >= slots[n - 1]) return n - 1 + (ms - slots[n - 1]) / (slots[n - 1] - slots[n - 2]);
      let lo = 0, hi = n - 1;
      while(hi - lo > 1){ const mid = (lo + hi) >> 1; if(slots[mid] <= ms) lo = mid; else hi = mid; }
      return lo + (ms - slots[lo]) / (slots[hi] - slots[lo]);
    };
    const autoNotes = level => {
      const L = AUTO_LEVELS[Math.max(0, Math.min(2, level | 0))];
      const out = []; let run = 0, lastSlot = -9, lastColor = -1, same = 0;
      for(let i = sd; i < slots.length; i++){
        const bar = Math.floor((i - sd) / spb), k = (i - sd) % spb, beat = Math.floor(k / 2), half = k % 2 === 1;
        const kind = section(bar);
        if(kind === 'rest'){ run = 0; continue; }
        const st = Number(data.onset[i]) || 0;
        let place = half ? st >= L.off[kind] : st >= L.on[kind];
        if(!half && beat === 0 && st >= 1 && kind !== 'walk') place = true;
        if(kind === 'walk' && !half && beat % 2 !== 0 && L.on.walk > 3) place = false;
        if(place && i === lastSlot + 1 && run >= L.maxRun) place = false;
        if(!place) continue;
        run = i === lastSlot + 1 ? run + 1 : 1;
        let c = Math.max(0, Math.min(3, Number(data.lane[i]) || 0));
        if(c === lastColor){ same++; if(same >= 2){ c = c >= 2 ? c - 1 : c + 1; same = 0; } } else same = 0;
        out.push([i, c]); lastSlot = i; lastColor = c;
      }
      return out;
    };
    return { id, title, src, slotsMs: slots, slotAt, autoNotes, savedNotes: () => null, slotsPerBar: spb };
  }
  let songs = null, songIdx = 0, game_song = null;
  function songList(){
    if(songs) return songs;
    const R = window.ZeraphiaRhythmSong;
    songs = [];
    if(R) songs.push({ id:'ritsudo', title:'律動', src:R.src, slotsMs:R.slotsMs, slotAt:R.slotAt, autoNotes:R.autoNotes, savedNotes:R.savedNotes, slotsPerBar:R.slotsPerBar || 6 });
    songs.push(makeAnalyzedSong('twilight', 'トワイライト', 'audio/bgm_battle_tower_03.mp3?v=1621', TWILIGHT));
    return songs;
  }
  const cur = () => songList()[songIdx] || songList()[0];
  const BG_SRC = 'images/noz_bg.webp?v=2461';
  let bgImg = null;

  let root = null, game = null, level = 2, useSaved = false; // build2465: お試し公開は「むずかしい」固定
  let screen = 'top';
  const BEST_KEY = 'noz_best_v1';
  function loadBest(){ try{ const o = JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; }catch(_){ return {}; } }
  function bestOf(id){ const b = loadBest()[id]; return b && Number(b.score) >= 0 ? b : null; }
  function saveBest(id, rec){ try{ const o = loadBest(); o[id] = rec; localStorage.setItem(BEST_KEY, JSON.stringify(o)); }catch(_){} }
  const pad7 = n => String(Math.max(0, n | 0)).padStart(7, '0');
  const held = new Map(); // 指（pointerId／キー）→ 押さえているボタン
  let canvas = null, ctx = null, bg = null, W = 0, H = 0, DPR = 1;
  let stars = [], motes = [], shoot = null;
  const S = () => window.ZeraphiaRhythmSong;

  // ---------------------------------------------------------
  // 見た目（HTML）
  // ---------------------------------------------------------
  function css(){
    if(document.getElementById('noz-style')) return;
    const st = document.createElement('style'); st.id = 'noz-style';
    st.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147482500;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:#03040d;color:#f2f4ff;
  font-family:"Cormorant Garamond","Cinzel","Noto Serif JP","Hiragino Mincho ProN",serif}
#${ROOT_ID} *{box-sizing:border-box}
#${ROOT_ID} canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* build2461: モックに合わせたHUD（スコア左上・ひし形の一時停止・右上のコンボ・曲名つきの細い装飾ゲージ） */
#${ROOT_ID} .nz-hud{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 18px);display:flex;align-items:flex-start;justify-content:space-between;padding:0 24px 0 28px;z-index:11;pointer-events:none}
#${ROOT_ID} .nz-score small{display:block;font-size:10px;letter-spacing:.5em;color:rgba(232,236,255,.85)}
#${ROOT_ID} .nz-score b{display:block;font-size:30px;letter-spacing:.14em;font-weight:400;line-height:1.1;color:#f6f4ff;text-shadow:0 0 14px rgba(190,180,255,.5)}
#${ROOT_ID} .nz-right{display:flex;flex-direction:column;align-items:flex-end;gap:10px;pointer-events:auto}
#${ROOT_ID} .nz-x{position:relative;width:34px;height:34px;margin:4px 4px 0 0;border-radius:0 !important;padding:0;transform:rotate(45deg);border:1px solid rgba(225,215,255,.7);background:rgba(20,16,50,.35);color:#f2f0ff;box-shadow:0 0 10px rgba(170,150,255,.35)}
#${ROOT_ID} .nz-x span{display:block;transform:rotate(-45deg);font-size:14px;letter-spacing:-1px;font-weight:600}
#${ROOT_ID} .nz-combo{text-align:right;pointer-events:none;opacity:0;transition:opacity .25s;margin-top:4px}
#${ROOT_ID} .nz-combo.on{opacity:1}
#${ROOT_ID} .nz-combo b{display:block;font-size:34px;font-weight:400;line-height:1;color:#f6f4ff;text-shadow:0 0 14px rgba(190,180,255,.6)}
#${ROOT_ID} .nz-combo small{display:block;font-size:10px;letter-spacing:.3em;color:rgba(232,236,255,.85)}
#${ROOT_ID} .nz-gauge{position:absolute;left:22px;right:22px;top:calc(env(safe-area-inset-top,0px) + 84px);z-index:5;pointer-events:none}
#${ROOT_ID} .nz-song{font-family:"Noto Serif JP",serif;font-size:15px;letter-spacing:.12em;color:#f4f2ff;margin:0 0 14px 4px;text-shadow:0 0 10px rgba(170,160,255,.5)}
#${ROOT_ID} .nz-song i{font-style:normal;margin-right:6px;font-size:17px}
#${ROOT_ID} .nz-bar{position:relative;height:9px;margin:0 10px;border-top:1px solid rgba(215,205,255,.75);border-bottom:1px solid rgba(215,205,255,.75);background:rgba(10,8,30,.55);box-shadow:0 0 10px rgba(150,130,255,.25)}
#${ROOT_ID} .nz-bar::before,#${ROOT_ID} .nz-bar::after{content:"";position:absolute;top:50%;width:12px;height:12px;margin-top:-6px;border:1px solid rgba(215,205,255,.85);transform:rotate(45deg);background:rgba(10,8,30,.6)}
#${ROOT_ID} .nz-bar::before{left:-10px}
#${ROOT_ID} .nz-bar::after{right:-10px}
#${ROOT_ID} .nz-bar-fill{position:absolute;left:0;top:1px;bottom:1px;width:30%;background:linear-gradient(90deg,rgba(110,90,230,.7),rgba(190,175,255,.95) 85%,#fff);box-shadow:0 0 12px rgba(160,140,255,.8);transition:width .18s ease-out,background .3s}
#${ROOT_ID} .nz-bar.clear .nz-bar-fill{background:linear-gradient(90deg,rgba(150,120,230,.75),rgba(255,226,170,.95) 85%,#fff);box-shadow:0 0 14px rgba(255,220,160,.8)}
#${ROOT_ID} .nz-bar.danger .nz-bar-fill{background:linear-gradient(90deg,rgba(200,90,160,.7),rgba(255,190,220,.9));animation:nzDanger .6s ease-in-out infinite}
@keyframes nzDanger{50%{opacity:.45}}
#${ROOT_ID} .nz-bar.flash .nz-bar-fill{animation:nzFlash .35s ease-out}
#${ROOT_ID} .nz-bar.flash-big .nz-bar-fill{animation:nzFlashBig .5s ease-out}
@keyframes nzFlash{0%{filter:brightness(1.6)}100%{filter:none}}
@keyframes nzFlashBig{0%{filter:brightness(2.1);box-shadow:0 0 26px rgba(255,245,220,1)}100%{filter:none}}
#${ROOT_ID} .nz-bar-ticks{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(12.5% - 1px),rgba(200,190,255,.16) calc(12.5% - 1px),rgba(200,190,255,.16) 12.5%)}
#${ROOT_ID} .nz-bar-line{position:absolute;top:-7px;bottom:-7px;left:70%;width:2px;margin-left:-1px;background:linear-gradient(180deg,#f5dc9e,#c99b4b);box-shadow:0 0 6px rgba(255,220,150,.9)}
#${ROOT_ID} .nz-bar-line::after{content:"CLEAR";position:absolute;top:-19px;left:50%;transform:translateX(-50%);font-size:10px;letter-spacing:.25em;color:#e9c987;font-family:"Cormorant Garamond","Cinzel",serif;text-shadow:0 0 6px rgba(255,210,130,.6)}
#${ROOT_ID} .nz-bar-line::before{content:"";position:absolute;top:-7px;left:50%;width:30px;height:5px;margin-left:-15px;border-bottom:1px solid #d9b46a;border-radius:0 0 50% 50%}
#${ROOT_ID} .nz-jt{position:absolute;left:50%;top:48%;transform:translateX(-50%);font-size:34px;font-style:italic;font-weight:400;letter-spacing:.18em;white-space:nowrap;pointer-events:none;z-index:4;animation:nzJt .7s ease-out forwards;padding:0 56px}
#${ROOT_ID} .nz-jt::before,#${ROOT_ID} .nz-jt::after{content:"";position:absolute;top:50%;width:44px;height:1px;background:linear-gradient(90deg,transparent,currentColor);opacity:.7}
#${ROOT_ID} .nz-jt::before{left:4px}
#${ROOT_ID} .nz-jt::after{right:4px;transform:scaleX(-1)}
#${ROOT_ID} .nz-jt.perfect{color:#fff3d6;text-shadow:0 0 16px rgba(255,220,150,.9)}
#${ROOT_ID} .nz-jt.good{color:#dfe6ff;text-shadow:0 0 14px rgba(160,180,255,.85)}
#${ROOT_ID} .nz-jt.nice{color:#dff8ec;text-shadow:0 0 12px rgba(150,230,200,.8)}
#${ROOT_ID} .nz-jt.miss{color:rgba(205,200,232,.7);text-shadow:0 0 10px rgba(120,110,200,.5)}
@keyframes nzJt{0%{transform:translate(-50%,6px);opacity:0;filter:blur(4px)}22%{transform:translate(-50%,0);opacity:1;filter:blur(0)}70%{opacity:1}100%{transform:translate(-50%,-16px);opacity:0;filter:blur(2px)}}
/* ボタンは canvas に描く。ここは触れる場所だけ */
#${ROOT_ID} .nz-pads{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 54px);display:flex;justify-content:center;gap:4px;z-index:6;touch-action:none}
#${ROOT_ID} .nz-pad{width:84px;height:84px;border-radius:50% !important;padding:0;border:0 !important;background:transparent !important;box-shadow:none !important;-webkit-tap-highlight-color:transparent;outline:none}
#${ROOT_ID} .nz-pause{position:absolute;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;background:rgba(6,4,20,.55)}
#${ROOT_ID} .nz-card{position:absolute;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(3,4,13,.35)}
#${ROOT_ID} .nz-card-in{width:min(84vw,330px);padding:28px 22px 20px;text-align:center;border:1px solid rgba(222,192,130,.5);outline:1px solid rgba(222,192,130,.18);outline-offset:4px;
  background:linear-gradient(180deg,rgba(30,36,80,.38),rgba(8,10,28,.55));backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 0 50px rgba(120,140,255,.12)}
#${ROOT_ID} .nz-title{font-size:12px;letter-spacing:.6em;color:rgba(220,228,255,.6);margin-left:.6em}
#${ROOT_ID} .nz-title b{display:block;font-size:30px;letter-spacing:.2em;font-weight:300;color:rgba(250,251,255,.95);margin:8px 0 4px .2em;text-shadow:0 0 22px rgba(180,195,255,.6)}
#${ROOT_ID} .nz-sub{font-family:"Noto Serif JP",serif;font-size:10px;letter-spacing:.35em;color:rgba(210,220,255,.5);margin:2px 0 18px}
#${ROOT_ID} .nz-howto{font-family:"Noto Serif JP",serif;font-size:11.5px;line-height:1.9;color:rgba(232,236,255,.78);text-align:left;margin:0 0 16px}
#${ROOT_ID} .nz-howto i{display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 2px;vertical-align:0}
#${ROOT_ID} .nz-lv{display:flex;gap:6px}
#${ROOT_ID} .nz-test{display:inline-block;font-size:10px;letter-spacing:.3em;padding:3px 10px 3px 13px;margin:0 0 12px;border:1px solid rgba(222,192,130,.45);color:rgba(255,232,190,.85)}
#${ROOT_ID} .nz-sel{position:relative;overflow:hidden;margin:4px -6px 0;touch-action:pan-y;user-select:none;-webkit-user-select:none}
#${ROOT_ID} .nz-sel-track{display:flex;transition:transform .32s cubic-bezier(.2,.8,.2,1)}
#${ROOT_ID} .nz-sel-item{flex:0 0 100%;padding:18px 0 14px;text-align:center}
#${ROOT_ID} .nz-sel-item i{display:block;font-style:normal;font-size:13px;color:rgba(255,232,190,.8);margin-bottom:4px}
#${ROOT_ID} .nz-sel-item b{display:block;font-family:"Noto Serif JP",serif;font-size:28px;font-weight:400;letter-spacing:.18em;margin-left:.18em;color:rgba(250,251,255,.96);text-shadow:0 0 20px rgba(180,195,255,.6)}
#${ROOT_ID} .nz-sel-item small{display:block;margin-top:18px;font-size:10px;letter-spacing:.4em;color:rgba(220,228,255,.55)}
#${ROOT_ID} .nz-sel-item em{display:block;font-style:normal;font-size:22px;letter-spacing:.14em;color:rgba(245,247,255,.9);margin-top:2px}
#${ROOT_ID} .nz-sel-item span{display:block;font-size:11px;letter-spacing:.2em;color:rgba(255,232,190,.75);margin-top:3px;min-height:1.4em}
#${ROOT_ID} .nz-sel-arrow{position:absolute;top:50%;transform:translateY(-50%);width:30px;height:60px;border:0 !important;background:transparent !important;box-shadow:none !important;color:rgba(230,236,255,.45);font-size:24px;padding:0}
#${ROOT_ID} .nz-sel-arrow.l{left:0}
#${ROOT_ID} .nz-sel-arrow.r{right:0}
#${ROOT_ID} .nz-dots{display:flex;justify-content:center;gap:9px;margin:2px 0 8px}
#${ROOT_ID} .nz-dots i{width:6px;height:6px;transform:rotate(45deg);background:rgba(220,228,255,.25)}
#${ROOT_ID} .nz-dots i.on{background:rgba(255,232,190,.95);box-shadow:0 0 8px rgba(255,220,160,.8)}
#${ROOT_ID} .nz-record{font-size:12px;letter-spacing:.3em;color:rgba(255,236,200,.95);text-shadow:0 0 12px rgba(255,220,160,.8);margin:-2px 0 4px;animation:nzBlink 1.2s ease-in-out infinite}
#${ROOT_ID} .nz-best{font-size:11px;letter-spacing:.2em;color:rgba(220,228,255,.6);margin:-4px 0 4px}
#${ROOT_ID} .nz-songs{display:flex;gap:6px;margin-bottom:6px}
#${ROOT_ID} .nz-songs .nz-btn{font-size:13px;letter-spacing:.08em}
#${ROOT_ID} .nz-btn{display:block;width:100%;padding:11px 0;margin-top:8px;border:1px solid rgba(220,228,255,.28);background:rgba(255,255,255,.04);color:rgba(240,244,255,.9);
  font-family:"Noto Serif JP",serif;font-size:13px;letter-spacing:.2em}
#${ROOT_ID} .nz-btn.on{border-color:rgba(255,238,200,.7);background:rgba(255,236,190,.12);box-shadow:0 0 14px rgba(255,225,160,.25)}
#${ROOT_ID} .nz-btn.main{border-color:rgba(200,214,255,.55);background:rgba(170,190,255,.14);box-shadow:0 0 18px rgba(160,180,255,.25);letter-spacing:.4em}
#${ROOT_ID} .nz-res{display:grid;grid-template-columns:1fr auto;gap:5px 10px;font-size:15px;margin:10px 0 16px;text-align:left;color:rgba(235,240,255,.85)}
#${ROOT_ID} .nz-res span:nth-child(odd){letter-spacing:.15em;font-size:13px}
#${ROOT_ID} .nz-big{font-size:28px;letter-spacing:.18em;font-weight:300;color:rgba(250,251,255,.95);text-shadow:0 0 16px rgba(180,195,255,.55);margin:6px 0}
#${ROOT_ID} .nz-over{position:absolute;inset:0;z-index:8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;pointer-events:none;
  background:radial-gradient(ellipse at 50% 45%,rgba(4,5,16,.25),rgba(4,5,16,.85));animation:nzOver 1.6s ease-out both}
#${ROOT_ID} .nz-over b{font-size:30px;font-weight:300;letter-spacing:.35em;color:rgba(240,242,255,.9);text-shadow:0 0 18px rgba(170,180,230,.6)}
#${ROOT_ID} .nz-over span{font-family:"Noto Serif JP",serif;font-size:12px;letter-spacing:.4em;color:rgba(210,215,240,.65)}
@keyframes nzOver{from{opacity:0}to{opacity:1}}
#${ROOT_ID} .nz-verdict{font-size:12px;letter-spacing:.5em;margin:4px 0 2px .5em}
#${ROOT_ID} .nz-verdict.clear{color:rgba(255,236,200,.95);text-shadow:0 0 12px rgba(255,220,160,.8)}
#${ROOT_ID} .nz-verdict.failed{color:rgba(200,206,235,.7)}
#${ROOT_ID} .nz-loading{position:absolute;left:0;right:0;top:44%;text-align:center;z-index:9;font-size:11px;letter-spacing:.7em;color:rgba(220,228,255,.6);animation:nzBlink 1.4s ease-in-out infinite}
@keyframes nzBlink{50%{opacity:.3}}
`;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------
  // 画面
  // ---------------------------------------------------------
  function open(){
    if(root) return;
    songList();
    css();
    root = document.createElement('div'); root.id = ROOT_ID;
    root.innerHTML = `<canvas></canvas>
      <div class="nz-hud"><div class="nz-score"><small>SCORE</small><b data-score>0000000</b></div>
        <div class="nz-right"><button type="button" class="nz-x" data-close aria-label="一時停止"><span data-x-label>✕</span></button>
          <div class="nz-combo" data-combo><b data-combo-n>0</b><small>COMBO</small></div></div></div>
      <div class="nz-gauge"><div class="nz-song"><i>♪</i><span data-song-title>${cur().title}</span></div>
        <div class="nz-bar" data-bar><div class="nz-bar-fill" data-gauge></div><div class="nz-bar-ticks"></div><div class="nz-bar-line"></div></div></div>
      <div class="nz-pads">${COLORS.map((c, i) => `<button type="button" class="nz-pad" data-pad="${i}" style="--c:${c.rgb.join(',')}" aria-label="${c.name}"></button>`).join('')}</div>`;
    document.body.appendChild(root);
    canvas = root.querySelector('canvas'); ctx = canvas.getContext('2d');
    resize(); window.addEventListener('resize', resize);
    syncMainBgm();
    root.querySelector('[data-close]').addEventListener('click', () => {
      if(game && !game.ended) pauseGame();
      else if(game) return; // 終わった直後（リザルト待ち）は何もしない
      else if(screen === 'select'){ const c = root.querySelector('.nz-card'); if(c) c.remove(); showTop(); }
      else close();
    });
    if(!bgImg){ bgImg = new Image(); bgImg.onload = () => { if(canvas) buildSky(); }; bgImg.src = BG_SRC; }
    // ボタン：押さえている間は光る。指を離さずに別のボタンへ滑らせると、入ったボタンがそのまま反応する
    const pads = root.querySelector('.nz-pads');
    const laneAt = (x, y) => { const el = document.elementFromPoint(x, y); const b = el && el.closest && el.closest('[data-pad]'); return b && root.contains(b) ? Number(b.dataset.pad) : -1; };
    pads.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-pad]'); if(!b) return;
      e.preventDefault();
      try{ b.releasePointerCapture(e.pointerId); }catch(_){}
      const lane = Number(b.dataset.pad);
      held.set('p' + e.pointerId, lane); paintHeld(); press(lane);
    });
    root.addEventListener('pointermove', e => {
      const key = 'p' + e.pointerId; if(!held.has(key)) return;
      const lane = laneAt(e.clientX, e.clientY);
      if(lane === held.get(key)) return;
      held.set(key, lane); paintHeld();
      if(lane >= 0) press(lane);
    });
    const up = e => { if(held.delete('p' + e.pointerId)) paintHeld(); };
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp);
    idleLoop();
    showTop();
  }
  function close(){
    if(!root) return;
    stopGame(); cancelAnimationFrame(idleRaf);
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', resize);
    held.clear();
    root.remove(); root = null; canvas = null; ctx = null; bg = null;
    syncMainBgm();
  }
  function syncMainBgm(){ try{ if(typeof window.syncMainBgmToHome === 'function') window.syncMainBgmToHome(); }catch(_){} }
  function onKey(e){
    if(!root || e.repeat) return;
    const i = COLORS.findIndex(c => c.key === String(e.key).toLowerCase()); if(i < 0) return;
    held.set('k' + i, i); paintHeld(); press(i);
  }
  function onKeyUp(e){ const i = COLORS.findIndex(c => c.key === String(e.key).toLowerCase()); if(i >= 0 && held.delete('k' + i)) paintHeld(); }
  function paintHeld(){
    if(!root) return;
    const on = new Set(held.values());
    root.querySelectorAll('[data-pad]').forEach(b => b.classList.toggle('down', on.has(Number(b.dataset.pad))));
  }
  const $ = s => root.querySelector(s);
  function card(html){
    const old = root.querySelector('.nz-card'); if(old) old.remove();
    const el = document.createElement('div'); el.className = 'nz-card';
    el.innerHTML = `<div class="nz-card-in">${html}</div>`;
    root.appendChild(el); return el;
  }
  // build2465: トップ・曲選択に戻ったら、上の表示（スコア・コンボ・ゲージ）を始める前の状態に戻す
  function resetHud(){
    if(!root || game) return;
    $('[data-score]').textContent = pad7(0);
    $('[data-combo-n]').textContent = 0; $('[data-combo]').classList.remove('on');
    $('[data-gauge]').style.width = (GAUGE_START * 100) + '%';
    const bar = $('[data-bar]'); bar.classList.remove('clear'); bar.classList.remove('danger');
  }
  // build2465: トップ画面
  function showTop(){
    screen = 'top'; resetHud();
    const el = card(`
      <div class="nz-title">NOTES of<b>ZERAPHIA</b></div><div class="nz-sub">夜空に、音を灯す</div>
      <div class="nz-test">TEST PLAY</div>
      <p class="nz-howto">星の海に浮かぶ道を、音の光が渡ってくる。<br>
      光がボタンに重なった瞬間にボタンに触れると、光が弾けて消える。<br>
      タイミングよく押すと、光は昇っていく。<br>
      MISSすると灯火が消えていく。<br>
      70%以上でクリア。<br>
      0%になるとそこでおしまい。<br>
      さあ、頑張って。</p>
      <button type="button" class="nz-btn main" data-play-top>遊ぶ</button>`);
    el.querySelector('[data-play-top]').addEventListener('click', () => { el.remove(); showSelect(); });
  }
  // build2465: 曲選択（左右スワイプで切替・PLAY だけ）
  function showSelect(){
    screen = 'select'; resetHud();
    const list = songList();
    const item = sg => { const b = bestOf(sg.id);
      return `<div class="nz-sel-item"><i>♪</i><b>${sg.title}</b><small>HIGH SCORE</small><em>${b ? pad7(b.score) : '-------'}</em>
        <span>${b ? `RANK ${b.rank}${b.clear ? '　CLEAR' : ''}` : ''}</span></div>`; };
    const el = card(`
      <div class="nz-title">SELECT</div>
      <div class="nz-sel" data-sel><div class="nz-sel-track" data-track>${list.map(item).join('')}</div>
        <button type="button" class="nz-sel-arrow l" data-step="-1" aria-label="前の曲">‹</button>
        <button type="button" class="nz-sel-arrow r" data-step="1" aria-label="次の曲">›</button></div>
      <div class="nz-dots">${list.map((_, i) => `<i data-dot="${i}"></i>`).join('')}</div>
      <button type="button" class="nz-btn main" data-start>PLAY</button>`);
    const track = el.querySelector('[data-track]'), sel = el.querySelector('[data-sel]');
    const paint = dx => {
      track.style.transform = `translateX(calc(${-songIdx * 100}% + ${dx || 0}px))`;
      el.querySelectorAll('[data-dot]').forEach(d => d.classList.toggle('on', Number(d.dataset.dot) === songIdx));
      const t = root.querySelector('[data-song-title]'); if(t) t.textContent = cur().title;
    };
    const go = step => { songIdx = (songIdx + step + list.length) % list.length; track.style.transition = ''; paint(); };
    el.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => go(Number(b.dataset.step))));
    let sx = null, sy = 0, pid = null;
    sel.addEventListener('pointerdown', e => { if(e.target.closest('[data-step]')) return; sx = e.clientX; sy = e.clientY; pid = e.pointerId; track.style.transition = 'none'; });
    sel.addEventListener('pointermove', e => { if(sx === null || e.pointerId !== pid) return; paint((e.clientX - sx) * 0.6); });
    const end = e => {
      if(sx === null || e.pointerId !== pid) return;
      const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
      track.style.transition = '';
      if(Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1); else paint();
    };
    sel.addEventListener('pointerup', end); sel.addEventListener('pointercancel', end);
    paint();
    el.querySelector('[data-start]').addEventListener('click', () => { el.remove(); screen = 'play'; startGame(); });
  }
  const showTitle = showTop;

  // ---------------------------------------------------------
  // 曲・効果音
  // ---------------------------------------------------------
  function makeSong(){
    const el = new Audio(cur().src);
    el.preload = 'auto'; el.volume = 0.9; el.setAttribute('playsinline', '');
    const clk = { ms:0, started:false, failed:false, base:0, basePerf:0, last:0 };
    el.addEventListener('error', () => { clk.failed = true; });
    return {
      el, clk,
      play(){ const r = el.play(); if(r && r.catch) r.catch(() => { clk.failed = true; }); },
      // build2460: 画面の時計（performance.now）でなめらかに進め、曲の再生位置とのずれは少しずつ直す。
      //   Android では currentTime が飛び飛びに更新され、毎フレーム寄せるとノーツが前後に揺れて2つに見えていた
      now(){
        const p = performance.now();
        const playing = !el.paused && el.readyState >= 2;
        if(!clk.started){
          if(playing){ clk.started = true; clk.base = el.currentTime * 1000; clk.basePerf = p; clk.last = clk.base; }
          return clk.last;
        }
        if(!playing && el.paused) return clk.last;
        let est = clk.base + (p - clk.basePerf);
        const raw = el.currentTime * 1000, err = raw - est;
        if(Math.abs(err) > 150){ clk.base = raw; clk.basePerf = p; est = raw; }   // 大きくずれた（止まった・飛んだ）時だけ合わせ直す
        else { clk.base += err * 0.02; est = clk.base + (p - clk.basePerf); }   // 小さなずれは、ゆっくり
        if(est < clk.last) est = clk.last;                                        // 戻る方向には動かさない
        clk.last = est; clk.ms = est;
        return est;
      },
      ended(){ return el.ended; },
      stop(){ try{ el.pause(); el.removeAttribute('src'); el.load(); }catch(_){} }
    };
  }
  // 触れた時の音：グラスハープのような、短く澄んだ音
  function makeSfx(){
    const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return null;
    const ac = new AC(); const g0 = ac.createGain(); g0.gain.value = 0.22; g0.connect(ac.destination);
    const NOTE = [76, 79, 83, 88];
    function bell(midi, peak, dec){
      const t = ac.currentTime;
      [1, 2.01, 3.02].forEach((m, k) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12) * m;
        const pk = peak / (1 + k * 2.2);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec / (1 + k * 0.6));
        o.connect(g); g.connect(g0); o.start(t); o.stop(t + dec + 0.05);
      });
    }
    return { ac, tap:(c) => bell(NOTE[c], 0.3, 0.45), close:() => { try{ ac.close(); }catch(_){} } };
  }

  // ---------------------------------------------------------
  // ゲーム
  // ---------------------------------------------------------
  function startGame(){
    stopGame();
    const song = makeSong(), sfx = makeSfx();
    const song0 = cur(); game_song = song0;
    { const t = root.querySelector('[data-song-title]'); if(t) t.textContent = song0.title; }
    const slots = song0.slotsMs;
    const src = useSaved && song0.savedNotes && song0.savedNotes() ? song0.savedNotes() : song0.autoNotes(level);
    const chart = src.map(([slot, color]) => ({ slot, t: slots[slot], lane: color, judged:null, jAt:0 }));
    const gaugeMax = Math.max(60, Math.min(200, Math.round(chart.length / 4)));
    const g0 = Math.round(gaugeMax * GAUGE_START);
    game = { song, sfx, chart, raf:0, score:0, combo:0, maxCombo:0, gaugeMax, gauge: g0, gaugeVisual: g0, pending: 0, flights: [], gameOver:false,
      light:GAUGE_START * 100, lightShown:GAUGE_START * 100,
      count:{ perfect:0, good:0, nice:0, miss:0 }, ended:false, waitMs:0, lastPerf:performance.now(), fx:[], sparks:[], lanePulse:[0,0,0,0],
      endT: chart.length ? chart[chart.length - 1].t + 2500 : 3000 };
    if(sfx){ try{ sfx.ac.resume(); }catch(_){} }
    { const xl = root.querySelector('[data-x-label]'); if(xl) xl.textContent = 'II'; }
    song.play(); setLoading(true); updateHud();
    cancelAnimationFrame(idleRaf);
    game.raf = requestAnimationFrame(loop);
  }
  // build2461: 一時停止（右上のひし形）。build2465: メニューは「最初から／終了する」だけ
  function pauseGame(){
    const g = game; if(!g || g.ended || g.paused) return;
    g.paused = true; try{ g.song.el.pause(); }catch(_){}
    const o = document.createElement('div'); o.className = 'nz-pause';
    o.innerHTML = `<div class="nz-card-in"><div class="nz-title">MENU<b>${cur().title}</b></div>
      <button type="button" class="nz-btn main" data-retry>最初から</button>
      <button type="button" class="nz-btn" data-quit>終了する</button></div>`;
    root.appendChild(o);
    o.querySelector('[data-retry]').addEventListener('click', () => { o.remove(); root.querySelectorAll('.nz-over').forEach(e => e.remove()); startGame(); });
    o.querySelector('[data-quit]').addEventListener('click', () => { o.remove(); stopGame(); root.querySelectorAll('.nz-over').forEach(e => e.remove()); idleLoop(); showTop(); });
  }
  function stopGame(){
    if(!game) return;
    cancelAnimationFrame(game.raf);
    game.song.stop(); if(game.sfx) game.sfx.close();
    game = null; setLoading(false);
    { const xl = root && root.querySelector('[data-x-label]'); if(xl) xl.textContent = '✕'; }
  }
  function setLoading(on){
    if(!root) return;
    let el = root.querySelector('.nz-loading');
    if(on && !el){ el = document.createElement('div'); el.className = 'nz-loading'; el.textContent = 'LOADING'; root.appendChild(el); }
    if(!on && el) el.remove();
  }
  function loop(){
    if(!game || !root) return;
    const g = game;
    if(g.paused){ draw(g.song.clk.last, g); g.raf = requestAnimationFrame(loop); return; }
    if(!g.song.clk.started && g.song.clk.last > 0){ g.song.now(); draw(g.song.clk.last, g); g.raf = requestAnimationFrame(loop); return; } // 再開の直後
    if(!g.song.clk.started){
      const p = performance.now(); g.waitMs += p - g.lastPerf; g.lastPerf = p;
      g.song.now();
      if(g.song.clk.failed || g.waitMs > 8000){ stopGame(); showError(); return; }
      draw(0, null); g.raf = requestAnimationFrame(loop); return;
    }
    setLoading(false);
    const now = g.song.now();
    for(const n of g.chart){
      if(n.judged) continue;
      if(now - n.t > WIN.nice) judge(n, 'miss', now); else break;
      if(g.gameOver) break;
    }
    g.lightShown += (g.light - g.lightShown) * 0.08;
    draw(now, g);
    if(g.gameOver && !g.ended){ g.ended = true; gameOverFx(); setTimeout(showResult, 2200); }
    if(!g.ended && (now > g.endT || g.song.ended())){ g.ended = true; setTimeout(showResult, 900); }
    g.raf = requestAnimationFrame(loop);
  }
  function press(lane){
    if(!game || game.ended || game.paused || game.gameOver || !game.song.clk.started) return;
    const now = game.song.now();
    game.lanePulse[lane] = 1;
    let best = null, bestD = Infinity;
    for(const n of game.chart){
      if(n.judged) continue;
      const d = n.t - now;
      if(d > WIN.nice) break;
      if(n.lane !== lane) continue;
      if(Math.abs(d) <= WIN.nice && Math.abs(d) < bestD){ best = n; bestD = Math.abs(d); }
    }
    if(!best) return;
    const kind = bestD <= WIN.perfect ? 'perfect' : bestD <= WIN.good ? 'good' : 'nice';
    if(game.sfx) game.sfx.tap(lane);
    judge(best, kind, now);
  }
  function judge(n, kind, now){
    const g = game; if(!g) return;
    n.judged = kind; n.jAt = now;
    g.count[kind]++;
    g.score += SCORE[kind] + (kind === 'miss' ? 0 : Math.min(g.combo, 100) * 5);
    if(kind === 'miss') g.combo = 0; else { g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); }
    g.gauge = Math.max(0, Math.min(g.gaugeMax, g.gauge + GAUGE_STEP[kind]));
    g.light = g.gauge / g.gaugeMax * 100;
    if(g.gauge <= 0) g.gameOver = true;
    if(kind !== 'miss'){
      const t = performance.now();
      g.fx.push({ lane: n.lane, t, kind });
      const cnt = kind === 'perfect' ? 10 : kind === 'good' ? 5 : 8;
      for(let i = 0; i < cnt; i++) g.sparks.push({ lane: n.lane, t, dx: (Math.random() - .5) * 1.6, dy: -(0.4 + Math.random() * (kind === 'nice' ? 0.9 : 1.2)), r: 0.8 + Math.random() * 1.6, life: 500 + Math.random() * 500 });
      // PERFECT・GOOD：光の玉がゲージへ。ゲージの見た目は届いた時に伸びる
      const add = GAUGE_STEP[kind];
      if(add > 0){
        const amt = Math.max(0, g.gauge - Math.max(0, g.gaugeVisual + g.pending)); // 上限で頭打ちの分は飛ばさない
        const step = Math.min(add, amt);
        g.pending += step;
        g.flights.push({ lane: n.lane, t, kind, amt: step, dur: kind === 'perfect' ? 620 : 520, side: Math.random() < .5 ? -1 : 1, trail: [] });
      }
    }
    if(kind === 'miss' || kind === 'nice') g.gaugeVisual = Math.max(0, g.gauge - g.pending);
    const jt = document.createElement('div'); jt.className = 'nz-jt ' + kind; jt.textContent = kind;
    root.querySelectorAll('.nz-jt').forEach(e => e.remove());
    root.appendChild(jt); setTimeout(() => jt.remove(), 750);
    updateHud();
  }
  function updateHud(){
    if(!root || !game) return;
    $('[data-score]').textContent = String(game.score).padStart(7, '0');
    $('[data-combo-n]').textContent = game.combo;
    $('[data-combo]').classList.toggle('on', game.combo >= 2);
    const pct = Math.max(0, Math.min(game.gaugeMax, game.gaugeVisual)) / game.gaugeMax * 100;
    $('[data-gauge]').style.width = pct.toFixed(1) + '%';
    const bar = $('[data-bar]');
    bar.classList.toggle('clear', pct >= GAUGE_CLEAR * 100);
    bar.classList.toggle('danger', pct > 0 && pct < 15);
  }

  // ---------------------------------------------------------
  // 描画
  // ---------------------------------------------------------
  function resize(){
    if(!canvas) return;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = root.clientWidth; H = root.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    padGeo = null; measurePads();
    buildSky();
  }
  // 動かない空（夜空のグラデーション・星雲・天の川）は一度だけ描いておく
  // build2461: 背景（背景画像＋金の細い飾り枠）は一度だけ描いておく
  function buildSky(){
    bg = document.createElement('canvas'); bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext('2d'); b.setTransform(DPR, 0, 0, DPR, 0, 0);
    b.fillStyle = '#0a0820'; b.fillRect(0, 0, W, H);
    if(bgImg && bgImg.complete && bgImg.naturalWidth){
      const sc = Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight);
      const iw = bgImg.naturalWidth * sc, ih = bgImg.naturalHeight * sc;
      b.drawImage(bgImg, (W - iw) / 2, (H - ih) / 2, iw, ih);
    } else {
      const sky = b.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#07061a'); sky.addColorStop(0.5, '#1a1446'); sky.addColorStop(1, '#0b0a24');
      b.fillStyle = sky; b.fillRect(0, 0, W, H);
    }
    // 上と下を少し暗く（文字とボタンを読みやすく）
    const vg = b.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(6,4,20,.45)'); vg.addColorStop(0.2, 'rgba(6,4,20,0)'); vg.addColorStop(0.8, 'rgba(6,4,20,0)'); vg.addColorStop(1, 'rgba(6,4,20,.35)');
    b.fillStyle = vg; b.fillRect(0, 0, W, H);
    // 金の細い飾り枠
    const gold = 'rgba(222,192,130,.55)', ins = 9;
    b.strokeStyle = gold; b.lineWidth = 1;
    b.strokeRect(ins + 0.5, ins + 0.5, W - ins * 2 - 1, H - ins * 2 - 1);
    b.strokeStyle = 'rgba(222,192,130,.22)'; b.strokeRect(ins + 4.5, ins + 4.5, W - ins * 2 - 9, H - ins * 2 - 9);
    const orn = (x, y, dir) => { // 上下まん中の飾り（弧と星）
      b.strokeStyle = gold; b.lineWidth = 1;
      for(const sgn of [-1, 1]){
        b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + sgn * 30, y + dir * 14, x + sgn * 70, y + dir * 2); b.stroke();
        b.beginPath(); b.moveTo(x + sgn * 8, y + dir * 3); b.quadraticCurveTo(x + sgn * 26, y + dir * 20, x + sgn * 44, y + dir * 10); b.stroke();
      }
      starBurstOn(b, x, y + dir * 6, 16, '255,236,200', 0.95);
    };
    orn(W / 2, ins, 1); orn(W / 2, H - ins, -1);
    for(const [x, y] of [[ins, ins], [W - ins, ins], [ins, H - ins], [W - ins, H - ins]]) starBurstOn(b, x, y, 7, '255,236,200', 0.8);
    starBurstOn(b, ins, H * 0.42, 6, '255,236,200', 0.6); starBurstOn(b, W - ins, H * 0.42, 6, '255,236,200', 0.6);
    stars = Array.from({ length: 36 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.5, r: Math.random() * 1.2 + 0.5, p: Math.random() * 6.28, sp: 500 + Math.random() * 1500 }));
    motes = Array.from({ length: 18 }, () => ({ x: Math.random() * W, y: Math.random() * H, vy: 0.05 + Math.random() * 0.12, r: Math.random() * 1.6 + 0.6, p: Math.random() * 6.28 }));
    petals = Array.from({ length: 7 }, () => newPetal(true));
  }
  // 4方向に光が伸びる星（ボタンの芯・飾り）
  function starBurstOn(c, x, y, size, rgb, a){
    c.save(); c.globalAlpha = a;
    const g = c.createRadialGradient(x, y, 0, x, y, size * 0.9);
    g.addColorStop(0, `rgba(255,255,255,1)`); g.addColorStop(0.3, `rgba(${rgb},.75)`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, size * 0.9, 0, Math.PI * 2); c.fill();
    c.fillStyle = `rgba(255,255,255,.95)`;
    c.beginPath(); c.moveTo(x - size * 1.6, y); c.quadraticCurveTo(x, y - size * 0.12, x + size * 1.6, y); c.quadraticCurveTo(x, y + size * 0.12, x - size * 1.6, y); c.fill();
    c.beginPath(); c.moveTo(x, y - size * 1.6); c.quadraticCurveTo(x + size * 0.12, y, x, y + size * 1.6); c.quadraticCurveTo(x - size * 0.12, y, x, y - size * 1.6); c.fill();
    c.restore();
  }
  let petals = [];
  function newPetal(anyY){
    return { x: Math.random() * W * 1.1 - W * 0.05, y: anyY ? Math.random() * H : -20, vx: 0.15 + Math.random() * 0.3, vy: 0.25 + Math.random() * 0.35, r: 4 + Math.random() * 4, rot: Math.random() * 6.28, vr: (Math.random() - .5) * 0.03, p: Math.random() * 6.28 };
  }
  const S1 = 1 / (1 + K_DEPTH);
  // build2457: 判定位置はボタンの真ん中。4本の筋がボタンの真ん中を通るように、道の幅と中心を合わせる
  let padGeo = null;
  function measurePads(){
    if(!root) return;
    const pads = [...root.querySelectorAll('[data-pad]')].map(b => b.getBoundingClientRect());
    const rr = root.getBoundingClientRect();
    if(pads.length !== 4 || !pads[0].width) return;
    const cx = pads.map(r => r.left + r.width / 2 - rr.left), cy = pads[0].top + pads[0].height / 2 - rr.top;
    padGeo = { judgeY: cy, center: (cx[0] + cx[3]) / 2, half: (cx[3] - cx[0]) / 1.5 };
  }
  function geo(){
    if(!padGeo) measurePads();
    const judgeY = padGeo ? padGeo.judgeY : H - 60;
    return { horizonY: H * 0.24, judgeY, roadHalf: padGeo ? padGeo.half : W * 0.44, center: padGeo ? padGeo.center : W / 2 };
  }
  function proj(z, G){
    const s = 1 / (1 + K_DEPTH * Math.max(-0.13, z));
    const k = (s - S1) / (1 - S1);
    return { y: G.horizonY + (G.judgeY - G.horizonY) * k, s: Math.max(0.015, k) };
  }
  function curveAt(now){ return 0.5 * Math.sin(now / 3400) + 0.25 * Math.sin(now / 1500 + 1.3); }
  function centerX(z, cv){ return (padGeo ? padGeo.center : W / 2) + cv * W * 0.6 * z * z; }

  let idleRaf = 0;
  function idleLoop(){ if(!root || game) return; draw(performance.now() * 0.6, null); idleRaf = requestAnimationFrame(idleLoop); }

  // build2460: 光の絵は色ごとに1回だけ作って、毎フレームは貼るだけ（スマホで重くならないように）
  const spriteCache = new Map();
  function sprite(key, make){
    let c = spriteCache.get(key);
    if(!c){ c = document.createElement('canvas'); c.width = c.height = 64; make(c.getContext('2d')); spriteCache.set(key, c); }
    return c;
  }
  function glowSprite(c){
    return sprite('g' + c, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  }
  function orbSprite(c){
    return sprite('o' + c, x => {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.95)'); g.addColorStop(0.32, `rgba(${c},.9)`); g.addColorStop(0.62, `rgba(${c},.32)`); g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    });
  }
  function glowDot(x, y, r, c, a){
    if(a <= 0.003 || r <= 0.2) return;
    ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
  }

  function draw(now, g){
    if(!ctx || !bg) return;
    const G = geo(), t = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const light = g ? g.lightShown / 100 : 1;
    // またたく星
    for(const st of stars){
      const a = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t / st.sp + st.p))) * (0.45 + 0.55 * light);
      glowDot(st.x, st.y, st.r * 3.2, '225,222,255', a * 0.5);
      ctx.fillStyle = `rgba(245,244,255,${a.toFixed(2)})`; ctx.fillRect(st.x - st.r / 2, st.y - st.r / 2, st.r, st.r);
    }
    // 流れ星（ときどき）
    if(!shoot && Math.random() < 0.004) shoot = { x: Math.random() * W * 0.8 + W * 0.2, y: Math.random() * H * 0.3, t };
    if(shoot){
      const k = (t - shoot.t) / 900;
      if(k > 1) shoot = null;
      else {
        const x = shoot.x - k * 170, y = shoot.y + k * 90;
        const gr = ctx.createLinearGradient(x, y, x + 70, y - 37);
        gr.addColorStop(0, `rgba(255,255,255,${(0.85 * (1 - k)).toFixed(2)})`); gr.addColorStop(1, 'rgba(200,190,255,0)');
        ctx.strokeStyle = gr; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 70, y - 37); ctx.stroke();
      }
    }
    // 漂う光の粒
    for(const m of motes){
      m.y -= m.vy; if(m.y < -5){ m.y = H + 5; m.x = Math.random() * W; }
      glowDot(m.x + Math.sin(t / 2000 + m.p) * 6, m.y, m.r * 4, '200,190,255', 0.12 * (0.5 + 0.5 * Math.sin(t / 900 + m.p)));
    }

    // 光の道（夜を映す、半透明の道。縁は白く光る）
    const cv = curveAt(now);
    const slotAt = (game_song || cur()).slotAt, spb = (game_song || cur()).slotsPerBar || 6;
    const slotNow = g ? slotAt(now) : now / 300;
    const lookSlots = g ? slotAt(now + LOOKAHEAD_MS) - slotNow : LOOKAHEAD_MS / 300;
    const N = 40, pts = [];
    for(let i = 0; i <= N; i++){
      const z = 1 - i / N * 1.13;
      const p = proj(z, G);
      pts.push({ z, y: p.y, cx: centerX(Math.max(0, z), cv), hw: G.roadHalf * p.s, s: p.s });
    }
    const vis = 0.22 + light * 0.85;
    for(let i = 0; i < N; i++){
      const a = pts[i], b = pts[i + 1], zm = (a.z + b.z) / 2;
      let al = 0.5 + 0.28 * (1 - Math.max(0, Math.min(1, zm)));
      if(zm > vis) al *= Math.max(0, 1 - (zm - vis) / 0.15);
      al *= Math.min(1, (1.02 - zm) / 0.12);
      ctx.fillStyle = `rgba(24,18,62,${al.toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(a.cx - a.hw, a.y); ctx.lineTo(a.cx + a.hw, a.y); ctx.lineTo(b.cx + b.hw, b.y); ctx.lineTo(b.cx - b.hw, b.y); ctx.closePath(); ctx.fill();
    }
    const strokeU = (u, alpha, width, glow) => {
      ctx.lineCap = 'round';
      for(let i = 0; i < N; i++){
        const a = pts[i], b = pts[i + 1], zm = (a.z + b.z) / 2;
        let al = alpha * Math.min(1, (1.02 - zm) / 0.25);
        if(zm > vis) al *= Math.max(0, 1 - (zm - vis) / 0.12);
        if(al <= 0.01) continue;
        ctx.beginPath(); ctx.moveTo(a.cx + u * a.hw, a.y); ctx.lineTo(b.cx + u * b.hw, b.y);
        if(glow){ ctx.lineWidth = width * 6; ctx.strokeStyle = `rgba(185,170,255,${(al * 0.14).toFixed(3)})`; ctx.stroke(); }
        ctx.lineWidth = width; ctx.strokeStyle = `rgba(240,238,255,${al.toFixed(3)})`; ctx.stroke();
      }
    };
    strokeU(-1, 0.95, 1.8, true); strokeU(1, 0.95, 1.8, true);
    strokeU(-0.5, 0.16, 0.8, false); strokeU(0, 0.2, 0.8, false); strokeU(0.5, 0.16, 0.8, false);
    // 小節ごとの、道を横切るごく淡い線
    for(let sl = Math.ceil(slotNow / spb) * spb; sl < slotNow + lookSlots; sl += spb){
      const z = (sl - slotNow) / lookSlots; if(z < 0.04 || z > vis + 0.05) continue;
      const p = proj(z, G), cx = centerX(z, cv), hw = G.roadHalf * p.s;
      const fade = Math.min(1, (1.02 - z) / 0.3) * (z > vis ? Math.max(0, 1 - (z - vis) / 0.05) : 1) * Math.min(1, z / 0.25);
      ctx.strokeStyle = `rgba(225,220,255,${(0.1 * fade).toFixed(3)})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - hw, p.y); ctx.lineTo(cx + hw, p.y); ctx.stroke();
    }
    glowDot(pts[0].cx, pts[0].y, 30, '220,215,255', 0.35 * Math.min(1, light + 0.2));

    // 判定ライン：画面の端から端まで光る線と、小さな星
    const jp = proj(0, G), jcx = centerX(0, cv), jhw = G.roadHalf * jp.s;
    const lg = ctx.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, 'rgba(240,236,255,.15)'); lg.addColorStop(0.5, 'rgba(240,236,255,.85)'); lg.addColorStop(1, 'rgba(240,236,255,.15)');
    ctx.strokeStyle = lg; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(14, jp.y); ctx.lineTo(W - 14, jp.y); ctx.stroke();
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(190,175,255,.08)'; ctx.beginPath(); ctx.moveTo(14, jp.y); ctx.lineTo(W - 14, jp.y); ctx.stroke();
    starBurstOn(ctx, 16, jp.y, 6, '240,236,255', 0.9); starBurstOn(ctx, W - 16, jp.y, 6, '240,236,255', 0.9);
    // ボタン（輪・目盛りの飾り・軌道の楕円・芯の星）
    const pulse = g ? g.lanePulse : [0, 0, 0, 0];
    const on = new Set(held.values());
    for(let l = 0; l < 4; l++){
      const x = jcx + LANE_U[l] * jhw, y = jp.y, c = COLORS[l], col = c.rgb.join(',');
      const hot = Math.max(pulse[l], on.has(l) ? 0.55 : 0);
      const R = 36;
      glowDot(x, y, R * 1.5, col, 0.12 + hot * 0.35);
      ctx.lineWidth = 6; ctx.strokeStyle = rgba(c, (0.12 + hot * 0.2).toFixed(2)); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.8; ctx.strokeStyle = rgba(c, (0.85 + hot * 0.15).toFixed(2)); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = rgba(c, (0.45 + hot * 0.3).toFixed(2)); ctx.beginPath(); ctx.arc(x, y, R * 0.72, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y, R * 0.98, R * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = rgba(c, 0.9); // 上下左右の小さなひし形
      for(const [dx, dy] of [[0, -R], [0, R], [-R, 0], [R, 0]]){
        ctx.beginPath(); ctx.moveTo(x + dx, y + dy - 3); ctx.lineTo(x + dx + 2.2, y + dy); ctx.lineTo(x + dx, y + dy + 3); ctx.lineTo(x + dx - 2.2, y + dy); ctx.closePath(); ctx.fill();
      }
      starBurstOn(ctx, x, y, 9 + hot * 6, col, 0.9);
      if(g) pulse[l] *= 0.88;
    }
    if(g || true){ // 花びら
      for(const pt of petals){
        pt.x += pt.vx + Math.sin(t / 1300 + pt.p) * 0.25; pt.y += pt.vy; pt.rot += pt.vr;
        if(pt.y > H + 20 || pt.x > W + 20) Object.assign(pt, newPetal(false));
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot); ctx.scale(1, 0.45 + 0.35 * Math.sin(t / 700 + pt.p));
        ctx.fillStyle = 'rgba(255,205,225,.55)'; ctx.beginPath(); ctx.ellipse(0, 0, pt.r, pt.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // ノーツ：光の粒（白い芯・淡い色の光・道に落ちる光の楕円）
    if(g){
      const list = [];
      for(const n of g.chart){
        const z = (n.t - now) / LOOKAHEAD_MS;
        if(z > 1.02) break;
        if(n.judged) continue; // build2458: 消したノーツも、MISSしたノーツも、その場で消える
        if(z < -0.12) continue;
        list.push([z, n]);
      }
      for(let i = list.length - 1; i >= 0; i--){
        const [z, n] = list[i];
        const p = proj(z, G), cx = centerX(Math.max(0, z), cv), hw = G.roadHalf * p.s;
        const x = cx + LANE_U[n.lane] * hw, y = p.y, c = COLORS[n.lane];
        let alpha = z <= vis ? 1 : Math.max(0, 1 - (z - vis) / 0.08);
        if(z > 0.9) alpha *= Math.max(0, (1.02 - z) / 0.12);
        const missed = n.judged === 'miss';
        if(missed) alpha *= Math.max(0, 0.6 - (now - n.jAt) / 500);
        if(alpha <= 0.01) continue;
        // build2459: ノーツは1つの光の粒だけ（白い芯＋その色のやわらかい光）。輪や浮かぶ粒を重ねると、近づいた時に2つ3つに見えていた
        const R = Math.max(3, 17 * p.s);
        ctx.globalAlpha = alpha;
        ctx.drawImage(orbSprite(c.rgb.join(',')), x - R * 1.6, y - R * 1.6, R * 3.2, R * 3.2);
        ctx.globalAlpha = 1;
      }
      // 触れた時：光の輪が広がり、星屑が舞い上がる
      g.fx = g.fx.filter(f => t - f.t < 600);
      for(const f of g.fx){
        const k = (t - f.t) / 600, x = jcx + LANE_U[f.lane] * jhw, c = COLORS[f.lane];
        const big = f.kind === 'perfect' ? 1.35 : f.kind === 'good' ? 1 : 0.85;
        const r = jhw * (0.16 + k * 0.42) * big;
        ctx.strokeStyle = rgba(c, ((1 - k) * 0.8).toFixed(2)); ctx.lineWidth = f.kind === 'perfect' ? 1.8 : 1.2;
        ctx.beginPath(); ctx.ellipse(x, jp.y, r, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
        if(f.kind === 'perfect'){ ctx.beginPath(); ctx.ellipse(x, jp.y, r * 0.6, r * 0.18, 0, 0, Math.PI * 2); ctx.stroke(); }
        glowDot(x, jp.y - 10, jhw * 0.3 * (1 - k * 0.5) * big, c.rgb.join(','), 0.35 * (1 - k));
      }
      // build2458: ゲージへ吸い込まれる光の玉
      if(g.flights.length){
        const tgt = gaugeTarget();
        const arrived = [];
        for(const f of g.flights){
          const k = Math.min(1, (t - f.t) / f.dur);
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // ゆっくり→速く→ゆっくり
          const x0 = jcx + LANE_U[f.lane] * jhw, y0 = jp.y - 14;
          // build2459: 道の外側（左の2色は左の端、右の2色は右の端）を回ってゲージへ。道の上を横切るとノーツに見えるため
          const cx1 = f.lane < 2 ? -W * 0.08 : W * 1.08, cy1 = y0 - (y0 - tgt.y) * 0.45;
          const u = 1 - e, x = u * u * x0 + 2 * u * e * cx1 + e * e * tgt.x, y = u * u * y0 + 2 * u * e * cy1 + e * e * tgt.y;
          const c = COLORS[f.lane], col = c.rgb.join(','), per = f.kind === 'perfect';
          f.trail.push([x, y]); if(f.trail.length > (per ? 14 : 8)) f.trail.shift();
          f.trail.forEach(([tx, ty], i) => {
            const a = (i + 1) / f.trail.length;
            glowDot(tx, ty, (per ? 7 : 4.5) * a, col, (per ? 0.45 : 0.3) * a);
          });
          glowDot(x, y, per ? 22 : 13, col, per ? 0.55 : 0.4);
          ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(x, y, per ? 2.6 : 1.7, 0, Math.PI * 2); ctx.fill();
          if(per){ // 小さな星を連れて
            for(let j = 0; j < 4; j++){
              const ang = t / 140 + j * Math.PI / 2, rr = 9 + 3 * Math.sin(t / 90 + j);
              const sx = x + Math.cos(ang) * rr, sy = y + Math.sin(ang) * rr * 0.7;
              glowDot(sx, sy, 5, '255,245,220', 0.5); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(sx - 0.7, sy - 0.7, 1.4, 1.4);
            }
          }
          if(k >= 1) arrived.push(f);
        }
        if(arrived.length){
          g.flights = g.flights.filter(f => !arrived.includes(f));
          arrived.forEach(f => { g.pending = Math.max(0, g.pending - f.amt); g.gaugeVisual = Math.min(g.gauge, g.gaugeVisual + f.amt); flashGauge(f.kind === 'perfect'); });
          updateHud();
        }
      }
      g.sparks = g.sparks.filter(sp => t - sp.t < sp.life);
      for(const sp of g.sparks){
        const k = (t - sp.t) / sp.life, x = jcx + LANE_U[sp.lane] * jhw + sp.dx * 40 * k, y = jp.y - 8 + sp.dy * 90 * k;
        glowDot(x, y, sp.r * 3, COLORS[sp.lane].rgb.join(','), 0.7 * (1 - k));
        ctx.fillStyle = `rgba(255,255,255,${(0.9 * (1 - k)).toFixed(2)})`; ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      }
    }
    // 星明かりが届かない所は、道・光の筋・ノーツが遠くから淡く消える（上の各描画で vis を使う）
  }

  // ゲージの伸びている先（光の玉の行き先）
  function gaugeTarget(){
    const bar = root && root.querySelector('[data-bar]');
    if(!bar || !game) return { x: W / 2, y: 70 };
    const r = bar.getBoundingClientRect(), rr = root.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (game.gaugeVisual) / game.gaugeMax));
    return { x: r.left - rr.left + r.width * pct, y: r.top - rr.top + r.height / 2 };
  }
  function flashGauge(big){
    const bar = root && root.querySelector('[data-bar]'); if(!bar) return;
    bar.classList.remove('flash', 'flash-big'); void bar.offsetWidth;
    bar.classList.add(big ? 'flash-big' : 'flash');
  }

  // 星明かりが消えた：曲を静かに止め、画面に「GAME OVER」
  function gameOverFx(){
    const g = game; if(!g || !root) return;
    const el = g.song.el, v0 = el.volume, t0 = performance.now();
    const fade = () => {
      const k = (performance.now() - t0) / 1400;
      try{ el.volume = Math.max(0, v0 * (1 - k)); }catch(_){}
      if(k < 1 && game === g) requestAnimationFrame(fade); else { try{ el.pause(); }catch(_){} }
    };
    fade();
    const o = document.createElement('div'); o.className = 'nz-over';
    o.innerHTML = '<b>GAME OVER</b><span>光が、消えた</span>';
    root.appendChild(o);
  }

  function showError(){
    const el = card(`<div class="nz-title">NOTES of<b>ZERAPHIA</b></div><p class="nz-howto">曲を読み込めませんでした。通信の状態を確かめて、もう一度お試しください。</p>
      <button type="button" class="nz-btn main" data-back>もどる</button>`);
    el.querySelector('[data-back]').addEventListener('click', () => { el.remove(); idleLoop(); showTitle(); });
  }
  function showResult(){
    if(!root || !game) return;
    const g = game, total = g.chart.length;
    const rate = total ? Math.round((g.count.perfect * 100 + g.count.good * 70 + g.count.nice * 40) / total) : 0;
    const rank = rate >= 95 ? 'S' : rate >= 85 ? 'A' : rate >= 70 ? 'B' : rate >= 50 ? 'C' : 'D';
    const pct = Math.floor(g.gauge / g.gaugeMax * 100);
    const verdict = g.gameOver ? 'GAME OVER' : (pct >= GAUGE_CLEAR * 100 ? 'CLEAR' : 'FAILED');
    const res = { score:g.score, count:Object.assign({}, g.count), maxCombo:g.maxCombo, light:pct };
    // build2465: ハイスコア（曲ごと）
    const sid = (game_song || cur()).id, old = bestOf(sid);
    const isNew = !old || res.score > old.score;
    if(isNew && res.score > 0) saveBest(sid, { score:res.score, rank, clear: verdict === 'CLEAR', maxCombo:res.maxCombo, at: Date.now() });
    else if(old && verdict === 'CLEAR' && !old.clear) saveBest(sid, Object.assign({}, old, { clear:true }));
    const best = bestOf(sid);
    stopGame(); idleLoop();
    root.querySelectorAll('.nz-over').forEach(e => e.remove());
    const el = card(`
      <div class="nz-title">RESULT<b>${verdict}</b></div>
      <div class="nz-verdict ${verdict === 'CLEAR' ? 'clear' : 'failed'}">${verdict === 'CLEAR' ? '夜空に、音が灯った' : (g.gameOver ? '光が、消えた' : '光が、足りなかった')}　RANK ${rank}</div>
      <div class="nz-big">${pad7(res.score)}</div>
      ${isNew && res.score > 0 ? '<div class="nz-record">NEW RECORD</div>' : `<div class="nz-best">HIGH SCORE ${best ? pad7(best.score) : '-------'}</div>`}
      <div class="nz-res">
        <span>PERFECT</span><span>${res.count.perfect}</span>
        <span>GOOD</span><span>${res.count.good}</span>
        <span>NICE</span><span>${res.count.nice}</span>
        <span>MISS</span><span>${res.count.miss}</span>
        <span>MAX COMBO</span><span>${res.maxCombo}</span>
        <span>GAUGE</span><span>${res.light}%（クリア 70%）</span>
      </div>
      <button type="button" class="nz-btn main" data-retry>もう一度</button>
      <button type="button" class="nz-btn" data-title>終了する</button>`);
    screen = 'result';
    el.querySelector('[data-retry]').addEventListener('click', () => { el.remove(); screen = 'play'; startGame(); });
    el.querySelector('[data-title]').addEventListener('click', () => { el.remove(); showTop(); });
  }

  window.openNotesOfZeraphia = open;
  window.NotesOfZeraphia = Object.freeze({ open, close, _game: () => game, _now: () => game ? game.song.now() : 0 });
})();
