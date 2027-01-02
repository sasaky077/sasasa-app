// ZERAPHIA build1643 — 位相回遊 / PHASE ODYSSEY
// 3人固定・無限階層・階層クリアごとの3択強化で進むエンドレス連覇型ローグライト。
//
// ・run状態はこのモジュールだけが所有する（通常編成・通常育成・他コンテンツの保存には触れない）。
// ・保存はユーザーID別のlocalStorage。キー名に "roguelite"/"progress" を含めているため、
//   既存のクラウド保存（player_progress.other_state.localStorage）へ自動的に同梱される。
//   → 新テーブル・RPCの追加は不要。保存のたびに既存の scheduleCloudSave() を呼ぶ。
// ・戦闘は既存シューティング基盤を流用。shooting_core.js からは window.PhaseOdyssey の
//   小さなAPI（固定編成 / プロフィール補正 / HP・ULT持ち越し / 被ダメ補正 / 結果確定）だけを参照する。
(function(){
  'use strict';

  const STORAGE_KEY = 'zeraphia_phase_odyssey_roguelite_progress_v1';
  const STAGE_PREFIX = 'shooting_phase_odyssey_';
  const PARTY_SIZE = 3;
  const BASE_CLEAR_HEAL_RATE = 0.20;   // 階層クリア時、最大HPの20%回復（戦闘不能も回復量で復帰）
  const RUN_ACTIVE = Object.freeze(['ready', 'battle', 'suspended', 'select']);

  // ------------------------------------------------------------
  // 強化（ビルド）定義。効果はrun内のみ。通常コンテンツへ持ち込まない。
  // 1つの強化 = { t:種類, v:効果量(%), q:レア度1〜3, c:条件 }。
  // 同じ種類でも「条件（属性・ショット種）」と「効果量（★1〜★3の揺らぎ）」が毎回変わる。
  // 条件は編成に合いやすいよう寄せて抽選するが、外れる（対象なし）こともある。
  // ------------------------------------------------------------
  const ICON = Object.freeze({
    attack: 'images/phase_odyssey_icon_attack.webp',
    defense: 'images/phase_odyssey_icon_barrier.webp',
    support: 'images/phase_odyssey_icon_ult.webp'
  });
  const CATEGORY_LABEL = Object.freeze({ attack:'攻撃', defense:'防御', support:'補助' });
  const ELEMENTS = Object.freeze(['fire', 'aqua', 'wood', 'light', 'dark']);
  const ELEMENT_LABEL = Object.freeze({ fire:'火', aqua:'水', wood:'木', light:'光', dark:'闇', neutral:'無' });
  // ショット種グループ（キャラの shotType をまとめたもの）
  const SHOT_GROUPS = Object.freeze({
    PARALLEL: Object.freeze(['parallel', 'piercing']),
    SPREAD:   Object.freeze(['spread', 'shotgun']),
    LASER:    Object.freeze(['laser', 'lightning']),
    HOMING:   Object.freeze(['homing', 'orbit']),
    CHARGE:   Object.freeze(['charge', 'bomb', 'cluster']),
    SPECIAL:  Object.freeze(['strike', 'trap', 'conjure'])
  });
  const SHOT_GROUP_KEYS = Object.freeze(Object.keys(SHOT_GROUPS));
  const SHOT_ALIAS = Object.freeze({ orbit_forward:'orbit', charge_release:'charge', precision:'shotgun', splash:'bomb',
    melee_slash:'strike', wolf_j_homing:'homing', rose_seed_splash:'spread', noah_hybrid:'laser' });
  const shotLabel = c => (Array.isArray(c) ? c : []).join('・');
  const TIER = Object.freeze([
    null,
    { label:'★1', name:'通常', q:[0, 0.40] },
    { label:'★2', name:'上質', q:[0.40, 0.75] },
    { label:'★3', name:'極上', q:[0.75, 1] }
  ]);
  const TEMPLATES = Object.freeze({
    atk:          { cat:'attack',  w:8, max:6, range:[6, 14],  name:()=>'攻撃力上昇',
                    desc:v=>`味方全員のATKが${v}%上昇する。`, short:v=>`ATK +${v}%` },
    atk_element:  { cat:'attack',  w:9, max:8, range:[12, 28], cond:'element', name:c=>`${ELEMENT_LABEL[c]}属性強化`,
                    desc:(v,c)=>`${ELEMENT_LABEL[c]}属性の味方のATKが${v}%上昇する。`, short:(v,c)=>`${ELEMENT_LABEL[c]}属性ATK +${v}%` },
    shot_type:    { cat:'attack',  w:9, max:8, range:[14, 32], cond:'shot', name:c=>`${shotLabel(c)}強化`,
                    desc:(v,c)=>`ショット種 ${shotLabel(c)} の味方の通常ショット威力が${v}%上昇する。`, short:(v,c)=>`${shotLabel(c)} +${v}%` },
    clear_ult:    { cat:'attack',  w:4, max:4, range:[10, 30], name:()=>'凱旋の昂揚',
                    desc:v=>`階層クリア時、全員のULTゲージが${v}%増加する。`, short:v=>`クリア時ULT +${v}%` },
    max_hp:       { cat:'defense', w:8, max:6, range:[6, 15],  name:()=>'最大HP上昇',
                    desc:v=>`味方全員の最大HPが${v}%上昇する。`, short:v=>`最大HP +${v}%` },
    damage_cut:   { cat:'defense', w:7, max:6, range:[4, 10],  name:()=>'被ダメージ軽減',
                    desc:v=>`受けるダメージを${v}%軽減する（合計最大40%）。`, short:v=>`被ダメ -${v}%` },
    barrier:      { cat:'defense', w:6, max:5, range:[6, 14],  name:()=>'被弾時バリア',
                    desc:v=>`被弾時、最大HP${v}%分のバリアを獲得する（再発動6秒・合計最大40%）。`, short:v=>`バリア ${v}%` },
    clear_heal:   { cat:'defense', w:6, max:5, range:[5, 15],  name:()=>'回復量増加',
                    desc:v=>`階層クリア時の回復量が最大HPの${v}%分増える。`, short:v=>`クリア回復 +${v}%` },
    heal_now:     { cat:'defense', w:4, max:99, range:[25, 50], once:true, name:()=>'癒しの泉',
                    desc:v=>`今すぐ全員のHPを最大HPの${v}%回復する（戦闘不能も復帰）。使い切り。`, short:v=>`即時回復 ${v}%` },
    move_speed:   { cat:'support', w:6, max:5, range:[3, 8],   name:()=>'移動速度上昇',
                    desc:v=>`味方全員の移動速度が${v}%上昇する（合計最大30%）。`, short:v=>`移動 +${v}%` },
    ult_gain:     { cat:'support', w:8, max:6, range:[8, 20],  name:()=>'ULT回収量上昇',
                    desc:v=>`ULTゲージの回収量が${v}%上昇する。`, short:v=>`ULT回収 +${v}%` },
    start_ult:    { cat:'support', w:6, max:5, range:[10, 25], name:()=>'開幕チャージ',
                    desc:v=>`各階層の開始時、全員のULTゲージが${v}%増加する。`, short:v=>`開始時ULT +${v}%` },
    // build1643: 属性バリア対策（編成を変えられない位相回遊で「詰み」をbuildで回避できるように）
    barrier_pierce: { cat:'attack', w:5, max:4, range:[20, 45], name:()=>'破魔の刻印',
                    desc:v=>`属性バリアに阻まれる攻撃も、与ダメージの${v}%が通るようになる（合計最大100%）。`, short:v=>`バリア貫通 ${v}%` },
    barrier_break: { cat:'attack', w:4, max:5, cond:'barrier', fixedTier:2, name:c=>`${ELEMENT_LABEL[c]}属性バリア破り`,
                    desc:(v,c)=>`${ELEMENT_LABEL[c]}属性バリアを張った敵に、どの属性の攻撃でも等倍で通るようになる。`, short:(v,c)=>`${ELEMENT_LABEL[c]}バリア破り` },
    ult_max_next: { cat:'support', w:3, max:99, once:true, fixedTier:3, name:()=>'臨界解放',
                    desc:()=>`次の階層の開始時、全員のULTゲージがMAXになる。使い切り。`, short:()=>`次の階層 ULT MAX` }
  });
  const LEGACY_BUFFS = Object.freeze({ atk_up:['atk',12], max_hp:['max_hp',12], damage_cut:['damage_cut',8], barrier:['barrier',10],
    clear_heal:['clear_heal',10], move_speed:['move_speed',6], ult_gain:['ult_gain',15], start_ult:['start_ult',15], clear_ult:['clear_ult',20] });

  // ------------------------------------------------------------
  // 保存
  // ------------------------------------------------------------
  const $ = id => document.getElementById(id);
  function userId(){
    try { return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); }
    catch (_) { return ''; }
  }
  function storageKey(){ return STORAGE_KEY + ':' + (userId() || 'guest'); }
  function toInt(v, fallback){ const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : fallback; }
  function clamp01(v){ const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; }
  function uniqIds(list){
    const out = [];
    (Array.isArray(list) ? list : []).forEach(v => {
      const id = toInt(v, 0);
      if (id > 0 && !out.includes(id)) out.push(id);
    });
    return out.slice(0, PARTY_SIZE);
  }
  function ratioMap(src, ids){
    const out = {};
    ids.forEach(id => {
      const raw = src && Object.prototype.hasOwnProperty.call(src, id) ? src[id] : src && src[String(id)];
      if (raw != null && Number.isFinite(Number(raw))) out[id] = clamp01(raw);
    });
    return out;
  }
  function blankRecord(){
    return {
      version: 1,
      user_id: userId(),
      run_status: 'idle',
      current_floor: 0,
      best_floor: 0,
      selected_members: [],
      draft_members: [],
      build_list: [],
      hp_state: {},
      ult_state: {},
      pending_choices: [],
      next_ult_max: false,
      last_result: null,
      runs_started: 0,
      run_started_at: '',
      // build1679: 階層の「お題・異常」ルールの版。0＝旧ルール（このbuild以前に始めたrun）。新しく始めたrunだけ1になる。
      variety: 0,
      last_bonus: null,
      // build1813: 位相回遊スキップ券。この階まで「踏破済み」として、強化を1階ずつ続けて選ぶ（0＝スキップ中ではない）
      skip_until: 0,
      updated_at: new Date().toISOString()
    };
  }
  function normalizeBuff(raw){
    if (typeof raw === 'string') {
      const legacy = LEGACY_BUFFS[raw];
      return legacy ? { t:legacy[0], v:legacy[1], q:2 } : null;
    }
    if (!raw || typeof raw !== 'object' || !TEMPLATES[raw.t]) return null;
    const tpl = TEMPLATES[raw.t];
    const out = { t:raw.t, v:Math.max(0, toInt(raw.v, 0)), q:Math.max(1, Math.min(3, toInt(raw.q, 1))) };
    if (raw.used) out.used = true;
    if (tpl.cond === 'element' || tpl.cond === 'barrier') {
      if (!ELEMENTS.includes(raw.c)) return null;
      out.c = raw.c;
    } else if (tpl.cond === 'shot') {
      const c = (Array.isArray(raw.c) ? raw.c : []).filter(k => SHOT_GROUP_KEYS.includes(k));
      if (!c.length) return null;
      out.c = c.slice(0, 2);
    }
    return out;
  }
  function normalize(raw){
    const base = blankRecord();
    if (!raw || typeof raw !== 'object') return base;
    const status = ['idle', 'ready', 'battle', 'suspended', 'select', 'ended'].includes(raw.run_status) ? raw.run_status : 'idle';
    const members = uniqIds(raw.selected_members);
    const rec = Object.assign(base, {
      run_status: status,
      current_floor: Math.max(0, toInt(raw.current_floor, 0)),
      best_floor: Math.max(0, toInt(raw.best_floor, 0)),
      selected_members: members,
      draft_members: uniqIds(raw.draft_members),
      build_list: (Array.isArray(raw.build_list) ? raw.build_list : []).map(normalizeBuff).filter(Boolean),
      hp_state: ratioMap(raw.hp_state, members),
      ult_state: ratioMap(raw.ult_state, members),
      pending_choices: (Array.isArray(raw.pending_choices) ? raw.pending_choices : []).map(normalizeBuff).filter(Boolean).slice(0, 3),
      next_ult_max: raw.next_ult_max === true,
      run_seed: Math.max(0, toInt(raw.run_seed, 0)),
      last_result: raw.last_result && typeof raw.last_result === 'object' ? raw.last_result : null,
      runs_started: Math.max(0, toInt(raw.runs_started, 0)),
      run_started_at: String(raw.run_started_at || ''),
      variety: Math.max(0, toInt(raw.variety, 0)),
      last_bonus: raw.last_bonus && typeof raw.last_bonus === 'object' ? raw.last_bonus : null,
      skip_until: Math.max(0, toInt(raw.skip_until, 0)),
      updated_at: String(raw.updated_at || base.updated_at)
    });
    // 壊れたrunは安全側（未開始）へ戻す。最高記録は維持する。
    if (RUN_ACTIVE.includes(rec.run_status) && (members.length !== PARTY_SIZE || rec.current_floor < 1)) {
      rec.run_status = 'idle';
      rec.current_floor = 0;
    }
    if (RUN_ACTIVE.includes(rec.run_status) && !rec.run_seed) rec.run_seed = 1 + Math.floor(Math.random() * 2147483646);
    if (!RUN_ACTIVE.includes(rec.run_status) || rec.skip_until < rec.current_floor) rec.skip_until = 0;
    if (rec.run_status === 'select' && !rec.pending_choices.length) rec.pending_choices = rollChoices(rec);
    return rec;
  }
  // build2118: developer sandbox only; never serialize or sync this record.
  let testSession = null, testRecord = null;
  let lastTestFloor=100, lastTestPreset='standard';
  const testFloors = [100,150,200,250,300];
  const testPresets = {
    none: {label:'強化なし', n:0, q:1},
    low: {label:'弱め', n:3, q:1},
    standard: {label:'標準', n:5, q:2},
    high: {label:'強め', n:6, q:3}
  };
  function testAllowed(){ return !!window.SasaphiaAdmin?.isEnabled?.() && !!userId(); }
  function isTest(){ return !!testSession; }
  function testStrengthLabel(){ return testSession ? testPresets[testSession.preset].label : ''; }
  function buildTestBuffs(rec, preset){
    const {n,q} = testPresets[preset];
    if (!n) return [];
    const result=[];
    const add=(t,count,v,c)=>{
      for(let i=0;i<Math.min(count,TEMPLATES[t].max);i++) result.push(Object.assign({t,q,v},c==null?{}:{c}));
    };
    const ix=q-1;
    const elements=[...new Set(rec.selected_members.map(id=>primaryElement(getChar(id))).filter(e=>ELEMENTS.includes(e)))];
    const groups=[...new Set(rec.selected_members.map(id=>shotGroupOf(getChar(id))))];
    add('atk',n,[9,12,14][ix]);
    add('max_hp',n,[10,13,15][ix]);
    add('ult_gain',n,[12,17,20][ix]);
    add('damage_cut',n,[6,8,10][ix]);
    add('barrier',n,[8,12,14][ix]);
    add('move_speed',Math.min(n,5),[5,7,8][ix]);
    add('start_ult',Math.min(n,5),[12,20,25][ix]);
    add('clear_ult',Math.min(n,4),[15,24,30][ix]);
    add('clear_heal',Math.min(n,5),[8,12,15][ix]);
    add('barrier_pierce',Math.min(n,4),[25,38,45][ix]);
    if(elements.length) for(let i=0;i<Math.min(8,n+1);i++) add('atk_element',1,[18,24,28][ix],elements[i%elements.length]);
    if(groups.length) for(let i=0;i<Math.min(8,n+1);i++) add('shot_type',1,[21,27,32][ix],[groups[i%groups.length]]);
    return result;
  }
  let record = null;
  let recordOwner = null;
  function load(){
    if (testRecord) return testRecord;
    const key = storageKey();
    if (record && recordOwner === key) return record;
    let parsed = null;
    try { parsed = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { parsed = null; }
    record = normalize(parsed);
    recordOwner = key;
    return record;
  }
  function save(options){
    if (isTest()) return;
    if (!record) return;
    record.user_id = userId();
    record.updated_at = new Date().toISOString();
    try { localStorage.setItem(storageKey(), JSON.stringify(record)); }
    catch (err) { console.warn('[phase odyssey] save failed', err); }
    // 既存のクラウド保存（player_progress）へ同梱。失敗してもプレイは継続できる。
    if (!options || options.cloud !== false) {
      try { if (typeof window.scheduleCloudSave === 'function') window.scheduleCloudSave(); } catch (_) {}
    }
  }
  function isRunActive(rec){ return RUN_ACTIVE.includes((rec || load()).run_status); }

  // ------------------------------------------------------------
  // キャラクター参照（表示用）
  // ------------------------------------------------------------
  function charModule(){ return window.ShootingCharacters || null; }
  function getChar(id){
    const m = charModule();
    return (m && m.SHOOTING_CHARACTERS && m.SHOOTING_CHARACTERS[Number(id)]) || null;
  }
  function isOwned(id){
    const m = charModule();
    if (!m || typeof m.isShootingCharacterOwned !== 'function') return false;
    try { return !!m.isShootingCharacterOwned(Number(id)); } catch (_) { return false; }
  }
  function primaryElement(c){
    const raw = c && (Array.isArray(c.element) ? c.element[0] : c.element);
    const key = String(raw || 'neutral').trim().toLowerCase();
    return ['fire', 'aqua', 'wood', 'light', 'dark'].includes(key) ? key : 'neutral';
  }
  const ELEMENT_ICON = Object.freeze({
    neutral:'images/type_neutral.webp', fire:'images/type_fire.webp', aqua:'images/type_aqua.webp',
    wood:'images/type_wood.webp', light:'images/type_light.webp', dark:'images/type_dark.webp?v=572'
  });
  // ------------------------------------------------------------
  // 強化の抽選・集計
  // ------------------------------------------------------------
  function shotGroupOf(c){
    const raw = String((c && c.shotType) || '').trim().toLowerCase();
    const type = SHOT_ALIAS[raw] || raw || 'parallel';
    return SHOT_GROUP_KEYS.find(k => SHOT_GROUPS[k].includes(type)) || 'SPECIAL';
  }
  function buffName(b){ const t = TEMPLATES[b.t]; return t ? t.name(b.c) : ''; }
  function buffDesc(b){ const t = TEMPLATES[b.t]; return t ? t.desc(b.v, b.c) : ''; }
  function buffShort(b){ const t = TEMPLATES[b.t]; return t ? t.short(b.v, b.c) : ''; }
  function buffCategory(b){ const t = TEMPLATES[b.t]; return t ? t.cat : 'support'; }
  // 条件付き強化の対象メンバー（条件なしは全員）
  function buffTargets(b, rec){
    const tpl = TEMPLATES[b.t];
    const ids = (rec || load()).selected_members;
    if (!tpl || !tpl.cond) return ids.slice();
    if (tpl.cond === 'element') return ids.filter(id => primaryElement(getChar(id)) === b.c);
    if (tpl.cond === 'shot') return ids.filter(id => (b.c || []).includes(shotGroupOf(getChar(id))));
    return ids.slice();
  }
  function countOf(t, rec){ return (rec || load()).build_list.filter(b => b.t === t && !b.used).length; }
  function sumOf(t, rec){ return (rec || load()).build_list.reduce((n, b) => n + (b.t === t && !b.used ? Number(b.v) || 0 : 0), 0) / 100; }
  function pick(list){ return list[Math.floor(Math.random() * list.length)]; }
  function weightedPick(list){
    const total = list.reduce((n, x) => n + x.w, 0);
    let r = Math.random() * total;
    for (const x of list) { r -= x.w; if (r <= 0) return x; }
    return list[list.length - 1];
  }
  function rollTier(){ const r = Math.random(); return r < 0.55 ? 1 : (r < 0.88 ? 2 : 3); }
  function rollBuff(t, rec, bump){
    const tpl = TEMPLATES[t];
    // build1679: 異常階のクリア・お題ボーナス達成で★が上がる（bump段階、最大★3）
    const q = tpl.fixedTier || Math.min(3, rollTier() + Math.max(0, toInt(bump, 0)));
    const out = { t, q, v:100 };
    if (tpl.range) {
      const [lo, hi] = TIER[q].q;
      const k = lo + Math.random() * (hi - lo);
      out.v = Math.round(tpl.range[0] + (tpl.range[1] - tpl.range[0]) * k);
    }
    const members = rec.selected_members.map(getChar).filter(Boolean);
    if (tpl.cond === 'element') {
      const mine = members.map(primaryElement).filter(e => ELEMENTS.includes(e));
      out.c = (mine.length && Math.random() < 0.6) ? pick(mine) : pick(ELEMENTS);
    } else if (tpl.cond === 'barrier') {
      // 編成では破れない属性バリアを優先（近い階層に出るものをさらに優先）
      const threat = nextBarrierThreat(rec, rec.current_floor + 1, 10);
      const uncovered = ELEMENTS.filter(e => !partyBreaksBarrier(e, rec) && !hasBarrierBreak(e, rec));
      const soon = threat ? threat.uncovered.filter(e => !hasBarrierBreak(e, rec)) : [];
      out.c = soon.length && Math.random() < 0.8 ? pick(soon)
        : (uncovered.length && Math.random() < 0.75 ? pick(uncovered) : pick(ELEMENTS));
    } else if (tpl.cond === 'shot') {
      const mine = members.map(shotGroupOf);
      const first = (mine.length && Math.random() < 0.6) ? pick(mine) : pick(SHOT_GROUP_KEYS);
      const second = pick(SHOT_GROUP_KEYS.filter(k => k !== first));
      out.c = SHOT_GROUP_KEYS.filter(k => k === first || k === second);
    }
    return out;
  }
  function sameOffer(a, b){ return a.t === b.t && JSON.stringify(a.c || null) === JSON.stringify(b.c || null); }

  // ------------------------------------------------------------
  // build1643: 属性バリア（弱点属性以外はIMMUNE）への対策
  //  ・編成に弱点を突ける属性（または無属性）がいれば破れる
  //  ・強化「破魔の刻印」（バリア越しに与ダメージの一部が通る）／「○属性バリア破り」（その属性のバリアに等倍で通る）
  //  ・近い階層に「今の編成では破れないバリア」があり対策も無ければ、3択に必ず1つ対策を混ぜる
  //  ・次に来るバリア階層と、突破できるかを強化選択画面・状態画面に表示する
  // ------------------------------------------------------------
  const BARRIER_BREAKER = Object.freeze({ fire:'aqua', aqua:'wood', wood:'fire', light:'dark', dark:'light' });
  function memberElements(rec){ return (rec || load()).selected_members.map(id => primaryElement(getChar(id))); }
  function partyBreaksBarrier(element, rec){
    const els = memberElements(rec);
    return els.includes('neutral') || els.includes(BARRIER_BREAKER[element]);
  }
  function hasBarrierBreak(element, rec){
    return (rec || load()).build_list.some(b => b && !b.used && b.t === 'barrier_break' && b.c === element);
  }
  // バリア越しに通る割合（0〜1）。「○属性バリア破り」があれば1。
  function barrierPierceRate(element, rec){
    const r = rec || load();
    if (hasBarrierBreak(element, r)) return 1;
    return Math.min(1, sumOf('barrier_pierce', r));
  }
  function barrierElementsForFloor(floor, rec){
    try {
      const S = window.ShootingStages;
      if (!S || typeof S.getShootingStage !== 'function') return [];
      const id = STAGE_PREFIX + String(floor) + (isBossFloor(floor) ? '_' + bossForFloor(floor, rec).key : '');
      const stage = S.getShootingStage(id);
      if (!stage) return [];
      const out = new Set();
      const add = v => { const e = String(v || '').toLowerCase(); if (ELEMENTS.includes(e)) out.add(e); };
      if (stage.weaknessOnlyElement) add(stage.weaknessOnlyElement);
      if (stage.weaknessOnlyEnemies) {
        const seq = stage.normalBattle && stage.normalBattle.enemyElementSequence;
        if (Array.isArray(seq) && seq.length) seq.forEach(add);
        else (stage.enemyIds || []).forEach(eid => {
          const def = window.ShootingEnemies && window.ShootingEnemies.getShootingEnemy ? window.ShootingEnemies.getShootingEnemy(eid) : null;
          add(def && def.element);
        });
      }
      const bossId = Array.isArray(stage.enemyIds) ? stage.enemyIds[0] : '';
      const bossDef = isBossFloor(floor) && window.ShootingEnemies && window.ShootingEnemies.getShootingEnemy
        ? window.ShootingEnemies.getShootingEnemy(bossId) : null;
      if (bossDef && bossDef.camillaMechanics) add('fire'); // カミラは火の属性バリアを纏う
      return [...out];
    } catch (_) { return []; }
  }
  // fromFloor から span 階先までで最初の属性バリア階層。uncovered は「編成でも強化でも十分に破れない属性」。
  function nextBarrierThreat(rec, fromFloor, span){
    const r = rec || load();
    const from = Math.max(1, toInt(fromFloor, 1));
    for (let f = from; f < from + Math.max(1, span); f++) {
      const els = barrierElementsForFloor(f, r);
      if (!els.length) continue;
      const uncovered = els.filter(e => !partyBreaksBarrier(e, r) && barrierPierceRate(e, r) < 0.5);
      return { floor: f, elements: els, uncovered };
    }
    return null;
  }
  function barrierStatusText(rec){
    const r = rec || load();
    const threat = nextBarrierThreat(r, Math.max(1, r.current_floor + (r.run_status === 'select' ? 1 : 0)), 10);
    if (!threat) return '';
    const names = threat.elements.map(e => ELEMENT_LABEL[e]).join('・');
    if (!threat.uncovered.length) return `属性バリア警戒：FLOOR ${threat.floor}（${names}）　突破できます`;
    const need = threat.uncovered.map(e => `${ELEMENT_LABEL[e]}→${ELEMENT_LABEL[BARRIER_BREAKER[e]]}`).join('・');
    return `属性バリア警戒：FLOOR ${threat.floor}（${names}）　編成では突破できません（弱点：${need}）。強化で対策を`;
  }
  // ------------------------------------------------------------
  // build1679: 階層の「お題」と「異常」
  //  ・10の倍数以外の階層に、run_seed＋階層番号で決まるお題（と11F以降は一定確率で異常）を付ける。
  //  ・このbuild以降に新しく始めたrun（variety>=1）だけが対象。進行中の旧runは従来の階層のまま変わらない。
  //  ・同じrunの同じ階層は、中断・再開しても必ず同じお題・異常になる。
  //  ・実際の戦闘内容は shooting_stages.js が組み立て、確定した内容を stage.phaseOdyssey.variant に載せる。
  // ------------------------------------------------------------
  const VARIETY_VERSION = 1;
  const OBJECTIVE_INFO = Object.freeze({
    clear:   { name:'殲滅',     desc:'敵をすべて撃破する' },
    survive: { name:'生存',     desc:'敵が湧き続ける。制限時間まで生き残れば突破' },
    elite:   { name:'精鋭',     desc:'HP5倍の精鋭が混ざる。すべて撃破で突破' },
    speed:   { name:'速攻',     desc:'目標時間内に全滅させると、強化の★が上がる', bonus:true },
    nohit:   { name:'見切り',   desc:'被弾3回以内で全滅させると、強化の★が上がる', bonus:true },
    // build1692: まれに出る「死線」。弾がすべて即死弾。BOSSのHPは低め。突破で強化の★が上がる
    lethal:  { name:'死線',     desc:'弾がすべて即死弾。くぐり抜けてBOSSを倒せば強化の★が上がる', bonus:true }
  });
  const ANOMALY_INFO = Object.freeze({
    blackout: { name:'暗転', desc:'周期的に画面が暗くなる' },
    haste:    { name:'加速', desc:'敵の弾が速い（1.25倍）' },
    reverse:  { name:'反転', desc:'左右の操作が逆になる' },
    slow:     { name:'鈍化', desc:'自機の移動が遅い（75%）' },
    crowd:    { name:'過密', desc:'敵の数が多い' },
    burst:    { name:'連鎖', desc:'敵が倒れると弾をばらまく' }
  });
  function varietyRoll(seed, floor, salt){ return seededRandom((seed ^ (salt * 2654435761)) >>> 0, floor * 7 + salt); }
  function pickWeighted(list, r){
    const total = list.reduce((n, x) => n + x[1], 0);
    let acc = r * total;
    for (const x of list) { acc -= x[1]; if (acc <= 0) return x[0]; }
    return list[list.length - 1][0];
  }
  function objectivePool(f){
    const pool = [['clear', 2.6]];
    if (f >= 2) pool.push(['survive', 2.2]);
    if (f >= 3) pool.push(['speed', 1.8]);
    if (f >= 4) pool.push(['elite', 2]);
    if (f >= 6) pool.push(['nohit', 1.5]);
    return pool;
  }
  function rawObjective(f, seed){ return pickWeighted(objectivePool(f), varietyRoll(seed, f, 11)); }
  // build1692: 「死線」の階。21F以降のボス階以外で約8%。2階連続にはしない。
  //  通常のお題の抽選（乱数・重み）には触れないので、死線にならなかった階は従来と同じお題になる。
  const LETHAL_FLOOR_FROM = 21;
  const LETHAL_FLOOR_CHANCE = 0.08;
  function isLethalRoll(f, seed){
    return f >= LETHAL_FLOOR_FROM && !isBossFloor(f) && varietyRoll(seed, f, 41) < LETHAL_FLOOR_CHANCE;
  }
  function isLethalFloor(f, seed){
    return isLethalRoll(f, seed) && !isLethalRoll(f - 1, seed);
  }
  // 前の階層の「確定した」お題と同じなら引き直す（ボス階の直後は比較しない）。再帰はボス階で止まるので最大9段。
  function finalObjective(f, seed){
    if (isLethalFloor(f, seed)) return 'lethal';
    let objective = rawObjective(f, seed);
    if (f > 2 && !isBossFloor(f - 1)) {
      const prev = finalObjective(f - 1, seed);
      if (prev === objective) {
        const others = objectivePool(f).filter(x => x[0] !== objective);
        if (others.length) objective = pickWeighted(others, varietyRoll(seed, f, 13));
      }
    }
    return objective;
  }
  function getFloorVariant(floor, recArg){
    const rec = recArg || load();
    if (toInt(rec.variety, 0) < VARIETY_VERSION || !isRunActive(rec)) return null;
    const f = toInt(floor, 0);
    if (f < 2 || isBossFloor(f)) return null;
    const seed = toInt(rec.run_seed, 1) || 1;
    // 同じお題が2階連続しない（殲滅の連続も避ける）
    const objective = finalObjective(f, seed);
    let anomaly = '';
    if (objective !== 'lethal' && f >= 11) {
      // build1691: 50F以降（深層）は異常の発生率 45%→60%
      const chance = f >= 50 ? 0.60 : (f >= 31 ? 0.45 : 0.30);
      if (varietyRoll(seed, f, 23) < chance) {
        const pool = [['blackout', 2], ['haste', 2], ['slow', 1.5], ['crowd', 2], ['burst', 1.6]];
        if (f >= 21) pool.push(['reverse', 1]);
        anomaly = pickWeighted(pool, varietyRoll(seed, f, 37));
      }
    }
    return { v: VARIETY_VERSION, objective, anomaly };
  }
  // 戦闘で実際に使われる内容（ステージ側で調整された後のもの）
  function effectiveVariant(floor, rec){
    try {
      const S = window.ShootingStages;
      if (!S || typeof S.getShootingStage !== 'function') return null;
      const stage = S.getShootingStage(STAGE_PREFIX + String(toInt(floor, 1)) + (isBossFloor(floor) ? '_' + bossForFloor(floor, rec).key : ''));
      return (stage && stage.phaseOdyssey && stage.phaseOdyssey.variant) || null;
    } catch (_) { return null; }
  }
  function variantText(v){
    if (!v) return '';
    const o = OBJECTIVE_INFO[v.objective] || OBJECTIVE_INFO.clear;
    let s = `SUB MISSION【${o.name}】`;
    if (v.objective === 'survive' && v.seconds) s += `${v.seconds}秒`;
    if (v.objective === 'speed' && v.seconds) s += `${v.seconds}秒以内`;
    if (v.objective === 'nohit' && v.maxHits != null) s += `被弾${v.maxHits}回まで`;
    if (v.anomaly && ANOMALY_INFO[v.anomaly]) s += `　異常【${ANOMALY_INFO[v.anomaly].name}】${ANOMALY_INFO[v.anomaly].desc}（クリアで強化の★UP）`;
    return s;
  }
  function nextFloorPreviewText(rec){
    const r = rec || load();
    if (toInt(r.variety, 0) < VARIETY_VERSION || !isRunActive(r)) return '';
    const f = Math.max(1, r.current_floor + (r.run_status === 'select' ? 1 : 0));
    // build1691: 50F以降は毎階層、即死弾が漂う
    const deep = f >= 50 ? '　【深層】即死弾が漂う' : '';
    if (isBossFloor(f)) return `次の階層：FLOOR ${f}　BOSS${deep}`;
    const v = effectiveVariant(f, r);
    if (!v) return deep ? `次の階層：FLOOR ${f}${deep}` : '';
    return `次の階層：FLOOR ${f}　${variantText(v)}${deep}`;
  }

  function rollChoices(rec, bump){
    const keys = Object.keys(TEMPLATES).filter(t => {
      if (countOf(t, rec) >= TEMPLATES[t].max) return false;
      if (t === 'ult_max_next' && rec.next_ult_max) return false;
      if (t === 'heal_now' && rec.selected_members.every(id => clamp01(rec.hp_state[id] == null ? 1 : rec.hp_state[id]) >= 0.95)) return false;
      return true;
    });
    const picked = [];
    // 可能な限り「攻撃・防御・補助」を1つずつ混ぜる。
    const take = cands => {
      for (let tries = 0; tries < 8 && cands.length; tries++) {
        const tpl = weightedPick(cands.map(t => ({ t, w:TEMPLATES[t].w })));
        const b = rollBuff(tpl.t, rec, bump);
        if (!picked.some(x => sameOffer(x, b))) { picked.push(b); return true; }
      }
      return false;
    };
    ['attack', 'defense', 'support'].forEach(cat => take(keys.filter(t => TEMPLATES[t].cat === cat)));
    for (let guard = 0; picked.length < 3 && guard < 10; guard++) take(keys);
    // 深い階層で各強化の取得上限に達しても3択が欠けないよう、上限を外して補充する
    // （被ダメ軽減・バリア・移動速度は合計の上限が別にあるので、取り過ぎても効果は頭打ち）
    if (picked.length < 3) {
      const relaxed = Object.keys(TEMPLATES).filter(t => !(t === 'ult_max_next' && rec.next_ult_max));
      for (let guard = 0; picked.length < 3 && guard < 20; guard++) take(relaxed);
    }
    // build1643: 5階以内に「今の編成では破れない属性バリア」が来るのに対策が無いなら、3択に必ず対策を1つ混ぜる
    const threat = nextBarrierThreat(rec, rec.current_floor + 1, 5);
    if (threat && threat.uncovered.length && !picked.some(b => b.t === 'barrier_pierce' || b.t === 'barrier_break')) {
      const target = threat.uncovered.find(e => !hasBarrierBreak(e, rec)) || threat.uncovered[0];
      const fix = Math.random() < 0.6 ? Object.assign(rollBuff('barrier_break', rec, bump), { c: target }) : rollBuff('barrier_pierce', rec, bump);
      const slot = Math.max(0, picked.findIndex(b => TEMPLATES[b.t] && TEMPLATES[b.t].cat === 'attack'));
      if (picked.length) picked[slot] = fix; else picked.push(fix);
    }
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    return picked;
  }
  function clearHealRate(rec){ return BASE_CLEAR_HEAL_RATE + sumOf('clear_heal', rec); }
  // 表示用：同じ種類・同じ条件の強化をまとめて合計値にする（取得数が増えても一覧が膨らまない）
  const TOTAL_CAP = Object.freeze({ damage_cut:40, barrier:40, move_speed:30, barrier_pierce:100 });
  function groupBuffs(rec){
    const map = new Map();
    (rec || load()).build_list.forEach(b => {
      if (!b || b.used || b.t === 'heal_now' || !TEMPLATES[b.t]) return;
      const key = b.t + '|' + JSON.stringify(b.c || null);
      const g = map.get(key) || { t:b.t, c:b.c, v:0, n:0, q:0 };
      g.v += Number(b.v) || 0; g.n += 1; g.q = Math.max(g.q, b.q);
      map.set(key, g);
    });
    const order = { attack:0, defense:1, support:2 };
    return [...map.values()].map(g => (TOTAL_CAP[g.t] ? Object.assign(g, { v:Math.min(TOTAL_CAP[g.t], g.v) }) : g))
      .sort((a, b) => (order[TEMPLATES[a.t].cat] - order[TEMPLATES[b.t].cat]) || (b.v - a.v));
  }

  // ------------------------------------------------------------
  // 戦闘フック用API（shooting_core.jsから呼ばれる）
  // ------------------------------------------------------------
  let battle = null; // 戦闘ごとの一時状態（バリア等）。保存しない。
  // 10階ごとのボス。runごとの乱数（run_seed）で抽選し、深い階層ほど候補が増える。直前のボスとは被らない。
  const BOSS_POOL = Object.freeze([
    { key:'dragon',   name:'竜型レムナント', from:10 },
    { key:'irish',    name:'イリシュ',       from:10 },
    { key:'mirage',   name:'ミラージュ',     from:10 },
    { key:'livia',    name:'リヴィア',       from:20 },
    { key:'overseer', name:'オーバーシア',   from:20 },
    { key:'camilla',  name:'カミラ',         from:30 },
    { key:'shien',    name:'シエン',         from:30 },
    { key:'rhythm',   name:'仮面舞踏会',     from:40 },
    { key:'towa',     name:'トワ',           from:40 },
    { key:'inori',    name:'イノリ',         from:10 }   // build1643: レムナント：イノリ
  ]);
  function seededRandom(seed, n){
    let x = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 2654435761) + Math.imul(n, 40503)) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; x = Math.imul(x, 3266489917) >>> 0; x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  function bossForFloor(floor, rec){
    const f = Math.max(10, toInt(floor, 10));
    const seed = toInt((rec || load()).run_seed, 1) || 1;
    let prev = '', chosen = BOSS_POOL[0];
    for (let b = 10; b <= f; b += 10) {
      const cands = BOSS_POOL.filter(x => x.from <= b && x.key !== prev);
      chosen = cands[Math.floor(seededRandom(seed, b) * cands.length)] || cands[0];
      prev = chosen.key;
    }
    // 抽選の並び（他の階層のボス）は変えずに、エクリプス階だけ差し替える
    return isEclipseFloor(f) && toInt(floor, 0) === f ? ECLIPSE_BOSS : chosen;
  }
  function isBossFloor(floor){ return toInt(floor, 0) > 0 && toInt(floor, 0) % 10 === 0; }
  // build1681: 100F・150F・200F…（100F以降の50階ごと）はエクリプスが確定で出現する
  const ECLIPSE_BOSS = Object.freeze({ key:'eclipse', name:'エクリプス', from:100 });
  function isEclipseFloor(floor){ const f = toInt(floor, 0); return f >= 100 && f % 50 === 0; }
  function isStageId(id){ return new RegExp('^' + STAGE_PREFIX + '\\d{1,4}(?:_[a-z]+)?$').test(String(id || '')); }
  function stageIdForFloor(floor){
    const f = Math.max(1, toInt(floor, 1));
    return STAGE_PREFIX + String(f) + (isBossFloor(f) ? '_' + bossForFloor(f).key : '');
  }
  function getRunMembers(){
    const rec = load();
    return isRunActive(rec) && rec.run_status !== 'select' ? rec.selected_members.slice() : null;
  }
  // そのキャラに掛かる倍率（ATK・ショット威力・最大HP・移動速度）
  function profileRates(profile, id, rec){
    const elem = primaryElement(profile);
    const group = shotGroupOf(profile);
    let atk = 1, shot = 1, hp = 1, move = 1;
    rec.build_list.forEach(b => {
      if (b.used) return;
      const v = (Number(b.v) || 0) / 100;
      if (b.t === 'atk') atk += v;
      else if (b.t === 'atk_element' && b.c === elem) atk += v;
      else if (b.t === 'shot_type' && (b.c || []).includes(group)) shot += v;
      else if (b.t === 'max_hp') hp += v;
      else if (b.t === 'move_speed') move += v;
    });
    return { atk, shot, hp, move: Math.min(1.30, move) };
  }
  function applyToProfile(profile, id){
    if (!profile || typeof profile !== 'object') return profile;
    const rec = load();
    if (!isRunActive(rec) || !rec.selected_members.includes(Number(id))) return profile;
    const r = profileRates(profile, id, rec);
    if (r.atk === 1 && r.shot === 1 && r.hp === 1 && r.move === 1) return profile;
    const next = Object.assign({}, profile);
    if (r.atk !== 1) next.atk = Math.max(0, Math.round(Number(profile.atk || 0) * r.atk));
    if (r.shot !== 1 && Number.isFinite(Number(profile.shotPowerRate))) next.shotPowerRate = Number(profile.shotPowerRate) * r.shot;
    if (r.hp !== 1) next.hp = Math.max(1, Math.round(Number(profile.hp || 1) * r.hp));
    if (r.move !== 1 && Number.isFinite(Number(profile.moveSpeed))) next.moveSpeed = Math.round(Number(profile.moveSpeed) * r.move);
    next.phaseOdysseyBuffed = true;
    return next;
  }
  // 戦闘開始時（resetState直後）に持ち越しHP・ULTを返す。比率で保持するので最大HP強化とも整合する。
  function getCarryover(id){
    const rec = load();
    const key = Number(id);
    if (!isRunActive(rec) || !rec.selected_members.includes(key)) return null;
    const hp = Object.prototype.hasOwnProperty.call(rec.hp_state, key) ? clamp01(rec.hp_state[key]) : 1;
    const ult = Object.prototype.hasOwnProperty.call(rec.ult_state, key) ? clamp01(rec.ult_state[key]) : 0;
    // 臨界解放（使い切り）が控えていれば全員ULT MAX。消費は階層の決着時。
    return { hpRatio: hp, ultRatio: rec.next_ult_max ? 1 : clamp01(ult + sumOf('start_ult', rec)) };
  }
  function onBattleReset(stage){
    const floor = toInt(stage && stage.stageNo, 0);
    battle = { floor, shield: 0, shieldReadyAt: 0, atkScale: Number(stage && stage.phaseOdyssey && stage.phaseOdyssey.atkScale) || 1 };
    renderBattleBadge();
  }
  function modifyIncomingDamage(amount, member, now){
    let dmg = Math.max(0, Number(amount) || 0);
    if (!battle) return dmg;
    dmg *= battle.atkScale;                              // 位相上昇による敵ATK強化
    dmg *= (1 - Math.min(0.40, sumOf('damage_cut')));    // 被ダメージ軽減
    if (battle.shield > 0 && dmg > 0) {                  // バリア吸収
      const absorbed = Math.min(battle.shield, dmg);
      battle.shield -= absorbed;
      dmg -= absorbed;
      renderBattleBadge(true);
    }
    return Math.max(0, Math.round(dmg));
  }
  function onDamageTaken(member, applied, now){
    if (!battle || !member || Number(member.hp) <= 0) return;
    const rate = Math.min(0.40, sumOf('barrier'));
    if (!rate || Number(applied) <= 0) return;
    const t = Number(now) || performance.now();
    if (t < battle.shieldReadyAt) return;
    battle.shieldReadyAt = t + 6000;
    battle.shield = Math.max(battle.shield, Math.round(Number(member.hpMax || 0) * rate));
    renderBattleBadge(true);
  }
  function getUltGainMultiplier(){ return 1 + sumOf('ult_gain'); }

  // 出撃（編成画面の「戦闘開始」）。現在階層と固定編成が一致する時だけ許可。
  function beginFloor(floor, partyIds){
    const rec = load();
    const party = uniqIds(partyIds);
    if (!['ready', 'battle', 'suspended'].includes(rec.run_status) || toInt(floor, 0) !== rec.current_floor ||
        party.length !== PARTY_SIZE || party.join(',') !== rec.selected_members.join(',')) {
      notify('位相回遊の進行状況と一致しません。トップ画面から再開してください。');
      return false;
    }
    rec.run_status = 'battle';
    save({ cloud:false });
    return true;
  }
  // RESULT確定。勝利→強化選択待ち、敗北→run終了。
  function finishFloor(info){
    if (isTest()) {
      battle = null;
      if (testRecord) testRecord.run_status = 'ended';
      return {phaseOdysseyConfirmed:true,phaseOdysseyWin:!!info?.win,firstClearClaimed:false,firstClearAmount:0,highScore:0,test:true};
    }
    const rec = load();
    const floor = toInt(info && info.floor, 0);
    if (rec.run_status !== 'battle' || floor !== rec.current_floor) {
      return { phaseOdysseyConfirmed:false, firstClearClaimed:false, firstClearAmount:0, highScore:0 };
    }
    const win = !!(info && info.win);
    const party = Array.isArray(info && info.party) ? info.party : [];
    if (win) {
      const heal = clearHealRate(rec);
      const ultBonus = sumOf('clear_ult', rec);
      rec.selected_members.forEach(id => {
        const m = party.find(p => Number(p && p.id) === id);
        const hpRatio = m && Number(m.hpMax) > 0 ? clamp01(Number(m.hp) / Number(m.hpMax)) : clamp01(rec.hp_state[id] == null ? 1 : rec.hp_state[id]);
        const ultRatio = m && Number(m.burstNeed) > 0 ? clamp01(Number(m.burst) / Number(m.burstNeed)) : clamp01(rec.ult_state[id] || 0);
        rec.hp_state[id] = clamp01(hpRatio + heal);
        rec.ult_state[id] = clamp01(ultRatio + ultBonus);
      });
      const prevBest = rec.best_floor;
      rec.best_floor = Math.max(rec.best_floor, floor);
      if (rec.best_floor > prevBest) {
        const party = rec.selected_members.slice();
        setTimeout(() => { submitBestFloor(party); }, 0); // build1689: ランキングへ送信（保存の後）
      }
      if (rec.next_ult_max) { // 臨界解放はこの階層で使用済み
        rec.next_ult_max = false;
        const used = rec.build_list.find(b => b.t === 'ult_max_next' && !b.used);
        if (used) used.used = true;
      }
      // build1679: 異常階のクリア／お題ボーナス達成で、次の強化の★を上げる（新ルールのrunだけ）
      let bump = 0;
      rec.last_bonus = null;
      if (toInt(rec.variety, 0) >= VARIETY_VERSION && info && info.variety) {
        const anomaly = !!info.variety.anomaly;
        const challenge = !!info.variety.challengeAchieved;
        bump = (anomaly ? 1 : 0) + (challenge ? 1 : 0);
        if (bump) rec.last_bonus = { floor, anomaly, challenge, bump };
      }
      rec.run_status = 'select';
      rec.pending_choices = rollChoices(rec, bump);
      rec.last_result = { floor, win:true, at:new Date().toISOString() };
    } else {
      rec.last_result = { floor, win:false, cleared: Math.max(0, floor - 1), builds: rec.build_list.length, at:new Date().toISOString() };
      rec.draft_members = rec.selected_members.slice(); // 次回の編成候補として残す（変更可）
      rec.run_status = 'ended';
      rec.current_floor = 0;
      rec.selected_members = [];
      rec.build_list = [];
      rec.hp_state = {};
      rec.ult_state = {};
      rec.pending_choices = [];
      rec.next_ult_max = false;
    }
    battle = null;
    save();
    if (!win) queueRunReward(rec, Math.max(0, floor - 1));
    return { phaseOdysseyConfirmed:true, phaseOdysseyWin:win, firstClearClaimed:false, firstClearAmount:0, highScore:0 };
  }

  // ------------------------------------------------------------
  // 画面
  // ------------------------------------------------------------
  function notify(message){
    if (typeof window.showToast === 'function') window.showToast(message);
    else console.info('[phase odyssey]', message);
  }
  function el(tag, cls, text){
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  }
  function screen(){ return $('screen-phase-odyssey'); }
  function statusLabel(rec){
    switch (rec.run_status) {
      case 'ready': return '挑戦中';
      case 'battle':
      case 'suspended': return '中断中';
      case 'select': return '強化選択';
      case 'ended': return '終了';
      default: return '未開始';
    }
  }
  function render(){
    const root = screen();
    if (!root) return;
    const rec = load();
    const active = isRunActive(rec);
    const best = root.querySelector('[data-po-best]');
    if (best) best.textContent = rec.best_floor > 0 ? String(rec.best_floor) : '--';
    const floor = root.querySelector('[data-po-floor]');
    if (floor) {
      floor.textContent = active ? String(rec.current_floor) : '--';
      floor.dataset.len = String(floor.textContent.length); // 3桁以上は文字を詰める
    }
    const status = root.querySelector('[data-po-status]');
    if (status) {
      status.textContent = statusLabel(rec);
      status.dataset.state = rec.run_status;
    }
    const lastNote = root.querySelector('[data-po-last]');
    if (lastNote) {
      const last = rec.last_result;
      lastNote.textContent = (rec.run_status === 'ended' && last && !last.win)
        ? `前回：${last.retired ? '挑戦終了' : 'FLOOR '+last.floor+'で敗北'}（${last.cleared}階層踏破）${last.cleared >= 30 ? ' ／ 終了報酬 '+(last.cleared >= 50 ? '金×1' : '銀×1') : ''}`
        : (rec.run_status === 'select' ? `FLOOR ${rec.current_floor} 踏破！ 強化を選択してください`
          : (active ? nextFloorPreviewText(rec) : '')); // build1679: 挑戦中は次の階層のお題・異常
      lastNote.hidden = !lastNote.textContent;
    }
    renderSlots(root, rec);
    renderBuildList(root, rec);
    const start = root.querySelector('[data-po-start]');
    if (start) {
      const resume = active;
      start.querySelector('.po-start-jp').textContent = rec.run_status === 'select' ? '強化を選択' : (resume ? '挑戦再開' : '挑戦開始');
      start.querySelector('.po-start-en').textContent = rec.run_status === 'select' ? 'SELECT' : (resume ? 'RESUME' : 'START');
      start.setAttribute('aria-label', start.querySelector('.po-start-jp').textContent);
    }
    const retire = root.querySelector('[data-po-retire]');
    if (retire) retire.hidden = !active;
    const note = root.querySelector('[data-po-party-note]');
    if (note) note.textContent = active ? '挑戦中は編成を変更できません。' : '最初に選んだ3人で最後まで挑戦します。';
    renderSkipButton(); // build1813
    renderFirstRewards(root, rec); // build1816
    layoutPager();
  }

  // ------------------------------------------------------------
  // コンテンツの横スライド（2ページ）
  //  縦に全部収まる端末では .is-fit にして1画面にまとめて表示。収まらない端末だけ横スライド。
  // ------------------------------------------------------------
  function pagerEls(){
    const root = screen();
    if (!root) return null;
    const pager = root.querySelector('[data-po-pager]');
    const track = root.querySelector('[data-po-track]');
    return pager && track ? { root, pager, track } : null;
  }
  function layoutPager(){
    const els = pagerEls();
    if (!els || !els.root.classList.contains('active')) return;
    const { pager, track } = els;
    const keepPage = currentPage();
    pager.classList.add('is-fit');
    const avail = pager.clientHeight;
    if (avail <= 0) return; // 非表示中は判定しない
    const fits = track.scrollHeight <= avail + 1;
    pager.classList.toggle('is-fit', fits);
    if (!fits) {
      fitPagesVertically(pager);
      track.scrollLeft = keepPage * track.clientWidth;
      setActivePage(keepPage);
    } else {
      pager.querySelectorAll('.po-page').forEach(page => { page.classList.remove('is-vscroll', 'is-tight'); page.style.removeProperty('--po-slot-w'); });
    }
  }
  // 各ページが縦に数px〜数十pxだけはみ出して「微妙に上下スクロールできる」状態を防ぐ。
  // 立ち絵枠を縮めて収め、それでも大きくはみ出す時（強化が大量など）だけ縦スクロールを許可する。
  // 段階：①立ち絵枠を少し縮める → ②まだ足りなければ装飾チップ（編成固定など）を畳んで詰め、枠も再計算
  function shrinkSlotsToFit(page, minW){
    page.style.removeProperty('--po-slot-w');
    let over = page.scrollHeight - page.clientHeight;
    const slot = page.querySelector('.po-slot');
    if (over > 0 && slot) {
      const w = slot.getBoundingClientRect().width;
      // 枠の縦横比 170:208。はみ出し分の高さを幅に換算して縮める（下限まで）
      const next = Math.max(minW, Math.floor(w - (over + 2) * 170 / 208));
      if (next < w) {
        page.style.setProperty('--po-slot-w', next + 'px');
        over = page.scrollHeight - page.clientHeight;
      }
    }
    return over;
  }
  function fitPagesVertically(pager){
    pager.querySelectorAll('.po-page').forEach(page => {
      page.classList.remove('is-vscroll', 'is-tight');
      let over = shrinkSlotsToFit(page, 64);
      if (over > 1) {
        page.classList.add('is-tight');
        over = shrinkSlotsToFit(page, 54);
      }
      page.classList.toggle('is-vscroll', over > 1);
      if (over <= 1) page.scrollTop = 0;
    });
  }
  let pagerPage = 0;
  function currentPage(){ return pagerPage; }
  function setActivePage(index){
    pagerPage = index;
    const els = pagerEls();
    if (!els) return;
    els.root.querySelectorAll('[data-po-goto]').forEach(btn => {
      const on = Number(btn.dataset.poGoto) === index;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  function gotoPage(index, smooth){
    const els = pagerEls();
    if (!els) return;
    const { track } = els;
    const left = index * track.clientWidth;
    try { track.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' }); } catch (_) { track.scrollLeft = left; }
    setActivePage(index);
  }
  function resetPager(){
    const els = pagerEls();
    if (!els) return;
    els.pager.scrollTop = 0;
    els.root.querySelectorAll('.po-page').forEach(p => { p.scrollTop = 0; });
    els.track.scrollLeft = 0;
    setActivePage(0);
  }
  function bindPager(root){
    const track = root.querySelector('[data-po-track]');
    if (track) {
      let raf = 0;
      track.addEventListener('scroll', () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const w = track.clientWidth || 1;
          const idx = Math.max(0, Math.min(1, Math.round(track.scrollLeft / w)));
          if (idx !== pagerPage) setActivePage(idx);
        });
      }, { passive: true });
    }
    root.querySelector('[data-po-pager-nav]')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-po-goto]');
      if (btn) gotoPage(Number(btn.dataset.poGoto) || 0, true);
    });
    let resizeTimer = 0;
    const relayout = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layoutPager, 120); };
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', relayout);
    try { document.fonts && document.fonts.ready && document.fonts.ready.then(layoutPager); } catch (_) {}
    root.querySelectorAll('.po-page img').forEach(img => { if (!img.complete) img.addEventListener('load', relayout, { once: true }); });
  }
  const SLOT_ORNAMENTS = [
    '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 1v30M6 8h12M8 14h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M12 1l2.6 3.4L12 7 9.4 4.4z" fill="currentColor"/></svg>',
    '<svg viewBox="0 0 32 28" aria-hidden="true"><path d="M16 2c3 4 3 8 0 13-3-5-3-9 0-13zM4 9c5 0 8 3 10 8-5 0-8-2-10-8zm24 0c-5 0-8 3-10 8 5 0 8-2 10-8zM9 20c3-1 5 0 7 4 2-4 4-5 7-4" fill="currentColor"/></svg>',
    '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M17 3a11 11 0 1 0 8 15A9 9 0 0 1 17 3z" fill="currentColor"/><path d="M22 4l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9z" fill="currentColor"/></svg>'
  ];
  function renderSlots(root, rec){
    const wrap = root.querySelector('[data-po-slots]');
    if (!wrap) return;
    const active = isRunActive(rec);
    const ids = active ? rec.selected_members : rec.draft_members.filter(isOwned);
    wrap.textContent = '';
    for (let i = 0; i < PARTY_SIZE; i++) {
      const id = ids[i];
      const c = id ? getChar(id) : null;
      const slot = el('button', 'po-slot' + (c ? ' is-filled' : ' is-empty') + (active ? ' is-locked' : ''));
      slot.type = 'button';
      slot.dataset.slot = String(i);
      const top = el('span', 'po-slot-top');
      // 出撃メンバーの属性アイコンは表示しない。空き枠の飾りは残す。
      if (!c) {
        top.innerHTML = SLOT_ORNAMENTS[i];
        slot.append(top);
      }
      const frame = el('span', 'po-slot-frame');
      if (c) {
        const img = el('img', 'po-slot-portrait');
        img.src = c.panelImage || c.image || '';
        img.alt = '';
        img.decoding = 'async';
        frame.append(img);
        const name = el('span', 'po-slot-name', c.name || '');
        frame.append(name);
        if (active) {
          const hp = clamp01(rec.hp_state[id] == null ? 1 : rec.hp_state[id]);
          const ult = clamp01(rec.ult_state[id] || 0);
          const bars = el('span', 'po-slot-bars');
          const hpBar = el('span', 'po-slot-bar is-hp'); hpBar.style.setProperty('--v', String(hp));
          const ultBar = el('span', 'po-slot-bar is-ult'); ultBar.style.setProperty('--v', String(ult));
          bars.append(hpBar, ultBar);
          frame.append(bars);
          slot.title = `${c.name}　HP ${Math.round(hp * 100)}% / ULT ${Math.round(ult * 100)}%`;
        }
      }
      slot.append(frame);
      slot.setAttribute('aria-label', c ? `出撃メンバー${i + 1}：${c.name}` : `出撃メンバー${i + 1}：未設定`);
      wrap.append(slot);
    }
  }
  function renderBuildList(root, rec){
    const box = root.querySelector('[data-po-builds]');
    if (!box) return;
    const groups = groupBuffs(rec);
    const LIMIT = 6; // トップには最大6件。残りは「ほかN件」→ 状態画面で全件
    box.textContent = '';
    box.hidden = !isRunActive(rec) || !groups.length;
    groups.slice(0, LIMIT).forEach(g => {
      const chip = el('span', 'po-build-chip is-' + buffCategory(g) + ' is-q' + g.q);
      chip.append(el('span', 'po-build-chip-name', buffShort(g)));
      if (g.n > 1) chip.append(el('b', '', '×' + g.n));
      chip.title = buffName(g);
      box.append(chip);
    });
    if (groups.length > LIMIT) {
      const more = el('button', 'po-build-chip is-more', `ほか${groups.length - LIMIT}件 ›`);
      more.type = 'button';
      more.addEventListener('click', openStatus);
      box.append(more);
    }
  }

  // ------------------------------------------------------------
  // モーダル（編成選択・確認・強化選択）
  // ------------------------------------------------------------
  let modalCleanup = null;
  // モーダルはbody直下に置き、共通HUD・ボトムナビより前面に出す（残響の塔の確認ダイアログと同じ層）。
  function modalLayer(create){
    let layer = $('phase-odyssey-layer');
    if (!layer && create) {
      layer = el('div', 'po-layer');
      layer.id = 'phase-odyssey-layer';
      layer.hidden = true;
      document.body.appendChild(layer);
    }
    return layer;
  }
  function closeModal(){
    const layer = modalLayer(false);
    if (modalCleanup) { const f = modalCleanup; modalCleanup = null; f(); }
    if (layer) { layer.hidden = true; layer.textContent = ''; layer.className = 'po-layer'; layer.style.removeProperty('z-index'); }
  }
  function openModal(kind, build){
    const layer = modalLayer(true);
    if (!layer) return null;
    closeModal();
    layer.className = 'po-layer is-' + kind;
    const sheet = el('section', 'po-sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    layer.append(sheet);
    build(sheet);
    layer.hidden = false;
    const onKey = e => { if (e.key === 'Escape' && kind !== 'buff') { e.preventDefault(); closeModal(); } };
    document.addEventListener('keydown', onKey, true);
    modalCleanup = () => document.removeEventListener('keydown', onKey, true);
    layer.onclick = kind !== 'buff' ? (e => { if (e.target === layer) closeModal(); }) : null;
    requestAnimationFrame(() => sheet.querySelector('button')?.focus?.());
    return sheet;
  }
  function sheetHead(sheet, kicker, title, sub){
    sheet.append(el('div', 'po-sheet-kicker', kicker));
    const h = el('h2', 'po-sheet-title', title);
    h.id = 'po-sheet-title-' + Date.now();
    sheet.setAttribute('aria-labelledby', h.id);
    sheet.append(h);
    if (sub) sheet.append(el('p', 'po-sheet-sub', sub));
  }

  // 確認ダイアログ。はい→true、いいえ・背景タップ・ESC・別モーダル→false。
  function askConfirm(kicker, title, message, yesLabel){
    return new Promise(resolve => {
      let settled = false;
      const finish = ok => { if (settled) return; settled = true; resolve(!!ok); };
      openModal('confirm', sheet => {
        sheetHead(sheet, kicker, title, message);
        const actions = el('div', 'po-sheet-actions');
        const no = el('button', 'po-btn', 'やめる'); no.type = 'button';
        const yes = el('button', 'po-btn is-primary', yesLabel); yes.type = 'button';
        no.addEventListener('click', () => { finish(false); closeModal(); });
        yes.addEventListener('click', () => { finish(true); closeModal(); }, { once:true });
        actions.append(no, yes);
        sheet.append(actions);
      });
      const prev = modalCleanup;
      modalCleanup = () => { if (prev) prev(); finish(false); };
    });
  }
  // build1813: 複数ボタンの選択（[key,label] の配列。最後が主ボタン）。resolve(key | null)
  function askChoice(kicker, title, message, buttons){
    return new Promise(resolve => {
      let settled = false;
      const finish = v => { if (settled) return; settled = true; resolve(v); };
      openModal('confirm', sheet => {
        sheetHead(sheet, kicker, title, message);
        const actions = el('div', 'po-sheet-actions' + (buttons.length > 1 ? ' is-stack' : ''));
        const no = el('button', 'po-btn', 'やめる'); no.type = 'button';
        no.addEventListener('click', () => { finish(null); closeModal(); });
        actions.append(no);
        buttons.forEach(([key, label], i) => {
          const b = el('button', 'po-btn' + (i === buttons.length - 1 ? ' is-primary' : ' is-sub'), label); b.type = 'button';
          b.addEventListener('click', () => { finish(key); closeModal(); }, { once:true });
          actions.append(b);
        });
        sheet.append(actions);
      });
      const prev = modalCleanup;
      modalCleanup = () => { if (prev) prev(); finish(null); };
    });
  }
  function confirmDialog(kicker, title, message, yesLabel, onYes){
    askConfirm(kicker, title, message, yesLabel).then(ok => { if (ok) onYes(); });
  }

  // ------------------------------------------------------------
  // 現在の状態（味方の強さ・取得済み強化）
  // ------------------------------------------------------------
  // 戦闘と同じ育成値（共鳴・レベル・神聖樹）を基準に、位相回遊の強化を重ねた値を出す。
  function memberStats(id, rec){
    const base = getChar(id) || {};
    let grown = null;
    try { if (typeof window.getShootingCharacterGrowthProfile === 'function') grown = window.getShootingCharacterGrowthProfile(id); } catch (_) {}
    const profile = grown || base;
    const buffed = applyToProfile(profile, id) || profile;
    const rates = isRunActive(rec) ? profileRates(profile, id, rec) : { shot:1 };
    const hpMax = Math.max(1, Math.round(Number(buffed.hp || 0)));
    const hpRatio = clamp01(rec.hp_state[id] == null ? 1 : rec.hp_state[id]);
    return {
      c: base, exact: !!grown,
      atk: Math.round(Number(buffed.atk || 0)), atkBase: Math.round(Number(profile.atk || 0)),
      hpMax, hpBase: Math.max(1, Math.round(Number(profile.hp || 0))),
      hp: Math.max(hpRatio > 0 ? 1 : 0, Math.round(hpMax * hpRatio)), hpRatio,
      ult: rec.next_ult_max ? 1 : clamp01(rec.ult_state[id] || 0),
      shotPct: Math.round((rates.shot - 1) * 100), group: shotGroupOf(profile)
    };
  }
  function buildStatusPanel(rec, options){
    const wrap = el('section', 'po-status-panel');
    const head = el('div', 'po-status-head');
    head.append(el('span', 'po-status-title', '味方の状態'), el('span', 'po-status-en', 'PARTY STATUS'));
    wrap.append(head);
    const list = el('div', 'po-status-members');
    rec.selected_members.forEach(id => {
      const st = memberStats(id, rec);
      const row = el('div', 'po-status-member' + (st.hpRatio <= 0 ? ' is-down' : ''));
      const face = el('span', 'po-status-face');
      const img = el('img'); img.src = st.c.panelImage || st.c.image || ''; img.alt = ''; img.decoding = 'async';
      const icon = el('img', 'po-status-element'); icon.src = ELEMENT_ICON[primaryElement(st.c)]; icon.alt = '';
      face.append(img, icon);
      const body = el('span', 'po-status-body');
      body.append(el('strong', 'po-status-name', st.c.name || ''));
      const bars = el('span', 'po-status-bars');
      const hpLine = el('span', 'po-status-line is-hp');
      const hpBar = el('i'); hpBar.style.setProperty('--v', String(st.hpRatio));
      hpLine.append(el('b', '', 'HP'), hpBar, el('em', '', `${st.hp.toLocaleString('ja-JP')} / ${st.hpMax.toLocaleString('ja-JP')}`));
      const ultLine = el('span', 'po-status-line is-ult');
      const ultBar = el('i'); ultBar.style.setProperty('--v', String(st.ult));
      ultLine.append(el('b', '', 'ULT'), ultBar, el('em', '', `${Math.round(st.ult * 100)}%`));
      bars.append(hpLine, ultLine);
      const stat = el('span', 'po-status-stat');
      const atk = el('span', '', `ATK ${st.atk.toLocaleString('ja-JP')}`);
      if (st.atk > st.atkBase) atk.append(el('small', '', ` (+${(st.atk - st.atkBase).toLocaleString('ja-JP')})`));
      stat.append(atk);
      const shot = el('span', 'po-status-shot', st.group + (st.shotPct ? ` +${st.shotPct}%` : ''));
      stat.append(shot);
      body.append(bars, stat);
      row.append(face, body);
      list.append(row);
    });
    wrap.append(list);
    const groups = groupBuffs(rec);
    const total = groups.reduce((n, g) => n + g.n, 0);
    const buffBox = el('div', 'po-status-buffs');
    buffBox.append(el('span', 'po-status-sub', `取得済みの強化（${total}）`));
    const chips = el('div', 'po-status-chips');
    if (!groups.length) chips.append(el('span', 'po-status-none', 'まだ強化はありません'));
    // 同じ種類・条件はまとめて合計表示（★は取得した中で最高のもの）
    groups.forEach(g => {
      const targets = buffTargets(g, rec);
      const chip = el('span', 'po-status-chip is-' + buffCategory(g) + ' is-q' + g.q + (targets.length ? '' : ' is-miss'));
      const condNote = TEMPLATES[g.t].cond && TEMPLATES[g.t].cond !== 'barrier' ? `（対象${targets.length}人）` : '';
      chip.append(el('b', '', `${TIER[g.q].label} ${buffName(g)}${g.n > 1 ? ' ×' + g.n : ''}`),
        el('span', '', buffShort(g) + (TOTAL_CAP[g.t] && g.v >= TOTAL_CAP[g.t] ? '（上限）' : '') + condNote));
      chips.append(chip);
    });
    buffBox.append(chips);
    wrap.append(buffBox);
    // build1643: 次の属性バリア階層と突破可否（buildで対策できるように先に知らせる）
    if (!(options && options.selecting)) {
      const warn = barrierStatusText(rec);
      if (warn) wrap.append(el('p', 'po-status-note po-barrier-warn' + (warn.includes('突破できません') ? ' is-danger' : ''), warn));
      const nextTxt = nextFloorPreviewText(rec);
      if (nextTxt) wrap.append(el('p', 'po-status-note po-variety-note', nextTxt));
    }
    const heal = Math.min(100, Math.round(clearHealRate(rec) * 100));
    wrap.append(el('p', 'po-status-note', options && options.selecting
      ? `※HPは階層クリア時の回復（最大HPの${heal}%）を反映済み`
      : `階層クリア時、最大HPの${heal}%を回復します`));
    return wrap;
  }
  function openStatus(){
    const rec = load();
    if (!isRunActive(rec)) return;
    openModal('status', sheet => {
      sheetHead(sheet, `PHASE ODYSSEY / FLOOR ${rec.current_floor}`, '現在の状態', '挑戦中は編成を変更できません。');
      sheet.append(buildStatusPanel(rec));
      const actions = el('div', 'po-sheet-actions');
      const ok = el('button', 'po-btn is-primary', '閉じる'); ok.type = 'button';
      ok.addEventListener('click', closeModal);
      actions.append(ok);
      sheet.append(actions);
    });
  }

  function openBuffSelect(){
    if (isTest()) return ;
    const rec = load();
    if (rec.run_status !== 'select') return;
    if (!screen() || !screen().classList.contains('active')) return; // 他画面へ移動済みなら出さない
    if (!rec.pending_choices.length) { rec.pending_choices = rollChoices(rec); save({ cloud:false }); }
    openModal('buff', sheet => {
      if (rec.skip_until > 0) {
        // build1813: スキップ券。踏破済みにした階層の強化を、1階ずつ続けて選ぶ
        const left = rec.skip_until - rec.current_floor + 1;
        sheetHead(sheet, `SKIP ${rec.current_floor} / ${rec.skip_until}　FLOOR ${rec.current_floor} CLEAR`, '強化を選択（スキップ）',
          `スキップした階層の強化を順番に選んでください（残り ${left} 回）`);
      } else {
      sheetHead(sheet, `FLOOR ${rec.current_floor} CLEAR`, '強化を選択', '次の階層へ進む前に、報酬を1つ選んでください');
      }
      // build1643: 次の属性バリア階層と突破可否を、強化を選ぶ前に見えるよう一番上に出す
      const warn = barrierStatusText(rec);
      if (warn) sheet.append(el('p', 'po-barrier-warn is-top' + (warn.includes('突破できません') ? ' is-danger' : ''), warn));
      // build1679: ★UPの理由と、次の階層のお題・異常
      const lb = rec.last_bonus;
      if (lb && toInt(lb.floor, 0) === rec.current_floor && lb.bump) {
        const why = [lb.anomaly ? '異常を突破' : '', lb.challenge ? 'SUB MISSION達成' : ''].filter(Boolean).join('・');
        sheet.append(el('p', 'po-variety-note is-bonus', `${why}！ 強化の★が${lb.bump}段階アップ`));
      }
      // スキップ中（最後の1回以外）は、戦わない階層のお題を出さない
      const skipping = rec.skip_until > 0 && rec.current_floor < rec.skip_until;
      const nextTxt = skipping ? '' : nextFloorPreviewText(rec);
      if (nextTxt) sheet.append(el('p', 'po-variety-note', nextTxt));
      sheet.append(el('p', 'po-buff-cap-guide', '一部の強化には効果上限があります。上限到達後も選択は可能ですが、効果はそれ以上増えません。'));
      const cards = el('div', 'po-buff-cards');
      rec.pending_choices.forEach((b, index) => {
        const tpl = TEMPLATES[b.t];
        if (!tpl) return;
        const targets = buffTargets(b, rec);
        const miss = !!tpl.cond && tpl.cond !== 'barrier' && !targets.length;
        const card = el('button', 'po-buff-card is-' + tpl.cat + ' is-q' + b.q + (miss ? ' is-miss' : ''));
        card.type = 'button';
        const art = el('span', 'po-buff-art');
        const img = el('img'); img.src = ICON[tpl.cat]; img.alt = '';
        art.append(img, el('span', 'po-buff-tier', TIER[b.q].label));
        const copy = el('span', 'po-buff-copy');
        const meta = el('span', 'po-buff-cat', CATEGORY_LABEL[tpl.cat] + '　' + TIER[b.q].name + (tpl.once ? '　使い切り' : ''));
        copy.append(meta);
        copy.append(el('strong', 'po-buff-name', tpl.name(b.c)));
        copy.append(el('span', 'po-buff-desc', tpl.desc(b.v, b.c)));
        // 表示のみ：効果上限に対する現在値と選択後の実効値。
        // 強化の選択可否・抽選・保存・実際の効果計算は一切変更しない。
        if (Object.prototype.hasOwnProperty.call(TOTAL_CAP, b.t)) {
          const cap = TOTAL_CAP[b.t];
          const existing = Math.max(0, Math.round(sumOf(b.t, rec) * 100));
          const before = Math.min(cap, existing);
          const after = Math.min(cap, existing + (Number(b.v) || 0));
          const reached = after >= cap;
          const alreadyMax = before >= cap;
          const limitLine = el('span', 'po-buff-limit' + (alreadyMax ? ' is-maxed' : reached ? ' is-reaching' : ''));
          limitLine.append(el('span', 'po-buff-limit-values', `現在 ${before}% → ${after}% / 上限 ${cap}%`));
          if (reached) limitLine.append(el('b', 'po-buff-limit-max', 'MAX'));
          if (alreadyMax) limitLine.append(el('small', 'po-buff-limit-note', '効果は上限到達済み（選択可能）'));
          copy.append(limitLine);
        }
        if (tpl.cond === 'barrier') {
          const ok = partyBreaksBarrier(b.c, rec);
          copy.append(el('span', 'po-buff-target' + (ok ? ' is-miss' : ''), ok ? '編成で突破済みの属性です' : '対象：味方全員（編成では突破できない属性）'));
        } else if (tpl.cond) {
          const names = targets.map(id => (getChar(id) || {}).name || '').filter(Boolean);
          copy.append(el('span', 'po-buff-target' + (miss ? ' is-miss' : ''), miss ? '対象：編成内にいません' : `対象：${names.join('・')}`));
        }
        card.append(art, copy);
        card.addEventListener('click', () => chooseBuff(index), { once:true });
        cards.append(card);
      });
      sheet.append(cards);
      // 選択前に今の戦力を確認できるよう、味方の状態は折りたたみで添える
      const details = el('details', 'po-status-details');
      details.open = true;
      const summaryEl = el('summary', '', '味方の状態・取得済みの強化を確認');
      details.append(summaryEl, buildStatusPanel(rec, { selecting:true }));
      sheet.append(details);
      const nextFloor = rec.current_floor + 1;
      if (skipping) { sheet.append(el('p', 'po-sheet-foot', `スキップ：FLOOR ${rec.skip_until} まで踏破済み　続けて強化を選びます`)); return; }
      const next = el('p', 'po-sheet-foot' + (isBossFloor(nextFloor) ? ' is-boss' : ''), isBossFloor(nextFloor)
        ? `次の階層：FLOOR ${nextFloor}　BOSS「${bossForFloor(nextFloor, rec).name}」`
        : `次の階層：FLOOR ${nextFloor}　HP・ULTは引き継がれます`);
      sheet.append(next);
    });
  }
  function chooseBuff(index){
    const rec = load();
    const b = rec.pending_choices[index];
    if (rec.run_status !== 'select' || !b || !TEMPLATES[b.t]) return;
    const pickedBuff = Object.assign({}, b);
    if (pickedBuff.t === 'heal_now') { // 即時回復：その場で適用（戦闘不能も復帰）
      rec.selected_members.forEach(id => {
        const cur = clamp01(rec.hp_state[id] == null ? 1 : rec.hp_state[id]);
        rec.hp_state[id] = clamp01(cur + pickedBuff.v / 100);
      });
      pickedBuff.used = true;
    }
    if (pickedBuff.t === 'ult_max_next') rec.next_ult_max = true;
    rec.build_list.push(pickedBuff);
    rec.pending_choices = [];
    rec.current_floor += 1;
    rec.run_status = 'ready';
    // build1813: スキップ中は、踏破済みにした階まで続けて強化を選ぶ
    if (rec.skip_until > 0) {
      if (rec.current_floor <= rec.skip_until) {
        rec.run_status = 'select';
        rec.pending_choices = rollChoices(rec);
        save({ cloud:false });
        closeModal();
        render();
        setTimeout(openBuffSelect, 120);
        return;
      }
      const skipped = rec.skip_until;
      rec.skip_until = 0;
      const prevBest = rec.best_floor;
      rec.best_floor = Math.max(rec.best_floor, skipped);
      save();
      closeModal();
      render();
      if (rec.best_floor > prevBest) { const party = rec.selected_members.slice(); setTimeout(() => { submitBestFloor(party); }, 0); }
      notify(`スキップ完了！ ${skipped}階層分の強化を獲得。FLOOR ${rec.current_floor}から挑戦できます`);
      return;
    }
    save();
    closeModal();
    render();
    notify(`強化「${buffName(pickedBuff)}」${TIER[pickedBuff.q].label} を獲得。FLOOR ${rec.current_floor}へ進めます`);
  }

  // ------------------------------------------------------------
  // build1813: 位相回遊スキップ券
  //  ・使えるのは挑戦の最初だけ：未開始（編成を選んで開始と同時に）／FLOOR 1 で強化をまだ持っていない挑戦中
  //  ・ルーレット（抽選・チケット消費はサーバー）で 10/20/30/40 のどれかが決まり、その階まで踏破済みになる
  //  ・踏破済みにした階の数だけ、強化（3択）を続けて選ぶ。HP・ULTは開始時のまま
  // ------------------------------------------------------------
  function canSkipNow(rec){
    const r = rec || load();
    if (!isRunActive(r)) return true;
    return r.current_floor === 1 && !r.build_list.length && !r.skip_until && ['ready', 'suspended'].includes(r.run_status);
  }
  let skipOwned = 0;
  let skipSilverOwned = 0;
  let skipGoldOwned = 0;
  function refreshSkipOwned(){
    const T = window.ItemTickets;
    if (!T) return;
    T.fetchCounts().then(() => {
      skipSilverOwned = T.getCount('phase_skip_ticket_silver');
      skipGoldOwned = T.getCount('phase_skip_ticket_gold');
      skipOwned = skipSilverOwned + skipGoldOwned;
      renderSkipButton();
    }).catch(() => {});
  }
  function ensureSkipStyle(){
    if (document.getElementById('po-skip-style-v1813')) return;
    const st = document.createElement('style');
    st.id = 'po-skip-style-v1813';
    st.textContent = `
      #screen-phase-odyssey .po-skip-btn{display:flex;align-items:center;justify-content:center;gap:6px;margin:8px auto 0;padding:5px 14px 5px 6px;
        border-radius:999px;border:1px solid rgba(214,189,138,.9);background:linear-gradient(180deg,#fffaf0,#f3e7cc);cursor:pointer;
        font:600 11px/1.3 'Noto Serif JP',serif;color:#4a3a5c;letter-spacing:.05em;box-shadow:0 2px 6px rgba(39,43,82,.16)}
      #screen-phase-odyssey .po-skip-btn img{width:34px;height:34px;object-fit:contain;margin:-6px 0;filter:drop-shadow(0 1px 2px rgba(0,0,0,.2))}
      #screen-phase-odyssey .po-skip-btn b{font-weight:700;color:#7a5a20}
      #screen-phase-odyssey .po-skip-btn[hidden]{display:none}
      #phase-odyssey-layer .po-sheet-actions.is-stack{flex-wrap:wrap}
      #phase-odyssey-layer .po-sheet-actions.is-stack .po-btn.is-primary{order:-1;flex:1 1 100%}
      #phase-odyssey-layer .po-sheet-actions.is-stack .po-btn{flex:1 1 0}
    `;
    document.head.appendChild(st);
  }
  function renderSkipButton(){
    const root = screen();
    if (!root) return;
    // Keep the skip-ticket control in the persistent start dock, not under the
    // growing party panel. On iPhone SE the party panel can be clipped.
    const dock = root.querySelector('.po-start-dock');
    const start = dock && dock.querySelector('[data-po-start]');
    if (!dock || !start) return;
    let row = root.querySelector('[data-po-skip-row]');
    if (!row) {
      ensureSkipStyle();
      row = el('div', 'po-skip-row');
      row.dataset.poSkipRow = '1';
      const makeBtn = (tier, label, floors) => {
        const btn = el('button', `po-skip-btn is-${tier}`);
        btn.type = 'button';
        btn.dataset.poSkip = tier;
        btn.innerHTML = `<img src="images/item_phase_skip_ticket_${tier}.webp" alt=""><span><strong>${label}</strong><small>${floors}</small></span><b>×0</b>`;
        btn.addEventListener('click', () => offerSkip(tier));
        return btn;
      };
      row.append(makeBtn('silver', 'スキップ券（銀）', '10 / 20 / 30 / 40F'));
      row.append(makeBtn('gold', 'スキップ券（金）', '30 / 40 / 50F'));
    }
    if (row.parentNode !== dock || row.nextElementSibling !== start) dock.insertBefore(row, start);
    const rec = load();
    const show = skipOwned > 0 && canSkipNow(rec);
    row.hidden = !show;
    if (!show) return;
    const silverBtn = row.querySelector('[data-po-skip="silver"]');
    const goldBtn = row.querySelector('[data-po-skip="gold"]');
    if (silverBtn) {
      const n = skipSilverOwned;
      silverBtn.disabled = n <= 0;
      silverBtn.classList.toggle('is-empty', n <= 0);
      const badge = silverBtn.querySelector('b'); if (badge) badge.textContent = `×${n}`;
    }
    if (goldBtn) {
      const n = skipGoldOwned;
      goldBtn.disabled = n <= 0;
      goldBtn.classList.toggle('is-empty', n <= 0);
      const badge = goldBtn.querySelector('b'); if (badge) badge.textContent = `×${n}`;
    }
  }
  async function offerSkip(tier){
    if(isTest())return;
    const T = window.ItemTickets;
    if (!T) { notify('スキップ券を使用できません'); return; }
    if (!tier) tier = skipGoldOwned > 0 ? 'gold' : 'silver';
    const ownCount = tier === 'gold' ? skipGoldOwned : skipSilverOwned;
    if (ownCount <= 0) { notify(`スキップ券（${tier === 'gold' ? '金' : '銀'}）を所持していません`); return; }
    const rec = load();
    if (!canSkipNow(rec)) {
      notify(rec.skip_until ? 'スキップの強化選択中です' : 'スキップ券は挑戦の最初（FLOOR 1・強化なし）にだけ使えます。挑戦を終了すると使えるようになります');
      if (rec.run_status === 'select') setTimeout(openBuffSelect, 200);
      return;
    }
    if (!isRunActive(rec)) {
      const party = rec.draft_members.filter(isOwned).slice(0, PARTY_SIZE);
      if (party.length !== PARTY_SIZE) {
        notify('「挑戦開始」から出撃メンバー3人を選ぶと、開始時にスキップ券を使えます');
        return;
      }
      const names = party.map(id => (getChar(id) || {}).name || '').filter(Boolean).join('・');
      const ok = await askConfirm('PHASE ODYSSEY / SKIP', 'スキップして挑戦開始',
        `${names}\nこの3人で挑戦を開始し、スキップ券を使います。\n開始後は敗北するまで編成を変更できません。`, '開始する');
      if (!ok) return;
      return runSkip(party, tier);
    }
    return runSkip(null, tier);
  }
  // party: 未開始ならこの3人でrunを開始してからスキップ。null＝FLOOR 1 の挑戦中runに適用。
  async function runSkip(party, tier){
    if(isTest())return false;
    const T = window.ItemTickets;
    if (!T) return false;
    let snapshot = null;
    if (party) {
      // チケットの抽選・消費より前にrunを作る。ルーレットを回さずにやめた時は、開始前の状態へ戻す
      if (!isRunActive(load())) {
        snapshot = JSON.stringify(load());
        if (!startRun(party)) { notify('挑戦を開始できませんでした'); return false; }
      }
      render();
    }
    let applied = false;
    // サーバーの結果が届いた時点で保存する（演出中にアプリが落ちても、再開時に強化選択から続けられる）
    const apply = floor => {
      const rec = load();
      if (!floor || floor < 1 || !isRunActive(rec) || rec.current_floor !== 1 || rec.build_list.length) return;
      rec.skip_until = Math.max(1, toInt(floor, 1));
      rec.run_status = 'select';
      rec.pending_choices = rollChoices(rec);
      rec.last_bonus = null;
      save();
      applied = true;
    };
    const floor = await T.spinPhaseSkip(tier, apply);
    if (!applied && floor) apply(floor);
    if (!applied) {
      if (snapshot) {
        const rec = load();
        if (rec.current_floor === 1 && !rec.build_list.length && !rec.skip_until) {
          try { record = normalize(JSON.parse(snapshot)); save({ cloud:false }); } catch (_) {}
        }
      }
      render();
      refreshSkipOwned();
      return false;
    }
    render();
    refreshSkipOwned();
    setTimeout(openBuffSelect, 150);
    return true;
  }

  // ------------------------------------------------------------
  // run操作
  // ------------------------------------------------------------
  function startRun(partyIds){
    const rec = load();
    const members = uniqIds(partyIds).filter(isOwned);
    if (members.length !== PARTY_SIZE || isRunActive(rec)) return false;
    rec.run_status = 'ready';
    rec.current_floor = 1;
    rec.selected_members = members.slice(0, PARTY_SIZE);
    rec.draft_members = rec.selected_members.slice();
    rec.build_list = [];
    rec.pending_choices = [];
    rec.hp_state = Object.fromEntries(rec.selected_members.map(id => [id, 1]));
    rec.ult_state = Object.fromEntries(rec.selected_members.map(id => [id, 0]));
    rec.last_result = null;
    rec.run_seed = 1 + Math.floor(Math.random() * 2147483646);
    rec.runs_started += 1;
    rec.run_started_at = new Date().toISOString();
    rec.variety = VARIETY_VERSION; // build1679: 新しく始めたrunだけ、お題・異常あり
    rec.last_bonus = null;
    save();
    return true;
  }
  // 戦闘画面（共通パーティ選択）を開く。
  //  ・未開始：FLOOR 1 の共通パーティ選択で所持キャラから3人を自由に編成（前回の3人を初期配置）
  //  ・挑戦中：runの3人で固定された編成画面
  function openBattle(){
    if(isTest()) return;
    const rec = load();
    if (rec.run_status === 'select') { openBuffSelect(); return; }
    if (typeof window.openShootingEvent !== 'function') { notify('戦闘エンジンの準備が完了していません'); return; }
    const floor = isRunActive(rec) ? rec.current_floor : 1;
    closeModal();
    window.__shootingReturnContext = { type:'phaseOdyssey' };
    try { window.openShootingEvent({ stageId: stageIdForFloor(floor) }); }
    catch (err) {
      window.__shootingReturnContext = null;
      console.error('[phase odyssey] battle open failed', err);
      notify('戦闘画面を開けませんでした');
    }
  }
  function onStartPressed(){ openBattle(); }
  // 共通パーティ選択の初期配置（未開始時のみ）。所持していないキャラは外す。
  function getDraftMembers(){
    const rec = load();
    return isRunActive(rec) ? [] : rec.draft_members.filter(isOwned).slice(0, PARTY_SIZE);
  }
  // 共通パーティ選択の「戦闘開始」から呼ばれる。未開始なら確認のうえrunを開始し、出撃を確定する。
  async function prepareBattle(floor, partyIds){
    if (isTest()) {
      const party=uniqIds(partyIds);
      if (!testAllowed() || testSession.owner !== userId() || Number(floor)!==testSession.floor || party.length!==PARTY_SIZE || !party.every(isOwned)) {
        notify('管理者認証または3人編成を確認してください'); return false;
      }
      const rec=testRecord;
      rec.selected_members=party.slice();
      rec.current_floor=testSession.floor;
      rec.build_list=buildTestBuffs(rec,testSession.preset);
      rec.hp_state=Object.fromEntries(party.map(id=>[id,1]));
      rec.ult_state=Object.fromEntries(party.map(id=>[id,0]));
      rec.run_status='battle';
      return true;
    }
    const rec = load();
    const party = uniqIds(partyIds);
    if (!isRunActive(rec)) {
      if (toInt(floor, 0) !== 1 || party.length !== PARTY_SIZE || !party.every(isOwned)) {
        notify('出撃メンバーを3人選択してください');
        return false;
      }
      const names = party.map(id => (getChar(id) || {}).name || '').filter(Boolean).join('・');
      // build1813: スキップ券を持っていれば、開始時に券種を選べる
      let silverOwned = 0, goldOwned = 0;
      try {
        if (window.ItemTickets) {
          await window.ItemTickets.fetchCounts();
          silverOwned = window.ItemTickets.getCount('phase_skip_ticket_silver');
          goldOwned = window.ItemTickets.getCount('phase_skip_ticket_gold');
        }
      } catch (_) {}
      const options = [];
      if (silverOwned > 0) options.push(['skip_silver', `スキップ券（銀） ×${silverOwned}`]);
      if (goldOwned > 0) options.push(['skip_gold', `スキップ券（金） ×${goldOwned}`]);
      options.push(['start', '挑戦する']);
      const choice = await askChoice('PHASE ODYSSEY / START', '挑戦開始',
        `${names}
この3人で FLOOR 1 から挑戦します。
開始後は敗北するまで編成を変更できません。`,
        options);
      if (!choice) return false;
      if (choice === 'skip_silver' || choice === 'skip_gold') {
        const chosenTier = choice === 'skip_gold' ? 'gold' : 'silver';
        // 戦闘画面を閉じて位相回遊の画面に戻り、そこでルーレットと強化選択を行う
        rec.draft_members = party.slice();
        save({ cloud:false });
        setTimeout(async () => {
          try { if (typeof window.closeShootingEvent === 'function') await window.closeShootingEvent(); } catch (_) {}
          open();
          setTimeout(() => { runSkip(party, chosenTier); }, 280);
        }, 0);
        return false;
      }
      if (!startRun(party)) { notify('挑戦を開始できませんでした'); return false; }
    }
    return beginFloor(floor, party);
  }
  function retireRun(){
    if(isTest())return;
    const rec = load();
    if (!isRunActive(rec)) return;
    confirmDialog('PHASE ODYSSEY / RETIRE', '挑戦を終了', `現在の挑戦（FLOOR ${rec.current_floor}）を終了します。\n取得した強化は失われ、次回は FLOOR 1 からになります。\n最高到達記録は保持されます。`, '終了する', () => {
      const cur = load();
      cur.last_result = { floor: cur.current_floor, win:false, retired:true, cleared: Math.max(0, cur.current_floor - (cur.run_status === 'select' ? 0 : 1)), at:new Date().toISOString() };
      cur.draft_members = cur.selected_members.slice();
      cur.run_status = 'ended';
      cur.current_floor = 0;
      cur.selected_members = [];
      cur.build_list = [];
      cur.hp_state = {};
      cur.ult_state = {};
      cur.pending_choices = [];
      save();
      queueRunReward(cur, cur.last_result.cleared);
      render();
      notify('挑戦を終了しました');
    });
  }

  // ------------------------------------------------------------
  // 戦闘中バッジ（バリア残量。階層は上部のプレートに表示）
  // ------------------------------------------------------------
  function renderBattleBadge(pulse){
    const root = document.getElementById('shooting-event-root');
    if (!root) return;
    let badge = root.querySelector('.po-battle-badge');
    if (!battle) { if (badge) badge.remove(); return; }
    if (!badge) {
      badge = el('div', 'po-battle-badge');
      badge.setAttribute('aria-hidden', 'true');
      badge.append(el('span', 'po-battle-shield'));
      root.append(badge);
    }
    const shield = badge.querySelector('.po-battle-shield');
    shield.textContent = battle.shield > 0 ? `BARRIER ${Math.round(battle.shield)}` : '';
    shield.hidden = !(battle.shield > 0);
    if (pulse) { badge.classList.remove('is-pulse'); void badge.offsetWidth; badge.classList.add('is-pulse'); }
  }

  // ------------------------------------------------------------
  // build1689: 最高到達階ランキング（全国／フレンド）
  //  記録はサーバーの phase_odyssey_records（submit_phase_odyssey_best）へ送る。
  //  送るのは「最高到達階が上がった時」と「画面を開いた時（既存プレイヤーの記録の取り込み）」。
  // ------------------------------------------------------------
  // 各挑戦終了ごとに1回。ローカルの送信待ちはサーバーの受領台帳で冪等に処理。
  const RUN_REWARD_QUEUE = 'zeraphia_po_run_reward_pending_v1:';
  function queueRunReward(rec, cleared){
    if (isTest()) return ;
    if (!userId() || cleared < 30) return;
    const key = RUN_REWARD_QUEUE + userId();
    const token = [rec.run_seed, rec.runs_started, rec.run_started_at || 'legacy'].join('-');
    try {
      const q = JSON.parse(localStorage.getItem(key) || '[]');
      const list = Array.isArray(q) ? q : [];
      if (!list.some(x => x.token === token)) list.push({token, cleared});
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) { console.warn('[phase odyssey] run reward queued failed', e); }
    setTimeout(claimRunRewards, 250);
  }
  let claimingRunRewards = null;
  function claimRunRewards(){
    if (isTest()) return Promise.resolve(false);
    if (claimingRunRewards) return claimingRunRewards;
    const sb = rankClient(), uid = userId();
    if (!sb || !uid) return Promise.resolve(false);
    const key = RUN_REWARD_QUEUE + uid;
    let pending = [];
    try { pending = JSON.parse(localStorage.getItem(key) || '[]'); } catch (_) {}
    if (!Array.isArray(pending) || !pending.length) return Promise.resolve(false);
    claimingRunRewards = (async () => {
      // 最高階がサーバーに届いてから付与判定を実施する。
      await submitBestFloor();
      for (const item of pending) {
        const {data,error} = await sb.rpc('claim_phase_odyssey_run_reward', {p_run_token:item.token, p_cleared_floor:item.cleared});
        if (error || !data || !data.ok) throw error || new Error(data?.message || 'reward claim failed');
        if (data.granted) {
          notify('位相回遊・終了報酬：スキップ券（' + (item.cleared >= 50 ? '金' : '銀') + '）×1');
          window.dispatchEvent(new Event('zeraphia:inventory-refresh'));
          try { await window.ItemTickets?.fetchCounts?.(); } catch (_) {}
          refreshSkipOwned();
        }
        // RPC成功後に送信待ちから削除。再送でもサーバー側で二重付与しない。
        const latest = JSON.parse(localStorage.getItem(key) || '[]');
        localStorage.setItem(key, JSON.stringify((Array.isArray(latest) ? latest : []).filter(x => x.token !== item.token)));
      }
      return true;
    })().catch(e => {console.warn('[phase odyssey] run rewards pending',e);return false;})
      .finally(()=>{claimingRunRewards=null;});
    return claimingRunRewards;
  }
  const RANK_SENT_KEY = 'zeraphia_po_rank_sent_v1';
  const RANK_CACHE_MS = 60000;
  const rankCache = Object.create(null);
  let rankScope = 'friends';
  let rankSeq = 0;
  let rankSubmitting = null;
  function rankClient(){ const sb = window.zsSupabase; return sb && typeof sb.rpc === 'function' ? sb : null; }
  function rankSentFloor(){
    try { return toInt(localStorage.getItem(RANK_SENT_KEY + ':' + userId()), 0); } catch (_) { return 0; }
  }
  function submitBestFloor(partyIds){
    if (isTest()) return Promise.resolve(false);
    const uid = userId();
    const sb = rankClient();
    const rec = load();
    const best = toInt(rec.best_floor, 0);
    if (!uid || !sb || best <= 0 || best <= rankSentFloor()) return Promise.resolve(false);
    if (rankSubmitting) return rankSubmitting;
    const party = uniqIds(Array.isArray(partyIds) && partyIds.length ? partyIds
      : (rec.selected_members.length ? rec.selected_members : rec.draft_members)).slice(0, PARTY_SIZE);
    rankSubmitting = Promise.resolve()
      .then(() => sb.rpc('submit_phase_odyssey_best', { p_user_id: uid, p_best_floor: best, p_party_ids: party }))
      .then(res => {
        if (res && res.error) throw res.error;
        try { localStorage.setItem(RANK_SENT_KEY + ':' + uid, String(best)); } catch (_) {}
        Object.keys(rankCache).forEach(k => delete rankCache[k]);
        void claimFirstRewards();
        return true;
      })
      .catch(err => { console.warn('[phase odyssey] ranking submit failed', err); return false; })
      .finally(() => { rankSubmitting = null; });
    return rankSubmitting;
  }
  async function fetchRanking(scope){
    const uid = userId();
    const sb = rankClient();
    if (!uid || !sb) throw new Error('offline');
    const res = scope === 'national'
      ? await sb.rpc('get_phase_odyssey_national_ranking', { p_user_id: uid, p_limit: 100 })
      : await sb.rpc('get_phase_odyssey_friend_ranking', { p_user_id: uid });
    if (res && res.error) throw res.error;
    const rows = Array.isArray(res && res.data) ? res.data : [];
    // 既存ランキングとは別の読み取り専用RPC。失敗しても階層ランキングは表示する。
    try {
      const detailRes = await sb.rpc('get_phase_odyssey_ranking_party_details', { p_user_id: uid, p_scope: scope });
      if (!detailRes.error && Array.isArray(detailRes.data)) {
        const details = new Map(detailRes.data.map(x => [String(x.user_id || '').toLowerCase(), x.party_details]));
        rows.forEach(r => { r.party_details = details.get(String(r.user_id || '').toLowerCase()) || []; });
      }
    } catch (err) { console.warn('[phase odyssey] ranking party details unavailable', err); }
    return rows;
  }
  function rankPanelSrc(id){
    const c = getChar(id);
    if (c && (c.panelImage || c.image)) return c.panelImage || c.image;
    const n = toInt(id, 0);
    return n > 0 ? 'images/chara_' + String(n).padStart(2, '0') + '_panel.webp' : '';
  }
  function showRankingParty(row) {
    document.querySelector('.po-ranking-party-overlay')?.remove();
    const overlay = el('div', 'po-ranking-party-overlay');
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'ランキング編成詳細');
    const shade = el('div', 'po-ranking-party-shade');
    const sheet = el('div', 'po-ranking-party-sheet');
    sheet.append(el('div', 'po-ranking-party-kicker', 'PHASE ODYSSEY / PARTY'));
    sheet.append(el('h3', 'po-ranking-party-title', String(row.display_name || 'Player')));
    sheet.append(el('div', 'po-ranking-party-floor', 'BEST FLOOR ' + toInt(row.best_floor, 0)));
    const close = el('button', 'po-ranking-party-close', '×'); close.type = 'button'; close.setAttribute('aria-label','閉じる');
    const dismiss = () => overlay.remove();
    close.addEventListener('click', dismiss); shade.addEventListener('click', dismiss);
    sheet.append(close);
    const units = el('div', 'po-ranking-party-units');
    const ids = Array.isArray(row.party_ids) ? row.party_ids.slice(0, PARTY_SIZE) : [];
    const details = Array.isArray(row.party_details) ? row.party_details : [];
    ids.forEach((id, i) => {
      const card = el('div', 'po-ranking-party-unit');
      // build2430: カードをタップすると、このプレイヤーのキャラ詳細を開く（js/sub_shot_lab.js）
      card.dataset.partyOwner = String(row.user_id || ''); card.dataset.partyOwnerName = String(row.display_name || ''); card.dataset.partyChara = String(Number(id));
      { const dd = details[i]; if (dd && Number(dd.id) === Number(id)) { if (dd.level != null) card.dataset.partyLevel = String(Number(dd.level)); if (dd.limitBreak != null) card.dataset.partyLb = String(Number(dd.limitBreak)); } }
      const img = el('img'); img.src = rankPanelSrc(id); img.alt = ''; img.loading = 'lazy';
      img.onerror = () => { img.style.visibility = 'hidden'; };
      card.append(img);
      const ch = getChar(id);
      card.append(el('strong', 'po-ranking-party-unit-name', String((ch && ch.name) || ('ID ' + id))));
      const d = details[i];
      const valid = d && Number(d.id) === Number(id) && d.level != null && d.limitBreak != null;
      const stats = el('span', 'po-ranking-party-unit-stats', valid ? 'Lv.' + Math.max(1, Number(d.level)) : '育成記録なし');
      if (valid && window.CharaCard) stats.insertAdjacentHTML('beforeend', '<br>' + window.CharaCard.gemsHTML(d.limitBreak)); // build2683: 凸は全画面で宝石
      card.append(stats);
      // build2430: サブはカードに出さない（タップしたキャラ詳細で見る）
      units.append(card);
    });
    if (!ids.length) units.append(el('p', 'po-ranking-party-missing', '編成記録がありません'));
    sheet.append(units);
    sheet.append(el('p', 'po-ranking-party-disclaimer', 'レベル・凸数は現在の育成状況です。到達当時の記録ではありません。'));
    overlay.append(shade, sheet); document.body.append(overlay);
    try { if (window.SubShotLab && typeof window.SubShotLab.fillSubLines === 'function') void window.SubShotLab.fillSubLines(overlay); } catch (_) {}
    close.focus({ preventScroll: true });
    overlay.addEventListener('keydown', e => { if (e.key === 'Escape') dismiss(); });
  }
  function rankRow(row, prevRank){
    const rank = toInt(row.rank_no, 0);
    const item = el('li', 'po-rank-row' + (row.is_me ? ' is-me' : '') + (rank >= 1 && rank <= 3 ? ' is-top is-top-' + rank : ''));
    if (prevRank && rank > prevRank + 1) item.classList.add('is-gap');
    const no = el('span', 'po-rank-no');
    const badge = el('b');
    badge.append(el('span', '', rank > 0 ? String(rank) : '-'));
    no.append(badge);
    item.append(no);
    const main = el('div', 'po-rank-main');
    const nameLine = el('div', 'po-rank-name');
    nameLine.append(el('span', 'po-rank-name-text', String(row.display_name || 'Player')));
    if (row.is_me) nameLine.append(el('em', 'po-rank-me', '自分'));
    main.append(nameLine);
    // build1712: 装備中の称号（サーバーが title_id を返せばそれを、無ければ user_id から取得）
    const titleSlot = el('span', 'zt-block-title');
    if (row.title_id) { titleSlot.setAttribute('data-title-id', String(row.title_id)); titleSlot.setAttribute('data-title-level', String(row.title_level || 1)); }
    else if (row.user_id) titleSlot.setAttribute('data-title-user', String(row.user_id));
    else if (row.is_me && window.ZeraphiaTitles) titleSlot.setAttribute('data-title-id', window.ZeraphiaTitles.getEquipped() || '');
    main.append(titleSlot);
    const party = el('div', 'po-rank-party');
    const ids = Array.isArray(row.party_ids) ? row.party_ids.slice(0, PARTY_SIZE) : [];
    for (let i = 0; i < PARTY_SIZE; i++) {
      const cell = el('span', 'po-rank-face');
      const src = ids[i] ? rankPanelSrc(ids[i]) : '';
      if (src) {
        const img = el('img');
        img.src = src; img.alt = ''; img.decoding = 'async'; img.loading = 'lazy';
        img.onerror = () => { img.remove(); cell.classList.add('is-empty'); };
        cell.append(img);
      } else cell.classList.add('is-empty');
      party.append(cell);
    }
    party.setAttribute('role', 'button');
    party.setAttribute('tabindex', '0');
    party.setAttribute('aria-label', '編成と育成状況を確認');
    party.classList.add('po-rank-party-open');
    const openParty = () => showRankingParty(row);
    party.addEventListener('click', openParty);
    party.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openParty(); } });
    main.append(party);
    item.append(main);
    const floor = el('div', 'po-rank-floor');
    floor.append(el('strong', '', String(toInt(row.best_floor, 0))), el('small', '', 'F'));
    item.append(floor);
    return item;
  }
  function renderRankingList(sheet, scope, state, rows){
    const list = sheet.querySelector('[data-po-rank-list]');
    if (!list) return;
    list.textContent = '';
    list.dataset.state = state;
    if (state === 'loading') { list.append(el('li', 'po-rank-msg', '読み込み中…')); return; }
    if (state === 'error') { list.append(el('li', 'po-rank-msg', 'ランキングを読み込めませんでした。\n通信状態を確認して、もう一度開いてください。')); return; }
    if (!rows.length) {
      list.append(el('li', 'po-rank-msg', scope === 'national'
        ? 'まだ記録がありません。'
        : 'まだ記録がありません。\nフレンドが位相回遊を進めると、ここに表示されます。'));
      return;
    }
    let prev = 0;
    rows.forEach(row => { list.append(rankRow(row, prev)); prev = toInt(row.rank_no, prev); });
    try { if (window.ZeraphiaTitles) void window.ZeraphiaTitles.decorate(list); } catch (_) {}
    const me = list.querySelector('.po-rank-row.is-me');
    list.scrollTop = 0;
    // 自分の行が見えない位置（全国の圏外など）にある時だけ、自分の行までスクロール
    if (me) requestAnimationFrame(() => {
      if (me.offsetTop + me.offsetHeight > list.clientHeight) list.scrollTop = Math.max(0, me.offsetTop - list.clientHeight / 2 + me.offsetHeight / 2);
    });
  }
  async function loadRanking(sheet, scope){
    const seq = ++rankSeq;
    sheet.querySelectorAll('[data-po-rank-tab]').forEach(btn => {
      const on = btn.dataset.poRankTab === scope;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const note = sheet.querySelector('[data-po-rank-note]');
    if (note) note.textContent = scope === 'national' ? '上位100位まで表示' : '自分とフレンドの記録';
    const cached = rankCache[scope];
    if (cached && Date.now() - cached.at < RANK_CACHE_MS) { renderRankingList(sheet, scope, 'ok', cached.rows); return; }
    renderRankingList(sheet, scope, 'loading', []);
    try {
      await submitBestFloor(); // 自分の最新記録を先に反映
      const rows = await fetchRanking(scope);
      rankCache[scope] = { at: Date.now(), rows };
      if (seq !== rankSeq || !sheet.isConnected) return;
      renderRankingList(sheet, scope, 'ok', rows);
    } catch (err) {
      console.warn('[phase odyssey] ranking failed', err);
      if (seq !== rankSeq || !sheet.isConnected) return;
      renderRankingList(sheet, scope, 'error', []);
    }
  }
  function openRanking(){
    openModal('ranking', sheet => {
      sheetHead(sheet, 'PHASE ODYSSEY / RANKING', '最高到達階ランキング');
      const tabs = el('div', 'po-rank-tabs');
      tabs.setAttribute('role', 'tablist');
      [['friends', 'フレンド'], ['national', '全国']].forEach(([key, label]) => {
        const b = el('button', 'po-rank-tab', label);
        b.type = 'button';
        b.dataset.poRankTab = key;
        b.setAttribute('role', 'tab');
        b.addEventListener('click', () => { if (rankScope !== key) { rankScope = key; loadRanking(sheet, key); } });
        tabs.append(b);
      });
      sheet.append(tabs);
      sheet.append(el('p', 'po-rank-note', ''));
      sheet.lastChild.dataset.poRankNote = '';
      const list = el('ol', 'po-rank-list');
      list.dataset.poRankList = '';
      sheet.append(list);
      sheet.append(el('p', 'po-sheet-foot po-rank-rule', '同じ階層なら、先に到達した人が上位です。'));
      const actions = el('div', 'po-sheet-actions');
      const ok = el('button', 'po-btn is-primary', '閉じる'); ok.type = 'button';
      ok.addEventListener('click', closeModal);
      actions.append(ok);
      sheet.append(actions);
      // 左右スワイプでも切り替え
      let sx = 0, sy = 0;
      list.addEventListener('touchstart', e => { const t = e.touches && e.touches[0]; if (t) { sx = t.clientX; sy = t.clientY; } }, { passive:true });
      list.addEventListener('touchend', e => {
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) < 46 || Math.abs(dx) <= Math.abs(dy) * 1.15) return;
        const next = dx < 0 ? 'national' : 'friends';
        if (next !== rankScope) { rankScope = next; loadRanking(sheet, next); }
      }, { passive:true });
      loadRanking(sheet, rankScope);
    });
  }

  // build1816: 初回突破報酬の一覧（表示用）。付与はサーバー（claim_phase_odyssey_first_rewards）で、内容はサーバーと揃える。
  const FIRST_REWARD_TABLE = Object.freeze([
    [10, 'レイドリセット券 ×1'],
    [20, '結晶 ×10'],
    [30, '結晶 ×10'],
    [40, '創世ptルーレット券（銀） ×1'],
    [50, '結晶 ×10'],
    [60, '結晶 ×10'],
    [70, '結晶 ×30'],
    [80, '結晶 ×10'],
    [90, '結晶 ×100'],
    ...Array.from({length:21}, (_, i) => {
      const floor = 100 + i * 10;
      const level = Math.floor((floor - 100) / 50);
      return [floor, floor % 50 === 0
        ? '称号「理を知る者 ' + ['I','II','III','IV','V'][level] + '」＋結晶 ×' + (floor === 300 ? 500 : 50)
        : '結晶 ×10'];
    })
  ]);
  function renderFirstRewards(root, rec){
    const box = root.querySelector('[data-po-rewards]');
    if (!box) return;
    const best = Math.max(0, toInt(rec.best_floor, 0));
    const got = FIRST_REWARD_TABLE.filter(([f]) => best >= f).length;
    const nextRow = FIRST_REWARD_TABLE.find(([f]) => best < f);
    // 挑戦ページにも「次の初回報酬」を1行で出し、タップで報酬一覧（ルールページ）へ
    const status = root.querySelector('.po-status');
    if (status) {
      let link = status.querySelector('[data-po-next-reward]');
      if (!link) {
        link = el('button', 'po-next-reward');
        link.type = 'button';
        link.dataset.poNextReward = '1';
        link.addEventListener('click', () => {
          gotoPage(1, true);
          setTimeout(() => {
            const target = root.querySelector('[data-po-rewards]');
            const page = target && target.closest('.po-page');
            if (target && page && page.classList.contains('is-vscroll')) page.scrollTo({ top: target.offsetTop - 6, behavior: 'smooth' });
            else if (target) target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }, 380);
        });
        status.append(link);
      }
      link.innerHTML = nextRow
        ? `<span>次の初回突破報酬</span><b>FLOOR ${nextRow[0]}</b><em>${nextRow[1]}</em><i aria-hidden="true">›</i>`
        : `<span>初回突破報酬</span><em>すべて獲得済み</em><i aria-hidden="true">›</i>`;
    }
    box.innerHTML =
      '<header class="po-section-head is-compact"><div><h2>初回突破報酬</h2><span class="po-section-en">FIRST CLEAR REWARD</span></div>' +
        `<span class="po-first-rewards-count">${got} / ${FIRST_REWARD_TABLE.length}</span></header>` +
      '<p class="po-first-rewards-note">各対象階層の初回突破時に1回だけ獲得できます（最高到達記録で判定）。100F以降は10Fごとに結晶10個、50Fごとの節目は称号＋結晶50個、300Fは称号＋結晶500個です。変更前に受取済みの階層は再付与されません。' +
        (nextRow ? `次の報酬：<b>FLOOR ${nextRow[0]}</b>` : 'すべて獲得済み') + '</p>' +
      '<ul class="po-first-rewards-list">' +
        FIRST_REWARD_TABLE.map(([f, label]) => {
          const done = best >= f;
          const isTitle = f >= 100 && f % 50 === 0;
          return `<li class="${done ? 'is-got' : ''}${isTitle ? ' is-title' : ''}${nextRow && nextRow[0] === f ? ' is-next' : ''}"><b>${f}F</b><span>${label}</span>${done ? '<i aria-label="獲得済み">✓</i>' : ''}</li>`;
        }).join('') +
      '</ul>';
  }

  // build1814: 初回報酬はサーバーに保存された最高到達階層で判定。
  const FIRST_REWARD_NAMES = Object.freeze({
    raid_reset_ticket:'レイドリセット券', gem:'結晶',
    genesis_roulette_ticket_silver:'創世ptルーレット券（銀）',
    phase_skip_ticket_silver:'位相スキップ券（銀）',
    phase_skip_ticket_gold:'位相スキップ券（金）',
    reason_knower:'称号「理を知る者」'
  });
  let firstRewardClaiming = null;
  function claimFirstRewards(){
    if (isTest()) return Promise.resolve(false);
    const sb = rankClient();
    if(!sb || !userId()) return Promise.resolve(false);
    if(firstRewardClaiming) return firstRewardClaiming;
    firstRewardClaiming = sb.rpc('claim_phase_odyssey_first_rewards').then(({data,error})=>{
      if(error) throw error;
      if(!data || data.ok === false) throw new Error(data?.message || '初回報酬を確認できませんでした');
      const items = Array.isArray(data.newRewards) ? data.newRewards : [];
      if(items.length){
        const lines=items.map(x=>'FLOOR '+x.floor+'：'+(FIRST_REWARD_NAMES[x.id]||x.id)+(x.type==='title' ? ' '+(['','I','II','III','IV','V'][Number(x.level)]||'') : ' ×'+x.qty));
        notify('初回突破報酬獲得！ '+lines.join(' / '));
        try { window.ZeraphiaTitles?.loadMine?.(true); } catch(_){}
        window.dispatchEvent(new Event('zeraphia:inventory-refresh'));
      }
      return true;
    }).catch(err=>{console.warn('[phase odyssey] first rewards pending:',err);return false;})
      .finally(()=>{firstRewardClaiming=null;});
    return firstRewardClaiming;
  }

  // ------------------------------------------------------------
  // 画面遷移
  // ------------------------------------------------------------
  function open(){
    if (isTest()) return;
    if (typeof window.requireChapter03ContentUnlock === 'function' && !window.requireChapter03ContentUnlock()) return;
    record = null; // アカウント切替・クラウド復元直後でも最新を読む
    const rec = load();
    // 戦闘画面はこの時点で閉じている。'battle'のまま戻った＝途中で中断された挑戦。
    if (rec.run_status === 'battle') { rec.run_status = 'suspended'; save({ cloud:false }); }
    battle = null;
    closeModal();
    if (typeof window.showMainTab === 'function') window.showMainTab('phase-odyssey');
    resetPager();
    render();
    requestAnimationFrame(layoutPager); // 画面の表示（active）反映後に、収まるかを判定し直す
    if (rec.run_status === 'select') setTimeout(openBuffSelect, 260);
    refreshSkipOwned(); // build1813: スキップ券の所持数
    setTimeout(claimRunRewards, 1100); // 終了報酬の未受領分を再試行
    setTimeout(() => { submitBestFloor().then(()=>claimFirstRewards()); }, 600); // build1814: 過去の最高記録も含め初回報酬を照合
  }
  function close(){
    closeModal();
    // 入口は巡行の左タブ。戻ると巡行画面（直前のカテゴリのまま）へ。
    if (typeof window.showMainTab === 'function') window.showMainTab('ninmu');
  }
  function openTestMenu(){
    if (!testAllowed() || isTest() || !screen()?.classList.contains('active')) return;
    if (modalLayer(false) && !modalLayer(false).hidden) return;
    openModal('dev-test', sheet=>{
      sheetHead(sheet,'DEVELOPER TEST / PHASE ODYSSEY','エクリプス 試遊','通常の進行・報酬・戦績には反映されません。');
      const form=el('div','po-test-form');
      form.style.cssText='display:grid;gap:9px;margin-top:14px;overflow:auto;min-height:0;';
      const field=(label,values,initial)=>{
        const row=el('label','',label); row.style.cssText='display:grid;gap:4px;font-size:12px;';
        const select=el('select',''); select.style.cssText='width:100%;min-height:38px;padding:6px 10px;font:inherit;color:#392d45;background:#fffdf8;border:1px solid #b08a49;';
        values.forEach(([value,text])=>{const o=el('option','',text);o.value=value;select.append(o);});
        select.value=initial;row.append(select);form.append(row);return select;
      };
      const floor=field('階層',testFloors.map(f=>[String(f),f+'F　エクリプス']),String(lastTestFloor));
      const strength=field('位相強化',Object.entries(testPresets).map(([k,v])=>[k,v.label]),lastTestPreset);
      const preview=el('p','po-sheet-foot'); preview.style.whiteSpace='pre-line';form.append(preview);
      const update=()=>{
        const {n,q}=testPresets[strength.value]; const k=q-1;
        preview.textContent=n?`共通ATK +${n*[9,12,14][k]}% ／ HP +${n*[10,13,15][k]}%\nULT回収 +${n*[12,17,20][k]}% ／ 軽減 ${Math.min(40,n*[6,8,10][k])}%\n属性・ショット強化、バリア、移動等も適用。HP満タン開始。`:'通常育成値のみ。HP満タン・ULT 0から開始。';
      };
      strength.addEventListener('change',update);update();sheet.append(form);
      const actions=el('div','po-sheet-actions');
      const cancel=el('button','po-btn','閉じる');cancel.type='button';cancel.onclick=closeModal;
      const start=el('button','po-btn is-primary','編成へ');start.type='button';start.onclick=()=>{
        if(!testAllowed()||isTest())return;
        const f=Number(floor.value), preset=strength.value;
        if(!testFloors.includes(f)||!testPresets[preset])return;
        if(!window.ShootingCoreReady || typeof window.openShootingEvent!=='function'){notify('戦闘エンジンの準備中です');return;}
        const normal=load();
        testRecord=blankRecord();testRecord.draft_members=(normal.selected_members.length?normal.selected_members:normal.draft_members).slice();
        lastTestFloor=f;lastTestPreset=preset;
        testSession={floor:f,preset,owner:userId()};
        closeModal();window.__shootingReturnContext={type:'phaseOdysseyTest'};
        try{window.openShootingEvent({stageId:stageIdForFloor(f)});}
        catch(err){console.error('[phase test]',err);endTest();window.__shootingReturnContext=null;notify('試遊を開けませんでした');}
      };
      actions.append(cancel,start);sheet.append(actions);
    });
    const layer=modalLayer(false);if(layer)layer.style.zIndex='410200';
  }
  function endTest(){
    testSession=null;testRecord=null;battle=null;closeModal();
    const layer=modalLayer(false);if(layer)layer.style.removeProperty('z-index');
    if(typeof window.showMainTab==='function') window.showMainTab('phase-odyssey');
    render();requestAnimationFrame(layoutPager);
    setTimeout(()=>{if(!isTest())openTestMenu();},0);
  }
  function bindTestGesture(root){
    let taps=0,last=0,down=null,awaitAuth=false;
    const decorative=root.querySelector('.po-hero-art');
    if(decorative)decorative.style.pointerEvents='none';
    function inTitle(e){
      if(!root.classList.contains('active')||isTest()||document.querySelector('#shooting-event-root.open')||document.querySelector('#sasaphia-admin-auth.show,#sasaphia-admin-panel.show')||(modalLayer(false)&&!modalLayer(false).hidden))return false;
      const title=root.querySelector('.po-title-row');if(!title)return false;
      const r=title.getBoundingClientRect();
      if(r.width<=0||r.height<=0||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return false;
      // Do not steal actual buttons/links. Decorative covering elements are OK.
      const target=e.target instanceof Element?e.target:null;
      return !target?.closest('button,a,input,select,[role="button"]');
    }
    function press(e){if(e.isPrimary===false||e.button>0)return;down=inTitle(e)?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;}
    function release(e){
      const d=down;down=null;
      if(!d||d.id!==e.pointerId||Math.hypot(e.clientX-d.x,e.clientY-d.y)>12||!inTitle(e))return;
      const now=Date.now();if(now-last>5000)taps=0;last=now;
      if(++taps<7)return;taps=0;
      if(testAllowed())openTestMenu();else {awaitAuth=true;window.SasaphiaAdmin?.openAuth?.();}
    }
    // Window capture + geometry, rather than an overlay hit target, works even if the title's decorative layer receives the touch.
    window.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')press(e);},{capture:true,passive:true});
    window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch')release(e);},{capture:true,passive:true});
    // iOS: use touch events directly so cancelled synthesized clicks cannot lose taps.
    const touchPoint=(e,t)=>({clientX:t.clientX,clientY:t.clientY,pointerId:t.identifier,target:e.target});
    window.addEventListener('touchstart',e=>{if(e.touches.length===1)press(touchPoint(e,e.touches[0]));else down=null;},{capture:true,passive:true});
    window.addEventListener('touchend',e=>{if(!e.touches.length&&e.changedTouches.length===1)release(touchPoint(e,e.changedTouches[0]));else down=null;},{capture:true,passive:true});
    window.addEventListener('touchcancel',()=>{down=null;},{capture:true,passive:true});
    window.addEventListener('pointercancel',e=>{if(e.pointerType!=='touch')down=null;},{capture:true,passive:true});
    window.addEventListener('sasaphia-admin-mode-changed',e=>{if(awaitAuth&&e.detail?.enabled){awaitAuth=false;setTimeout(openTestMenu,80);}});
  }
  function init(){
    const root = screen();
    if (!root || root.dataset.poBound === 'true') return;
    root.dataset.poBound = 'true';
    bindTestGesture(root);
    root.querySelector('[data-po-slots]')?.addEventListener('click', e => {
      if (!e.target.closest('.po-slot')) return;
      if (isRunActive(load())) { openStatus(); return; } // 挑戦中は状態確認（編成は固定）
      openBattle(); // 共通パーティ選択で編成
    });
    root.querySelector('[data-po-start]')?.addEventListener('click', onStartPressed);
    root.querySelector('[data-po-retire]')?.addEventListener('click', retireRun);
    root.querySelector('[data-po-back]')?.addEventListener('click', close);
    root.querySelector('[data-po-ranking]')?.addEventListener('click', openRanking); // build1689
    root.querySelector('.po-best-plate')?.addEventListener('click', openRanking);
    bindPager(root);
    render();
  }

  // build1643: ボス戦以外の背景（battle_bg_01〜03）をシャッフルで配る。
  //  3枚を混ぜた山から順に引き、山が尽きたら混ぜ直す（直前と同じ背景が続かないようにする）。
  //  同じ階層を開き直した時（編成画面→戦闘、再開など）は同じ背景のまま。
  const BG_COUNT = 3;
  let bgBag = [];
  let bgLast = 0;
  const bgByFloor = new Map();
  function pickBackground(floor){
    const f = toInt(floor, 0);
    if (bgByFloor.has(f)) return bgByFloor.get(f);
    if (!bgBag.length) {
      bgBag = Array.from({ length: BG_COUNT }, (_, i) => i + 1);
      for (let i = bgBag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bgBag[i], bgBag[j]] = [bgBag[j], bgBag[i]]; }
      if (bgBag[0] === bgLast && bgBag.length > 1) [bgBag[0], bgBag[1]] = [bgBag[1], bgBag[0]];
    }
    const n = bgBag.shift();
    bgLast = n;
    bgByFloor.set(f, n);
    if (bgByFloor.size > 30) bgByFloor.delete(bgByFloor.keys().next().value);
    return n;
  }

  window.PhaseOdyssey = Object.freeze({
    pickBackground, isTest, testStrengthLabel, endTest, openTestMenu,
    STAGE_PREFIX, TEMPLATES,
    isStageId, stageIdForFloor, getRunMembers, applyToProfile, getCarryover, onBattleReset,
    modifyIncomingDamage, onDamageTaken, getUltGainMultiplier, beginFloor, finishFloor,
    getDraftMembers, prepareBattle, bossForFloor: f => Object.assign({}, bossForFloor(f)),
    getState: () => JSON.parse(JSON.stringify(load())),
    open, close, render, openBuffSelect, openStatus,
    offerSkip: tier => offerSkip(tier), // build1813
    // build1643: 属性バリアを越えて通るダメージの割合（0〜1）。挑戦中の位相回遊の戦闘でのみ使われる。
    getBarrierPierce: element => {
      const rec = load();
      if (!isRunActive(rec)) return 0;
      const e = String(element || '').toLowerCase();
      return ELEMENTS.includes(e) ? barrierPierceRate(e, rec) : 0;
    },
    getBarrierThreat: () => nextBarrierThreat(load(), Math.max(1, load().current_floor), 10),
    // build1679: 階層のお題・異常（旧ルールのrun・ボス階・1Fは null）
    getFloorVariant: floor => getFloorVariant(floor),
    openRanking,
    OBJECTIVE_INFO, ANOMALY_INFO
  });
  window.openPhaseOdyssey = open;
  window.closePhaseOdyssey = close;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once:true });
  else init();
})();
