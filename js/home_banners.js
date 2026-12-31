// =========================================================
// Zeraphia Home Event Banners
// =========================================================
// ホーム上部イベントバナーの管理ファイル。
// バナーを増やす場合は images/ に画像を追加し、この配列に1件追加するだけでOK。
// index.html のHTML本体は基本的に触らなくてOK。
//
// actionTab: タップ時に移動するタブ
//   'main' / 'ninmu' / 'zukan' / 'summon' / 'setting'
// hidden: true にすると一覧に出さない
// =========================================================

// build2150: 期間限定イベント「パラレル・ソワレ」の開催期間（日本時間）。ここだけ書き換えれば
//  ホームバナーの表示・イベント画面の出撃可否（party_event.js）がそろって切り替わる。
//  サーバー側の受付期間（party_event_server_spec.md）も同じ日時にそろえること。
window.PARTY_EVENT_PERIOD = Object.freeze({
  start: '2026-11-24T00:00:00+09:00',
  end:   '2026-12-01T23:59:59+09:00'
});
window.isPartyEventOpenNow = function(){
  try{
    const p = window.PARTY_EVENT_PERIOD, t = Date.now();
    return t >= Date.parse(p.start) && t <= Date.parse(p.end);
  }catch(_){ return false; }
};

// build2480: 正月イベント「百八ノ鐘」の開催期間（日本時間）。サーバー側の期間も同じ日時にそろえること。
window.NEWYEAR_EVENT_PERIOD = Object.freeze({
  start: '2026-12-30T00:00:00+09:00',
  end:   '2027-01-06T23:59:59+09:00'
});
// build2488: 一般公開のスイッチはサーバーが持つ（設定値 public_open → get_newyear_event_state の open）。
//  js/newyear_event.js が起動時に確かめて、開いていれば true にする。それまでは DEV（管理者）だけに出る。
window.NEWYEAR_SERVER_OPEN = false;
window.NEWYEAR_OMIKUJI_START = '2026-12-31T12:00:00+09:00'; // おみくじの解放
window.isNewYearEventOpenNow = function(){
  try{
    if(window.NEWYEAR_SERVER_OPEN !== true) return false;
    const p = window.NEWYEAR_EVENT_PERIOD, t = Date.now();
    return t >= Date.parse(p.start) && t < Date.parse(p.end);
  }catch(_){ return false; }
};

// build2330：クリスマスイベント「ドリーム・ナイト」の開催期間（日本時間）。
//  ホームのバナーは js/xmas_event.js より先に並べるため、期間の判定はここにも持つ（パラレル・ソワレと同じ）。
//  js/xmas_event.js の XMAS_EVENT_PERIOD と同じ日時にすること。
if(!window.XMAS_EVENT_PERIOD){
  window.XMAS_EVENT_PERIOD = Object.freeze({
    start: '2026-12-07T00:00:00+09:00',
    end:   '2026-12-25T23:59:59+09:00'
  });
}
if(typeof window.isXmasEventOpenNow !== 'function'){
  window.isXmasEventOpenNow = function(){
    try{
      const p = window.XMAS_EVENT_PERIOD, t = Date.now();
      return t >= Date.parse(p.start) && t <= Date.parse(p.end);
    }catch(_){ return false; }
  };
}

// ホームから「星降ル夜」のパーティ編成を開く
window.openCosmosTestFromHome = function(){
  // build2435: まず星図（12星座あつめ）の画面を開く。そこから出撃（js/cosmos_zodiac.js）
  if(typeof window.openCosmosZodiac === 'function'){ window.openCosmosZodiac(); return; }
  if(typeof window.openShootingEvent === 'function') window.openShootingEvent({ stageId: 'shooting_test_cosmos' });
  else if(typeof window.showToast === 'function') window.showToast('戦闘の準備ができていません。少し待ってからもう一度お試しください');
};

window.HOME_EVENT_BANNERS = [
  {
    // build2480: 正月イベント「百八ノ鐘」（js/newyear_event.js）。開催期間外（管理者以外）は出さない
    id: 'event_newyear_108',
    img: 'images/home_banner_newyear.webp',
    alt: '正月イベント 百八ノ鐘',
    actionName: 'openNewYearEventFromHome',
    get hidden(){
      let admin = !!(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled());
      try{ admin = admin || localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){}
      return !(admin || window.isNewYearEventOpenNow());
    }
  },
  {
    id: 'test_cosmos_hoshifuru',
    img: 'images/banner_cosmos_test.webp?v=2412',
    alt: '星降ル夜',
    actionName: 'openCosmosTestFromHome'
  },
  {
    // build2373: 期間限定イベント「― オリジン ―」（js/origin_event.js）。ゲリラ開催なので、サーバーが開催中と返した時だけ出す（管理者は常に）
    id: 'event_origin',
    img: 'images/home_banner_origin.webp',
    alt: '期間限定イベント ― オリジン ―',
    actionName: 'openOriginEventFromHome',
    get hidden(){
      let admin = !!(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled());
      try{ admin = admin || localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){}
      return !(admin || (typeof window.isOriginEventOpenNow === 'function' && window.isOriginEventOpenNow()));
    }
  },
  {
    // build2273: クリスマスイベント「ドリーム・ナイト ～笑う聖夜の贈り主～」（js/xmas_event.js）。開催期間外（管理者以外）は出さない
    id: 'event_xmas_dream_night',
    img: 'images/home_banner_xmas.webp',
    alt: 'クリスマスイベント ドリーム・ナイト ～笑う聖夜の贈り主～',
    actionName: 'openXmasEventFromHome',
    get hidden(){
      let admin = !!(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled());
      try{ admin = admin || localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){}
      return !(admin || (typeof window.isXmasEventOpenNow === 'function' && window.isXmasEventOpenNow()));
    }
  },
  {
    // build2150: 期間限定イベント「パラレル・ソワレ」。開催期間外（管理者以外）は出さない
    id: 'event_party_soiree',
    img: 'images/home_banner_party.webp',
    alt: '期間限定イベント パラレル・ソワレ 〜並行世界への招待状〜',
    actionName: 'openPartyEventFromHome',
    get hidden(){
      // admin_mode.js より先に描かれても判定できるよう、管理者フラグは保存値も見る
      let admin = !!(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled());
      try{ admin = admin || localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){}
      return !(admin || window.isPartyEventOpenNow());
    }
  },
  {
    // build2062: ヘイズのホームバナーを降ろし、特別巡行「最恐 -デイノヴァ-」へ差し替え
    id: 'event_deinova_special',
    img: 'images/home_banner_deinova.webp',
    alt: '特別巡行 最恐 -デイノヴァ- Sランククリアで「SR デイノヴァ」を入手しよう！',
    actionName: 'openDeinovaSpecialFromHome',
    hidden: true
  },
  {
    id: 'event_faceless',
    img: 'images/home_banner_faceless_v1.webp',
    alt: 'フェイスレス降臨',
    actionName: 'openShootingEvent',
    hidden: true
  },
  {
    // build2543: 正月特別降臨（通常レイドとは別枠の期間限定レイド・12/31〜1/4）。期間外（管理者以外）は出さない
    id: 'event_special_raid_meilin',
    img: 'images/raid_banner_meilin.webp',
    alt: '正月特別降臨 期間限定レイド 焔羊の眠り姫',
    actionName: 'openSpecialRaid',
    get hidden(){
      let admin = !!(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled());
      try{ admin = admin || localStorage.getItem('sasaphia_admin_mode_v1') === '1'; }catch(_){}
      const t = Date.now();
      return !(admin || (t >= Date.parse('2026-12-31T00:00:00+09:00') && t < Date.parse('2027-01-05T00:00:00+09:00')));
    }
  },
  {
    id: 'event_daily_raid',
    img: 'images/raid_banner_01.webp',
    alt: 'DAILY RAID BATTLE',
    actionName: 'openDailyRaid',
    // build1594: その日のレイドボスのバナーに自動で差し替える（raid_event.js の RAID_BOSS_DEFS.banner）。
    // img は日替わりボスが分からない時の予備。
    raidBossBanner: true,
    hidden: false
  },
  {
    id: 'event_wolf_implemented',
    img: 'images/event_banner_03.webp',
    alt: 'ウルフ実装',
    actionName: 'openWolfGachaFromHome',
    hidden: true
  }
];
