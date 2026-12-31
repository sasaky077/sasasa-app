// =========================================================
// ZERAPHIA build2304 — キャラ枠用の小さい画像（サムネイル）
// ---------------------------------------------------------
// キャラ一覧・パーティ編成など、小さな枠に全員分を並べる所では、原寸（1254px）の
// chara_XX_panel.webp ではなく images/thumb/ の256px版を使う。
// 原寸のまま全員分を並べると、表示用のメモリが1枚約6MB×人数になり、iPhone（特にSE）で
// 重くなる・画像が欠ける・BGMが途切れる原因になっていた。サムネイルなら1枚約0.25MB。
// 新しいキャラを追加した時は images/thumb/ に256px版を置き、下の一覧に名前を足す
// （一覧に無い画像は原寸のまま使う）。
// =========================================================
(function(){
  'use strict';
  var NAMES = ["chara_01_panel.webp", "chara_02_panel.webp", "chara_03_b_panel.webp", "chara_03_panel.webp", "chara_04_panel.webp", "chara_05_panel.webp", "chara_06_panel.webp", "chara_07_panel.webp", "chara_08_panel.webp", "chara_09_b_panel.webp", "chara_09_panel.webp", "chara_101_panel.webp", "chara_102_panel.webp", "chara_103_panel.webp", "chara_10_panel.webp", "chara_111_panel.webp", "chara_112_b_panel.webp", "chara_112_panel.webp", "chara_113_panel.webp", "chara_114_panel.webp", "chara_115_panel.webp", "chara_116_panel.webp", "chara_11_b_panel.webp", "chara_11_panel.webp", "chara_12_panel.webp", "chara_13_panel.webp", "chara_14_panel.webp", "chara_15_panel.webp", "chara_16_panel.webp", "chara_17_panel.webp", "chara_18_panel.webp", "chara_19_panel.webp", "chara_20_b_panel.webp", "chara_20_panel.webp", "chara_21_panel.webp", "chara_22_panel.webp", "chara_23_panel.webp", "chara_24_panel.webp", "chara_25_panel.webp", "chara_26_panel.webp", "chara_27_panel.webp", "chara_28_panel.webp", "chara_29_panel.webp", "chara_30_panel.webp", "chara_31_panel.webp", "chara_32_panel.webp", "chara_33_panel.webp", "chara_34_panel.webp", "chara_35_panel.webp", "chara_36_b_panel.webp", "chara_36_panel.webp", "chara_37_panel.webp", "chara_38_panel.webp", "chara_39_b_panel.webp", "chara_39_panel.webp", "chara_40_panel.webp", "chara_41_panel.webp", "chara_42_panel.webp", "chara_43_panel.webp", "chara_44_panel.webp", "chara_45_panel.webp", "chara_46_panel.webp", "chara_47_panel.webp", "chara_48_panel.webp", "chara_49_panel.webp", "chara_50_panel.webp", "chara_51_panel.webp", "chara_52_panel.webp", "chara_53_panel.webp", "chara_54_panel.webp", "chara_55_panel.webp", "chara_56_b_panel.webp", "chara_56_panel.webp", "chara_57_panel.webp", "chara_58_panel.webp", "chara_60_panel.webp", "enemy_faceless_panel.webp", "haze_panel.webp", "inori_panel.webp", "noah_panel.webp", "remnant_01_panel.webp", "remnant_02_panel.webp", "remnant_03_panel.webp", "remnant_04_panel.webp", "remnant_05_panel.webp", "remnant_06_panel.webp", "remnant_07_panel.webp", "remnant_08_panel.webp", "rivia_panel.webp", "test_panel.webp"];
  var SET = {};
  for(var i = 0; i < NAMES.length; i++) SET[NAMES[i]] = 1;
  window.zsPanelThumb = function(src){
    var s = String(src || '');
    var m = s.match(/^(?:\.\/)?images\/([^\/?#]+_panel\.webp)(?:[?#].*)?$/);
    return (m && SET[m[1]]) ? 'images/thumb/' + m[1] + ((s.match(/\?v=[^#]+/) || [''])[0]) : s; // build2576: ?v= を引き継ぐ（差し替えた絵がすぐ変わるように）
  };
})();
