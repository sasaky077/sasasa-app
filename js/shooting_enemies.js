// Zeraphia Shooting - standalone enemy master
// Strategy enemies.js is NOT referenced.
// Shooting enemies are completely independent even when the same Remnant appears.
(function () {
  'use strict';

  const SHOOTING_ENEMY_ID = Object.freeze({
    // Normal enemies
    MINI_01: 'shooting_mini_01',
    MINI_02: 'shooting_mini_02',
    MINI_03: 'shooting_mini_03',
    MINI_04: 'shooting_mini_04',
    MINI_05: 'shooting_mini_05',

    // Generic elemental angels
    ZAKO_AQUA_SHOT: 'zako_aqua_shot',
    ZAKO_AQUA_LASER: 'zako_aqua_laser',
    ZAKO_FIRE_SHOT: 'zako_fire_shot',
    ZAKO_FIRE_LASER: 'zako_fire_laser',
    ZAKO_FIRE_CHARGE: 'zako_fire_charge',
    ZAKO_WOOD_SHOT: 'zako_wood_shot',
    ZAKO_WOOD_LASER: 'zako_wood_laser',
    ZAKO_DARK_SHOT: 'zako_dark_shot',
    ZAKO_DARK_LASER: 'zako_dark_laser',
    ZAKO_LIGHT_SHOT: 'zako_light_shot',
    ZAKO_LIGHT_LASER: 'zako_light_laser',

    // CH07: 群がる強化個体（クモ型）。弾は撃たず、接触ダメージのみ。
    SWARM_SPIDER_LARGE: 'swarm_spider_large',
    SWARM_SPIDER_SMALL: 'swarm_spider_small',
    // CH07-2: 空の聖堂の強化個体（バリアなし・単体）
    STRONG_CH07_02: 'strong_ch07_02',
    CH07_WILL_O_WISP: 'ch07_will_o_wisp',
    // build2331：クリスマスイベント「ドリーム・ナイト」の聖夜の幻影
    XMAS_PHANTOM: 'xmas_phantom',
    XMAS_PHANTOM_GREATER: 'xmas_phantom_greater',
    // build2382：サブショット厳選（絵が届くまで、すこあちゃんの絵を仮に使う）
    SUBLAB_MIDBOSS: 'sublab_midboss',
    SUBLAB_BOSS: 'sublab_boss',

    // Remnant bosses
    REMNANT_01: 'shooting_remnant_01',
    REMNANT_02: 'shooting_remnant_02',
    REMNANT_03: 'shooting_remnant_03',
    REMNANT_04: 'shooting_remnant_04',
    REMNANT_05: 'shooting_remnant_05',
    REMNANT_06: 'shooting_remnant_06',
    REMNANT_07: 'shooting_remnant_07',
    REMNANT_08: 'shooting_remnant_08',
    CH08_GUARDIAN: 'shooting_ch08_guardian',

    // SPECIAL EVENT bosses
    FACELESS: 'shooting_faceless',
    RAID_TEST: 'shooting_raid_test',
    // build1570: DAILY RAID 日替わりボス
    RAID_SHIEN: 'shooting_raid_shien',
    RAID_CAMILLA: 'shooting_raid_camilla',
    // build2119: DAILY RAID ネリサ（水属性）
    RAID_NERISA: 'shooting_raid_nerisa',
    RAID_NERISA_CLONE: 'shooting_raid_nerisa_clone',
    RAID_AZURA: 'shooting_raid_azura',             // build2361: レイド・アジュラ（光）
    RAID_AZURA_PUPPET: 'shooting_raid_azura_puppet', // build2362: アジュラが召喚する骸骨パペット（従者）
    COSMOS_BOSS: 'test_cosmos_boss',              // build2409: テスト「星図の創造主」
    ORIGIN: 'event_origin_boss',                   // build2373: 期間限定イベント「オリジン」
    // build2150: 期間限定イベント「パラレル・ソワレ」（並行世界の夜会）
    PARTY_HOST: 'event_party_host',
NEWYEAR_MAGDALENA: 'shooting_newyear_magdalena', NEWYEAR_MAG: 'shooting_newyear_mag', RAID_MEILIN: 'shooting_raid_meilin', MEILIN_LAMB: 'shooting_meilin_lamb', // build2480
    PARTY_DISH: 'event_party_dish',
    PARTY_TOWER: 'event_party_tower',
    PARTY_WAITER: 'event_party_waiter',
    PARTY_GUEST_A: 'event_party_guest_a',
    PARTY_GUEST_B: 'event_party_guest_b',
    CAMILLA_SPIDERLING: 'camilla_spiderling',
    CAMILLA_BIG_SPIDER: 'camilla_big_spider', // build2266: レイド・カミラの大蜘蛛
    // build1759: 記憶決戦の守護者「カミラ」（子蜘蛛を撒く）
    MEMORY_BLUE_CAMILLA: 'memory_blue_camilla',
    // build1866: 記憶決戦04「ヘイズ」と陽炎の分身
    MEMORY_HAZE: 'memory_haze',
    MEMORY_OVERSEER: 'memory_overseer',   // build1982: 記憶決戦「監視者の記憶：オーバーシア」
    MEMORY_WATCHER: 'memory_watcher',     // build1982: オーバーシアのしもべ（監視の眼）
    MEMORY_HAZE_MIRAGE: 'memory_haze_mirage',
    BULLET_HELL_TEST: 'shooting_bullet_hell_test',
    NOAH: 'shooting_noah',
    // build1691: 死線（即死弾のみの弾幕）。build1692から位相回遊の「死線」階専用
    LETHAL_BARRAGE: 'shooting_lethal_barrage',
    OVERSEER_AMBUSH: 'shooting_overseer_ambush',
    // build1485: 残響の塔15F BOSS
    TOWER15_BOSS: 'shooting_tower15_boss',
    // build1661: 残響の塔16〜20F（レイドボス・トワの塔仕様）
    TOWER16_TEST: 'shooting_tower16_test',
    TOWER17_CAMILLA: 'shooting_tower17_camilla',
    TOWER18_SHIEN: 'shooting_tower18_shien',
    TOWER19_RHYTHM: 'shooting_tower19_rhythm',
    TOWER20_TOWA_EX: 'shooting_tower20_towa_ex',
    // build1877: 隠しステージ「夜明け」（20Fクリア後 1/30）
    DAWN_CAMILLA: 'shooting_dawn_camilla',
    DAWN_SHIEN: 'shooting_dawn_shien',
    DAWN_TEST: 'shooting_dawn_test',
    DAWN_TOWA: 'shooting_dawn_towa',
    // build1630: リズム弾幕（試作）
    RHYTHM_GATE: 'shooting_rhythm_gate',
    RHYTHM_GATE_ADVANCED: 'shooting_rhythm_gate_advanced', // build1637 上級（2PHASE）
    // build1643: ボス「オーバーシア」と、その配下「監視の眼」（STORY CH08-04・位相回遊）
    PO_OVERSEER: 'shooting_po_overseer',
    MULTI_PIECE: 'shooting_multi_eclipse_piece', MULTI_ECLIPSE: 'shooting_multi_eclipse_boss', // build2603: 2人用
    PO_WATCHER: 'shooting_po_watcher',
    PO_ECLIPSE: 'shooting_po_eclipse',                 // build1681: 位相回遊 100F・150F・200F…の確定ボス
    PO_ECLIPSE_SCALE_LIGHT: 'shooting_po_eclipse_scale_light',
    PO_ECLIPSE_SCALE_DARK: 'shooting_po_eclipse_scale_dark',
    INORI: 'shooting_remnant_inori',       // build1643 レムナント：イノリ（位相回遊で先行実装。STORYは今後）
    INORI_TORII: 'shooting_inori_torii',   // イノリが召喚する鳥居
    VERDANT_BEAST: 'shooting_verdant_beast',   // build1659 樹獣の森：突進する樹獣
    VERDANT_SPROUT: 'shooting_verdant_sprout', // build1659 樹獣の森：歩き回る芽吹き
    VERDANT_QUEEN: 'shooting_verdant_queen',
    // build2057: 特別巡行「最恐 -デイノヴァ-」
    DEINOVA: 'shooting_special_deinova_boss',
    DEINOVA_RAPTOR: 'shooting_deinova_raptor',
    DEINOVA_CORE: 'shooting_deinova_core',
    DEINOVA_ULT_CORE: 'shooting_deinova_ult_core', // build2060: デイノヴァULTの放電コア（味方の設置物）   // build2058: 超放電の放電コア（壊すと放電中止）
    VERDANT_SEED: 'shooting_verdant_seed', // build1663: 成長の実   // build1659 樹獣の森：ボス「樹獣の女王」（仮名）
  });

  // ============================================================
  // SHOOTING専用敵マスター
  // ============================================================
  // mini_01～05:
  //   画像・ID・基本枠だけ先に確保。
  //   攻撃AIはNormal Stage実装時にshooting_core側へ追加する。
  //
  // remnant_01～03:
  //   CH01～CH03のストーリーBOSS。
  //   可変ゲージHPは gaugeHps で定義する。
  //
  // remnant_04～08:
  //   後続CHAPTER用。
  const SHOOTING_ENEMIES_BASE = Object.freeze({
    // ------------------------------------------------------------
    // NORMAL ENEMIES
    // ------------------------------------------------------------

    // ============================================================
    // GENERIC ELEMENTAL ANGELS
    // 5 attributes x SHOT/LASER = 10 reusable zako.
    // FIRE also has a dedicated CHARGE attacker.
    // ============================================================
    [SHOOTING_ENEMY_ID.ZAKO_AQUA_SHOT]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_AQUA_SHOT, kind: 'normal', implemented: true,
      name: '水属性天使・SHOT', displayName: 'AQUA ANGEL / SHOT',
      element: 'aqua', attackType: 'shot', image: 'images/zako_aqua_shot.webp',
      hp: 1300, bulletDamage: 90, bulletSpeed: 215, fireRate: 1280,
      moveSpeed: 42, scoreValue: 800, behavior: 'generic_element_shot_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_AQUA_LASER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_AQUA_LASER, kind: 'normal', implemented: true,
      name: '水属性天使・LASER', displayName: 'AQUA ANGEL / LASER',
      element: 'aqua', attackType: 'laser', image: 'images/zako_aqua_laser.webp',
      hp: 1700, laserDamage: 145, laserSpeed: 540, fireRate: 2050,
      moveSpeed: 30, scoreValue: 950, behavior: 'generic_element_laser_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_FIRE_SHOT]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_FIRE_SHOT, kind: 'normal', implemented: true,
      name: '火属性天使・SHOT', displayName: 'FIRE ANGEL / SHOT',
      element: 'fire', attackType: 'shot', image: 'images/zako_fire_shot.webp',
      hp: 1300, bulletDamage: 90, bulletSpeed: 215, fireRate: 1280,
      moveSpeed: 42, scoreValue: 800, behavior: 'generic_element_shot_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_FIRE_LASER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_FIRE_LASER, kind: 'normal', implemented: true,
      name: '火属性天使・LASER', displayName: 'FIRE ANGEL / LASER',
      element: 'fire', attackType: 'laser', image: 'images/zako_fire_laser.webp',
      hp: 1700, laserDamage: 145, laserSpeed: 540, fireRate: 2050,
      moveSpeed: 30, scoreValue: 950, behavior: 'generic_element_laser_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_FIRE_CHARGE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_FIRE_CHARGE, kind: 'normal', implemented: true,
      name: '火属性天使・CHARGE', displayName: 'FIRE ANGEL / CHARGE',
      element: 'fire', attackType: 'charge', image: 'images/zako_fire_charge.webp',
      hp: 1900,
      contactDamage: 180,
      chargeSpeed: 500,
      chargeDurationMs: 620,
      telegraphMs: 760,
      fireRate: 1650,
      moveSpeed: 28,
      scoreValue: 1050,
      behavior: 'generic_element_charge_v1',
      uiScale: 1.12,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_WOOD_SHOT]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_WOOD_SHOT, kind: 'normal', implemented: true,
      name: '木属性天使・SHOT', displayName: 'WOOD ANGEL / SHOT',
      element: 'wood', attackType: 'shot', image: 'images/zako_wood_shot.webp',
      hp: 1300, bulletDamage: 90, bulletSpeed: 215, fireRate: 1280,
      moveSpeed: 42, scoreValue: 800, behavior: 'generic_element_shot_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_WOOD_LASER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_WOOD_LASER, kind: 'normal', implemented: true,
      name: '木属性天使・LASER', displayName: 'WOOD ANGEL / LASER',
      element: 'wood', attackType: 'laser', image: 'images/zako_wood_laser.webp',
      hp: 1700, laserDamage: 145, laserSpeed: 540, fireRate: 2050,
      moveSpeed: 30, scoreValue: 950, behavior: 'generic_element_laser_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_DARK_SHOT]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_DARK_SHOT, kind: 'normal', implemented: true,
      name: '闇属性天使・SHOT', displayName: 'DARK ANGEL / SHOT',
      element: 'dark', attackType: 'shot', image: 'images/zako_dark_shot.webp',
      hp: 1300, bulletDamage: 90, bulletSpeed: 215, fireRate: 1280,
      moveSpeed: 42, scoreValue: 800, behavior: 'generic_element_shot_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_DARK_LASER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_DARK_LASER, kind: 'normal', implemented: true,
      name: '闇属性天使・LASER', displayName: 'DARK ANGEL / LASER',
      element: 'dark', attackType: 'laser', image: 'images/zako_dark_laser.webp',
      hp: 1700, laserDamage: 145, laserSpeed: 540, fireRate: 2050,
      moveSpeed: 30, scoreValue: 950, behavior: 'generic_element_laser_v1', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_LIGHT_SHOT]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_LIGHT_SHOT, kind: 'normal', implemented: true,
      name: '光属性天使・SHOT', displayName: 'LIGHT ANGEL / SHOT',
      element: 'light', attackType: 'shot', image: 'images/zako_light_shot.webp',
      hp: 1300, bulletDamage: 90, bulletSpeed: 215, fireRate: 1280,
      moveSpeed: 42, scoreValue: 800, behavior: 'generic_element_shot_v1', uiScale: 1.0,
    }),
    // build2331：聖夜の幻影（RPG 第91章のエンカウント）。小さい幻影は弾、大きい幻影はレーザー
    [SHOOTING_ENEMY_ID.XMAS_PHANTOM]: Object.freeze({
      id: SHOOTING_ENEMY_ID.XMAS_PHANTOM, kind: 'normal', implemented: true,
      name: '聖夜の幻影', displayName: 'HOLY NIGHT / PHANTOM',
      element: 'light', attackType: 'shot', image: 'images/enemy_xmas_phantom.webp',
      hp: 3200, bulletDamage: 160, bulletSpeed: 250, fireRate: 1000,
      moveSpeed: 36, scoreValue: 1200, behavior: 'generic_element_shot_v1', uiScale: 1.2,
    }),
    [SHOOTING_ENEMY_ID.XMAS_PHANTOM_GREATER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.XMAS_PHANTOM_GREATER, kind: 'normal', implemented: true,
      name: '聖夜の大幻影', displayName: 'HOLY NIGHT / GREATER PHANTOM',
      element: 'light', attackType: 'laser', image: 'images/enemy_xmas_phantom_greater.webp',
      hp: 9000, laserDamage: 190, laserSpeed: 560, fireRate: 1700,
      moveSpeed: 24, scoreValue: 3000, behavior: 'generic_element_laser_v1', uiScale: 1.8, strongEnemy: true,
    }),
    [SHOOTING_ENEMY_ID.ZAKO_LIGHT_LASER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ZAKO_LIGHT_LASER, kind: 'normal', implemented: true,
      name: '光属性天使・LASER', displayName: 'LIGHT ANGEL / LASER',
      element: 'light', attackType: 'laser', image: 'images/zako_light_laser.webp',
      hp: 1700, laserDamage: 145, laserSpeed: 540, fireRate: 2050,
      moveSpeed: 30, scoreValue: 950, behavior: 'generic_element_laser_v1', uiScale: 1.0,
    }),

    // ============================================================
    // CH07-3 群がる強化個体
    // 一番近い味方オブジェクト（TRAP / デコイ / 召喚獣 / 自機）へ這い寄り、接触でダメージ。
    // 大：TRAP爆発3回で撃破（通常射撃でも削れる）。5秒ごとに小を生む（1体につき同時3体まで）。
    // 小：TRAP爆発1回で撃破。速い。
    // ============================================================
    // CH07-2 空の聖堂：出口をふさぐ強化個体（弱点バリアなし。遮断壁の向こうから弾幕）
    // 白い三頭狼。
    [SHOOTING_ENEMY_ID.STRONG_CH07_02]: Object.freeze({
      id: SHOOTING_ENEMY_ID.STRONG_CH07_02, kind: 'normal', implemented: true,
      name: '白い三頭狼の強化個体', displayName: 'ENHANCED / WOLF',
      element: 'neutral', image: 'images/strong_ch07_02_wolf.webp',
      hp: 6000, bulletDamage: 120, bulletSpeed: 235, fireRate: 1100,
      moveSpeed: 40, scoreValue: 3000, behavior: 'mini_barrage_v1',
      strongEnemy: true, uiScale: 2.1,
    }),

    // CH07-04: own-willed bullets that continuously seek a living presence.
    [SHOOTING_ENEMY_ID.CH07_WILL_O_WISP]: Object.freeze({
      id:SHOOTING_ENEMY_ID.CH07_WILL_O_WISP, kind:'normal', implemented:true,
      name:'灰の追跡眼', displayName:'ASH / SEEKER', element:'neutral',
      image:'images/enemy_mini_01_battle.webp',
      hp:5700, bulletDamage:100, bulletSpeed:205, fireRate:1850,
      moveSpeed:33, scoreValue:1750, behavior:'ch07_sentient_eye_v1',
      strongEnemy:true, uiScale:1.50
    }),

    [SHOOTING_ENEMY_ID.SWARM_SPIDER_LARGE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.SWARM_SPIDER_LARGE, kind: 'normal', implemented: true,
      name: '灰織りの強化個体', displayName: 'SWARM / BROOD',
      element: 'neutral', attackType: 'contact', image: 'images/remnant_spider_large.webp',
      hp: 3600, contactDamage: 140, moveSpeed: 30, scoreValue: 2400,
      behavior: 'swarm_spider_v1', swarmRole: 'large', uiScale: 1.75,
    }),
    [SHOOTING_ENEMY_ID.SWARM_SPIDER_SMALL]: Object.freeze({
      id: SHOOTING_ENEMY_ID.SWARM_SPIDER_SMALL, kind: 'normal', implemented: true,
      name: '灰織りの子', displayName: 'SWARM / LARVA',
      element: 'neutral', attackType: 'contact', image: 'images/remnant_spider_small.webp',
      hp: 160, contactDamage: 55, moveSpeed: 96, scoreValue: 120,
      behavior: 'swarm_spider_v1', swarmRole: 'small', uiScale: 0.72,
    }),

    [SHOOTING_ENEMY_ID.MINI_01]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MINI_01,
      kind: 'normal',
      miniNo: 1,
      implemented: true,
      name: '観測眼のレムナント',
      displayName: '観測眼のレムナント',
      image: 'images/enemy_mini_01_battle.webp',
      element: 'neutral',
      hp: 1000,
      bulletDamage: 85,
      bulletSpeed: 185,
      fireRate: 1550,
      moveSpeed: 38,
      scoreValue: 650,
      behavior: 'mini_eye_v1',
      uiScale: 1.0,
    }),

    // build2382: 双星律 PHASE 2 の中ボス「厳選の番人」（無属性）
    [SHOOTING_ENEMY_ID.SUBLAB_MIDBOSS]: Object.freeze({
      id: SHOOTING_ENEMY_ID.SUBLAB_MIDBOSS,
      kind: 'normal',
      implemented: true,
      name: '厳選の番人',
      displayName: '厳選の番人',
      image: 'images/sublab_midboss_battle.webp',
      fallbackImage: 'images/testenemy_battle_up.webp',
      element: 'neutral',
      hp: 7000,
      bulletDamage: 110,
      bulletSpeed: 225,
      fireRate: 1150,
      moveSpeed: 36,
      scoreValue: 0,
      behavior: 'mini_barrage_v1',
      strongEnemy: true,
      // ボス（128pxの枠）と同じくらいの大きさ：通常敵の枠60〜66px × 端末補正1.12 × 1.9 ≒ 128px
      uiScale: 1.9,
    }),

    [SHOOTING_ENEMY_ID.MINI_02]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MINI_02,
      kind: 'normal',
      miniNo: 2,
      implemented: true,
      name: '暴威のレムナント',
      displayName: '暴威のレムナント',
      image: 'images/enemy_mini_02_battle.webp',

      // CHAPTER 02: 数ではなく「個の暴力」で押す強敵。
      hp: 4000,
      bulletDamage: 180,
      contactDamage: 240,
      bulletSpeed: 250,
      fireRate: 1900,
      moveSpeed: 55,
      scoreValue: 1200,

      // 重撃 / 圧力弾 / 突進を順番に使う。
      heavyShotDamage: 210,
      pressureShotDamage: 150,
      chargeDamage: 240,
      chargeSpeed: 520,
      telegraphMs: 520,
      behavior: 'mini_violence_v1',
      uiScale: 2.0,
    }),

    [SHOOTING_ENEMY_ID.MINI_03]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MINI_03,
      kind: 'normal',
      miniNo: 3,
      implemented: true,
      name: '星護のレムナント',
      displayName: '星護のレムナント',
      image: 'images/enemy_mini_03_battle.webp',
      element: 'aqua',
      // CH03通常敵。弾幕は濃いが、撃破テンポは軽めにする。
      hp: 1400,
      bulletDamage: 105,
      bulletSpeed: 220,
      fireRate: 1220,
      moveSpeed: 44,
      scoreValue: 900,
      behavior: 'mini_barrage_v1',
      uiScale: 1.45,
    }),

    [SHOOTING_ENEMY_ID.MINI_04]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MINI_04,
      kind: 'normal',
      miniNo: 4,
      implemented: true,
      name: '流麗のレムナント',
      displayName: '流麗のレムナント',
      image: 'images/remnant_04_zako_up.webp',
      // CH04通常敵。密度よりも軌道の美しさを優先する。
      hp: 1500,
      bulletDamage: 95,
      bulletSpeed: 205,
      fireRate: 1180,
      moveSpeed: 40,
      scoreValue: 1050,
      behavior: 'mini_beautiful_v1',
      uiScale: 1.40,
    }),

    [SHOOTING_ENEMY_ID.MINI_05]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MINI_05,
      kind: 'normal',
      miniNo: 5,
      implemented: true,
      name: 'ミラージュの残影',
      displayName: 'ミラージュの残影',
      image: 'images/remnant_05_battle_mini.webp',
      hp: 2400,
      bulletDamage: 120,
      bulletSpeed: 230,
      fireRate: 1080,
      moveSpeed: 44,
      scoreValue: 1000,
      behavior: 'mini_mirage_v1',
      uiScale: 1.35,
    }),

    // ------------------------------------------------------------
    // BOSS - REMNANT 01
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.REMNANT_01]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_01,
      kind: 'boss',
      remnantNo: 1,
      implemented: true,
      name: '竜型レムナント',
      displayName: 'REMNANT 01　竜型レムナント',
      image: 'images/remnant_01_battle.webp',
      element: 'neutral',

      gaugeHps: Object.freeze([6500, 7500]),
      gauges: 2,

      bulletSpeed: 255,
      fireRate: 760,
      bulletDamage: 200,

      behavior: 'overseer_v1',
      uiScale: 1.0,
    }),

    // ------------------------------------------------------------
    // FUTURE BOSSES
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.REMNANT_02]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_02,
      kind: 'boss',
      remnantNo: 2,
      implemented: true,
      name: 'イリシュ',
      displayName: 'REMNANT 02　イリシュ',
      image: 'images/remnant_02_battle.webp',
      element: 'fire',

      gaugeHps: Object.freeze([5500, 7500]),
      gauges: 2,

      bulletSpeed: 285,
      fireRate: 920,
      bulletDamage: 230,
      contactDamage: 300,
      chargeSpeed: 610,

      behavior: 'violence_v1',
      // CH02-4 突進の当たり判定が広すぎて回避不能だったため縮小。
      // 旧: 2.0 (画面幅の大半を占め、突進を避けられなかった)
      uiScale: 1.15,
    }),
    [SHOOTING_ENEMY_ID.REMNANT_03]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_03,
      kind: 'boss',
      remnantNo: 3,
      implemented: true,
      name: 'リヴィア',
      displayName: 'REMNANT 03　リヴィア',
      image: 'images/remnant_03_battle.webp',
      element: 'aqua',

      gaugeHps: Object.freeze([4500, 4500, 4500]),
      gauges: 3,

      bulletSpeed: 248,
      fireRate: 820,
      bulletDamage: 210,

      behavior: 'barrage_v1',
      uiScale: 1.18,
    }),

    // CH08 final boss: the identity of the tower's guard remains unknown.
    // Uses existing barrage_v1 behavior and placeholder art until dedicated art is supplied.
    // build1643: ボス「オーバーシア」（STORY CH08-04の塔の守護者／位相回遊20F〜）。弾幕は barrage_v1。
    // 配下の監視の眼（PO_WATCHER）の視界に自機が入っている間だけ、全ての敵弾が自機へ追従する（処理は shooting_core.js）。
    [SHOOTING_ENEMY_ID.PO_OVERSEER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PO_OVERSEER,
      kind: 'boss', implemented: true,
      name: 'オーバーシア', displayName: 'OVERSEER　オーバーシア',
      image: 'images/phase_odyssey_overseer_battle.webp', element: 'light',
      gaugeHps: Object.freeze([9500, 12500]), gauges: 2,
      bulletSpeed: 250, fireRate: 920, bulletDamage: 175,
      behavior: 'barrage_v1', uiScale: 1.0,
      overseerWatch: Object.freeze({
        homingTurnRadPerSec: 2.4, // 見られている間、敵弾が1秒あたりに曲がれる角度（速さは変えない）
      }),
    }),
    // 監視の眼：攻撃はしない。首振りしながら扇形の視界で自機を探す。撃破すると視界も消える。
    [SHOOTING_ENEMY_ID.PO_WATCHER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PO_WATCHER, kind: 'normal', implemented: true,
      name: '監視の眼', displayName: 'WATCHER　監視の眼',
      element: 'neutral', attackType: 'none', image: 'images/phase_odyssey_watcher.webp',
      hp: 1200, moveSpeed: 26, scoreValue: 400, behavior: 'po_watcher_v1', uiScale: 0.86,
      visionRangeRate: 0.62, visionHalfAngleDeg: 19, sweepRad: 0.85, sweepSpeed: 0.55,
    }),

    // ------------------------------------------------------------
    // build1681/1682: 位相回遊 100F・150F・200F…（100F以降の50階ごと）に確定出現するボス「エクリプス」
    //  ・ふだん本体は無敵（IMMUNE）。盤面をうろつく「光の天秤」「闇の天秤」を壊すと8秒間状態が変わる
    //    光の天秤を壊す → 光状態：エクリプスに攻撃が通る（無敵解除）
    //    闇の天秤を壊す → 闇状態：暗転（自機の周りしか見えない）＋弾幕加速。本体は無敵のまま
    //  ・状態は「最後に壊した天秤」で決まる（光状態中に闇を壊すと闇へ／闇状態中に光を壊すと光へ）
    //  ・壊れた天秤は8秒後に復活。天秤は盤面をうろつき、ときどき自機へ突進（突進中だけ接触ダメージ）
    //  ・本体：光の矢（金・速い直線）／闇の環（紫・遅い全方位）、PHASE3 蝕の手
    // ------------------------------------------------------------
    // build2659: 盤面の駒（js/coop_battle.js duel）。動かない・撃たない・壊れない
    [SHOOTING_ENEMY_ID.MULTI_PIECE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MULTI_PIECE, kind: 'normal', implemented: true, name: '駒', displayName: '駒', element: 'neutral', attackType: 'none',
      image: 'images/chara_62_piece_light.webp', hp: 1000000000, moveSpeed: 0, scoreValue: 0, behavior: 'verdant_seed_v1', uiScale: 1,
    }),
    [SHOOTING_ENEMY_ID.MULTI_ECLIPSE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MULTI_ECLIPSE, kind: 'boss', implemented: true, name: 'エクリプス', displayName: 'THE ECLIPSE　エクリプス',
      image: 'images/multi_eclipse.webp', element: 'dark', gaugeHps: Object.freeze([9000, 10000, 11000]), gauges: 3,
      bulletSpeed: 240, fireRate: 900, bulletDamage: 200, behavior: 'barrage_v1', uiScale: 1.15,
    }),
    [SHOOTING_ENEMY_ID.PO_ECLIPSE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PO_ECLIPSE,
      kind: 'boss', implemented: true,
      name: 'エクリプス', displayName: 'PHASE ODYSSEY　エクリプス',
      image: 'images/eclipse_battle.webp', element: 'dark',
      gaugeHps: Object.freeze([9000, 10000, 11000]), gauges: 3,
      bulletSpeed: 240, fireRate: 900, bulletDamage: 200,
      behavior: 'eclipse_v1', uiScale: 1.0,
      eclipseMechanics: Object.freeze({
        stateMs: 8000,            // 光状態・闇状態の長さ
        respawnMs: 8000,          // 壊れた天秤が復活するまで
        scaleHpRate: 0.6,         // 天秤のHP＝今のPHASEのHP×60%（集中して撃ち続けて約5秒）
        darkSpeedMul: 1.35,       // 闇状態の弾速
        darkFireMul: 0.8,         // 闇状態の発射間隔（短くなる）
        darkVisionPx: 130,        // 闇状態で見える自機の周りの半径
        dashEveryMs: Object.freeze([8500, 7000, 5600]),   // PHASEごとの突進間隔（2つの天秤が交互に）
        dashWarnMs: 850, dashSpeed: 560, dashMs: 760, dashDamage: 240,
        wanderSpeed: Object.freeze([70, 88, 106]),
        handEveryMs: 9000, handWarnMs: 950, handFireMs: 420, handWidth: 78, handDamage: 320, // 蝕の手（PHASE3）
      }),
    }),
    [SHOOTING_ENEMY_ID.PO_ECLIPSE_SCALE_LIGHT]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PO_ECLIPSE_SCALE_LIGHT, kind: 'normal', implemented: true,
      name: '光の天秤', displayName: 'LIGHT SCALE　光の天秤',
      element: 'neutral', attackType: 'none', image: "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%20100%20100%27%3E%3Cdefs%3E%3CradialGradient%20id%3D%27g%27%20cx%3D%2750%25%27%20cy%3D%2745%25%27%20r%3D%2755%25%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%23fffbe8%27/%3E%3Cstop%20offset%3D%27.55%27%20stop-color%3D%27%23f3d27a%27/%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%23b8892c%27/%3E%3C/radialGradient%3E%3C/defs%3E%3Ccircle%20cx%3D%2750%27%20cy%3D%2750%27%20r%3D%2744%27%20fill%3D%27url%28%23g%29%27%20stroke%3D%27%23fff6d0%27%20stroke-width%3D%273%27/%3E%3Ccircle%20cx%3D%2750%27%20cy%3D%2750%27%20r%3D%2737%27%20fill%3D%27none%27%20stroke%3D%27%238a6418%27%20stroke-width%3D%271.5%27%20stroke-dasharray%3D%273%204%27/%3E%3Cg%20stroke%3D%27%235e430c%27%20stroke-width%3D%273%27%20fill%3D%27none%27%20stroke-linecap%3D%27round%27%3E%3Cpath%20d%3D%27M50%2022v50M32%2072h36M26%2036h48%27/%3E%3Cpath%20d%3D%27M26%2036l-9%2020h18zM74%2036l-9%2020h18z%27/%3E%3C/g%3E%3Cg%20fill%3D%27%235e430c%27%3E%3Cpath%20d%3D%27M17%2056q9%208%2018%200z%27/%3E%3Cpath%20d%3D%27M65%2056q9%208%2018%200z%27/%3E%3Ccircle%20cx%3D%2750%27%20cy%3D%2722%27%20r%3D%274%27/%3E%3C/g%3E%3C/svg%3E",
      hp: 999999999, moveSpeed: 0, scoreValue: 0, behavior: 'eclipse_scale_v1', eclipseSide: 'light', uiScale: 0.95,
    }),
    [SHOOTING_ENEMY_ID.PO_ECLIPSE_SCALE_DARK]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PO_ECLIPSE_SCALE_DARK, kind: 'normal', implemented: true,
      name: '闇の天秤', displayName: 'DARK SCALE　闇の天秤',
      element: 'neutral', attackType: 'none', image: "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%20100%20100%27%3E%3Cdefs%3E%3CradialGradient%20id%3D%27g%27%20cx%3D%2750%25%27%20cy%3D%2745%25%27%20r%3D%2755%25%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%23d9c2ff%27/%3E%3Cstop%20offset%3D%27.5%27%20stop-color%3D%27%237b45c4%27/%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%232c124f%27/%3E%3C/radialGradient%3E%3C/defs%3E%3Ccircle%20cx%3D%2750%27%20cy%3D%2750%27%20r%3D%2744%27%20fill%3D%27url%28%23g%29%27%20stroke%3D%27%23cdb4ff%27%20stroke-width%3D%273%27/%3E%3Ccircle%20cx%3D%2750%27%20cy%3D%2750%27%20r%3D%2737%27%20fill%3D%27none%27%20stroke%3D%27%231a0833%27%20stroke-width%3D%271.5%27%20stroke-dasharray%3D%273%204%27/%3E%3Cg%20stroke%3D%27%23f1e6ff%27%20stroke-width%3D%273%27%20fill%3D%27none%27%20stroke-linecap%3D%27round%27%3E%3Cpath%20d%3D%27M50%2022v50M32%2072h36M26%2036h48%27/%3E%3Cpath%20d%3D%27M26%2036l-9%2020h18zM74%2036l-9%2020h18z%27/%3E%3C/g%3E%3Cg%20fill%3D%27%23f1e6ff%27%3E%3Cpath%20d%3D%27M17%2056q9%208%2018%200z%27/%3E%3Cpath%20d%3D%27M65%2056q9%208%2018%200z%27/%3E%3Ccircle%20cx%3D%2750%27%20cy%3D%2722%27%20r%3D%274%27/%3E%3C/g%3E%3C/svg%3E",
      hp: 999999999, moveSpeed: 0, scoreValue: 0, behavior: 'eclipse_scale_v1', eclipseSide: 'dark', uiScale: 0.95,
    }),

    // ------------------------------------------------------------
    // build1643: レムナント：イノリ
    //  全属性バリア（鳥居2基を破壊すると7秒間消える→鳥居が2基とも復活）。
    //  本体は WARNING弾（共通）・渦巻弾幕。（鈍化の呪い弾は build1727 で廃止。inoriMechanics.curse で切替）
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.INORI]: Object.freeze({
      id: SHOOTING_ENEMY_ID.INORI,
      kind: 'boss', implemented: true,
      name: 'イノリ', displayName: 'REMNANT　イノリ',
      image: 'images/remnant_inori_battle.webp', element: 'light',
      gaugeHps: Object.freeze([10000, 12000, 14000]), gauges: 3,
      bulletSpeed: 240, fireRate: 980, bulletDamage: 190,
      behavior: 'inori_v1', uiScale: 1.0,
      unitSize: 'player',      // 表示は自キャラと同じ大きさ
      bgmPool: 'japan',        // audio/bgm_battle_japan_01.mp3
      inoriMechanics: Object.freeze({
        toriiOffsetX: 92,       // 鳥居：イノリの左右（px）
        toriiBackY: 18,         // 鳥居：イノリより少し後方（上）
        laserEveryMs: 3000,     // 鳥居レーザーの周期
        laserWarnMs: 900,       // 照射前の予兆
        laserFireMs: 520,       // 照射時間
        laserWidth: 56,         // 極太レーザーの幅（px）
        laserDamage: 350,       // 被弾ダメージ（BOSS大技相当）
        barrierDownMs: 7000,    // 鳥居2基破壊後、バリアが消えている時間（その後鳥居が復活）
        curse: false,           // build1727: 鈍化の呪い弾は廃止（true で復活）
        slowFirstMs: 6500,      // 鈍化の呪い弾：初回
        slowEveryMs: 11000,     // 鈍化の呪い弾：周期
        slowMultiplier: 0.5,    // 鈍化中の移動速度
      }),
    }),
    // ------------------------------------------------------------
    // build2057 SPECIAL STAGE「最恐 -デイノヴァ-」
    //  突進＋PLASMA。与えたダメージに比例して放電GAUGEが溜まり、満タンで3秒後に超放電（操作中キャラ即死）。
    //  行動停止・時間停止中はGAUGEが溜まらない。放電の瞬間に無敵なら防げる（shooting_core updateDeinovaMechanics）。
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.DEINOVA]: Object.freeze({
      id: SHOOTING_ENEMY_ID.DEINOVA,
      kind: 'boss', implemented: true,
      name: 'デイノヴァ', displayName: 'SPECIAL STAGE　デイノヴァ',
      image: 'images/deinova_battle.webp', element: 'fire',
      gaugeHps: Object.freeze([9000, 10000, 11000]), gauges: 3,
      bulletSpeed: 230, fireRate: 1100, bulletDamage: 190,
      behavior: 'deinova_v1', uiScale: 1.0,
      unitSize: 'player',
    }),
    [SHOOTING_ENEMY_ID.DEINOVA_RAPTOR]: Object.freeze({
      id: SHOOTING_ENEMY_ID.DEINOVA_RAPTOR, kind: 'normal', implemented: true,
      name: '紅雷のレムナント', displayName: 'REMNANT　紅雷のレムナント',
      element: 'fire', attackType: 'charge', image: 'images/enemy_deinova_raptor.webp',
      hp: 1600,
      contactDamage: 200,
      chargeSpeed: 520,
      chargeDurationMs: 600,
      telegraphMs: 780,
      fireRate: 1900,
      moveSpeed: 30,
      scoreValue: 900,
      behavior: 'generic_element_charge_v1',
      uiScale: 1.2,
    }),
    // build2058: 放電コア。超放電の予約と同時に2つ出現し、全部壊すと放電が止まる（HPはステージ側 deinova.coreHp）。
    [SHOOTING_ENEMY_ID.DEINOVA_CORE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.DEINOVA_CORE, kind: 'normal', implemented: true,
      name: '放電コア', displayName: 'CORE　放電コア',
      element: 'neutral', attackType: 'none', image: 'images/deinova_discharge_core.webp',
      hp: 900, moveSpeed: 0, scoreValue: 500, behavior: 'deinova_core_v1', uiScale: 1.15,
    }),
    // build2060: デイノヴァ（ID113）ULTが敵の左右に置く放電コア。こちらの攻撃で壊すと、その敵にダメージ＋麻痺。
    //  HPはキャラ側（deinovaUltCoreHpAtkRate）。撃破数・スコアには数えない（shooting_core damageDeinovaUltCore）。
    [SHOOTING_ENEMY_ID.DEINOVA_ULT_CORE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.DEINOVA_ULT_CORE, kind: 'normal', implemented: true,
      name: '放電コア', displayName: 'CORE　放電コア',
      element: 'neutral', attackType: 'none', image: 'images/deinova_discharge_core.webp',
      hp: 800, moveSpeed: 0, scoreValue: 0, behavior: 'deinova_ult_core_v1', uiScale: 0.85,
    }),
    [SHOOTING_ENEMY_ID.INORI_TORII]: Object.freeze({
      id: SHOOTING_ENEMY_ID.INORI_TORII, kind: 'normal', implemented: true,
      name: '鳥居', displayName: 'TORII　鳥居',
      element: 'neutral', attackType: 'none', image: 'images/remnant_inori_torii.webp',
      hp: 1500, moveSpeed: 0, scoreValue: 300, behavior: 'inori_torii_v1', uiScale: 1.55,
    }),

    // ------------------------------------------------------------
    // build1659 SPECIAL STAGE「樹獣の森」（木属性）
    //  動いている間に成長ゲージが溜まり、満タンで成長（HP全快＆最大HP増・強化）。
    //  捕縛・スタン等で止めている間は成長しない ＝ 「敵を止める」キャラが活きるステージ。
    //  画像は images/verdant_*.webp。未配置の間は既存の木属性画像で代用（fallbackImage）。
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.VERDANT_BEAST]: Object.freeze({
      id: SHOOTING_ENEMY_ID.VERDANT_BEAST, kind: 'normal', implemented: true,
      name: '樹獣', displayName: 'VERDANT BEAST　樹獣',
      element: 'wood', attackType: 'charge',
      image: 'images/verdant_beast.webp', fallbackImage: 'images/zako_wood_laser.webp',
      hp: 2600, contactDamage: 200, chargeSpeed: 540, chargeDurationMs: 640, telegraphMs: 720,
      fireRate: 1500, moveSpeed: 28, scoreValue: 1100, behavior: 'generic_element_charge_v1', uiScale: 1.15,
      verdantGrowth: Object.freeze({
        name: '大樹獣', hpMul: 1.6, scaleMul: 1.28,
        grownDef: Object.freeze({ chargeSpeed: 700, chargeDurationMs: 700, telegraphMs: 540, fireRate: 950, contactDamage: 300 }),
      }),
    }),
    [SHOOTING_ENEMY_ID.VERDANT_SPROUT]: Object.freeze({
      id: SHOOTING_ENEMY_ID.VERDANT_SPROUT, kind: 'normal', implemented: true,
      name: '芽吹き', displayName: 'VERDANT SPROUT　芽吹き',
      element: 'wood', attackType: 'shot',
      image: 'images/verdant_sprout.webp', fallbackImage: 'images/zako_wood_shot.webp',
      hp: 1800, bulletDamage: 95, bulletSpeed: 210, fireRate: 1500,
      moveSpeed: 90, scoreValue: 900, behavior: 'verdant_sprout_v1', uiScale: 1.0,
      verdantGrowth: Object.freeze({
        name: '大樹', hpMul: 2.0, scaleMul: 1.45,
        grownImage: 'images/verdant_tree.webp',
        grownDef: Object.freeze({ bulletDamage: 120, bulletSpeed: 200, fireRate: 1250, spreadWays: 9 }),
      }),
    }),

    // build1659: 樹獣の森のボス「樹獣の女王」（仮名）。蕾の姿で始まり、動いている間に成長ゲージが溜まって「開花」する。
    //  開花：成長後の姿になり、HP回復＋攻撃が激しくなり、配下の召喚も速くなる。捕縛・スタン中は成長しない。
    // build1663: 成長の実（樹獣の森・ボス戦）。その場に実り、時間で熟す。
    //  熟すと女王が吸い上げて成長が一気に進む／配下が触れると配下が成長。撃って壊せば阻止できる。
    //  攻撃・移動・接触ダメージなし。画像 images/verdant_seed.webp（未配置の間は聖樹の息吹の画像で代用）。
    [SHOOTING_ENEMY_ID.VERDANT_SEED]: Object.freeze({
      id: SHOOTING_ENEMY_ID.VERDANT_SEED, kind: 'normal', implemented: true,
      name: '成長の実', displayName: 'GROWTH SEED　成長の実',
      element: 'neutral', attackType: 'none',
      image: 'images/verdant_seed.webp', fallbackImage: 'images/shinju_aura.webp',
      hp: 900, moveSpeed: 0, scoreValue: 200, behavior: 'verdant_seed_v1', uiScale: 0.72,
    }),
    [SHOOTING_ENEMY_ID.VERDANT_QUEEN]: Object.freeze({
      id: SHOOTING_ENEMY_ID.VERDANT_QUEEN,
      kind: 'boss', implemented: true,
      name: '樹獣の女王', displayName: 'VERDANT QUEEN　樹獣の女王',
      image: 'images/verdant_queen_battle.webp', element: 'wood',
      gaugeHps: Object.freeze([12000, 14000]), gauges: 2,
      bulletSpeed: 215, fireRate: 1300, bulletDamage: 190,
      behavior: 'verdant_queen_v1', uiScale: 1.0,
      verdantBossGrowth: Object.freeze({
        name: '開花', grownImage: 'images/verdant_queen_bloom_battle.webp',
        healRate: 0.25,                // 開花時、最大HPの25%を回復（現在のゲージ内まで）
      }),
    }),

    [SHOOTING_ENEMY_ID.CH08_GUARDIAN]: Object.freeze({
      id: SHOOTING_ENEMY_ID.CH08_GUARDIAN,
      kind: 'boss', implemented: true,
      name: '塔の守護者', displayName: 'TOWER GUARDIAN　塔の守護者',
      image: 'images/remnant_03_battle.webp', element: 'light',
      gaugeHps: Object.freeze([9500,12500]), gauges: 2,
      bulletSpeed: 250, fireRate: 920, bulletDamage: 175,
      behavior: 'barrage_v1', uiScale: 1.03,
    }),

    // ------------------------------------------------------------
    // SPECIAL EVENT - 無貌の天使
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.FACELESS]: Object.freeze({
      id: SHOOTING_ENEMY_ID.FACELESS,
      kind: 'boss',
      implemented: true,
      name: 'フェイスレス',
      displayName: 'FACELESS　無貌の天使',
      image: 'images/enemy_faceless_battle.webp',

      // 実HPはステージ側のfaceless.waveHpでwaveごとに上書きする。
      gaugeHp: 7600,
      gauges: 1,

      bulletSpeed: 225,
      fireRate: 820,
      bulletDamage: 145,

      behavior: 'faceless_event_v1',
      uiScale: 1.28,
    }),


    // ------------------------------------------------------------
    // DAILY RAID - SIGMA-IX
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.RAID_TEST]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_TEST,
      kind: 'boss',
      implemented: true,
      name: 'テスト',
      displayName: 'RAID ENEMY　テスト',
      image: 'images/raid_enemy_01_battle.webp',
      // build1590: 木属性（レイドのボス表と同じ）。敵弾・レーザーも木属性になる。
      element: 'wood',

      // 共有HPはSupabaseの日次レイド値で上書き。
      gaugeHp: 33334,
      gauges: 3,
      bulletSpeed: 248,
      fireRate: 820,
      bulletDamage: 190,
      behavior: 'barrage_v1',
      uiScale: 1.12,
      // build2137: レイドのギミック説明（raid_event.js RAID_BOSS_DEFS と同じ文言）
      raidGimmicks: Object.freeze([
        Object.freeze({ name: '弾幕レーザー', desc: '扇状の弾幕に、ときどき赤紫の直線の即死レーザーを混ぜて撃ってくる。当たると即戦闘不能。' }),
        Object.freeze({ name: '降機', desc: 'PHASE3で飛行船を降り、本体が高速で動き回る。3方向レーザー、突進、上空からの強襲を使い、乗り捨てた飛行船も極太レーザーで追ってくる。' }),
      ]),
      // build1643: 3ゲージ目（PHASE3）から立ち絵を差し替え。大きさは自キャラと同じ。
      phaseVisuals: Object.freeze({
        3: Object.freeze({ image: 'images/raid_enemy_01_battle_p3.webp', size: 'player' }),
      }),
    }),

    // ------------------------------------------------------------
    // DAILY RAID - シエン（build1570）
    // 紫煙をまとう剣士。月の5技を使う専用AI。闇属性。
    // 共有HPはSupabaseの日次レイド値で上書きされる。
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.RAID_SHIEN]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_SHIEN,
      kind: 'boss',
      implemented: true,
      name: 'シエン',
      displayName: 'RAID ENEMY　シエン',
      image: 'images/raid_enemy_02_battle.webp',
      element: 'dark',

      gaugeHp: 33334,
      gauges: 3,
      bulletSpeed: 270,
      fireRate: 960,
      bulletDamage: 210,
      contactDamage: 280,
      chargeSpeed: 600,

      behavior: 'shien_blade_v2',
      // build1583: 満月斬り/半月斬り/逆半月斬り/一閃/三巴。霞化と斬撃出血は継続。
      shienMechanics: true,
      // build2137: レイドのギミック説明（raid_event.js RAID_BOSS_DEFS と同じ文言）
      raidGimmicks: Object.freeze([
        Object.freeze({ name: '斬撃', desc: '予告ありの斬撃攻撃。PHASEが進むほど速くなる。' }),
        Object.freeze({ name: '霞化', desc: '分身している間は霞となり、すべての攻撃がすり抜ける。' }),
        Object.freeze({ name: '出血', desc: '斬撃を受けると出血し、毎秒最大HPの3%を失う。キャラを交代すると止まる。' }),
      ]),
      // 実表示倍率は shooting_core の味方立ち絵基準で算出。
      uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.RAID_CAMILLA]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_CAMILLA,
      kind: 'boss',
      implemented: true,
      name: 'カミラ',
      displayName: 'RAID ENEMY　カミラ',
      image: 'images/raid_enemy_03_battle.webp',
      element: 'fire',

      gaugeHp: 33334,
      gauges: 3,
      bulletSpeed: 200,
      fireRate: 860,
      bulletDamage: 205,

      // build1592: 蜘蛛の巣と吸血。浮遊弾・巣レーザー・捕縛罠・吸血子蜘蛛・火の属性バリア。
      // 攻撃はすべて shooting_core.js updateCamillaMechanics。
      behavior: 'camilla_v1',
      camillaMechanics: true,
      uiScale: 1.15,
      // build2137: レイドのギミック説明（raid_event.js RAID_BOSS_DEFS と同じ文言）
      raidGimmicks: Object.freeze([
        Object.freeze({ name: '属性バリア', desc: '弱点属性以外の攻撃を無効化する。' }),
        Object.freeze({ name: '蜘蛛の巣レーザー', desc: '予告のあと、巣の形にレーザーが走る。PHASE2からは赤紫の即死の巣が混ざる（DANGERの予告あり）。' }),
        Object.freeze({ name: '捕縛罠', desc: '足元に罠を仕掛ける。罠の上にいると捕縛され、しばらく動けなくなる。' }),
        Object.freeze({ name: '子蜘蛛', desc: '子蜘蛛が張り付いてHPを吸い、ボスを回復する。キャラを交代すると振り払える。' }),
        Object.freeze({ name: '大蜘蛛', desc: '火の属性バリアをまとう大きな蜘蛛（水属性のみ有効）。子蜘蛛より硬く、張り付くと2倍吸う。各ゲージで出現（3ゲージ目は2体）。' }),
      ]),
    }),
    // build2119: DAILY RAID ネリサ。水に溶け込む潜入者。水属性（木属性のみ有効の属性バリア）。
    // 弾幕は共通の barrage_v1。液状化・しずくの帳・満ち潮は shooting_core.js updateNerisaMechanics。
    [SHOOTING_ENEMY_ID.RAID_NERISA]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_NERISA,
      kind: 'boss',
      implemented: true,
      name: 'ネリサ',
      displayName: 'RAID ENEMY　ネリサ',
      // build2120: レイドのステージ名（編成画面の見出し・ステージ情報）
      raidStageTitle: '水底の暗躍者',
      image: 'images/raid_enemy_04_battle.webp',
      element: 'aqua',

      gaugeHp: 33334,
      gauges: 3,
      bulletSpeed: 236,
      fireRate: 900,
      bulletDamage: 200,

      behavior: 'barrage_v1',
      nerisaMechanics: true,
      uiScale: 1.25,
      // build2135: レイドのギミック説明（ロビーのRAID INFO・開幕前の告知と同じ文言は raid_event.js RAID_BOSS_DEFS.nerisa.gimmicks）
      raidGimmicks: Object.freeze([
        Object.freeze({ name: '属性バリア', desc: '弱点属性以外の攻撃を無効化する。' }),
        Object.freeze({ name: 'ヴェール', desc: 'すべての攻撃を無に帰す防御。爆風判定のある攻撃を当てると、ヴェールが爆散して剥がれる。' }),
        Object.freeze({ name: '液状分裂', desc: 'ネリサの固有ギミック。1撃300ダメージ以上の攻撃を食らうと、分裂する。分身体は最大2体まで召喚する。' }),
      ]),
    }),
    // build2361 / build2362: DAILY RAID アジュラ（光）。嗤う死神。第一形態は髑髏の盾を纏う（300HIT・弾を反射）。
    //  攻撃はすべて shooting_core.js updateAzuraMechanics（超速移動・横レーザー・遮蔽壁・ブラックホール・骸骨パペット召喚）。
    [SHOOTING_ENEMY_ID.RAID_AZURA]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_AZURA,
      kind: 'boss',
      implemented: true,
      name: 'アジュラ',
      displayName: 'RAID ENEMY　アジュラ',
      raidStageTitle: '嗤う死神',
      image: 'images/raid_enemy_05_battle.webp',
      element: 'light',

      gaugeHp: 33334,
      gauges: 3,
      bulletSpeed: 240,
      fireRate: 900,
      bulletDamage: 180,
      contactDamage: 0,

      behavior: 'azura_v1',
      azuraMechanics: true,
      uiScale: 1.2,
    }),
    // build2373: 期間限定イベント「― オリジン ―」のボス。弾幕・コア・置き弾は shooting_core.js updateOriginMechanics。
    //  HPはステージ（shooting_stages.js の ORIGIN）の bossGaugeHps が正本。
    [SHOOTING_ENEMY_ID.ORIGIN]: Object.freeze({
      id: SHOOTING_ENEMY_ID.ORIGIN,
      kind: 'boss',
      implemented: true,
      name: 'オリジン',
      displayName: 'ORIGIN　オリジン',
      image: 'images/origin_battle.webp',
      element: 'neutral',
      gaugeHp: 25000,
      gauges: 4,
      bulletSpeed: 200,
      fireRate: 99999,
      bulletDamage: 240,
      contactDamage: 0,
      behavior: 'origin_v1',
      originMechanics: true,
      uiScale: 1.5,
    }),
    // build2409: テスト「星図の創造主」のボス。攻撃・移動は shooting_core.js updateCosmosMechanics。HPはステージの bossGaugeHps が正本。
    [SHOOTING_ENEMY_ID.COSMOS_BOSS]: Object.freeze({
      id: SHOOTING_ENEMY_ID.COSMOS_BOSS,
      kind: 'boss',
      implemented: true,
      name: '星図の創造主',
      displayName: 'ASTRAL MAKER　星図の創造主',
      image: 'images/cosmos_boss_battle.webp',
      element: 'neutral',
      gaugeHp: 20000,
      gauges: 3,
      bulletSpeed: 200,
      fireRate: 99999,
      bulletDamage: 160,
      contactDamage: 0,
      behavior: 'cosmos_v1',
      cosmosMechanics: true,
      uiScale: 1.35,
    }),
    // build2362 / build2368: アジュラが召喚する骸骨パペット。無属性（属性バリアなし）。10秒で消える。倒してもレイドの得点には入らない。移動・攻撃は updateAzuraMechanics。
    [SHOOTING_ENEMY_ID.RAID_AZURA_PUPPET]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_AZURA_PUPPET, kind: 'normal', implemented: true,
      name: '骸骨パペット', displayName: 'RAID　骸骨パペット',
      element: 'neutral', attackType: 'none', image: 'images/raid_azura_puppet_battle.webp', // build2368: 属性バリアを張らない（無属性）
      hp: 3900, contactDamage: 0, moveSpeed: 0, scoreValue: 0, // build2428: 6000→3900（65%）。実際のHPは shooting_core.js AZURA.puppetHp
      behavior: 'azura_puppet_v1', uiScale: 1.7, // build2367: アジュラの約0.8倍の大きさ
    }),
    // build2125: ネリサの分裂体。一撃300超えの液状化から再生する時に生まれる（build2135: HP1000）。
    // 移動・弾幕（本体と同じ）は shooting_core.js updateNerisaClones。倒してもレイドのスコアには入らない。
    [SHOOTING_ENEMY_ID.RAID_NERISA_CLONE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_NERISA_CLONE, kind: 'normal', implemented: true,
      name: 'ネリサ（分裂体）', displayName: 'RAID　ネリサ（分裂体）',
      element: 'aqua', attackType: 'none', image: 'images/raid_enemy_04_battle.webp',
      hp: 1000, contactDamage: 0, moveSpeed: 0, scoreValue: 0, // build2135: 2000→1000
      behavior: 'nerisa_clone_v1', uiScale: 1.25, // build2135: 本体と見分けやすいよう小さく（1.6→1.25）
    }),

    // ------------------------------------------------------------
    // build2150: 期間限定イベント「パラレル・ソワレ」
    //  ボス：謎の主催者（闇）。料理（皿・シャンパンタワー）は光属性で個別HP（闇で壊しやすい）。人間は無属性。
    //  夜会の客：撃っても反撃しない「的」。partyValue＞0＝料理（倒すと加点）／＜0＝人間（倒すと減点）。
    //  動き・出現・加減点は shooting_core.js updatePartyMechanics。scoreValue は使わない（0）。
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.PARTY_HOST]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PARTY_HOST, kind: 'boss', implemented: true,
      name: '謎の主催者', displayName: 'PARALLEL SOIREE　謎の主催者',
      image: 'images/event_party_host_battle.webp', element: 'dark',
      gaugeHp: 5000, gauges: 3,
      bulletSpeed: 230, fireRate: 900, bulletDamage: 190,
      behavior: 'barrage_v1', uiScale: 1.2,
    }),
    // build2480: 百八ノ鐘 EXのボス。攻撃・移動は js/newyear_ex.js。HPはステージの bossGaugeHps が正本
    [SHOOTING_ENEMY_ID.NEWYEAR_MAGDALENA]: Object.freeze({
      id: SHOOTING_ENEMY_ID.NEWYEAR_MAGDALENA, kind: 'boss', implemented: true,
      name: 'マグダレーナ（黒椿）', displayName: 'MAGDALENA　マグダレーナ（黒椿）',
      image: 'images/newyear_ex_magdalena_battle.webp', element: 'dark',
      gaugeHp: 30000, gauges: 3, bulletSpeed: 200, fireRate: 99999, bulletDamage: 0, contactDamage: 0,
      behavior: 'newyear_ex_v1', newyearExMechanics: true, uiScale: 1.75,
    }),
    // build2542: 正月特別降臨「焔羊の眠り姫 メイリン」（火）。攻撃・移動は js/meilin_battle.js。共有HPはサーバーの値で上書き
    [SHOOTING_ENEMY_ID.RAID_MEILIN]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RAID_MEILIN, kind: 'boss', implemented: true,
      name: 'メイリン', displayName: '正月特別降臨　メイリン', raidStageTitle: '焔羊の眠り姫',
      image: 'images/raid_enemy_06_battle.webp', element: 'fire',
      gaugeHp: 33334, gauges: 3, bulletSpeed: 100, fireRate: 99999, bulletDamage: 0, contactDamage: 220,
      behavior: 'meilin_v1', meilinMechanics: true, uiScale: 1.75,
      raidBarriers: Object.freeze([
        // build2546: 前後にゆらゆら揺れて邪魔をする
        Object.freeze({ xRate:.29, yRate:.575, widthRate:.54, height:23, moveRangeRate:.05, moveSpeed:.5, swayYRate:.055, swayYSpeed:1.15, swayYPhase:0, contactDamage:80 }),
        Object.freeze({ xRate:.71, yRate:.645, widthRate:.54, height:23, moveRangeRate:.05, moveSpeed:.5, swayYRate:.055, swayYSpeed:.95, swayYPhase:2.4, contactDamage:80 }),
      ]),
    }),
    [SHOOTING_ENEMY_ID.MEILIN_LAMB]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MEILIN_LAMB, kind: 'normal', implemented: true, name: '炎の羊', displayName: '炎の羊', element: 'neutral', attackType: 'none',
      image: 'images/meilin_lamb_front.webp', hp: 420, contactDamage: 80, moveSpeed: 0, scoreValue: 0, behavior: 'newyear_v1', uiScale: 1,
    }),
    [SHOOTING_ENEMY_ID.NEWYEAR_MAG]: Object.freeze({ // build2489: 正月バトルのマグダレーナ。倒すとクリア条件を満たす（攻撃は newyear_battle.js）
      id: SHOOTING_ENEMY_ID.NEWYEAR_MAG, kind: 'normal', implemented: true, name: 'マグダレーナ', displayName: 'マグダレーナ', element: 'neutral', attackType: 'none',
      image: 'images/newyear_ex_magdalena_battle.webp', hp: 40000, contactDamage: 110, moveSpeed: 0, scoreValue: 0, behavior: 'newyear_v1', uiScale: 2.1,
    }),
    [SHOOTING_ENEMY_ID.PARTY_DISH]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PARTY_DISH, kind: 'normal', implemented: true,
      name: '料理', displayName: 'SOIREE　料理', element: 'light', attackType: 'none',
      image: 'images/event_party_dish.webp', hp: 260, contactDamage: 0, moveSpeed: 0, scoreValue: 0,
      behavior: 'party_guest_v1', partyValue: 300, partyKind: 'food', uiScale: 0.78,
    }),
    [SHOOTING_ENEMY_ID.PARTY_TOWER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PARTY_TOWER, kind: 'normal', implemented: true,
      name: 'シャンパンタワー', displayName: 'SOIREE　シャンパンタワー', element: 'light', attackType: 'none',
      image: 'images/event_party_tower.webp', hp: 1800, contactDamage: 0, moveSpeed: 0, scoreValue: 0,
      behavior: 'party_guest_v1', partyValue: 1500, partyKind: 'food', uiScale: 1.15,
    }),
    [SHOOTING_ENEMY_ID.PARTY_WAITER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PARTY_WAITER, kind: 'normal', implemented: true,
      name: '給仕', displayName: 'SOIREE　給仕', element: 'neutral', attackType: 'none',
      image: 'images/event_party_waiter.webp', hp: 520, contactDamage: 0, moveSpeed: 0, scoreValue: 0,
      behavior: 'party_guest_v1', partyValue: -500, partyKind: 'human', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.PARTY_GUEST_A]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PARTY_GUEST_A, kind: 'normal', implemented: true,
      name: '貴婦人', displayName: 'SOIREE　貴婦人', element: 'neutral', attackType: 'none',
      image: 'images/event_party_guest_a.webp', hp: 520, contactDamage: 0, moveSpeed: 0, scoreValue: 0,
      behavior: 'party_guest_v1', partyValue: -500, partyKind: 'human', uiScale: 1.0,
    }),
    [SHOOTING_ENEMY_ID.PARTY_GUEST_B]: Object.freeze({
      id: SHOOTING_ENEMY_ID.PARTY_GUEST_B, kind: 'normal', implemented: true,
      name: '紳士', displayName: 'SOIREE　紳士', element: 'neutral', attackType: 'none',
      image: 'images/event_party_guest_b.webp', hp: 520, contactDamage: 0, moveSpeed: 0, scoreValue: 0,
      behavior: 'party_guest_v1', partyValue: -500, partyKind: 'human', uiScale: 1.0,
    }),

    // build1759: 記憶決戦の守護者。生きている間はボスに攻撃が通らない。頑丈（弱い攻撃は無効）。
    // 子蜘蛛（吸血）を撒く。移動・子蜘蛛は shooting_core.js updateMemoryMechanics。
    [SHOOTING_ENEMY_ID.MEMORY_BLUE_CAMILLA]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MEMORY_BLUE_CAMILLA, kind: 'normal', implemented: true,
      name: 'カミラ', displayName: 'MEMORY / CAMILLA',
      element: 'aqua', attackType: 'none', image: 'images/memory_blue_camilla.webp',
      fallbackImage: 'images/raid_enemy_03_battle.webp',
      hp: 2600, contactDamage: 0, moveSpeed: 0, scoreValue: 900,
      behavior: 'memory_guardian_v1', uiScale: 1.85, // build1763: リヴィアより少し小さいくらい（約125px）
    }),

    // build1866: 記憶決戦「ヘイズ」。闇の陽炎。怪腕・燃焼・陽炎・ヘルフレイムは shooting_core.js updateHazeMechanics。
    // build1982: 記憶決戦「監視者の記憶：オーバーシア」（木属性）。弾幕・監視の眼は既存オーバーシアと同じ。
    //  掟（禍眼・凝視と安全地帯）は shooting_stages.js の MEMORY_BATTLE_STAGES（no:5）と shooting_core.js。
    [SHOOTING_ENEMY_ID.MEMORY_OVERSEER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MEMORY_OVERSEER,
      kind: 'boss', implemented: true,
      name: 'オーバーシア', displayName: 'MEMORY　オーバーシア',
      image: 'images/remnant_oversheer.webp', element: 'wood',
      gaugeHps: Object.freeze([9000, 10500, 12500]), gauges: 3,
      bulletSpeed: 250, fireRate: 920, bulletDamage: 175,
      behavior: 'barrage_v1', uiScale: 1.0,
      overseerWatch: Object.freeze({ homingTurnRadPerSec: 2.4 }),
    }),
    // オーバーシアのしもべ（監視の眼）。攻撃はしない。首振りしながら扇形の視界で自機を探す
    [SHOOTING_ENEMY_ID.MEMORY_WATCHER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MEMORY_WATCHER, kind: 'normal', implemented: true,
      name: 'オーバーシアのしもべ', displayName: 'MEMORY　オーバーシアのしもべ',
      element: 'wood', attackType: 'none', image: 'images/remnant_01_zako.webp',
      hp: 1200, moveSpeed: 26, scoreValue: 400, behavior: 'po_watcher_v1', uiScale: 0.86,
      visionRangeRate: 0.62, visionFullRange: true, visionHalfAngleDeg: 19, sweepRad: 0.85, sweepSpeed: 0.55, // build1991: 視界は画面端まで
    }),
    [SHOOTING_ENEMY_ID.MEMORY_HAZE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MEMORY_HAZE, kind: 'boss', implemented: true,
      name: 'ヘイズ', displayName: 'MEMORY　ヘイズ',
      image: 'images/haze_battle.webp', element: 'dark',
      gaugeHp: 8000, gauges: 3,
      bulletSpeed: 236, fireRate: 900, bulletDamage: 185,
      behavior: 'barrage_v1', hazeMechanics: true, uiScale: 1.22,
    }),
    // 陽炎の分身（本体も同じ見た目）。HP・位置・射撃は updateHazeMechanics が管理。
    [SHOOTING_ENEMY_ID.MEMORY_HAZE_MIRAGE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.MEMORY_HAZE_MIRAGE, kind: 'normal', implemented: true,
      name: 'ヘイズ', displayName: 'MEMORY / HAZE',
      element: 'dark', attackType: 'none', image: 'images/haze_battle.webp',
      hp: 1500, contactDamage: 0, moveSpeed: 0, scoreValue: 0,
      behavior: 'haze_mirage_v1', uiScale: 1.4,
    }),

    // カミラが召喚する子蜘蛛（吸血）。通常敵として撃ち落とせる。
    [SHOOTING_ENEMY_ID.CAMILLA_SPIDERLING]: Object.freeze({
      id: SHOOTING_ENEMY_ID.CAMILLA_SPIDERLING, kind: 'normal', implemented: true,
      name: '血吸いの子蜘蛛', displayName: 'CAMILLA / SPIDERLING',
      element: 'neutral', attackType: 'contact', image: 'images/remnant_spider_small.webp',
      hp: 300, contactDamage: 0, moveSpeed: 72, scoreValue: 150,
      behavior: 'camilla_spiderling_v1', uiScale: 0.72,
    }),
    // build2266: レイド・カミラの大蜘蛛。火の属性バリア（水属性のみ有効）。子蜘蛛と同じく張り付いて吸血する。
    //  HPは子蜘蛛の2.5倍、吸う量（＝カミラの回復量）は2倍。出現数は shooting_core.js CAMILLA_BIG_SPIDER_PER_TIER。
    [SHOOTING_ENEMY_ID.CAMILLA_BIG_SPIDER]: Object.freeze({
      id: SHOOTING_ENEMY_ID.CAMILLA_BIG_SPIDER, kind: 'normal', implemented: true,
      name: '血吸いの大蜘蛛', displayName: 'CAMILLA / GREAT SPIDER',
      element: 'fire', attackType: 'contact', image: 'images/enemy_spider.webp',
      hp: 750, contactDamage: 0, moveSpeed: 54, scoreValue: 400,
      behavior: 'camilla_spiderling_v1', uiScale: 1.35,
    }),


    // ------------------------------------------------------------
    // SPECIAL STAGE - 超弾幕（パフォーマンス検証用ストレステスト）
    // 見た目は徹底的に簡素化し、弾数の生値だけで重さを測る想定。
    // 4発被弾で撃破される想定のダメージ値(bulletDamage)にしてある。
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.BULLET_HELL_TEST]: Object.freeze({
      id: SHOOTING_ENEMY_ID.BULLET_HELL_TEST,
      kind: 'boss',
      implemented: true,
      name: 'テストエネミー',
      displayName: 'SPECIAL STAGE　超弾幕',
      image: 'images/testenemy_battle_up.webp',

      // WAVE(フェーズ)3段。各段のHPは軽め＝早く弾幕密度が上がる方を優先。
      gaugeHp: 5000,
      gauges: 3,

      bulletSpeed: 230,
      fireRate: 300,
      // 標準HP帯(エリ670前後)を基準に「4発で撃破」相当。
      // キャラのHPにより多少前後する点は許容。
      bulletDamage: 180,

      behavior: 'bullet_hell_test_v1',
      uiScale: 1.0,
    }),


    // build2382: サブショット厳選 STAGE 3 のボス（無属性・PHASE2段・絵は仮にすこあちゃん）
    [SHOOTING_ENEMY_ID.SUBLAB_BOSS]: Object.freeze({
      id: SHOOTING_ENEMY_ID.SUBLAB_BOSS,
      kind: 'boss',
      implemented: true,
      name: '厳選の主',
      displayName: 'DUAL STAR　厳選の主',
      image: 'images/testenemy_battle_up.webp',
      element: 'neutral',
      gaugeHps: Object.freeze([9000, 11000]),
      gauges: 2,
      bulletSpeed: 240,
      fireRate: 860,
      bulletDamage: 150,
      behavior: 'barrage_v1',
      uiScale: 1.0,
    }),

    // ------------------------------------------------------------
    // build1691: 死線（build1692: 位相回遊の「死線」階専用。HPはステージ側 bossGaugeHps で決める）
    // 超弾幕（理想郷 -ノア-）の左右対称レーン弾幕を、すべて即死弾（WARNING）に置き換えたBOSS。
    // 自機狙い・追従弾はなし。弾の並びを読んで隙間をくぐり抜ける。
    // bulletDamage は即死弾（999999固定）なので実質使わない。
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.LETHAL_BARRAGE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.LETHAL_BARRAGE,
      kind: 'boss',
      implemented: true,
      name: '死線',
      displayName: 'PHASE ODYSSEY　死線',
      image: 'images/testenemy_battle_up.webp',
      element: 'neutral',
      gaugeHp: 4500,
      gauges: 3,
      bulletSpeed: 190,
      fireRate: 400,
      bulletDamage: 999999,
      behavior: 'lethal_barrage_v1',
      uiScale: 1.0,
    }),

    // ------------------------------------------------------------
    // SPECIAL STAGE - 楽園 -ノア-
    // スコアアタック用テスト敵とは分離した専用BOSS。
    // 弾幕ロジックは既存 bullet_hell_test_v1 を流用する。
    // ------------------------------------------------------------
    // build1485: 残響の塔15F BOSS。PHASE2構成・WARNING常駐・暗転。
    [SHOOTING_ENEMY_ID.TOWER15_BOSS]: Object.freeze({
      id: SHOOTING_ENEMY_ID.TOWER15_BOSS,
      kind: 'boss',
      implemented: true,
      name: 'トワ',
      displayName: 'ECHO TOWER 15F　トワ',
      image: 'images/tower15_boss_battle.webp',
      element: 'dark',
      gaugeHps: Object.freeze([11000, 13000]),
      gauges: 2,
      bulletSpeed: 180,
      fireRate: 140,
      bulletDamage: 240,
      behavior: 'tower15_echo_v1',
      uiScale: 1.1,
    }),

    // build1630: SPECIAL STAGE 律動（リズム弾幕・試作）。弾は譜面のゲートのみ。
    [SHOOTING_ENEMY_ID.RHYTHM_GATE]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RHYTHM_GATE,
      kind: 'boss',
      implemented: true,
      name: 'リズム',
      displayName: 'SPECIAL STAGE　リズム',
      image: 'images/rhythm_masquerade_battle.webp',
      element: 'dark',
      gaugeHp: 10000,   // build1636: 1PHASE 1万 × 3 = 3万
      gauges: 3,
      bulletSpeed: 0,
      fireRate: 0,
      bulletDamage: 240,
      behavior: 'rhythm_gate_v1',
      uiScale: 1.0,
    }),

    // build1637: 律動 上級。最上級と同じリズムで2PHASEまで。
    [SHOOTING_ENEMY_ID.RHYTHM_GATE_ADVANCED]: Object.freeze({
      id: SHOOTING_ENEMY_ID.RHYTHM_GATE_ADVANCED,
      kind: 'boss',
      implemented: true,
      name: 'リズム',
      displayName: 'SPECIAL STAGE　リズム',
      image: 'images/rhythm_masquerade_battle.webp',
      element: 'dark',
      gaugeHp: 10000,
      gauges: 2,
      bulletSpeed: 0,
      fireRate: 0,
      bulletDamage: 240,
      behavior: 'rhythm_gate_v1',
      uiScale: 1.0,
    }),

    [SHOOTING_ENEMY_ID.NOAH]: Object.freeze({
      id: SHOOTING_ENEMY_ID.NOAH,
      kind: 'boss',
      implemented: true,
      name: '理想郷：ノア',
      displayName: 'SPECIAL STAGE　理想郷：ノア',
      image: 'images/noah_battle.webp',
      element: 'light', // 光属性：本体と発射弾の共通属性

      gaugeHp: 5000,
      gauges: 3,

      bulletSpeed: 230,
      fireRate: 300,
      bulletDamage: 180,

      behavior: 'bullet_hell_test_v1',
      uiScale: 1.0,
    }),

    [SHOOTING_ENEMY_ID.REMNANT_04]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_04,
      kind: 'boss',
      remnantNo: 4,
      implemented: true,
      name: 'サキエル',
      displayName: 'REMNANT 04　サキエル',
      image: 'images/enemy_sakiel_battle.webp',

      // CHAPTER04-04「美しい弾幕」本実装。
      // 超軽量を維持しつつ、螺旋とウェーブを多色で見せる。
      gaugeHp: 13500,
      gauges: 3,
      bulletSpeed: 190,
      fireRate: 860,
      bulletDamage: 205,

      behavior: 'beautiful_boss_v1',
      uiScale: 1.18,
    }),
    [SHOOTING_ENEMY_ID.REMNANT_05]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_05,
      kind: 'boss',
      remnantNo: 5,
      implemented: true,
      name: 'ミラージュ',
      displayName: 'REMNANT 05　ミラージュ',
      image: 'images/remnant_05_battle.webp',
      gaugeHp: 4500,
      gauges: 3,
      bulletSpeed: 240,
      fireRate: 820,
      bulletDamage: 220,
      behavior: 'barrage_v1',
      uiScale: 1.20,
    }),
    // ------------------------------------------------------------
    // RANDOM AMBUSH - 竜型レムナント（亜種）。内部IDは互換のため overseer_ambush のまま
    // ------------------------------------------------------------
    [SHOOTING_ENEMY_ID.OVERSEER_AMBUSH]: Object.freeze({
      id: SHOOTING_ENEMY_ID.OVERSEER_AMBUSH,
      kind: 'boss',
      implemented: true,
      name: '竜型レムナント（亜種）',
      displayName: 'EMERGENCY　竜型レムナント（亜種）',
      image: 'images/remnant_01_blk_battle.webp',
      gaugeHp: 2500,
      gauges: 1,
      bulletSpeed: 210,
      fireRate: 920,
      bulletDamage: 350,
      behavior: 'overseer_ambush_v1',
      uiScale: 1.0,
    }),

    [SHOOTING_ENEMY_ID.REMNANT_06]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_06,
      kind: 'boss',
      remnantNo: 6,
      implemented: false,
    }),
    [SHOOTING_ENEMY_ID.REMNANT_07]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_07,
      kind: 'boss',
      remnantNo: 7,
      implemented: false,
    }),
    [SHOOTING_ENEMY_ID.REMNANT_08]: Object.freeze({
      id: SHOOTING_ENEMY_ID.REMNANT_08,
      kind: 'boss',
      remnantNo: 8,
      implemented: false,
    }),
  });

  // ------------------------------------------------------------
  // build1661: 残響の塔16〜20F。元のボス（行動・ギミック）をそのまま使い、塔用に攻撃だけ強化した別定義。
  //  ・16〜18F：レイドボス（単騎の高難度）。HPはステージ側（bossGaugeHps）で設定。
  //    raidVisualId：レイドと同じ背景・表示サイズ（CSSの [data-raid-boss]）を使うための見た目用ID。
  //  ・20F：トワEX（15Fより強い）。
  // ------------------------------------------------------------
  const towerVariant = (baseId, patch) => Object.freeze({ ...SHOOTING_ENEMIES_BASE[baseId], ...patch });
  const SHOOTING_ENEMY_TOWER_VARIANTS = Object.freeze({
    [SHOOTING_ENEMY_ID.TOWER16_TEST]: towerVariant(SHOOTING_ENEMY_ID.RAID_TEST, {
      id: SHOOTING_ENEMY_ID.TOWER16_TEST, displayName: 'ECHO TOWER 16F　テスト',
      raidVisualId: SHOOTING_ENEMY_ID.RAID_TEST,
      bulletSpeed: 258, fireRate: 760, bulletDamage: 215,
    }),
    [SHOOTING_ENEMY_ID.TOWER17_CAMILLA]: towerVariant(SHOOTING_ENEMY_ID.RAID_CAMILLA, {
      id: SHOOTING_ENEMY_ID.TOWER17_CAMILLA, displayName: 'ECHO TOWER 17F　カミラ',
      raidVisualId: SHOOTING_ENEMY_ID.RAID_CAMILLA,
      bulletSpeed: 210, fireRate: 790, bulletDamage: 225,
    }),
    [SHOOTING_ENEMY_ID.TOWER18_SHIEN]: towerVariant(SHOOTING_ENEMY_ID.RAID_SHIEN, {
      id: SHOOTING_ENEMY_ID.TOWER18_SHIEN, displayName: 'ECHO TOWER 18F　シエン',
      raidVisualId: SHOOTING_ENEMY_ID.RAID_SHIEN,
      bulletSpeed: 282, fireRate: 890, bulletDamage: 230, contactDamage: 310, chargeSpeed: 640,
    }),
    [SHOOTING_ENEMY_ID.TOWER19_RHYTHM]: towerVariant(SHOOTING_ENEMY_ID.RHYTHM_GATE, {
      id: SHOOTING_ENEMY_ID.TOWER19_RHYTHM, displayName: 'ECHO TOWER 19F　リズム',
      // build1671: 単騎向けに被弾ダメージを軽減（240→140。リズム共通の20%軽減後は 192→112）
      bulletDamage: 140,
    }),
    // build1877: 夜明け — 中ボス3体（塔16〜18Fの調整を流用。3人編成なので弾の威力は少し控えめ）と、トワ（光）
    [SHOOTING_ENEMY_ID.DAWN_CAMILLA]: towerVariant(SHOOTING_ENEMY_ID.RAID_CAMILLA, {
      id: SHOOTING_ENEMY_ID.DAWN_CAMILLA, displayName: 'SPECIAL STAGE　カミラ',
      raidVisualId: SHOOTING_ENEMY_ID.RAID_CAMILLA,
      bulletSpeed: 210, fireRate: 790, bulletDamage: 205,
    }),
    [SHOOTING_ENEMY_ID.DAWN_SHIEN]: towerVariant(SHOOTING_ENEMY_ID.RAID_SHIEN, {
      id: SHOOTING_ENEMY_ID.DAWN_SHIEN, displayName: 'SPECIAL STAGE　シエン',
      raidVisualId: SHOOTING_ENEMY_ID.RAID_SHIEN,
      bulletSpeed: 282, fireRate: 890, bulletDamage: 210, contactDamage: 290, chargeSpeed: 640,
    }),
    [SHOOTING_ENEMY_ID.DAWN_TEST]: towerVariant(SHOOTING_ENEMY_ID.RAID_TEST, {
      id: SHOOTING_ENEMY_ID.DAWN_TEST, displayName: 'SPECIAL STAGE　テスト',
      raidVisualId: SHOOTING_ENEMY_ID.RAID_TEST,
      bulletSpeed: 258, fireRate: 760, bulletDamage: 200,
    }),
    [SHOOTING_ENEMY_ID.DAWN_TOWA]: towerVariant(SHOOTING_ENEMY_ID.TOWER15_BOSS, {
      id: SHOOTING_ENEMY_ID.DAWN_TOWA, name: 'トワ', displayName: 'SPECIAL STAGE　トワ -光の姿-',
      image: 'images/towa_light_battle.webp', element: 'light',
      // build1970: 実際のHPはステージ側（towaDawn.segments）が正。表示用にそろえておく
      gaugeHps: Object.freeze([4250, 4250]), gauges: 2,
      bulletSpeed: 190, bulletDamage: 230,
    }),
    [SHOOTING_ENEMY_ID.TOWER20_TOWA_EX]: towerVariant(SHOOTING_ENEMY_ID.TOWER15_BOSS, {
      id: SHOOTING_ENEMY_ID.TOWER20_TOWA_EX, name: 'トワ', displayName: 'ECHO TOWER 20F　トワ EX',
      gaugeHps: Object.freeze([15000, 17000]), gauges: 2,
      bulletSpeed: 196, bulletDamage: 265,
    }),
  });
  const SHOOTING_ENEMIES = Object.freeze({ ...SHOOTING_ENEMIES_BASE, ...SHOOTING_ENEMY_TOWER_VARIANTS });

  const DEFAULT_SHOOTING_ENEMY_ID = SHOOTING_ENEMY_ID.REMNANT_01;

  function getShootingEnemy(enemyId) {
    return SHOOTING_ENEMIES[String(enemyId || '')] || null;
  }

  function getDefaultShootingEnemy() {
    return getShootingEnemy(DEFAULT_SHOOTING_ENEMY_ID);
  }

  function isShootingEnemyImplemented(enemyId) {
    const enemy = getShootingEnemy(enemyId);
    return !!(enemy && enemy.implemented);
  }

  function getShootingNormalEnemies() {
    return Object.values(SHOOTING_ENEMIES).filter(enemy => enemy && enemy.kind === 'normal');
  }

  function getShootingBossEnemies() {
    return Object.values(SHOOTING_ENEMIES).filter(enemy => enemy && enemy.kind === 'boss');
  }

  window.ShootingEnemies = Object.freeze({
    SHOOTING_ENEMY_ID,
    SHOOTING_ENEMIES,
    DEFAULT_SHOOTING_ENEMY_ID,
    getShootingEnemy,
    getDefaultShootingEnemy,
    isShootingEnemyImplemented,
    getShootingNormalEnemies,
    getShootingBossEnemies,
  });
})();
