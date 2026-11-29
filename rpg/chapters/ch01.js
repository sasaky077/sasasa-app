// =====================================================================
//  CHAPTER 01 — 白の戦線
//  脚本：js/story_scenario.js の shooting_ch01_01〜04 をそのまま使用
//  戦闘は本編のストーリーステージ（クリア記録・報酬・CH2解放は今まで通り）
//  確認：rpg/index.html?ch=1&debug=1
// =====================================================================
(function(){ // 章ごとの便利関数（N=地の文, S=セリフ）を外に漏らさないよう包む
const N = (text, location) => ({ speaker: '', text, narration: true, ...(location ? { location } : {}) });
const S = (speaker, text, location) => ({ speaker, text, ...(location ? { location } : {}) });
const TOWER = 'scene_outside_tower_enemy.webp', TOWER2 = 'scene_outside_tower.webp',
      BASE = 'scene_base.webp', BENCH = 'scene_workbench.webp', ROAD = 'scene_outside_road.webp',
      NOISE = 'scene_outside_noise.webp', DRAGON = 'scene_remnant_01_battle.webp', RIP = 'scene_remnant_01_rip.webp';

window.ZERAPHIA_CHAPTER = {
  chapter: 1,
  title: '白の戦線',
  startMap: '白の戦線',
  respawn: { map: '拠点', from: '白の戦線', message: '拠点で目を覚ました……' },
  scene: TOWER,
  portraits: { 'エリ': 'images/chara_01_cut.webp', 'ジグ': 'images/chara_05_cut.webp' },
  items: {
    vial:    { name: '硝子の小瓶', desc: 'レオナクロスにもらった小瓶。完全に消える前のレムナントの灰を閉じ込められる。' },
    ashvial: { name: '灰の入った小瓶', desc: '倒したレムナントの灰を閉じ込めた。ミモザに渡す。' },
    crystal: { name: '淡く光る結晶', desc: '白い竜の灰の中で光っていた結晶。触れると、あたたかい。' },
  },

  quests: [
    { id: 'q_b1',    type: 'battle', stage: 'shooting_ch01_01', npc: 'aura', map: '白の戦線', text: 'アウラと一緒にレムナントを迎え撃つ' },
    { id: 'q_home',  type: 'gate', to: '拠点', map: '白の戦線', text: '拠点に戻る' },
    { id: 'q_leona', type: 'talk', npc: 'leona',  map: '拠点', text: '奥の作業台へ行く' },
    { id: 'q_mimo',  type: 'talk', npc: 'mimosa', map: '拠点', text: 'ミモザに話しかける' },
    { id: 'q_b2',    type: 'battle', stage: 'shooting_ch01_02', npc: 'zig', map: '拠点', text: 'ジグと一緒にレムナントを迎え撃つ' },
    { id: 'q_vial',  type: 'item', item: 'vial', npc: 'mimosa', map: '拠点', text: 'ミモザの頼みを聞く' },
    { id: 'q_out',   type: 'gate', to: '外の道', map: '拠点', text: '外の道へ向かう' },
    { id: 'q_b3',    type: 'battle', stage: 'shooting_ch01_03', event: 'road_battle', map: '外の道', text: '道の先へ進む' },
    { id: 'q_b4',    type: 'battle', stage: 'shooting_ch01_04', npc: 'zig', map: '外の道', text: '白い竜を退ける' },
    { id: 'q_cry',   type: 'item', item: 'crystal', event: 'crystal', map: '外の道', text: '光るものを調べる' },
    // CH02 へのつなぎ：拠点に戻ってミモザに結晶を見せると、CHAPTER 02 が始まる
    { id: 'q_back',  type: 'gate', to: '拠点', map: '外の道', text: '拠点に戻る' },
    { id: 'q_show',  type: 'talk', npc: 'mimosa', map: '拠点', text: 'ミモザに結晶を見せる' },
    { type: 'end', text: 'CHAPTER 02 へ' },
  ],

  maps: {
    // ================================================================
    //  ① 白の戦線（shooting_ch01_01）
    // ================================================================
    '白の戦線': {
      place: '白の戦線', scene: TOWER,
      size: [2000, 2300], horizonY: 700, walk: { top: 860, bottom: 2150 },
      theme: { floor: 'images/floor_ash.webp', horizon: 'images/horizon_ash.webp' },
      castle: { x: 1350, w: 300, img: 'images/far_tower.webp' },
      start: [1025, 1825],
      npcs: [
        { id: 'aura', name: 'アウラ', x: 1125, y: 1825, dir: 'left', sprite: 'images/chara_03_down_idle.webp',
          talks: [
            { when: { notFlag: 'battle:shooting_ch01_01' },
              talk: [ S('アウラ', 'エリ、くるよ！'), S('エリ', 'う、うん！') ],
              do: [
                { battle: 'shooting_ch01_01', name: 'レムナント', party: false },
                { talk: [
                  S('アウラ', 'やるぅ～！やっぱりエリはセンスあるよ！'),
                  S('エリ', 'はぁ……はぁ…できた…', TOWER2),
                  S('アウラ', 'よし！片付いたし、いったん戻ろ。\nお腹すいた〜。', TOWER2),
                  S('エリ', 'アウラはいつもそれだね。', TOWER2),
                  S('アウラ', 'だって戦うとお腹すくんだもん。\n…ほら、行こ。', TOWER2),
                ] },
                { face: 'player', dir: 'down' }, { wait: 400 },
                { talk: [ N('エリが振り返る。\n白い地平線の向こうには、何も見えなくなっていた。', TOWER2) ] },
                { face: 'player', dir: 'up' },
              ] },
            { talk: [ S('アウラ', 'お腹すいた〜。\n拠点に戻ろ、エリ！', TOWER2) ] },
          ] },
      ],
      events: [
        { id: 'opening', trigger: 'auto', do: [
          { fade: 'out', ms: 10 }, { wait: 300 }, { fade: 'in', ms: 1200 },
          { talk: [ N('灰の舞う白い空。崩れた塔の影。') ] },
          { emote: 'aura', mark: '!' }, { face: 'aura', dir: 'player' },
          { talk: [ S('アウラ', 'エリ、後ろ！'), S('エリ', '…っ！') ] },
          { face: 'player', dir: 'down' }, { shake: 400, power: 5 },
          { talk: [ N('目玉のついた無機質な物体が後ろから近づいてくる。'),
                    S('アウラ', 'とにかく距離をとって、避けて！\n当たんなきゃ平気だから！') ] },
        ] },
      ],
      objects: [
        { type: 'chapel_gate', x: 1025, y: 960, gate: '拠点', gateLabel: '拠点の入口' },
        { type: 'tower_base', x: 300, y: 1150 },
        { type: 'rubble_pile', x: 1600, y: 1150 },
        { type: 'dead_tree', x: 500, y: 1550 },
        { type: 'dead_tree', x: 1600, y: 1650, flip: true },
        { type: 'fallen_pillar', x: 450, y: 2000 },
        { type: 'rubble_pile', x: 1600, y: 2100, flip: true },
      ],
      blocks: [], opens: [],
    },

    // ================================================================
    //  ② 拠点（shooting_ch01_02 ／ shooting_ch01_03 の前半）
    // ================================================================
    '拠点': {
      place: '拠点', scene: BASE,
      size: [2000, 2300], horizonY: 700, walk: { top: 860, bottom: 2150 },
      theme: { floor: 'images/floor_chapel.webp', horizon: 'images/horizon_chapel.webp' },
      start: [475, 1075],
      npcs: [
        { id: 'aura', name: 'アウラ', x: 575, y: 1075, hidden: true, sprite: 'images/chara_03_down_idle.webp',
          talks: [
            { when: { questBefore: 'q_b2' }, talk: [ S('アウラ', 'ジグちゃんのご飯、楽しみ〜！') ] },
            { when: { questBefore: 'q_out' }, talk: [ S('アウラ', 'ミモザ、何か頼みたいことがあるみたい。') ] },
            { talk: [ S('アウラ', 'よし！ちゃちゃっと行ってこよ！') ] },
          ] },
        { id: 'zig', name: 'ジグ', x: 1125, y: 1675, dir: 'left', sprite: 'images/chara_05_down_idle.webp',
          talks: [
            { when: { questIs: 'q_b2' },
              talk: [ S('ジグ', 'チッ、飯も食わせてくれねえのかよ。\n行くぞ。') ],
              do: [
                { battle: 'shooting_ch01_02', name: 'レムナント', party: false },
                { talk: [
                  S('ジグ', '……ったく。次から次へと…\nエリ、前より動きよくなったな。'),
                  S('エリ', 'そ、そう？\nアウラが色々教えてくれてるから…'),
                  S('ジグ', '…まあ、無理はしすぎるなよ。\n今日は戻って休もう。'),
                ] },
                { fade: 'out', ms: 900 }, { wait: 700 }, { fade: 'in', ms: 900 },
              ] },
            { when: { questBefore: 'q_b2' }, talk: [ S('ジグ', '…飯、作ってある。手ぇ洗ってきな。') ] },
            { talk: [ S('ジグ', 'オレも行く。\n…トレーニングがてらだ。') ] },
          ] },
        { id: 'leona', name: 'レオナクロス', x: 425, y: 1475, sprite: 'images/chara_39_down_idle.webp',
          talks: [
            { when: { questIs: 'q_leona' },
              talk: [
                N('奥の作業台。\nミモザが天球儀を覗き込み、レオナクロスが工具を広げている。'),
                S('レオナクロス', 'おかえり諸君！\nボクは今超イカツイ兵器を作成中だ！\n集中してるから邪魔しないでくれよ！'),
                S('エリ', 'う、うん…'),
                S('レオナクロス', '対レムナント用超絶破壊爆滅熱烈光速波動…'),
                S('エリ', 'が、がんばってね…'),
              ] },
            { talk: [ S('レオナクロス', '対レムナント用超絶破壊爆滅熱烈光速波動…') ] },
          ] },
        { id: 'mimosa', name: 'ミモザ', x: 725, y: 1475, sprite: 'images/chara_28_down_idle.webp',
          talks: [
            { when: { questIs: 'q_mimo' },
              talk: [
                S('ミモザ', '…'),
                S('アウラ', 'ミモザ、また考えごと？'),
                S('ミモザ', 'ええ。少し、気になることがあって。'),
              ],
              do: [
                { emote: 'arno', mark: '!' },
                { talk: [ N('そのとき、見張り台のアルノが手を挙げる。\n拠点の外に、レムナントの影。') ] },
                { emote: 'zig', mark: '!' },
              ] },
            { when: { questIs: 'q_vial' },
              talk: [
                S('ミモザ', 'エリ、アウラ。\n少し頼みたいことがあるの。', BENCH),
                S('アウラ', 'なになに？', BENCH),
                S('ミモザ', 'レムナントが消えて灰に変わるとき、灰の中に小さな結晶が混ざっていることがあるの。\nこれを調べたい。できるだけ新しい残骸を、持ち帰ってきてほしい。', BENCH),
                S('エリ', '残骸って……持って帰れるの？', BENCH),
                S('レオナクロス', 'これに入れて。\n完全に消える前なら、閉じ込められる。', BENCH),
                N('レオナクロスが、硝子の小瓶をいくつか手渡す。', BENCH),
              ],
              do: [
                { give: 'vial', count: 3 },
                { talk: [
                  S('アウラ', 'よし！ちゃちゃっと行ってくる！', BENCH),
                  S('ジグ', 'オレも行く。', BENCH),
                  S('アウラ', 'あ、心配してくれてるんだ。', BENCH),
                  S('ジグ', '違う、トレーニングがてらだ。', BENCH),
                ] },
              ] },
            { when: { questIs: 'q_show' }, talk: [],
              do: [ { nextChapter: 2, title: '燈火' } ] },
            { when: { questBefore: 'q_mimo' }, talk: [ S('ミモザ', '…') ] },
            { talk: [ S('ミモザ', 'できるだけ新しい残骸を、お願いね。') ] },
          ] },
        { id: 'arno', name: 'アルノ', x: 1575, y: 1475, sprite: 'images/chara_20_down_idle.webp',
          talks: [ { talk: [ S('アルノ', '…') ] } ] },
      ],
      events: [
        { id: 'base_in', trigger: 'auto', do: [
          { show: 'aura', at: [10, 21], dir: 'down' },
          { talk: [ N('崩れた聖堂を補強した拠点。焚き火の煙。') ] },
          { emote: 'zig', mark: '…' }, { face: 'zig', dir: 'player' },
          { talk: [
            S('ジグ', '遅かったな。レムナントか？'),
            S('アウラ', 'あいつら、しつこくて困っちゃうよ！'),
            N('レムナント。\n人に襲い掛かる無機質な物体を、彼らはそう呼んでいる。'),
            S('ジグ', '本当に、どこから湧いてきてんだか…'),
            S('アウラ', 'でも、私たちなら楽勝だけど！ハハ。'),
            S('ジグ', '…飯、作ってある。手ぇ洗ってきな。'),
            S('アウラ', 'さすがジグちゃんは気が利くねぇ～！'),
          ] },
        ] },
      ],
      objects: [
        { type: 'arch_small', x: 450, y: 1000, gate: '白の戦線', gateLabel: '白の戦線へ' },
        { type: 'chapel_gate', x: 1350, y: 960, gate: '外の道', gateLabel: '外の道へ' },
        { type: 'workbench', x: 575, y: 1350 },
        { type: 'watchtower', x: 1575, y: 1350 },
        { type: 'campfire', x: 975, y: 1650 },
        { type: 'braced_pillar', x: 175, y: 1700 },
        { type: 'braced_pillar', x: 1850, y: 1800, flip: true },
        { type: 'cargo_pile', x: 1500, y: 2050 },
        { type: 'braced_pillar', x: 300, y: 2150, flip: true },
      ],
      blocks: [], opens: [],
    },

    // ================================================================
    //  ③ 外の道（shooting_ch01_03 後半 ／ shooting_ch01_04）
    // ================================================================
    '外の道': {
      place: '外の道', scene: ROAD,
      size: [2000, 2300], horizonY: 700, walk: { top: 860, bottom: 2150 },
      theme: { floor: 'images/floor_water.webp', horizon: 'images/horizon_water.webp' },
      castle: { x: 1000, w: 1100, img: 'images/far_town.webp' },
      start: [1025, 1125],
      npcs: [
        { id: 'aura', name: 'アウラ', x: 925, y: 1125, dir: 'down', sprite: 'images/chara_03_down_idle.webp',
          talks: [
            { when: { questBefore: 'q_b4' }, talk: [ S('アウラ', 'ここ、前はどんな場所だったんだろう。') ] },
            { when: { questIs: 'q_b4' }, talk: [ S('アウラ', 'うそ…退路まで塞がれてる…', DRAGON) ] },
            { talk: [ S('アウラ', '早く戻って、ミモザに見せよう！') ] },
          ] },
        { id: 'zig', name: 'ジグ', x: 1125, y: 1125, dir: 'down', sprite: 'images/chara_05_down_idle.webp',
          talks: [
            { when: { questIs: 'q_b4' },
              talk: [
                S('ジグ', 'クソ…やるしかねえ…。\nアウラは周りの小さい目玉を頼む。\nオレとエリで、デカいのを叩く。', DRAGON),
                S('アウラ', 'わ、わかった！', DRAGON),
              ],
              do: [
                { battle: 'shooting_ch01_04', name: '白い竜', party: false },
                { show: 'arno', at: [23, 33], dir: 'left' },
                { talk: [
                  N('アルノの止むことのない斬撃が、その巨体に襲い掛かる。', RIP),
                  N('敵の身体がぐらりと傾き、\n轟音とともに崩れ落ちる。\nやがて輪郭は灰となり、白い風の中へ消えていった。', RIP),
                  S('エリ', 'はぁ…はぁ…', RIP),
                  S('アウラ', '勝った…の…？', RIP),
                  S('ジグ', 'ギリ…ギリな…', RIP),
                ] },
                { face: 'player', dir: 'arno' }, { face: 'arno', dir: 'player' },
                { talk: [ S('エリ', 'アルノ、ありがとう。'), S('アルノ', '…') ] },
              ] },
            { when: { questBefore: 'q_b4' }, talk: [ S('ジグ', '……静かすぎる。気を抜くなよ。') ] },
            { talk: [ S('ジグ', '……戻るぞ。長居は無用だ。') ] },
          ] },
        { id: 'arno', name: 'アルノ', x: 1075, y: 1675, hidden: true, sprite: 'images/chara_20_down_idle.webp',
          talks: [ { talk: [ S('アルノ', '…') ] } ] },
      ],
      events: [
        { id: 'road_in', trigger: 'auto', do: [
          { talk: [
            N('浅い水に沈んだ瓦礫。\n外は果てしない白が広がる。'),
            S('エリ', '……静かだね。'),
            S('アウラ', 'ここ、前はどんな場所だったんだろう。'),
            S('エリ', '前？'),
            S('アウラ', '壊れる前。誰かが住んでたのかなって。'),
            S('エリ', '壊れる前…'),
          ] },
        ] },
        // 道の途中を横切ると戦闘（負けたらもう一度踏めばやり直し）
        { id: 'road_battle', at: [14, 30], size: [13, 1], do: [
          { emote: 'zig', mark: '!' },
          { talk: [ S('ジグ', '来るぞ、構えろ。') ] },
          { battle: 'shooting_ch01_03', name: 'レムナント', party: false },
          // 戦闘から戻ったら、3人並んだ位置にそろえる（この先の会話・白い竜戦はこの場所で）
          { warp: { map: '外の道', at: [20, 30], dir: 'down' } },
          { show: 'aura', at: [18, 30], dir: 'down' }, { show: 'zig', at: [22, 30], dir: 'down' },
          { talk: [ N('倒れたレムナントが崩れる。\nエリが小瓶をかざすと、灰の一部が瓶の中に吸い込まれる。') ] },
          { take: 'vial' }, { give: 'ashvial' },
          { talk: [
            S('エリ', '入った……！'),
            S('アウラ', 'やったね！これでミモザも喜ぶよ。'),
            S('エリ', 'よし、戻…っ…？！'),
          ] },
          { shake: 1400, power: 10 },
          { talk: [
            N('遠くで、地響きが鳴る。\n白い霧の向こうで、何か大きなものが動く。'),
            S('ジグ', 'ん？地震か…？'),
            S('アウラ', '雲が…裂けていく…', NOISE),
            S('エリ', 'な、なにあれ…', NOISE),
            N('雲が裂け、その隙間から巨大な身体のドラゴンが顔を出す。', DRAGON),
            S('ジグ', 'おいおい…\n冗談だろ…？', DRAGON),
            N('エリ、ジグ、アウラは目の前に聳える巨躯を見上げていた。', DRAGON),
            S('アウラ', '……なに、あれ…竜？', DRAGON),
            S('エリ', 'なんか…すっごく敵意を感じる…', DRAGON),
            S('ジグ', 'あれと正面からやり合うのは危険だ…\n逃げるぞ。', DRAGON),
          ] },
          { face: 'player', dir: 'up' }, { shake: 500, power: 6 },
          { talk: [
            N('振り返った先にも、\n無数のレムナントが現れる。\n気づけば、三人は完全に囲まれていた。', DRAGON),
          ] },
        ] },
        // 白い竜の灰の中で光るもの（踏むと拾う。目的の★が出る）
        { id: 'crystal', at: [20, 33], mark: true, when: { flag: 'battle:shooting_ch01_04' }, do: [
          { talk: [
            N('消えていく灰の中、\n何かが光っていることに気が付く。'),
            S('エリ', '……これ、なに？'),
            N('エリがそっと手を伸ばす。\n指先が触れた瞬間、結晶が淡く脈打つ。'),
            N('エリは、その結晶を拾い上げる。'),
          ] },
          { give: 'crystal' },
          { talk: [
            S('エリ', 'あたたかい…'),
            S('エリ', '……持って帰ろう。\nミモザなら、何か分かるかも。'),
          ] },
        ] },
      ],
      objects: [
        { type: 'water_arch', x: 1025, y: 1000, gate: '拠点', gateLabel: '拠点へ' },
        { type: 'leaning_pillar', x: 400, y: 1300 },
        { type: 'street_lamp', x: 1600, y: 1250 },
        { type: 'water_rubble', x: 1600, y: 1750 },
        { type: 'water_rubble', x: 350, y: 1850, flip: true },
        { type: 'street_lamp', x: 500, y: 2150, flip: true },
        { type: 'leaning_pillar', x: 1650, y: 2150, flip: true },
      ],
      blocks: [], opens: [],
    },
  },
};
})();
