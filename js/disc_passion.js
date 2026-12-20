// =========================================================
// build2441: ミニゲーム「ディスク・パッション」（テスト版）
// ---------------------------------------------------------
// ・管理者パネルの「テスト：ディスク・パッション」から開く。window.openDiscPassion()
// ・塔に譜面のディスクが積み重なり、一定の速さで下へ流れて、判定ラインで消えていく。
//   1マス（build2452から半拍）＝ディスク1枚分。続くマスは隙間なく積み重なり、空きマスはディスク1枚分あく。
//   ディスクが判定ラインに来た瞬間に、同じ色のボタン（黄・赤・青・緑）をタップする。
// ・判定：PERFECT ±45ms / GOOD ±90ms / NICE ±140ms / それより外・押し忘れ・違う色は MISS。
// ・MISS するとトラッシュボックスにディスクが1枚たまり、PERFECT で1枚消える。
// ・build2445: BGMは audio/bgm_rhythm_01.mp3（シューティングの「律動」と同じ曲。3拍子・1拍約0.3秒・約3分20秒）。
//   曲の拍の位置（SONG_BEATS_MS。shooting_core.js の RHYTHM_BEATS_MS と同じ）にディスクを置き、
//   曲の区切り（SONG_SECTIONS）でディスクの多さを変える。時計は曲の再生位置（なめらかに補正）。
//   曲が読み込めない時だけ、WebAudio でテンポ128のビートをその場で鳴らす（前の方式）。
// ・PCで試す時はキーボード D F J K でも押せる。
// ・build2453: お任せ譜面（曲の分析から半拍マスに置く。やさしい／ふつう／むずかしい）。タイトルとエディタから。
// ・build2450: 譜面エディタ（タイトルの「譜面エディタ」）。曲を聞きながら、
//   録音（色ボタンを押すと近い拍にディスク）・一覧のマスをタップして置く／消す・保存・書き出し／読み込み・この譜面で遊ぶ。
//   保存した譜面は端末（localStorage：zeraphia_disc_passion_chart_v1）。保存した譜面があれば START はその譜面で遊ぶ。
// =========================================================
(function(){
  'use strict';
  const ROOT_ID = 'disc-passion-root';
  const BPM = 128;
  const BEAT = 60000 / BPM;            // 1拍（ms）
  const LEAD_BEATS = 8;                // 最初のノーツまで（2小節のカウント）
  const SONG_BARS = 24;                // 譜面の長さ（小節）
  const WIN = { perfect:45, good:90, nice:140 };
  const SCORE = { perfect:1000, good:600, nice:300, miss:0 };
  const PX_PER_BEAT = 17;   // build2446: 26→17（65%）。build2452: 1拍ではなく「半拍」ぶんの間隔（＝ディスク1枚）              // 1拍ぶんの間隔（px）＝ディスク1枚の厚み。続く拍は隙間なく積み重なり、休みの拍はディスク1枚分あく（build2444）
  const COLORS = [
    { id:'y', name:'黄', base:'#f4c21c', light:'#ffe680', dark:'#a87a00', key:'d' },
    { id:'r', name:'赤', base:'#e2343f', light:'#ff8b8b', dark:'#8f1220', key:'f' },
    { id:'b', name:'青', base:'#2f6ff0', light:'#8fb4ff', dark:'#143a9a', key:'j' },
    { id:'g', name:'緑', base:'#2fbf55', light:'#9af0a8', dark:'#11722c', key:'k' }
  ];

  let root = null, game = null;
  let songChartOverride = null; // build2450: 今回遊ぶ譜面（保存した譜面／エディタの譜面）。null ならお任せ譜面（build2453）
  let songAutoLevel = 1;        // build2453: お任せ譜面のむずかしさ（0やさしい・1ふつう・2むずかしい）

  // ---------------------------------------------------------
  // build2445: 曲（bgm_rhythm_01）の拍と区切り
  // ---------------------------------------------------------
  const SONG_SRC = 'audio/bgm_rhythm_01.mp3?v=1630';
  const SONG_BEATS_MS = Object.freeze([151,471,791,1111,1432,1752,2073,2393,2713,3032,3351,3669,3985,4300,4615,4928,5241,5553,5864,6173,6482,6789,7096,7403,7709,8014,8319,8623,8928,9234,9539,9844,10149,10454,10760,11066,11373,11681,11988,12296,12604,12913,13221,13529,13837,14145,14454,14763,15072,15381,15690,15999,16307,16615,16921,17228,17535,17841,18146,18452,18758,19064,19370,19675,19980,20285,20590,20895,21200,21505,21811,22116,22421,22725,23030,23335,23639,23944,24248,24552,24856,25161,25467,25772,26077,26382,26687,26991,27295,27600,27905,28210,28515,28820,29124,29429,29734,30039,30343,30647,30951,31255,31559,31863,32168,32473,32777,33081,33386,33690,33994,34299,34603,34908,35212,35516,35821,36125,36430,36734,37038,37343,37647,37951,38256,38560,38865,39170,39474,39778,40083,40387,40692,40996,41300,41605,41909,42214,42518,42822,43127,43431,43735,44040,44345,44649,44954,45258,45562,45866,46169,46473,46777,47081,47385,47689,47993,48297,48601,48904,49208,49511,49815,50119,50423,50728,51032,51336,51641,51945,52250,52554,52859,53163,53467,53772,54076,54381,54685,54989,55293,55597,55902,56206,56510,56815,57119,57423,57727,58032,58337,58641,58946,59250,59555,59859,60164,60468,60773,61077,61382,61686,61991,62295,62600,62904,63208,63513,63817,64121,64426,64730,65035,65340,65644,65949,66253,66557,66861,67165,67470,67774,68078,68382,68686,68990,69294,69598,69902,70206,70509,70813,71116,71420,71723,72026,72329,72633,72936,73240,73543,73846,74149,74452,74754,75057,75361,75664,75967,76271,76574,76878,77182,77485,77788,78092,78395,78699,79002,79305,79608,79912,80215,80519,80822,81125,81428,81730,82033,82336,82639,82943,83246,83549,83852,84155,84458,84762,85065,85368,85671,85974,86277,86580,86883,87186,87490,87793,88096,88399,88702,89004,89307,89609,89912,90215,90518,90820,91123,91425,91728,92030,92333,92635,92938,93240,93543,93845,94148,94450,94753,95056,95359,95662,95964,96267,96570,96873,97176,97479,97782,98085,98387,98690,98993,99296,99598,99901,100203,100506,100808,101110,101412,101714,102016,102319,102621,102923,103225,103527,103829,104131,104433,104735,105037,105339,105642,105944,106246,106548,106850,107152,107454,107756,108058,108360,108662,108963,109265,109566,109868,110170,110472,110774,111076,111378,111681,111983,112285,112587,112889,113192,113494,113797,114099,114402,114706,115009,115312,115615,115917,116220,116522,116825,117127,117430,117732,118034,118336,118639,118941,119243,119545,119846,120148,120450,120751,121053,121355,121656,121958,122260,122561,122863,123165,123467,123769,124071,124373,124675,124977,125278,125580,125882,126184,126485,126787,127089,127391,127693,127995,128297,128598,128900,129201,129503,129805,130107,130408,130710,131011,131313,131615,131917,132218,132520,132821,133123,133424,133726,134027,134329,134631,134932,135234,135535,135837,136138,136440,136742,137044,137346,137648,137950,138252,138554,138857,139158,139460,139762,140064,140367,140669,140971,141273,141574,141876,142177,142478,142778,143079,143380,143680,143981,144282,144582,144883,145184,145485,145785,146086,146387,146687,146988,147289,147590,147891,148192,148493,148795,149096,149397,149699,149999,150300,150601,150902,151202,151503,151803,152104,152404,152704,153004,153304,153604,153904,154203,154503,154802,155102,155402,155702,156002,156302,156602,156902,157201,157501,157801,158102,158402,158702,159002,159302,159602,159902,160202,160502,160802,161102,161402,161702,162002,162302,162602,162902,163202,163502,163802,164103,164403,164703,165003,165304,165604,165903,166202,166502,166801,167100,167400,167699,167997,168296,168594,168893,169191,169489,169787,170085,170384,170682,170981,171280,171578,171876,172174,172473,172771,173069,173368,173666,173964,174263,174561,174859,175158,175456,175754,176052,176350,176648,176946,177244,177543,177841,178139,178437,178736,179034,179332,179630,179929,180226,180525,180823,181122,181421,181721,182021,182323,182624,182926,183227,183529,183831,184134,184437,184740,185043,185347,185650,185954,186258,186562,186865,187166,187467,187767,188066,188366,188665,188962,189259,189555,189852,190148,190444,190740,191036,191331,191626,191922,192218,192514,192811,193108,193406,193704,194003,194302,194601,194901,195200,195500,195798,196097,196394,196691,196988,197284,197579,197875,198171,198466,198760,199053,199344,199634,199923]);
  const SONG_DOWNBEAT = 2;        // 拍2が1小節目の1拍目（3拍子）
  // build2452: 譜面のマスを「半拍」にした（1拍＝ディスク2枚分）。SONG_SLOTS_MS[マス] の時刻にディスクを置く
  //   偶数のマス＝拍ちょうど、奇数のマス＝拍と拍のまん中（裏）。1小節＝6マス
  const SONG_SLOTS_MS = Object.freeze((() => {
    const a = [];
    for(let i = 0; i < SONG_BEATS_MS.length; i++){
      a.push(SONG_BEATS_MS[i]);
      if(i + 1 < SONG_BEATS_MS.length) a.push((SONG_BEATS_MS[i] + SONG_BEATS_MS[i + 1]) / 2);
    }
    return a;
  })());
  const SLOT_DOWNBEAT = SONG_DOWNBEAT * 2, SLOTS_PER_BAR = 6;
  // build2453: お任せ譜面のための、曲の分析結果（半拍マスごと。0〜9）。
  //   SONG_ONSET＝その瞬間の音の立ち上がりの強さ（ドラム・メロディのアタック。前後2小節の中での相対値）
  //   SONG_LANE ＝メロディの高さ（前後1小節の中で 0低い〜3高い）→ ボタンの位置（黄＝低い … 緑＝高い）
  //   SONG_ENERGY＝その辺りの音量
  const SONG_ONSET = '9330308190603040608054823130102541997001034074369500503316201130647009290201010102525225426460568670979687102010403120213031952595900011214141509510302060343229904051603062679879300010716295902042207092225171225021403090206050419180708164301050719080308392604070405150306291903250430422400303908485300011120011902320216588501143505291228050409150407080503343209191238280247050706151103091209060719180604070405072408392912070704070415342333550200200910023900020946353410001903030602011403090301020901028905262410000510010502430912010700083812010903230910010916276500011511031901040900181802120503340608291955453300102900113900142918055400010001260207193909380303050518370504192719074304070303050906143809010606676623332409050905071912040401010401122111000925090715283200139857944504140800041505162705090800253923146200096701490321013820292006463700060502616904051607483915490402045204341306090906050817563947210300002609239965022510100900214223172909061508280102012704221608021803083601044901302517352427694210001221000516141800021900000940030522142839371905020707162836090524091508150404090757381835152100366900465901354605050303060922070931030214032503489702556503044900568906661607330508040909161518463906050801040314104019205200940012233710000968721412013202139093160101233710030109007056412432935720290112093121100200';
  const SONG_LANE = '3312031100323021000123232012301122312100012301031233112113100002222120023332012211003022330221110003221001212222033022102032132011310002232001211133132022102132012012212003301132131012100101321110333120231020222300101021131212330300012120331302010303221113210312202100100213230100233213200010132330100133301112003322210000333121000210122323100311320213221200001112321002031323201000330213220001321112230001331203210112200203220012013211023303111133310001113323101010201232210033210121301230010322300230130121233010003222310012233201101230112231300022331020002111321221331000121121222333002220002012132303011012310332201113100332212013202012012001121211231233210003022100230203210322120020110202231203021303122020002322331110122200132131120002301311220012022311031312120332211021220100023323102012033102310001111321202331110313200003212300112332112310003220000233110102232103030202010323021103321103003122123011321001011323012200320313122000013312111203030312321110301200331320001102132233011132010101031223322121100001212133321011210002320212321003030213231001020311031202020213131302120223110121200210333010221000132100112230220311310200220312013332200012021223300021013133220211010302130301120323211012003031210020333012103213100211003130230011033321201200020313211331301002322110000221132201031322101231001132013010123';
  const SONG_ENERGY = '1122212322223322222333234455433444689865444444445776666666655555545444433333332233222222222222223332222234555555555555565555799999987433333333433433454444444558988898888998777777776555544444787777887767777777888887877777777777787778877887777777887787887888888887877787777887788888877777776555688878876555655555677777666566776766667997777887777888877887887787777777887777788788788888887777887777787788788889987888888888888888888888888888888888887666787765797555798888886655687665777666787678887666787668988888887777898777787777787666887788887677788766787778998888877666777777887666787666777777777777887788888888876555776555786555788878877777777778877788788788877777787777887777778887788888888877778887888888888899888888887777777677886455676677776777777788788888899999976555666656888778888888888888788888888888998888888888898887788888899888999999989999998889999888999988898899888888899999999999998999888888889888876555555556555555555445786666666676898888888888987777888877887776787787777887888988888888888888888888777777777888777888888766788887888888788888888888899889988998899888888888888888888888888888997666887666787766888888897565798666577777778888899999999989999998998899889998999999999999999998899998978888876555555546636888777877667888689887898888988888888888888789988776666678888888987888777778888899753269852221110';
  function slotLabel(i){
    const bar = Math.floor((i - SLOT_DOWNBEAT) / SLOTS_PER_BAR), k = (i - SLOT_DOWNBEAT) % SLOTS_PER_BAR;
    return { bar, beat: Math.floor(k / 2), half: k % 2 === 1 };
  }
  const SONG_AUDIO_OFFSET_MS = 0; // 実機で音とディスクがずれる時の補正（+で判定を遅らせる）
  // [開始小節, 1小節に置くディスクの数の決め方]  rest:なし / walk:1拍目だけ / step:2つ / waltz:2〜3つ / full:3つ全部
  const SONG_SECTIONS = Object.freeze([
    [0, 'rest'], [2, 'walk'], [12, 'rest'], [18, 'step'], [32, 'step'], [46, 'waltz'], [88, 'full'],
    [96, 'waltz'], [120, 'waltz'], [136, 'full'], [152, 'rest'], [156, 'waltz'], [175, 'full'], [188, 'step'],
    [192, 'full'], [200, 'step'], [212, 'rest']
  ]);
  function songSection(bar){ let k = 'rest'; for(const e of SONG_SECTIONS) if(bar >= e[0]) k = e[1]; return k; }
  // build2450: 譜面の保存（[拍の番号, 色] の並び）。OFFICIAL_CHART は書き出した譜面を組み込む所（今は空＝ランダム）
  const CHART_KEY = 'zeraphia_disc_passion_chart_v1';
  const OFFICIAL_CHART = null;
  function loadSavedChart(){
    try{
      const d = JSON.parse(localStorage.getItem(CHART_KEY) || 'null');
      if(d && Array.isArray(d.notes) && d.notes.length) return normalizeChartNotes(upgradeNotes(d.notes, d.v));
    }catch(_){}
    return null;
  }
  // 1拍1マス（v1）の譜面は、半拍マス（v2）に直す
  function upgradeNotes(list, v){
    if(Number(v) >= 2) return list;
    return (list || []).map(n => Array.isArray(n) ? [Number(n[0]) * 2, n[1]] : { slot: Number(n && n.slot) * 2, color: n && n.color });
  }
  function normalizeChartNotes(list){
    const map = new Map();
    (list || []).forEach(n => {
      const slot = Math.floor(Number(Array.isArray(n) ? n[0] : n && n.slot));
      const color = Math.floor(Number(Array.isArray(n) ? n[1] : n && n.color));
      if(slot >= 0 && slot < SONG_SLOTS_MS.length && color >= 0 && color < 4) map.set(slot, color);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }
  function saveChart(notes){
    try{ localStorage.setItem(CHART_KEY, JSON.stringify({ v:2, song:'bgm_rhythm_01', notes: normalizeChartNotes(notes), savedAt: Date.now() })); return true; }
    catch(_){ return false; }
  }
  function chartFromNotes(notes){
    return normalizeChartNotes(notes).map(([slot, color]) => ({ slot, t: SONG_SLOTS_MS[slot] + SONG_AUDIO_OFFSET_MS, color, judged:null, el:null }));
  }
  // ランダム譜面を [拍, 色] の並びで（エディタの「自動で置く」用）
  function randomSongNotes(){ return buildSongChart(true).map(n => [n.slot, n.color]); }

  // ---------------------------------------------------------
  // build2453: お任せ譜面。曲の分析（音の立ち上がり・メロディの高さ）から、半拍マスに置く
  //   level 0＝やさしい / 1＝ふつう / 2＝むずかしい
  //   ・曲の区切り（SONG_SECTIONS）で多さを変える。休みの所には置かない
  //   ・拍ちょうどは音が少しでもあれば置き、裏は強い音がある所だけ
  //   ・色はメロディの高さ（低い＝黄 … 高い＝緑）。同じ色が3回続かないように少しずらす
  //   ・隙間なく続くのは最大 6／8／10 マスまで（息つぎ）
  // ---------------------------------------------------------
  const AUTO_LEVELS = Object.freeze([
    { name:'やさしい',   on:{ walk:5, step:4, waltz:4, full:3 }, off:{ walk:99, step:7,  waltz:6,  full:5 }, maxRun:4 },
    { name:'ふつう',     on:{ walk:4, step:3, waltz:2, full:2 }, off:{ walk:99, step:4,  waltz:3,  full:2 }, maxRun:6 },
    { name:'むずかしい', on:{ walk:3, step:1, waltz:1, full:0 }, off:{ walk:5,  step:2,  waltz:2,  full:1 }, maxRun:10 }
  ]);
  function autoSongNotes(level, fromSlot, toSlot){
    const L = AUTO_LEVELS[Math.max(0, Math.min(2, level | 0))];
    const from = Math.max(SLOT_DOWNBEAT, fromSlot == null ? SLOT_DOWNBEAT : fromSlot);
    const to = Math.min(SONG_SLOTS_MS.length, toSlot == null ? SONG_SLOTS_MS.length : toSlot);
    const out = [];
    let run = 0, lastSlot = -9, lastColor = -1, same = 0;
    for(let i = from; i < to; i++){
      const { bar, beat, half } = slotLabel(i);
      const kind = songSection(bar);
      if(kind === 'rest'){ run = 0; continue; }
      const st = Number(SONG_ONSET[i]) || 0;
      let place = half ? st >= L.off[kind] : st >= L.on[kind];
      if(!half && beat === 0 && st >= 1 && kind !== 'walk') place = true; // 小節の頭は置く（拍子がわかりやすい）
      if(kind === 'walk' && !half && beat !== 0 && L.on.walk > 3) place = false; // イントロは1拍目中心
      if(place && i === lastSlot + 1 && run >= L.maxRun) place = false;     // 息つぎ
      if(!place) continue;
      run = i === lastSlot + 1 ? run + 1 : 1;
      let c = Math.max(0, Math.min(3, Number(SONG_LANE[i]) || 0));
      if(c === lastColor){ same++; if(same >= 2){ c = c >= 2 ? c - 1 : c + 1; same = 0; } } else same = 0;
      out.push([i, c]);
      lastSlot = i; lastColor = c;
    }
    return out;
  }

  function buildSongChart(forceRandom){
    if(!forceRandom && songChartOverride) return chartFromNotes(songChartOverride);
    if(!forceRandom) return chartFromNotes(autoSongNotes(songAutoLevel)); // build2453: 指定が無ければお任せ譜面
    const notes = [];
    let last = -1;
    const pick = () => { let c; do { c = Math.floor(Math.random() * 4); } while(c === last && Math.random() < 0.55); last = c; return c; };
    const bars = Math.floor((SONG_BEATS_MS.length - SONG_DOWNBEAT) / 3);
    for(let bar = 0; bar < bars; bar++){
      const kind = songSection(bar);
      let pat;
      if(kind === 'rest') continue;
      if(kind === 'walk') pat = [0];
      else if(kind === 'step') pat = Math.random() < .5 ? [0, 1] : [0, 2];
      else if(kind === 'waltz') pat = Math.random() < .55 ? [0, 1, 2] : (Math.random() < .5 ? [0, 1] : [0, 2]);
      else pat = [0, 1, 2];
      pat.forEach(k => {
        const slot = SLOT_DOWNBEAT + bar * SLOTS_PER_BAR + k * 2; // 拍ちょうどのマス
        if(slot >= SONG_SLOTS_MS.length) return;
        notes.push({ slot, t: SONG_SLOTS_MS[slot] + SONG_AUDIO_OFFSET_MS, color: pick(), judged:null, el:null });
      });
    }
    return notes;
  }
  // 曲の時刻(ms) → 何マス目か（小数。1マス＝半拍）。ディスクを拍の位置ぴったりに積むため
  function songSlotAt(ms){
    const B = SONG_SLOTS_MS, n = B.length;
    if(ms <= B[0]) return (ms - B[0]) / (B[1] - B[0]);
    if(ms >= B[n - 1]) return n - 1 + (ms - B[n - 1]) / (B[n - 1] - B[n - 2]);
    let lo = 0, hi = n - 1;
    while(hi - lo > 1){ const mid = (lo + hi) >> 1; if(B[mid] <= ms) lo = mid; else hi = mid; }
    return lo + (ms - B[lo]) / (B[hi] - B[lo]);
  }
  // 曲の<audio>と、なめらかな時計（律動ステージと同じ考え方）
  function makeSong(){
    const el = new Audio(SONG_SRC);
    el.preload = 'auto'; el.loop = false; el.volume = 0.9;
    el.setAttribute('playsinline', '');
    const clk = { ms:0, lastPerf:0, started:false, failed:false };
    el.addEventListener('error', () => { clk.failed = true; });
    function tick(){
      const p = performance.now();
      const dt = clk.lastPerf ? Math.min(100, p - clk.lastPerf) : 0;
      clk.lastPerf = p;
      if(!el.paused && el.readyState >= 2){
        const raw = el.currentTime * 1000;
        if(!clk.started){ clk.started = true; clk.ms = raw; return; }
        const pred = clk.ms + dt;
        clk.ms = Math.abs(raw - pred) > 60 ? raw : pred + (raw - pred) * 0.15;
      }
    }
    return {
      el, clk,
      play(){ const r = el.play(); if(r && r.catch) r.catch(() => { clk.failed = true; }); },
      now(){ tick(); return clk.ms; },
      ended(){ return el.ended; },
      stop(){ try{ el.pause(); el.removeAttribute('src'); el.load(); }catch(_){} }
    };
  }

  // ---------------------------------------------------------
  // 譜面づくり（小節ごとのリズムの形 × 色）。毎回少し変わる
  // ---------------------------------------------------------
  const PATTERNS_EASY = [
    [0, 2], [0, 1, 2, 3], [0, 1, 2], [0, 2, 3], [0, 1, 3]
  ];
  // build2444: 1拍＝ディスク1枚にしたので、8分音符（半拍）はやめて、後半は休みの少ない並びにする
  const PATTERNS_HARD = [
    [0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 3], [0, 2, 3], [1, 2, 3], [0, 1, 2]
  ];
  function buildChart(){
    const notes = [];
    let last = -1;
    for(let bar = 0; bar < SONG_BARS; bar++){
      // 前半は休みが多め、後半は休みの少ない並び。8小節ごとに最後の小節で少し休む
      const hard = bar >= 8;
      const list = hard ? PATTERNS_HARD : PATTERNS_EASY;
      let pat = list[Math.floor(Math.random() * list.length)];
      if(bar % 8 === 7) pat = [0, 1, 2];
      pat.forEach(b => {
        let c;
        do { c = Math.floor(Math.random() * 4); } while(c === last && Math.random() < 0.55);
        last = c;
        const beat = LEAD_BEATS + bar * 4 + b;
        notes.push({ beat, slot: beat, t: beat * BEAT, color:c, judged:null, el:null });
      });
    }
    return notes;
  }

  // ---------------------------------------------------------
  // 音（WebAudio）。ビート・ベース・コードを先読みで予約していく
  // ---------------------------------------------------------
  const CHORDS = [ [57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62] ]; // Am F C G
  const BASS = [45, 41, 36, 43];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function makeAudio(){
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    const ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    // ノイズ（ハイハット・スネア用）
    const nb = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = nb.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    function env(g, t, a, peak, dec){ g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
    function kick(t){
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      env(g, t, 0.003, 0.9, 0.22); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
    }
    function noise(t, hp, peak, dec){
      const s = ctx.createBufferSource(); s.buffer = nb;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
      const g = ctx.createGain(); env(g, t, 0.002, peak, dec);
      s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dec + 0.05);
    }
    function tone(t, midi, type, peak, dec, cut){
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = type; o.frequency.value = mtof(midi); f.type = 'lowpass'; f.frequency.value = cut || 2400;
      env(g, t, 0.006, peak, dec); o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + dec + 0.05);
    }
    // ボタンを押した時の音（色ごとに高さを変える）
    const TAP = [76, 79, 83, 86];
    function tap(c, good){ const t = ctx.currentTime; tone(t, TAP[c] + (good ? 0 : -12), 'triangle', good ? 0.22 : 0.12, 0.12, 5000); }
    function missSound(){ const t = ctx.currentTime; tone(t, 40, 'sawtooth', 0.12, 0.16, 600); }
    // 8分音符ごとに予約
    let nextStep = 0, t0 = 0, timer = 0, totalSteps = 0, hits = new Set();
    function scheduleStep(step, when){
      const beat = step / 2, bar = Math.floor(beat / 4), inBar = beat % 4;
      const playing = beat >= LEAD_BEATS - 0.01;
      if(step % 2 === 0){
        if(!playing){ tone(when, inBar === 0 ? 84 : 79, 'square', 0.16, 0.06, 4000); return; } // カウント
        kick(when);
        if(inBar === 1 || inBar === 3) noise(when, 1800, 0.35, 0.14); // スネア
        if(inBar === 0){
          const ch = CHORDS[(bar - LEAD_BEATS / 4) % 4 < 0 ? 0 : (bar - LEAD_BEATS / 4) % 4];
          ch.forEach(m => tone(when, m, 'sawtooth', 0.045, BEAT * 3.6 / 1000, 1400));
        }
      }
      if(!playing) return;
      noise(when, 7000, step % 2 ? 0.16 : 0.08, 0.04); // ハイハット
      const bi = ((bar - LEAD_BEATS / 4) % 4 + 4) % 4;
      if(step % 2 === 1 || inBar === 0) tone(when, BASS[bi] + (step % 4 === 3 ? 12 : 0), 'square', 0.12, 0.16, 700);
      // 譜面のある所に、うすく目印の音
      if(hits.has(step)) tone(when, 88, 'sine', 0.05, 0.05, 6000);
    }
    function start(chart){
      totalSteps = (LEAD_BEATS + SONG_BARS * 4 + 4) * 2;
      chart.forEach(n => { if(n.beat == null) n.beat = n.slot; });
      hits = new Set(chart.map(n => Math.round(n.beat * 2)));
      t0 = ctx.currentTime + 0.25; nextStep = 0;
      timer = setInterval(() => {
        while(nextStep < totalSteps && t0 + nextStep * BEAT / 2000 < ctx.currentTime + 0.12){
          scheduleStep(nextStep, t0 + nextStep * BEAT / 2000); nextStep++;
        }
      }, 25);
    }
    // 曲の中の今の時刻（ms）。出力の遅れぶんを引いて、聞こえている音に合わせる
    function now(){ return (ctx.currentTime - t0) * 1000 - ((ctx.outputLatency || ctx.baseLatency || 0) * 1000); }
    function stop(){ clearInterval(timer); timer = 0; try{ master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); }catch(_){} setTimeout(() => { try{ ctx.close(); }catch(_){} }, 300); }
    return { ctx, start, now, stop, tap, missSound };
  }

  // ---------------------------------------------------------
  // 見た目
  // ---------------------------------------------------------
  function css(){
    if(document.getElementById('disc-passion-style')) return;
    const st = document.createElement('style'); st.id = 'disc-passion-style';
    st.textContent = `
#${ROOT_ID}{position:fixed;inset:0;z-index:2147482500;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
  font-family:"Arial Rounded MT Bold","Hiragino Maru Gothic ProN","M PLUS Rounded 1c",sans-serif;color:#fff;
  background:radial-gradient(120% 70% at 50% 0%,#1d2f6e 0%,#0b1233 55%,#05081a 100%)}
#${ROOT_ID} *{box-sizing:border-box}
#${ROOT_ID} .dp-stars{position:absolute;inset:0;background-image:radial-gradient(1.5px 1.5px at 12% 18%,#fff8,transparent),radial-gradient(1px 1px at 33% 9%,#fff9,transparent),radial-gradient(1.5px 1.5px at 71% 14%,#fff7,transparent),radial-gradient(1px 1px at 88% 26%,#fff8,transparent),radial-gradient(1px 1px at 52% 22%,#fff6,transparent)}
#${ROOT_ID} .dp-city{position:absolute;left:0;right:0;bottom:0;height:46%;opacity:.9;
  background:
   linear-gradient(transparent 0,transparent 100%),
   repeating-linear-gradient(90deg,#0d1640 0 26px,#111c4d 26px 30px,#0a1236 30px 58px,#0f1946 58px 66px);
  -webkit-mask:linear-gradient(180deg,transparent 0,#000 18%);mask:linear-gradient(180deg,transparent 0,#000 18%)}
#${ROOT_ID} .dp-city::before{content:"";position:absolute;inset:0;
  background-image:radial-gradient(1.6px 1.6px at 20% 30%,#ffd96a,transparent),radial-gradient(1.6px 1.6px at 47% 52%,#ffd96a,transparent),radial-gradient(1.6px 1.6px at 66% 38%,#9fd0ff,transparent),radial-gradient(1.6px 1.6px at 83% 61%,#ffd96a,transparent),radial-gradient(1.6px 1.6px at 9% 70%,#9fd0ff,transparent);
  background-size:120px 90px;opacity:.85}
#${ROOT_ID} .dp-spot{position:absolute;bottom:20%;width:90px;height:85%;transform-origin:50% 100%;
  background:linear-gradient(0deg,rgba(255,255,255,.22),rgba(255,255,255,0));clip-path:polygon(42% 100%,58% 100%,100% 0,0 0);filter:blur(2px);animation:dpSpot 4.2s ease-in-out infinite alternate}
#${ROOT_ID} .dp-spot.s2{animation-delay:-2.1s}
@keyframes dpSpot{from{transform:rotate(-24deg)}to{transform:rotate(22deg)}}
#${ROOT_ID} .dp-hud{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 10px);display:flex;align-items:flex-start;justify-content:space-between;padding:0 14px;z-index:5}
#${ROOT_ID} .dp-score{font-size:17px;letter-spacing:.12em;color:#9fe4ff;text-shadow:0 0 8px #2f8cff,0 2px 0 #05216b}
#${ROOT_ID} .dp-score small{display:block;font-size:10px;letter-spacing:.25em;color:#ffd75e;text-shadow:0 0 6px #b06d00}
#${ROOT_ID} .dp-x{width:38px;height:38px;border-radius:50%;border:2px solid rgba(255,255,255,.55);background:rgba(10,16,48,.6);color:#fff;font-size:18px;line-height:1}
#${ROOT_ID} .dp-combo{position:absolute;left:0;right:0;top:15%;text-align:center;z-index:4;pointer-events:none;opacity:0;transition:opacity .15s}
#${ROOT_ID} .dp-combo.on{opacity:1}
#${ROOT_ID} .dp-combo b{display:block;font-size:44px;line-height:1;color:#fff;text-shadow:0 0 14px #ff5fd2,0 3px 0 #7a1468}
#${ROOT_ID} .dp-combo small{font-size:11px;letter-spacing:.35em;color:#ffc4f0}
/* 塔 */
#${ROOT_ID} .dp-tower{position:absolute;left:6%;width:58%;top:12%;bottom:calc(env(safe-area-inset-bottom,0px) + 150px);z-index:3}
#${ROOT_ID} .dp-lane{position:absolute;left:0;right:0;top:0;bottom:0;overflow:hidden;z-index:2;
  -webkit-mask:linear-gradient(180deg,transparent 0,#000 16%);mask:linear-gradient(180deg,transparent 0,#000 16%)}
#${ROOT_ID} .dp-pole{position:absolute;left:50%;top:0;bottom:74px;width:22px;transform:translateX(-50%);background:linear-gradient(90deg,#1b2357,#4f5fae 50%,#1b2357);opacity:.75}
#${ROOT_ID} .dp-disc{position:absolute;left:50%;top:0;width:176px;height:17px;margin-left:-88px;margin-top:-8.5px;border-radius:4px;will-change:transform;
  background:linear-gradient(180deg,var(--l) 0 38%,var(--b) 38% 76%,var(--d) 76% 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 0 0 1px rgba(0,0,0,.18),0 2px 0 rgba(0,0,0,.35)}
/* build2441: ボタンの位置を示す印。黄＝左端／赤＝左から2番目／青＝3番目／緑＝右端（ディスクを4つに分けた真ん中） */
#${ROOT_ID} .dp-disc::after,#${ROOT_ID} .dp-fly::after,#${ROOT_ID} .dp-tdisc::after{content:"";position:absolute;left:var(--mx,50%);top:0;width:17%;height:100%;transform:translateX(-50%);border-radius:3px;
  background:linear-gradient(180deg,#fff,rgba(255,255,255,.88));
  box-shadow:inset 0 -2px 0 rgba(150,160,190,.55),0 0 0 1px rgba(30,20,60,.3),0 0 8px 2px rgba(255,255,255,.6)}
#${ROOT_ID} .dp-tdisc::after{display:none} /* build2449: トラッシュのディスクには、ボタン位置の白い帯を付けない */
#${ROOT_ID} .dp-disc.rest{--l:#7d8496;--b:#4c5263;--d:#2c303b;opacity:.55;width:160px;margin-left:-80px;height:14px;margin-top:-7px;border-radius:4px}
#${ROOT_ID} .dp-disc.rest::after{display:none}
/* build2447: MISSしたディスク。色が抜けてグレーになり、そのまま下へ流れていく */
#${ROOT_ID} .dp-disc.missed{--l:#8a8f9e !important;--b:#585d6b !important;--d:#343843 !important;opacity:.78;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.25),inset 0 0 0 1px rgba(0,0,0,.3),0 2px 0 rgba(0,0,0,.35);animation:dpMissed .45s ease-out}
#${ROOT_ID} .dp-disc.missed::after{background:linear-gradient(180deg,#b9bcc6,#9a9eaa)!important;box-shadow:none!important}
@keyframes dpMissed{0%{filter:brightness(2.2) sepia(1) hue-rotate(-40deg) saturate(4)}35%{filter:brightness(1.3) sepia(1) hue-rotate(-40deg) saturate(3)}100%{filter:none}}
#${ROOT_ID} .dp-judge-line{position:absolute;left:-4%;right:-4%;bottom:74px;height:4px;margin-bottom:-2px;border-radius:2px;background:linear-gradient(90deg,transparent,#fff 18%,#fff 82%,transparent);box-shadow:0 0 12px #7fd0ff,0 0 24px #3a8bff}
#${ROOT_ID} .dp-base{position:absolute;left:50%;bottom:0;width:200px;height:56px;transform:translateX(-50%);border-radius:0 0 14px 14px;
  background:linear-gradient(180deg,#c7cfe6,#7d88aa 40%,#46507a);box-shadow:inset 0 3px 0 rgba(255,255,255,.6),0 6px 14px rgba(0,0,0,.5)}
#${ROOT_ID} .dp-base::before{content:"";position:absolute;left:8%;right:8%;top:-9px;height:18px;border-radius:50%;background:radial-gradient(#ffffff,#a9b6dc 60%,#6b78a6)}
#${ROOT_ID} .dp-fx{position:absolute;inset:0;z-index:3;pointer-events:none}
#${ROOT_ID} .dp-flash{position:absolute;left:50%;bottom:74px;width:190px;height:30px;margin-left:-95px;margin-bottom:-15px;border-radius:50%;pointer-events:none;
  background:radial-gradient(closest-side,#fff,var(--c) 45%,transparent);animation:dpFlash .32s ease-out forwards}
@keyframes dpFlash{from{transform:scale(.7);opacity:1}to{transform:scale(1.6,2.2);opacity:0}}
#${ROOT_ID} .dp-fly{position:absolute;left:50%;bottom:74px;width:176px;height:17px;margin-left:-88px;margin-bottom:-8.5px;border-radius:4px;pointer-events:none;
  background:linear-gradient(180deg,var(--l) 0 42%,var(--b) 42% 78%,var(--d) 78% 100%);animation:dpFly .42s ease-out forwards}
@keyframes dpFly{to{transform:translate(var(--fx),-70px) scale(.5) rotate(var(--fr));opacity:0}}
#${ROOT_ID} .dp-jt{position:absolute;left:50%;bottom:120px;transform:translateX(-50%);font-size:34px;font-weight:900;font-style:italic;letter-spacing:.02em;white-space:nowrap;pointer-events:none;
  -webkit-text-stroke:2px #1a0c33;paint-order:stroke fill;animation:dpJt .55s ease-out forwards}
#${ROOT_ID} .dp-jt.perfect{background:linear-gradient(180deg,#fff6a8,#ffb22e 55%,#ff5a1f);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 8px rgba(255,170,40,.8))}
#${ROOT_ID} .dp-jt.good{color:#7fd8ff;filter:drop-shadow(0 0 6px rgba(60,160,255,.8))}
#${ROOT_ID} .dp-jt.nice{color:#7cf08a;filter:drop-shadow(0 0 6px rgba(40,200,80,.8))}
#${ROOT_ID} .dp-jt.miss{color:#c7c9d6;-webkit-text-stroke:2px #3a1220;filter:drop-shadow(0 0 4px rgba(255,60,80,.7))}
@keyframes dpJt{0%{transform:translateX(-50%) scale(1.5);opacity:0}18%{transform:translateX(-50%) scale(1);opacity:1}75%{opacity:1}100%{transform:translate(-50%,-24px);opacity:0}}
/* トラッシュボックス */
#${ROOT_ID} .dp-trash{position:absolute;right:5%;width:27%;bottom:calc(env(safe-area-inset-bottom,0px) + 150px);height:46%;z-index:3;display:flex;flex-direction:column;align-items:center}
#${ROOT_ID} .dp-trash-label{font-size:11px;letter-spacing:.2em;color:#ffb3b3;text-shadow:0 0 6px #ff3b5c;margin-bottom:4px}
#${ROOT_ID} .dp-trash-label b{font-size:18px;letter-spacing:0;margin-left:4px;color:#fff}
#${ROOT_ID} .dp-bin{position:relative;flex:1;width:100%;border:2px solid rgba(190,210,255,.6);border-top:0;border-radius:0 0 14px 14px;
  background:linear-gradient(90deg,rgba(150,180,255,.12),rgba(150,180,255,.04) 30%,rgba(150,180,255,.04) 70%,rgba(150,180,255,.14));box-shadow:inset 0 -10px 24px rgba(255,60,90,.12);overflow:hidden}
#${ROOT_ID} .dp-bin::before{content:"";position:absolute;left:-6%;right:-6%;top:0;height:8px;border-radius:4px;background:linear-gradient(180deg,#dfe6ff,#8592c4)}
#${ROOT_ID} .dp-bin.full{border-color:#ff6b7f;box-shadow:inset 0 -14px 30px rgba(255,60,90,.35),0 0 14px rgba(255,60,90,.5)}
#${ROOT_ID} .dp-tdisc{position:absolute;left:8%;right:8%;height:12px;border-radius:4px;
  background:linear-gradient(180deg,var(--l) 0 42%,var(--b) 42% 78%,var(--d) 78% 100%);transition:bottom .2s}
#${ROOT_ID} .dp-tdisc.in{animation:dpIn .35s cubic-bezier(.3,1.4,.5,1)}
@keyframes dpIn{from{transform:translateY(-140px) rotate(-14deg);opacity:.2}}
#${ROOT_ID} .dp-tdisc.out{animation:dpOut .35s ease-in forwards}
@keyframes dpOut{to{transform:translateY(-60px) scale(1.3);opacity:0}}
/* ボタン */
#${ROOT_ID} .dp-pads{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 22px);display:flex;justify-content:center;gap:12px;z-index:6}
#${ROOT_ID} .dp-pad{width:74px;height:74px;border-radius:50%;border:4px solid #fff;padding:0;position:relative;
  background:radial-gradient(circle at 50% 35%,var(--l),var(--b) 55%,var(--d));box-shadow:0 5px 0 var(--d),0 8px 14px rgba(0,0,0,.5);transition:transform .05s,box-shadow .05s}
#${ROOT_ID} .dp-pad::after{content:"";position:absolute;left:24%;top:14%;width:52%;height:26%;border-radius:50%;background:rgba(255,255,255,.55)}
#${ROOT_ID} .dp-pad.down{transform:translateY(4px);box-shadow:0 1px 0 var(--d),0 3px 6px rgba(0,0,0,.5);filter:brightness(1.25)}
/* タイトル・結果 */
#${ROOT_ID} .dp-card{position:absolute;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(4,6,20,.55)}
#${ROOT_ID} .dp-card-in{width:min(86vw,340px);padding:24px 20px 18px;border-radius:20px;text-align:center;background:linear-gradient(180deg,rgba(32,46,110,.96),rgba(14,18,52,.96));border:2px solid rgba(160,200,255,.5);box-shadow:0 0 30px rgba(80,140,255,.35)}
#${ROOT_ID} .dp-title{font-size:30px;font-style:italic;font-weight:900;line-height:1.05;background:linear-gradient(180deg,#fff6a8,#ffb22e 55%,#ff5a1f);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:1.5px #2a0f45;paint-order:stroke fill}
#${ROOT_ID} .dp-sub{font-size:10px;letter-spacing:.35em;color:#9fe4ff;margin:6px 0 14px}
#${ROOT_ID} .dp-howto{font-family:"Hiragino Sans","Noto Sans JP",sans-serif;font-size:12px;line-height:1.75;color:#dfe6ff;text-align:left;margin:0 0 16px}
#${ROOT_ID} .dp-howto i{display:inline-block;width:11px;height:11px;border-radius:50%;vertical-align:-1px;margin:0 1px}
#${ROOT_ID} .dp-btn{display:block;width:100%;padding:13px 0;border:0;border-radius:12px;margin-top:8px;font-family:inherit;font-size:16px;letter-spacing:.15em;color:#fff;background:linear-gradient(180deg,#ff8a3d,#e0408a);box-shadow:0 4px 0 #8a1a4f}
#${ROOT_ID} .dp-btn.sub{background:transparent;border:2px solid rgba(160,200,255,.5);box-shadow:none;font-size:13px}
#${ROOT_ID} .dp-res{display:grid;grid-template-columns:1fr auto;gap:4px 10px;font-size:15px;margin:8px 0 14px;text-align:left}
#${ROOT_ID} .dp-res span:nth-child(odd){font-style:italic}
#${ROOT_ID} .dp-res .p{color:#ffbf3c}#${ROOT_ID} .dp-res .g{color:#7fd8ff}#${ROOT_ID} .dp-res .n{color:#7cf08a}#${ROOT_ID} .dp-res .m{color:#c7c9d6}
#${ROOT_ID} .dp-loading{position:absolute;left:0;right:0;top:42%;text-align:center;z-index:9;font-size:16px;letter-spacing:.3em;color:#9fe4ff;text-shadow:0 0 10px #2f8cff;animation:dpBlink 1s ease-in-out infinite}
@keyframes dpBlink{50%{opacity:.35}}
#${ROOT_ID} .dp-auto-head{font-family:"Hiragino Sans","Noto Sans JP",sans-serif;font-size:11px;color:#9fe4ff;margin:14px 0 2px;letter-spacing:.05em}
#${ROOT_ID} .dp-auto-row{display:flex;gap:6px}
#${ROOT_ID} .dp-auto-row .dp-btn{font-size:13px;letter-spacing:.05em;padding:11px 0}
#${ROOT_ID} .dp-big{font-size:28px;color:#9fe4ff;text-shadow:0 0 10px #2f8cff;margin:4px 0}
`;
    document.head.appendChild(st);
  }

  function discVars(el, c){
    const col = COLORS[c];
    el.style.setProperty('--l', col.light); el.style.setProperty('--b', col.base); el.style.setProperty('--d', col.dark);
    el.style.setProperty('--mx', (12.5 + c * 25) + '%'); // ボタンの位置の印
  }

  // ---------------------------------------------------------
  // 画面
  // ---------------------------------------------------------
  function open(){
    if(root) return;
    css();
    root = document.createElement('div');
    root.id = ROOT_ID;
    root.innerHTML = `
      <div class="dp-stars"></div><div class="dp-spot" style="left:8%"></div><div class="dp-spot s2" style="right:8%"></div><div class="dp-city"></div>
      <div class="dp-hud"><div class="dp-score"><small>SCORE</small><span data-score>0000000</span></div><button type="button" class="dp-x" data-close aria-label="とじる">✕</button></div>
      <div class="dp-combo" data-combo><b data-combo-n>0</b><small>COMBO</small></div>
      <div class="dp-tower"><div class="dp-lane" data-lane><div class="dp-pole"></div></div><div class="dp-judge-line"></div><div class="dp-base"></div><div class="dp-fx" data-fx></div></div>
      <div class="dp-trash"><div class="dp-trash-label">TRASH<b data-trash-n>0</b></div><div class="dp-bin" data-bin></div></div>
      <div class="dp-pads">${COLORS.map((c, i) => `<button type="button" class="dp-pad" data-pad="${i}" style="--l:${c.light};--b:${c.base};--d:${c.dark}" aria-label="${c.name}"></button>`).join('')}</div>`;
    document.body.appendChild(root);
    syncMainBgm(); // build2449: ホームのBGMを止める（index.html の shouldMainBgmPlay がこの画面を見て止める）
    root.querySelector('[data-close]').addEventListener('click', close);
    root.querySelectorAll('[data-pad]').forEach(b => {
      const i = Number(b.dataset.pad);
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); press(i); });
      const up = () => b.classList.remove('down');
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
    window.addEventListener('keydown', onKey);
    showTitle();
  }
  function close(){
    if(!root) return;
    stopGame();
    closeEditor();
    window.removeEventListener('keydown', onKey);
    root.remove(); root = null;
    syncMainBgm(); // build2449: 閉じたらホームのBGMに戻す
  }
  function syncMainBgm(){
    try{
      if(typeof window.syncMainBgmToHome === 'function') window.syncMainBgmToHome();
      else if(root && typeof window.stopBgm === 'function') window.stopBgm();
      else if(!root && typeof window.playBgm === 'function') window.playBgm();
    }catch(_){}
  }
  function onKey(e){
    if(!root || e.repeat) return;
    const i = COLORS.findIndex(c => c.key === String(e.key).toLowerCase());
    if(i < 0) return;
    const b = root.querySelector(`[data-pad="${i}"]`);
    if(b){ b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 90); }
    press(i);
  }
  const $ = s => root.querySelector(s);

  function card(html){
    const old = root.querySelector('.dp-card'); if(old) old.remove();
    const el = document.createElement('div'); el.className = 'dp-card';
    el.innerHTML = `<div class="dp-card-in">${html}</div>`;
    root.appendChild(el);
    return el;
  }
  function showTitle(){
    const dot = c => `<i style="background:${COLORS[c].base}"></i>`;
    const saved = loadSavedChart();
    const el = card(`
      <div class="dp-title">DISC<br>PASSION</div><div class="dp-sub">TEST VERSION</div>
      <p class="dp-howto">ディスクが下の白いラインに来た瞬間に、同じ色のボタン（${dot(0)}${dot(1)}${dot(2)}${dot(3)}）をタップ！<br>
      ディスクの白い印は、押すボタンの位置（左から何番目か）です。<br>
      ディスクの隙間は休み。タイミングで PERFECT / GOOD / NICE / MISS。<br>
      MISS するとトラッシュボックスにディスクがたまり、PERFECT で1枚消えます。<br>
      <span style="color:#9aa6d6">※ 曲が流れます（約3分20秒）。PCは D F J K キーでも遊べます。</span></p>
      ${saved || OFFICIAL_CHART ? `<button type="button" class="dp-btn" data-start>${saved ? 'START（保存した譜面）' : 'START'}</button>` : ''}
      <div class="dp-auto-head">お任せ譜面（曲の音に合わせて自動で作る）</div>
      <div class="dp-auto-row">${AUTO_LEVELS.map((lv, i) => `<button type="button" class="dp-btn${!(saved || OFFICIAL_CHART) && i === 1 ? '' : ' sub'}" data-auto="${i}">${lv.name}</button>`).join('')}</div>
      <button type="button" class="dp-btn sub" data-editor>譜面エディタ</button>`);
    const st = el.querySelector('[data-start]');
    if(st) st.addEventListener('click', () => { el.remove(); songChartOverride = saved || OFFICIAL_CHART || null; startGame(); });
    el.querySelectorAll('[data-auto]').forEach(b => b.addEventListener('click', () => {
      el.remove(); songChartOverride = null; songAutoLevel = Number(b.dataset.auto); startGame();
    }));
    el.querySelector('[data-editor]').addEventListener('click', () => { el.remove(); openEditor(); });
  }

  // ---------------------------------------------------------
  // ゲーム
  // ---------------------------------------------------------
  function startGame(forceSynth){
    stopGame();
    const audio = makeAudio();           // 効果音（と、曲が使えない時のビート）
    const song = forceSynth ? null : makeSong();
    const chart = song ? buildSongChart() : buildChart();
    game = {
      audio, song, chart, raf:0, idx:0, score:0, combo:0, maxCombo:0,
      count:{ perfect:0, good:0, nice:0, miss:0 },
      trash:[], rests:[], ended:false, waitMs:0, lastPerf:performance.now(),
      fallbackT0: performance.now() + 250,
      endT: song ? (chart.length ? chart[chart.length - 1].t + 2500 : 3000) : (LEAD_BEATS + SONG_BARS * 4 + 2) * BEAT
    };
    // 休み（グレー）のディスク：譜面の無い拍に置く
    // build2444: 休みの拍はディスクを置かず、1枚分の隙間にする（グレーのディスクはやめた）
    $('[data-lane]').querySelectorAll('.dp-disc').forEach(e => e.remove());
    $('[data-bin]').innerHTML = '';
    updateHud(); updateTrash();
    if(audio){ try{ audio.ctx.resume(); }catch(_){} }
    if(song){ song.play(); setLoading(true); }
    else if(audio) audio.start(chart);
    game.raf = requestAnimationFrame(loop);
  }
  function stopGame(){
    if(!game) return;
    cancelAnimationFrame(game.raf);
    if(game.audio) game.audio.stop();
    if(game.song) game.song.stop();
    game = null;
    setLoading(false);
  }
  function songNow(){
    if(!game) return 0;
    if(game.song) return game.song.now();
    return game.audio ? game.audio.now() : performance.now() - game.fallbackT0;
  }
  function slotNow(now){ return game && game.song ? songSlotAt(now) : now / BEAT; }
  function setLoading(on){
    if(!root) return;
    let el = root.querySelector('.dp-loading');
    if(on && !el){ el = document.createElement('div'); el.className = 'dp-loading'; el.textContent = 'LOADING…'; root.appendChild(el); }
    if(!on && el) el.remove();
  }

  function loop(){
    if(!game || !root) return;
    const g = game;
    if(g.song && !g.song.clk.started){
      // 曲の読み込み待ち（最大6秒）。読めなければテンポ128のビートで遊ぶ
      const p = performance.now(); g.waitMs += p - g.lastPerf; g.lastPerf = p;
      g.song.now();
      if(g.song.clk.failed || g.waitMs > 6000){ startGame(true); return; }
      g.raf = requestAnimationFrame(loop); return;
    }
    setLoading(false);
    const now = songNow();
    const curSlot = slotNow(now);
    const lane = $('[data-lane]');
    const H = lane.clientHeight;
    const judgeY = H - 74; // 判定ライン（塔の下から74px）。ラインを過ぎたディスクは台座の裏へ沈む（build2447）
    const aheadSlots = H / PX_PER_BEAT + 1;
    // 見えるディスクを出して、位置を合わせる（拍の位置で積むので、続く拍は隙間なく重なる）
    const place = (n, cls) => {
      const ds = n.slot - curSlot;
      const y = judgeY - ds * PX_PER_BEAT;
      if(ds > aheadSlots || y > H + 40){ if(n.el){ n.el.remove(); n.el = null; } return; }
      if(!n.el){
        n.el = document.createElement('div'); n.el.className = 'dp-disc' + (cls ? ' ' + cls : '');
        if(n.color != null) discVars(n.el, n.color);
        lane.appendChild(n.el);
      }
      n.el.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`;
      // build2447: MISSしたディスクは台座の上を沈みながら薄くなって消える
      if(cls === 'missed') n.el.style.opacity = y > judgeY ? Math.max(0, 0.8 * (1 - (y - judgeY) / 52)).toFixed(3) : '';
    };
    for(const r of g.rests) place(r, 'rest');
    for(const n of g.chart){
      // build2447: 成功したディスクはその場で消える（はじけて飛ぶ）。MISSしたディスクは消さず、グレーのまま流れて台座に沈む
      if(n.judged && n.judged !== 'miss'){ if(n.el){ n.el.remove(); n.el = null; } continue; }
      if(n.judged === 'miss' && n.el && !n.el.classList.contains('missed')) n.el.classList.add('missed');
      place(n, n.judged === 'miss' ? 'missed' : '');
    }
    // 押し忘れ（NICEの外まで過ぎた）
    for(const n of g.chart){
      if(n.judged) continue;
      if(now - n.t > WIN.nice){ judge(n, 'miss', false); }
      else break;
    }
    if(!g.ended && (now > g.endT || (g.song && g.song.ended()))){ g.ended = true; setTimeout(showResult, 600); }
    g.raf = requestAnimationFrame(loop);
  }

  function press(c){
    if(!game || game.ended) return;
    const now = songNow();
    // 判定できる範囲の中で、いちばん近い未判定のディスク
    let best = null, bestD = Infinity;
    for(const n of game.chart){
      if(n.judged) continue;
      const d = n.t - now;
      if(d > WIN.nice) break;
      if(Math.abs(d) <= WIN.nice && Math.abs(d) < bestD){ best = n; bestD = Math.abs(d); }
    }
    if(!best){ if(game.audio) game.audio.tap(c, false); return; } // 近くにディスクが無い時は何もしない
    if(best.color !== c){ judge(best, 'miss', true); return; }  // 違う色
    const kind = bestD <= WIN.perfect ? 'perfect' : bestD <= WIN.good ? 'good' : 'nice';
    if(game.audio) game.audio.tap(c, true);
    judge(best, kind, true);
  }

  function judge(n, kind, pressed){
    const g = game; if(!g) return;
    n.judged = kind;
    g.count[kind]++;
    g.score += SCORE[kind] + (kind === 'miss' ? 0 : Math.min(g.combo, 100) * 5);
    if(kind === 'miss'){ g.combo = 0; if(g.audio && pressed) g.audio.missSound(); }
    else { g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); }
    // トラッシュ：MISSで1枚たまる、PERFECTで1枚消える
    if(kind === 'miss') addTrash(n.color);
    if(kind === 'perfect') removeTrash();
    fx(n, kind);
    updateHud();
  }

  function fx(n, kind){
    const box = $('[data-fx]');
    const jt = document.createElement('div'); jt.className = 'dp-jt ' + kind; jt.textContent = kind;
    box.querySelectorAll('.dp-jt').forEach(e => e.remove());
    box.appendChild(jt); setTimeout(() => jt.remove(), 600);
    if(kind !== 'miss'){
      const fl = document.createElement('div'); fl.className = 'dp-flash'; fl.style.setProperty('--c', COLORS[n.color].base);
      box.appendChild(fl); setTimeout(() => fl.remove(), 340);
      const fly = document.createElement('div'); fly.className = 'dp-fly'; discVars(fly, n.color);
      fly.style.setProperty('--fx', (Math.random() < .5 ? -1 : 1) * (60 + Math.random() * 60) + 'px');
      fly.style.setProperty('--fr', (Math.random() * 60 - 30) + 'deg');
      box.appendChild(fly); setTimeout(() => fly.remove(), 450);
    }
  }

  const TRASH_SHOW = 22;
  function addTrash(c){
    game.trash.push(c);
    updateTrash(true);
  }
  function removeTrash(){
    if(!game.trash.length) return;
    const bin = $('[data-bin]');
    const top = bin.querySelector('.dp-tdisc:last-child');
    game.trash.pop();
    if(top){ top.classList.add('out'); top.dataset.leaving = '1'; setTimeout(() => { top.remove(); updateTrash(false); }, 340); }
    else updateTrash(false);
    $('[data-trash-n]').textContent = game.trash.length;
  }
  function updateTrash(added){
    if(!root || !game) return;
    const bin = $('[data-bin]');
    bin.querySelectorAll('.dp-tdisc:not([data-leaving])').forEach(e => e.remove());
    const list = game.trash.slice(-TRASH_SHOW);
    list.forEach((c, i) => {
      const d = document.createElement('div'); d.className = 'dp-tdisc';
      discVars(d, c); d.style.bottom = (4 + i * 11) + 'px';
      if(added && i === list.length - 1) d.classList.add('in');
      bin.appendChild(d);
    });
    bin.classList.toggle('full', game.trash.length >= TRASH_SHOW);
    $('[data-trash-n]').textContent = game.trash.length;
  }
  function updateHud(){
    if(!root || !game) return;
    $('[data-score]').textContent = String(game.score).padStart(7, '0');
    const cb = $('[data-combo]');
    $('[data-combo-n]').textContent = game.combo;
    cb.classList.toggle('on', game.combo >= 5);
  }

  function showResult(){
    if(!root || !game) return;
    const g = game;
    const total = g.chart.length;
    const rate = total ? Math.round((g.count.perfect * 100 + g.count.good * 70 + g.count.nice * 40) / total) : 0;
    const rank = rate >= 95 ? 'S' : rate >= 85 ? 'A' : rate >= 70 ? 'B' : rate >= 50 ? 'C' : 'D';
    if(g.audio){ g.audio.stop(); g.audio = null; }
    if(g.song){ g.song.stop(); g.song = null; }
    const el = card(`
      <div class="dp-title">RESULT</div><div class="dp-sub">RANK ${rank}</div>
      <div class="dp-big">${String(g.score).padStart(7, '0')}</div>
      <div class="dp-res">
        <span class="p">perfect</span><span>${g.count.perfect}</span>
        <span class="g">good</span><span>${g.count.good}</span>
        <span class="n">nice</span><span>${g.count.nice}</span>
        <span class="m">miss</span><span>${g.count.miss}</span>
        <span>MAX COMBO</span><span>${g.maxCombo}</span>
        <span>TRASH</span><span>${g.trash.length}</span>
      </div>
      <button type="button" class="dp-btn" data-retry>もう一度</button>
      <button type="button" class="dp-btn sub" data-editor2>譜面エディタ</button>
      <button type="button" class="dp-btn sub" data-close2>とじる</button>`);
    el.querySelector('[data-retry]').addEventListener('click', () => { el.remove(); startGame(); });
    el.querySelector('[data-editor2]').addEventListener('click', () => { el.remove(); openEditor(); });
    el.querySelector('[data-close2]').addEventListener('click', close);
  }

  // =========================================================
  // build2450: 譜面エディタ
  // =========================================================
  let ed = null;
  const ED_RATES = [1, 0.75, 0.5];
  function edCss(){
    if(document.getElementById('dp-editor-style')) return;
    const st = document.createElement('style'); st.id = 'dp-editor-style';
    st.textContent = `
#dp-editor{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;background:linear-gradient(180deg,#0d1433,#070b1f);color:#e8eeff;
  font-family:"Hiragino Sans","Noto Sans JP",sans-serif;padding-top:env(safe-area-inset-top,0px)}
#dp-editor .ed-head{display:flex;align-items:center;gap:8px;padding:8px 10px 6px}
#dp-editor .ed-head b{flex:1;font-size:15px;letter-spacing:.08em}
#dp-editor .ed-head small{font-size:11px;color:#9fb0e0;margin-left:6px;font-weight:400}
#dp-editor .ed-x{width:34px;height:34px;border-radius:50%;border:1.5px solid rgba(255,255,255,.5);background:transparent;color:#fff;font-size:16px}
#dp-editor .ed-tools{display:flex;flex-wrap:wrap;gap:6px;padding:0 10px 8px}
#dp-editor .ed-tools button{flex:1 1 auto;min-width:64px;padding:8px 6px;border-radius:8px;border:1px solid rgba(150,180,255,.35);background:rgba(40,60,130,.45);color:#e8eeff;font-size:12px}
#dp-editor .ed-tools button.on{background:#d8335a;border-color:#ff8aa5}
#dp-editor .ed-tools button.play.on{background:#2f8a55;border-color:#7ff0a8}
#dp-editor .ed-tools button.main{background:linear-gradient(180deg,#ff8a3d,#e0408a);border:0}
#dp-editor .ed-info{display:flex;justify-content:space-between;padding:0 12px 4px;font-size:11px;color:#9fb0e0}
#dp-editor .ed-list{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;border-top:1px solid rgba(150,180,255,.2);border-bottom:1px solid rgba(150,180,255,.2)}
#dp-editor .ed-row{display:grid;grid-template-columns:58px repeat(4,1fr);align-items:center;gap:6px;height:34px;padding:0 10px;border-bottom:1px solid rgba(255,255,255,.04)}
#dp-editor .ed-row.bar{border-top:1px solid rgba(150,180,255,.28)}
#dp-editor .ed-row.half{height:28px;background:rgba(255,255,255,.015)}
#dp-editor .ed-row.half .ed-lab{color:#4f5a85;padding-left:12px}
#dp-editor .ed-row.half .ed-cell{height:20px;border-color:rgba(255,255,255,.08)}
#dp-editor .ed-row.cursor{background:rgba(255,215,90,.12)}
#dp-editor .ed-row.now{background:rgba(80,200,255,.22)}
#dp-editor .ed-lab{font-size:11px;color:#8b9ccc;line-height:1.1;white-space:nowrap}
#dp-editor .ed-lab i{display:block;font-style:normal;font-size:9px;color:#ffcf6a}
#dp-editor .ed-cell{height:24px;border-radius:5px;border:1.5px dashed rgba(255,255,255,.14);position:relative;padding:0;background:transparent}
#dp-editor .ed-cell.set{border:0;background:linear-gradient(180deg,var(--l) 0 38%,var(--b) 38% 76%,var(--d) 76% 100%)}
#dp-editor .ed-cell.set::after{content:"";position:absolute;top:0;bottom:0;left:50%;width:30%;transform:translateX(-50%);background:#fff;border-radius:3px;opacity:.9}
#dp-editor .ed-pads{display:flex;justify-content:center;gap:12px;padding:10px 0 calc(env(safe-area-inset-bottom,0px) + 12px)}
#dp-editor .ed-pad{width:62px;height:62px;border-radius:50%;border:3px solid #fff;background:radial-gradient(circle at 50% 35%,var(--l),var(--b) 55%,var(--d));box-shadow:0 4px 0 var(--d)}
#dp-editor .ed-pad.down{transform:translateY(3px);box-shadow:0 1px 0 var(--d);filter:brightness(1.25)}
#dp-editor .ed-pads.off .ed-pad{opacity:.35}
#dp-editor .ed-toast{position:absolute;left:50%;top:40%;transform:translateX(-50%);padding:10px 16px;border-radius:10px;background:rgba(0,0,0,.78);font-size:13px;pointer-events:none;white-space:nowrap;z-index:3}
#dp-editor .ed-modal{position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}
#dp-editor .ed-modal>div{width:min(90vw,360px);padding:14px;border-radius:12px;background:#141c44;border:1px solid rgba(150,180,255,.4)}
#dp-editor .ed-modal textarea{width:100%;height:160px;border-radius:8px;border:1px solid rgba(150,180,255,.4);background:#0a0f28;color:#e8eeff;font-size:11px;font-family:monospace;padding:8px}
#dp-editor .ed-modal p{font-size:12px;line-height:1.6;margin:0 0 8px;color:#cfd8ff}
#dp-editor .ed-modal .row{display:flex;gap:8px;margin-top:10px}
#dp-editor .ed-modal button{flex:1;padding:10px;border-radius:8px;border:1px solid rgba(150,180,255,.4);background:rgba(40,60,130,.6);color:#fff;font-size:13px}
`;
    document.head.appendChild(st);
  }
  function edSectionLabel(bar){
    const names = { rest:'休み', walk:'イントロ', step:'Aメロ', waltz:'サビ', full:'山場' };
    for(const e of SONG_SECTIONS) if(e[0] === bar) return names[e[1]] || '';
    return '';
  }
  function openEditor(){
    if(!root) return;
    stopGame(); closeEditor(); edCss();
    const notes = new Map(loadSavedChart() || OFFICIAL_CHART || []);
    const el = document.createElement('div'); el.id = 'dp-editor';
    el.innerHTML = `
      <div class="ed-head"><b>譜面エディタ<small data-count></small></b><button type="button" class="ed-x" data-ed-close aria-label="とじる">✕</button></div>
      <div class="ed-tools">
        <button type="button" class="play" data-ed-play>▶ 再生</button>
        <button type="button" data-ed-rec>● 録音</button>
        <button type="button" data-ed-rate>速さ 1.0</button>
        <button type="button" data-ed-follow class="on">追従 ON</button>
      </div>
      <div class="ed-tools">
        <button type="button" data-ed-autoall>お任せで全部作る</button>
        <button type="button" data-ed-auto>8小節お任せ</button>
        <button type="button" data-ed-clear>ここから8小節消す</button>
        <button type="button" data-ed-undo>元に戻す</button>
      </div>
      <div class="ed-tools">
        <button type="button" data-ed-save>保存</button>
        <button type="button" data-ed-export>書き出し</button>
        <button type="button" data-ed-import>読み込み</button>
        <button type="button" class="main" data-ed-test>この譜面で遊ぶ</button>
      </div>
      <div class="ed-info"><span data-ed-pos>カーソル：—</span><span>▶＝曲の頭から／行の左をタップ＝そこから</span></div>
      <div class="ed-list" data-ed-list></div>
      <div class="ed-pads off" data-ed-pads>${COLORS.map((c, i) => `<button type="button" class="ed-pad" data-ed-pad="${i}" style="--l:${c.light};--b:${c.base};--d:${c.dark}" aria-label="${c.name}"></button>`).join('')}</div>`;
    root.appendChild(el);
    const audio = new Audio(SONG_SRC); audio.preload = 'auto'; audio.setAttribute('playsinline', '');
    ed = { el, notes, audio, raf:0, cursor:SLOT_DOWNBEAT, rec:false, follow:true, rateIdx:0, nowSlot:-1, rows:new Map(), undo:[], dirty:false, lastPerf:0, clockMs:0 };
    const list = el.querySelector('[data-ed-list]');
    // 行（1拍＝1行）。小節-拍 のラベル、曲の区切りの名前、4色のマス
    const frag = document.createDocumentFragment();
    // 1マス＝半拍で1行。拍ちょうどの行は「小節-拍」、裏の行は「・」
    for(let i = SLOT_DOWNBEAT; i < SONG_SLOTS_MS.length; i++){
      const { bar, beat, half } = slotLabel(i);
      const row = document.createElement('div');
      row.className = 'ed-row' + (beat === 0 && !half ? ' bar' : '') + (half ? ' half' : '');
      row.dataset.slot = i;
      const sec = beat === 0 && !half ? edSectionLabel(bar) : '';
      row.innerHTML = `<div class="ed-lab" data-ed-seek>${half ? '・' : `${bar + 1}-${beat + 1}`}${sec ? `<i>${sec}</i>` : ''}</div>` +
        COLORS.map((c, ci) => `<button type="button" class="ed-cell" data-ed-cell="${ci}" style="--l:${c.light};--b:${c.base};--d:${c.dark}"></button>`).join('');
      frag.appendChild(row); ed.rows.set(i, row);
    }
    list.appendChild(frag);
    notes.forEach((c, slot) => paintRow(slot));
    updateCount(); setCursor(SLOT_DOWNBEAT);

    el.addEventListener('click', e => {
      const t = e.target;
      if(t.closest('[data-ed-close]')){ edLeave(); return; }
      const cell = t.closest('[data-ed-cell]');
      if(cell){ const slot = Number(cell.closest('.ed-row').dataset.slot); toggleNote(slot, Number(cell.dataset.edCell)); return; }
      const seek = t.closest('[data-ed-seek]');
      if(seek){ const slot = Number(seek.closest('.ed-row').dataset.slot); setCursor(slot); if(!audio.paused) playFrom(slot); return; }
      if(t.closest('[data-ed-play]')){ if(audio.paused) playFrom(null); else pauseEd(); return; } // build2451: ▶は いつも曲の頭から
      if(t.closest('[data-ed-rec]')){ ed.rec = !ed.rec; t.closest('button').classList.toggle('on', ed.rec); el.querySelector('[data-ed-pads]').classList.toggle('off', !ed.rec); edToast(ed.rec ? '録音：再生中に色ボタンを押すと、近い半拍に置きます' : '録音オフ'); return; }
      if(t.closest('[data-ed-rate]')){ ed.rateIdx = (ed.rateIdx + 1) % ED_RATES.length; audio.playbackRate = ED_RATES[ed.rateIdx]; t.closest('button').textContent = '速さ ' + ED_RATES[ed.rateIdx].toFixed(2).replace(/0$/, ''); return; }
      if(t.closest('[data-ed-follow]')){ ed.follow = !ed.follow; const b = t.closest('button'); b.classList.toggle('on', ed.follow); b.textContent = '追従 ' + (ed.follow ? 'ON' : 'OFF'); return; }
      if(t.closest('[data-ed-auto]')){ autoFill(); return; }
      if(t.closest('[data-ed-autoall]')){ autoAll(); return; }
      if(t.closest('[data-ed-clear]')){ clearBars(); return; }
      if(t.closest('[data-ed-undo]')){ undoEd(); return; }
      if(t.closest('[data-ed-save]')){ edToast(saveChart(Array.from(ed.notes.entries())) ? `保存しました（${ed.notes.size}枚）` : '保存できませんでした'); ed.dirty = false; return; }
      if(t.closest('[data-ed-export]')){ exportChart(); return; }
      if(t.closest('[data-ed-import]')){ importChart(); return; }
      if(t.closest('[data-ed-test]')){
        saveChart(Array.from(ed.notes.entries())); ed.dirty = false;
        songChartOverride = normalizeChartNotes(Array.from(ed.notes.entries()));
        closeEditor(); startGame(); return;
      }
    });
    el.querySelectorAll('[data-ed-pad]').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); recPress(Number(b.dataset.edPad)); });
      const up = () => b.classList.remove('down');
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
    ed.onKey = e => {
      if(e.repeat) return;
      if(e.key === ' '){ e.preventDefault(); if(audio.paused) playFrom(null); else pauseEd(); return; }
      const i = COLORS.findIndex(c => c.key === String(e.key).toLowerCase());
      if(i >= 0) recPress(i);
    };
    window.addEventListener('keydown', ed.onKey);
    ed.raf = requestAnimationFrame(edLoop);
  }
  function edLeave(){
    if(ed && ed.dirty && !confirm('保存していない変更があります。保存せずに戻りますか？')) return;
    closeEditor(); showTitle();
  }
  function closeEditor(){
    if(!ed) return;
    cancelAnimationFrame(ed.raf);
    try{ ed.audio.pause(); ed.audio.removeAttribute('src'); ed.audio.load(); }catch(_){}
    window.removeEventListener('keydown', ed.onKey);
    ed.el.remove(); ed = null;
  }
  function edToast(text){
    if(!ed) return;
    const old = ed.el.querySelector('.ed-toast'); if(old) old.remove();
    const t = document.createElement('div'); t.className = 'ed-toast'; t.textContent = text; ed.el.appendChild(t);
    setTimeout(() => t.remove(), 1600);
  }
  function paintRow(slot){
    const row = ed.rows.get(slot); if(!row) return;
    const c = ed.notes.has(slot) ? ed.notes.get(slot) : -1;
    row.querySelectorAll('[data-ed-cell]').forEach((b, i) => b.classList.toggle('set', i === c));
  }
  function updateCount(){ if(ed) ed.el.querySelector('[data-count]').textContent = `ディスク ${ed.notes.size}枚`; }
  function pushUndo(){ ed.undo.push(new Map(ed.notes)); if(ed.undo.length > 40) ed.undo.shift(); ed.dirty = true; }
  function toggleNote(slot, c){
    pushUndo();
    if(ed.notes.get(slot) === c) ed.notes.delete(slot); else ed.notes.set(slot, c);
    paintRow(slot); updateCount();
  }
  function undoEd(){
    if(!ed.undo.length){ edToast('これ以上戻せません'); return; }
    const before = ed.notes; ed.notes = ed.undo.pop();
    new Set([...before.keys(), ...ed.notes.keys()]).forEach(paintRow); updateCount();
  }
  function setCursor(slot){
    if(!ed) return;
    const old = ed.rows.get(ed.cursor); if(old) old.classList.remove('cursor');
    ed.cursor = slot; const row = ed.rows.get(slot); if(row) row.classList.add('cursor');
    const { bar, beat, half } = slotLabel(slot);
    ed.el.querySelector('[data-ed-pos]').textContent = `カーソル：${bar + 1}小節 ${beat + 1}拍目${half ? 'の裏' : ''}（${(SONG_SLOTS_MS[slot] / 1000).toFixed(1)}秒）`;
  }
  // slot が null なら曲の頭から（▶ボタン）。行の左をタップした時は、その1小節前から
  function playFrom(slot){
    const a = ed.audio;
    const t = slot == null ? 0 : Math.max(0, SONG_SLOTS_MS[Math.max(0, slot - SLOTS_PER_BAR)] / 1000);
    if(slot == null){ const list = ed.el.querySelector('[data-ed-list]'); if(list) list.scrollTop = 0; }
    try{ a.currentTime = t; }catch(_){}
    a.playbackRate = ED_RATES[ed.rateIdx];
    const r = a.play(); if(r && r.catch) r.catch(() => edToast('再生できませんでした'));
    ed.clockMs = t * 1000; ed.lastPerf = 0;
    ed.el.querySelector('[data-ed-play]').classList.add('on'); ed.el.querySelector('[data-ed-play]').textContent = '❚❚ 停止';
  }
  function pauseEd(){
    ed.audio.pause();
    ed.el.querySelector('[data-ed-play]').classList.remove('on'); ed.el.querySelector('[data-ed-play]').textContent = '▶ 再生';
    if(ed.nowSlot >= 0) setCursor(ed.nowSlot);
  }
  // 曲の位置（ms）。再生中はなめらかに補正
  function edNow(){
    const a = ed.audio, p = performance.now();
    const dt = ed.lastPerf ? Math.min(100, p - ed.lastPerf) * (a.playbackRate || 1) : 0; ed.lastPerf = p;
    if(a.paused) return a.currentTime * 1000;
    const raw = a.currentTime * 1000, pred = ed.clockMs + dt;
    ed.clockMs = Math.abs(raw - pred) > 60 ? raw : pred + (raw - pred) * 0.15;
    return ed.clockMs;
  }
  function edLoop(){
    if(!ed) return;
    if(!ed.audio.paused){
      const slot = Math.round(songSlotAt(edNow()));
      if(slot !== ed.nowSlot){
        const old = ed.rows.get(ed.nowSlot); if(old) old.classList.remove('now');
        ed.nowSlot = slot;
        const row = ed.rows.get(slot);
        if(row){
          row.classList.add('now');
          if(ed.follow){ const list = ed.el.querySelector('[data-ed-list]'); list.scrollTop = row.offsetTop - list.offsetTop - list.clientHeight * 0.55; }
        }
      }
      if(ed.audio.ended) pauseEd();
    }
    ed.raf = requestAnimationFrame(edLoop);
  }
  // 録音：再生中に色ボタン → いちばん近い拍に置く（同じ拍に別の色があれば置き換え）
  function recPress(c){
    if(!ed || !ed.rec || ed.audio.paused) return;
    const ms = edNow() - ((ed.audio.outputLatency || 0) * 1000);
    const slot = Math.round(songSlotAt(ms));
    if(slot < SLOT_DOWNBEAT || slot >= SONG_SLOTS_MS.length) return;
    pushUndo(); ed.notes.set(slot, c); paintRow(slot); updateCount();
  }
  function autoFill(){
    // build2453: カーソルの小節から8小節に、お任せ譜面（前回選んだむずかしさ）を置く（今あるディスクは置き換え）
    const from = ed.cursor - ((ed.cursor - SLOT_DOWNBEAT) % SLOTS_PER_BAR), to = from + 8 * SLOTS_PER_BAR;
    pushUndo();
    for(let s = from; s < to; s++){ ed.notes.delete(s); }
    autoSongNotes(songAutoLevel, from, to).forEach(([slot, c]) => ed.notes.set(slot, c));
    for(let s = from; s < to; s++) paintRow(s);
    updateCount(); edToast(`8小節ぶんお任せで置きました（${AUTO_LEVELS[songAutoLevel].name}）`);
  }
  // build2453: 曲全部をお任せ譜面にする（むずかしさを選ぶ。元に戻すで戻せる）
  function autoAll(){
    const m = edModal(`<p>曲の音に合わせて、譜面を全部作り直します（今の譜面は置き換わります。元に戻すで戻せます）。</p>
      <div class="row">${AUTO_LEVELS.map((lv, i) => `<button type="button" data-lv="${i}">${lv.name}</button>`).join('')}</div>
      <div class="row"><button type="button" data-ok>やめる</button></div>`);
    m.querySelectorAll('[data-lv]').forEach(b => b.addEventListener('click', () => {
      songAutoLevel = Number(b.dataset.lv);
      pushUndo(); const before = ed.notes; ed.notes = new Map(autoSongNotes(songAutoLevel));
      new Set([...before.keys(), ...ed.notes.keys()]).forEach(paintRow); updateCount();
      m.remove(); edToast(`お任せ譜面（${AUTO_LEVELS[songAutoLevel].name}）を作りました：${ed.notes.size}枚`);
    }));
    m.querySelector('[data-ok]').addEventListener('click', () => m.remove());
  }
  function clearBars(){
    const from = ed.cursor - ((ed.cursor - SLOT_DOWNBEAT) % SLOTS_PER_BAR), to = from + 8 * SLOTS_PER_BAR;
    pushUndo();
    for(let s = from; s < to; s++){ ed.notes.delete(s); paintRow(s); }
    updateCount(); edToast('8小節ぶん消しました');
  }
  function edModal(html){
    const m = document.createElement('div'); m.className = 'ed-modal'; m.innerHTML = `<div>${html}</div>`;
    ed.el.appendChild(m); return m;
  }
  function exportChart(){
    const text = JSON.stringify({ v:2, song:'bgm_rhythm_01', notes: normalizeChartNotes(Array.from(ed.notes.entries())) });
    const m = edModal(`<p>この文字をまるごとコピーして送ってもらえれば、正式な譜面として組み込めます（${ed.notes.size}枚）。</p>
      <textarea readonly data-t></textarea><div class="row"><button type="button" data-copy>コピー</button><button type="button" data-ok>とじる</button></div>`);
    const ta = m.querySelector('[data-t]'); ta.value = text;
    m.querySelector('[data-copy]').addEventListener('click', async () => {
      try{ await navigator.clipboard.writeText(text); edToast('コピーしました'); }
      catch(_){ ta.focus(); ta.select(); try{ document.execCommand('copy'); edToast('コピーしました'); }catch(__){ edToast('長押しでコピーしてください'); } }
    });
    m.querySelector('[data-ok]').addEventListener('click', () => m.remove());
  }
  function importChart(){
    const m = edModal(`<p>書き出した文字を貼り付けて「読み込む」。今の譜面は置き換わります（元に戻すで戻せます）。</p>
      <textarea data-t placeholder='{"v":2,"notes":[[16,0],[18,2],...]}'></textarea><div class="row"><button type="button" data-load>読み込む</button><button type="button" data-ok>やめる</button></div>`);
    m.querySelector('[data-load]').addEventListener('click', () => {
      try{
        const d = JSON.parse(m.querySelector('[data-t]').value);
        const list = normalizeChartNotes(Array.isArray(d) ? d : upgradeNotes(d.notes, d.v));
        if(!list.length) throw new Error('empty');
        pushUndo(); const before = ed.notes; ed.notes = new Map(list);
        new Set([...before.keys(), ...ed.notes.keys()]).forEach(paintRow); updateCount();
        m.remove(); edToast(`読み込みました（${list.length}枚）`);
      }catch(_){ edToast('読み込めませんでした'); }
    });
    m.querySelector('[data-ok]').addEventListener('click', () => m.remove());
  }

  window.openDiscPassion = open;
  window.DiscPassion = Object.freeze({ open, close, BPM, WIN, _now: () => songNow(), _game: () => game, _ed: () => ed, _beats: SONG_BEATS_MS, _slots: SONG_SLOTS_MS });
  // build2454: 曲と譜面のデータを、ほかのミニゲーム（ビーツ・オブ・ゼラフィア）でも使えるように
  window.ZeraphiaRhythmSong = Object.freeze({
    src: SONG_SRC, slotsMs: SONG_SLOTS_MS, beatsMs: SONG_BEATS_MS, slotDownbeat: SLOT_DOWNBEAT, slotsPerBar: SLOTS_PER_BAR,
    levels: AUTO_LEVELS.map(l => l.name), autoNotes: (level) => autoSongNotes(level), slotLabel,
    savedNotes: () => loadSavedChart(), slotAt: (ms) => songSlotAt(ms)
  });
})();
