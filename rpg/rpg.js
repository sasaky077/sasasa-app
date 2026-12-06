(()=>{'use strict';
/* =====================================================================
   ZERAPHIA STORY RPG — 全章共通エンジン（章ごとの違いは chapters/chNN.js だけ）
   床=継ぎ目なしタイル / 遺跡=部品(objects.js) / 配置・会話・目的=chapters/chNN.js
   当たり判定は部品の blocks から自動生成。?debug=1 で配置エディタ
   ===================================================================== */
const T=50, VIEW_W=950, VIEW_H=1655;            // 1マス / 画面に収める基準サイズ(モック)
const CH=window.ZERAPHIA_CHAPTER||{};   // 章データ（chapters/chNN.js）
const TYPES=window.ZERAPHIA_OBJECT_TYPES, MAPS=CH.maps||{};
const drops=[]; // build2301: 落とし物（下の dropSpot / checkDrops / drawDrop）
const QUESTS=CH.quests||[];   // ミッション
const CH_NO=Number(CH.chapter)||0, CH_TITLE=CH.title||'';
const HDR_TITLE=CH.headerTitle||CH_TITLE;   // build2273: ヘッダーに出す短い名前（長い副題つきのイベント名用）
const CH_LABEL=CH.storyLabel?'SPECIAL EVENT':''; // build2273: イベントの章は「CHAPTER 91」と出さない
const START_MAP=MAPS[CH.startMap]?CH.startMap:Object.keys(MAPS)[0];
const SPRITE={ player:{size:218, foot:.93},
  npc:{size:272, foot:480/512} };   // npc = 変換スクリプト規格(512x512・足元y=480)の立ち絵
const SAVE_KEY=CH.saveKey||`zeraphia_ch${CH_NO}_rpg_v1`, EDIT_KEY=CH.editKey||`zeraphia_ch${CH_NO}_editor_v1`;
// build2261: 章の進み具合（本編STORYの「つづきから」が読む）。'playing'＝遊んでいる途中／'done'＝次の章へ進んだ
const STORY_PROGRESS_KEY='zeraphia_story_rpg_progress_v1';
function setStoryProgress(ch,v){ try{ const m=JSON.parse(localStorage.getItem(STORY_PROGRESS_KEY)||'{}')||{}; if(m[ch]==='done'&&v!=='done') return; m[ch]=v; localStorage.setItem(STORY_PROGRESS_KEY,JSON.stringify(m)); }catch(_){} }
if(CH_NO) setStoryProgress(CH_NO,'playing');
// 見た目の既定値（章 → マップの順で上書きできる）
const DEF_THEME={ floor:'images/floor_tile.webp', horizon:'images/horizon.webp', castle:'images/far_castle.webp' };
const themeOf=(m,k)=>(m&&m.theme&&m.theme[k])||(CH.theme&&CH.theme[k])||DEF_THEME[k];
// 本編（親ページ）の関数。新しい名前を優先し、旧CH10専用の名前にも対応
function parentFn(...names){ try{ if(window.parent===window) return null; for(const n of names) if(typeof window.parent[n]==='function') return window.parent[n].bind(window.parent); }catch(_){} return null; }
const TILE_DURATION=.24, ANIM_INTERVAL=.13, STEP_BOUNCE=5;
const WALK_SEQUENCE=['idle','walk1','idle','walk2'];

const $=id=>document.getElementById(id);
const shell=$('shell'), canvas=$('world'), fx=$('fx'), fctx=fx.getContext('2d');
let ctx=canvas.getContext('2d',{alpha:false});
document.title=`ZERAPHIA CHAPTER ${CH_NO}`;
{ const sr=document.querySelector('#top .sr-only'); if(sr) sr.textContent=`STORY ${CH_NO} ${CH_TITLE} ZERAPHIA CHAPTER ${CH_NO}`;
  const hs=document.querySelector('.rpg-novel-head-center span'); if(hs) hs.textContent=CH_LABEL?`${CH_LABEL}  ${CH_TITLE}`:`CHAPTER ${CH_NO}  ${CH_TITLE}`; 
  // ヘッダーの章表示（画像には文字を入れず、ここで書く）
  const st=document.getElementById('hdr-story'); if(st) st.innerHTML=`<b>${CH.storyLabel?String(CH.storyLabel).replace(/[&<>]/g,''):'STORY '+CH_NO}</b><span>${String(HDR_TITLE).replace(/[&<>]/g,'')}</span>`; // build2268: イベントの章は storyLabel（例 EVENT）
  const cl=document.getElementById('hdr-chapter'); if(cl) cl.innerHTML=`<span>ZERAPHIA</span><span>${CH.storyLabel?'SPECIAL EVENT':'CHAPTER '+CH_NO}</span>`; }
const placeEl=$('place'), questEl=$('quest'), dialog=$('dialog'), speaker=$('speaker'), line=$('line'), overlay=$('overlay');

let W=360,H=640,dpr=1,clock=0,last=0,enabled=false,dialogQueue=[],dialogEnd=null,toastUntil=0;
let joystick={x:0,y:0}, route=null, tapMark=null;
let debug=/[?&]debug=1/.test(location.search), noclip=false;
let cutscene=0, autoDirty=true; // build2256: cutscene＝イベント実行中（>0 の間は操作できない）／autoDirty＝自動イベントを調べ直す
const fade={a:0,from:0,to:0,t:0,dur:1,color:'#000',done:null,hold:false}; // イベントの暗転

/* ---------- images ---------- */
const ready=im=>im&&im.complete&&im.naturalWidth>0;
const loadImg=src=>{ const im=new Image(); im.src=src; return im; };
const assets={};
const PLAYER_SPRITE=CH.player||'chara_01';   // 歩きの画像 images/<player>_<向き>_<idle|walk1|walk2>.webp
for(const dir of ['up','down','left','right']) for(const anim of ['idle','walk1','walk2']) assets[dir+'_'+anim]=loadImg(`images/${PLAYER_SPRITE}_${dir}_${anim}.webp`);
const npcImages={}; const npcImg=src=>npcImages[src]||(npcImages[src]=loadImg(src));
// 床・地平線・遠景はマップごとに差し替えられる（loadMap で切り替え）
let floorImg=null, horizonImg=null, castleImg=null;
function applyTheme(){
  const f=npcImg(themeOf(M,'floor')); if(f!==floorImg){ floorImg=f; floorPattern=null; }
  horizonImg=npcImg(themeOf(M,'horizon'));
  castleImg=npcImg((M.castle&&M.castle.img)||themeOf(M,'castle'));
}
for(const k in TYPES){ TYPES[k].image=loadImg(TYPES[k].img); if(TYPES[k].dimImg) TYPES[k].dimImage=loadImg(TYPES[k].dimImg); } // build2299: dimImg=暗い時専用の絵（街灯のリボンだけ色を残す等）
let floorPattern=null;

/* ---------- object geometry (flip対応・奥行きパーツの切り出し) ---------- */
function mirrorRect(r){ return [-(r[0]+r[2]),r[1],r[2],r[3]]; }
function geom(type,flip){
  const t=TYPES[type]; if(!flip) return t;
  if(!t._flip) t._flip={...t, ox:-(t.ox+t.w), blocks:t.blocks.map(mirrorRect), opens:(t.opens||[]).map(mirrorRect),
    parts:t.parts.map(p=>({rect:mirrorRect(p.rect),base:p.base})), shadow:[-t.shadow[0],...t.shadow.slice(1)], gate:t.gate&&[-t.gate[0],t.gate[1]] };
  return t._flip;
}
/* ---------- 描画キャッシュ ----------
   画像を「画面の実ピクセル(K = ワールド→端末px)」に縮小した状態で1回だけ作り、毎フレームは等倍で貼るだけにする。
   毎フレーム大きな画像を縮小描画すると、スマホでは重くなる（カクつきの主因）。 */
let K=1, cacheK=0;
const scaledCache=new Map();
function scaled(key,src,w,h,flip){
  const ck=key+'|'+(flip?1:0)+'|'+w+'x'+h; let c=scaledCache.get(ck); if(c) return c;
  if(!src||(src instanceof HTMLImageElement&&!ready(src))) return null;
  c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w*K)); c.height=Math.max(1,Math.round(h*K));
  const g=c.getContext('2d'); g.imageSmoothingQuality='high'; if(flip){ g.translate(c.width,0); g.scale(-1,1); } g.drawImage(src,0,0,c.width,c.height);
  scaledCache.set(ck,c); return c;
}
function shadowSprite(rx,ry,alpha){
  const ck='sh|'+rx+'|'+ry+'|'+alpha; let c=scaledCache.get(ck); if(c) return c;
  c=document.createElement('canvas'); c.width=Math.max(2,Math.round(rx*2*K)); c.height=Math.max(2,Math.round(ry*2*K));
  const g=c.getContext('2d'); g.translate(c.width/2,c.height/2); g.scale(1,c.height/c.width);
  const R=c.width/2, grd=g.createRadialGradient(0,0,0,0,0,R); grd.addColorStop(0,`rgba(70,64,92,${alpha})`); grd.addColorStop(1,'rgba(70,64,92,0)');
  g.fillStyle=grd; g.beginPath(); g.arc(0,0,R,0,7); g.fill(); scaledCache.set(ck,c); return c;
}
const partCache=new Map();
function checkCacheScale(){ if(Math.abs(K-cacheK)>0.002){ scaledCache.clear(); partCache.clear(); floorPattern=null; cacheK=K; } }
function partCanvases(type,flip){ // → [{c, base}] 画像を「手前に来る部分」と「残り」に分割
  const key=type+(flip?'~':''); if(partCache.has(key)) return partCache.get(key);
  const t=TYPES[type], g=geom(type,flip); if(!ready(t.image)) return null;
  const iw=t.image.naturalWidth, ih=t.image.naturalHeight, k=iw/g.w;
  const src=document.createElement('canvas'); src.width=iw; src.height=ih; const sg=src.getContext('2d');
  if(flip){ sg.translate(iw,0); sg.scale(-1,1); } sg.drawImage(t.image,0,0);
  const toPx=r=>[(r[0]-g.ox)*k,(r[1]-g.oy)*k,r[2]*k,r[3]*k];
  const make=(rects,invert)=>{ const c=document.createElement('canvas'); c.width=iw; c.height=ih; const cg=c.getContext('2d'); cg.beginPath(); if(invert) cg.rect(0,0,iw,ih); for(const r of rects) cg.rect(...toPx(r)); cg.clip(invert?'evenodd':'nonzero'); cg.drawImage(src,0,0); return c; };
  const down=c=>{ const d=document.createElement('canvas'); d.width=Math.max(1,Math.round(g.w*K)); d.height=Math.max(1,Math.round(g.h*K)); const dg=d.getContext('2d'); dg.imageSmoothingQuality='high'; dg.drawImage(c,0,0,d.width,d.height); return d; };
  const out=g.parts.map(p=>({c:down(make([p.rect],false)),base:p.base}));
  out.push({c:down(g.parts.length?make(g.parts.map(p=>p.rect),true):src), base:0});
  partCache.set(key,out); return out;
}

/* ---------- maps / collision ---------- */
let editState={}; try{ editState=JSON.parse(localStorage.getItem(EDIT_KEY)||'{}')||{}; }catch(_){}
function mapData(name){ const m=MAPS[name]; if(debug&&editState[name]) return {...m,...editState[name]}; return m; }
let mapName=START_MAP, M=null, COLS=0, ROWS=0, grid=null, baseGrid=null, gates=[];
function rectTiles(r,ax,ay,fn){ // r=相対rect → 30%以上重なるマス（または中心を含むマス）
  const x0=ax+r[0], y0=ay+r[1], x1=x0+r[2], y1=y0+r[3];
  for(let ty=Math.floor(y0/T); ty<=Math.floor((y1-1)/T); ty++) for(let tx=Math.floor(x0/T); tx<=Math.floor((x1-1)/T); tx++){
    if(tx<0||ty<0||tx>=COLS||ty>=ROWS) continue;
    const ox=Math.min(x1,(tx+1)*T)-Math.max(x0,tx*T), oy=Math.min(y1,(ty+1)*T)-Math.max(y0,ty*T);
    const cx=(tx+.5)*T, cy=(ty+.5)*T, center=cx>=x0&&cx<x1&&cy>=y0&&cy<y1;
    if(center||ox*oy>=T*T*.3) fn(tx,ty);
  }
}
function buildGrid(){
  const [mw,mh]=M.size; COLS=Math.ceil(mw/T); ROWS=Math.ceil(mh/T); gates=[];
  baseGrid=[]; for(let y=0;y<ROWS;y++){ const row=[]; for(let x=0;x<COLS;x++){ const top=y*T, bot=(y+1)*T; row.push((x===0||x===COLS-1||top<M.walk.top||bot>M.walk.bottom)?'#':'.'); } baseGrid.push(row); }
  for(const o of M.objects){ const g=geom(o.type,o.flip); if(!g) continue;
    for(const r of g.blocks) rectTiles(r,o.x,o.y,(x,y)=>baseGrid[y][x]='#');
    for(const r of (g.opens||[])) rectTiles(r,o.x,o.y,(x,y)=>{ if(baseGrid[y][x]==='#'&&y*T>=M.walk.top) baseGrid[y][x]='.'; });
    if(o.gate&&g.gate){ const tx=Math.floor((o.x+g.gate[0])/T), ty=Math.floor((o.y+g.gate[1])/T); if(baseGrid[ty]){ baseGrid[ty][tx]='G'; gates.push({tx,ty,target:o.gate,obj:o}); } }
  }
  grid=baseGrid.map(r=>r.slice());
  for(const k of (M.blocks||[])){ const [x,y]=k.split(',').map(Number); if(grid[y]&&grid[y][x]!==undefined) grid[y][x]='#'; }
  for(const k of (M.opens||[])){ const [x,y]=k.split(',').map(Number); if(grid[y]&&grid[y][x]==='#') grid[y][x]='.'; }
}
const cell=(tx,ty)=>(grid&&grid[ty]&&grid[ty][tx]!==undefined)?grid[ty][tx]:'#';
const tileCenter=n=>(n+.5)*T, tileIndex=v=>Math.floor(v/T);
const allNpcs=()=>M.npcs||(M.npc?[M.npc]:[]);   // 章データのキャラ全員（出ていない人も含む）
/* build2256: キャラの「今の状態」（位置・向き・表示）。章データは書き換えず、ここに持つ。
   イベントで動かした位置・向き・表示はセーブ（save.npcs）に残る。配置エディタ中はセーブより章データを優先 */
const npcRT=new Map();
function rtOf(n){ let r=npcRT.get(n); if(r) return r;
  const st=(!debug&&n.id&&save.npcs&&save.npcs[mapName]&&save.npcs[mapName][n.id])||{};
  const tx=Number.isInteger(st.tx)?st.tx:tileIndex(n.x), ty=Number.isInteger(st.ty)?st.ty:tileIndex(n.y);
  r={tx,ty,x:tileCenter(tx),y:tileCenter(ty),dir:st.dir||n.dir||'down',hidden:st.hidden!==undefined?!!st.hidden:!!n.hidden,
     path:null,step:null,speed:1,anim:0,animT:0,done:null};
  npcRT.set(n,r); return r; }
function saveNpc(n){ if(!n.id) return; const r=rtOf(n); save.npcs=save.npcs||{}; const m=save.npcs[mapName]=save.npcs[mapName]||{};
  m[n.id]={tx:r.tx,ty:r.ty,dir:r.dir,hidden:r.hidden}; }
const npcVisible=n=>!rtOf(n).hidden&&cond(n.when);
const npcList=()=>allNpcs().filter(npcVisible);      // 今マップにいるキャラ
const npcById=id=>allNpcs().find(n=>n.id===id)||null;
const npcTile=n=>{ const r=rtOf(n); return {x:r.tx,y:r.ty}; };
const npcPos=n=>{ const r=rtOf(n); return {x:r.x,y:r.y}; };
const npcAt=(tx,ty)=>npcList().find(n=>{ const t=npcTile(n); return t.x===tx&&t.y===ty; });
function walkableTile(tx,ty){ if(npcAt(tx,ty)) return false; if(cell(tx,ty)==='G'){ const g=gates.find(g=>g.tx===tx&&g.ty===ty); if(g&&gateLocked(g)) return false; } if(noclip) return tx>=0&&ty>=0&&tx<COLS&&ty<ROWS; return cell(tx,ty)!=='#'; }
function nearestWalkable(tx,ty){ for(let r=0;r<8;r++) for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++){ if(Math.max(Math.abs(dx),Math.abs(dy))!==r) continue; if(walkableTile(tx+dx,ty+dy)&&cell(tx+dx,ty+dy)!=='G') return {x:tx+dx,y:ty+dy}; } return {x:tx,y:ty}; }

/* ---------- player / save ---------- */
const freshSave=()=>({map:START_MAP,tx:null,ty:null,met:false,quest:0,flags:{},items:{},done:{},npcs:{}});
let save=freshSave();
try{ const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'null'); if(s&&MAPS[s.map]) save={...save,...s}; }catch(_){}
/* build2294: 管理者の確認用。?day=N&preset=N のとき、章データの debugPresets[N]（その日より前を終えた状態）を
   一度だけ当てる（flags／done／items／quest）。day の指定がない時は何もしない（一般のプレイには影響しない）。 */
(function applyDebugPreset(){
  try{
    const q=new URLSearchParams(location.search), n=q.get('preset');
    if(!n||!q.get('day')||!CH.debugPresets||!CH.debugPresets[n]) return;
    const p=CH.debugPresets[n], mark='__preset_'+n;
    if(save.flags&&save.flags[mark]) return;
    save.flags={...(save.flags||{})}; save.done={...(save.done||{})}; save.items={...(save.items||{})};
    (p.flags||[]).forEach(k=>{ save.flags[k]=true; });
    (p.done||[]).forEach(k=>{ save.done[k]=true; });
    Object.assign(save.items,p.items||{});
    if(p.quest!==undefined){ const i=(CH.quests||[]).findIndex(x=>x.id===p.quest); if(i>=0) save.quest=i; }
    save.flags[mark]=true;
    try{ localStorage.setItem(SAVE_KEY,JSON.stringify(save)); }catch(_){}
  }catch(_){}
})();
for(const k of ['flags','items','done','npcs']) if(!save[k]||typeof save[k]!=='object') save[k]={};
const player={tx:0,ty:0,x:0,y:0,dir:'down',move:false,animTimer:0,animStepIndex:0};
let tileMotion=null;
function placePlayer(tx,ty){ player.tx=tx; player.ty=ty; player.x=tileCenter(tx); player.y=tileCenter(ty); tileMotion=null; }
/* エリア名の表示：ステージ開始・エリア移動・全滅からの復帰で共通。
   起動カバーや戦闘の演出・メニュー・会話が終わってから、中央にじわっと出して消す */
let areaTitlePending=null;
function queueAreaTitle(name){ areaTitlePending=name||null; }
function updateAreaTitle(){
  if(!areaTitlePending) return;
  if(document.getElementById('boot-cover')||(typeof enc!=='undefined'&&enc.phase)||!overlay.hidden||!dialog.hidden||novel.active) return;
  const el=$('area-title'); $('area-title-name').textContent=areaTitlePending; areaTitlePending=null;
  el.classList.remove('play'); void el.offsetWidth; el.classList.add('play');
}
// エリア名がヘッダーの飾り線（モック基準 幅約400）に収まるよう、文字を自動で小さくする
function fitPlace(){
  const u=shell.clientWidth/VIEW_W, max=400*u; let fs=53;
  placeEl.style.fontSize=''; placeEl.style.letterSpacing='';
  while(placeEl.scrollWidth>max&&fs>30){ fs-=1; placeEl.style.fontSize=(fs*u)+'px'; if(fs<46) placeEl.style.letterSpacing='.1em'; }
}
window.addEventListener('resize',()=>{ try{ fitPlace(); }catch(_){} });
function loadMap(name,arriveFrom){
  mapName=name; M=mapData(name); npcRT.clear(); drops.length=0; applyTheme(); buildGrid();
  let p;
  if(arriveFrom){ const g=gates.find(g=>g.target===arriveFrom)||gates[0]; p=g?nearestWalkable(g.tx,g.ty+2):null; }
  if(!p) p=nearestWalkable(tileIndex(M.start[0]),tileIndex(M.start[1]));
  placePlayer(p.x,p.y);
  placeEl.textContent=M.place; fitPlace(); showQuest(false); cam.ready=false; route=null;
  queueAreaTitle(M.place);
  autoDirty=true; // このマップの自動イベントを調べ直す
}
const cam={x:0,y:0,s:1,ready:false};
loadMap(save.map);
if(Number.isInteger(save.tx)&&walkableTile(save.tx,save.ty)) placePlayer(save.tx,save.ty);

function bfs(sx,sy,goal){
  const key=(x,y)=>y*COLS+x, prev=new Map([[key(sx,sy),-1]]), q=[[sx,sy]];
  while(q.length){ const [x,y]=q.shift(); if(goal(x,y)&&!(x===sx&&y===sy)){ const path=[]; let k=key(x,y); while(k!==key(sx,sy)){ path.unshift({x:k%COLS,y:Math.floor(k/COLS)}); k=prev.get(k); } return path; }
    for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){ const nx=x+dx, ny=y+dy, k=key(nx,ny); if(prev.has(k)||!walkableTile(nx,ny)) continue; prev.set(k,key(x,y)); q.push([nx,ny]); } }
  return null;
}

/* ---------- layout / camera ---------- */
// 描画解像度。重い端末では自動で 2 → 1.5 → 1.25 → 1 と下げる
let dprCap=Math.min(2,window.devicePixelRatio||1), perfAcc=0, perfN=0;
function resize(){
  dpr=Math.min(dprCap,window.devicePixelRatio||1); perfAcc=0; perfN=-30; W=canvas.clientWidth; H=canvas.clientHeight;
  canvas.width=Math.round(W*dpr); canvas.height=Math.round(H*dpr); fx.width=canvas.width; fx.height=canvas.height;
  shell.style.setProperty('--u',(shell.clientWidth/VIEW_W)+'px'); cam.ready=false;
}
window.addEventListener('resize',resize); if(window.ResizeObserver) new ResizeObserver(resize).observe(shell); resize();
function updateCamera(dt){
  const s=Math.max(W/VIEW_W,H/VIEW_H), vw=W/s, vh=H/s; cam.s=s; K=s*dpr; checkCacheScale();
  const [mw,mh]=M.size;
  const tx=Math.max(0,Math.min(mw-vw,player.x-vw/2)), ty=Math.max(0,Math.min(mh-vh,player.y-vh*.55));
  if(!cam.ready){ cam.x=tx; cam.y=ty; cam.ready=true; return; }
  if(drag) return;
  const k=Math.min(1,dt*7); cam.x+=(tx-cam.x)*k; cam.y+=(ty-cam.y)*k;
}
const screenToWorld=(px,py)=>({x:px/cam.s+cam.x, y:py/cam.s+cam.y});
const worldTransform=()=>{ const sh=(typeof enc!=='undefined'&&enc.shake)?enc.shake*K:0, sx=sh?(Math.random()*2-1)*sh:0, sy=sh?(Math.random()*2-1)*sh:0; ctx.setTransform(K,0,0,K,Math.round(-cam.x*K+sx),Math.round(-cam.y*K+sy)); };
const view=()=>({x:cam.x,y:cam.y,w:W/cam.s,h:H/cam.s});
const inView=(x,y,w,h,m=60)=>{ const v=view(); return x+w>v.x-m&&x<v.x+v.w+m&&y+h>v.y-m&&y<v.y+v.h+m; };
const screenTransform=()=>ctx.setTransform(dpr,0,0,dpr,0,0);

/* ---------- helpers ---------- */
function updateAnimation(vx,vy,dt){
  if(Math.hypot(vx,vy)<=.001){ player.move=false; player.animTimer=0; player.animStepIndex=0; return; }
  player.move=true; if(Math.abs(vx)>Math.abs(vy)) player.dir=vx>0?'right':'left'; else player.dir=vy>0?'down':'up';
  player.animTimer+=dt; while(player.animTimer>=ANIM_INTERVAL){ player.animTimer-=ANIM_INTERVAL; player.animStepIndex=(player.animStepIndex+1)%WALK_SEQUENCE.length; }
}
function saveNow(){ if(tileMotion) return; save={...save,map:mapName,tx:player.tx,ty:player.ty}; try{ localStorage.setItem(SAVE_KEY,JSON.stringify(save)); }catch(_){} }
function pop(msg,ms=1900){ const el=$('toast'); el.textContent=msg; el.classList.add('show'); toastUntil=performance.now()+ms; }
function speak(name,lines,onEnd){ dialogQueue=lines.slice(); dialogEnd=onEnd||null; speaker.textContent=name; dialog.hidden=false; nextLine(); }
function nextLine(){ if(dialogQueue.length){ line.textContent=dialogQueue.shift(); return; } dialog.hidden=true; const cb=dialogEnd; dialogEnd=null; if(cb) cb(); }
dialog.addEventListener('click',nextLine);
const manhattan=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const here=()=>({x:player.tx,y:player.ty});
const DIRV={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
function nearby(){ // 隣のNPC（向いている方を優先）
  if(tileMotion) return null; const d=DIRV[player.dir]; const f=npcAt(player.tx+d[0],player.ty+d[1]); if(f) return f;
  return npcList().find(n=>manhattan(here(),npcTile(n))===1)||null;
}
function face(t){ const dx=t.x-player.tx, dy=t.y-player.ty; if(Math.abs(dx)>Math.abs(dy)) player.dir=dx>0?'right':'left'; else if(dy) player.dir=dy>0?'down':'up'; }
/* =====================================================================
   ミッション（章データの quests を順に進める）
   ===================================================================== */
function questNow(){ return QUESTS[Math.min(Number(save.quest)||0,QUESTS.length-1)]||null; }
function showQuest(fresh){
  const q=questNow(); questEl.textContent=q?'目的：'+q.text:(M.quest||'');
  if(fresh){ questEl.classList.remove('quest-new'); void questEl.offsetWidth; questEl.classList.add('quest-new'); }
}
function advanceQuest(){
  if((Number(save.quest)||0)>=QUESTS.length-1) return;
  save.quest=(Number(save.quest)||0)+1; saveNow(); showQuest(true); pop('目的が更新された',2200);
}
// 今の目的に関係するキャラか
function isQuestNpc(npc){ const q=questNow(); return !!(q&&q.type==='talk'&&q.npc===npc.id&&q.map===mapName); }
// 門：目的が「その門へ行く」に来るまでは通れない（戻る方向の門は常に通れる）
function gateLocked(g){
  if(g.obj.when&&!cond(g.obj.when)) return true; // build2256: 門に条件（when）がある時は、満たすまで通れない
  const i=QUESTS.findIndex(q=>q.type==='gate'&&q.to===g.target&&q.map===mapName);
  return i>=0&&(Number(save.quest)||0)<i;
}
// build2256: talks（条件ごとの会話）の中から、今の状況に合うものを選ぶ。なければ talk / do
function npcScene(n){ if(Array.isArray(n.talks)){ const v=n.talks.find(v=>cond(v.when)); if(v) return v; } return {talk:n.talk,do:n.do}; }
function talkToNpc(npc){
  npc=npc||nearby(); if(!npc) return; face(npcTile(npc));
  if(npc.turn!==false){ const r=rtOf(npc), dx=player.tx-r.tx, dy=player.ty-r.ty; // 話しかけられたらこちらを向く
    r.dir=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'); }
  const sc=npcScene(npc), quest=isQuestNpc(npc), list=[];
  if(sc.talk&&sc.talk.length) list.push({talk:sc.talk,key:npc.id});
  if(Array.isArray(sc.do)) list.push(...sc.do);
  if(!list.length){ if(quest) advanceQuest(); return; }
  runScript(list,{npc}).then(ok=>{ if(ok&&quest) advanceQuest(); });
}
/* 会話は本編のノベル画面(StoryNovel)で再生。単体起動時(親ページなし)のみRPG内の簡易版を使う */
function parentNovel(){ return parentFn('playZeraphiaRPGNovel','playZeraphiaCh10Novel'); }
function playTalk(npc,onEnd){ playEntries(npc.id||'talk',npc.talk,onEnd); }
function playEntries(key,list,onEnd){
  const entries=(list||[]).map(e=>({location:M.scene||CH.scene||'',...e}));
  if(!entries.length){ if(onEnd) onEnd(); return; }
  route=null; joystick.x=joystick.y=0; setKnob(0,0); updateAnimation(0,0,0);
  const play=parentNovel();
  if(play){
    novel.active=true; novel.external=true;
    const ok=play(key,{chapter:CH_NO,chapterTitle:CH_TITLE,stageNo:M.stageNo||1,stageTitle:M.place,...(CH_LABEL?{chapterLabel:CH_LABEL,stageLabel:M.place}:{}),entries},()=>{ novel.active=false; novel.external=false; updateAnimation(0,0,0); saveNow(); if(onEnd) onEnd(); });
    if(ok) return;
    novel.active=false; novel.external=false;
  }
  novel.entries=entries; novel.onEnd=onEnd||null; startLocalNovel();
}
function interact(){
  if(enc.phase) return;
  if(!dialog.hidden){ nextLine(); return; }
  if(novel.active){ advanceNovel(); return; }
  if(!enabled||!overlay.hidden||tileMotion||cutscene) return;
  const nb=nearby(); if(nb){ talkToNpc(nb); return; }
  const ae=actionEventHere(); if(ae){ runEvent(ae); return; }
  const g=gates.find(g=>manhattan(here(),{x:g.tx,y:g.ty})<=1); if(g){ if(gateLocked(g)){ pop('今は まだ 進めないようだ……'); return; } portal(g); return; }
  pop(npcList().some(n=>manhattan(here(),npcTile(n))<=3)?'隣のマスから話しかけてください':'ここには何もないようだ');
}
$('action').addEventListener('click',interact);
let holdAfterPortal=false; // 門をくぐった直後は、キー/スティックを一度離すまで動かない（戻りの門へ連続で入らないように）
function portal(g){
  if(gateLocked(g)) return;
  holdAfterPortal=true; route=null;
  enc.steps=0;
  const q=questNow(); const passQuest=!!(q&&q.type==='gate'&&q.to===g.target&&q.map===mapName);
  const from=mapName; loadMap(g.target,from); player.dir='down'; updateAnimation(0,0,0);
  saveNow();
  if(passQuest) advanceQuest();
}

/* =====================================================================
   build2256: イベント・条件・持ち物・フラグ・キャラの移動
   書き方は README.md の「イベント」を参照。
   ・条件 when：{ flag, notFlag, item, notItem, done, notDone, quest, questBefore, questIs }（書いたものを全部満たす時）
   ・マップの events：step（踏む）／auto（マップに入ったら自動）／action（調べる）で do のアクションを順に実行
   ・キャラ：talks（条件ごとの会話）／do（話した後の動き）／when（出てくる条件）／dir（向き）／hidden（最初は隠す）
   ===================================================================== */
/* ---------- 条件 ---------- */
function questIndex(v){ if(typeof v==='number') return v; const i=QUESTS.findIndex(q=>q.id===v); return i; }
function cond(c){
  if(!c) return true;
  if(Array.isArray(c)) return c.every(cond);
  const arr=v=>Array.isArray(v)?v:[v], qi=Number(save.quest)||0;
  const fl=k=>!!(save.flags&&save.flags[k]), it=k=>(save.items&&save.items[k])>0, dn=k=>!!(save.done&&save.done[k]);
  if(c.flag!==undefined&&!arr(c.flag).every(fl)) return false;
  if(c.notFlag!==undefined&&arr(c.notFlag).some(fl)) return false;
  if(c.item!==undefined&&!arr(c.item).every(it)) return false;
  if(c.notItem!==undefined&&arr(c.notItem).some(it)) return false;
  if(c.done!==undefined&&!arr(c.done).every(dn)) return false;
  if(c.notDone!==undefined&&arr(c.notDone).some(dn)) return false;
  if(c.quest!==undefined&&qi<questIndex(c.quest)) return false;          // その目的まで進んでいる
  if(c.questBefore!==undefined&&qi>=questIndex(c.questBefore)) return false; // その目的より前
  if(c.questIs!==undefined&&qi!==questIndex(c.questIs)) return false;    // ちょうどその目的
  if(c.day!==undefined&&eventDay()<Number(c.day)) return false;            // build2268: イベント◯日目から
  if(c.dayBefore!==undefined&&eventDay()>=Number(c.dayBefore)) return false; // build2268: イベント◯日目より前
  return true;
}
/* build2268: イベントの日数（章データの eventStart＝'2026-12-16' などの日本時間の日付が1日目）。
   確認用に ?day=5 で日付を上書きできる。eventStart の無い章は常に1日目。 */
function eventDay(){
  const q=new URLSearchParams(location.search).get('day');
  if(q&&Number(q)>0) return Math.floor(Number(q));
  if(!CH.eventStart) return 1;
  const jst=Date.now()+9*3600000, start=Date.parse(CH.eventStart+'T00:00:00Z');
  if(!Number.isFinite(start)) return 1;
  return Math.max(0, Math.floor((jst-start)/86400000)+1);
}
/* ---------- 目的の自動達成（flag / item / event / battle / cond） ---------- */
function questDone(q){
  if(!q) return false;
  if(q.type==='flag') return cond({flag:q.flag});
  if(q.type==='item') return cond({item:q.item});
  if(q.type==='event') return cond({done:q.event});
  if(q.type==='battle') return cond({flag:'battle:'+q.stage});
  if(q.type==='cond') return cond(q.when);
  return false;
}
function checkQuests(){
  let moved=false;
  while((Number(save.quest)||0)<QUESTS.length-1&&questDone(questNow())){ save.quest=(Number(save.quest)||0)+1; moved=true; }
  if(moved){ saveNow(); showQuest(true); pop('目的が更新された',2200); }
}
function setQuest(v){
  const cur=Number(save.quest)||0;
  const n=v==='next'?cur+1:questIndex(v);
  if(!(n>=0)) return;
  save.quest=Math.min(n,QUESTS.length-1); saveNow(); showQuest(true); if(save.quest!==cur) pop('目的が更新された',2200);
}
/* ---------- マップのイベント ---------- */
const evList=()=>(M&&M.events)||[];
const evId=ev=>ev.id||(mapName+'#'+evList().indexOf(ev));
const evTrigger=ev=>ev.trigger||'step';
// 一度きりか：step / auto は最初から一度きり、action（調べる）は何度でも。once で変えられる
function evAvailable(ev){ const once=ev.once!==undefined?!!ev.once:evTrigger(ev)!=='action'; return cond(ev.when)&&!(once&&save.done[evId(ev)]); }
function evCovers(ev,tx,ty){ const a=ev.at||[0,0], s=ev.size||[1,1]; return tx>=a[0]&&tx<a[0]+s[0]&&ty>=a[1]&&ty<a[1]+s[1]; }
function runEvent(ev){
  const id=evId(ev);
  return runScript(ev.do||[],{key:id}).then(ok=>{
    if(ok){ save.done[id]=true; saveNow(); checkQuests(); autoDirty=true; }
    return ok;
  });
}
function checkStepEvents(){ // 1歩進むごとに呼ぶ。始まったら true
  if(cutscene) return false;
  const ev=evList().find(e=>evTrigger(e)==='step'&&evCovers(e,player.tx,player.ty)&&evAvailable(e));
  if(!ev) return false; runEvent(ev); return true;
}
function actionEventHere(){ // 向いているマス → 足元 → ほかの隣のマス の順に「調べる」イベントを探す
  const s=actionEventSpot(); if(!s) return null;
  if(s.x!==player.tx||s.y!==player.ty) face({x:s.x,y:s.y}); // build2297: 横や後ろにあっても、そちらを向いて調べる
  return s.ev;
}
// build2297: 調べられるイベントと、そのマス（向き → 足元 → 残りの隣）。向いていなくても隣なら調べられる
function actionEventSpot(){
  const d=DIRV[player.dir], tx=player.tx, ty=player.ty;
  const spots=[[tx+d[0],ty+d[1]],[tx,ty]];
  for(const k of ['up','down','left','right']){ const v=DIRV[k]; if(v[0]===d[0]&&v[1]===d[1]) continue; spots.push([tx+v[0],ty+v[1]]); }
  for(const [x,y] of spots){ const ev=evList().find(e=>evTrigger(e)==='action'&&evCovers(e,x,y)&&evAvailable(e)); if(ev) return {ev,x,y}; }
  return null;
}
// build2297: 今「調べる」を押すと何か起きるか（キャラ／調べるイベント／門）。ボタンの金の光と「！」に使う
function interactTarget(){
  if(enc.phase||!enabled||!overlay.hidden||!dialog.hidden||novel.active||cutscene||tileMotion) return null;
  const nb=nearby(); if(nb){ const p=npcPos(nb); return {x:p.x,y:p.y-SPRITE.npc.size*.86-40}; }
  const s=actionEventSpot(); if(s){ const a=s.ev.at||[0,0], z=s.ev.size||[1,1]; return {x:tileCenter(a[0]+(z[0]-1)/2), y:tileCenter(a[1]+(z[1]-1)/2)-70}; }
  const g=gates.find(g=>manhattan(here(),{x:g.tx,y:g.ty})<=1); if(g){ const c=gateCenter(g); return {x:c.x,y:c.y-20}; }
  return null;
}
let readyNow=false;
function updateActionReady(){ const t=interactTarget(); const r=!!t; if(r!==readyNow){ readyNow=r; $('action').classList.toggle('is-ready',r); } return t; }
function drawInteractHint(t){ // 対象の上に小さな「！」（金の吹き出し）
  if(!t||!inView(t.x-40,t.y-60,80,80)) return;
  const b=Math.sin(clock*5)*4;
  ctx.save(); ctx.translate(t.x,t.y+b);
  ctx.fillStyle='rgba(255,236,180,.35)'; ctx.beginPath(); ctx.arc(0,0,30,0,7); ctx.fill();
  ctx.fillStyle='#fff7e3'; ctx.strokeStyle='#c49a3a'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.arc(0,0,20,0,7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6,17); ctx.lineTo(0,28); ctx.lineTo(6,17); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#b5832a'; ctx.font='900 28px Georgia,"Noto Serif JP",serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('!',0,1);
  ctx.restore(); ctx.textBaseline='alphabetic';
}
function tryAutoEvents(){
  if(!autoDirty||cutscene||!enabled||novel.active||enc.phase||!overlay.hidden||!dialog.hidden||document.getElementById('boot-cover')) return;
  autoDirty=false;
  checkQuests(); // build2273: 日付で進む目的（cond:{day}）を、開いた時にも確かめる
  const ev=evList().find(e=>evTrigger(e)==='auto'&&evAvailable(e));
  if(ev) runEvent(ev);
}
/* ---------- アクションを順に実行 ---------- */
const ABORT={abort:true};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* ---------- build2301: 落とし物（{ drop:[…] } でその場に置く。踏むと拾って do を実行。マップを出ると消える） ---------- */
function dropSpot(){
  const d=DIRV[player.dir]||[0,1], tx=player.tx, ty=player.ty, cand=[[tx+d[0],ty+d[1]]];
  for(const k of ['down','right','left','up']){ const v=DIRV[k]; cand.push([tx+v[0],ty+v[1]]); }
  for(const [x,y] of cand){ if(walkableTile(x,y)&&cell(x,y)!=='G'&&!drops.some(o=>o.tx===x&&o.ty===y)) return {x,y}; }
  return null;
}
function checkDrops(){ // 1歩進むごとに呼ぶ。拾ったら true
  const i=drops.findIndex(o=>o.tx===player.tx&&o.ty===player.ty); if(i<0) return false;
  const o=drops.splice(i,1)[0]; runScript(o.do||[],{key:'drop'}); return true;
}
function drawDrop(o,now){
  const g=geom(o.type); const parts=g&&partCanvases(o.type); if(!parts) return;
  const x=o.tx*T+T/2, y=o.ty*T+40, age=(now-o.born)/1000, bob=Math.sin(age*3)*3, pop=Math.min(1,age/.25);
  drawShadow(x,y+2,14,5,.18);
  ctx.save(); ctx.globalAlpha=.35+.25*Math.sin(age*4); ctx.fillStyle='#ffe79a'; ctx.beginPath(); ctx.ellipse(x,y-g.h*.45+bob,g.w*.62,g.h*.5,0,0,7); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(x,y+bob); ctx.scale(pop,pop); for(const p of parts) ctx.drawImage(p.c,g.ox,g.oy,g.w,g.h); ctx.restore();
}
async function runScript(list,ctx={}){
  cutscene++; route=null; joystick.x=joystick.y=0; setKnob(0,0); keys.clear(); updateAnimation(0,0,0);
  let ok=true;
  try{ for(const a of (list||[])) await doAction(a,ctx); }
  catch(e){ ok=false; if(e!==ABORT) console.error('[rpg event]',e); }
  finally{
    cutscene=Math.max(0,cutscene-1);
    if(!cutscene&&fade.a>0&&!fade.hold) await fadeTo(0,350);
    if(!cutscene){ holdAfterPortal=true; }
    saveNow(); if(ok) checkQuests(); autoDirty=true;
  }
  return ok;
}
const itemName=id=>((CH.items||{})[id]&&(CH.items||{})[id].name)||id;
function findActor(who){ if(who==='player') return 'player'; const n=npcById(who); if(!n) console.warn('[rpg event] キャラが見つかりません:',who); return n; }
async function doAction(a,ctx){
  if(!a||typeof a!=='object') return;
  if('if' in a){ const l=cond(a.if)?a.then:a.else; for(const b of (l||[])) await doAction(b,ctx); return; }
  if(a.talk){ await new Promise(r=>playEntries(a.key||ctx.key||(ctx.npc&&ctx.npc.id)||'event',a.talk,r)); return; }
  if(a.battle){ const res=await scriptBattle(a); if(!res||(res.outcome!=='win'&&!res.skipped)) throw ABORT; save.flags['battle:'+a.battle]=true; return; }
  if(a.give){ const n=Math.max(1,a.count||1); save.items[a.give]=(save.items[a.give]||0)+n;
    if(a.silent!==true) pop(`「${a.name||itemName(a.give)}」を手に入れた`+(n>1?` ×${n}`:''),2400); await sleep(a.wait!==undefined?a.wait:500); return; }
  if(a.take){ const n=Math.max(1,a.count||1); save.items[a.take]=Math.max(0,(save.items[a.take]||0)-n); if(!save.items[a.take]) delete save.items[a.take];
    if(a.silent===false||a.name) pop(`「${a.name||itemName(a.take)}」を渡した`,2000); return; }
  if(a.flag!==undefined){ if(typeof a.flag==='string') save.flags[a.flag]=a.value!==undefined?a.value:true; else Object.assign(save.flags,a.flag); return; }
  if(a.unflag){ for(const k of (Array.isArray(a.unflag)?a.unflag:[a.unflag])) delete save.flags[k]; return; }
  if(a.quest!==undefined){ setQuest(a.quest); return; }
  if(a.move){ const n=findActor(a.move); if(!n) return; const p=moveNpc(n,a); if(a.wait!==false) await p; return; }
  if(a.movePlayer){ await movePlayer(a.movePlayer); return; }
  if(a.face){ faceActor(a.face,a.dir); return; }
  if(a.show){ const n=findActor(a.show); if(!n||n==='player') return; const r=rtOf(n); r.hidden=false;
    if(a.at){ r.tx=a.at[0]; r.ty=a.at[1]; r.x=tileCenter(r.tx); r.y=tileCenter(r.ty); } if(a.dir) r.dir=a.dir; saveNpc(n); return; }
  if(a.hide){ const n=findActor(a.hide); if(!n||n==='player') return; rtOf(n).hidden=true; saveNpc(n); return; }
  if(a.wait!==undefined&&Object.keys(a).length===1){ await sleep(a.wait); return; }
  if(a.fade){ const to=a.fade==='out'?1:0; fade.hold=to===1&&a.hold===true; await fadeTo(to,a.ms||500,a.color); return; } // hold:true＝イベントが終わっても暗いまま
  if(a.shake){ shake.until=performance.now()+(a.shake===true?600:a.shake); shake.power=a.power||8; shake.len=a.shake===true?600:a.shake; return; }
  if(a.popup){ pop(a.popup,a.ms||2200); return; }
  if(a.emote){ emote(a.emote,a.mark||'!',a.ms||900); if(a.wait!==false) await sleep(Math.min(a.ms||900,700)); return; }
  if(a.nextChapter){ // build2261: 次の章へ（CHAPTER の大きな表示 → 本編へ。RPGの章ならそのRPG、まだ小説形式ならその章のステージ選択）
    const n=Number(a.nextChapter); await chapterCard(n,a.title||''); setStoryProgress(CH_NO,'done'); saveNow();
    const go=parentFn('goZeraphiaStoryChapter');
    if(go&&go(n)!==false){ await sleep(60000); return; } // 本編がRPGを閉じるのを待つ
    hideChapterCard(); pop(go?'まだ先へは進めないようだ……':`（単体起動のため、ここで CHAPTER ${String(n).padStart(2,'0')} へ進みます）`,2600); return; }
  if(a.warp){ const w=a.warp; if(!MAPS[w.map]){ console.warn('[rpg event] マップがありません:',w.map); return; }
    loadMap(w.map,w.from||null); if(w.at){ const p=nearestWalkable(w.at[0],w.at[1]); placePlayer(p.x,p.y); } if(w.dir) player.dir=w.dir;
    cam.ready=false; saveNow(); return; }
  // build2273: 謎解き（選択肢・答えの入力・順番当て）／中断／贈り物
  if(a.abort){ throw ABORT; }
  if(a.choose!==undefined){
    const opts=(a.options||[]).filter(o=>o&&cond(o.when));
    const i=await askPanel({title:a.choose,speaker:a.speaker,note:a.note,options:opts.map(o=>o.text),cancel:a.cancel!==false});
    if(i<0) throw ABORT;
    for(const b of (opts[i].do||[])) await doAction(b,ctx); return; }
  if(a.ask!==undefined){
    const answers=(Array.isArray(a.answer)?a.answer:[a.answer]).map(normAnswer);
    for(;;){
      const v=await askPanel({title:a.ask,speaker:a.speaker,note:a.note,input:true,placeholder:a.placeholder,cancel:a.cancel!==false});
      if(v===null) throw ABORT;
      if(answers.includes(normAnswer(v))){ for(const b of (a.ok||[])) await doAction(b,ctx); return; }
      if(Array.isArray(a.ng)) for(const b of a.ng) await doAction(b,ctx); else pop('……ちがうようだ',1800);
      if(!a.retry) throw ABORT;
    } }
  if(a.seq){ // 順番当て：push を記録し、answer の並びと照らす（間違えたら最初から）
    const key='seq:'+a.seq, ans=(a.answer||[]).map(String), cur=Array.isArray(save.flags[key])?save.flags[key].slice():[];
    cur.push(String(a.push));
    const okSoFar=cur.every((v,i)=>v===ans[i]);
    if(!okSoFar){ delete save.flags[key]; if(Array.isArray(a.ng)) for(const b of a.ng) await doAction(b,ctx); else pop('……最初からやり直しのようだ',1800); return; }
    if(cur.length>=ans.length){ delete save.flags[key]; for(const b of (a.ok||[])) await doAction(b,ctx); return; }
    save.flags[key]=cur; for(const b of (a.step||[])) await doAction(b,ctx); return; }
  if(a.gift){ await claimGift(a); return; }
  // build2301: 落とし物を置く。drop:[{type, weight, do}]（重みで1つ選ぶ）
  if(a.drop){
    const tbl=(Array.isArray(a.drop)?a.drop:[a.drop]).filter(Boolean); if(!tbl.length) return;
    const tot=tbl.reduce((n,t)=>n+(t.weight||1),0); let r=Math.random()*tot, pick=tbl[0];
    for(const t of tbl){ r-=(t.weight||1); if(r<0){ pick=t; break; } }
    const spot=dropSpot();
    if(!spot){ for(const b of (pick.do||[])) await doAction(b,ctx); return; } // 置ける場所が無い時はその場で拾う
    drops.push({type:pick.type,tx:spot.x,ty:spot.y,do:pick.do||[],born:performance.now()});
    if(pick.popup) pop(pick.popup,pick.ms||1800); return; }
  // build2301: 本編の機能を呼ぶ（交換所・落とし物の受け取りなど）。本編の window.callZeraphiaRpg(章, 名前, arg) → { ok, popup, message }
  if(a.call){
    const fn=parentFn('callZeraphiaRpg'); let r;
    if(fn){ try{ r=await fn(CH_NO,a.call,a.arg); }catch(e){ r={ok:false,message:String(e&&e.message||e)}; } }
    else r={ok:true,popup:'（単体起動のため「'+a.call+'」は省略しました）'};
    if(r&&r.popup) pop(r.popup,r.ms||2200);
    if(!r||!r.ok){ if(r&&r.message) pop(r.message,2600); if(a.abortOnFail) throw ABORT; return; }
    for(const b of (a.then||[])) await doAction(b,ctx); return; }
  console.warn('[rpg event] 知らないアクション:',a);
}
/* ---------- build2273: 謎解きの入力パネル（選択肢／答えの入力） ---------- */
// 答えの比べ方：全角半角・大文字小文字・空白・カタカナ/ひらがなの違いは無視
function normAnswer(v){
  return String(v==null?'':v).normalize('NFKC').toLowerCase().replace(/[\s　・、。,.!?！？]/g,'')
    .replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
}
function askPanel(o){
  return new Promise(res=>{
    route=null; joystick.x=joystick.y=0; setKnob(0,0); keys.clear();
    const el=document.createElement('div'); el.className='rpg-ask';
    const esc2=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    el.innerHTML=`<div class="rpg-ask-card" role="dialog" aria-modal="true">
      <i class="rpg-ask-gem"></i>
      ${o.speaker?`<div class="rpg-ask-speaker">${esc2(o.speaker)}</div>`:''}
      <div class="rpg-ask-title">${esc2(o.title).replace(/\n/g,'<br>')}</div>
      ${o.note?`<div class="rpg-ask-note">${esc2(o.note).replace(/\n/g,'<br>')}</div>`:''}
      ${o.input?`<form class="rpg-ask-form"><input class="rpg-ask-input" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="24" placeholder="${esc2(o.placeholder||'こたえを入力')}"><button type="submit" class="rpg-ask-ok">こたえる</button></form>`
        :`<div class="rpg-ask-options">${(o.options||[]).map((t,i)=>`<button type="button" class="rpg-ask-opt" data-i="${i}">${esc2(t)}</button>`).join('')}</div>`}
      ${o.cancel?'<button type="button" class="rpg-ask-cancel">やめる</button>':''}
    </div>`;
    shell.appendChild(el);
    requestAnimationFrame(()=>el.classList.add('show'));
    let closed=false;
    const done=v=>{ if(closed) return; closed=true; el.classList.remove('show'); setTimeout(()=>el.remove(),220); keys.clear(); res(v); };
    el.addEventListener('click',e=>{
      const b=e.target.closest('.rpg-ask-opt'); if(b){ done(Number(b.dataset.i)); return; }
      if(e.target.closest('.rpg-ask-cancel')) done(o.input?null:-1);
    });
    const form=el.querySelector('form'), inp=el.querySelector('input');
    if(form) form.addEventListener('submit',e=>{ e.preventDefault(); const v=inp.value; if(!String(v).trim()){ inp.focus(); return; } inp.blur(); done(v); });
    if(inp) setTimeout(()=>{ try{ inp.focus(); }catch(_){} },260);
  });
}
/* ---------- build2273: 贈り物（報酬）。付与は本編（サーバー）。結果をパネルで見せる ----------
   本編の window.claimZeraphiaRpgGift(章番号, 贈り物ID) → { ok, already, mode:'server'|'local'|'preview', rewards:[{name,qty,img}], note }
   失敗した時は中断（イベントは終わっていない扱い → もう一度調べると受け取り直せる） */
async function claimGift(a){
  const fn=parentFn('claimZeraphiaRpgGift');
  let r;
  if(fn){ try{ r=await fn(CH_NO,a.gift); }catch(e){ r={ok:false,error:String(e&&e.message||e)}; } }
  else r={ok:true,mode:'preview',rewards:[],note:'単体起動のため、報酬は届きません（ID：'+a.gift+'）'};
  if(!r||!r.ok){ await giftPanel({failed:true,note:(r&&r.message)||'贈り物を受け取れませんでした。\n通信を確かめて、もう一度調べてください。'},a); throw ABORT; }
  await giftPanel(r,a);
}
function giftPanel(r,a){
  return new Promise(res=>{
    const el=document.createElement('div'); el.className='rpg-ask rpg-gift';
    const esc2=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const list=(r.rewards||[]).map(w=>`<li>${w.img?`<img src="${esc2(w.img)}" alt="" onerror="this.style.visibility='hidden'">`:'<i></i>'}<b>${esc2(w.name)}</b>${w.qty>1?`<em>×${w.qty}</em>`:''}</li>`).join('');
    const head=r.failed?'受け取れませんでした':(r.already?'受け取り済みの贈り物':(a.title||'サンタの贈り物'));
    el.innerHTML=`<div class="rpg-ask-card rpg-gift-card" role="dialog" aria-modal="true">
      <small class="rpg-gift-kicker">${r.failed?'ERROR':(a.kicker||"SANTA'S GIFT")}</small>
      <div class="rpg-ask-title">${esc2(head)}</div>
      ${list?`<ul class="rpg-gift-list${r.already?' is-done':''}">${list}</ul>`:''}
      ${r.note?`<div class="rpg-ask-note">${esc2(r.note).replace(/\n/g,'<br>')}</div>`:''}
      <button type="button" class="rpg-ask-ok rpg-gift-close">${r.failed?'とじる':'うけとる'}</button>
    </div>`;
    shell.appendChild(el); requestAnimationFrame(()=>el.classList.add('show'));
    el.querySelector('.rpg-gift-close').addEventListener('click',()=>{ el.classList.remove('show'); setTimeout(()=>{ el.remove(); res(); },220); });
  });
}
/* ---------- 章の切れ目の大きな表示（白地に CHAPTER 02 ／ 章タイトル） ---------- */
let chapterCardEl=null;
function chapterCard(n,title){
  return new Promise(res=>{
    hideChapterCard();
    const el=document.createElement('div'); chapterCardEl=el;
    el.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fbfaf7;opacity:0;transition:opacity .9s ease;pointer-events:auto;font-family:"Noto Serif JP","Yu Mincho",serif;color:#4a3a5a';
    el.innerHTML=`<div style="font:500 13px/1 'Cinzel','Noto Serif JP',serif;letter-spacing:.42em;color:#8d7aa3;margin-left:.42em">ZERAPHIA</div>`+
      `<div style="margin-top:18px;font:600 26px/1 'Cinzel','Noto Serif JP',serif;letter-spacing:.3em;margin-left:.3em">CHAPTER ${String(n).padStart(2,'0')}</div>`+
      `<div style="width:170px;height:1px;margin:22px 0;background:linear-gradient(90deg,transparent,#a594bd,transparent)"></div>`+
      (title?`<div style="font-size:30px;font-weight:700;letter-spacing:.24em;margin-left:.24em">${String(title).replace(/[&<>]/g,'')}</div>`:'');
    document.body.appendChild(el);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{ el.style.opacity='1'; }));
    setTimeout(res,900+1900);
  });
}
function hideChapterCard(){ if(chapterCardEl){ chapterCardEl.remove(); chapterCardEl=null; } }
function scriptBattle(a){
  return new Promise(res=>{
    startEncounter({stage:a.battle,name:a.name||'',scripted:true,lose:a.lose||'stay',partyScreen:a.party!==undefined?!!a.party:true});
    enc.onDone=res;
  });
}
/* ---------- 向き ---------- */
function dirToward(from,to){ const dx=to.x-from.x, dy=to.y-from.y; return Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':(dy<0?'up':null)); }
function faceActor(who,dir){
  const actorTile=w=>w==='player'?{x:player.tx,y:player.ty}:(npcById(w)?npcTile(npcById(w)):null);
  const target=d=>{ if(['up','down','left','right'].includes(d)) return d; const from=actorTile(who), to=actorTile(d); return from&&to?dirToward(from,to):null; };
  const d=target(dir||'player'); if(!d) return;
  if(who==='player'){ player.dir=d; return; }
  const n=findActor(who); if(!n) return; rtOf(n).dir=d; saveNpc(n);
}
/* ---------- 歩かせる（マス単位。to＝目的のマス／by＝今の位置からのずれ／path＝ずれの並び） ---------- */
function buildPath(from,a){
  const out=[]; let x=from.x, y=from.y;
  const seg=(dx,dy,first)=>{ const stepX=()=>{ while(x!==tx){ x+=Math.sign(tx-x); out.push({x,y}); } }, stepY=()=>{ while(y!==ty){ y+=Math.sign(ty-y); out.push({x,y}); } };
    const tx=x+dx, ty=y+dy; if(first==='y'){ stepY(); stepX(); } else { stepX(); stepY(); } };
  if(Array.isArray(a.path)) for(const [dx,dy] of a.path) seg(dx,dy,a.first);
  else if(a.to) seg(a.to[0]-x,a.to[1]-y,a.first);
  else if(a.by) seg(a.by[0],a.by[1],a.first);
  return out;
}
const NPC_STEP=.28;
function moveNpc(n,a){
  const r=rtOf(n), path=buildPath({x:r.tx,y:r.ty},a);
  if(!path.length) return Promise.resolve();
  r.hidden=false; r.speed=a.speed||1; r.path=path; r.step=null;
  return new Promise(res=>{ const prev=r.done; r.done=()=>{ if(prev) prev(); res(); }; });
}
function updateNpcs(dt){
  if(!M) return;
  for(const n of allNpcs()){ const r=npcRT.get(n); if(!r||(!r.step&&!(r.path&&r.path.length))) continue;
    if(!r.step){ const nx=r.path.shift(); r.dir=dirToward({x:r.tx,y:r.ty},nx)||r.dir;
      r.step={fx:r.x,fy:r.y,tx:tileCenter(nx.x),ty:tileCenter(nx.y),t:0,dur:NPC_STEP/(r.speed||1)}; r.tx=nx.x; r.ty=nx.y; }
    const s=r.step; s.t=Math.min(s.dur,s.t+dt); const k=s.t/s.dur;
    r.x=s.fx+(s.tx-s.fx)*k; r.y=s.fy+(s.ty-s.fy)*k;
    r.animT+=dt; while(r.animT>=ANIM_INTERVAL){ r.animT-=ANIM_INTERVAL; r.anim=(r.anim+1)%WALK_SEQUENCE.length; }
    if(k>=1){ r.step=null; if(!r.path||!r.path.length){ r.path=null; r.anim=0; r.animT=0; saveNpc(n); const cb=r.done; r.done=null; if(cb) cb(); } }
  }
}
function movePlayer(a){
  const path=buildPath({x:player.tx,y:player.ty},a);
  if(!path.length) return Promise.resolve();
  return new Promise(res=>{ player.script={path,done:res,speed:a.speed||1}; });
}
function scriptedPlayerStep(dt){
  const sc=player.script;
  if(!tileMotion){ const nx=sc.path.shift();
    if(!nx){ player.script=null; updateAnimation(0,0,0); saveNow(); sc.done(); return; }
    const dx=nx.x-player.tx, dy=nx.y-player.ty;
    tileMotion={fromX:player.x,fromY:player.y,toX:tileCenter(nx.x),toY:tileCenter(nx.y),tx:nx.x,ty:nx.y,elapsed:0,dx,dy}; }
  const m=tileMotion, dur=TILE_DURATION/(sc.speed||1); m.elapsed=Math.min(dur,m.elapsed+dt); const t=m.elapsed/dur;
  player.x=m.fromX+(m.toX-m.fromX)*t; player.y=m.fromY+(m.toY-m.fromY)*t; updateAnimation(m.dx,m.dy,dt);
  if(t>=1){ player.tx=m.tx; player.ty=m.ty; player.x=m.toX; player.y=m.toY; tileMotion=null; }
}
/* ---------- 暗転・揺れ・吹き出し ---------- */
function fadeTo(to,ms,color){
  return new Promise(res=>{ if(color) fade.color=color; fade.from=fade.a; fade.to=to; fade.t=0; fade.dur=Math.max(.01,(ms||0)/1000); const prev=fade.done; fade.done=()=>{ if(prev) prev(); res(); }; });
}
function updateFade(dt){
  if(fade.a===fade.to&&!fade.done) return;
  fade.t+=dt; const k=Math.min(1,fade.t/fade.dur); fade.a=fade.from+(fade.to-fade.from)*k;
  if(k>=1){ fade.a=fade.to; if(fade.to===0) fade.hold=false; const cb=fade.done; fade.done=null; if(cb) cb(); }
}
const shake={until:0,power:0,len:1};
function updateShake(){
  if(enc.phase) return;
  const left=shake.until-performance.now();
  enc.shake=left>0?shake.power*Math.min(1,left/Math.max(1,shake.len)*1.5):0;
}
const emotes=[];
function emote(who,mark,ms){ emotes.push({who,mark,until:performance.now()+ms,start:performance.now()}); }
function drawEmotes(){
  const now=performance.now();
  for(let i=emotes.length-1;i>=0;i--){ const e=emotes[i]; if(now>e.until){ emotes.splice(i,1); continue; }
    let x, y; if(e.who==='player'){ x=player.x; y=player.y-SPRITE.player.size*.86-30; }
    else { const n=npcById(e.who); if(!n||!npcVisible(n)) continue; const p=npcPos(n); x=p.x; y=p.y-SPRITE.npc.size*.86-30; }
    const k=Math.min(1,(now-e.start)/120);
    ctx.save(); ctx.translate(x,y-(1-k)*16); ctx.scale(k,k);
    ctx.fillStyle='#fff'; ctx.strokeStyle='#2a2f45'; ctx.lineWidth=4;
    ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(-34,-40,68,64,14); else ctx.rect(-34,-40,68,64); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8,22); ctx.lineTo(0,38); ctx.lineTo(8,22); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillRect(-7,18,14,7);
    ctx.fillStyle=e.mark==='!'?'#c8323c':'#2a2f45'; ctx.font='900 44px Georgia,"Noto Serif JP",serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(e.mark,0,-6); ctx.restore(); ctx.textBaseline='alphabetic';
  }
}
/* ---------- 「調べる」場所のきらめき ---------- */
function drawSpotMarks(){
  if(cutscene||!overlay.hidden||!dialog.hidden||novel.active) return;
  for(const ev of evList()){ if((evTrigger(ev)!=='action'&&ev.mark!==true)||ev.mark===false||!evAvailable(ev)) continue; // build2260: 踏むイベントも mark:true できらめきを出せる
    const a=ev.at||[0,0], s=ev.size||[1,1], x=tileCenter(a[0]+(s[0]-1)/2), y=tileCenter(a[1]+(s[1]-1)/2)-10;
    if(!inView(x-40,y-40,80,80)) continue;
    const p=.5+.5*Math.sin(clock*3+a[0]), r=10+p*5;
    ctx.save(); ctx.translate(x,y); ctx.globalAlpha=.55+.4*p;
    const g=ctx.createRadialGradient(0,0,0,0,0,r*2.4); g.addColorStop(0,'rgba(255,246,214,.9)'); g.addColorStop(1,'rgba(255,236,180,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(0,0,r*2.4,0,7); ctx.fill();
    ctx.fillStyle='#fffaf0'; ctx.beginPath(); for(let i=0;i<8;i++){ const an=-Math.PI/2+i*Math.PI/4, rr=i%2?r*.25:r; ctx.lineTo(Math.cos(an)*rr,Math.sin(an)*rr); } ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
function drawEventAreas(){ // 配置エディタ（?debug=1）でイベントの範囲を表示
  ctx.save(); ctx.lineWidth=2/cam.s; ctx.font=`700 ${14/cam.s+6}px sans-serif`; ctx.textBaseline='top';
  for(const ev of evList()){ const a=ev.at||[0,0], s=ev.size||[1,1], t=evTrigger(ev);
    const col=t==='auto'?'160,60,220':t==='action'?'40,170,90':'230,120,20';
    ctx.fillStyle=`rgba(${col},${evAvailable(ev)?.22:.08})`; ctx.strokeStyle=`rgba(${col},.9)`;
    ctx.fillRect(a[0]*T,a[1]*T,s[0]*T,s[1]*T); ctx.strokeRect(a[0]*T,a[1]*T,s[0]*T,s[1]*T);
    ctx.fillStyle=`rgb(${col})`; ctx.fillText(`${t}:${evId(ev)}`,a[0]*T+3,a[1]*T+3); }
  ctx.restore(); ctx.textBaseline='alphabetic';
}
/* ---------- 持ち物 ---------- */
function openItems(){
  const sheet=$('items-sheet'), list=$('items-list'); if(!sheet||!list) return;
  const ids=Object.keys(save.items||{}).filter(k=>save.items[k]>0);
  const defs=CH.items||{};
  list.innerHTML=ids.length?ids.map(id=>{ const d=defs[id]||{}; const n=save.items[id];
    return `<div class="item-row">${d.icon?`<img src="${esc(d.icon)}" alt="">`:'<i class="item-dot"></i>'}<div><b>${esc(d.name||id)}${n>1?` <small>×${n}</small>`:''}</b>${d.desc?`<p>${esc(d.desc)}</p>`:''}</div></div>`; }).join('')
    :'<p class="items-empty">持ち物はありません</p>';
  menuSheet.hidden=true; partySheet.hidden=true; sheet.hidden=false;
}

/* ---------- drawing (world座標で描く) ---------- */
function drawGround(){
  const [mw,mh]=M.size, hz=M.horizonY, v=view();
  const x0=Math.max(0,v.x-2), x1=Math.min(mw,v.x+v.w+2), y0=Math.max(0,v.y-2), y1=Math.min(mh,v.y+v.h+2);
  if(y0<hz){ ctx.fillStyle='#fbfbfd'; ctx.fillRect(x0,y0,x1-x0,Math.min(hz,y1)-y0); }
  const fy=Math.max(y0,hz-60);
  if(fy<y1){
    if(!floorPattern&&ready(floorImg)){ const t=scaled('floor:'+floorImg.src,floorImg,floorImg.naturalWidth,floorImg.naturalHeight);
      floorPattern=ctx.createPattern(t,'repeat'); if(floorPattern.setTransform) floorPattern.setTransform(new DOMMatrix([floorImg.naturalWidth/t.width,0,0,floorImg.naturalHeight/t.height,0,0])); }
    ctx.fillStyle=floorPattern||'#ebe8ee'; ctx.fillRect(x0,fy,x1-x0,y1-fy);
  }
  if(ready(horizonImg)&&y0<hz+300){ const hw=horizonImg.naturalWidth, hh=horizonImg.naturalHeight, c=scaled('hz:'+horizonImg.src,horizonImg,hw,hh);
    for(let x=0;x<mw;x+=hw) if(x+hw>x0&&x<x1) ctx.drawImage(c,x,hz-330,hw,hh); }
  if(M.castle&&ready(castleImg)&&y0<hz+60){ // 遠景はカメラの動きの40%で追従 → 奥行き
    const w=M.castle.w, h=Math.round(w*castleImg.naturalHeight/castleImg.naturalWidth), par=.4;
    const x=M.castle.x-w/2+cam.x*par, y=hz-h+40+cam.y*par*.25, c=scaled('castle:'+castleImg.src,castleImg,w,h);
    ctx.globalAlpha=.92; ctx.drawImage(c,x,y,w,h); ctx.globalAlpha=1;
  }
}
function drawSigil(x,y,R,alpha){
  ctx.save(); ctx.translate(x,y); ctx.scale(1,.62); ctx.globalAlpha=alpha;
  const star=(rad,inner,rot)=>{ ctx.beginPath(); for(let i=0;i<8;i++){ const a=rot+i*Math.PI/4, rr=i%2?rad*inner:rad; ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr); } ctx.closePath(); };
  ctx.lineWidth=1.8; ctx.strokeStyle='rgba(150,146,178,.75)'; ctx.fillStyle='rgba(255,255,255,.28)';
  star(R*.62,.32,Math.PI/4); ctx.fill(); ctx.stroke(); star(R,.2,0); ctx.fill(); ctx.stroke();
  ctx.restore();
}
// build2294: 部品を暗くした版（形はそのまま・色だけ沈める）。iOSでも使えるよう ctx.filter は使わず、重ね塗りで作って覚えておく
const dimCache=new WeakMap();
function dimCanvas(c){
  let d=dimCache.get(c); if(d) return d;
  d=document.createElement('canvas'); d.width=c.width; d.height=c.height;
  const x=d.getContext('2d'); x.drawImage(c,0,0);
  x.globalCompositeOperation='source-atop'; x.fillStyle='rgba(28,30,52,.62)'; x.fillRect(0,0,d.width,d.height);
  dimCache.set(c,d); return d;
}
function drawObjShadow(o){
  const g=geom(o.type,o.flip), [dx,dy,rx,ry]=g.shadow;
  ctx.drawImage(shadowSprite(rx,ry,.16),o.x+dx-rx,o.y+dy-ry,rx*2,ry*2);
}
function drawShadow(x,y,rx,ry,a){ ctx.fillStyle=`rgba(40,38,58,${a})`; ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,7); ctx.fill(); }
function drawSprite(img,x,y,spec,flip,bounce){
  const size=spec.size, top=y-size*spec.foot+bounce, c=scaled(img.src,img,size,size,flip);
  if(c) ctx.drawImage(c,x-size/2,top,size,size);
}
/* build2256: キャラの向き・歩きの画像。sprite が images/chara_05_down_idle.webp なら、
   images/chara_05_<down|up|left|right>_<idle|walk1|walk2>.webp を探して使う。
   無い画像は自動で代わりを使う：右向き→左向きを反転／歩き→その向きの立ち＋上下の揺れ／向き→正面 */
const frameBases=new WeakMap();
function npcFrameImg(n,dir,anim){
  let base=frameBases.get(n);
  // build2280: frames:false のキャラは向き・歩きの画像を探さない（正面1枚だけ。無い画像を読みに行かない）
  if(base===undefined){ const m=n.frames===false?null:/^(.*_)(down|up|left|right)_(idle|walk1|walk2)\.webp$/.exec(n.sprite||''); base=m?m[1]:null; frameBases.set(n,base); }
  const front=()=>({img:npcImg(n.sprite),flip:!!n.flip});
  if(!base) return front();
  const get=(d,a)=>{ const im=npcImg(base+d+'_'+a+'.webp'); return ready(im)?im:null; };
  let im=get(dir,anim), flip=false;
  if(!im&&dir==='right'){ im=get('left',anim); flip=!!im; }
  if(!im&&anim!=='idle'){ im=get(dir,'idle'); if(!im&&dir==='right'){ im=get('left','idle'); flip=!!im; } }
  if(!im) return front();
  if(dir==='down'&&n.flip) flip=!flip;
  return {img:im,flip};
}
function drawNpc(n){
  const r=rtOf(n), x=r.x, y=r.y;
  if(n.sprite){ const moving=!!(r.step||r.path), frame=moving?WALK_SEQUENCE[r.anim]:'idle', f=npcFrameImg(n,r.dir,frame);
    drawShadow(x,y+2,44,12,.22); if(ready(f.img)) drawSprite(f.img,x,y,SPRITE.npc,f.flip,moving&&frame!=='idle'?STEP_BOUNCE:0); return; }
  const p=.6+.3*Math.sin(clock*3), cy=y-60; const grd=ctx.createRadialGradient(x,cy,0,x,cy,46); grd.addColorStop(0,`rgba(235,240,255,${p})`); grd.addColorStop(1,'rgba(200,210,255,0)'); ctx.fillStyle=grd; ctx.beginPath(); ctx.arc(x,cy,46,0,7); ctx.fill();
}
function drawPlayer(){
  const frame=player.move?WALK_SEQUENCE[player.animStepIndex]:'idle';
  let img=assets[player.dir+'_'+frame], flip=false;
  if(!ready(img)&&player.dir==='right'){ img=assets['left_'+frame]; flip=true; }
  if(!ready(img)){ img=assets[player.dir+'_idle']; flip=false; }
  drawShadow(player.x,player.y+2,46,13,.24);
  if(ready(img)) drawSprite(img,player.x,player.y,SPRITE.player,flip,player.move&&frame!=='idle'?STEP_BOUNCE:0);
}
const gateCenter=g=>{ const og=geom(g.obj.type,g.obj.flip); return {x:g.obj.x+og.gate[0], y:g.obj.y+og.gate[1]-70}; };
const gateLabel=g=>g.obj.gateLabel||(g.target+'への門');
function drawGateGlow(g){ // 門の光：遠くからでも分かるよう、光の柱と舞い上がる粒を出す
  const {x,y}=gateCenter(g), pulse=(.6+.25*Math.sin(clock*2.2))*(gateLocked(g)?.35:1); // 通れない間は弱く光る
  ctx.save(); ctx.globalCompositeOperation='lighter';
  const beam=ctx.createLinearGradient(0,y-520,0,y+60); beam.addColorStop(0,'rgba(255,244,210,0)'); beam.addColorStop(.75,`rgba(255,244,210,${.30*pulse})`); beam.addColorStop(1,'rgba(255,244,210,0)');
  ctx.fillStyle=beam; ctx.fillRect(x-34,y-520,68,580);
  const grd=ctx.createRadialGradient(x,y,0,x,y,110); grd.addColorStop(0,`rgba(255,246,214,${.62*pulse})`); grd.addColorStop(1,'rgba(255,240,200,0)');
  ctx.fillStyle=grd; ctx.beginPath(); ctx.ellipse(x,y,70,110,0,0,7); ctx.fill();
  for(let i=0;i<10;i++){ const t=(clock*.35+i/10)%1, px=x+Math.sin(i*2.3+clock)*40, py=y+40-t*380, r=3+(i%3);
    ctx.fillStyle=`rgba(255,240,200,${.7*(1-t)})`; ctx.beginPath(); ctx.arc(px,py,r,0,7); ctx.fill(); }
  ctx.restore();
}
function drawGateLabels(){ // 門の名前（近くにいる時）
  if(!overlay.hidden||!dialog.hidden||novel.active) return;
  for(const g of gates){ const d=Math.abs(g.tx-player.tx)+Math.abs(g.ty-player.ty); if(d>14||d<=3) continue;
    const {x,y}=gateCenter(g), t='✦ '+gateLabel(g); ctx.font='700 34px "Noto Serif JP","Yu Mincho",serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    const w=ctx.measureText(t).width+40, ly=y+175; ctx.globalAlpha=Math.min(1,(15-d)/4);
    ctx.fillStyle='rgba(30,40,64,.85)'; ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(x-w/2,ly-25,w,50,14); else ctx.rect(x-w/2,ly-25,w,50); ctx.fill();
    ctx.strokeStyle='rgba(242,223,182,.9)'; ctx.lineWidth=2; ctx.stroke(); ctx.fillStyle='#fff1cf'; ctx.fillText(t,x,ly+1); ctx.globalAlpha=1; ctx.textBaseline='alphabetic'; }
}
// 今の目的の場所（ワールド座標）。別マップにいる相手なら、そのマップへの門を指す
function questTarget(){
  const q=questNow(); if(!q||q.type==='end') return null;
  const gateTo=map=>gates.find(g=>g.target===map);
  if(q.type!=='talk'&&q.type!=='gate'){ // build2256: flag / item / event / battle / cond の目的
    if(q.map&&q.map!==mapName){ const g=gateTo(q.map); return g?{ ...gateCenter(g), label:gateLabel(g) }:null; }
    if(q.npc){ const n=npcList().find(n=>n.id===q.npc); if(n){ const p=npcPos(n); return { x:p.x, y:p.y-120, label:n.name, npc:n }; } }
    const ev=q.event&&evList().find(e=>evId(e)===q.event), at=q.at||(ev&&ev.at);
    if(at){ const sz=(ev&&ev.size)||[1,1]; return { x:tileCenter(at[0]+(sz[0]-1)/2), y:tileCenter(at[1]+(sz[1]-1)/2)-40, label:q.label||q.text }; }
    return null;
  }
  if(q.type==='talk'){
    if(q.map===mapName){ const n=npcList().find(n=>n.id===q.npc); if(!n) return null; const t=npcTile(n);
      return { x:tileCenter(t.x), y:tileCenter(t.y)-120, label:n.name, npc:n }; }
    const g=gateTo(q.map); return g?{ ...gateCenter(g), label:gateLabel(g) }:null;
  }
  if(q.type==='gate'){ const g=q.map===mapName?gateTo(q.to):gateTo(q.map); return g?{ ...gateCenter(g), label:gateLabel(g) }:null; }
  return null;
}
function drawQuestMark(){ // 目的のキャラの頭上に浮かぶ★
  if(!overlay.hidden||!dialog.hidden||novel.active||enc.phase) return;
  const t=questTarget(); if(!t) return;
  let x, y;
  if(t.npc){ const p=npcPos(t.npc); x=p.x; y=p.y-SPRITE.npc.size*.86-(nearby()===t.npc?92:50)+Math.sin(clock*3)*6; }
  else if(t.label&&!gates.some(g=>{ const c=gateCenter(g); return c.x===t.x&&c.y===t.y; })){ x=t.x; y=t.y-30+Math.sin(clock*3)*6; } // 場所の目的
  else return;
  ctx.save(); ctx.translate(x,y);
  const glow=ctx.createRadialGradient(0,0,0,0,0,40); glow.addColorStop(0,'rgba(255,236,180,.75)'); glow.addColorStop(1,'rgba(255,236,180,0)');
  ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(0,0,40,0,7); ctx.fill();
  ctx.beginPath(); for(let i=0;i<8;i++){ const a=-Math.PI/2+i*Math.PI/4, r=i%2?7:24; ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r); } ctx.closePath();
  ctx.fillStyle='#f3d98f'; ctx.strokeStyle='#8a6a30'; ctx.lineWidth=2.5; ctx.fill(); ctx.stroke(); ctx.restore();
}
function drawGateArrows(){ // 目的の場所が画面の外にある時、画面の端に方向と名前を出す（スクリーン座標で描く）
  if(!enabled||!overlay.hidden||!dialog.hidden||novel.active) return;
  const u=shell.clientWidth/VIEW_W, top=u*344+56, bottom=H-u*380-30, left=46, right=W-46;
  const tg=questTarget(); if(!tg) return;
  for(const c of [tg]){ const sx=(c.x-cam.x)*cam.s, sy=(c.y-cam.y)*cam.s;
    if(sx>left&&sx<right&&sy>top&&sy<bottom) continue;
    const cx=W/2, cy=(top+bottom)/2, dx=sx-cx, dy=sy-cy;
    const k=Math.min(dx>0?(right-cx)/dx:dx<0?(left-cx)/dx:1e9, dy>0?(bottom-cy)/dy:dy<0?(top-cy)/dy:1e9);
    const ax=cx+dx*k, ay=cy+dy*k, ang=Math.atan2(dy,dx), bob=Math.sin(clock*4)*3;
    ctx.save(); ctx.translate(ax+Math.cos(ang)*bob,ay+Math.sin(ang)*bob);
    ctx.fillStyle='rgba(30,40,64,.88)'; ctx.strokeStyle='rgba(242,223,182,.95)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.arc(0,0,20,0,7); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.rotate(ang); ctx.fillStyle='#f2dfb6'; ctx.beginPath(); ctx.moveTo(11,0); ctx.lineTo(-5,-8); ctx.lineTo(-2,0); ctx.lineTo(-5,8); ctx.closePath(); ctx.fill(); ctx.restore();
    const t=c.label; ctx.font='700 13px "Noto Serif JP","Yu Mincho",serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    const tw=ctx.measureText(t).width+16, ty=ay<cy?32:-32; let tx=0; if(ax-tw/2<6) tx=6-(ax-tw/2); if(ax+tw/2>W-6) tx=(W-6)-(ax+tw/2);
    ctx.fillStyle='rgba(30,40,64,.88)'; ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(tx-tw/2,ty-11,tw,22,8); else ctx.rect(tx-tw/2,ty-11,tw,22); ctx.fill();
    ctx.fillStyle='#fff1cf'; ctx.fillText(t,tx,ty+1); ctx.restore(); ctx.textBaseline='alphabetic';
  }
}
function drawTapMark(){
  if(!tapMark) return; const age=clock-tapMark.t; if(age>.6){ tapMark=null; return; }
  ctx.strokeStyle=`rgba(168,135,63,${.8*(1-age/.6)})`; ctx.lineWidth=2; ctx.beginPath(); ctx.ellipse(tileCenter(tapMark.x),tileCenter(tapMark.y),16+age*30,6+age*11,0,0,7); ctx.stroke();
}
// 近く（8マス以内）のキャラの頭上に名前を出す。遠いほど薄く
function drawNpcNames(){
  if(!overlay.hidden||!dialog.hidden||novel.active||cutscene) return;
  ctx.font='700 34px "Noto Serif JP","Yu Mincho",serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  for(const n of npcList()){ if(!n.sprite) continue;
    const t=npcTile(n), d=Math.abs(t.x-player.tx)+Math.abs(t.y-player.ty); if(d>8) continue;
    const p=npcPos(n), x=p.x, y=p.y-SPRITE.npc.size*.86-(nearby()===n?44:0), w=ctx.measureText(n.name).width+36;
    ctx.globalAlpha=Math.min(1,(9-d)/3);
    ctx.fillStyle='rgba(30,40,64,.82)'; ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(x-w/2,y-24,w,48,14); else ctx.rect(x-w/2,y-24,w,48); ctx.fill();
    ctx.strokeStyle='rgba(235,217,181,.7)'; ctx.lineWidth=1.5; ctx.stroke();
    ctx.fillStyle='#fff4dc'; ctx.fillText(n.name,x,y+1);
  }
  ctx.globalAlpha=1; ctx.textBaseline='alphabetic';
}
function drawNpcMark(){
  const n=nearby(); if(!n||!overlay.hidden||!dialog.hidden||novel.active||cutscene) return;
  const top=n.sprite?SPRITE.npc.size*.86:110;
  const p=npcPos(n), x=p.x, y=p.y-top+Math.sin(clock*4)*3;
  ctx.font='700 40px Georgia,serif'; ctx.textAlign='center'; ctx.lineWidth=4; ctx.strokeStyle='rgba(255,250,236,.9)'; ctx.strokeText('!',x,y); ctx.fillStyle='#a8873f'; ctx.fillText('!',x,y);
}
function render(){
  renderFx();
  if(enc.phase==='battle'||enc.phase==='title') return; // 暗転中・戦闘中はフィールドを描かない（軽く）
  screenTransform(); ctx.fillStyle='#ebe8ee'; ctx.fillRect(0,0,W,H);
  worldTransform();
  drawGround();
  for(const [x,y,r] of (M.sigils||[])) if(inView(x-r,y-r,r*2,r*2)) drawSigil(x,y,r,.85);
  // build2268: show（条件）のある部品は、条件を満たす時だけ描く（拾ったプレゼントを消す等）
  const visObjs=M.objects.filter(o=>{ if(o.show&&!cond(o.show)) return false; const g=TYPES[o.type]&&geom(o.type,o.flip); return g&&inView(o.x+g.ox,o.y+g.oy,g.w,g.h); });
  // build2262: 地面の模様（decal:true の部品）は床と同じ扱いで、いつもキャラ・部品より下に描く
  for(const o of visObjs){ const g=geom(o.type,o.flip); if(!g.decal) continue; const parts=partCanvases(o.type,o.flip); if(parts) for(const p of parts) ctx.drawImage(p.c,o.x+g.ox,o.y+g.oy,g.w,g.h); }
  for(const o of visObjs) if(!geom(o.type,o.flip).decal) drawObjShadow(o);
  drawTapMark();
  // 奥→手前の順（足元のyでソート）に描く
  const items=[{y:player.y+.1,d:drawPlayer}];
  for(const n of npcList()){ const p=npcPos(n); if(inView(p.x-150,p.y-300,300,330)) items.push({y:p.y,d:()=>drawNpc(n)}); }
  for(const o of visObjs){ const parts=partCanvases(o.type,o.flip); if(!parts) continue; const g=geom(o.type,o.flip); if(g.decal) continue;
    const dimNow=!!(o.dim&&cond(o.dim)); // build2294: dim（条件）を満たす間は暗く描く（消えた街灯など）
    const tt=TYPES[o.type], dimAlt=dimNow&&parts.length===1&&tt.dimImage&&ready(tt.dimImage)?scaled(tt.dimImg,tt.dimImage,g.w,g.h,o.flip):null;
    for(const p of parts) items.push({y:o.y+p.base,d:()=>ctx.drawImage(dimAlt||(dimNow?dimCanvas(p.c):p.c),o.x+g.ox,o.y+g.oy,g.w,g.h)}); }
  for(const g of gates) items.push({y:g.obj.y+1,d:()=>drawGateGlow(g)});
  { const now=performance.now(); for(const o of drops) items.push({y:o.ty*T+40,d:()=>drawDrop(o,now)}); } // build2301
  items.sort((a,b)=>a.y-b.y); for(const it of items) it.d();
  drawNpcNames();
  drawQuestMark();
  drawGateLabels();
  drawNpcMark();
  drawSpotMarks();
  drawInteractHint(updateActionReady()); // build2297
  drawEmotes();
  if(enc.phase==='alert'||enc.phase==='flash') drawAlertBubble();
  if(debug){ drawDebug(); drawEventAreas(); }
  screenTransform();
  if(M.tint){ ctx.fillStyle=M.tint; ctx.fillRect(0,0,W,H); }
  drawGateArrows();
}

/* ---------- novel（単体起動時だけ使う簡易会話。本編から開いた時は本編のノベル画面） ---------- */
const novelRoot=$('rpg-novel'), novelName=$('rpg-novel-name'), novelText=$('rpg-novel-text'), novelScene=$('rpg-novel-scene');
const novel={active:false,external:false,index:0,typed:0,timer:0,ready:false,entries:[]};
const novelPortrait=$('rpg-novel-portrait');
function setPortrait(e){ const src=e.portrait||(CH.portraits||{})[e.speaker]||''; if(!novelPortrait) return;
  novelPortrait.hidden=!src; if(src&&novelPortrait.getAttribute('src')!==src) novelPortrait.src=src; novelPortrait.alt=e.speaker||''; }
function startLocalNovel(){ novel.active=true; novel.index=0; novelRoot.hidden=false; showNovelEntry(); }
function showNovelEntry(){ const e=novel.entries[novel.index]; if(!e){ endNovel(); return; } novelName.textContent=e.speaker; novelText.textContent=''; novel.typed=0; novel.timer=0; novel.ready=false; novelScene.textContent=`${CH_NO}-${M.stageNo||1}  ${M.place}`; setPortrait(e); $('rpg-novel-next').textContent='TAP TO CONTINUE'; }
function advanceNovel(){ if(!novel.active||novel.external) return; const e=novel.entries[novel.index]; if(!novel.ready){ novelText.textContent=e.text; novel.typed=Array.from(e.text).length; novel.ready=true; return; } novel.index++; if(novel.index>=novel.entries.length){ endNovel(); return; } showNovelEntry(); }
function endNovel(){ novel.active=false; novelRoot.hidden=true; updateAnimation(0,0,0); saveNow(); const cb=novel.onEnd; novel.onEnd=null; if(cb) cb(); }
function updateNovel(dt){ if(!novel.active||novel.external||novel.ready) return; novel.timer+=dt; const chars=Array.from(novel.entries[novel.index].text); while(novel.timer>=.032&&novel.typed<chars.length){ novel.timer-=.032; novel.typed++; } novelText.textContent=chars.slice(0,novel.typed).join(''); if(novel.typed>=chars.length) novel.ready=true; }
novelRoot.addEventListener('click',advanceNovel);

/* ---------- movement ---------- */
const keys=new Set();
window.addEventListener('keydown',e=>{
  if(e.target&&e.target.closest&&e.target.closest('.rpg-ask')) return; // build2273: 謎解きの入力中はゲームの操作に使わない
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  if(e.key==='Enter'||e.key===' ') interact();
  if(e.key==='g'||e.key==='G'){ setDebug(!debug); }
  if(debug) editorKey(e);
  if(e.key==='Escape'&&!novel.active&&!enc.phase){ if(overlay.hidden) openMenu(); else closeMenu(); dialog.hidden=true; }
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{ keys.clear(); joystick.x=joystick.y=0; route=null; setKnob(0,0); });
function inputDirection(){
  let vx=joystick.x, vy=joystick.y;
  if(keys.has('arrowleft')||keys.has('a')) vx-=1; if(keys.has('arrowright')||keys.has('d')) vx+=1;
  if(keys.has('arrowup')||keys.has('w')) vy-=1; if(keys.has('arrowdown')||keys.has('s')) vy+=1;
  if(holdAfterPortal){ if(Math.hypot(vx,vy)<=.25) holdAfterPortal=false; return null; }
  if(Math.hypot(vx,vy)>.25){ route=null; return Math.abs(vx)>Math.abs(vy)?{dx:Math.sign(vx),dy:0}:{dx:0,dy:Math.sign(vy)}; }
  if(route){ const nxt=route.path[0]; if(!nxt){ const cb=route.onArrive; route=null; if(cb) cb(); return null; } return {dx:nxt.x-player.tx,dy:nxt.y-player.ty}; }
  return null;
}
function beginTileStep(dir){
  const tx=player.tx+dir.dx, ty=player.ty+dir.dy;
  player.dir=dir.dx?(dir.dx>0?'right':'left'):(dir.dy>0?'down':'up');
  if(!walkableTile(tx,ty)){
    // build2259: スティック／キーでキャラに向かって歩いてぶつかったら、そのまま話しかける
    //  （話し終わったら、スティックを一度離すまで動かない＝続けて同じ人に話しかけない）
    const bump=!route&&npcAt(tx,ty);
    route=null;
    if(bump){ holdAfterPortal=true; talkToNpc(bump); }
    return false;
  }
  if(route) route.path.shift();
  tileMotion={fromX:player.x,fromY:player.y,toX:tileCenter(tx),toY:tileCenter(ty),tx,ty,elapsed:0,dx:dir.dx,dy:dir.dy}; return true;
}
function move(dt){
  if(player.script&&!novel.active&&!enc.phase){ scriptedPlayerStep(dt); return; }
  if(!enabled||!overlay.hidden||!dialog.hidden||novel.active||enc.phase||cutscene){ if(!tileMotion) updateAnimation(0,0,dt); return; }
  if(!tileMotion){ const dir=inputDirection(); if(!dir||!beginTileStep(dir)){ updateAnimation(0,0,dt); return; } }
  const m=tileMotion; m.elapsed=Math.min(TILE_DURATION,m.elapsed+dt); const t=m.elapsed/TILE_DURATION;
  player.x=m.fromX+(m.toX-m.fromX)*t; player.y=m.fromY+(m.toY-m.fromY)*t; updateAnimation(m.dx,m.dy,dt);
  if(t>=1){
    player.tx=m.tx; player.ty=m.ty; player.x=m.toX; player.y=m.toY; tileMotion=null;
    const g=gates.find(g=>g.tx===player.tx&&g.ty===player.ty); if(g&&!noclip){ portal(g); return; }
    saveNow();
    if(checkDrops()) return;
    if(checkStepEvents()) return;
    if(checkEncounter()) return;
    if(route&&!route.path.length){ const cb=route.onArrive; route=null; if(cb) cb(); }
    if(!route&&!inputDirection()) updateAnimation(0,0,0);
  }
}
/* =====================================================================
   ランダムエンカウント（マップの encounter）
   歩数で判定 → 「！」→ 白フラッシュ×2 → 縞ワイプで暗転 → 「〇〇が あらわれた！」
   → 本編のシューティング戦闘（bridge: startZeraphiaRPGEncounter）→ 戻ったら白/黒から復帰
   ===================================================================== */
const ENC_T={ alert:.6, flash:.6, wipe:.75, title:1.25, ret:.7, down:2.0 };
const enc={ phase:null, t:0, steps:0, info:null, shake:0, result:null, from:'#fff' };
const encEnabled=()=>!!(M&&M.encounter&&M.encounter.table&&M.encounter.table.length)&&cond(M.encounter.when)&&!(debug&&!/[?&]enc=1/.test(location.search));
function inSafeZone(){
  const r=(M.encounter&&M.encounter.safe)||0; if(!r) return false;
  const h=here();
  return npcList().some(n=>manhattan(h,npcTile(n))<=r)||gates.some(g=>manhattan(h,{x:g.tx,y:g.ty})<=r);
}
function checkEncounter(){ // 1歩進むごとに呼ぶ。遭遇したら true
  if(!encEnabled()||noclip||enc.phase) return false;
  const e=M.encounter; enc.steps++;
  if(enc.steps<(e.minSteps||0)||inSafeZone()) return false;
  if(Math.random()>=(e.rate||0)) return false;
  const total=e.table.reduce((a,t)=>a+(t.weight||1),0); let r=Math.random()*total, pick=e.table[0];
  for(const t of e.table){ r-=(t.weight||1); if(r<0){ pick=t; break; } }
  startEncounter(pick); return true;
}
function startEncounter(info){
  route=null; joystick.x=joystick.y=0; setKnob(0,0); keys.clear(); updateAnimation(0,0,0);
  enc.phase='alert'; enc.t=0; enc.info=info; enc.steps=0;
}
function parentEncounter(){ return parentFn('startZeraphiaRPGEncounter','startZeraphiaCh10Encounter'); }
function launchBattle(){
  enc.phase='battle'; enc.t=0;
  const start=parentEncounter(), info=enc.info;
  // res.outcome: 'win' 勝利 / 'escape' 逃走（PAUSEから退出・編成キャンセル） / 'lose' 全滅
  const done=res=>{ enc.result=res||{}; enc.from='#f7f4ee'; enc.steps=0; last=0;
    if(Array.isArray(enc.result.party)){ save.partyHp=enc.result.party; saveNow(); } // 次の段階（HP持ち越し）で使う
    enc.phase=enc.result.outcome==='lose'?'down':'return'; enc.t=0; };
  const partyScreen=info.partyScreen!==undefined?!!info.partyScreen:!!(M.encounter&&M.encounter.partyScreen);
  if(start&&start(info.stage,{partyScreen},done)) return;
  // 単体起動（本編なし）の時は戦闘を省略して戻る
  setTimeout(()=>done({outcome:'win',skipped:true}),900);
}
function updateEncounter(dt){
  if(!enc.phase) return;
  enc.t+=dt;
  if(enc.phase==='alert'){ enc.shake=enc.t<.35?6*(1-enc.t/.35):0; if(enc.t>=ENC_T.alert){ enc.phase='flash'; enc.t=0; enc.shake=0; } }
  else if(enc.phase==='flash'){ if(enc.t>=ENC_T.flash){ enc.phase='wipe'; enc.t=0; } }
  else if(enc.phase==='wipe'){ if(enc.t>=ENC_T.wipe) launchBattle(); } // 白に覆われたらそのままバトルイン
  else if(enc.phase==='title'){ if(enc.t>=ENC_T.title) launchBattle(); }
  else if(enc.phase==='down'){ if(enc.t>=ENC_T.down){ // 全滅：光の門の前で目を覚ます（イベントの戦闘は、lose:'respawn' の時だけ）
    const scripted=enc.info&&enc.info.scripted;
    if(!scripted||enc.info.lose==='respawn'){ const rs=CH.respawn||{}; loadMap(MAPS[rs.map]?rs.map:START_MAP, rs.from||null); player.dir='up'; }
    updateAnimation(0,0,0); saveNow(); cam.ready=false;
    enc.phase='return'; enc.t=0;
  } }
  else if(enc.phase==='return'){ if(enc.t>=ENC_T.ret){
    const r=enc.result||{}, scripted=enc.info&&enc.info.scripted, loseMode=enc.info&&enc.info.lose; enc.phase=null; enc.info=null;
    let msg=(r.skipped?'（単体起動のため戦闘は省略しました）':r.outcome==='win'?'':r.outcome==='lose'?((CH.respawn&&CH.respawn.message)||'気がつくと、見覚えのある場所にいた……'):'うまく逃げきれた……');
    if(scripted&&r.outcome!=='win'&&!r.skipped&&loseMode!=='respawn') msg=r.outcome==='lose'?'態勢を立て直して、もう一度挑もう':'戦いを避けた……';
    if(msg) pop(msg,2400);
    const cb=enc.onDone; enc.onDone=null; if(cb) cb(r);
    // build2301: ランダムエンカウントに勝ったら、マップの encounter.onWin（落とし物など）を実行
    if(!scripted&&r.outcome==='win'&&M&&M.encounter&&Array.isArray(M.encounter.onWin)&&M.encounter.onWin.length) runScript(M.encounter.onWin,{key:'encounter_win'});
  } }
}
function drawAlertBubble(){ // エリの頭上の「！」（ポケモン風）
  const pop=Math.min(1,enc.t/.12), x=player.x, y=player.y-SPRITE.player.size*.86-30-(1-pop)*20;
  ctx.save(); ctx.translate(x,y); ctx.scale(pop,pop);
  ctx.fillStyle='#fff'; ctx.strokeStyle='#2a2f45'; ctx.lineWidth=4;
  ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(-30,-40,60,64,14); else ctx.rect(-30,-40,60,64); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8,22); ctx.lineTo(0,38); ctx.lineTo(8,22); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#fff'; ctx.fillRect(-7,18,14,7);
  ctx.fillStyle='#c8323c'; ctx.font='900 48px Georgia,serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('!',0,-6);
  ctx.restore(); ctx.textBaseline='alphabetic';
}
let fxDirty=false;
function renderFx(){ // UIより上のキャンバスに演出を描く
  if(!enc.phase&&fade.a<=0){ if(fxDirty){ fctx.setTransform(1,0,0,1,0,0); fctx.clearRect(0,0,fx.width,fx.height); fxDirty=false; } return; }
  const main=ctx; ctx=fctx; ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
  if(enc.phase) drawEncounterOverlay();
  if(fade.a>0){ ctx.globalAlpha=fade.a; ctx.fillStyle=fade.color; ctx.fillRect(0,0,W,H); ctx.globalAlpha=1; } // build2256: イベントの暗転
  ctx=main; fxDirty=true;
}
function drawEncounterOverlay(){ // スクリーン座標
  const p=enc.phase, t=enc.t, dark='#f7f4ee'; // ZERAPHIAらしく白で包む（戦闘画面の紙色に合わせる）
  if(p==='flash'){ // 白フラッシュ2回
    const k=(t/ENC_T.flash)*2, f=k%1, a=f<.5?f*2:(1-f)*2; ctx.fillStyle=`rgba(255,255,255,${Math.min(1,a*1.1)})`; ctx.fillRect(0,0,W,H);
  } else if(p==='wipe'){ // 横縞が左右交互に伸びて暗転
    const n=12, bh=Math.ceil(H/n); ctx.fillStyle=dark;
    for(let i=0;i<n;i++){ const d=i*.03, q=Math.max(0,Math.min(1,(t-d)/(ENC_T.wipe-.36))), e=1-Math.pow(1-q,3), w=W*e;
      if(i%2) ctx.fillRect(W-w,i*bh,w,bh+1); else ctx.fillRect(0,i*bh,w,bh+1); }
  } else if(p==='title'||p==='battle'){ // 戦闘中は白で覆ったまま
    ctx.fillStyle=dark; ctx.fillRect(0,0,W,H);
    if(false){
      const msg=`${enc.info.name}が あらわれた！`, chars=Array.from(msg), shown=chars.slice(0,Math.floor(Math.max(0,t-.1)/.045)).join('');
      const bw=Math.min(W-28,400), bh=76, bx=(W-bw)/2, by=H*.5-bh/2;
      let fs=20; ctx.font=`700 ${fs}px "Noto Serif JP","Yu Mincho",serif`; const full=ctx.measureText(msg).width; if(full>bw-48) fs=Math.max(12,Math.floor(fs*(bw-48)/full));
      ctx.globalAlpha=Math.min(1,t/.15);
      ctx.fillStyle='rgba(12,14,24,.95)'; ctx.fillRect(bx,by,bw,bh);
      ctx.strokeStyle='#f3ead6'; ctx.lineWidth=3; ctx.strokeRect(bx+4,by+4,bw-8,bh-8);
      ctx.fillStyle='#fff6e4'; ctx.font=`700 ${fs}px "Noto Serif JP","Yu Mincho",serif`; ctx.textAlign='left'; ctx.textBaseline='middle';
      ctx.fillText(shown,bx+24,by+bh/2+1); ctx.globalAlpha=1; ctx.textBaseline='alphabetic';
    }
  } else if(p==='down'){ // 全滅：白の中で一言
    ctx.fillStyle=dark; ctx.fillRect(0,0,W,H);
    const a=Math.min(1,Math.max(0,(t-.25)/.4))*Math.min(1,Math.max(0,(ENC_T.down-t)/.35));
    ctx.globalAlpha=a; ctx.fillStyle='#6b5a43'; ctx.font='700 18px "Noto Serif JP","Yu Mincho",serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('目の前が 真っ白に なった……',W/2,H*.48); ctx.globalAlpha=1; ctx.textBaseline='alphabetic';
  } else if(p==='return'){ // 戦闘から戻る：暗転から開ける
    const a=1-Math.min(1,t/ENC_T.ret); ctx.globalAlpha=a; ctx.fillStyle=enc.from; ctx.fillRect(0,0,W,H); ctx.globalAlpha=1;
  }
}
function loop(ts){ const raw=Math.max(0,(ts-last)/1000||0), dt=Math.min(.05,raw); last=ts;
  // 自動画質調整：重い状態（平均24ms超＝約40fps未満）が続いたら描画解像度を1段下げる
  if(raw>0&&raw<.5&&!novel.active&&document.visibilityState==='visible'){ perfAcc+=raw; if(++perfN>=90){ const avg=perfAcc/perfN; perfAcc=0; perfN=0;
    if(avg>.024&&dprCap>1){ dprCap=[1.5,1.25,1].find(v=>v<dprCap-.01)||1; resize(); } } } clock+=dt; updateEncounter(dt); updateAreaTitle(); updateNpcs(dt); updateFade(dt); updateShake(); tryAutoEvents(); move(dt); updateNovel(dt); updateCamera(dt); render(); if(toastUntil&&ts>toastUntil){ $('toast').classList.remove('show'); toastUntil=0; } requestAnimationFrame(loop); }
requestAnimationFrame(loop);

/* stick */
const stick=$('stick'), knob=$('stick-knob'); let stickPid=null;
function setKnob(nx,ny){ const r=stick.clientWidth*.2; knob.style.transform=`translate(calc(-50% + ${nx*r}px), calc(-50% + ${ny*r}px))`; }
function setStick(e){ const b=stick.getBoundingClientRect(), cx=b.left+b.width/2, cy=b.top+b.height/2; const dx=e.clientX-cx, dy=e.clientY-cy, r=b.width*.2, len=Math.hypot(dx,dy)||1, k=Math.min(1,len/r); joystick.x=dx/len*k; joystick.y=dy/len*k; setKnob(joystick.x,joystick.y); }
function resetStick(){ stickPid=null; joystick.x=joystick.y=0; setKnob(0,0); }
stick.addEventListener('pointerdown',e=>{ e.preventDefault(); stickPid=e.pointerId; stick.setPointerCapture(e.pointerId); setStick(e); });
stick.addEventListener('pointermove',e=>{ if(e.pointerId===stickPid) setStick(e); });
stick.addEventListener('pointerup',resetStick); stick.addEventListener('pointercancel',resetStick);

/* tap to move */
function tapMove(w){
  if(!enabled||!overlay.hidden||!dialog.hidden||novel.active||enc.phase) return;
  const tx=tileIndex(w.x), ty=tileIndex(w.y);
  const hit=npcList().find(n=>{ const t=npcTile(n); return tx===t.x&&ty<=t.y&&ty>=t.y-3; });
  if(hit){
    const t=npcTile(hit);
    if(!tileMotion&&manhattan(here(),t)===1){ talkToNpc(hit); return; }
    const path=bfs(player.tx,player.ty,(x,y)=>manhattan({x,y},t)===1);
    if(path){ route={path,onArrive:()=>talkToNpc(hit)}; const l=path[path.length-1]; tapMark={x:l.x,y:l.y,t:clock}; } return;
  }
  let goal={x:tx,y:ty};
  const gateHit=gates.find(g=>Math.abs(g.tx-tx)<=1&&ty<=g.ty&&ty>=g.ty-4); if(gateHit) goal={x:gateHit.tx,y:gateHit.ty};
  else if(!walkableTile(tx,ty)){ let best=null; for(let yy=ty-2;yy<=ty+2;yy++) for(let xx=tx-2;xx<=tx+2;xx++){ if(!walkableTile(xx,yy)) continue; const d=Math.hypot(xx-tx,yy-ty); if(!best||d<best.d) best={x:xx,y:yy,d}; } if(!best) return; goal=best; }
  if(goal.x===player.tx&&goal.y===player.ty) return;
  const path=bfs(player.tx,player.ty,(x,y)=>x===goal.x&&y===goal.y);
  if(path){ route={path,onArrive:null}; tapMark={x:goal.x,y:goal.y,t:clock}; }
}

/* =====================================================================
   配置エディタ（?debug=1 または G キー）
   ドラッグ=部品移動 / 空きマスをタップ=通行切替 / F=反転 / Delete=削除
   1〜4=部品追加 / N=すり抜け / パネルの「配置をコピー」で chapters/chNN.js 用に書き出し
   ===================================================================== */
let selected=null, drag=null, panel=null;
const SNAP=25, snap=v=>Math.round(v/SNAP)*SNAP;
const typeKeys=Object.keys(TYPES);
function persistEdit(){ editState[mapName]={objects:M.objects,npcs:allNpcs(),blocks:M.blocks||[],opens:M.opens||[]}; try{ localStorage.setItem(EDIT_KEY,JSON.stringify(editState)); }catch(_){} }
function editableMap(){ if(M===MAPS[mapName]) M={...M,objects:M.objects.map(o=>({...o})),npcs:allNpcs().map(n=>({...n})),blocks:(M.blocks||[]).slice(),opens:(M.opens||[]).slice()}; }
function exportText(){
  const o=M.objects.map(o=>{ const a=[`type: '${o.type}'`,`x: ${o.x}`,`y: ${o.y}`]; if(o.flip) a.push('flip: true'); if(o.gate) a.push(`gate: '${o.gate}'`); if(o.gateLabel) a.push(`gateLabel: '${o.gateLabel}'`); return `      { ${a.join(', ')} },`; }).join('\n');
  const q=v=>JSON.stringify(v).replace(/"([a-zA-Z]+)":/g,'$1: ');
  // build2256: talks / do / when など、配置以外の項目もそのまま書き出す
  const n=allNpcs().map(n=>{ const {id,name,x,y,...rest}=n; let t=`      { id: '${id}', name: '${name}', x: ${x}, y: ${y}`;
    for(const [k,v] of Object.entries(rest)) t+=`,\n        ${k}: ${q(v)}`; return t+' },'; }).join('\n');
  return `    // ---- '${mapName}' ----\n    npcs: [\n${n}\n    ],\n    objects: [\n${o}\n    ],\n    blocks: ${JSON.stringify(M.blocks||[])},\n    opens: ${JSON.stringify(M.opens||[])},`;
}
function copyLayout(){ const t=exportText(); console.log(t); const done=()=>pop(`配置をコピーしました → chapters/ch${String(CH_NO).padStart(2,'0')}.js の npcs/objects/blocks/opens に貼り付け`,2600);
  try{ if(navigator.clipboard){ navigator.clipboard.writeText(t).then(done,()=>{ prompt('コピーしてください',t); }); return; } }catch(_){} prompt('コピーしてください',t); }
function hitNpc(w){ return allNpcs().find(n=>{ const x=tileCenter(tileIndex(n.x)), y=tileCenter(tileIndex(n.y)); return Math.abs(w.x-x)<55&&w.y<y+20&&w.y>y-220; }); }
function hitObject(w){
  let best=null; for(const o of M.objects){ const g=geom(o.type,o.flip); if(!g) continue;
    if(w.x>=o.x+g.ox&&w.x<=o.x+g.ox+g.w&&w.y>=o.y+g.oy&&w.y<=o.y+g.oy+g.h){ if(!best||o.y>best.y) best=o; } }
  return best;
}
function addObject(type){ editableMap(); const o={type,x:snap(player.x),y:snap(player.y-150)}; M.objects.push(o); selected=o; buildGrid(); persistEdit(); pop(`${TYPES[type].label} を追加`); }
function editorKey(e){
  const k=e.key.toLowerCase();
  if(k==='n'){ noclip=!noclip; pop(noclip?'すり抜け ON':'すり抜け OFF'); }
  if(/^[1-9]$/.test(k)&&typeKeys[+k-1]) addObject(typeKeys[+k-1]);
  if(!selected) return;
  if(k==='f'){ editableMap(); const o=M.objects.find(o=>o.x===selected.x&&o.y===selected.y&&o.type===selected.type)||selected; o.flip=!o.flip; selected=o; buildGrid(); persistEdit(); }
  if(k==='delete'||k==='backspace'){ editableMap(); M.objects=M.objects.filter(o=>!(o.x===selected.x&&o.y===selected.y&&o.type===selected.type)); selected=null; buildGrid(); persistEdit(); }
}
function setDebug(on){
  debug=on; selected=null; if(!on) noclip=false;
  if(on&&!panel){
    panel=document.createElement('div'); panel.id='editor-panel';
    panel.innerHTML=`<b>配置エディタ <button data-act="fold" class="fold">たたむ</button></b><span>ドラッグ:部品・キャラ移動 / 空きマスをタップ:通行切替<br>F:反転 Del:削除 1-${typeKeys.length}:追加 N:すり抜け</span>
      <div class="row">${typeKeys.map((k,i)=>`<button data-add="${k}">${i+1} ${TYPES[k].label}</button>`).join('')}</div>
      <div class="row"><button data-act="flip">反転</button><button data-act="del">削除</button><button data-act="noclip">すり抜け</button><button data-act="copy">配置をコピー</button><button data-act="reset">編集を破棄</button></div>`;
    panel.addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; e.stopPropagation();
      if(b.dataset.add) addObject(b.dataset.add);
      const a=b.dataset.act; if(a==='fold'){ panel.classList.toggle('folded'); b.textContent=panel.classList.contains('folded')?'ひらく':'たたむ'; return; } if(a==='flip') editorKey({key:'f'}); if(a==='del') editorKey({key:'Delete'}); if(a==='noclip') editorKey({key:'n'}); if(a==='copy') copyLayout();
      if(a==='reset'&&confirm('このマップの編集内容を破棄して 章データ の状態に戻しますか？')){ delete editState[mapName]; try{ localStorage.setItem(EDIT_KEY,JSON.stringify(editState)); }catch(_){} loadMap(mapName); }
    });
    shell.appendChild(panel);
  }
  if(panel) panel.hidden=!on;
  if(on){ M=mapData(mapName); buildGrid(); }
  pop(on?'配置エディタ ON':'配置エディタ OFF');
}
function drawDebug(){
  const [mw,mh]=M.size; ctx.save(); ctx.lineWidth=1/cam.s;
  for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++){ const c=cell(x,y);
    if(c==='#'){ ctx.fillStyle=baseGrid[y][x]==='#'?'rgba(220,40,40,.26)':'rgba(255,90,0,.40)'; ctx.fillRect(x*T,y*T,T,T); }
    else if(baseGrid[y][x]==='#'){ ctx.fillStyle='rgba(40,160,255,.28)'; ctx.fillRect(x*T,y*T,T,T); }
    if(c==='G'){ ctx.fillStyle='rgba(240,200,40,.5)'; ctx.fillRect(x*T,y*T,T,T); } }
  ctx.strokeStyle='rgba(30,30,60,.18)'; ctx.beginPath(); for(let x=0;x<=mw;x+=T){ ctx.moveTo(x,0); ctx.lineTo(x,mh); } for(let y=0;y<=mh;y+=T){ ctx.moveTo(0,y); ctx.lineTo(mw,y); } ctx.stroke();
  for(const o of M.objects){ const g=geom(o.type,o.flip); if(!g) continue; const sel=selected&&o.x===selected.x&&o.y===selected.y&&o.type===selected.type;
    ctx.strokeStyle=sel?'rgba(255,170,0,.95)':'rgba(0,150,255,.55)'; ctx.lineWidth=(sel?3:1.5)/cam.s; ctx.strokeRect(o.x+g.ox,o.y+g.oy,g.w,g.h);
    ctx.fillStyle=sel?'#ffaa00':'#0096ff'; ctx.beginPath(); ctx.arc(o.x,o.y,6/cam.s+3,0,7); ctx.fill();
    ctx.setLineDash([8,6]); for(const p of g.parts){ ctx.beginPath(); ctx.moveTo(o.x+p.rect[0],o.y+p.base); ctx.lineTo(o.x+p.rect[0]+p.rect[2],o.y+p.base); ctx.stroke(); } ctx.setLineDash([]); }
  ctx.restore();
}
canvas.addEventListener('pointerdown',e=>{
  if(!debug) return; const r=canvas.getBoundingClientRect(), w=screenToWorld(e.clientX-r.left,e.clientY-r.top);
  const hn=hitNpc(w); drag={sx:e.clientX,sy:e.clientY,moved:false,obj:null,npc:null,w};
  if(hn){ editableMap(); const live=M.npcs.find(m=>m.id===hn.id); selected=null; drag.npc=live; canvas.setPointerCapture(e.pointerId); return; }
  const o=hitObject(w);
  if(o){ editableMap(); const live=M.objects.find(m=>m.x===o.x&&m.y===o.y&&m.type===o.type); selected=live; drag.obj=live; drag.dx=w.x-live.x; drag.dy=w.y-live.y; canvas.setPointerCapture(e.pointerId); }
});
canvas.addEventListener('pointermove',e=>{
  if(drag&&drag.npc){ if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6) drag.moved=true; if(!drag.moved) return;
    const r=canvas.getBoundingClientRect(), w=screenToWorld(e.clientX-r.left,e.clientY-r.top); drag.npc.x=tileCenter(tileIndex(w.x)); drag.npc.y=tileCenter(tileIndex(w.y+60)); npcRT.delete(drag.npc); return; }
  if(!drag||!drag.obj) return; if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6) drag.moved=true; if(!drag.moved) return;
  const r=canvas.getBoundingClientRect(), w=screenToWorld(e.clientX-r.left,e.clientY-r.top);
  drag.obj.x=snap(w.x-drag.dx); drag.obj.y=snap(w.y-drag.dy); buildGrid();
});
canvas.addEventListener('pointerup',e=>{
  const r=canvas.getBoundingClientRect(), w=screenToWorld(e.clientX-r.left,e.clientY-r.top);
  if(!debug){ tapMove(w); return; }
  const d=drag; drag=null; if(!d) return;
  if(d.npc){ if(d.moved){ persistEdit(); pop(`${d.npc.name} (${d.npc.x}, ${d.npc.y})`); } return; }
  if(d.obj){ if(d.moved){ persistEdit(); pop(`${TYPES[d.obj.type].label} (${d.obj.x}, ${d.obj.y})`); } return; }
  selected=null;
  const tx=tileIndex(w.x), ty=tileIndex(w.y); if(!baseGrid[ty]||baseGrid[ty][tx]===undefined) return;
  editableMap(); const key=`${tx},${ty}`; M.blocks=M.blocks.filter(k=>k!==key); M.opens=M.opens.filter(k=>k!==key);
  const nowBlocked=cell(tx,ty)==='#', baseBlocked=baseGrid[ty][tx]==='#';
  if(nowBlocked&&baseBlocked) M.opens.push(key); else if(!nowBlocked&&!baseBlocked) M.blocks.push(key);
  buildGrid(); persistEdit(); pop(`${key} → ${cell(tx,ty)==='#'?'通れない':'通れる'}`);
});
if(debug) setDebug(true);
// build2042: 開始画面は出さず、ノータイムでマップへ（「記録」ボタンのメニューは従来どおり）
overlay.hidden=true;
// build2067 起動カバー：このRPGで使う画像を「全部」読み込み＋デコードしてから外す。
//  ・主人公の全向き・全コマ、全マップのNPC、床・遠景・遺跡、ヘッダー/ボタン/枠（CSS）、会話の立ち絵まで待つ
//  ・待っている間は操作・エンカウントを止める（enabled=false）。0.4秒以上かかる時だけ読み込みバーを出す
//  ・回線が極端に遅い時の保険として最大20秒で開く（従来は3秒で開いてしまい、画像が後から出ていた）
(function bootReveal(){
  const cover=$('boot-cover');
  if(!cover){ enabled=true; return; }
  enabled=false;
  const extra=src=>{ const im=new Image(); im.src=src; return im; };
  const allMaps=Object.values(MAPS);
  const allNpcList=allMaps.flatMap(m=>(m.npcs||(m.npc?[m.npc]:[]))).filter(n=>n&&n.sprite);
  const stillSprites=new Set(allNpcList.filter(n=>n.frames===false).map(n=>n.sprite)); // build2280: 正面1枚だけのキャラ
  const baseSprites=[...new Set(allNpcList.map(n=>n.sprite))];
  const allNpcSprites=[...new Set(baseSprites.flatMap(s=>{ const m=stillSprites.has(s)?null:/^(.*_)(down|up|left|right)_(idle|walk1|walk2)\.webp$/.exec(s); if(!m) return [s];
    return ['down','up','left','right'].flatMap(d=>['idle','walk1','walk2'].map(a=>m[1]+d+'_'+a+'.webp')); }))];
  const themeImgs=[...new Set(allMaps.flatMap(m=>[themeOf(m,'floor'),themeOf(m,'horizon'),(m.castle&&m.castle.img)||themeOf(m,'castle')]))];
  const portraitImgs=[...new Set(Object.values(CH.portraits||{}))];
  const imgs=[...themeImgs.map(npcImg),...Object.values(assets),...Object.values(TYPES).map(t=>t.image),
    ...allNpcSprites.map(npcImg),...[...document.querySelectorAll('img')].filter(im=>im.getAttribute('src')),
    extra('images/ui2_frame.png'),...portraitImgs.map(extra)].filter(Boolean);
  const total=imgs.length+1; let done=0;
  const bar=document.createElement('div'); bar.className='boot-load'; bar.innerHTML='<i></i><span>LOADING</span>';
  const fill=bar.querySelector('i');
  const tick=()=>{ done++; fill.style.width=Math.round(done/total*100)+'%'; };
  const showBarTimer=setTimeout(()=>cover.appendChild(bar),400);
  const decodeIt=im=>(im.decode?im.decode().catch(()=>{}):Promise.resolve());
  const wait=im=>new Promise(r=>{
    const fin=()=>{ tick(); r(); };
    if(im.complete&&im.naturalWidth>0){ decodeIt(im).then(fin); return; }
    if(im.complete&&im.src&&!im.naturalWidth&&im.currentSrc){ fin(); return; } // 読み込み失敗済み
    im.addEventListener('load',()=>decodeIt(im).then(fin),{once:true});
    im.addEventListener('error',fin,{once:true});
  });
  const fontsReady=(document.fonts&&document.fonts.ready?document.fonts.ready.catch(()=>{}):Promise.resolve()).then(tick);
  let shown=false;
  const show=()=>{ if(shown) return; shown=true; clearTimeout(showBarTimer); cam.ready=false; enabled=true;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{ cover.classList.add('done'); setTimeout(()=>cover.remove(),450); })); };
  Promise.all([...imgs.map(wait),fontsReady]).then(show);
  setTimeout(show,20000);
})();

/* buttons */
function goBack(){ saveNow(); const close=parentFn('closeZeraphiaRPG','closeZeraphiaCh10RPG'); if(close){ close(); return; } history.back(); }
$('back-to-story').addEventListener('click',e=>{ e.stopPropagation(); goBack(); });
$('returnToStory').addEventListener('click',goBack);
$('novel-skip').addEventListener('click',e=>{ e.stopPropagation(); if(!novel.external) endNovel(); });
/* =====================================================================
   メニュー（編成・持ち物・ミッション・設定）
   編成は本編のストーリー加入キャラ（所持のみ）から最大3人。保存先はエンカウント戦と共通のキー
   ===================================================================== */
const PARTY_KEY='zeraphia_rpg_encounter_party_v1', PARTY_MAX=3;
function readParty(){ try{ const v=JSON.parse(localStorage.getItem(PARTY_KEY)||'[]'); return Array.isArray(v)?v.map(Number).filter(Number.isFinite).slice(0,PARTY_MAX):[]; }catch(_){ return []; } }
function writeParty(ids){ try{ localStorage.setItem(PARTY_KEY,JSON.stringify(ids)); }catch(_){} }
const menuSheet=$('menu-sheet'), partySheet=$('party-sheet');
function openMenu(){ if(enc.phase||novel.active||cutscene) return; saveNow(); route=null; joystick.x=joystick.y=0; setKnob(0,0); keys.clear();
  menuSheet.hidden=false; partySheet.hidden=true; overlay.hidden=false; }
function closeMenu(){ overlay.hidden=true; menuSheet.hidden=false; partySheet.hidden=true; const it=$('items-sheet'); if(it) it.hidden=true; }
$('menu').addEventListener('click',openMenu);
overlay.addEventListener('click',e=>{
  if(e.target===overlay||e.target.closest('[data-close]')){ closeMenu(); return; }
  if(e.target.closest('[data-back]')){ partySheet.hidden=true; const it=$('items-sheet'); if(it) it.hidden=true; menuSheet.hidden=false; return; }
  if(e.target.closest('[data-dummy]')){ pop('準備中です'); return; }
  if(e.target.closest('[data-open="party"]')) openParty();
  if(e.target.closest('[data-open="items"]')) openItems();
});

// 本編の所持キャラ（ストーリー加入キャラのみ）を親ページから取得
function parentWin(){ try{ return window.parent!==window&&window.parent.ShootingCharacters?window.parent:null; }catch(_){ return null; } }
const STORY_FALLBACK=[[1,'エリ'],[5,'ジグ'],[3,'アウラ'],[28,'ミモザ'],[39,'レオナクロス'],[20,'アルノ'],[24,'ノエル'],[30,'リズ'],[25,'リュネ']];
function getRoster(){
  const pw=parentWin();
  if(!pw){ return STORY_FALLBACK.map(([id,name])=>({id,name,owned:true,panel:'',elementIcon:''})); } // 単体起動（確認用）
  const M=pw.ShootingCharacters, abs=u=>u?new URL(u,pw.location.href).href:'';
  return (M.SHOOTING_STORY_FIRST_ORDER||[]).map(id=>{ const c=M.SHOOTING_CHARACTERS[id]; if(!c) return null;
    const el=Array.isArray(c.element)?c.element[0]:c.element;
    return { id, name:c.name, owned:!!M.isShootingCharacterOwned(id), panel:abs(c.panelImage||c.image), elementIcon:el?abs(`images/type_${el}.webp`):'' };
  }).filter(Boolean);
}
let draft=[], roster=[];
function openParty(){
  // 本編から開いている時は、本編のパーティ編成画面と同じ見た目の編成画面（bridge）を使う
  try{ const op=parentFn('openZeraphiaRPGParty','openZeraphiaCh10Party');
    if(op&&op({ chapter:CH_NO, place:M.place, onClose:saved=>{ if(saved) pop('編成を保存しました'); } })) return;
  }catch(_){}
  roster=getRoster();
  const owned=new Set(roster.filter(r=>r.owned).map(r=>r.id));
  draft=readParty().filter(id=>owned.has(id));
  if(!draft.length&&owned.size) draft=[...owned].slice(0,PARTY_MAX);
  menuSheet.hidden=true; partySheet.hidden=false; renderParty();
}
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function renderParty(){
  const byId=new Map(roster.map(r=>[r.id,r]));
  $('party-slots').innerHTML=Array.from({length:PARTY_MAX},(_,i)=>{ const r=byId.get(draft[i]);
    return r?`<button type="button" class="slot filled" data-slot="${i}"><span class="no">${i+1}</span>${i===0?'<span class="lead">LEADER</span>':''}${r.panel?`<img src="${esc(r.panel)}" alt="">`:''}<span class="nm">${esc(r.name)}</span></button>`
            :`<button type="button" class="slot" data-slot="${i}" aria-label="空き">＋</button>`; }).join('');
  $('roster').innerHTML=roster.map(r=>{ const o=draft.indexOf(r.id);
    return `<button type="button" class="ch${r.owned?'':' locked'}${o>=0?' sel':''}" data-id="${r.id}"${o>=0?` data-order="${o+1}"`:''}${r.owned?'':' disabled'}>${r.panel?`<img class="pn" src="${esc(r.panel)}" alt="">`:'<span class="noimg">'+esc(r.name)+'</span>'}${r.elementIcon?`<img class="el" src="${esc(r.elementIcon)}" alt="">`:''}<span class="nm">${esc(r.name)}</span></button>`; }).join('');
  $('roster-count').textContent=`${roster.filter(r=>r.owned).length} / ${roster.length}人 加入`;
  $('party-save').disabled=draft.length<1;
}
$('roster').addEventListener('click',e=>{ const b=e.target.closest('.ch'); if(!b||b.disabled) return; const id=Number(b.dataset.id), i=draft.indexOf(id);
  if(i>=0) draft.splice(i,1); else if(draft.length<PARTY_MAX) draft.push(id); else { pop('編成は3人までです'); return; } renderParty(); });
$('party-slots').addEventListener('click',e=>{ const b=e.target.closest('.slot.filled'); if(!b) return; draft.splice(Number(b.dataset.slot),1); renderParty(); });
$('party-save').addEventListener('click',()=>{ if(!draft.length) return; writeParty(draft); pop('編成を保存しました'); partySheet.hidden=true; menuSheet.hidden=false; });
$('reset').addEventListener('click',()=>{
  try{ localStorage.removeItem(SAVE_KEY); }catch(_){}
  save=freshSave(); loadMap(START_MAP); player.dir='down'; updateAnimation(0,0,0); enabled=true; overlay.hidden=true;
});
})();
