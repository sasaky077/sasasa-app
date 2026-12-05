// =====================================================================
//  EVENT — ドリーム・ナイト ～笑う聖夜の贈り主～（クリスマスイベント）※マップの下書き
//  舞台のマップ名は「聖夜の灯街」のまま（夢の中の街）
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
//  1日目（12/16）：夢の街に迷いこむ → 噴水の手紙 → 雪だるまの数をツリーに答える
//                  → サンタを見かける → 赤い帽子を拾う → 目が覚める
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
    S('アウラ', 'わ……体がふわってする。これ、目が覚めちゃうやつ？'),
    S('エリ', 'まだ、サンタさん見つけてないのに……'),
    S('アウラ', 'だいじょーぶ！　きっとまた来られるって。この夢の続き！'),
    S('アウラ', 'サンタの正体、ふたりで絶対つきとめよ！　約束だよ、エリ！'),
    N('——1日目　おしまい'),
  ] },
  { fade: 'out', ms: 900, color: '#fff' },
  { flag: 'd1_clear' },
  { popup: '次の夢は 12/17 0:00 に開きます', ms: 3200 },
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
    bells: { name: '金色の鈴', desc: '赤いリボンに金の鈴が2つ。サンタの落とし物？' },
  },
  quests: [
    // 1日目
    { id: 'q_letter', type: 'event', event: 'd1_letter', text: '噴水のそばを調べる' },
    { id: 'q_tree',   type: 'event', event: 'd1_tree',   text: '雪だるまを数えて、広場のツリーに答える' },
    { id: 'q_hat',    type: 'item',  item: 'hat',        text: 'サンタが消えたあたりを探す', at: [34, 23] },
    { id: 'q_wait2',  type: 'cond',  when: { day: 2 },   text: '次の夢を待つ（12/17 0:00に続きが開きます）' },
    // 2日目以降は準備中
    { type: 'end', text: '（2日目は準備中）' },
  ],
  maps: {
    '灯街': {
      place: '聖夜の灯街', scene: 'scene_base.webp',
      size: [2800, 3000], horizonY: 700, walk: { top: 860, bottom: 2860 },
      theme: { floor: 'images/floor_snow.webp', horizon: 'images/horizon_snow.webp' },
      castle: { x: 1400, w: 1300, img: 'images/far_cathedral.webp' },
      start: [1425, 2675],
      npcs: [
        // アウラ：一緒に夢に迷いこんだ。話しかけると今の目的のヒント
        { id: 'aura', name: 'アウラ', x: 1275, y: 2625, sprite: 'images/chara_03_down_idle.webp', dir: 'right',
          talks: [
            { when: { flag: 'd1_clear', dayBefore: 2 }, talk: [ S('アウラ', '今日はもうおしまいみたい。また明日、ここで会お！') ] },
            { when: { questIs: 'q_letter' }, talk: [ S('アウラ', 'さっきの鈴の音、噴水の方からだったよね？　行ってみよ！') ] },
            { when: { questIs: 'q_tree' }, talk: [
              S('アウラ', '雪だるま、いくつあったっけ？　街をぐるっと回って数えてみよ！'),
              S('アウラ', '広場のまわりだけじゃなくて、屋台の方とか公園の方もね！'),
            ] },
            { when: { questIs: 'q_hat' }, talk: [ S('アウラ', 'サンタ、時計塔の右の方に行ったよ！　なんか落としてったみたい！') ] },
            { talk: [ S('アウラ', '夢なのに、雪ちゃんと冷たいんだよねぇ。……お腹もすくのかな？') ] },
          ] },
        // サンタクロース（正体はスマイル）。ふだんは隠れていて、イベントで一瞬だけ姿を見せる
        { id: 'santa', name: '？？？', x: 1475, y: 1275, sprite: 'images/chara_56x_down_idle.webp', hidden: true, turn: false },   // 4方向 × 立ち・歩き1・歩き2（右は左を反転した画像）
      ],
      events: [
        // 1日目：オープニング（入った時に自動）
        { id: 'd1_open', trigger: 'auto', when: { day: 1 }, do: [
          { fade: 'out', ms: 10 },
          { talk: [
            N('聖夜まで、あと少し。\n拠点の灯りが消えて、エリは静かに眠りに落ちた——'),
          ] },
          { fade: 'in', ms: 1200 },
          { wait: 300 },
          { emote: 'player', mark: '?' },
          { talk: [
            S('エリ', '……あれ？　雪……？'),
            S('エリ', 'ここ、どこ……？　拠点で寝てたはずなのに……'),
            S('アウラ', 'あ、エリ！　よかったぁ、エリもいたんだ！'),
            S('エリ', 'アウラ……！　ここって……'),
            S('アウラ', 'わかんない。でもこれ、たぶん夢だよ。なんかふわふわしてるし、足音もしないもん。'),
            N('遠くで、鈴の音がした。\nシャン……シャン……'),
            S('アウラ', '今の音……噴水の方からじゃない？'),
          ] },
        ] },
        // 1日目：噴水のそばの手紙（謎の出題）
        { id: 'd1_letter', trigger: 'action', once: true, at: [25, 49], size: [6, 1], when: { day: 1 }, do: [
          { popup: '噴水のふちに、手紙がはさまっている' },
          { talk: [
            N('「メリークリスマス、迷いこんだお客さま。」'),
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
        { type: 'xmas_lamp', x: 780, y: 1050 },
        { type: 'xmas_lamp', x: 780, y: 1550 },
        { type: 'xmas_lamp', x: 780, y: 2050 },
        { type: 'xmas_lamp', x: 780, y: 2550 },
        { type: 'gift_pile', x: 420, y: 2600, flip: true },
        { type: 'snow_bench', x: 380, y: 2200 },
        { type: 'snowman', x: 560, y: 1950 },   // 1日目の謎：雪だるま3つめ（屋台通り）
        // 右：住宅街
        { type: 'house_gate', x: 2300, y: 1000 },
        { type: 'snowman', x: 2050, y: 1550 },
        { type: 'xmas_lamp', x: 2020, y: 1100, flip: true },
        { type: 'xmas_lamp', x: 2020, y: 1950, flip: true },
        { type: 'gift_pile', x: 2450, y: 1850 },
        { type: 'snow_drift', x: 2350, y: 2250, flip: true },
        // 手前：公園
        { type: 'snow_bench', x: 900, y: 2800, flip: true },
        { type: 'snowman', x: 2000, y: 2780, flip: true },
        // 拾う物
        ...pickups.map(p => p.obj),
      ],
      blocks: [], opens: [],
    },
  },
};
})();
