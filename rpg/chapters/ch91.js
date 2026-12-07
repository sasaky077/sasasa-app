// =====================================================================
//  EVENT — ドリーム・ナイト ～笑う聖夜の贈り主～（クリスマスイベント）
//  build2292: 夢の設定はやめ、「ゼラフィアの世界に突然、聖夜が訪れた」。エリたちは現実だと思っている。
//  物語の中に日付の区切り（翌日・目が覚める）は出さず、ずっと続いているように見せる。
//  日ごとの開放は、物語の外のシステム表示（目的の欄・お知らせ）だけで伝える。
//  結末（最終日）：時計塔でサンタ＝スマイルと対面。この聖夜は、スマイルが運んできたもの（魔法・手品）だった。
//    夜明け、風とともに街の灯りも雪も消えていく → 元のゼラフィアに戻るが、手の中には贈り物と金色の鈴だけが残る。
//  伏線（途中にさりげなく）：甘い匂い（綿あめ＝スマイル）／雪が手のひらで溶けない（ミモザ）／時計塔の針が止まっている（アルノ）
//  サンタクロースを探せ！ 10日間（1日ごとに開く）。正体は聖夜の衣装のスマイル。
//  謎解き（ask／choose／seq）・戦闘の先で「サンタの贈り物」（gift：報酬は js/xmas_event.js とサーバー）
//  確認：rpg/index.html?ch=91&debug=1（&day=5 で5日目として開く）
// =====================================================================
(function(){
const N = (text, location) => ({ speaker: '', text, narration: true, ...(location ? { location } : {}) });
const S = (speaker, text, location) => ({ speaker, text, ...(location ? { location } : {}) });

// 拾う物（贈り物・落とし物）：部品と「踏んだら拾う」イベントを1組で作る
//   do：拾った時のアクション（gift で本編の報酬、give で持ち物）
const pickups = [];
function pickup(id, type, tx, ty, when, doList) {
  pickups.push({
    obj: { type, x: tx * 50 + 25, y: ty * 50 + 40, show: { ...(when || {}), notDone: id } },
    ev:  { id, at: [tx, ty], mark: false, when, do: doList },
  });
}

// ---------------------------------------------------------------------
//  build2301 序章（12/7〜12/15。物語の1日目より前）：街に聖夜が訪れる → 足もとの鈴 → 幻影との最初の戦い
//    → 鈴の袋 → 屋台通りの「鈴の交換所」。以後、街を歩くと聖夜の幻影とエンカウントし、勝つと聖夜の鈴（1個）か袋（3個）を落とす。
//  聖夜の鈴（交換用）＝報酬 xmas_bell。物語の「金色の鈴」（持ち物 bell）とは別物。
// ---------------------------------------------------------------------
const BELL_PANEL = { title: '聖夜の鈴を拾った', kicker: 'HOLY NIGHT BELL' };
pickup('b0_first', 'xmas_bell_drop', 30, 51, { done: 'd1_open' }, [
  { if: { notFlag: 'b0_got' }, then: [
    { talk: [
      S('エリ', '……小さな、金色の鈴。'),
      S('アウラ', 'かわいい！　振ると、チリンって鳴るよ！'),
    ] },
    { gift: 'b0_first', ...BELL_PANEL },
    { flag: 'b0_got' },
  ] },
  { talk: [ N('そのとき、雪の向こうで——何かが、ゆらめいた。') ] },
  { emote: 'player', mark: '!', ms: 900 },
  { talk: [
    S('アウラ', 'エリ、うしろ！　なにあれ……影？'),
    S('エリ', '……こっちに来る。アウラ、下がって！'),
  ] },
  { battle: 'shooting_rpg_ch10_07', name: 'ゆらめく幻影' },
  { talk: [
    N('影がほどけて、雪の中に消えた。\nあとには、小さな袋がひとつ。'),
    S('エリ', '……袋の中、さっきと同じ鈴が入ってる。'),
  ] },
  { gift: 'b0_bag', title: '鈴の袋を拾った', kicker: 'HOLY NIGHT BELL' },
  { talk: [
    S('アウラ', 'あの影、鈴を持ってたんだ……！　この街、ほかにもいるのかな？'),
    S('エリ', '……鈴、集めたら何かあるのかな。'),
    S('アウラ', 'そういえば屋台通りに、鈴と交換してくれるお店があるって聞いたよ！　行ってみよ！'),
  ] },
  { flag: 'd0_phantom' },
]);
// 街のあちこちに落ちている聖夜の鈴（その日から拾える。1か所1回）
[
  ['b0_h1', 18, 30, { flag: 'd0_phantom' }], ['b0_h2', 46, 40, { flag: 'd0_phantom' }],
  ['b0_h3', 36, 56, { flag: 'd0_phantom' }], ['b0_h4', 10, 52, { flag: 'd0_phantom' }],
  ['b1_h1', 22, 22, { day: 1, flag: 'd0_phantom' }], ['b1_h2', 50, 30, { day: 1, flag: 'd0_phantom' }],
  ['b2_h1', 33, 33, { day: 2, flag: 'd0_phantom' }], ['b2_h2', 14, 40, { day: 2, flag: 'd0_phantom' }],
  ['b3_h1', 40, 50, { day: 3, flag: 'd0_phantom' }], ['b3_h2', 26, 24, { day: 3, flag: 'd0_phantom' }],
].forEach(([id, x, y, when]) => pickup(id, 'xmas_bell_drop', x, y, when, [ { gift: id, ...BELL_PANEL } ]));

// ---------------------------------------------------------------------
//  1日目（12/16）：街に突然、聖夜が訪れる → 噴水の手紙 → 雪だるまの数をツリーに答える
//                  → サンタを見かける → 赤い帽子を拾う → 時計塔の鐘
//  贈り物：d1_stall（屋台通りの箱）／d1_tree（ツリー）／d1_hat（帽子の中）
// ---------------------------------------------------------------------
pickup('d1_stall', 'gift_box', 8, 25, { day: 1 }, [
  { popup: 'リボンのかかった小箱がある……' },
  { gift: 'd1_stall' },
]);
pickup('d1_hat', 'santa_hat', 34, 23, { day: 1, flag: 'd1_glimpse' }, [
  { if: { notItem: 'hat' }, then: [ { give: 'hat' } ] },   // 受け取りに失敗してやり直した時に2つにならないよう
  { talk: [
    S('エリ', '赤い帽子……白いふわふわがついてる。'),
    S('アウラ', 'サンタの落とし物かな？　……ねえ、これ、なんか甘い匂いしない？'),
    S('エリ', '……ほんとだ。綿あめみたいな……。あ、中に何か入ってる。'),
  ] },
  { gift: 'd1_hat' },
  { talk: [
    N('そのとき、時計塔の鐘が鳴った。\nゴーン……ゴーン……'),
    S('アウラ', '鐘の音……。サンタ、時計塔の方に帰っちゃったのかな？'),
    S('エリ', '……また、手紙をくれるかもしれない。'),
    S('アウラ', 'だよね！　サンタの正体、ふたりで絶対つきとめよ！　約束だよ、エリ！'),
  ] },
  { flag: 'd1_clear' },
  { popup: '続きは 12/17 0:00 に開放されます', ms: 3200 },
]);

window.ZERAPHIA_CHAPTER = {
  chapter: 91,
  title: 'ドリーム・ナイト ～笑う聖夜の贈り主～',
  headerTitle: 'ドリーム・ナイト',   // ヘッダーは短く（副題まで入れると「戻る」に重なる）
  storyLabel: 'EVENT',
  eventStart: '2026-12-16',
  startMap: '灯街',
  scene: 'scene_base.webp',
  portraits: { 'エリ': 'images/chara_01_cut.webp' },
  items: {
    hat:   { name: '赤い帽子', desc: '白いふわふわの縁のとんがり帽子。ほんのり甘い匂いがする。サンタの落とし物？' },
    bell:  { name: '金色の鈴', desc: '綿あめの屋台に隠されていた鈴。振ると、手紙と同じ澄んだ音がする。' },
    bell2: { name: '銀の鈴', desc: '射的の棚から撃ち落とした鈴。金色の鈴と並べて振ると、ふたつの音がひとつに重なる。' },
    letter4: { name: '4通目の手紙', desc: '金色の鈴の中に入っていた。「屋台通りの射的の棚に、わたしの鈴をひとつ置いてきたよ。うまく落とせるかな？」' },
    letter3: { name: '3通目の手紙', desc: '鈴の中に折りたたまれていた。「ツリーの飾りの色と同じ順番で、街灯の前で鈴を鳴らしてね。街灯には、色のリボンが結んであるよ♪」' },
  },
  // build2294: 管理者の確認用。?day=N&preset=N で、N日目の最初から始める（前の日までを終えた状態にする）
  debugPresets: {
    1: { flags: ['b0_got', 'd0_phantom', 'd0_shop'], done: ['d1_open', 'b0_first'], quest: 'q_wait1' },
    2: { flags: ['b0_got', 'd0_phantom', 'd0_shop', 'd1_tree_solved', 'd1_glimpse', 'd1_clear'], done: ['d1_open', 'b0_first', 'd1_cue', 'd1_letter', 'd1_tree', 'd1_hat', 'd1_stall'], items: { hat: 1 }, quest: 'q_wait2' },
    3: { flags: ['b0_got', 'd0_phantom', 'd0_shop', 'd1_tree_solved', 'd1_glimpse', 'd1_clear', 'd2_hunt', 'd2_jig', 'd2_mimosa', 'd2_arno', 'd2_place', 'd2_clear'],
         done: ['d1_open', 'b0_first', 'd1_cue', 'd1_letter', 'd1_tree', 'd1_hat', 'd1_stall', 'd2_open', 'd2_letter', 'd2_think', 'd2_bell'], items: { hat: 1, bell: 1 }, quest: 'q_wait3' },
    4: { flags: ['b0_got', 'd0_phantom', 'd0_shop', 'd1_tree_solved', 'd1_glimpse', 'd1_clear', 'd2_hunt', 'd2_jig', 'd2_mimosa', 'd2_arno', 'd2_place', 'd2_clear',
                 'd3_letter', 'd3_saw_tree', 'd3_on_red', 'd3_on_green', 'd3_on_gold', 'd3_on_white', 'd3_lit', 'd3_lock_solved', 'd3_santa_gone', 'd3_clear'],
         done: ['d1_open', 'b0_first', 'd1_cue', 'd1_letter', 'd1_tree', 'd1_hat', 'd1_stall', 'd2_open', 'd2_letter', 'd2_think', 'd2_bell', 'd3_open', 'd3_lit_scene', 'd3_lock', 'd3_santa'],
         items: { hat: 1, bell: 1, letter3: 1 }, quest: 'q_wait4' },
  },
  quests: [
    // 序章（12/7〜）
    { id: 'q_d0_bell', type: 'event', event: 'b0_first', text: '足もとで光った物を拾う', at: [30, 51] },
    { id: 'q_d0_shop', type: 'flag',  flag: 'd0_shop',     text: '屋台通りの、鈴と交換できる屋台をのぞく', at: [8, 35] },
    { id: 'q_wait1',   type: 'cond',  when: { day: 1 },     text: '聖夜の鈴を集めよう（物語は 12/16 0:00 から）' },
    // 1日目
    { id: 'q_letter', type: 'event', event: 'd1_letter', text: '噴水のそばを調べる' },
    { id: 'q_tree',   type: 'event', event: 'd1_tree',   text: '雪だるまを数えて、広場のツリーに答える' },
    { id: 'q_hat',    type: 'item',  item: 'hat',        text: 'サンタが消えたあたりを探す', at: [34, 23] },
    { id: 'q_wait2',  type: 'cond',  when: { day: 2 },   text: '続きの開放を待つ（12/17 0:00）' },
    // 2日目
    { id: 'q_letter2', type: 'event', event: 'd2_letter', text: 'ツリーの新しい手紙を読む' },
    { id: 'q_find3',   type: 'cond',  when: { flag: ['d2_jig', 'd2_mimosa', 'd2_arno'] }, text: '鈴の音を聞いた3人を探す' },
    { id: 'q_think',   type: 'event', event: 'd2_think',  text: '手紙を読み直して、鈴が鳴った場所を考える' },
    { id: 'q_bell',    type: 'item',  item: 'bell',       text: '屋台通りの綿あめの屋台を調べる', at: [8, 25] },
    { id: 'q_wait3',   type: 'cond',  when: { day: 3 },   text: '続きの開放を待つ（12/18 0:00）' },
    // 3日目
    { id: 'q_tree3',   type: 'cond',  when: { flag: 'd3_saw_tree' }, text: '広場のツリーの飾りの色を確かめる', at: [28, 39] },
    { id: 'q_lamps',   type: 'cond',  when: { flag: 'd3_lit' },  text: '飾りと同じ色の順に、屋台通りの街灯で鈴を鳴らす' },
    { id: 'q_lock',    type: 'event', event: 'd3_lock',  text: '光の道の先、住宅街の箱を開ける', at: [42, 23] },
    { id: 'q_d3gift',  type: 'event', event: 'd3_santa', text: 'サンタがいたところを調べる' },
    { id: 'q_wait4',   type: 'cond',  when: { day: 4 },   text: '続きの開放を待つ（12/19 0:00）' },
    // 4日目
    { id: 'q_shoot',   type: 'flag',  flag: 'd4_shot',     text: '屋台通りの射的で、銀の鈴を撃ち落とす', at: [12, 24] },
    { id: 'q_d4bells', type: 'event', event: 'd4_got',     text: 'ふたつの鈴を、いっしょに鳴らす' },
    { id: 'q_tower',   type: 'event', event: 'd4_tower',   text: '時計塔の前で、ふたつの鈴を鳴らす', at: [28, 20] },
    { id: 'q_wait5',   type: 'cond',  when: { day: 5 },    text: '続きの開放を待つ（12/20 0:00）' },
    // 5日目以降は準備中
    { type: 'end', text: '（5日目は準備中）' },
  ],
  maps: {
    '灯街': {
      place: '聖夜の灯街', scene: 'scene_base.webp',
      size: [2800, 3000], horizonY: 700, walk: { top: 860, bottom: 2860 },
      theme: { floor: 'images/floor_snow.webp', horizon: 'images/horizon_snow.webp' },
      castle: { x: 1400, w: 1300, img: 'images/far_cathedral.webp' },
      start: [1425, 2675],
      // build2301：聖夜の幻影（序章の最初の戦いのあとから）。勝つと聖夜の鈴（1個）か鈴の袋（3個）を落とす
      encounter: { when: { flag: 'd0_phantom' }, rate: 0.05, minSteps: 14, safe: 3,
        table: [ { stage: 'shooting_rpg_ch10_06', name: '聖夜の幻影', weight: 1 } ],
        onWin: [ { drop: [
          { type: 'xmas_bell_drop', weight: 7, popup: '幻影が、何かを落とした', do: [ { call: 'phantom_drop', arg: 'bell' } ] },
          { type: 'xmas_bag_drop',  weight: 3, popup: '幻影が、袋を落とした！', do: [ { call: 'phantom_drop', arg: 'bag' } ] },
        ] } ] },
      npcs: [
        // アウラ：エリと一緒に聖夜の街を回る。話しかけると今の目的のヒント
        { id: 'aura', name: 'アウラ', x: 1275, y: 2625, sprite: 'images/chara_03_down_idle.webp', dir: 'right',
          talks: [
            // 4日目
            { when: { flag: 'd4_clear', dayBefore: 5 }, talk: [ S('アウラ', '時計塔の鐘、鳴ったよね……？　針は止まってたのに。') ] },
            { when: { questIs: 'q_shoot' }, talk: [
              S('アウラ', '射的の屋台、綿あめの屋台のとこだよ！　いちばん上の段の、銀色の鈴！'),
              S('アウラ', '動いてるから、鈴が来るちょっと前をねらうといいかも！　1回じゃ落ちないみたいだから、2回当てよ！'),
            ] },
            { when: { questIs: 'q_tower' }, talk: [ S('アウラ', '時計塔って、広場のいちばん奥だよね。行ってみよ！') ] },
            // 3日目
            { when: { flag: 'd3_clear', dayBefore: 4 }, talk: [ S('アウラ', '扉を通り抜けるサンタなんて、聞いたことないよ……。でも、ちょっとワクワクする！') ] },
            { when: { questIs: 'q_tree3' }, talk: [ S('アウラ', 'まずは広場のツリー！　飾りの色、上から順番に見てみよ！') ] },
            { when: { questIs: 'q_lamps' }, talk: [
              S('アウラ', '飾りは上から、金、赤、白、緑だったよね。'),
              S('アウラ', '屋台通りの街灯、どれが何色のリボンか調べてから鳴らそ！　調べるだけなら「やめる」でいいよ！'),
            ] },
            { when: { questIs: 'q_lock' }, talk: [ S('アウラ', '箱の札、ちゃんと読んだ？　街灯と、雪だるまと、ツリーの飾りの色……数えてみよ！') ] },
            { when: { questIs: 'q_d3gift' }, talk: [ S('アウラ', 'サンタがいたとこ、なんか落ちてない？') ] },
            // 2日目
            { when: { flag: 'd2_clear', dayBefore: 3 }, talk: [ S('アウラ', 'サンタ、ほんとにすばしっこいね！　次の手紙、まだかなー？') ] },
            { when: { questIs: 'q_wait2' }, talk: [ S('アウラ', 'サンタ、また手紙くれるかな？　それまで屋台でも見てよっか！') ] },
            { when: { questIs: 'q_letter2' }, talk: [ S('アウラ', 'ツリーのとこ、なんか増えてない？　見に行こ！') ] },
            { when: { questIs: 'q_find3', notFlag: 'd2_jig' }, talk: [ S('アウラ', '住宅街の方、まだちゃんと見てないよね？　家の飾りのあたりとか！') ] },
            { when: { questIs: 'q_find3', notFlag: 'd2_mimosa' }, talk: [ S('アウラ', '公園の方は？　ベンチのあたり、誰か座ってた気がする！') ] },
            { when: { questIs: 'q_find3', notFlag: 'd2_arno' }, talk: [ S('アウラ', '時計塔の前、さっき人影が見えたかも！') ] },
            { when: { questIs: 'q_think' }, talk: [ S('アウラ', '3人の話、まとめてみよ！　ツリーの手紙のとこで考えよっか。') ] },
            { when: { questIs: 'q_bell' }, talk: [ S('アウラ', '屋台通りだね！　綿あめの屋台、どこだっけ？') ] },
            // 序章
            { when: { questIs: 'q_d0_bell' }, talk: [ S('アウラ', 'ねえ、噴水の右のほう、なんかキラッて光らなかった？') ] },
            { when: { questIs: 'q_d0_shop' }, talk: [ S('アウラ', '屋台通りの下のほうの屋台だって！　鈴と交換してくれるの！') ] },
            { when: { questIs: 'q_wait1' }, talk: [
              S('アウラ', '街を歩いてると、またあの影が出てくるかも。気をつけてね、エリ！'),
              S('アウラ', '倒すと鈴を落とすみたい！　ためて、屋台で交換しよ！'),
            ] },
            // 1日目
            { when: { questIs: 'q_letter' }, talk: [ S('アウラ', 'さっきの鈴の音、噴水の方からだったよね？　行ってみよ！') ] },
            { when: { questIs: 'q_tree' }, talk: [
              S('アウラ', '雪だるま、いくつあったっけ？　街をぐるっと回って数えてみよ！'),
              S('アウラ', '広場のまわりだけじゃなくて、屋台の方とか公園の方もね！'),
            ] },
            { when: { questIs: 'q_hat' }, talk: [ S('アウラ', 'サンタ、時計塔の右の方に行ったよ！　なんか落としてったみたい！') ] },
            { talk: [ S('アウラ', '雪って、こんなに冷たいんだねぇ。……屋台の食べ物、あとで全部まわろ！') ] },
          ] },
        // 2日目：鈴の音を聞いた3人（手紙を読むと街に現れる）。最初に話した時に手がかり＋（ジグ・ミモザは）贈り物
        { id: 'jig', name: 'ジグ', x: 2175, y: 1125, sprite: 'images/chara_05_down_idle.webp', dir: 'up', when: { flag: 'd2_hunt', notFlag: 'd3_letter' },
          talks: [
            { when: { notFlag: 'd2_jig' }, talk: [
              S('ジグ', '……エリ、アウラ。お前らも来てたのか。'),
              S('アウラ', 'ジグ！　こんなとこで何してるの？'),
              S('ジグ', '……家の飾りを見てただけだ。'),
              S('エリ', '……ジグ。鈴の音、聞かなかった？'),
              S('ジグ', '聞いた。やたら明るい方からだったな。灯りがずらっと並んでた。'),
              S('ジグ', '……それと、これ。家の前に置いてあった。お前ら宛てだ。'),
            ], do: [ { gift: 'd2_b' }, { flag: 'd2_jig' }, { popup: '手がかり：灯りがずらっと並んだ場所' } ] },
            { talk: [ S('ジグ', '鈴の音なら、明るい方からだ。……この街、飯の匂いがたまらねえな。') ] },
          ] },
        // 3日目から：ジグは屋台通りへ（家の門の前を空ける）。伏線：屋台の人が一度もこっちを向かない
        { id: 'jig2', name: 'ジグ', x: 575, y: 1840, sprite: 'images/chara_05_down_idle.webp', dir: 'left', when: { flag: 'd3_letter' },
          talks: [
            { when: { notFlag: 'd3_lit' }, talk: [
              S('ジグ', '……暗くて、屋台の品が見えねえ。'),
              S('ジグ', 'お前ら、灯りをつけられるのか？　……頼んだ。'),
            ] },
            { talk: [
              S('ジグ', '……屋台の飯、うまいな。'),
              S('ジグ', 'ただ……屋台の奥にいる影。何度見ても、顔が分からねえ。'),   // 伏線：この街の「人」は正体の分からない影
            ] },
          ] },
        { id: 'mimosa', name: 'ミモザ', x: 775, y: 2825, sprite: 'images/chara_28_down_idle.webp', dir: 'right', when: { flag: 'd2_hunt' },
          talks: [
            { when: { notFlag: 'd2_mimosa' }, talk: [
              S('ミモザ', 'あら。エリ、アウラ。'),
              S('エリ', '……ミモザ。鈴の音、聞いた？'),
              S('ミモザ', 'ええ。そのとき、甘い匂いがしたの。砂糖を焦がしたような……綿あめ、かしら。'),
              S('ミモザ', 'それから、ベンチの上にこれがあったわ。宛名は……あなたたちみたいね。'),
            ], do: [ { gift: 'd2_a' }, { flag: 'd2_mimosa' }, { popup: '手がかり：綿あめの甘い匂い' } ] },
            { talk: [
              S('ミモザ', '甘い匂いがしたの。……それに、この雪。'),
              S('ミモザ', '手のひらに乗せても、溶けないの。……不思議ね。'),   // 伏線：本物の雪ではない
            ] },
          ] },
        { id: 'arno', name: 'アルノ', x: 1175, y: 1075, sprite: 'images/chara_20_down_idle.webp', dir: 'down', when: { flag: 'd2_hunt' },
          talks: [
            { when: { notFlag: 'd2_arno' }, talk: [
              S('アルノ', '……'),
              S('アウラ', 'アルノ！　鈴の音、聞かなかった？'),
              S('アルノ', '……人が、並んでいた。'),
              S('アルノ', '呼び込みの声も……していた。'),
            ], do: [ { flag: 'd2_arno' }, { popup: '手がかり：人が並び、呼び込みの声がする場所' } ] },
            { talk: [
              S('アルノ', '……時計塔は、まだ開かない。'),
              S('アルノ', '……針も、ずっと同じ時刻を指している。'),   // 伏線：時が止まった夜
            ] },
          ] },
        // build2334：屋台の奥にいる、正体の分からない影（サンタ帽）。鈴の交換所の屋台の奥に立つ（話しかけても交換所が開く）
        { id: 'shadow_shop', name: '？？？', x: 610, y: 1705, sprite: 'images/chara_shadow_santa_down_idle.webp', frames: false, turn: false, dir: 'down',
          talks: [ { when: { flag: 'd0_phantom' }, talk: [ N('影は何も言わない。\n……ただ、棚の品を指さした。') ], do: [ { call: 'shop' } ] },
                   { talk: [ N('屋台の奥に、ぼんやりとした影が立っている。\n顔は……見えない。') ] } ] },
        // build2335：4日目、綿あめの屋台が射的屋に。屋台の横にもうひとつの影が立つ（話しかけると射的）
        { id: 'shadow_shoot', name: '？？？', x: 610, y: 1215, sprite: 'images/chara_shadow_santa_down_idle.webp', frames: false, turn: false, dir: 'down', when: { flag: 'd4_letter' },
          talks: [
            { when: { notFlag: 'd4_shot' }, talk: [ N('影が、コルクの銃を差し出した。\n棚のいちばん上で、銀色の鈴が揺れている。') ],
              do: [ { choose: '射的をする？（コルク10発）', options: [
                { text: '撃つ', do: [ { call: 'shooting', abortOnFail: true }, { flag: 'd4_shot' } ] },
              ] } ] },
            { talk: [ N('影は、空になった棚の前で、静かにこちらを見ている。\n……顔は、やっぱり見えない。') ] },
          ] },
        // サンタクロース（正体はスマイル）。ふだんは隠れていて、イベントで一瞬だけ姿を見せる
        { id: 'santa', name: '？？？', x: 1475, y: 1275, sprite: 'images/chara_56x_down_idle.webp', hidden: true, turn: false },   // 4方向 × 立ち・歩き1・歩き2（右は左を反転した画像）
      ],
      events: [
        // 1日目：オープニング（入った時に自動）
        // build2301: 聖夜が訪れる場面は序章（12/7〜）の最初に。日にちに関係なく、初めて街に来た時
        { id: 'd1_open', trigger: 'auto', do: [
          { fade: 'out', ms: 10 },
          { talk: [
            N('その夜、ゼラフィアに雪が降った。'),
            N('見たことのない灯りが、ひとつ、またひとつ——\n街じゅうにともっていく。'),
          ] },
          { fade: 'in', ms: 1200 },
          { wait: 300 },
          { emote: 'player', mark: '?' },
          { talk: [
            S('エリ', '……雪？　それに、この灯り……'),
            S('エリ', 'こんな街……さっきまで、なかったはずなのに。'),
            S('アウラ', 'エリー！　見て見て、街じゅうキラキラしてる！'),
            S('エリ', 'アウラ……。これ、何が起きてるの？'),
            S('アウラ', 'わかんない！　でもね、屋台の奥に、影みたいな誰かがいて……「今夜は聖夜だ」って。お祭りなんだって！'),
            S('アウラ', '……ねえ、あそこ。雪の上で、なんかキラッて光ってない？'),
          ] },
        ] },
        // build2301 序章：屋台通りの「鈴の交換所」（下の屋台）。屋台にいるのは正体の分からない影（build2332：人間の店主にはしない。現実感のない世界）
        { id: 'd0_shop', trigger: 'action', at: [5, 35], size: [7, 1], when: { flag: 'd0_phantom' }, do: [
          { if: { notFlag: 'd0_shop' }, then: [
            { talk: [
              N('屋台の棚に、鈴と引き換えの品が並んでいる。'),
              N('屋台の奥に、ぼんやりとした影がひとつ。\n顔は……見えない。'),
              N('「鈴なら、引き取るよ」\n声だけが、雪に溶けるように聞こえた。'),
              S('アウラ', 'わ、いろいろある！　鈴をためて、ここで交換しよ！'),
            ] },
            { flag: 'd0_shop' },
          ] },
          { call: 'shop' },
        ] },
        // build2301：1日目（12/16）のはじまり。序章を終えていれば、鈴の音が聞こえる
        { id: 'd1_cue', trigger: 'auto', when: { day: 1, flag: 'd0_shop' }, do: [
          { emote: 'aura', mark: '!', ms: 900 },
          { talk: [
            N('遠くで、鈴の音がした。\nシャン……シャン……'),
            S('アウラ', '今の音……噴水の方からじゃない？'),
          ] },
        ] },
        // 1日目：噴水のそばの手紙（謎の出題）
        { id: 'd1_letter', trigger: 'action', once: true, at: [25, 49], size: [6, 1], when: { day: 1, done: 'd1_cue' }, do: [
          { popup: '噴水のふちに、手紙がはさまっている' },
          { talk: [
            N('「メリークリスマス。聖夜の街へようこそ、お客さま。」'),
            N('「この街のどこかに、サンタクロースがいるよ。\n見つけられたら、とびきりの贈り物をあげる♪」'),
            N('「まずは手はじめ。\n街の雪だるまは、いくつ？」'),
            N('「その数を、広場のツリーにささやいてごらん。\n——Ｓ」'),
            S('エリ', '「Ｓ」……サンタの、Ｓ？'),
            S('アウラ', '雪だるまを数えればいいんだ！　よーし、街をひとまわりしよ！'),
          ] },
        ] },
        // 1日目：ツリーに答える（雪だるまは3つ：住宅街・公園・屋台通り）
        { id: 'd1_tree', trigger: 'action', once: true, at: [24, 39], size: [8, 1], when: { day: 1, done: 'd1_letter' }, do: [
          // 正解したら d1_tree_solved（贈り物の受け取りに失敗してやり直す時は、答え直さなくてよい）
          { if: { notFlag: 'd1_tree_solved' }, then: [
            { ask: 'ツリーに、雪だるまの数をささやく', note: '街の雪だるまは、いくつ？', placeholder: '数を入力',
              answer: ['3', '三', 'さん', 'みっつ', '3つ', '3こ', '3体', 'three'],
              ng: [ { talk: [ S('エリ', '……なにも起きない。数えまちがえたかな……') ] } ] },
            { flag: 'd1_tree_solved' },
            { talk: [ N('ツリーの飾りが、てっぺんから順に灯っていく——') ] },
            { fade: 'out', ms: 260, color: '#fff' },
            { fade: 'in', ms: 700 },
            { shake: 400, power: 4 },
            { popup: 'ツリーの根元に、贈り物が現れた！' },
          ] },
          { gift: 'd1_tree' },
          // エリの右手に一瞬だけ現れて、帽子のある右奥（34,23）の方へ歩いて消える（会話の前に姿を見せる）
          // ※画面の上の方はヘッダーに隠れるので、エリと同じ高さに出す
          { show: 'santa', at: [33, 41], dir: 'left' },
          { emote: 'santa', mark: '♪', ms: 1200 },
          { face: 'player', dir: 'right' },
          { emote: 'player', mark: '!', ms: 900 },
          { wait: 300 },
          { move: 'santa', path: [[3, 0], [0, -6]], speed: 1.1 },
          { hide: 'santa' },
          { face: 'player', dir: 'up' },
          { talk: [
            S('アウラ', 'エリ、今の見た!?　赤い服の……！'),
            S('エリ', 'サンタクロース……？'),
            S('アウラ', 'あーっ、消えちゃった……！'),
            S('エリ', '……何か、落としていったみたい。行ってみよう。'),
          ] },
          { flag: 'd1_glimpse' },
        ] },
        // ------------------------------------------------------------
        // 2日目（12/17）：ツリーに2通目の手紙 → 鈴の音を聞いた3人を探す → 鳴った場所を考える
        //                  → 綿あめの屋台で金色の鈴 → サンタの気配
        //  贈り物：d2_a（ミモザ）／d2_b（ジグ）／d2_c（鈴）
        // ------------------------------------------------------------
        { id: 'd2_open', trigger: 'auto', when: { day: 2, flag: 'd1_clear' }, do: [
          { emote: 'aura', mark: '!', ms: 900 },
          { talk: [ S('アウラ', 'エリ、ツリー見て！　手紙がもう一枚、下がってる！') ] },
        ] },
        { id: 'd2_letter', trigger: 'action', once: true, at: [24, 39], size: [8, 1], when: { day: 2, flag: 'd1_clear' }, do: [
          { popup: 'ツリーの枝に、新しい手紙が結んである' },
          { talk: [
            N('「帽子を拾ってくれて、ありがとう♪」'),
            N('「お礼に、わたしの鈴をこの街のどこかに隠したよ。」'),
            N('「鈴の音を聞いた子が、3人いる。\nみんなを見つけて、どこで鳴ったか聞いてごらん。\n——Ｓ」'),
            S('エリ', '……3人。'),
            S('アウラ', 'この街に、ほかにも誰かいるってこと？　探そ探そ！'),
          ] },
          { flag: 'd2_hunt' },
        ] },
        // 3人の手がかりがそろったら、ツリーの手紙のところで考える（まちがえたら、もう一度調べてやり直し）
        { id: 'd2_think', trigger: 'action', once: true, at: [24, 39], size: [8, 1], when: { flag: ['d2_jig', 'd2_mimosa', 'd2_arno'] }, do: [
          { talk: [
            S('エリ', '灯りがずらっと並んでいて……'),
            S('エリ', '綿あめの、甘い匂いがして……'),
            S('エリ', '人が並んで、呼び込みの声がする場所……'),
          ] },
          { choose: '鈴が鳴ったのは——', speaker: 'エリ', options: [
            { text: '広場の噴水', do: [ { talk: [ S('アウラ', '噴水かぁ……。でも、甘い匂いはしなかったよね？　もう一回考えよ！') ] }, { abort: true } ] },
            { text: '屋台通り', do: [ { talk: [
              S('エリ', '……屋台通り。灯りも、綿あめも、呼び込みの声も。'),
              S('アウラ', 'それだ！　綿あめの屋台、行ってみよ！'),
            ] }, { flag: 'd2_place' } ] },
            { text: '住宅街', do: [ { talk: [ S('アウラ', '住宅街って、人が並んだりしてたっけ？　もう一回考えよ！') ] }, { abort: true } ] },
            { text: '公園', do: [ { talk: [ S('アウラ', '公園、呼び込みの声なんてしてたかなぁ？　もう一回考えよ！') ] }, { abort: true } ] },
          ] },
        ] },
        // 綿あめの屋台（屋台通りの上の屋台）の前を調べる
        { id: 'd2_bell', trigger: 'action', once: true, at: [5, 25], size: [7, 1], when: { flag: 'd2_place' }, do: [
          { popup: '綿あめの屋台の奥で、何かが光った' },
          { if: { notItem: 'bell' }, then: [ { give: 'bell' } ] },
          { talk: [
            S('エリ', '……金色の鈴。'),
            N('チリン——\n手紙と同じ、澄んだ音がした。'),
            S('アウラ', 'あった！　しかも、なんか包みもくっついてる！'),
          ] },
          { gift: 'd2_c' },
          { show: 'santa', at: [13, 27], dir: 'left' },
          { emote: 'santa', mark: '♪', ms: 1200 },
          { face: 'player', dir: 'right' },
          { emote: 'player', mark: '!', ms: 900 },
          { move: 'santa', path: [[0, 4]], speed: 1.2 },
          { hide: 'santa' },
          { talk: [
            S('アウラ', 'あーっ！　今の、サンタ！　また逃げられた！'),
            S('エリ', '……また、甘い匂い。'),
            S('アウラ', '綿あめの屋台に、綿あめの匂い……。サンタって、甘いもの好きなのかな？'),
          ] },
          { flag: 'd2_clear' },
          { popup: '続きは 12/18 0:00 に開放されます', ms: 3200 },
        ] },
        // ------------------------------------------------------------
        // 3日目（12/18）：屋台通りの灯りが消える → 鈴の中の3通目の手紙 → ツリーの飾りの順（金・赤・白・緑）に
        //   街灯で鈴を鳴らす（街灯のリボンは上から 赤・緑・金・白。build2299: リボンの色を画像で描き分け）→ 光の道 → 住宅街の錠前の箱（434）
        //   → サンタが家の扉を通り抜けて消える（伏線）→ 小さな包み
        //  贈り物：d3_a（灯り）／d3_b（錠前の箱）／d3_c（サンタの包み）
        // ------------------------------------------------------------
        { id: 'd3_open', trigger: 'auto', when: { day: 3, flag: 'd2_clear' }, do: [
          { emote: 'aura', mark: '!', ms: 900 },
          { talk: [
            S('アウラ', 'ねえエリ、屋台通りが真っ暗！　街灯、ぜんぶ消えちゃってる！'),
            S('エリ', '……鈴が、少し重い。'),
            N('鈴の中に、小さく折りたたまれた紙が入っていた。'),
            N('「灯りが消えて、困っているの。」'),
            N('「ツリーの飾りの色と同じ順番で、\n街灯の前で鈴を鳴らしてね。」'),
            N('「街灯には、色のリボンが結んであるよ♪\n——Ｓ」'),
            S('アウラ', 'まずはツリーの飾りの色を見に行こ！　上から順番に、だよね？'),
          ] },
          { give: 'letter3' },
          { flag: 'd3_letter' },
        ] },
        // ツリーの飾り（何度でも見られる）
        { id: 'd3_tree', trigger: 'action', at: [24, 39], size: [8, 1], when: { flag: 'd3_letter' }, do: [
          { talk: [
            N('ツリーの飾りを、上から順に見ていく。'),
            N('てっぺんに金の星。\nその下に赤い玉。\nそれから白い雪の結晶。\nいちばん下に、緑のリボン。'),
            S('エリ', '金、赤、白、緑……。'),
            S('エリ', '街灯のリボンの色を、この順番に鳴らせばいいのかな。'),
          ] },
          { flag: 'd3_saw_tree' },
        ] },
        { id: 'd3_lamp_red', trigger: 'action', at: [14, 19], size: [3, 3], when: { flag: 'd3_letter', notFlag: 'd3_lit' }, do: [
          { choose: '赤のリボンが結んである街灯。\n鈴を鳴らす？', options: [ { text: '鈴を鳴らす', do: [
            { seq: 'd3_lamps', push: 'red', answer: ['gold', 'red', 'white', 'green'],
              step: [ { flag: 'd3_on_red' }, { popup: '赤のリボンの街灯に、灯りがともった' } ],
              ng: [ { unflag: ['d3_on_red', 'd3_on_green', 'd3_on_gold', 'd3_on_white'] }, { shake: 250, power: 3 }, { popup: '……灯りが、ぜんぶ消えてしまった' },
                    { talk: [ S('アウラ', 'あれ？　順番ちがうのかな……。ツリーの飾り、もう一回見てみよ！') ] } ],
              ok: [ { flag: 'd3_on_red' }, { popup: '赤のリボンの街灯に、灯りがともった' }, { flag: 'd3_lit' } ] },
          ] } ] },
        ] },
        { id: 'd3_lamp_green', trigger: 'action', at: [14, 29], size: [3, 3], when: { flag: 'd3_letter', notFlag: 'd3_lit' }, do: [
          { choose: '緑のリボンが結んである街灯。\n鈴を鳴らす？', options: [ { text: '鈴を鳴らす', do: [
            { seq: 'd3_lamps', push: 'green', answer: ['gold', 'red', 'white', 'green'],
              step: [ { flag: 'd3_on_green' }, { popup: '緑のリボンの街灯に、灯りがともった' } ],
              ng: [ { unflag: ['d3_on_red', 'd3_on_green', 'd3_on_gold', 'd3_on_white'] }, { shake: 250, power: 3 }, { popup: '……灯りが、ぜんぶ消えてしまった' },
                    { talk: [ S('アウラ', 'あれ？　順番ちがうのかな……。ツリーの飾り、もう一回見てみよ！') ] } ],
              ok: [ { flag: 'd3_on_green' }, { popup: '緑のリボンの街灯に、灯りがともった' }, { flag: 'd3_lit' } ] },
          ] } ] },
        ] },
        { id: 'd3_lamp_gold', trigger: 'action', at: [14, 39], size: [3, 3], when: { flag: 'd3_letter', notFlag: 'd3_lit' }, do: [
          { choose: '金のリボンが結んである街灯。\n鈴を鳴らす？', options: [ { text: '鈴を鳴らす', do: [
            { seq: 'd3_lamps', push: 'gold', answer: ['gold', 'red', 'white', 'green'],
              step: [ { flag: 'd3_on_gold' }, { popup: '金のリボンの街灯に、灯りがともった' } ],
              ng: [ { unflag: ['d3_on_red', 'd3_on_green', 'd3_on_gold', 'd3_on_white'] }, { shake: 250, power: 3 }, { popup: '……灯りが、ぜんぶ消えてしまった' },
                    { talk: [ S('アウラ', 'あれ？　順番ちがうのかな……。ツリーの飾り、もう一回見てみよ！') ] } ],
              ok: [ { flag: 'd3_on_gold' }, { popup: '金のリボンの街灯に、灯りがともった' }, { flag: 'd3_lit' } ] },
          ] } ] },
        ] },
        { id: 'd3_lamp_white', trigger: 'action', at: [14, 49], size: [3, 3], when: { flag: 'd3_letter', notFlag: 'd3_lit' }, do: [
          { choose: '白のリボンが結んである街灯。\n鈴を鳴らす？', options: [ { text: '鈴を鳴らす', do: [
            { seq: 'd3_lamps', push: 'white', answer: ['gold', 'red', 'white', 'green'],
              step: [ { flag: 'd3_on_white' }, { popup: '白のリボンの街灯に、灯りがともった' } ],
              ng: [ { unflag: ['d3_on_red', 'd3_on_green', 'd3_on_gold', 'd3_on_white'] }, { shake: 250, power: 3 }, { popup: '……灯りが、ぜんぶ消えてしまった' },
                    { talk: [ S('アウラ', 'あれ？　順番ちがうのかな……。ツリーの飾り、もう一回見てみよ！') ] } ],
              ok: [ { flag: 'd3_on_white' }, { popup: '白のリボンの街灯に、灯りがともった' }, { flag: 'd3_lit' } ] },
          ] } ] },
        ] },
        // 4本ともったら：光の道が住宅街へ
        { id: 'd3_lit_scene', trigger: 'auto', once: true, when: { flag: 'd3_lit' }, do: [
          { fade: 'out', ms: 220, color: '#fff6d8' },
          { fade: 'in', ms: 800 },
          { talk: [
            N('4つの街灯が、いっせいに明るくなった。'),
            N('灯りは細い光の道になって、住宅街の方へのびていく——'),
            S('アウラ', 'やった！　ついた！　……あ、灯りの下に、なんか置いてある！'),
          ] },
          { gift: 'd3_a' },
          { talk: [ S('エリ', '……光の道。住宅街の方に、続いてる。') ] },
        ] },
        // 錠前の箱（434）
        { id: 'd3_lock', trigger: 'action', once: true, at: [41, 22], size: [3, 3], when: { flag: 'd3_lit' }, do: [
          { if: { notFlag: 'd3_lock_solved' }, then: [
            { talk: [
              N('光の道の先に、錠前のかかった箱がある。札が下がっている。'),
              N('「ひとつめは　屋台通りの街灯の数」\n「ふたつめは　街の雪だるまの数」\n「みっつめは　ツリーの飾りの色の数」'),
            ] },
            { ask: '錠前に、3桁の数字を合わせる', note: '街灯の数・雪だるまの数・飾りの色の数', placeholder: '3桁の数字',
              answer: ['434', '4 3 4', '4-3-4'],
              ng: [ { talk: [ S('エリ', '……開かない。数え直してみよう。') ] } ] },
            { flag: 'd3_lock_solved' },
            { popup: 'カチリ、と錠前が外れた' },
          ] },
          { gift: 'd3_b' },
          // サンタ：家の門の前に現れ、閉じた扉をすっと通り抜けて消える（伏線）
          { show: 'santa', at: [45, 22], dir: 'left' },
          { emote: 'santa', mark: '♪', ms: 1100 },
          { face: 'player', dir: 'right' },
          { emote: 'player', mark: '!', ms: 800 },
          { face: 'santa', dir: 'up' },
          { move: 'santa', path: [[0, -3]], speed: 1.0 },
          { hide: 'santa' },
          { flag: 'd3_santa_gone' },
          { talk: [
            S('アウラ', '……え。今、扉、通り抜けなかった!?'),
            S('エリ', '……見間違い、かな。'),
            S('アウラ', '見間違いじゃないよ！　すーって、扉の向こうに……！'),
            S('エリ', '……サンタがいたところ、何か落ちてる。'),
          ] },
        ] },
        { id: 'd3_santa', trigger: 'action', once: true, at: [44, 21], size: [3, 3], when: { flag: 'd3_santa_gone' }, do: [
          { popup: '小さな包みが落ちている。ほんのり、甘い匂いがした' },
          { gift: 'd3_c' },
          { flag: 'd3_clear' },
          { popup: '続きは 12/19 0:00 に開放されます', ms: 3200 },
        ] },
        // ------------------------------------------------------------
        // 4日目（12/19）：綿あめの屋台が射的屋に → 4通目の手紙（金色の鈴の中）→ 射的で銀の鈴を撃ち落とす（js/xmas_shooting.js）
        //   → ふたつの鈴を鳴らすと音が重なり、5通目の手紙 → 時計塔の前で鳴らすと、止まっていた塔の鐘がひとつだけ鳴る
        //  贈り物：d4_a（射的の景品）／d4_b（5通目の手紙）／d4_c（時計塔の前）
        // ------------------------------------------------------------
        { id: 'd4_open', trigger: 'auto', when: { day: 4, flag: 'd3_clear' }, do: [
          { emote: 'aura', mark: '!', ms: 900 },
          { talk: [
            S('アウラ', 'エリ、見て！　綿あめの屋台が……射的屋さんになってる！'),
            S('エリ', '……いつの間に。'),
            N('屋台の横に、ぼんやりとした影がひとつ立っている。\n交換所の影と、同じ帽子をかぶっていた。'),
            N('チリン、と金色の鈴がひとりでに鳴った。\n鈴の中に、また小さな紙が入っている。'),
            N('「屋台通りの射的の棚に、\nわたしの鈴をひとつ置いてきたよ。」'),
            N('「うまく落とせるかな？\n——Ｓ」'),
            S('アウラ', '射的！　やるやる！　エリ、行こ！'),
          ] },
          { give: 'letter4' },
          { flag: 'd4_letter' },
        ] },
        // 銀の鈴を撃ち落とした
        { id: 'd4_got', trigger: 'auto', once: true, when: { flag: 'd4_shot' }, do: [
          { talk: [
            N('コルクの当たった銀の鈴が、棚から転がり落ちた。\n影が、それを拾ってエリの手にのせる。'),
            S('アウラ', 'やったー！　すごいよエリ！'),
            N('影は、棚の下から小さな包みも取り出した。\n……景品、ということらしい。'),
          ] },
          { if: { notItem: 'bell2' }, then: [ { give: 'bell2' } ] },   // 受け取りに失敗してやり直した時に2つにならないよう
          { gift: 'd4_a' },
          { talk: [
            S('エリ', '……金色の鈴と、銀色の鈴。'),
            S('アウラ', 'ねえ、いっしょに鳴らしてみようよ！'),
          ] },
          { fade: 'out', ms: 200, color: '#f3f6ff' },
          { fade: 'in', ms: 700 },
          { talk: [
            N('ふたつの音が、ひとつに重なった。'),
            N('銀の鈴の中から、折りたたまれた紙がこぼれ落ちる。'),
            N('「鈴が、ふたつそろったね。」'),
            N('「ふたつの音を重ねると、\n眠っている時計塔が、すこしだけ目をさますの。」'),
            N('「——Ｓ」'),
          ] },
          { gift: 'd4_b' },
          { talk: [
            S('エリ', '……時計塔。アルノさん、針がずっと同じ時刻を指してるって言ってた。'),
            S('アウラ', '広場のいちばん奥だね！　行ってみよ！'),
          ] },
        ] },
        // 時計塔の前でふたつの鈴を鳴らす
        { id: 'd4_tower', trigger: 'action', once: true, at: [25, 19], size: [7, 2], when: { done: 'd4_got' }, do: [
          { choose: '大きな時計塔。針は止まったまま……\nふたつの鈴を鳴らす？', options: [
            { text: '鈴を鳴らす', do: [] },
          ] },
          { talk: [ N('金と銀の鈴の音が、時計塔へ吸いこまれていく——') ] },
          { shake: 400, power: 2 },
          { talk: [
            N('ゴォン……と。\n止まっていたはずの塔の鐘が、ひとつだけ鳴った。'),
            S('アウラ', '……鳴った。今、鳴ったよね!?'),
          ] },
          { show: 'santa', at: [31, 20], dir: 'left' },
          { emote: 'santa', mark: '♪', ms: 1100 },
          { emote: 'player', mark: '!', ms: 800 },
          { face: 'santa', dir: 'up' },
          { move: 'santa', path: [[0, -2]], speed: 1.0 },
          { hide: 'santa' },
          { talk: [
            S('エリ', '……今の、サンタ。'),
            S('アウラ', '……消えちゃった。塔の中に、入っていったのかな……？'),
            S('エリ', '……足もとに、包みがある。'),
          ] },
          { gift: 'd4_c' },
          { talk: [ S('エリ', '……針は、まだ止まったまま。') ] },
          { flag: 'd4_clear' },
          { popup: '続きは 12/20 0:00 に開放されます', ms: 3200 },
        ] },
        ...pickups.map(p => p.ev),
      ],
      objects: [
        // 奥：時計塔（最終日に開く）
        { type: 'clock_gate', x: 1400, y: 975 },
        // 中央：広場
        { type: 'xmas_tree', x: 1400, y: 1900 },
        { type: 'xmas_fountain', x: 1400, y: 2420 },
        { type: 'snow_drift', x: 900, y: 1300 },
        { type: 'santa_steps', x: 1850, y: 1180, show: { flag: 'd1_glimpse' } },
        // 左：屋台通り
        { type: 'xmas_stall', x: 420, y: 1200 },
        { type: 'xmas_stall', x: 420, y: 1700, flip: true },
        { type: 'xmas_lamp_red', x: 780, y: 1050, dim: { flag: 'd3_letter', notFlag: 'd3_on_red' } },   // 3日目：赤のリボン
        { type: 'xmas_lamp_green', x: 780, y: 1550, dim: { flag: 'd3_letter', notFlag: 'd3_on_green' } },   // 3日目：緑のリボン
        { type: 'xmas_lamp_gold', x: 780, y: 2050, dim: { flag: 'd3_letter', notFlag: 'd3_on_gold' } },   // 3日目：金のリボン
        { type: 'xmas_lamp_white', x: 780, y: 2550, dim: { flag: 'd3_letter', notFlag: 'd3_on_white' } },   // 3日目：白のリボン
        { type: 'gift_pile', x: 420, y: 2600, flip: true },
        { type: 'snow_bench', x: 380, y: 2200 },
        { type: 'snowman', x: 560, y: 1950 },   // 1日目の謎：雪だるま3つめ（屋台通り）
        // 右：住宅街
        { type: 'house_gate', x: 2300, y: 1000 },
        { type: 'snowman', x: 2050, y: 1550 },
        { type: 'xmas_lamp_plain', x: 2020, y: 1100, flip: true },
        { type: 'xmas_lamp_plain', x: 2020, y: 1950, flip: true },
        { type: 'gift_pile', x: 2450, y: 1850 },
        { type: 'snow_drift', x: 2350, y: 2250, flip: true },
        // 手前：公園
        { type: 'snow_bench', x: 900, y: 2800, flip: true },
        { type: 'snowman', x: 2000, y: 2780, flip: true },
        // 3日目：光の道の先の錠前の箱／サンタが落とした包み
        { type: 'gift_box', x: 42 * 50 + 25, y: 23 * 50 + 40, show: { flag: 'd3_lit', notDone: 'd3_lock' } },
        { type: 'gift_box', x: 45 * 50 + 25, y: 22 * 50 + 40, show: { flag: 'd3_santa_gone', notDone: 'd3_santa' } },
        // 拾う物
        ...pickups.map(p => p.obj),
      ],
      blocks: [], opens: [],
    },
  },
};
})();
