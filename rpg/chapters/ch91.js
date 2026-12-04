// =====================================================================
//  EVENT — 聖夜の灯街（クリスマスイベント）※マップの下書き
//  サンタクロースを探せ！ 10日間。正体は聖夜の衣装のスマイル。
//  確認：rpg/index.html?ch=91&debug=1（&day=5 で5日目として開く）
// =====================================================================
(function(){
const N = (text, location) => ({ speaker: '', text, narration: true, ...(location ? { location } : {}) });
const S = (speaker, text, location) => ({ speaker, text, ...(location ? { location } : {}) });

// 拾う物（プレゼント・落とし物）：部品と「踏んだら拾う」イベントを1組で作る
const pickups = [];
function pickup(id, type, tx, ty, item, label, when) {
  pickups.push({
    obj: { type, x: tx * 50 + 25, y: ty * 50 + 40, show: { ...(when || {}), notDone: id } },
    ev:  { id, at: [tx, ty], mark: false, when, do: [ { give: item }, { popup: label } ] },
  });
}
pickup('gift_test_1', 'gift_box',    22, 40, 'bell',  'プレゼントを見つけた！');
pickup('gift_test_2', 'gift_box',    47, 30, 'bell',  'プレゼントを見つけた！');
pickup('gift_test_3', 'gift_box',    12, 53, 'bell',  'プレゼントを見つけた！');
pickup('clue_hat',    'santa_hat',   34, 23, 'hat',   'サンタの帽子……？');
pickup('clue_bells',  'santa_bells', 10, 38, 'bells', '金色の鈴……？');

window.ZERAPHIA_CHAPTER = {
  chapter: 91,
  title: '聖夜の灯街',
  storyLabel: 'EVENT',
  eventStart: '2026-12-16',
  startMap: '灯街',
  scene: 'scene_base.webp',
  portraits: { 'エリ': 'images/chara_01_cut.webp' },
  items: {
    bell:  { name: 'ベル', desc: '街で見つけたプレゼントの中身。交換所で使える。' },
    hat:   { name: '赤い帽子', desc: '白いふわふわの縁のとんがり帽子。サンタの落とし物？' },
    bells: { name: '金色の鈴', desc: '赤いリボンに金の鈴が2つ。サンタの落とし物？' },
  },
  quests: [ { type: 'end', text: 'サンタクロースを探せ！（下書き）' } ],
  maps: {
    '灯街': {
      place: '聖夜の灯街', scene: 'scene_base.webp',
      size: [2800, 3000], horizonY: 700, walk: { top: 860, bottom: 2860 },
      theme: { floor: 'images/floor_snow.webp', horizon: 'images/horizon_snow.webp' },
      castle: { x: 1400, w: 1300, img: 'images/far_cathedral.webp' },
      start: [1425, 2675],
      npcs: [
        { id: 'smile', name: 'スマイル', x: 1575, y: 2675, sprite: 'images/chara_56x_down_idle.webp',
          talks: [ { talk: [ S('スマイル', 'メリークリスマス♪（下書き）') ] } ] },
      ],
      events: pickups.map(p => p.ev),
      objects: [
        // 奥：時計塔（最終日に開く）
        { type: 'clock_gate', x: 1400, y: 975 },
        // 中央：広場
        { type: 'xmas_tree', x: 1400, y: 1900 },
        { type: 'xmas_fountain', x: 1400, y: 2420 },
        { type: 'snow_drift', x: 900, y: 1300 },
        { type: 'santa_steps', x: 1850, y: 1180 },
        // 左：屋台通り
        { type: 'xmas_stall', x: 420, y: 1200 },
        { type: 'xmas_stall', x: 420, y: 1700, flip: true },
        { type: 'xmas_lamp', x: 780, y: 1050 },
        { type: 'xmas_lamp', x: 780, y: 1550 },
        { type: 'xmas_lamp', x: 780, y: 2050 },
        { type: 'xmas_lamp', x: 780, y: 2550 },
        { type: 'gift_pile', x: 420, y: 2600, flip: true },
        { type: 'snow_bench', x: 380, y: 2200 },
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
