// ZERAPHIA build2469 — クラスの写し
//  CSSの body:has(#画面.active) や #shooting-event-root:has(.子.show) は、中の要素が1つ増減・変化するたびに
//  ブラウザが画面全体のスタイルを調べ直すため、戦闘が重くなる（1フレームの計算の半分以上を占めていた）。
//  代わりに「子にそのクラスが付いている間だけ、親にもクラスを付ける」をここで行い、CSSは親のクラスだけを見る。
//  ※ body・html・#shooting-event-root・.shooting-arena に :has() を書かないこと。
(function(){
  'use strict';
  function mirror(source, sourceClass, target, targetClass){
    if (!source || !target) return;
    const sync = () => {
      const on = source.classList.contains(sourceClass);
      if (target.classList.contains(targetClass) !== on) target.classList.toggle(targetClass, on);
    };
    sync();
    new MutationObserver(sync).observe(source, { attributes:true, attributeFilter:['class'] }); // 描画の前に反映される
  }
  window.zsMirrorClass = mirror;
  function init(){
    mirror(document.getElementById('screen-friend'), 'active', document.body, 'zh-friend');
    mirror(document.getElementById('screen-phase-odyssey'), 'active', document.body, 'zh-phase');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once:true });
  else init();
})();
