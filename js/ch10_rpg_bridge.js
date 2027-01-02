(() => { 'use strict';
 // ZERAPHIA STORY RPG bridge — build2040 / build2250: 全章共通化
 // RPG(iframe: rpg/index.html?ch=N) を開閉し、RPG内の会話を本編ノベルエンジン(window.StoryNovel)で、
 // ランダムエンカウントを本編のシューティング戦闘(openShootingEvent)で再生する。
 // RPGの中身（rpg/ 以下）を更新したら RPG_BUILD を上げる（iframe内の全ファイルのキャッシュ対策）
 const RPG_BUILD='2335';
 // RPG形式で遊ぶ章。章を作り直したらここに番号を足すだけで、STORYの章ボタンがRPGを開く
 const RPG_CHAPTERS=[1, 2, 10];
 let currentCh=10;
 let root=null, returnFocus=null, frame=null, novelOpen=false, battleOpen=false, battleDone=null;
 function close(){
   if(!root||novelOpen||battleOpen)return;
   root.remove();root=null;frame=null;
   document.body.classList.remove('ch10-rpg-modal-open');
   if(returnFocus && returnFocus.isConnected)returnFocus.focus();
 }
 function open(ch,opts){
   if(root)return;
   currentCh=Number(ch)||currentCh;
   // build2273: opts.day＝イベントの章を◯日目として開く（管理者の確認用。RPGの ?day=N）
   const dayQ=(opts&&Number(opts.day)>0?'&day='+Math.floor(Number(opts.day)):'')
     +(opts&&Number(opts.preset)>0?'&preset='+Math.floor(Number(opts.preset)):''); // build2294: 管理者の確認用（その日の最初から）
   returnFocus=document.activeElement;
   root=document.createElement('div');
   root.className='ch10-rpg-modal';
   root.setAttribute('role','dialog');
   root.setAttribute('aria-modal','true');
   root.setAttribute('aria-label','第'+currentCh+'章 RPGモード');
   frame=document.createElement('iframe');
   // RPG本体も更新のたびに必ず新しいものを読む（古い index.html がキャッシュに残ると旧データのまま動くため）
   frame.src='rpg/index.html?ch='+currentCh+dayQ+'&v='+RPG_BUILD;
   frame.title='ZERAPHIA 第'+currentCh+'章 RPG';
   frame.setAttribute('allow','fullscreen');
   root.append(frame);
   document.body.append(root);
   document.body.classList.add('ch10-rpg-modal-open');
   frame.focus();
 }

 // RPG側から呼ぶ: 本編と同じノベル画面で会話を再生する
 //   key   : 'rpg_ch10_zig' など（シナリオ表に一時登録するID）
 //   data  : { chapter, chapterTitle, stageNo, stageTitle, entries:[{speaker,text,location,...}] }
 //   onDone: 会話終了（SKIP含む）で呼ばれる
 function playNovel(key, data, onDone){
   const SN=window.StoryNovel;
   const entries=data && Array.isArray(data.entries) ? data.entries : [];
   if(!SN || typeof SN.playPost!=='function' || !entries.length) return false;
   const id='rpg_ch'+(Number(data&&data.chapter)||currentCh)+'_'+String(key||'talk').replace(/[^a-zA-Z0-9_-]/g,'');
   // 本編シナリオ表は freeze されているので、RPG用の1件を足した新しい表に差し替える
   const base=window.ZERAPHIA_STORY_SCENARIO||{};
   window.ZERAPHIA_STORY_SCENARIO=Object.freeze(Object.assign({}, base, { [id]: {
     chapter:data.chapter||currentCh, chapterTitle:data.chapterTitle||'', stageNo:data.stageNo||1, stageTitle:data.stageTitle||'',
     ...(data.chapterLabel?{chapterLabel:data.chapterLabel}:{}), ...(data.stageLabel!=null?{stageLabel:data.stageLabel}:{}), // build2273: イベントの章の見出し
     post:entries
   }}));
   let done=false;
   const finish=result=>{
     if(done)return; done=true; novelOpen=false;
     document.body.classList.remove('ch10-rpg-novel-open');
     if(frame) frame.focus();
     if(typeof onDone==='function'){ try{ onDone(result||{}); }catch(_){ } }
   };
   novelOpen=true;
   // ノベル(z-index:260500)をRPGモーダルより前に出す。終了時はノベルのフェードの下にRPGがそのまま見える
   document.body.classList.add('ch10-rpg-novel-open');
   const ok=SN.playPost(id,{ onComplete:finish, onExit:finish });
   if(!ok) finish({failed:true});
   return !!ok;
 }

 // RPG側から呼ぶ: ランダムエンカウントで本編のシューティング戦闘を始める
 //   stageId : 'shooting_rpg_ch10_01' など（shooting_stages.js の RPG_ENCOUNTER_DEFS）
 //   opts.partyScreen : true なら編成画面から。false（既定）は前回の編成のまま即出撃
 //   onDone  : 戦闘を抜けたら {win, fromResult} で呼ばれる（RESULTの「戻る」・途中退出・編成キャンセル）
 function startEncounter(stageId, opts, onDone){
   if(typeof window.openShootingEvent!=='function') return false;
   battleOpen=true; battleDone=onDone;
   window.__shootingReturnContext={ type:'ch10Rpg' };
   try{ window.openShootingEvent({ stageId:String(stageId||'') }); }
   catch(err){ console.warn('[ch10 rpg] battle open failed',err); window.__shootingReturnContext=null; battleOpen=false; battleDone=null; return false; }
   const reveal=()=>document.body.classList.add('ch10-rpg-battle-open');
   if(opts&&opts.partyScreen){ reveal(); return true; }
   // RPGの暗転が画面を覆っている間に出撃させ、戦闘の開始演出から見せる
   const t0=performance.now();
   const tryStart=()=>{
     const r=document.getElementById('shooting-event-root');
     const ready=r&&getComputedStyle(r).display!=='none';
     if(!ready&&performance.now()-t0<2500){ setTimeout(tryStart,60); return; }
     Promise.resolve(typeof window.startSelectedShootingCharacter==='function'?window.startSelectedShootingCharacter():null)
       .catch(err=>console.warn('[ch10 rpg] auto start failed',err))
       .finally(()=>setTimeout(reveal,150));
   };
   setTimeout(tryStart,60);
   return true;
 }
 // shooting_core.js の closeShootingEvent（returnContext.type==='ch10Rpg'）から呼ばれる
 window.__ch10RpgBattleFinished=function(info){
   if(!battleOpen) return;
   battleOpen=false;
   document.body.classList.remove('ch10-rpg-battle-open');
   if(frame) frame.focus();
   const cb=battleDone; battleDone=null;
   if(typeof cb==='function'){ try{ cb(info||{}); }catch(_){ } }
 };

 // ---------------------------------------------------------------
 // build2046: RPGメニューの「編成」。本編のパーティ編成画面と同じ見た目（css/ch10_rpg_party.css）
 //   キャラカードは本編の getShootingRosterHtml() をそのまま使い、ストーリー加入キャラだけに絞る
 //   保存先はエンカウント戦と共通の localStorage キー
 // ---------------------------------------------------------------
 const PARTY_KEY='zeraphia_rpg_encounter_party_v1', PARTY_MAX=3;
 let partyRoot=null;
 function readParty(){ try{ const v=JSON.parse(localStorage.getItem(PARTY_KEY)||'[]'); return Array.isArray(v)?v.map(Number).filter(Number.isFinite):[]; }catch(_){ return []; } }
 function openParty(opts){
   opts=opts||{};
   const M=window.ShootingCharacters;
   if(!M||typeof M.getShootingRosterHtml!=='function') return false;
   if(partyRoot) return true;
   const storyIds=[1,5,3,28,39,20,24,30,25]; // STORY加入キャラ（最初の3人の自動編成はこの順。build2641: 一覧の並びは共通の順）
   const owned=id=>!!M.isShootingCharacterOwned(id);
   let draft=readParty().filter(id=>storyIds.includes(id)&&owned(id)).slice(0,PARTY_MAX);
   if(!draft.length) draft=storyIds.filter(owned).slice(0,PARTY_MAX);
   const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
   const elIcon=c=>{ const e=Array.isArray(c.element)?c.element[0]:c.element; return e?`images/type_${e}.webp`:''; };

   partyRoot=document.createElement('div');
   partyRoot.id='ch10-party-root';
   partyRoot.className='open ui-type-1';
   partyRoot.setAttribute('role','dialog'); partyRoot.setAttribute('aria-modal','true'); partyRoot.setAttribute('aria-label','パーティ編成');
   partyRoot.innerHTML=`
     <div class="shooting-stage">
       <div id="ch10-party-select" class="zpf-screen show">
        <div class="zpf-shell" role="region" aria-label="パーティ編成">
         <header class="zpf-header" aria-label="編成">
           <button class="zpf-header-back" type="button" data-act="cancel" aria-label="戻る"><span aria-hidden="true">‹</span> 戻る</button>
           <div class="zpf-header-center">
             <span class="zpf-header-chapter">CHAPTER ${Number(opts.chapter)||currentCh}</span>
             <strong class="zpf-header-stage">編成</strong>
             <small class="zpf-header-subtitle">${esc(opts.place||'')}</small>
           </div>
           <div class="zpf-header-spacer" aria-hidden="true"></div>
         </header>
         <div class="zpf-intro">
           <div class="zpf-intro-heading">
             <span class="zpf-intro-mark" aria-hidden="true">✧</span>
             <strong>パーティ編成</strong>
             <span class="zpf-intro-english">— PARTY FORMATION —</span>
           </div>
           <div class="zpf-rule">STORY加入キャラから最大3人 · 1番がリーダー</div>
         </div>
         <div class="zpf-slots" aria-label="編成枠"></div>
         <div class="shooting-party-roster zpf-roster" role="list" aria-label="所持キャラクター"></div>
         <div class="zpf-actions">
           <button type="button" class="shooting-party-cancel zpf-btn-cancel" data-act="cancel">キャンセル</button>
           <button type="button" class="shooting-character-start zpf-btn-start" data-act="save">決定</button>
         </div>
        </div>
       </div>
     </div>`;
   // 本編のカードを流用（ストーリー加入キャラだけ・本編の選択処理は外す）
   const roster=partyRoot.querySelector('.zpf-roster');
   const tmp=document.createElement('div'); tmp.innerHTML=M.getShootingRosterHtml({single:true});
   storyIds.forEach(id=>{ const w=tmp.querySelector(`[data-character-wrap-id="${id}"]`); if(!w) return;
     w.querySelectorAll('[onclick]').forEach(el=>el.removeAttribute('onclick')); roster.appendChild(w); });
   const slots=partyRoot.querySelector('.zpf-slots');
   const saveBtn=partyRoot.querySelector('[data-act="save"]');
   const render=()=>{
     slots.innerHTML=Array.from({length:PARTY_MAX},(_,i)=>{ const id=draft[i], c=id!=null&&M.SHOOTING_CHARACTERS[id];
       if(!c) return `<button type="button" class="shooting-party-slot empty" aria-label="編成枠${i+1}・空き"><span class="zpf-slot-number">${i+1}</span><b aria-hidden="true">＋</b></button>`;
       const panel=roster.querySelector(`[data-character-id="${id}"] .shooting-character-portrait img:not(.shooting-character-element-icon)`);
       return `<button type="button" class="shooting-party-slot filled rarity-${String(c.rarity||'').toLowerCase()==='sr'?'sr':'r'}" data-character-id="${id}" aria-label="${esc(c.name)}を外す"><span class="zpf-slot-number">${i+1}</span>`+
         (elIcon(c)?`<img class="shooting-party-slot-element-icon" src="${elIcon(c)}" alt="" aria-hidden="true" draggable="false">`:'')+
         `<img src="${esc(panel?panel.getAttribute('src'):(c.panelImage||c.image||''))}" alt="${esc(c.name)}" draggable="false"><small>${esc(c.name)}</small><i>×</i></button>`; }).join('');
     roster.querySelectorAll('.shooting-character-option').forEach(b=>b.classList.toggle('selected',draft.includes(Number(b.dataset.characterId))));
     saveBtn.disabled=!draft.length;
   };
   const close=saved=>{ if(!partyRoot) return; try{ window.ShootingPartyFilter&&window.ShootingPartyFilter.close(); }catch(_){} document.body.classList.remove('ch10-party-open'); partyRoot.remove(); partyRoot=null; document.removeEventListener('keydown',onKey,true);
     if(frame) frame.focus(); if(typeof opts.onClose==='function'){ try{ opts.onClose(!!saved); }catch(_){} } };
   const onKey=e=>{ if(e.key==='Escape'&&!document.getElementById('shooting-party-filter-layer')){ e.preventDefault(); e.stopPropagation(); close(false); } };
   partyRoot.addEventListener('click',e=>{
     const act=e.target.closest('[data-act]'); if(act){ if(act.dataset.act==='save'){ if(!draft.length) return; try{ localStorage.setItem(PARTY_KEY,JSON.stringify(draft)); }catch(_){} close(true); } else close(false); return; }
     const slot=e.target.closest('.shooting-party-slot.filled'); if(slot){ draft=draft.filter(id=>id!==Number(slot.dataset.characterId)); render(); return; }
     const opt=e.target.closest('.shooting-character-option'); if(!opt||opt.disabled) return;
     const id=Number(opt.dataset.characterId);
     if(draft.includes(id)) draft=draft.filter(x=>x!==id); else if(draft.length<PARTY_MAX) draft.push(id);
     else if(typeof window.showToast==='function') window.showToast('編成は3人までです');
     render();
   });
   document.addEventListener('keydown',onKey,true);
   document.body.appendChild(partyRoot);
   render();
   // 検索・絞り込みは本編の ShootingPartyFilter をそのまま使う（並び順・お気に入り★・ULT検索も本編と同じ）
   document.body.classList.add('ch10-party-open');
   try{ if(window.ShootingPartyFilter&&typeof window.ShootingPartyFilter.openFor==='function') window.ShootingPartyFilter.openFor('#ch10-party-select'); }catch(err){ console.warn('[ch10 party] filter failed',err); }
   return true;
 }
 // 全章共通の名前（RPG側はこちらを優先して呼ぶ）
 window.ZERAPHIA_RPG_CHAPTERS=RPG_CHAPTERS.slice();
 window.isZeraphiaRpgChapter=ch=>RPG_CHAPTERS.includes(Number(ch));
 // build2264: STORYの章カードを押した時にRPGを開くか。
 //   進めるのはRPG：まだクリアしていない章はRPG
 //   再プレイは従来の形：クリア済みの章はステージ選択（周回・ランク・ハイスコア・「読む」はそのまま）
 //   ※「つづきから」は今まで通り、遊んでいる途中の章をRPGで開く
 window.shouldOpenZeraphiaStoryRPG=function(ch){
   ch=Number(ch);
   if(!RPG_CHAPTERS.includes(ch)) return false;
   const cleared=typeof window.isStoryChapterCleared==='function'&&window.isStoryChapterCleared(ch,'normal');
   return !cleared;
 };
 // build2261: RPGの章の最後（nextChapter）から呼ばれる。RPGを閉じて次の章へ
 //   次の章もRPG → そのRPGを開く／まだ小説形式 → その章のステージ選択を開く
 window.goZeraphiaStoryChapter=function(n){
   n=Number(n);
   const unlocked=typeof window.isStoryChapterUnlocked!=='function'||window.isStoryChapterUnlocked(n,'normal');
   if(!unlocked) return false;   // 戦闘のクリア記録が足りない等。RPG側で「まだ先へは進めない」と出す
   novelOpen=false; battleOpen=false; close();
   try{ if(typeof window.renderStoryChapterList==='function') window.renderStoryChapterList('normal'); }catch(_){}
   if(RPG_CHAPTERS.includes(n)){ setTimeout(()=>open(n),80); return true; }
   if(typeof window.openStageSelect==='function'){ window.openStageSelect(n,'normal'); return true; }
   return false;
 };
 // build2261: STORYの「つづきから」の行き先（章番号）。全部終わっていれば null
 //   ・クリア記録で、まだ終わっていない最初の章
 //   ・ただし、その手前の章をRPGで遊んでいる途中なら、そちらを続ける
 const STORY_PROGRESS_KEY='zeraphia_story_rpg_progress_v1', STORY_LAST=9;
 window.getZeraphiaStoryContinueChapter=function(){
   let prog={}; try{ prog=JSON.parse(localStorage.getItem(STORY_PROGRESS_KEY)||'{}')||{}; }catch(_){}
   const cleared=ch=>typeof window.isStoryChapterCleared==='function'&&window.isStoryChapterCleared(ch,'normal');
   const unlocked=ch=>ch===1||(typeof window.isStoryChapterUnlocked==='function'&&window.isStoryChapterUnlocked(ch,'normal'));
   for(let ch=1;ch<=STORY_LAST;ch++){
     if(RPG_CHAPTERS.includes(ch)&&prog[ch]==='playing') return ch;
     if(!cleared(ch)) return unlocked(ch)?ch:null;
   }
   return null;
 };
 window.openZeraphiaStoryContinue=function(){
   const ch=window.getZeraphiaStoryContinueChapter();
   if(!ch) return false;
   if(RPG_CHAPTERS.includes(ch)){ open(ch); return true; }
   if(typeof window.openStageSelect==='function'){ window.openStageSelect(ch,'normal'); return true; }
   return false;
 };
 // build2273: RPGの贈り物（{ gift:'…' }）。章ごとの受け取り処理（イベントのJSが登録）へ渡す
 window.claimZeraphiaRpgGift=function(ch,giftId){
   const h=(window.ZERAPHIA_RPG_GIFT_HANDLERS||{})[Number(ch)];
   if(typeof h!=='function') return Promise.resolve({ok:false,message:'この章の贈り物はまだ受け取れません。'});
   return Promise.resolve().then(()=>h(giftId));
 };
 // build2301: RPGの { call:'名前', arg } から本編の機能を呼ぶ（クリスマスの交換所・幻影の落とし物など）
 //   章ごとの処理は window.ZERAPHIA_RPG_CALL_HANDLERS[章](名前, arg) → { ok, popup, message }
 window.callZeraphiaRpg=function(ch,name,arg){
   const h=(window.ZERAPHIA_RPG_CALL_HANDLERS||{})[Number(ch)];
   if(typeof h!=='function') return Promise.resolve({ok:false,message:'この章では使えません。'});
   return Promise.resolve().then(()=>h(String(name||''),arg));
 };
 window.openZeraphiaStoryRPG=open;
 window.closeZeraphiaRPG=close;
 window.playZeraphiaRPGNovel=playNovel;
 window.startZeraphiaRPGEncounter=startEncounter;
 window.openZeraphiaRPGParty=openParty;
 // 旧名（CH10専用だった頃の呼び出し元のために残す）
 window.openZeraphiaCh10Party=openParty;
 window.openZeraphiaCh10RPG=()=>open(10);
 window.closeZeraphiaCh10RPG=close;
 window.playZeraphiaCh10Novel=playNovel;
 window.startZeraphiaCh10Encounter=startEncounter;
 window.addEventListener('keydown',e=>{ if(e.key==='Escape'&&root&&!novelOpen&&!battleOpen){ e.preventDefault(); close(); } });
})();
