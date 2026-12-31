// =========================================================
// ZERAPHIA build2508 — お年玉チャレンジ「福札」の画面と演出
// ---------------------------------------------------------
// ・NewYearFuda.open({ call, canPlay, ticket, local, onDone, toast })
//     本番：札と点はサーバーが決める（get / start / redraw / claim_newyear_fuda）。ここは見せるだけ
//     練習：この端末だけで何度でも遊べる。確率と点は本番と同じ。結晶は付かない
// ・流れ：5枚配る → 1枚ずつめくれる（そろいそうな時は、じらしてから）→ 役がドーン → 残す札を選ぶ → 交換（3回まで）→ 受け取り
// ・めくれている途中でタップすると、全部すぐ開く
// ・動かすのは transform と opacity だけ
// =========================================================
(function(){
  'use strict';
  const RATE = [[5,25],[10,25],[20,20],[30,15],[50,10],[100,4.8]], MAX = 2027;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = v => Math.max(0, Math.floor(Number(v) || 0)).toLocaleString('ja-JP');
  const count = c => { const m = {}; c.forEach(v => { m[v] = (m[v] || 0) + 1; }); return m; };
  const score = c => { const m = count(c); return Math.min(MAX, Object.keys(m).reduce((a, k) => a + Number(k) * m[k] * m[k], 0)); };
  function yaku(c){
    const m = count(c), n = Object.values(m).sort((a, b) => b - a);
    if(n[0] === 5) return { lv:5, name:'ファイブカード' };
    if(n[0] === 4) return { lv:4, name:'フォーカード' };
    if(n[0] === 3 && n[1] === 2) return { lv:4, name:'フルハウス' };
    if(n[0] === 3) return { lv:3, name:'スリーカード' };
    if(n[0] === 2 && n[1] === 2) return { lv:2, name:'ツーペア' };
    if(n[0] === 2) return { lv:1, name:'ワンペア' };
    return { lv:0, name:'役なし' };
  }
  const GEM = '<img class="gem" src="images/icon_gem.webp" alt="結晶">';
  const calc = c => { const m = count(c); return Object.keys(m).map(Number).sort((a, b) => b * m[b] * m[b] - a * m[a] * m[a]).map(k => m[k] > 1 ? k + '×' + m[k] + '×' + m[k] : String(k)).join(' ＋ '); };
  const CSS = `
@font-face{font-family:"NYFuda";src:url(data:font/woff2;base64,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) format("woff2");font-display:block}
#ny-fuda{--cw:min(27vw,16.2vh,124px);position:fixed;inset:0;z-index:9800;overflow:hidden;overflow:clip;color:#fff3d6;font-family:"Noto Serif JP",serif;background:radial-gradient(110% 70% at 50% 42%,#a31f2b 0,#5e0f1c 46%,#22060d 100%);-webkit-user-select:none;user-select:none;touch-action:manipulation}
#ny-fuda *{box-sizing:border-box}
@media (max-height:700px){#ny-fuda .demo{margin-top:1px!important;font-size:10.5px!important}#ny-fuda .top{gap:9px!important}#ny-fuda .big{font-size:min(20vw,76px)!important}#ny-fuda .top ul{gap:4px!important;padding:9px 13px!important;font-size:12px!important}#ny-fuda .top .fan{height:min(20vh,150px)!important}#ny-fuda .top .fan .cd{--cw:min(10.6vh,78px)}#ny-fuda{--cw:min(25vw,14vh,110px)}#ny-fuda .score{height:76px!important}#ny-fuda .score .n{font-size:32px!important}#ny-fuda .cards{gap:12px 10px!important}#ny-fuda .ft{min-height:116px!important;gap:7px!important}#ny-fuda .go{height:46px!important}#ny-fuda .sub{height:42px!important}}
#ny-fuda button{font-family:inherit}
#ny-fuda .deco{position:absolute;inset:0;overflow:hidden;pointer-events:none}
#ny-fuda .bg{position:absolute;left:50%;top:42%;width:1000px;height:1000px;margin:-500px 0 0 -500px;border-radius:50%;opacity:.28;background:repeating-conic-gradient(rgba(255,214,120,.55) 0 7.5deg,rgba(255,214,120,0) 7.5deg 22.5deg);-webkit-mask:radial-gradient(closest-side,#000 0,rgba(0,0,0,.6) 45%,transparent 96%);mask:radial-gradient(closest-side,#000 0,rgba(0,0,0,.6) 45%,transparent 96%);animation:fdTurn 60s linear infinite;transition:opacity .5s}
#ny-fuda.is-hot .bg{opacity:.75}
@keyframes fdTurn{to{transform:rotate(360deg)}}
#ny-fuda .dust{position:absolute;top:-20px;width:7px;height:7px;border-radius:1px;background:linear-gradient(135deg,#fff3b4,#e0a02e);animation:fdDust linear infinite both}
@keyframes fdDust{from{transform:translate3d(0,0,0) rotate(0)}to{transform:translate3d(40px,112vh,0) rotate(700deg)}}
#ny-fuda .stage{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;padding:calc(12px + env(safe-area-inset-top,0px)) 14px calc(16px + env(safe-area-inset-bottom,0px))}
#ny-fuda.is-shake .stage{animation:fdShake .42s linear}
@keyframes fdShake{0%,100%{transform:none}12%{transform:translate(-9px,6px)}28%{transform:translate(8px,-6px)}44%{transform:translate(-6px,-4px)}60%{transform:translate(5px,4px)}80%{transform:translate(-2px,1px)}}
#ny-fuda .hd{width:100%;display:flex;align-items:center;gap:12px;min-height:40px}
#ny-fuda .hd b{font-size:17px;letter-spacing:.1em;text-shadow:0 2px 4px #22060d}
#ny-fuda .hd b em{margin-right:8px;padding:3px 8px;border-radius:3px;background:#1e6b57;color:#fff;font:700 12px/1 "Noto Serif JP",serif;letter-spacing:.08em}
#ny-fuda .x{width:44px;height:40px;border:0;border-radius:6px;background:rgba(20,4,9,.55);color:#fff3d6;font-size:20px;line-height:1}
#ny-fuda .turns{display:flex;gap:7px;align-items:center;font-size:12px;color:#ffdf9c;margin-top:2px}
#ny-fuda .turns i{width:13px;height:13px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff7cf,#f0b437 60%,#a86a10)}
#ny-fuda .turns i.off{background:rgba(20,4,9,.6);box-shadow:inset 0 0 0 1px rgba(255,214,140,.4)}
#ny-fuda .score{flex:0 0 auto;height:92px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
#ny-fuda .score .y{min-height:17px;font-size:14px;font-weight:700;color:#ffe39a;letter-spacing:.08em}
#ny-fuda .score .n{font:900 40px/1.1 "Cinzel",serif;color:#fff;font-variant-numeric:tabular-nums;text-shadow:0 2px 0 #7a1420,0 0 14px rgba(255,196,80,.8)}
#ny-fuda .score .n small{margin-left:5px;font:700 15px/1 "Noto Serif JP",serif;color:#ffe9bd}
#ny-fuda .score .c{min-height:17px;font-size:12px;color:#ffdcae}
#ny-fuda .cards{flex:1 1 auto;display:flex;flex-wrap:wrap;align-content:center;justify-content:center;gap:14px 12px;width:calc(var(--cw)*3 + 28px);max-width:100%}
/* 札 */
#ny-fuda .cd{position:relative;width:var(--cw);height:calc(var(--cw)*1.46);padding:0;border:0;background:none;color:inherit;animation:fdDeal .42s cubic-bezier(.2,.9,.3,1) both;transition:transform .22s}
@keyframes fdDeal{from{opacity:0;translate:0 -60vh;rotate:-24deg}to{opacity:1;translate:0 0;rotate:0deg}}
#ny-fuda .cd .face{position:absolute;inset:0;border-radius:7px;overflow:hidden;background:linear-gradient(180deg,#fffaf0,#f0dfbd);box-shadow:0 7px 16px rgba(0,0,0,.45);color:#3a1a12}
#ny-fuda .cd .face::after{content:"";position:absolute;inset:5px;border:2px solid rgba(170,32,42,.75);border-radius:4px}
#ny-fuda .cd .face small{position:absolute;left:0;right:0;top:11%;text-align:center;font:400 calc(var(--cw)*.2)/1 "NYFuda",serif;color:#b0202c}
#ny-fuda .cd .face b{position:absolute;left:0;right:0;top:50%;transform:translateY(-44%);text-align:center;font:900 calc(var(--cw)*.5)/1 "Cinzel",serif;letter-spacing:-.03em}
#ny-fuda .cd .face u{position:absolute;left:0;right:0;bottom:10%;text-align:center;text-decoration:none;font-size:calc(var(--cw)*.115);font-weight:700;letter-spacing:.12em;color:#8b5a33}
#ny-fuda .v30 .face{background:linear-gradient(180deg,#f4fbff,#c3dcec)}#ny-fuda .v30 .face b{color:#174a70}
#ny-fuda .v50 .face{background:linear-gradient(160deg,#fff6c9,#f1c04c 60%,#fbe08d)}#ny-fuda .v50 .face b{color:#8a3d05}
#ny-fuda .v100 .face{background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,.12) 45%,rgba(255,255,255,.38)),linear-gradient(128deg,#ff5d7a 0,#ffa03c 18%,#ffe44d 35%,#5fe08a 52%,#4cc3ff 69%,#7f7bff 84%,#e76bff 100%)}
#ny-fuda .v100 .face b{color:#fff;font-size:calc(var(--cw)*.42);text-shadow:0 0 2px #3a1670,0 0 3px #3a1670,0 2px 0 #3a1670,0 0 12px rgba(58,22,112,.75)}
#ny-fuda .v100 .face::after{border-color:#fff;box-shadow:0 0 0 1px rgba(90,40,150,.35),inset 0 0 0 1px rgba(90,40,150,.35)}
#ny-fuda .v100 .face small,#ny-fuda .v100 .face u{color:#4a1c86}
#ny-fuda .v100 .face::before{content:"";position:absolute;z-index:1;top:-20%;bottom:-20%;left:0;width:46%;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.85),rgba(255,255,255,0));transform:translateX(-160%) skewX(-18deg);animation:fdShine 2.6s ease-in-out infinite}
@keyframes fdShine{0%,35%{transform:translateX(-160%) skewX(-18deg)}80%,100%{transform:translateX(330%) skewX(-18deg)}}
/* 裏返し：.in が表と裏をのせて、くるっと回る */
#ny-fuda .cards .cd{perspective:700px;-webkit-perspective:700px}
#ny-fuda .cd .in{position:absolute;inset:0;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;will-change:transform}
#ny-fuda .cd .in>*{backface-visibility:hidden;-webkit-backface-visibility:hidden}
#ny-fuda .cd .in .face{transform:rotateY(180deg)}
#ny-fuda .cd .cover{position:absolute;inset:0;border-radius:7px;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 50%,#c62a37 0,#8d1522 70%,#6b0d19 100%);color:#ffdc86;font:400 calc(var(--cw)*.5)/1 "NYFuda",serif;box-shadow:0 7px 16px rgba(0,0,0,.45)}
#ny-fuda .cd .cover::before{content:"";position:absolute;inset:5px;border:2px solid #f0c25e;border-radius:4px;box-shadow:inset 0 0 0 3px #8d1522,inset 0 0 0 4px rgba(240,194,94,.6)}
#ny-fuda .cd.is-open .in{animation:fdFlip .5s cubic-bezier(.45,.05,.3,1) both}
@keyframes fdFlip{0%{transform:rotateY(0)}50%{transform:translateY(-12px) rotateY(95deg) scale(1.08)}100%{transform:rotateY(180deg)}}
/* そろいそうな時：起き上がりかけては戻り、細く見えた所で止まって、くるっ */
#ny-fuda .cd.is-slow .in{animation:fdFlipSlow 2.7s linear both}
@keyframes fdFlipSlow{0%{transform:rotateY(0);animation-timing-function:ease-in-out}22%{transform:rotateY(48deg);animation-timing-function:ease-in-out}34%{transform:rotateY(34deg);animation-timing-function:ease-in-out}58%{transform:rotateY(76deg);animation-timing-function:ease-in-out}66%{transform:rotateY(70deg);animation-timing-function:ease-in-out}80%{transform:rotateY(103deg);animation-timing-function:linear}88%{transform:rotateY(106deg);animation-timing-function:cubic-bezier(.3,.9,.3,1)}100%{transform:rotateY(180deg)}}
#ny-fuda .cd.is-shown .in{animation:none;transform:rotateY(180deg)}
#ny-fuda .cd.is-slow{transform:scale(1.13);z-index:3}
#ny-fuda .halo{position:absolute;inset:-26%;border-radius:50%;opacity:0;pointer-events:none;background:radial-gradient(closest-side,rgba(255,226,130,.95),rgba(255,180,50,.35) 55%,rgba(255,170,40,0))}
#ny-fuda .cd.is-slow .halo{animation:fdBeat .75s ease-in-out infinite}
@keyframes fdBeat{0%,100%{opacity:.25;transform:scale(.9)}25%{opacity:.95;transform:scale(1.08)}45%{opacity:.4}}
#ny-fuda .cards.is-tense .cd:not(.is-slow){opacity:.55;transition:opacity .3s}
#ny-fuda .cd.is-hit .halo{opacity:.85}
#ny-fuda .cd.is-hit{animation:fdHit .5s cubic-bezier(.2,1.3,.4,1) both}
@keyframes fdHit{0%{transform:scale(1)}40%{transform:scale(1.16)}100%{transform:scale(1)}}
#ny-fuda .cd.is-new{animation:fdDrop .3s ease-out both}
@keyframes fdDrop{from{transform:translateY(-26px) scale(1.05);opacity:.2}to{transform:none;opacity:1}}
/* キープ */
#ny-fuda .kp{position:absolute;left:50%;bottom:-9px;z-index:4;transform:translateX(-50%) scale(.6);opacity:0;padding:5px 10px;border-radius:12px;background:linear-gradient(180deg,#2f9b7d,#14604c);box-shadow:0 0 0 2px #d9ffe9,0 3px 8px rgba(0,0,0,.5);color:#fff;font-size:12px;font-weight:700;line-height:1;white-space:nowrap;transition:transform .18s cubic-bezier(.2,1.5,.4,1),opacity .12s}
#ny-fuda .choose .cd{cursor:pointer}
#ny-fuda .choose .cd:not(.is-keep){transform:scale(.93)}
#ny-fuda .choose .cd:not(.is-keep) .face{filter:brightness(.62)}
#ny-fuda .choose .cd:not(.is-keep) .halo{opacity:0}
#ny-fuda .choose .cd.is-keep{transform:translateY(-5px)}
#ny-fuda .choose .cd.is-keep .face{box-shadow:0 0 0 3px #7ff0c4,0 9px 18px rgba(0,0,0,.5)}
#ny-fuda .choose .cd.is-keep .kp{opacity:1;transform:translateX(-50%) scale(1)}
/* 下のボタン */
#ny-fuda .ft{flex:0 0 auto;width:100%;max-width:420px;min-height:128px;display:flex;flex-direction:column;justify-content:flex-end;gap:9px;text-align:center}
#ny-fuda .ft p{margin:0;font-size:14px;font-weight:700;line-height:1.5}
#ny-fuda .ft p small{display:block;font-size:12px;font-weight:400;color:#ffdcae}
#ny-fuda .go,#ny-fuda .sub{width:100%;height:50px;border:0;border-radius:7px;font-weight:700;font-size:16px;letter-spacing:.06em}
#ny-fuda .go{background:linear-gradient(180deg,#fff0b8,#e2ac46 62%,#b77a21);color:#3b1d0d;box-shadow:0 3px 0 #7a4a0e}
#ny-fuda .sub{height:46px;background:rgba(24,5,11,.72);color:#fff3d6;font-size:14px;box-shadow:inset 0 0 0 1px rgba(255,214,140,.7)}
#ny-fuda button:disabled{filter:grayscale(.7) brightness(.6)}
/* 役がドーン */
#ny-fuda .hit{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
#ny-fuda .hit .veil{position:absolute;inset:0;background:rgba(18,2,7,.72);animation:fdIn .16s both}
#ny-fuda .hit .band{position:absolute;left:-10%;right:-10%;height:210px;background:linear-gradient(180deg,rgba(255,205,90,0),rgba(196,30,46,.95) 12%,rgba(140,14,30,.97) 88%,rgba(255,205,90,0));box-shadow:0 0 0 2px rgba(255,220,130,.0);transform:rotate(-5deg);animation:fdBand .26s cubic-bezier(.2,.9,.3,1) both}
#ny-fuda .hit .band::before,#ny-fuda .hit .band::after{content:"";position:absolute;left:0;right:0;height:3px;background:linear-gradient(90deg,#8a5a14,#fff2b0 50%,#8a5a14)}
#ny-fuda .hit .band::before{top:25px}#ny-fuda .hit .band::after{bottom:25px}
@keyframes fdBand{from{transform:rotate(-5deg) scaleY(0)}to{transform:rotate(-5deg) scaleY(1)}}
@keyframes fdIn{from{opacity:0}to{opacity:1}}
#ny-fuda .hit h2{position:relative;margin:0;font:400 min(15vw,66px)/1.1 "NYFuda","Noto Serif JP",serif;white-space:nowrap;color:#fff2ae;text-shadow:0 3px 0 #7c0f1b,0 0 4px #7c0f1b,0 0 22px #ffb52e;animation:fdDon .34s cubic-bezier(.3,0,.2,1) .1s both}
#ny-fuda .hit.l5 h2{font-size:min(13vw,60px)}
@keyframes fdDon{0%{opacity:0;transform:scale(3.4) rotate(-9deg)}70%{opacity:1;transform:scale(.94) rotate(-3deg)}100%{opacity:1;transform:scale(1) rotate(-3deg)}}
#ny-fuda .hit .pt{position:relative;margin-top:4px;font:900 min(14vw,60px)/1 "Cinzel",serif;color:#fff;text-shadow:0 3px 0 #7c0f1b,0 0 16px #ffcf5a;font-variant-numeric:tabular-nums;animation:fdIn .2s .42s both}
#ny-fuda .hit .pt small{margin-left:6px;font:700 19px/1 "Noto Serif JP",serif}
#ny-fuda .hit .fx{position:relative;font-size:15px;font-weight:700;color:#ffe9bd;animation:fdIn .2s .36s both}
#ny-fuda .hit .ray{position:absolute;left:50%;top:50%;width:1300px;height:1300px;margin:-650px 0 0 -650px;border-radius:50%;background:repeating-conic-gradient(rgba(255,224,130,.6) 0 5deg,rgba(255,224,130,0) 5deg 15deg);-webkit-mask:radial-gradient(closest-side,#000,transparent 92%);mask:radial-gradient(closest-side,#000,transparent 92%);animation:fdTurn 14s linear infinite,fdIn .3s both}
#ny-fuda .flash{position:absolute;inset:0;z-index:30;background:#fff6d6;pointer-events:none;animation:fdFlash .5s ease-out both}
@keyframes fdFlash{from{opacity:.95}to{opacity:0}}
#ny-fuda .cf{position:absolute;left:50%;top:50%;width:11px;height:16px;border-radius:2px;animation:fdCf 1.7s cubic-bezier(.12,.7,.4,1) both}
@keyframes fdCf{0%{transform:translate3d(0,0,0) rotate(0) scale(.4);opacity:1}70%{opacity:1}100%{transform:translate3d(var(--x),var(--y),0) rotate(var(--r));opacity:0}}
#ny-fuda .demo{margin:4px 0 0;padding:3px 12px;border-radius:11px;background:rgba(30,107,87,.9);font-size:11.5px;font-weight:700;color:#fff}
#ny-fuda .dlg{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(14,2,6,.74);animation:fdIn .15s both}
#ny-fuda .dlg .bx{width:min(100%,340px);padding:26px 18px 18px;border-radius:10px;background:linear-gradient(180deg,#7d1623,#4a0b17);box-shadow:0 0 0 2px #f0c25e,0 18px 40px rgba(0,0,0,.6);text-align:center}
#ny-fuda .dlg p{margin:0 0 20px;font-size:19px;font-weight:700;color:#fff}
#ny-fuda .dlg p small{display:block;margin-top:9px;font-size:13px;font-weight:400;color:#ffdcae}
#ny-fuda .dlg .bt{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:10px}
#ny-fuda .dlg .bt button{height:48px;font-size:16px}
/* 交換チャンス +1回 */
#ny-fuda .cd.is-plus .face{background:linear-gradient(160deg,#eafff4,#7fe6b8 38%,#1f9c74 100%)}
#ny-fuda .cd.is-plus .face::after{border-color:#fff3a8}
#ny-fuda .cd.is-plus .face small{top:13%;font:700 calc(var(--cw)*.135)/1 "Noto Serif JP",serif;color:#0c4c38;white-space:nowrap}
#ny-fuda .cd.is-plus .face b{color:#fff;font-size:calc(var(--cw)*.54);text-shadow:0 0 3px #0c4c38,0 2px 0 #0c4c38,0 0 12px rgba(255,240,150,.9)}
#ny-fuda .cd.is-plus .face u{font-size:calc(var(--cw)*.17);color:#fff;text-shadow:0 1px 2px #0c4c38}
#ny-fuda .cd.is-return .in{animation:fdReturn .46s cubic-bezier(.45,.05,.3,1) both}
@keyframes fdReturn{0%{transform:rotateY(180deg)}50%{transform:translateY(-12px) rotateY(270deg) scale(1.08)}100%{transform:rotateY(360deg)}}
#ny-fuda .turns i.pop{animation:fdPop .7s cubic-bezier(.2,1.5,.4,1) both}
@keyframes fdPop{0%{transform:scale(0)}55%{transform:scale(2.1)}100%{transform:scale(1)}}
#ny-fuda .plus{position:absolute;left:0;right:0;top:83%;z-index:21;height:0;display:flex;align-items:center;justify-content:center;pointer-events:none}
#ny-fuda .plus p{margin:0;padding:16px 0;width:100%;text-align:center;font-size:20px;font-weight:700;letter-spacing:.1em;color:#fff;background:linear-gradient(90deg,rgba(20,96,76,0),rgba(20,96,76,.96) 18%,rgba(20,96,76,.96) 82%,rgba(20,96,76,0));animation:fdPlus 1.45s ease-out both}
#ny-fuda .plus b{display:block;margin-top:4px;font-size:46px;line-height:1.1;letter-spacing:.04em;color:#fff3a0;text-shadow:0 3px 0 #0a3d2d,0 0 18px #ffe066}
@keyframes fdPlus{0%{opacity:0;transform:scale(1.9)}16%{opacity:1;transform:scale(.96)}24%,82%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-16px)}}
#ny-fuda .top ul .pl{color:#8ff0c6}
/* 結晶のしるし */
#ny-fuda .gem{display:inline-block;width:1.15em;height:1.15em;margin:0 .18em 0 0;object-fit:contain;vertical-align:-.22em;filter:none}
#ny-fuda .score .gem{width:36px;height:36px;margin-right:6px;vertical-align:-5px}
#ny-fuda .hit .pt .gem{width:min(13vw,56px);height:min(13vw,56px);margin-right:8px;vertical-align:-.12em}
#ny-fuda .prize{display:flex;flex-direction:column;align-items:center;margin-bottom:-6px;animation:fdIn .3s both}
#ny-fuda .prize .gem{width:min(25vw,13vh,104px);height:min(25vw,13vh,104px);margin:0;animation:fdGem 2.4s ease-in-out infinite}
#ny-fuda .prize b{font-size:20px;letter-spacing:.14em;text-indent:.14em;color:#fff}
@keyframes fdGem{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
/* 入口と結果 */
#ny-fuda .top{flex:1;width:100%;max-width:420px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center}
#ny-fuda .top h1{margin:0;font:400 min(16vw,9.6vh,70px)/1.08 "NYFuda","Noto Serif JP",serif;color:#fff0a8;text-shadow:0 3px 0 #7c0f1b,0 0 20px #ffb52e}
#ny-fuda .top .fan{position:relative;width:300px;height:min(24vh,188px)}
#ny-fuda .top .fan .cd{--cw:min(12.6vh,92px);position:absolute;left:calc(50% - var(--cw)/2);top:8px;animation:none;transform-origin:50% 190%}
#ny-fuda .top ul{list-style:none;margin:0;padding:12px 16px;border-radius:8px;background:rgba(24,5,11,.6);box-shadow:inset 0 0 0 1px rgba(255,214,140,.5);display:grid;gap:7px;font-size:13px;line-height:1.5;text-align:left}
#ny-fuda .top ul b{color:#ffe39a}
#ny-fuda .big{font:900 min(24vw,104px)/1 "Cinzel",serif;color:#fff;text-shadow:0 4px 0 #7c0f1b,0 0 26px #ffc648;font-variant-numeric:tabular-nums;animation:fdDon .4s cubic-bezier(.3,0,.2,1) both}
#ny-fuda .big small{margin-left:6px;font:700 24px/1 "Noto Serif JP",serif}
#ny-fuda .rs{font-size:16px;font-weight:700;color:#ffe9bd;line-height:1.7}
#ny-fuda .rs b{display:block;font:400 34px/1.2 "NYFuda","Noto Serif JP",serif;color:#ffe89a}
#ny-fuda .mini{display:flex;gap:6px;justify-content:center}
#ny-fuda .mini .cd{--cw:min(15vw,64px);animation:none}
`;
  // 音（おみくじと同じ考え方：BGMをOFFにしている人には鳴らさない。最初のタップで消音のまま準備）
  const SOUNDS = {}, soundOn = () => { try{ return localStorage.getItem('zeraphia_bgm_enabled') !== 'false'; }catch(_){ return true; } };
  function unlock(){ if(!soundOn()) return; ['don','beat','win','paper','bell'].forEach(k => { if(SOUNDS[k]) return; try{ const a = SOUNDS[k] = new Audio('audio/se_newyear_' + k + '.mp3'); a.preload = 'auto'; a.muted = true; a.play()?.then(() => { if(a.muted){ a.pause(); a.currentTime = 0; } }).catch(() => {}); }catch(_){} }); }
  const se = (k, v) => { const a = SOUNDS[k]; if(!a || !soundOn()) return; try{ a.muted = false; a.volume = v; a.currentTime = 0; a.play()?.catch(() => {}); }catch(_){} };

  // 引き方の決まり（本番はサーバー。練習とDEVはここ）
  //  1枚引くたびに5%（build2556：1/1 0:00から10%）で「交換チャンス +1回」。出たら交換が1回増え、その場所だけ引き直す（1戦で3回まで）
  const PLUS_UP_AT = Date.parse('2027-01-01T00:00:00+09:00'), plusRate = () => Date.now() >= PLUS_UP_AT ? .1 : .05, PLUS_MAX = 3;
  const rules = {
    draw(s, pos){
      while(s.plus < PLUS_MAX && Math.random() < plusRate()){ s.plus++; s.left++; s.last.push(pos); }
      let r = Math.random() * 99.8; for(const [n, w] of RATE){ r -= w; if(r < 0) return n; } return 100;
    },
    start(){ const s = { cards:[], left:3, turn:0, plus:0, last:[], done:false }; for(let i = 1; i <= 5; i++) s.cards.push(rules.draw(s, i)); return s; },
    redraw(s, positions, turn){ s.turn = s.turn || 0; s.plus = s.plus || 0; if(s.done || s.left < 1 || turn !== s.turn) return; s.last = []; s.left--; s.turn++; positions.forEach(i => { s.cards[i - 1] = rules.draw(s, i); }); },
    view(s){ return s ? { ok:true, status:s.done ? 'done' : 'playing', cards:s.cards.slice(), redraws_left:s.left, turn:s.turn || 0, plus_total:s.plus || 0, plus_positions:(s.last || []).slice(), score:score(s.cards), reward:s.done ? score(s.cards) : 0 } : { ok:true, status:'none', cards:[], redraws_left:3, turn:0, plus_total:0, plus_positions:[], score:0, reward:0 }; }
  };
  // 練習：本番と同じ確率・同じ点。記録はどこにも残さない
  function practice(){
    let s = null;
    return { get_newyear_fuda:() => rules.view(s), start_newyear_fuda(){ s = rules.start(); return rules.view(s); }, claim_newyear_fuda(){ s.done = true; return rules.view(s); },
      redraw_newyear_fuda({ p_positions, p_turn }){ rules.redraw(s, p_positions, p_turn); return rules.view(s); } };
  }

  let me = null;
  function open(host){
    close(); if(!document.getElementById('ny-fuda-style')){ const s = document.createElement('style'); s.id = 'ny-fuda-style'; s.textContent = CSS; document.head.appendChild(s); }
    try{ document.fonts?.load('40px NYFuda', '福'); }catch(_){} unlock();
    const root = document.createElement('div'); root.id = 'ny-fuda'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'お年玉チャレンジ');
    root.innerHTML = '<div class="deco"><div class="bg"></div>' + Array.from({ length:12 }, (_, i) => '<i class="dust" style="left:' + (i * 8.7 - 3).toFixed(1) + '%;animation-duration:' + (7 + (i * 31 % 50) / 10) + 's;animation-delay:-' + (i * 47 % 90) / 10 + 's"></i>').join('') + '</div><div class="stage"></div>';
    document.body.appendChild(root);
    me = { root, stage:root.querySelector('.stage'), host, timers:[], keep:new Set(), busy:false, practice:null, f:null, skip:null, server:null };
    root.addEventListener('scroll', () => { root.scrollTop = root.scrollLeft = 0; }); root.addEventListener('click', onClick); lobby(true);
  }
  function close(){ if(!me) return; const m = me; me = null; m.timers.forEach(clearTimeout); m.root.remove(); }
  const later = (ms, f) => { const m = me; m.timers.push(setTimeout(() => { if(me === m) f(); }, ms)); };
  const clearT = () => { me.timers.forEach(clearTimeout); me.timers = []; };
  const call = (fn, args) => me.practice ? Promise.resolve(me.practice[fn](args || {})) : me.host.call(fn, args);
  const face = v => '<span class="face"><small>福</small><b>' + v + '</b><u>お年玉</u></span>';
  const head = t => '<div class="hd"><button type="button" class="x" data-f="close" aria-label="閉じる">✕</button><b>' + (me.practice ? '<em>練習</em>' : '') + (t || 'お年玉チャレンジ') + '</b></div>';
  const hot = on => me.root.classList.toggle('is-hot', !!on);
  function confetti(n, parent){ const C = ['#ffe082','#ffffff','#ff6b7d','#ffc233','#8fe3c4']; for(let i = 0; i < n; i++){ const a = Math.random() * 6.283, d = 150 + Math.random() * 330, e = document.createElement('i'); e.className = 'cf'; e.style.cssText = 'background:' + C[i % 5] + ';--x:' + Math.round(Math.cos(a) * d) + 'px;--y:' + Math.round(Math.sin(a) * d + 130) + 'px;--r:' + Math.round(Math.random() * 1400 - 700) + 'deg;animation-delay:' + (Math.random() * .16).toFixed(2) + 's'; parent.appendChild(e); setTimeout(() => e.remove(), 2000); } }
  function shake(){ const r = me.root; r.classList.remove('is-shake'); void r.offsetWidth; r.classList.add('is-shake'); }
  function flash(){ const e = document.createElement('div'); e.className = 'flash'; me.root.appendChild(e); setTimeout(() => e.remove(), 520); }
  function countUp(el, to, ms){ const t0 = performance.now(), m = me; const f = t => { if(me !== m || !el.isConnected) return; const k = Math.min(1, (t - t0) / ms); el.textContent = num(to * (1 - Math.pow(1 - k, 3))); if(k < 1) requestAnimationFrame(f); else el.textContent = num(to); }; requestAnimationFrame(f); }

  // ---------- 入口 ----------
  async function lobby(first){
    const m = me; m.practice = null; m.f = null; m.skip = null; m.keep.clear(); clearT(); hot(false);
    const draw = () => {
      m.stage.innerHTML = head('') + '<div class="top"><div class="fan">' + [[5,-34],[30,-17],[50,0],[100,17],[20,34]].map(([v, r]) => '<span class="cd v' + v + '" style="transform:rotate(' + r + 'deg)">' + face(v) + '</span>').join('') + '</div><h1>お年玉<br>福札</h1>' +
        '<ul><li>福札を<b>5枚</b>引く。同じ札がそろうほど、' + GEM + '<b>結晶</b>が増える。</li><li>残す札を選んで、<b>3回まで</b>交換できる。<br><b class="pl">交換チャンス +1回</b> の札が出たら、もう1回！</li><li>例：50が3枚 → 50×3×3＝' + GEM + '<b>450個</b><br>最大 ' + GEM + '<b>結晶 2,027個</b></li></ul></div>' +
        '<div class="ft"><button type="button" class="go" data-f="main">本番をプレイ</button><button type="button" class="sub" data-f="practice">練習をプレイ</button></div>';
    };
    draw(); if(!m.host.canPlay) return;
    try{ const d = await m.host.call('get_newyear_fuda'); if(me !== m || m.practice || m.f) return; m.server = d && d.ok !== false ? d : { status:'ng' }; }
    catch(e){ console.warn('[newyear] fuda failed', e); if(me !== m || m.practice || m.f) return; m.server = { status:'ng' }; }
    draw();
  }
  // 本番をプレイ：チケットの確認 → はい／いいえ。途中の人は続きから、終わった人は結果
  function dialog(text, buttons){
    me.root.querySelector('.dlg')?.remove(); const d = document.createElement('div'); d.className = 'dlg'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = '<div class="bx"><p>' + text + '</p><div class="bt">' + buttons.map(b => '<button type="button" class="' + b[2] + '" data-f="' + b[0] + '">' + b[1] + '</button>').join('') + '</div></div>'; me.root.appendChild(d);
  }
  function mainPlay(){
    const s = me.server, st = s && s.status, tk = Math.max(0, Math.floor(Number(me.host.ticket ? me.host.ticket() : 0) || 0));
    if(!me.host.canPlay || st === 'ng'){ dialog('本番は、ただいま準備中です', [['no', 'OK', 'go']]); return; }
    if(!s){ me.host.toast('読み込み中です。少し待ってからもう一度押してください'); return; }
    if(st === 'playing'){ resume(s); return; } if(st === 'done' && !tk){ result(s, false); return; } // build2556: 終わった後も、チケットがあればもう1回遊べる
    if(tk) dialog('チケットを消費します<small>持っているチケット：' + tk + '枚</small>', [['start', 'はい', 'go'], ['no', 'いいえ', 'sub']]);
    else dialog('チケットが必要です<small>ビンゴを8 LINEそろえると、もらえます</small>', [['no', 'OK', 'go']]);
  }
  // ---------- 盤面 ----------
  const plusOf = f => (Array.isArray(f.plus_positions) ? f.plus_positions : []).map(v => Number(v) - 1).filter(v => v >= 0 && v < 5);
  function board(f){
    me.f = f; me.plus = plusOf(f); hot(false);
    me.stage.innerHTML = head('') + '<div class="turns"></div>' + (me.practice ? '<p class="demo">デモプレイのため、結晶は手に入りません</p>' : '') + '<div class="score"><span class="y"></span><span class="n"></span><span class="c"></span></div><div class="cards">' +
      f.cards.map((v, i) => '<button type="button" class="cd v' + v + '" data-c="' + i + '" style="animation-delay:' + i * 110 + 'ms"><i class="halo"></i><span class="in">' + face(v) + '<span class="cover">福</span></span><span class="kp">キープ</span></button>').join('') + '</div><div class="ft"></div>';
    turns();
  }
  const cardEls = () => [...me.stage.querySelectorAll('.cards .cd')];
  // まだ画面に出していない「+1」の数は引いておく（開いた時に1つずつ増やす）
  function turns(pop){
    const t = me.stage.querySelector('.turns'); if(!t) return; const f = me.f, wait = (me.plus || []).length, n = Math.max(0, f.redraws_left - wait), used = Number(f.turn || 0);
    t.innerHTML = '交換 ' + '<i class="off"></i>'.repeat(used) + Array.from({ length:n }, (_, i) => '<i' + (pop && i === n - 1 ? ' class="pop"' : '') + '></i>').join('') + ' あと' + n + '回';
  }
  const plusFace = '<span class="face"><small>交換チャンス</small><b>+1</b><u>回</u></span>';
  // 「交換チャンス +1回！」を大きく出す
  function plusCall(n){ const e = document.createElement('div'); e.className = 'plus'; e.innerHTML = '<p>交換チャンス<b>+' + n + '回！</b></p>'; me.root.appendChild(e); setTimeout(() => e.remove(), 1500); se('win', .8); shake(); confetti(22, e); }
  function setScore(c){ const s = me.stage.querySelector('.score'); if(!s) return; if(!c){ s.innerHTML = '<span class="y"></span><span class="n"></span><span class="c"></span>'; return; } const y = yaku(c); s.innerHTML = '<span class="y">' + y.name + '</span><span class="n">' + GEM + num(score(c)) + '<small>個</small></span><span class="c">' + calc(c) + '</span>'; }
  // idx の札を順に開く。すでに見えている札と合わせて、そろいそうな時はゆっくり
  function reveal(idx, done){
    const els = cardEls(), f = me.f, shown = f.cards.map((v, i) => idx.includes(i) ? null : v), box = me.stage.querySelector('.cards');
    const ft = me.stage.querySelector('.ft'); ft.innerHTML = '<p><small>タップで全部開く</small></p>'; setScore(null);
    let k = 0, finished = false;
    const end = () => { if(finished) return; finished = true; clearT(); me.skip = null; box.classList.remove('is-tense'); const rest = me.plus.length; me.plus = []; turns(rest > 0); if(rest) plusCall(rest); els.forEach((e, i) => { if(e.classList.contains('is-plus')){ e.classList.remove('is-plus','is-return'); e.querySelector('.face').outerHTML = face(f.cards[i]); } e.classList.remove('is-slow','is-open','is-new'); e.classList.add('is-shown'); e.style.animationDelay = ''; }); if(rest) later(1500, done); else done(); };
    me.skip = end;
    const next = () => {
      if(k >= idx.length){ later(260, end); return; }
      const at = me.plus.indexOf(idx[k]);
      if(at >= 0){ // この札は「交換チャンス +1回」：見せる → 交換を1つ増やす → 裏へ戻して引き直し
        const i = idx[k], e = els[i]; e.classList.remove('is-new'); e.style.animationDelay = ''; e.classList.add('is-plus'); e.querySelector('.face').outerHTML = plusFace; void e.offsetWidth; e.classList.add('is-open'); se('paper', .6);
        later(520, () => { e.classList.remove('is-open'); e.classList.add('is-shown'); me.plus.splice(at, 1); turns(true); plusCall(1); });
        later(1950, () => { e.classList.remove('is-shown'); e.classList.add('is-return'); se('paper', .6); });
        later(2420, () => { e.classList.remove('is-return','is-plus'); e.querySelector('.face').outerHTML = face(f.cards[i]); later(320, next); });
        return;
      }
      const i = idx[k], e = els[i], open = shown.filter(v => v !== null), m = count(open), best = Math.max(0, ...Object.values(m)), last = k === idx.length - 1;
      const high = open.some(v => v >= 50 && m[v] >= 2);
      const slow = best >= 3 || high || (last && best >= 2) || (last && open.includes(100)); // 3枚そろい／高い札のペア／最後の1枚で伸びそう
      k++;
      if(slow){
        box.classList.add('is-tense'); hot(true); e.classList.remove('is-new'); e.style.animationDelay = ''; e.classList.add('is-slow'); se('beat', .9); later(850, () => se('beat', .95)); later(1650, () => se('beat', 1));
        later(2400, () => se('paper', .8));
        later(2740, () => { shown[i] = f.cards[i]; box.classList.remove('is-tense'); hot(false); e.classList.remove('is-slow'); e.classList.add('is-shown'); land(i, shown); later(330, next); });
      }else{ e.classList.remove('is-new'); e.classList.add('is-open'); se('paper', .55); later(510, () => { shown[i] = f.cards[i]; e.classList.add('is-shown'); land(i, shown); later(last ? 120 : 240, next); }); }
    };
    next();
  }
  // 開いた札が、見えている札とそろった時に光らせる
  function land(i, shown){ const v = shown[i], same = shown.map((x, j) => x === v ? j : -1).filter(j => j >= 0); if(same.length < 2) return; se('don', Math.min(.85, .3 + same.length * .13)); const els = cardEls(); same.forEach(j => { els[j].classList.remove('is-hit'); void els[j].offsetWidth; els[j].style.animationDelay = ''; els[j].classList.add('is-hit'); }); }
  function markHits(){ const c = me.f.cards, m = count(c); cardEls().forEach((e, i) => { e.classList.toggle('is-hit', m[c[i]] > 1); }); }

  // ---------- 役がドーン ----------
  function bang(then){
    const c = me.f.cards, y = yaku(c), s = score(c); markHits();
    if(!y.lv){ setScore(c); later(350, then); return; }
    const h = document.createElement('div'); h.className = 'hit l' + y.lv;
    h.innerHTML = '<div class="veil"></div>' + (y.lv >= 3 ? '<div class="ray"></div>' : '') + '<div class="band"></div><h2>' + y.name + '</h2><span class="fx">' + calc(c) + '</span><span class="pt">' + GEM + '<b>0</b><small>個</small></span>';
    me.root.appendChild(h); hot(true);
    let over = false; const end = () => { if(over) return; over = true; me.skip = null; clearT(); h.remove(); hot(y.lv >= 3); setScore(c); then(); };
    later(250, () => { se(y.lv >= 3 ? 'win' : 'don', y.lv >= 2 ? 1 : .8); shake(); if(y.lv >= 3) flash(); if(y.lv >= 2) confetti(y.lv * 14, h); if(y.lv >= 5) later(420, () => { flash(); shake(); se('bell', 1); confetti(70, h); }); });
    later(480, () => countUp(h.querySelector('.pt b'), s, 500 + y.lv * 130));
    later(350, () => { me.skip = end; }); later(1500 + y.lv * 380, end);
  }
  // ---------- 残す札を選ぶ ----------
  function choose(){
    const f = me.f; me.busy = false; me.keep.clear();
    if(!f.redraws_left){ me.stage.querySelector('.ft').innerHTML = '<p>交換はおわりです</p><button type="button" class="go" data-f="claim">' + (me.practice ? '結果を見る' : GEM + '結晶 ' + num(f.score) + '個を受け取る') + '</button>'; return; }
    const m = count(f.cards); f.cards.forEach((v, i) => { if(m[v] > 1) me.keep.add(i); }); // そろっている札は、はじめから残す側にしておく
    me.stage.querySelector('.cards').classList.add('choose'); paint();
  }
  function paint(){
    const f = me.f, n = 5 - me.keep.size; cardEls().forEach((e, i) => { const on = me.keep.has(i); e.classList.toggle('is-keep', on); e.setAttribute('aria-pressed', String(on)); });
    me.stage.querySelector('.ft').innerHTML = '<p>キープするカードを選択してください<small>暗くなっている札を交換します</small></p><button type="button" class="go" data-f="redraw"' + (n ? '' : ' disabled') + '>' + (n ? n + '枚を交換する' : '全部キープ中') + '（あと' + f.redraws_left + '回）</button><button type="button" class="sub" data-f="claim">交換しないで ' + (me.practice ? '結果を見る' : GEM + '結晶 ' + num(f.score) + '個を受け取る') + '</button>';
  }
  async function send(fn, args){
    const m = me; if(m.busy) return null; m.busy = true; m.stage.querySelectorAll('.ft button').forEach(b => { b.disabled = true; });
    try{ let d = await call(fn, args); if(me !== m) return null; if(!d || d.ok === false){ m.host.toast(d && d.error === 'no_ticket' ? '挑戦権がありません' : d && d.error === 'not_open' ? 'お年玉チャレンジは準備中です' : 'うまくいきませんでした。もう一度お試しください'); d = null; } m.busy = false; return d; }
    catch(e){ console.warn('[newyear] fuda failed', e); if(me !== m) return null; m.host.toast('通信に失敗しました。もう一度お試しください'); m.busy = false; return null; }
  }
  const play = f => { board(f); later(1050, () => reveal([0,1,2,3,4], () => bang(choose))); se('paper', .6); };
  // 途中で閉じた時・通信が切れた時は、サーバーに残っている札をそのまま開いて続ける
  const resume = f => { board(f); me.plus = []; turns(); cardEls().forEach(e => { e.style.animation = 'none'; e.classList.add('is-shown'); }); setScore(f.cards); markHits(); choose(); };
  async function refresh(){ const m = me; try{ const d = await call('get_newyear_fuda'); if(me !== m) return; if(d && d.status === 'playing') resume(d); else if(d && d.status === 'done') result(d, false); else lobby(); }catch(_){ if(me === m) lobby(); } }
  async function start(){ const d = await send('start_newyear_fuda'); if(!d){ if(me) lobby(); return; } play(d); }
  async function redraw(){
    const before = me.f, pos = [0,1,2,3,4].filter(i => !me.keep.has(i)); if(!pos.length) return;
    const d = await send('redraw_newyear_fuda', { p_positions:pos.map(i => i + 1), p_turn:Math.floor(Number(before.turn == null ? before.redraws_left : before.turn)) });
    if(!d){ if(me) void refresh(); return; }
    if(d.status !== 'playing' || (before.turn == null ? d.redraws_left !== before.redraws_left - 1 : Number(d.turn) !== Number(before.turn) + 1)){ if(d.status === 'done') result(d, false); else resume(d); return; }
    me.f = d; me.plus = plusOf(d); turns(); hot(false); const box = me.stage.querySelector('.cards'), els = cardEls(); box.classList.remove('choose'); setScore(null);
    pos.forEach((i, k) => { const e = els[i], v = d.cards[i]; e.className = 'cd v' + v + ' is-new'; e.style.animation = ''; e.style.animationDelay = k * 90 + 'ms'; e.querySelector('.face').outerHTML = face(v); });
    els.forEach((e, i) => { if(!pos.includes(i)) e.classList.remove('is-hit'); });
    se('paper', .7); later(420 + pos.length * 90, () => reveal(pos, () => bang(choose)));
  }
  async function claim(){
    const f = me.f; if(f.redraws_left && !window.confirm('交換が あと' + f.redraws_left + '回 残っています。\n' + (me.practice ? '交換しないで結果を見ますか？' : '結晶 ' + num(f.score) + '個を受け取りますか？'))) return;
    const d = await send('claim_newyear_fuda'); if(!d){ if(me) void refresh(); return; }
    const pr = !!me.practice; result(d, true); if(!pr) try{ me.host.onDone?.(d); }catch(_){}
  }
  function result(d, fresh){
    clearT(); me.skip = null; me.f = d; const y = yaku(d.cards), n = Number(d.reward || 0); hot(true); if(!me.practice) me.server = d;
    me.stage.innerHTML = head('') + '<div class="top"><div class="rs"><b>' + (n >= MAX ? '福満開' : y.name) + '</b></div><div class="mini">' + d.cards.map(v => '<span class="cd v' + v + '">' + face(v) + '</span>').join('') + '</div><div class="prize"><img class="gem" src="images/icon_gem.webp" alt=""><b>結晶</b></div><div class="big"><span>' + (fresh ? '0' : num(n)) + '</span><small>個</small></div><div class="rs">' +
      (me.practice ? 'デモプレイのため、結晶は手に入りません' : me.host.local ? 'DEVのお試しです。結晶は付きません' : fresh ? '結晶を受け取りました' : '受け取り済みです') + '</div></div><div class="ft">' +
      (me.practice ? '<button type="button" class="go" data-f="practice">もう一度練習する</button><button type="button" class="sub" data-f="lobby">もどる</button>' : '<button type="button" class="go" data-f="close">OK</button>') + '</div>';
    if(!fresh) return; countUp(me.stage.querySelector('.big span'), n, 1100); se('don', .9); shake();
    later(1120, () => { se('win', 1); flash(); confetti(Math.min(110, 24 + n / 8), me.root); });
  }
  function onClick(e){
    const b = e.target.closest('[data-f]'), dlg = me.root.querySelector('.dlg');
    if(dlg && (!b || b.dataset.f !== 'start') ){ if(b && dlg.contains(b)) dlg.remove(); return; }
    if(dlg) dlg.remove();
    if(b){ if(b.disabled) return; const k = b.dataset.f;
      if(k === 'close'){ close(); return; } if(k === 'lobby'){ void lobby(); return; } if(k === 'main'){ mainPlay(); return; } if(k === 'start'){ void start(); return; }
      if(k === 'practice'){ clearT(); me.busy = false; me.practice = practice(); play(me.practice.start_newyear_fuda()); return; }
      if(k === 'redraw'){ void redraw(); return; } if(k === 'claim'){ void claim(); return; } }
    if(me.skip){ const f = me.skip; me.skip = null; f(); return; }
    const c = e.target.closest('.choose .cd'); if(c && !me.busy){ const i = Number(c.dataset.c); me.keep.has(i) ? me.keep.delete(i) : me.keep.add(i); se('paper', .35); paint(); }
  }
  window.NewYearFuda = Object.freeze({ open, close, isOpen:() => !!me, rules, _score:score, _yaku:yaku });
})();
