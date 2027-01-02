// ZERAPHIA build2467 — 世界進捗（PLAYER PROFILE）
// 必須コンテンツの進み具合を 0〜100% にまとめる。
//
// ・対象は下の CONTENTS だけ。新コンテンツが出たら1件足す（全体の量が増えるので、全員の％はその分下がる）。
//   階層・ボス・章が増えた時は、その行の数字（floors / bosses / chapters など）を増やす。
// ・％ ＝ Σ(各コンテンツの達成率 × weight) ÷ Σ(weight)。小数第1位まで（切り捨て。全部終わった時だけ100%）。
// ・一度達成した分は減らさない。残響の塔（毎週）・記憶決戦（毎月）はリセットされるため、過去最高を記録しておく。
//   記録のキー名に "progress" を含めているので、既存のクラウド保存（player_progress）に自動で入る。
// ・対象外：デイリー・レイド・スコアアタック・双星律（終わりがない周回・競争）、期間限定イベント、ミニゲーム。
(function(){
  'use strict';

  const CONTENTS = Object.freeze([
    { id:'story',   name:'STORY',              weight:3, kind:'stages', stages:storyStages(9, 4) },   // CHAPTER 01〜09 × 4ステージ
    { id:'special', name:'特別巡行',           weight:1, kind:'stages',
      stages:['shooting_special_deinova',
              'shooting_event_verdant_advanced', 'shooting_event_verdant_super',
              'shooting_event_rhythm_advanced', 'shooting_event_rhythm_test', 'shooting_event_rhythm_ultra'],
      pieces:['noah', 'inori'] },                                                                      // 欠片9つ（1周目の完成）で1ステージ分
    { id:'tower',   name:'残響の塔',           weight:1, kind:'number', key:'tower',   max:20 },
    { id:'despair', name:'残響の塔（絶望）',   weight:1, kind:'number', key:'despair', max:20 },
    { id:'phase',   name:'位相回遊',           weight:1, kind:'number', key:'phase',   max:300 },     // 初回突破報酬の最後（300F）まで
    { id:'memory',  name:'記憶決戦',           weight:1, kind:'bosses', bosses:[1, 3, 4, 5, 6, 7] },  // memory_battle.js の表示中のボス（内部no）
    { id:'shinju',  name:'神聖樹',             weight:1, kind:'number', key:'shinju',  max:456 }      // shinju.js の COMPLETE_EXP（Lv5）
  ]);
  const PIECE_MAX = 9;
  const RECORD_KEY = 'zeraphia_world_progress_v1';
  const RPC_TIMEOUT_MS = 8000;

  function storyStages(chapters, perChapter){
    const list = [];
    for (let c = 1; c <= chapters; c++) for (let s = 1; s <= perChapter; s++)
      list.push('shooting_ch' + String(c).padStart(2, '0') + '_' + String(s).padStart(2, '0'));
    return list;
  }
  function readJson(key){ try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; } }
  function userId(){ try { return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); } catch (_) { return ''; } }
  function int(v){ const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(0, n) : 0; }

  // ---------- 記録（過去最高） ----------
  function loadRecord(uid){
    const raw = readJson(RECORD_KEY + ':' + uid) || {};
    return {
      stages: new Set(Array.isArray(raw.stages) ? raw.stages.map(String) : []),
      bosses: new Set(Array.isArray(raw.bosses) ? raw.bosses.map(Number) : []),
      num: Object.assign({}, raw.num && typeof raw.num === 'object' ? raw.num : {})
    };
  }
  function saveRecord(uid, rec){
    const key = RECORD_KEY + ':' + uid;
    const num = {};
    Object.keys(rec.num).sort().forEach(k => { num[k] = int(rec.num[k]); });
    const text = JSON.stringify({ stages:Array.from(rec.stages).sort(), bosses:Array.from(rec.bosses).sort((a, b) => a - b), num });
    try {
      if (localStorage.getItem(key) === text) return;
      localStorage.setItem(key, text);
    } catch (_) { return; }
    try { if (typeof window.scheduleCloudSave === 'function') window.scheduleCloudSave(); } catch (_) {}
  }
  function raise(rec, key, value){ rec.num[key] = Math.max(int(rec.num[key]), int(value)); }

  // ---------- 端末にある記録 ----------
  function collectLocal(rec, uid){
    const story = readJson('zeraphia_story_stage_clears_v1') || {};
    Object.keys(story).forEach(id => { if (story[id]) rec.stages.add(id); });
    const cleared = readJson('zeraphia_shooting_cleared_v1:' + uid);
    if (Array.isArray(cleared)) cleared.forEach(id => rec.stages.add(String(id)));
    // 前回クリア編成：週・月のリセット後も、勝ったステージのIDが残っている
    Object.keys(readJson('zeraphia_shooting_last_clear_party_v1:' + uid) || {}).forEach(id => {
      let m;
      if ((m = id.match(/^shooting_tower_(\d+)$/))) raise(rec, 'tower', m[1]);
      else if ((m = id.match(/^shooting_despair_tower_(\d+)$/))) raise(rec, 'despair', m[1]);
      else if ((m = id.match(/^shooting_memory_(\d+)$/))) rec.bosses.add(Number(m[1]));
      else rec.stages.add(id.split(':')[0]); // build2642: 星降ル夜は「ステージ:星座」で残る
    });
    try {
      const po = window.PhaseOdyssey;
      if (po && !(typeof po.isTest === 'function' && po.isTest())) raise(rec, 'phase', po.getState().best_floor);
    } catch (_) {}
  }

  // ---------- サーバーの記録 ----------
  async function rpc(name, args){
    const sb = window.zsSupabase;
    if (!sb || typeof sb.rpc !== 'function') throw new Error('Supabase unavailable');
    let timer;
    try {
      const res = await Promise.race([
        sb.rpc(name, args),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), RPC_TIMEOUT_MS); })
      ]);
      if (res && res.error) throw res.error;
      const data = res ? res.data : null;
      return typeof data === 'string' ? JSON.parse(data) : data;
    } finally { clearTimeout(timer); }
  }
  function towerFloor(data){
    return Math.max(0, int(data && data.highestCleared), ...((data && Array.isArray(data.clearedFloors)) ? data.clearedFloors.map(int) : []));
  }
  function pieceCount(data){
    if (!data || data.ok !== true) return 0;
    return int(data.lap) > 1 ? PIECE_MAX : Math.min(PIECE_MAX, int(data.piece_count));
  }
  // 1つ失敗しても他は反映する（失敗した分は、これまでの記録のまま）
  async function collectServer(rec, uid){
    const jobs = {
      stages: async () => {
        (await rpc('get_my_cleared_shooting_stages') || []).forEach(row => {
          const id = typeof row === 'string' ? row : (row && row.stage_id);
          if (id) rec.stages.add(String(id));
        });
      },
      tower: async () => raise(rec, 'tower', towerFloor(await rpc('get_resonance_tower_state'))),
      despair: async () => raise(rec, 'despair', towerFloor(await rpc('get_despair_tower_state'))),
      memory: async () => {
        const ranks = await rpc('get_memory_battle_ranks', { p_user_id:uid }) || {};
        Object.keys(ranks).forEach(no => { if (ranks[no] && Number(no) > 0) rec.bosses.add(Number(no)); });
      },
      noah: async () => raise(rec, 'noah', pieceCount(await rpc('get_noah_progress_secure'))),
      inori: async () => raise(rec, 'inori', pieceCount(await rpc('get_inori_progress_secure'))),
      shinju: async () => {
        const data = await rpc('get_shinju_state_secure');
        if (data && data.ok !== false) raise(rec, 'shinju', (data.state || data).exp);
      },
      titles: async () => {
        // 称号「絶望を超えし者」＝絶望20Fを踏破したことがある
        const t = window.ZeraphiaTitles;
        if (!t || typeof t.loadMine !== 'function') return;
        await t.loadMine();
        if (t.isOwned('despair_conqueror')) raise(rec, 'despair', 20);
      }
    };
    await Promise.all(Object.keys(jobs).map(k => jobs[k]().catch(err => console.warn('[world progress] ' + k, err && (err.message || err)))));
  }

  // ---------- 計算 ----------
  function rateOf(def, rec){
    let done = 0, total = 0;
    if (def.kind === 'stages') {
      done = def.stages.filter(id => rec.stages.has(id)).length;
      total = def.stages.length;
      (def.pieces || []).forEach(key => { total += 1; done += Math.min(PIECE_MAX, int(rec.num[key])) / PIECE_MAX; });
    } else if (def.kind === 'bosses') {
      done = def.bosses.filter(no => rec.bosses.has(no)).length;
      total = def.bosses.length;
    } else {
      done = Math.min(def.max, int(rec.num[def.key]));
      total = def.max;
    }
    return { id:def.id, name:def.name, weight:def.weight, done, total, rate:total ? done / total : 0 };
  }
  function calculate(rec){
    // 絶望は、通常の塔を20Fまで制覇した人だけが挑戦できる
    if (int(rec.num.despair) > 0) raise(rec, 'tower', 20);
    const contents = CONTENTS.map(def => rateOf(def, rec));
    const weights = contents.reduce((n, c) => n + c.weight, 0);
    const sum = contents.reduce((n, c) => n + c.rate * c.weight, 0);
    const complete = contents.every(c => c.done >= c.total);
    const percent = complete ? 100 : Math.min(99.9, Math.floor(sum / weights * 1000 + 1e-6) / 10);
    return { percent, contents };
  }

  let running = null;
  // extra.bestFloor：プロフィールのRPCが返す、サーバー側の位相回遊の最高到達
  async function refresh(extra){
    const uid = userId();
    if (!uid) return null;
    if (!running || running.uid !== uid) {
      const job = { uid };
      job.promise = (async () => {
        const rec = loadRecord(uid);
        collectLocal(rec, uid);
        await collectServer(rec, uid);
        return rec;
      })().finally(() => { if (running === job) running = null; });
      running = job;
    }
    const rec = await running.promise;
    if (userId() !== uid) return null; // 読み込み中にアカウントが変わった
    raise(rec, 'phase', extra && extra.bestFloor);
    const result = calculate(rec);
    saveRecord(uid, rec);
    return result;
  }

  // 内訳の確認：コンソールで await ZeraphiaWorldProgress.refresh()
  window.ZeraphiaWorldProgress = Object.freeze({ CONTENTS, refresh });
})();
