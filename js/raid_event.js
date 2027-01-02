// 20260923-raid-glass-canonical-v80
(function(){
  'use strict';

  const STAGE_ID = 'shooting_raid_test';
  let currentStatus = null;
  // =========================================================
  // build2543: 正月特別降臨（期間限定レイド）。通常のデイリーレイドとは別枠
  //  同じ画面・同じ仕様（1日3回・募集・リセット券・超レイド）で、記録と回数はサーバーの別の表。
  //  raidSlot が 'special' の間、サーバーの呼び先を SPECIAL_RPC の名前に切り替える。
  // =========================================================
  const SPECIAL_START=Date.parse('2026-12-31T00:00:00+09:00'), SPECIAL_END=Date.parse('2027-01-05T00:00:00+09:00');
  const SPECIAL_BOSS=Object.freeze({key:'meilin',name:'メイリン'});
  const SPECIAL_RPC=Object.freeze({
    get_my_daily_raid_room:'get_my_special_raid_room',
    list_recruiting_friend_raids:'list_special_raid_recruitments',
    create_daily_raid_recruitment:'create_special_raid_recruitment',
    join_daily_raid_recruitment:'join_special_raid_recruitment',
    cancel_daily_raid_recruitment:'cancel_special_raid_recruitment',
    submit_daily_raid_damage_v3:'submit_special_raid_damage',
    submit_daily_raid_damage_v2:'submit_special_raid_damage',
    skip_daily_raid_remaining_v2:'skip_special_raid_remaining',
    claim_daily_raid_rank_reward:'claim_special_raid_rank_reward',
    get_daily_raid_best_parties:'get_special_raid_best_parties',
    save_daily_raid_best_party:'save_special_raid_best_party'
  });
  let raidSlot='daily';
  const isSpecial=()=>raidSlot==='special';
  // build2554: 特別降臨の新ルール（12/31の夜から）。超レイドなし・HP15万・A 15万（討伐）で券1枚／S 18万で券2枚。
  //  サーバーが special_rule:2 を返した時だけ新ルールで表示する。まだ何も読んでいない間も新ルールの文を出す
  let specialRuleSeen=0;
  const isRule2=()=>specialRuleSeen?specialRuleSeen>=2:true;
  const isSpecialRule2=()=>isSpecial()&&isRule2();
  window.isMeilinRaidRule2=isRule2;
  function readSpecialRule(name,data){
    if(typeof data==='string'){ try{ data=JSON.parse(data); }catch(_){ return; } }
    if(!data||typeof data!=='object'||Array.isArray(data)) return;
    if(data.special_rule!=null) specialRuleSeen=Number(data.special_rule)||1;
    else if(name==='get_my_special_raid_room') specialRuleSeen=1;
  }
  const isSpecialOpenNow=()=>{ const t=Date.now(); return t>=SPECIAL_START&&t<SPECIAL_END; };
  // S討伐でもらえる物（確認文・説明に使う）
  const sRewardText=(k)=>isSpecial()?'おみくじ券 ×'+k:'ボスの欠片 ×'+k;
  let finishPromise = null;
  let friendNoticeRefreshPromise = null;
  const memberPanelCache = new Map();
  // build1924: score-linked party snapshots, visible only to members of this room.
  let bestPartyRoom = '';
  let bestPartyLoaded = false;
  const bestParties = new Map();
  function ensureBestPartyStyle(){
    if(document.getElementById('raid-bestparty-1924')) return;
    const st=document.createElement('style'); st.id='raid-bestparty-1924';
    st.textContent=`
      #daily-raid-root .dr-bestparty-btn{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;box-sizing:border-box;width:auto;min-width:78px;max-width:100%;min-height:25px;margin-top:5px;padding:4px 9px;border:1px solid rgba(179,150,99,.85);background:transparent;color:#4b3a32;border-radius:2px;box-shadow:inset 0 1px rgba(255,255,255,.85);font:600 10px/1.1 'Noto Serif JP',serif;letter-spacing:.035em;white-space:nowrap;word-break:keep-all;cursor:pointer}
      #daily-raid-root .daily-raid-member-copy .dr-bestparty-btn{
        display:inline-flex!important;align-items:center!important;justify-content:center!important;
        box-sizing:border-box!important;width:auto!important;min-width:80px!important;
        max-width:100%!important;height:24px!important;min-height:24px!important;
        padding:0 8px!important;margin:4px 0 0!important;
        background:transparent!important;background-image:none!important;
        border:1px solid rgba(185,158,111,.56)!important;border-radius:0!important;
        color:#53483e!important;-webkit-text-fill-color:#53483e!important;
        font:500 10px/1 'Noto Serif JP',serif!important;letter-spacing:.025em!important;
        white-space:nowrap!important;word-break:keep-all!important;overflow:visible!important;
        box-shadow:none!important;text-shadow:none!important;
        position:relative!important;z-index:5!important;pointer-events:auto!important;
        touch-action:manipulation!important;cursor:pointer!important;
      }
      #daily-raid-root .daily-raid-member-copy .dr-bestparty-btn::after{
        content:'›';display:inline-block;margin-left:7px;font:400 14px/1 Georgia,serif;
        color:#a48c6f;-webkit-text-fill-color:#a48c6f;
      }
      #daily-raid-root .daily-raid-member-copy .dr-bestparty-btn:active{
        background:transparent!important;
      }
      .dr-party-overlay{position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(15,17,28,.68);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
      .dr-party-sheet{box-sizing:border-box;width:min(100%,390px);padding:24px 20px 22px;background:#f9f7f2;border:1px solid #bba77f;box-shadow:0 16px 44px rgba(4,6,15,.34);color:#292941;font-family:'Noto Serif JP',serif}
      .dr-party-top{display:flex;align-items:start;justify-content:space-between;border-bottom:1px solid #d8cfbf;padding-bottom:14px;gap:12px}
      .dr-party-kicker{font:500 9px/1.4 Cinzel,serif;letter-spacing:.22em;color:#9b8157}
      .dr-party-owner{font-size:17px;font-weight:700;margin-top:5px;overflow-wrap:anywhere}
      .dr-party-close{background:transparent;border:0;color:#645942;font-size:23px;line-height:1;cursor:pointer;padding:0 3px}
      .dr-party-score{margin:18px 0 20px;font:500 35px/1 Cinzel,serif;letter-spacing:.02em;color:#282946;font-variant-numeric:tabular-nums}
      .dr-party-score small{display:block;margin-bottom:7px;font:500 9px/1.4 Cinzel,serif;letter-spacing:.19em;color:#958367}
      .dr-party-units{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
      .dr-party-unit{min-width:0;text-align:center}
      .dr-party-unit img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#e9e4da;border:1px solid #d8c7a9}
      .dr-party-unit .dr-party-stats{display:block;font:600 10px/1.4 Cinzel,serif;color:#9b8157;margin-top:4px;white-space:nowrap}.dr-party-unit span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;margin-top:7px}
      .dr-party-note{margin-top:20px;color:#8e826d;font-size:10px;line-height:1.6}
    `;document.head.appendChild(st);
  }
  async function fetchBestParties(status){
    const room=String(status&&status.raid_id||'');if(!room) return;
    if(room!==bestPartyRoom){bestParties.clear();bestPartyLoaded=false;bestPartyRoom=room;}
    if(bestPartyLoaded) return;
    try{
      const records=await rpc('get_daily_raid_best_parties',{p_user_id:uid(),p_room_id:room});
      if(bestPartyRoom!==room)return;
      bestParties.clear();(Array.isArray(records)?records:[]).forEach(r=>bestParties.set(String(r.user_id||'').toLowerCase(),r));
      bestPartyLoaded=true;
      const root=document.getElementById('daily-raid-root');
      if(root&&root.getAttribute('aria-hidden')==='false'&&currentStatus&&String(currentStatus.raid_id)===room)render(currentStatus);
    }catch(e){console.warn('[raid] party snapshots unavailable',e);}
  }
  function showBestParty(memberId){
    const status=currentStatus;const member=(status&&status.members||[]).find(m=>String(m.user_id||'')===memberId);
    const saved=bestParties.get(memberId.toLowerCase());
    ensureBestPartyStyle();
    const modal=document.createElement('div');modal.className='dr-party-overlay';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
    const chars=Array.isArray(window.CHARACTERS)?window.CHARACTERS:[];
    const cards=(saved&&Array.isArray(saved.party_ids)?saved.party_ids:[]).map((id,index)=>{
      const ch=chars.find(x=>Number(x.id)===Number(id));
      const detail=saved&&Array.isArray(saved.party_details)?saved.party_details[index]:null;
      const stats=detail&&Number(detail.id)===Number(id)&&Number.isFinite(Number(detail.level))&&Number.isFinite(Number(detail.limitBreak))
        ? `Lv.${Math.max(1,Number(detail.level))}<br>${window.CharaCard?window.CharaCard.gemsHTML(detail.limitBreak):''}` : '育成記録なし'; // build2683: 凸は全画面で宝石
      // build2382: サブショット（記録した時のサブがあればそれ、無ければ今のサブ）
      // build2430: カードをタップすると、このプレイヤーのキャラ詳細（記録した時のLv・凸・サブ）を開く（js/sub_shot_lab.js）
      const okDetail=detail&&Number(detail.id)===Number(id);
      const partyAttrs=` data-party-owner="${esc(memberId)}" data-party-owner-name="${esc(member&&member.display_name||'')}" data-party-chara="${Number(id)}"`
        +(okDetail&&Number.isFinite(Number(detail.level))?` data-party-level="${Number(detail.level)}"`:'')
        +(okDetail&&Number.isFinite(Number(detail.limitBreak))?` data-party-lb="${Number(detail.limitBreak)}"`:'')
        +(okDetail&&detail.sub?` data-party-sub="${esc(JSON.stringify(detail.sub))}"`:'');
      return `<div class="dr-party-unit"${partyAttrs}><img src="${esc(getCharacterPanelById(id))}" alt=""><span>${esc(ch&&ch.name||'ID '+id)}</span><small class="dr-party-stats">${stats}</small></div>`; // build2430: サブはカードに出さない（タップしたキャラ詳細で見る）
    }).join('');
    modal.innerHTML=`<div class="dr-party-sheet"><div class="dr-party-top"><div><div class="dr-party-kicker">DAILY RAID / BEST PARTY</div><div class="dr-party-owner">${esc(member&&member.display_name||memberId)}</div></div><button type="button" class="dr-party-close" aria-label="閉じる">×</button></div><div class="dr-party-score"><small>BEST DAMAGE</small>${fmt(member&&member.best_damage)}</div>${saved&&cards?`<div class="dr-party-units">${cards}</div><p class="dr-party-note">このスコアを記録した時点の編成です。キャラをタップすると、キャラ詳細が見られます。</p>`:`<p class="dr-party-note">編成記録はありません。新機能導入後のBEST更新から表示されます。</p>`}</div>`;
    const close=()=>modal.remove();modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('.dr-party-close'))close();});
    document.body.appendChild(modal);
    try{void window.CharacterSkins.dressPublic([...modal.querySelectorAll('.dr-party-unit')].map(u=>[u.querySelector('img'),memberId,u.dataset.partyChara]));}catch(_){} // build2623: その人の衣装で出す
    try{if(window.SubShotLab&&typeof window.SubShotLab.fillSubLines==='function')void window.SubShotLab.fillSubLines(modal);}catch(_){}
  }
  document.addEventListener('click',e=>{const btn=e.target.closest&&e.target.closest('#daily-raid-root [data-raid-best-party]');if(!btn)return;e.preventDefault();e.stopPropagation();showBestParty(String(btn.dataset.raidBestParty));},true);
  async function saveBestParty(result,damage,meta,slot){
    const ids=(meta&&Array.isArray(meta.partyIds)?meta.partyIds:[]).map(Number).filter(x=>Number.isInteger(x)&&x>0).slice(0,3);
    const room=String(result&&result.raid_id||''); const mine=result&&result.me;
    if(!room||!ids.length||n(mine&&mine.best_damage)!==n(damage)||n(damage)===0)return;
    try{
      const ok=await rpc('save_daily_raid_best_party',{p_user_id:uid(),p_room_id:room,p_damage:n(damage),p_party_ids:ids,p_party_details:(meta&&Array.isArray(meta.partyDetails)?meta.partyDetails:null)},slot);
      if(ok&&(slot||raidSlot)===raidSlot){bestPartyLoaded=false;await fetchBestParties(result);}
    }catch(e){console.warn('[raid] best party snapshot not saved',e);}
  }


  function sb(){ return window.zsSupabase || null; }
  function uid(){ return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); }
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function n(v){ return Math.max(0, Math.floor(Number(v || 0))); }
  function fmt(v){ return n(v).toLocaleString('ja-JP'); }
  function isAdmin(){ return !!(window.SasaphiaAdmin && typeof window.SasaphiaAdmin.isEnabled === 'function' && window.SasaphiaAdmin.isEnabled()); }

  async function rpc(name,args,slot){
    const special=(slot||raidSlot)==='special';
    if(special){ if(!SPECIAL_RPC[name]) throw new Error('この操作は特別降臨では使えません'); name=SPECIAL_RPC[name]; }
    const client=sb();
    if(!client || typeof client.rpc!=='function') throw new Error('Supabase接続がありません');
    const res=await client.rpc(name,args||{});
    // 開発者モード：サーバーがまだ無い間も、ロビーと試遊を確認できるようにする
    if(special&&res&&res.error&&isAdmin()&&isMissingRpc(res.error)){
      if(name==='get_my_special_raid_room') return {raid_id:'admin-special',status:'active',current_hp:isRule2()?150000:180000,max_hp:isRule2()?150000:180000,boss:SPECIAL_BOSS,is_host:true,members:[],me:{},raid_mode:'normal'};
      return null;
    }
    if(special&&res&&res.error&&isMissingRpc(res.error)) throw Object.assign(new Error('正月特別降臨は、ただいま準備中です。少し待ってからもう一度お試しください'),{code:'PGRST202'});
    if(res && res.error) throw res.error;
    if(special&&res) readSpecialRule(name,res.data);
    return res ? res.data : null;
  }
  // build1563: 新RPCが未適用（SQL適用前）の環境では旧RPCへ切り替える。
  function isMissingRpc(err){
    const code=String(err&&err.code||'');
    const msg=String(err&&(err.message||err.details||err.hint)||'');
    return code==='PGRST202'||code==='42883'||/Could not find the function|does not exist/i.test(msg);
  }
  async function submitDamage(damage,slot){
    slot=slot||raidSlot;
    if(slot==='special') return await rpc('submit_daily_raid_damage_v3',{p_user_id:uid(),p_damage:n(damage)},slot);
    try{ return await rpc('submit_daily_raid_damage_v3',{p_user_id:uid(),p_damage:n(damage)},slot); }
    catch(err){ if(isMissingRpc(err)) return await rpc('submit_daily_raid_damage_v2',{p_user_id:uid(),p_damage:n(damage)},slot); throw err; }
  }
  function normalizeStatus(raw,quiet){ // quiet：画面に出していない枠の確認（ランク基準の倍率などを変えない）
    if(!raw) return null;
    if(typeof raw==='string'){ try{ raw=JSON.parse(raw); }catch(_){ } }
    if(quiet) return raw;
    // build2345: 超レイド。レイドの状態に raid_mode が入っていれば、ランク基準の倍率を合わせる
    if(raw&&typeof raw==='object'&&Object.prototype.hasOwnProperty.call(raw,'raid_mode')) raidRankScale=isSuperRaid(raw)?SUPER_RAID.rankScale:1;
    // build2348: サーバーが超レイドに対応したら、レイドが無い日でも raid_mode_available:true を返す（募集時のモード選択を出す合図）
    if(raw&&typeof raw==='object'&&(raw.raid_mode_available===true||Object.prototype.hasOwnProperty.call(raw,'raid_mode'))) superRaidAvailable=true;
    return raw;
  }
  // =========================================================
  // build2345: 超レイド
  //  build2348: 募集主が「募集する」時に「通常／超」を選ぶ。その日のチームはそのモードで固定（あとから変えられない）。
  //  超：敵の攻撃力2倍・弾幕が速く多い（js/shooting_core.js）。HP・討伐ランク基準が2倍（B 30万／A 33万／S 36万）。
  //      S討伐の報酬「ボスの欠片」が2個。挑戦回数は通常と共通（1日3回）。
  //  サーバー：create_daily_raid_recruitment(p_user_id, p_mode) で作る。get_my_daily_raid_room・list_recruiting_friend_raids が raid_mode を返す。
  //  レイドが無い時も raid_mode_available:true を返す。それが来ない（サーバー未対応）間は、モード選択を出さず通常で募集する。
  // =========================================================
  const SUPER_RAID=Object.freeze({ rankScale:2, pieceCount:2 });
  // build2347: 「超」の筆文字（images/super_raid_mark.webp。小さい所は _s の128px版）
  const SUPER_MARK='images/super_raid_mark.webp?v=2347', SUPER_MARK_S='images/super_raid_mark_s.webp?v=2347';
  const superWord=(cls)=>`<span class="drs-word${cls?' '+cls:''}"><img src="${SUPER_MARK_S}" alt="超" data-keep-src>レイド</span>`;
  let raidRankScale=1;
  function isSuperRaid(status){ return !!status&&String(status.raid_mode||'')==='super'; }
  function supportsSuperRaid(status){ return !!status&&Object.prototype.hasOwnProperty.call(status,'raid_mode'); }
  let adminSuperTest=false;
  let superRaidAvailable=false;

  function ensureFriendNoticeDot(){
    const btn=document.getElementById('friend-home-entry');
    if(!btn) return null;
    let dot=btn.querySelector('.friend-notice-dot');
    if(!dot){
      dot=document.createElement('span');
      dot.className='friend-notice-dot';
      dot.setAttribute('aria-hidden','true');
      btn.appendChild(dot);
    }
    return dot;
  }

  function ensureRaidNoticeDot(){
    const btn=document.getElementById('raid-home-entry');
    if(!btn) return null;
    let dot=btn.querySelector('.raid-notice-dot');
    if(!dot){
      dot=document.createElement('span');
      dot.className='raid-notice-dot';
      dot.setAttribute('aria-hidden','true');
      btn.appendChild(dot);
    }
    return dot;
  }

  function setFriendNotice(count,reasons){
    const btn=document.getElementById('friend-home-entry');
    const dot=ensureFriendNoticeDot();
    if(!btn || !dot) return;
    const noticeCount=Math.max(0,Math.floor(Number(count||0)));
    const active=noticeCount>0;
    btn.classList.toggle('has-friend-notice',active);
    dot.classList.toggle('show',active);
    dot.textContent=active?(noticeCount>99?'99+':String(noticeCount)):'';
    dot.setAttribute('aria-hidden',active?'false':'true');
    btn.dataset.noticeReason=(Array.isArray(reasons)?reasons:[]).filter(Boolean).join(',');
    btn.setAttribute('aria-label',active?('フレンドへ移動、申請'+noticeCount+'件'):'フレンドへ移動');
  }

  function setRaidNotice(active,reason){
    const btn=document.getElementById('raid-home-entry');
    const dot=ensureRaidNoticeDot();
    if(!btn || !dot) return;
    active=!!active;
    btn.classList.toggle('has-raid-notice',active);
    dot.classList.toggle('show',active);
    dot.textContent='';
    dot.setAttribute('aria-hidden',active?'false':'true');
    btn.dataset.noticeReason=active?String(reason||'active-raid'):'';
    btn.setAttribute(
      'aria-label',
      active
        ? (reason==='reward'?'レイドバトルへ移動、討伐報酬を受け取れます':reason==='hosting'?'レイドバトルへ移動、自分の募集レイド進行中':'レイドバトルへ移動、参加中のレイドあり')
        : 'レイドバトルへ移動'
    );
  }

  function isRaidResultFinal(status){
    if(!status || !status.raid_id) return true;

    const state=String(status.status||'').trim().toLowerCase();
    const finalStates=new Set([
      'cleared','clear',
      'completed','complete',
      'finished','finish',
      'resolved','result',
      'closed',
      'cancelled','canceled'
    ]);

    if(finalStates.has(state)) return true;
    if(n(status.current_hp)<=0) return true;

    // Future/server-compatible result flags.
    if(
      status.result_confirmed===true ||
      status.result_finalized===true ||
      status.is_result_confirmed===true ||
      status.is_finished===true ||
      status.raid_finished===true ||
      status.ended===true
    ) return true;

    if(
      status.result_confirmed_at ||
      status.result_finalized_at ||
      status.raid_finished_at ||
      status.ended_at ||
      status.closed_at ||
      status.cancelled_at ||
      status.canceled_at
    ) return true;

    return false;
  }

  async function refreshFriendHomeNotice(){
    if(friendNoticeRefreshPromise) return friendNoticeRefreshPromise;
    friendNoticeRefreshPromise=(async()=>{
      const client=sb(), userId=uid();
      ensureFriendNoticeDot();
      ensureRaidNoticeDot();

      if(!client || !userId){
        setFriendNotice(0,[]);
        setRaidNotice(false,'');
        return {
          pendingFriend:false,
          pendingFriendCount:0,
          activeRaid:false,
          raidRole:''
        };
      }

      // FRIEND dot: friend requests ONLY.
      let pendingFriendCount=0;
      try{
        const req=await client
          .from('friendships')
          .select('id')
          .eq('receiver_id',userId)
          .eq('status','pending');

        pendingFriendCount=
          (req && !req.error && Array.isArray(req.data))
            ? req.data.length
            : 0;
      }catch(err){
        console.warn('[home notice] friend request check skipped',err&&err.message||err);
      }

      const pendingFriend=pendingFriendCount>0;
      setFriendNotice(
        pendingFriendCount,
        pendingFriend?['friend-request']:[]
      );

      // RAID dot:
      // - my hosted raid is active
      // - OR I already joined a friend's raid
      // Merely having a friend who is recruiting does NOT show a dot.
      let activeRaid=false;
      let raidRole='';
      try{
        const mine=normalizeStatus(
          await rpc('get_my_daily_raid_room',{p_user_id:userId},'daily'), true
        );

        if(mine && mine.raid_id && !isRaidResultFinal(mine)){
          activeRaid=true;
          raidRole=mine.is_host?'hosting':'joined';
        } else if(isRankRewardClaimable(mine)){
          // build1567: 討伐済みでランク報酬が未受取ならレイドに印を出す
          activeRaid=true;
          raidRole='reward';
        }
      }catch(err){
        console.warn('[home notice] active raid check skipped',err&&err.message||err);
      }

      setRaidNotice(activeRaid,raidRole);

      return {
        pendingFriend,
        pendingFriendCount,
        activeRaid,
        raidRole
      };
    })().finally(()=>{
      friendNoticeRefreshPromise=null;
    });

    return friendNoticeRefreshPromise;
  }

  function getCharacterPanelById(characterId){
    const id=Number(characterId||0);
    if(!id) return '';
    try{
      const chars=Array.isArray(window.CHARACTERS)?window.CHARACTERS:[];
      const chara=chars.find(ch=>ch&&Number(ch.id)===id);
      if(chara) return chara.panelImg||chara.panelImage||chara.img||'';
    }catch(_){ }
    return `images/chara_${String(id).padStart(2,'0')}_panel.webp`;
  }

  async function hydrateMemberPanels(status){
    const members=Array.isArray(status&&status.members)?status.members:[];
    const ids=[...new Set(members.map(m=>String(m&&m.user_id||'').trim().toLowerCase()).filter(Boolean))];
    const missing=ids.filter(id=>!memberPanelCache.has(id));
    if(missing.length){
      const client=sb();
      if(client){
        try{
          const res=await client.from('user_profiles').select('*').in('user_id',missing);
          if(res&&res.error) throw res.error;
          const found=new Map();
          // build2213: メンバーごとのお気に入りキャラ取得を1件ずつ待たず、まとめて並行に行う
          await Promise.all((res&&res.data||[]).map(async profile=>{
            const id=String(profile&&profile.user_id||'').trim().toLowerCase();
            if(!id) return;
            let panel='';
            try{
              if(typeof window.getFriendFavoriteCharacter==='function'){
                const favorite=await window.getFriendFavoriteCharacter(profile);
                panel=favorite&&favorite.panelSrc?String(favorite.panelSrc):'';
              }
            }catch(_){ }
            if(!panel) panel=getCharacterPanelById(profile.favorite_char_id||1);
            found.set(id,panel); memberPanelCache.set(id,panel);
          }));
          missing.forEach(id=>{ if(!found.has(id)) memberPanelCache.set(id,getCharacterPanelById(1)); });
        }catch(err){
          console.warn('[raid] member panel load skipped',err&&err.message||err);
          missing.forEach(id=>memberPanelCache.set(id,getCharacterPanelById(1)));
        }
      }
    }
    members.forEach(m=>{ m.panel_src=memberPanelCache.get(String(m.user_id||'').trim().toLowerCase())||''; });
    return status;
  }
  // build2213: 端末に控えてあるメンバー画像だけを先に当てる（通信しない）。未取得があれば true
  function applyCachedMemberPanels(status){
    const members=Array.isArray(status&&status.members)?status.members:[];
    let missing=false;
    members.forEach(m=>{
      const id=String(m&&m.user_id||'').trim().toLowerCase();
      if(!id) return;
      if(memberPanelCache.has(id)) m.panel_src=memberPanelCache.get(id)||'';
      else{ m.panel_src=''; missing=true; }
    });
    return missing;
  }
  // build2213: 表示前に、背景・ボス絵・メダルなど見えている画像の読み込みと展開を待つ（上限あり）
  function collectRaidCriticalImages(root){
    const urls=new Set();
    const pushBg=el=>{
      if(!el) return;
      const bg=getComputedStyle(el).backgroundImage||'';
      bg.replace(/url\(["']?([^"')]+)["']?\)/g,(_,u)=>{ if(!/^data:/.test(u)) urls.add(u); return ''; });
    };
    pushBg(root); pushBg(root.querySelector('.daily-raid-page')); pushBg(root.querySelector('.daily-raid-lobby'));
    root.querySelectorAll('.daily-raid-enemy-page img, .daily-raid-hero img, .daily-raid-entry-hero img, #daily-raid-teamrank img').forEach(img=>{
      const u=img.currentSrc||img.getAttribute('src')||''; if(u&&!/^data:/.test(u)) urls.add(u);
    });
    return [...urls];
  }
  function waitRaidImages(root,limitMs){
    const urls=collectRaidCriticalImages(root);
    if(!urls.length) return Promise.resolve();
    const one=u=>new Promise(resolve=>{
      const im=new Image(); im.decoding='async';
      const done=()=>{ if(typeof im.decode==='function') im.decode().then(resolve,resolve); else resolve(); };
      im.onload=done; im.onerror=resolve; im.src=u;
    });
    return Promise.race([Promise.all(urls.map(one)),new Promise(r=>setTimeout(r,limitMs))]);
  }
  function ensureRaidLoadingCover(root){
    let cover=root.querySelector(':scope > .raid-loading-cover');
    if(!cover){
      cover=document.createElement('div');
      cover.className='raid-loading-cover';
      cover.setAttribute('aria-hidden','true');
      // build2214: 読み込みの印は起動時と同じ紋様画像（op_loading.webp）を回す
      cover.innerHTML='<div class="raid-loading-mark"><img src="images/op_loading.webp" alt="" decoding="async" data-keep-src><span>LOADING</span></div>';
      root.appendChild(cover);
    }
    return cover;
  }

  function ensureEarlyFinalizeStyle(){
    if(document.getElementById('daily-raid-early-finalize-style-v99')) return;
    const style=document.createElement('style');
    style.id='daily-raid-early-finalize-style-v99';
    style.textContent=`
      #daily-raid-root .daily-raid-actions{
        display:flex!important;
        align-items:center!important;
        justify-content:center!important;
        min-height:66px!important;
        height:66px!important;
        padding:6px 14px!important;
        gap:8px!important;
        background:transparent!important;
        border:0!important;
        box-shadow:none!important;
        box-sizing:border-box!important;
      }
      #daily-raid-root .daily-raid-attempt-copy{
        display:none!important;
        visibility:hidden!important;
      }
      #daily-raid-root #daily-raid-start{
        position:static!important;
        width:210px!important;
        min-width:0!important;
        max-width:210px!important;
        height:52px!important;
        min-height:52px!important;
        margin:0 auto!important;
        padding:0 14px!important;
        border-radius:0!important;
        transform:none!important;
        display:flex!important;
        align-items:center!important;
        justify-content:center!important;
        box-sizing:border-box!important;
        clip-path:none!important;
      }
      #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-start,
      #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-finalize-best{
        flex:1 1 0!important;
        width:auto!important;
        min-width:0!important;
        max-width:182px!important;
        height:52px!important;
        min-height:52px!important;
        margin:0!important;
        box-sizing:border-box!important;
        border-radius:0!important;
        clip-path:none!important;
      }
      #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-start::before,
      #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-start::after,
      #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-finalize-best::before,
      #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-finalize-best::after{
        display:none!important;
        content:none!important;
      }
      #daily-raid-root #daily-raid-finalize-best{
        position:static!important;
        width:210px!important;
        min-width:0!important;
        max-width:210px!important;
        height:52px!important;
        min-height:52px!important;
        margin:0!important;
        padding:5px 8px!important;
        border-radius:0!important;
        transform:none!important;
        flex-direction:column!important;
        align-items:center!important;
        justify-content:center!important;
        border:1px solid rgba(201,171,101,.78)!important;
        background:linear-gradient(180deg,rgba(56,57,56,.97),rgba(29,30,30,.99))!important;
        color:#f7f3ea!important;
        font-family:"Noto Serif JP",serif!important;
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.10),
          inset 0 0 0 1px rgba(255,255,255,.025),
          0 2px 8px rgba(25,22,18,.16)!important;
      }
      #daily-raid-root #daily-raid-finalize-best[hidden]{
        display:none!important;
      }
      #daily-raid-root #daily-raid-finalize-best span{
        display:block!important;
        margin:0 0 4px!important;
        color:#d9bc72!important;
        font-family:"Cinzel",serif!important;
        font-size:9px!important;
        line-height:1!important;
        font-weight:650!important;
        letter-spacing:.06em!important;
        opacity:1!important;
        white-space:nowrap!important;
        text-shadow:0 1px 2px rgba(0,0,0,.70)!important;
      }
      #daily-raid-root #daily-raid-start span{
        display:none!important;
      }
      #daily-raid-root #daily-raid-finalize-best b{
        display:block!important;
        margin:0!important;
        color:#fffaf0!important;
        font-size:12px!important;
        line-height:1.12!important;
        font-weight:700!important;
        letter-spacing:.035em!important;
        white-space:nowrap!important;
        text-shadow:0 1px 2px rgba(0,0,0,.78)!important;
      }
      #daily-raid-root #daily-raid-start b{
        display:block!important;
        margin:0!important;
        color:#241911!important;
        font-size:18px!important;
        line-height:1!important;
        font-weight:750!important;
        letter-spacing:.14em!important;
        white-space:nowrap!important;
      }
      #daily-raid-root #daily-raid-finalize-best:disabled{
        opacity:.38!important;
      }

      #daily-raid-root #daily-raid-back{
        display:inline-flex!important;
        visibility:visible!important;
        opacity:1!important;
        pointer-events:auto!important;
        align-items:center!important;
        justify-content:flex-start!important;
        width:auto!important;
        min-width:0!important;
        height:auto!important;
        min-height:0!important;
        padding:4px 0!important;
        border:0!important;
        background:transparent!important;
        box-shadow:none!important;
        color:#5a422e!important;
        -webkit-text-fill-color:#5a422e!important;
        font-family:"Noto Serif JP",serif!important;
        font-size:11px!important;
        font-weight:500!important;
        letter-spacing:.04em!important;
        line-height:1.2!important;
      }
      #daily-raid-root #daily-raid-back:active{
        opacity:.55!important;
        transform:none!important;
      }

      /* v66: レイド上部を他コンテンツと同じ「戻る + 中央タイトル」に統一 */
      #daily-raid-root .daily-raid-head{
        position:relative!important;
        z-index:30!important;
        flex:0 0 var(--app-page-header-h,52px)!important;
        min-height:var(--app-page-header-h,52px)!important;
        height:var(--app-page-header-h,52px)!important;
        margin:0!important;
        padding:0 var(--app-page-side,18px)!important;
        display:flex!important;
        visibility:visible!important;
        opacity:1!important;
        align-items:center!important;
        justify-content:flex-start!important;
        box-sizing:border-box!important;
        border:0!important;
        background:transparent!important;
        box-shadow:none!important;
        overflow:visible!important;
      }
      #daily-raid-root .daily-raid-head::before,
      #daily-raid-root .daily-raid-head::after{
        content:none!important;
        display:none!important;
      }
      #daily-raid-root .daily-raid-head-title{
        display:block!important;
        visibility:visible!important;
        opacity:1!important;
        position:absolute!important;
        left:50%!important;
        top:50%!important;
        transform:translate(-50%,-50%)!important;
        width:calc(100% - 140px)!important;
        margin:0!important;
        text-align:center!important;
        white-space:nowrap!important;
        overflow:hidden!important;
        text-overflow:ellipsis!important;
        color:#5a422e!important;
        -webkit-text-fill-color:#5a422e!important;
        font-family:"Noto Serif JP",serif!important;
        font-size:14px!important;
        font-weight:600!important;
        line-height:1!important;
        letter-spacing:.12em!important;
        pointer-events:none!important;
      }
      #daily-raid-root .daily-raid-head-rule{
        display:none!important;
      }

      /* 上部右端にあった回数表示を、独立した見やすいステータス帯へ移動 */
      #daily-raid-root .daily-raid-attempt-overview{
        position:relative!important;
        min-height:36px!important;
        margin:4px 18px 10px!important;
        padding:7px 12px 7px 14px!important;
        display:flex!important;
        align-items:center!important;
        justify-content:flex-start!important;
        gap:10px!important;
        box-sizing:border-box!important;
        border:0!important;
        border-radius:999px!important;
        background:transparent!important;
        box-shadow:none!important;
        overflow:visible!important;
        isolation:isolate!important;
      }
      #daily-raid-root .daily-raid-attempt-overview::before{
        content:""!important;
        position:absolute!important;
        inset:-3px -2px!important;
        z-index:0!important;
        border-radius:999px!important;
        background:
          radial-gradient(ellipse at 18% 50%,
            rgba(255,255,255,.78) 0%,
            rgba(255,255,255,.58) 34%,
            rgba(255,255,255,.30) 60%,
            rgba(255,255,255,.10) 82%,
            rgba(255,255,255,0) 100%
          ),
          linear-gradient(
            90deg,
            rgba(255,255,255,.62) 0%,
            rgba(255,255,255,.42) 42%,
            rgba(255,255,255,.18) 72%,
            rgba(255,255,255,0) 100%
          )!important;
        filter:blur(12px)!important;
        -webkit-filter:blur(12px)!important;
        opacity:.98!important;
        box-shadow:
          0 4px 18px rgba(98,84,58,.03),
          inset 0 1px 0 rgba(255,255,255,.42)!important;
      }
      #daily-raid-root .daily-raid-attempt-overview::after{
        content:""!important;
        position:absolute!important;
        left:0!important;
        top:7px!important;
        bottom:7px!important;
        width:2px!important;
        border-radius:999px!important;
        background:linear-gradient(180deg,rgba(175,142,78,.72),rgba(175,142,78,.16))!important;
        z-index:1!important;
      }
      #daily-raid-root .daily-raid-attempt-overview > span{
        position:relative!important;
        z-index:2!important;
        margin:0!important;
        color:#8c7651!important;
        font-family:"Noto Serif JP",serif!important;
        font-size:10px!important;
        font-weight:620!important;
        line-height:1.2!important;
        letter-spacing:.04em!important;
        white-space:nowrap!important;
        text-shadow:0 1px 0 rgba(255,255,255,.94),0 0 5px rgba(255,255,255,.58)!important;
      }
      #daily-raid-root .daily-raid-attempt-overview > strong{
        position:relative!important;
        z-index:2!important;
        margin:0!important;
        display:inline-flex!important;
        align-items:baseline!important;
        justify-content:flex-start!important;
        gap:4px!important;
        color:#6a573e!important;
        font-family:"Noto Serif JP",serif!important;
        font-size:12px!important;
        font-weight:650!important;
        line-height:1!important;
        letter-spacing:.03em!important;
        white-space:nowrap!important;
        text-shadow:0 1px 0 rgba(255,255,255,.94),0 0 5px rgba(255,255,255,.58)!important;
      }
      #daily-raid-root #daily-raid-attempt-remaining{
        min-width:18px!important;
        margin:0!important;
        text-align:left!important;
        color:#9d7a36!important;
        font-family:"Cinzel","Noto Serif JP",serif!important;
        font-size:18px!important;
        font-weight:700!important;
        line-height:1!important;
      }
      #daily-raid-root .daily-raid-attempt-overview.is-empty #daily-raid-attempt-remaining{
        color:#6a4938!important;
        -webkit-text-fill-color:#6a4938!important;
      }

      /* v77: ガラスフレーム内は白/黄文字を使わず、濃いブラウンで視認性を固定 */
      #daily-raid-root{
        --raid-glass-text:#493524;
        --raid-glass-sub:#654c37;
        --raid-glass-muted:#7b6651;
      }
      #daily-raid-root :is(
        .daily-raid-entry-hero,
        .daily-raid-mode-card,
        .daily-raid-join-head,
        .daily-raid-room-card,
        .daily-raid-room-empty,
        .daily-raid-attempt-overview,
        .daily-raid-swipe-tabs,
        .daily-raid-team-meta,
        .daily-raid-hpbox,
        .daily-raid-members,
        .daily-raid-member,
        .daily-raid-rule-dialog
      ){
        color:var(--raid-glass-text)!important;
        -webkit-text-fill-color:var(--raid-glass-text)!important;
      }
      #daily-raid-root :is(
        .daily-raid-entry-hero,
        .daily-raid-mode-card,
        .daily-raid-join-head,
        .daily-raid-room-card,
        .daily-raid-room-empty,
        .daily-raid-attempt-overview,
        .daily-raid-swipe-tabs,
        .daily-raid-team-meta,
        .daily-raid-hpbox,
        .daily-raid-members,
        .daily-raid-member,
        .daily-raid-rule-dialog
      ) :is(strong,b,.daily-raid-member-copy strong,.daily-raid-room-card-top strong){
        color:var(--raid-glass-text)!important;
        -webkit-text-fill-color:var(--raid-glass-text)!important;
        text-shadow:none!important;
      }
      #daily-raid-root :is(
        .daily-raid-entry-hero,
        .daily-raid-mode-card,
        .daily-raid-join-head,
        .daily-raid-room-card,
        .daily-raid-room-empty,
        .daily-raid-attempt-overview,
        .daily-raid-swipe-tabs,
        .daily-raid-team-meta,
        .daily-raid-hpbox,
        .daily-raid-members,
        .daily-raid-member,
        .daily-raid-rule-dialog
      ) :is(span,small){
        color:var(--raid-glass-sub)!important;
        -webkit-text-fill-color:var(--raid-glass-sub)!important;
        text-shadow:none!important;
      }
      #daily-raid-root :is(
        .daily-raid-entry-note,
        .daily-raid-member-state,
        .daily-raid-hpmeta
      ){
        color:var(--raid-glass-muted)!important;
        -webkit-text-fill-color:var(--raid-glass-muted)!important;
        text-shadow:none!important;
      }
      #daily-raid-root .daily-raid-attempt-overview > span,
      #daily-raid-root .daily-raid-attempt-overview > strong,
      #daily-raid-root #daily-raid-attempt-remaining{
        color:var(--raid-glass-text)!important;
        -webkit-text-fill-color:var(--raid-glass-text)!important;
        text-shadow:none!important;
      }

      /* build850: TOPの募集/参加カードを参加一覧の空状態ガラスと完全共通化 */
      #daily-raid-root .daily-raid-mode-card,
      #daily-raid-root .daily-raid-mode-card.is-host,
      #daily-raid-root .daily-raid-mode-card.is-join{
        border:1px solid rgba(135,112,75,.20)!important;
        border-radius:0!important;
        background:linear-gradient(180deg,rgba(255,255,255,.72) 0%,rgba(248,245,239,.54) 100%)!important;
        box-shadow:inset 0 1px 0 rgba(255,255,255,.72),0 7px 18px rgba(58,51,42,.05)!important;
        backdrop-filter:blur(7px) saturate(.78)!important;
        -webkit-backdrop-filter:blur(7px) saturate(.78)!important;
      }
      #daily-raid-root .daily-raid-mode-card::before,
      #daily-raid-root .daily-raid-mode-card::after,
      #daily-raid-root .daily-raid-mode-card.is-host::before,
      #daily-raid-root .daily-raid-mode-card.is-host::after,
      #daily-raid-root .daily-raid-mode-card.is-join::before,
      #daily-raid-root .daily-raid-mode-card.is-join::after{
        content:none!important;
        display:none!important;
        background:none!important;
        border:0!important;
        box-shadow:none!important;
      }
      #daily-raid-root .daily-raid-mode-card small{
        color:var(--raid-glass-sub)!important;
        -webkit-text-fill-color:var(--raid-glass-sub)!important;
      }
      #daily-raid-root .daily-raid-mode-card strong{
        color:var(--raid-glass-text)!important;
        -webkit-text-fill-color:var(--raid-glass-text)!important;
      }
      #daily-raid-root .daily-raid-mode-card span,
      #daily-raid-root .daily-raid-mode-card b{
        color:var(--raid-glass-sub)!important;
        -webkit-text-fill-color:var(--raid-glass-sub)!important;
      }



      /* build851: 抜本改修 - レイド内の主要ガラスUIを参加一覧の空状態ボックス基準の薄さへ統一 */
      #daily-raid-root{
        --raid-pane-bg:linear-gradient(180deg,rgba(255,255,255,.42) 0%,rgba(248,245,239,.24) 100%);
        --raid-pane-border:rgba(135,112,75,.16);
        --raid-pane-shadow:inset 0 1px 0 rgba(255,255,255,.44),0 2px 8px rgba(58,51,42,.03);
        --raid-pane-blur:blur(2px) saturate(.72);
      }
      #daily-raid-root .daily-raid-mode-card,
      #daily-raid-root .daily-raid-mode-card.is-host,
      #daily-raid-root .daily-raid-mode-card.is-join,
      #daily-raid-root .daily-raid-room-empty,
      #daily-raid-root .daily-raid-room-card,
      #daily-raid-root .daily-raid-swipe-tabs,
      #daily-raid-root .daily-raid-team-meta,
      #daily-raid-root .daily-raid-hpbox,
      #daily-raid-root .daily-raid-members,
      #daily-raid-root .daily-raid-member,
      #daily-raid-root .daily-raid-rule-dialog,
      #daily-raid-root #daily-raid-start,
      #daily-raid-root #daily-raid-finalize-best,
      #daily-raid-root .daily-raid-swipe-tab{
        border:1px solid var(--raid-pane-border)!important;
        border-radius:0!important;
        background:var(--raid-pane-bg)!important;
        box-shadow:var(--raid-pane-shadow)!important;
        backdrop-filter:var(--raid-pane-blur)!important;
        -webkit-backdrop-filter:var(--raid-pane-blur)!important;
      }
      #daily-raid-root .daily-raid-mode-card::before,
      #daily-raid-root .daily-raid-mode-card::after,
      #daily-raid-root .daily-raid-room-card::before,
      #daily-raid-root .daily-raid-room-card::after,
      #daily-raid-root .daily-raid-hpbox::before,
      #daily-raid-root .daily-raid-hpbox::after,
      #daily-raid-root .daily-raid-team-meta::before,
      #daily-raid-root .daily-raid-team-meta::after,
      #daily-raid-root .daily-raid-members::before,
      #daily-raid-root .daily-raid-members::after,
      #daily-raid-root #daily-raid-start::before,
      #daily-raid-root #daily-raid-start::after,
      #daily-raid-root #daily-raid-finalize-best::before,
      #daily-raid-root #daily-raid-finalize-best::after{
        content:none!important;
        display:none!important;
      }
      #daily-raid-root .daily-raid-mode-card,
      #daily-raid-root .daily-raid-room-card,
      #daily-raid-root .daily-raid-room-empty,
      #daily-raid-root .daily-raid-hpbox,
      #daily-raid-root .daily-raid-team-meta,
      #daily-raid-root .daily-raid-members,
      #daily-raid-root .daily-raid-member,
      #daily-raid-root .daily-raid-swipe-tabs,
      #daily-raid-root .daily-raid-swipe-tab,
      #daily-raid-root .daily-raid-rule-dialog,
      #daily-raid-root #daily-raid-start,
      #daily-raid-root #daily-raid-finalize-best{
        color:var(--raid-glass-text)!important;
        -webkit-text-fill-color:var(--raid-glass-text)!important;
        text-shadow:none!important;
      }
      #daily-raid-root .daily-raid-swipe-tab.is-active{
        background:linear-gradient(180deg,rgba(255,255,255,.50) 0%,rgba(248,245,239,.30) 100%)!important;
        box-shadow:inset 0 1px 0 rgba(255,255,255,.50),0 2px 8px rgba(58,51,42,.035)!important;
      }
      #daily-raid-root .daily-raid-mode-card small,
      #daily-raid-root .daily-raid-room-card small,
      #daily-raid-root .daily-raid-room-empty small,
      #daily-raid-root .daily-raid-swipe-tab small,
      #daily-raid-root .daily-raid-team-meta small,
      #daily-raid-root .daily-raid-hpbox small,
      #daily-raid-root #daily-raid-finalize-best span{
        color:var(--raid-glass-sub)!important;
        -webkit-text-fill-color:var(--raid-glass-sub)!important;
        text-shadow:none!important;
      }
      #daily-raid-root .daily-raid-mode-card strong,
      #daily-raid-root .daily-raid-room-card strong,
      #daily-raid-root .daily-raid-room-empty strong,
      #daily-raid-root .daily-raid-join-head strong,
      #daily-raid-root .daily-raid-hphead strong,
      #daily-raid-root .daily-raid-section-title b,
      #daily-raid-root #daily-raid-start b,
      #daily-raid-root #daily-raid-finalize-best b,
      #daily-raid-root .daily-raid-swipe-tab span,
      #daily-raid-root .daily-raid-hero-copy strong,
      #daily-raid-root .daily-raid-hero-rank b,
      #daily-raid-root #daily-raid-status{
        color:var(--raid-glass-text)!important;
        -webkit-text-fill-color:var(--raid-glass-text)!important;
        text-shadow:none!important;
      }
      #daily-raid-root .daily-raid-mode-card span,
      #daily-raid-root .daily-raid-mode-card b,
      #daily-raid-root .daily-raid-room-card span,
      #daily-raid-root .daily-raid-room-empty span,
      #daily-raid-root .daily-raid-hphead span,
      #daily-raid-root .daily-raid-hpmeta span,
      #daily-raid-root .daily-raid-member-state{
        color:var(--raid-glass-sub)!important;
        -webkit-text-fill-color:var(--raid-glass-sub)!important;
        text-shadow:none!important;
      }
      #daily-raid-root #daily-raid-start{
        width:210px!important;
        max-width:210px!important;
        border-color:rgba(135,112,75,.18)!important;
      }
      #daily-raid-root #daily-raid-start b{
        font-size:17px!important;
        font-weight:700!important;
        letter-spacing:.10em!important;
      }
      #daily-raid-root #daily-raid-finalize-best{
        border-color:rgba(135,112,75,.18)!important;
      }
      #daily-raid-root .daily-raid-hpbox,
      #daily-raid-root .daily-raid-team-meta,
      #daily-raid-root .daily-raid-members{
        box-shadow:var(--raid-pane-shadow)!important;
      }
      #daily-raid-root .daily-raid-hpmeta{
        border-top:1px solid rgba(135,112,75,.12)!important;
      }
      #daily-raid-root .daily-raid-room-empty,
      #daily-raid-root .daily-raid-mode-card,
      #daily-raid-root .daily-raid-room-card,
      #daily-raid-root .daily-raid-hpbox,
      #daily-raid-root .daily-raid-team-meta,
      #daily-raid-root .daily-raid-members,
      #daily-raid-root #daily-raid-start,
      #daily-raid-root #daily-raid-finalize-best{
        filter:none!important;
      }

      /* =========================================================
         build852 FINAL CANONICAL GLASS
         参加レイド0件の中央パネルを唯一の基準にする。
         既存の高詳細度 !important を確実に上書きするため、
         各画面コンテキストまで含めたセレクタで固定。
         ========================================================= */
      #daily-raid-root{
        --raid-canonical-bg:linear-gradient(180deg,rgba(255,255,255,.31) 0%,rgba(250,248,244,.21) 100%);
        --raid-canonical-border:rgba(115,96,70,.13);
        --raid-canonical-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 2px 7px rgba(54,47,38,.025);
        --raid-canonical-blur:blur(0.8px) saturate(.80);
      }

      /* TOP: 募集する / 参加する */
      #daily-raid-root .daily-raid-entry .daily-raid-mode-grid .daily-raid-mode-card,
      #daily-raid-root .daily-raid-entry .daily-raid-mode-grid .daily-raid-mode-card.is-host,
      #daily-raid-root .daily-raid-entry .daily-raid-mode-grid .daily-raid-mode-card.is-join{
        background:var(--raid-canonical-bg)!important;
        border:1px solid var(--raid-canonical-border)!important;
        box-shadow:var(--raid-canonical-shadow)!important;
        backdrop-filter:var(--raid-canonical-blur)!important;
        -webkit-backdrop-filter:var(--raid-canonical-blur)!important;
        filter:none!important;
      }

      /* JOIN: これが基準。空状態/募集カードとも同じ薄さ */
      #daily-raid-root .daily-raid-join-select .daily-raid-room-list .daily-raid-room-empty,
      #daily-raid-root .daily-raid-join-select .daily-raid-room-list .daily-raid-room-card{
        background:var(--raid-canonical-bg)!important;
        border:1px solid var(--raid-canonical-border)!important;
        box-shadow:var(--raid-canonical-shadow)!important;
        backdrop-filter:var(--raid-canonical-blur)!important;
        -webkit-backdrop-filter:var(--raid-canonical-blur)!important;
        filter:none!important;
      }

      /* LOBBY: タブ */
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-shell .daily-raid-swipe-tabs{
        background:var(--raid-canonical-bg)!important;
        border:1px solid var(--raid-canonical-border)!important;
        box-shadow:var(--raid-canonical-shadow)!important;
        backdrop-filter:var(--raid-canonical-blur)!important;
        -webkit-backdrop-filter:var(--raid-canonical-blur)!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-shell .daily-raid-swipe-tabs .daily-raid-swipe-tab,
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-shell .daily-raid-swipe-tabs .daily-raid-swipe-tab.is-active{
        background:transparent!important;
        border:0!important;
        box-shadow:none!important;
        backdrop-filter:none!important;
        -webkit-backdrop-filter:none!important;
      }

      /* LOBBY: HP panel — 既存 .daily-raid-enemy-page .daily-raid-hpbox より強くする */
      #daily-raid-root .daily-raid-lobby .daily-raid-enemy-page .daily-raid-hpbox{
        background:var(--raid-canonical-bg)!important;
        border:1px solid var(--raid-canonical-border)!important;
        box-shadow:var(--raid-canonical-shadow)!important;
        backdrop-filter:var(--raid-canonical-blur)!important;
        -webkit-backdrop-filter:var(--raid-canonical-blur)!important;
        filter:none!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-enemy-page .daily-raid-hpbox::before,
      #daily-raid-root .daily-raid-lobby .daily-raid-enemy-page .daily-raid-hpbox::after{
        content:none!important;
        display:none!important;
      }

      /* LOBBY: RAID INFO panels */
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page .daily-raid-team-meta,
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page .daily-raid-members,
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page .daily-raid-member{
        background:var(--raid-canonical-bg)!important;
        border:1px solid var(--raid-canonical-border)!important;
        box-shadow:var(--raid-canonical-shadow)!important;
        backdrop-filter:var(--raid-canonical-blur)!important;
        -webkit-backdrop-filter:var(--raid-canonical-blur)!important;
        filter:none!important;
      }

      /* LOBBY: 下部の白フェード自体を撤去。これがボタン周辺を白くしていた */
      #daily-raid-root .daily-raid-lobby .daily-raid-actions{
        background:transparent!important;
        box-shadow:none!important;
        backdrop-filter:none!important;
        -webkit-backdrop-filter:none!important;
      }

      /* LOBBY: 操作ボタン */
      #daily-raid-root .daily-raid-lobby .daily-raid-actions #daily-raid-start,
      #daily-raid-root .daily-raid-lobby .daily-raid-actions #daily-raid-finalize-best{
        background:var(--raid-canonical-bg)!important;
        border:1px solid var(--raid-canonical-border)!important;
        box-shadow:var(--raid-canonical-shadow)!important;
        backdrop-filter:var(--raid-canonical-blur)!important;
        -webkit-backdrop-filter:var(--raid-canonical-blur)!important;
        filter:none!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-actions #daily-raid-start::before,
      #daily-raid-root .daily-raid-lobby .daily-raid-actions #daily-raid-start::after,
      #daily-raid-root .daily-raid-lobby .daily-raid-actions #daily-raid-finalize-best::before,
      #daily-raid-root .daily-raid-lobby .daily-raid-actions #daily-raid-finalize-best::after{
        content:none!important;
        display:none!important;
      }

      /* 全ガラス面の文字は濃いブラウン。白/黄を禁止 */
      #daily-raid-root .daily-raid-entry .daily-raid-mode-card :is(strong,b),
      #daily-raid-root .daily-raid-join-select .daily-raid-room-list :is(strong,b),
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs :is(strong,b,span),
      #daily-raid-root .daily-raid-lobby .daily-raid-hpbox :is(strong,b),
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page :is(strong,b),
      #daily-raid-root .daily-raid-lobby .daily-raid-actions :is(strong,b){
        color:#493524!important;
        -webkit-text-fill-color:#493524!important;
        text-shadow:none!important;
      }
      #daily-raid-root .daily-raid-entry .daily-raid-mode-card :is(span,small),
      #daily-raid-root .daily-raid-join-select .daily-raid-room-list :is(span,small),
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs small,
      #daily-raid-root .daily-raid-lobby .daily-raid-hpbox :is(span,small),
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page :is(span,small),
      #daily-raid-root .daily-raid-lobby .daily-raid-actions span{
        color:#654c37!important;
        -webkit-text-fill-color:#654c37!important;
        text-shadow:none!important;
      }


      /* build853: 単一の共通クラス raid-surface へ統一。
         どのページのパネルでも全く同じ質感になるよう、
         背景・枠線・影・ブラー・文字色をこのクラスだけで管理する。 */
      #daily-raid-root{
        --raid-surface-bg:linear-gradient(180deg, rgba(255,255,255,.25) 0%, rgba(248,245,239,.16) 100%);
        --raid-surface-border:rgba(122,102,76,.12);
        --raid-surface-shadow:inset 0 1px 0 rgba(255,255,255,.22), 0 1px 4px rgba(58,51,42,.02);
        --raid-surface-blur:none;
      }
      #daily-raid-root .raid-surface,
      #daily-raid-root button.raid-surface,
      #daily-raid-root .raid-surface.is-host,
      #daily-raid-root .raid-surface.is-join,
      #daily-raid-root .raid-surface.is-active{
        appearance:none!important;
        -webkit-appearance:none!important;
        background:var(--raid-surface-bg)!important;
        background-color:transparent!important;
        border:1px solid var(--raid-surface-border)!important;
        border-radius:0!important;
        box-shadow:var(--raid-surface-shadow)!important;
        backdrop-filter:var(--raid-surface-blur)!important;
        -webkit-backdrop-filter:var(--raid-surface-blur)!important;
        filter:none!important;
      }
      #daily-raid-root .raid-surface::before,
      #daily-raid-root .raid-surface::after{
        content:none!important;
        display:none!important;
        background:none!important;
        border:0!important;
        box-shadow:none!important;
      }
      #daily-raid-root .raid-surface :is(strong,b),
      #daily-raid-root .raid-surface strong,
      #daily-raid-root .raid-surface b,
      #daily-raid-root .raid-surface .daily-raid-member-copy strong,
      #daily-raid-root .raid-surface .daily-raid-room-card-top strong,
      #daily-raid-root .raid-surface .daily-raid-section-title b{
        color:#493524!important;
        -webkit-text-fill-color:#493524!important;
        text-shadow:none!important;
      }
      #daily-raid-root .raid-surface :is(span,small),
      #daily-raid-root .raid-surface span,
      #daily-raid-root .raid-surface small{
        color:#654c37!important;
        -webkit-text-fill-color:#654c37!important;
        text-shadow:none!important;
      }
      #daily-raid-root .daily-raid-entry .raid-surface,
      #daily-raid-root .daily-raid-join-select .raid-surface,
      #daily-raid-root .daily-raid-lobby .raid-surface{
        opacity:1!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-actions{
        background:transparent!important;
        box-shadow:none!important;
        backdrop-filter:none!important;
        -webkit-backdrop-filter:none!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab.raid-surface,
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab.raid-surface.is-active{
        background:transparent!important;
        border:0!important;
        box-shadow:none!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface{
        padding:0!important;
        overflow:hidden!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab.raid-surface.is-active{
        background:linear-gradient(180deg, rgba(255,255,255,.12) 0%, rgba(255,255,255,.04) 100%)!important;
      }
      #daily-raid-root #daily-raid-start.raid-surface,
      #daily-raid-root #daily-raid-finalize-best.raid-surface{
        min-height:52px!important;
      }


      /* build854: legacy装飾を完全無効化。inline !important とセットで使用 */
      #daily-raid-root [data-raid-canonical-surface="1"]::before,
      #daily-raid-root [data-raid-canonical-surface="1"]::after,
      #daily-raid-root [data-raid-canonical-surface="1"] > small::before,
      #daily-raid-root [data-raid-canonical-surface="1"] > small::after,
      #daily-raid-root .daily-raid-mode-card[data-raid-canonical-surface="1"] small::before,
      #daily-raid-root .daily-raid-mode-card[data-raid-canonical-surface="1"] small::after{
        content:none!important;
        display:none!important;
        background:none!important;
        border:0!important;
        box-shadow:none!important;
        filter:none!important;
        -webkit-filter:none!important;
      }


      /* build855: 「募集を取り消す」だけをレイドUIへ馴染ませる（build856でinline統一の補助として維持） */
      #daily-raid-root #daily-raid-recruit-cancel{
        appearance:none!important;
        -webkit-appearance:none!important;
        border-radius:0!important;
        border:1px solid rgba(151,104,96,.22)!important;
        background:rgba(193,132,124,.12)!important;
        background-color:rgba(193,132,124,.12)!important;
        background-image:none!important;
        box-shadow:none!important;
        backdrop-filter:none!important;
        -webkit-backdrop-filter:none!important;
        filter:none!important;
        color:#6a443c!important;
        -webkit-text-fill-color:#6a443c!important;
        text-shadow:none!important;
      }
      #daily-raid-root #daily-raid-recruit-cancel::before,
      #daily-raid-root #daily-raid-recruit-cancel::after{
        content:none!important;
        display:none!important;
      }
      #daily-raid-root #daily-raid-recruit-cancel:active{
        background:rgba(193,132,124,.18)!important;
        transform:none!important;
      }


      /* build857: RAID INFO tabs — タブであることを明確化 */
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface{
        display:grid!important;
        grid-template-columns:1fr 1fr!important;
        align-items:stretch!important;
        overflow:hidden!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab{
        position:relative!important;
        min-width:0!important;
        opacity:.58!important;
        transform:scale(.91)!important;
        transform-origin:center center!important;
        transition:opacity .18s ease,transform .18s ease,background .18s ease!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab + .daily-raid-swipe-tab{
        border-left:1px solid rgba(112,94,70,.20)!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab.is-active{
        opacity:1!important;
        transform:scale(1)!important;
        background:rgba(255,255,255,.13)!important;
        box-shadow:inset 0 -2px 0 rgba(111,79,47,.54)!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab:not(.is-active) span{
        color:#806f5e!important;
        -webkit-text-fill-color:#806f5e!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab:not(.is-active) small{
        color:#9a8b7a!important;
        -webkit-text-fill-color:#9a8b7a!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab.is-active span{
        color:#493524!important;
        -webkit-text-fill-color:#493524!important;
        font-weight:650!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-swipe-tabs.raid-surface .daily-raid-swipe-tab.is-active small{
        color:#654c37!important;
        -webkit-text-fill-color:#654c37!important;
      }

      /* build867: RAID HP BAR — flat / square / restrained */
      #daily-raid-root .daily-raid-lobby .daily-raid-hpbar{
        position:relative!important;
        width:100%!important;
        height:7px!important;
        min-height:7px!important;
        max-height:7px!important;
        padding:0!important;
        overflow:hidden!important;
        border:1px solid rgba(91,72,49,.22)!important;
        border-radius:0!important;
        background:rgba(92,76,56,.10)!important;
        background-image:none!important;
        box-shadow:none!important;
        filter:none!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-hpbar > i{
        position:absolute!important;
        inset:0!important;
        transform-origin:left center!important;
        border:0!important;
        border-radius:0!important;
        background:#a78749!important;
        background-image:none!important;
        box-shadow:none!important;
        filter:none!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-hpbar > span{
        display:none!important;
        content:none!important;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-hphead small{
        color:#654c37!important;
        -webkit-text-fill-color:#654c37!important;
        font-family:"Noto Serif JP","Yu Mincho","YuMincho",serif!important;
        letter-spacing:.12em!important;
        text-shadow:none!important;
      }

      /* build871: recruit-room typography and HP bar polish */
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card,
      #daily-raid-root .daily-raid-join-select .daily-raid-room-empty,
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card :is(strong,b,span,small),
      #daily-raid-root .daily-raid-join-select .daily-raid-room-empty :is(strong,b,span,small){
        font-family:"Noto Serif JP","Yu Mincho","YuMincho",serif!important;
        text-shadow:none!important;
      }
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-top,
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-bottom{
        display:flex!important;
        align-items:center!important;
        justify-content:space-between!important;
        gap:10px!important;
      }
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-top strong{
        flex:1 1 auto!important;
        text-align:left!important;
        font-size:13px!important;
        font-weight:650!important;
        letter-spacing:.04em!important;
      }
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-top span,
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-bottom span,
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-bottom b{
        font-size:10px!important;
        letter-spacing:.05em!important;
      }
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-top b{
        font-size:12px!important;
        font-weight:600!important;
        letter-spacing:.04em!important;
      }
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-hp{
        position:relative!important;
        width:100%!important;
        height:6px!important;
        margin:8px 0 7px!important;
        overflow:hidden!important;
        border:1px solid rgba(104,83,56,.24)!important;
        border-radius:0!important;
        background:rgba(97,79,55,.10)!important;
        background-image:none!important;
        box-shadow:none!important;
      }
      #daily-raid-root .daily-raid-join-select .daily-raid-room-card .daily-raid-room-card-hp i{
        display:block!important;
        height:100%!important;
        border-radius:0!important;
        background:#a8884d!important;
        background-image:none!important;
        box-shadow:none!important;
      }
      @media (max-width:380px){
        #daily-raid-root .daily-raid-actions{
          padding-left:10px!important;
          padding-right:10px!important;
          gap:6px!important;
        }
        #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-start,
        #daily-raid-root .daily-raid-actions.can-finalize-early #daily-raid-finalize-best{
          max-width:none!important;
        }
        #daily-raid-root #daily-raid-finalize-best span{
          font-size:8px!important;
        }
        #daily-raid-root #daily-raid-finalize-best b{
          font-size:10.5px!important;
          letter-spacing:.015em!important;
        }
        #daily-raid-root #daily-raid-start b{
          font-size:16px!important;
          letter-spacing:.10em!important;
        }
        #daily-raid-root .daily-raid-head{
          padding-left:14px!important;
          padding-right:14px!important;
        }
        #daily-raid-root .daily-raid-attempt-overview{
          margin-left:14px!important;
          margin-right:14px!important;
        }
      }
    `;
    document.head.appendChild(style);
  }


  const RAID_CANONICAL_SURFACE_SELECTOR = [
    '.daily-raid-mode-card',
    '.daily-raid-room-empty',
    '.daily-raid-room-card',
    '.daily-raid-swipe-tabs',
    '.daily-raid-hpbox',
    '.daily-raid-team-meta',
    '.daily-raid-members',
    '.daily-raid-member',
    '.daily-raid-rule-dialog',
    '#daily-raid-start',
    '#daily-raid-finalize-best',
    '#daily-raid-recruit-cancel'
  ].join(',');

  // build1596: ロビー（ENEMY INFO / RAID INFO）はボス別テーマのスキン（css/raid_theme.css）で描くため、
  // 旧来の「白膜を inline !important で強制」する処理を適用しない（入口・参加選択・ルールは従来どおり）。
  const RAID_THEME_SKIN = true;
  const RAID_CANONICAL_PROPS = ['background','background-color','background-image','border','border-radius','box-shadow',
    'backdrop-filter','-webkit-backdrop-filter','filter','opacity','mix-blend-mode','background-blend-mode','-webkit-mask-image','mask-image'];
  function stripRaidSurfaceStyle(el){
    if(el.getAttribute('data-raid-canonical-surface')!=='1') return;
    el.removeAttribute('data-raid-canonical-surface');
    RAID_CANONICAL_PROPS.forEach(prop=>el.style.removeProperty(prop));
    el.querySelectorAll('strong,b,span,small').forEach(node=>{
      ['color','-webkit-text-fill-color','text-shadow'].forEach(prop=>node.style.removeProperty(prop));
    });
  }
  function forceRaidSurfaceStyle(el){
    if(!el || !el.style) return;
    if(RAID_THEME_SKIN && el.closest && el.closest('#daily-raid-lobby')){ stripRaidSurfaceStyle(el); return; }
    el.setAttribute('data-raid-canonical-surface','1');
    const set=(prop,value)=>el.style.setProperty(prop,value,'important');
    const isCancel = el.id === 'daily-raid-recruit-cancel';

    // build856: 視認性を上げるため、全パネル共通で白膜を強める。
    // 個別差を出さないよう、背景・枠線・影・ブラーは1系統へ寄せる。
    // 取消ボタンのみ、同じ設計のまま色相だけ淡いピンクへ寄せる。
    const bg = isCancel ? 'rgba(223,170,165,.34)' : 'rgba(255,255,255,.44)';
    const border = isCancel ? '1px solid rgba(181,126,118,.30)' : '1px solid rgba(112,94,70,.17)';
    const mainText = isCancel ? '#6a443c' : '#493524';
    const subText = isCancel ? '#7d564d' : '#654c37';

    set('background', bg);
    set('background-color', bg);
    set('background-image', 'none');
    set('border', border);
    set('border-radius', '0');
    set('box-shadow', 'none');
    set('backdrop-filter', 'none');
    set('-webkit-backdrop-filter', 'none');
    set('filter', 'none');
    set('opacity', '1');
    set('mix-blend-mode', 'normal');
    set('background-blend-mode', 'normal');
    set('-webkit-mask-image', 'none');
    set('mask-image', 'none');

    el.querySelectorAll('strong,b').forEach(node=>{
      node.style.setProperty('color', mainText, 'important');
      node.style.setProperty('-webkit-text-fill-color', mainText, 'important');
      node.style.setProperty('text-shadow', 'none', 'important');
    });
    el.querySelectorAll('span,small').forEach(node=>{
      node.style.setProperty('color', subText, 'important');
      node.style.setProperty('-webkit-text-fill-color', subText, 'important');
      node.style.setProperty('text-shadow', 'none', 'important');
    });

    if(el.classList.contains('daily-raid-room-card') || el.classList.contains('daily-raid-room-empty')){
      el.style.setProperty('font-family', '"Noto Serif JP","Yu Mincho","YuMincho",serif', 'important');
      el.querySelectorAll('strong,b,span,small').forEach(node=>{
        node.style.setProperty('font-family', '"Noto Serif JP","Yu Mincho","YuMincho",serif', 'important');
        node.style.setProperty('letter-spacing', '.04em', 'important');
      });
      el.querySelectorAll('.daily-raid-room-card-top strong').forEach(node=>{
        node.style.setProperty('font-weight', '650', 'important');
      });
    }

    if(isCancel){
      el.style.setProperty('color', mainText, 'important');
      el.style.setProperty('-webkit-text-fill-color', mainText, 'important');
      el.style.setProperty('text-shadow', 'none', 'important');
    }
  }

  function applyRaidCanonicalSurfaces(root){
    if(!root) return;
    root.querySelectorAll(RAID_CANONICAL_SURFACE_SELECTOR).forEach(forceRaidSurfaceStyle);
  }

  function bindRaidSurfaceObserver(root){
    if(!root || root.dataset.raidSurfaceObserverBound==='1') return;
    root.dataset.raidSurfaceObserverBound='1';
    const observer=new MutationObserver(mutations=>{
      let shouldApply=false;
      for(const mutation of mutations){
        if(mutation.type==='childList' && mutation.addedNodes && mutation.addedNodes.length){
          shouldApply=true;
          break;
        }
      }
      if(shouldApply) applyRaidCanonicalSurfaces(root);
    });
    observer.observe(root,{childList:true,subtree:true});
    root.__raidSurfaceObserver=observer;
  }

  function ensureRoot(){
    ensureEarlyFinalizeStyle();
    ensureBestPartyStyle();
    let root=document.getElementById('daily-raid-root');
    if(root){ applyRaidCanonicalSurfaces(root); bindRaidSurfaceObserver(root); return root; }
    root=document.createElement('div');
    root.id='daily-raid-root';
    root.dataset.raidTheme='sigma';
    root.setAttribute('aria-hidden','true');
    root.innerHTML=`
      <div class="daily-raid-page">
        <header class="daily-raid-head">
          <button type="button" id="daily-raid-back" aria-label="戻る">＜戻る</button>
        </header>

        <div class="daily-raid-attempt-overview" id="daily-raid-attempt-overview" aria-live="polite">
          <span>本日の挑戦回数</span>
          <strong>残り <b id="daily-raid-attempt-remaining">3</b> / 3 回</strong>
          <button type="button" id="daily-raid-reset-chip" class="daily-raid-reset-chip" hidden aria-label="レイドリセット券を使う" title="レイドリセット券を使う"><img src="images/item_raid_reset_ticket.webp" alt="" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:'↺'}))"><b>×0</b></button>
          <button type="button" id="daily-raid-rule-open" class="daily-raid-rule-open" aria-haspopup="dialog" aria-controls="daily-raid-rule-modal">RAID RULE</button>
        </div>

        <section class="daily-raid-entry" id="daily-raid-entry">
          <div class="daily-raid-entry-hero">
            <img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="">
            <div><small>RAID BATTLE</small><strong data-raid-boss-name>テスト</strong><span>全国のプレイヤーとレイドに挑戦できます。</span></div>
          </div>
          <div class="daily-raid-mode-grid">
            <button type="button" class="daily-raid-mode-card is-host raid-surface" id="daily-raid-recruit-btn">
              <small>HOST</small><strong>募集する</strong><span>自分のレイドを全国に公開して募集</span><b>募集しながらプレイ可能</b>
            </button>
            <button type="button" class="daily-raid-mode-card is-join raid-surface" id="daily-raid-join-btn">
              <small>JOIN</small><strong>参加する</strong><span>全国の公開レイドから選択</span><b>空きのある募集のみ表示</b>
            </button>
          </div>
          <div class="daily-raid-entry-note">募集主は、まだ誰も参加しておらず一度も挑戦していない間だけ募集を取り消せます。参加後・挑戦後は当日のチームで固定されます。</div>
        </section>

        <section class="daily-raid-join-select" id="daily-raid-join-select" hidden>
          <div class="daily-raid-join-head"><small>PUBLIC RAID</small><strong>全国の公開レイド</strong><span>フレンド登録不要。空きのあるレイドに参加できます。</span><button type="button" id="daily-raid-refresh" class="daily-raid-refresh" aria-label="公開募集一覧を更新">↻ 更新</button></div>
          <div class="daily-raid-room-list" id="daily-raid-room-list"></div>
        </section>

        <div id="daily-raid-lobby" class="daily-raid-lobby" hidden>
          <div class="daily-raid-swipe-shell">
            <nav class="daily-raid-swipe-tabs raid-surface" aria-label="レイド情報切替">
              <button type="button" class="daily-raid-swipe-tab raid-surface is-active" data-raid-page="0" aria-selected="true">
                <small>01</small><span>敵情報</span>
              </button>
              <button type="button" class="daily-raid-swipe-tab raid-surface" data-raid-page="1" aria-selected="false">
                <small>02</small><span>レイド情報</span>
              </button>
            </nav>

            <main class="daily-raid-body daily-raid-swipe-viewport" id="daily-raid-swipe-viewport">
              <div class="daily-raid-swipe-track" id="daily-raid-swipe-track">
                <section class="daily-raid-swipe-page daily-raid-enemy-page" data-raid-page-index="0">
                  <section class="daily-raid-hero">
                    <div class="daily-raid-hero-halo" aria-hidden="true"></div><div class="daily-raid-hero-lines" aria-hidden="true"></div>
                    <div class="daily-raid-hero-rank"><span>RAID ENEMY</span><b data-raid-boss-name>テスト</b></div>
                    <img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="">
                    <div class="daily-raid-hero-copy"><small>RAID ENEMY</small><strong data-raid-boss-name>テスト</strong><span data-raid-boss-line>―これより、調査を開始する。</span></div>
                  </section>

                  <section class="daily-raid-hpbox raid-surface">
                    <div class="drt-hp-card">
                    <div class="daily-raid-hphead"><div><small>現在のHP</small></div><strong id="daily-raid-hptext">-- / 100,000</strong></div>
                    <div class="daily-raid-hpbar"><i id="daily-raid-hpfill"></i><em id="daily-raid-hppending" aria-hidden="true"></em><span></span></div>
                    </div>
                    <div class="drt-break-card">
                    <div class="drt-break-title">BREAK</div>
                    <div class="daily-raid-hpforecast" id="daily-raid-hpforecast" hidden></div>
                    <div class="daily-raid-break" id="daily-raid-break" hidden>
                      <small>BREAK</small>
                      <div class="daily-raid-break-bar"><i id="daily-raid-break-fill"></i></div>
                      <b id="daily-raid-break-pct">0%</b>
                      <span id="daily-raid-break-text">--</span>
                    </div>
                    </div>
                    <div class="daily-raid-hpmeta"><b id="daily-raid-status">CONNECTING...</b><span>RESET 00:00 JST</span></div>
                  </section>
                </section>

                <section class="daily-raid-swipe-page daily-raid-info-page" data-raid-page-index="1">
                  <section class="daily-raid-team-meta raid-surface">
                    <div><small>RAID TEAM</small><strong id="daily-raid-team-name">--</strong></div>
                    <div class="daily-raid-host-actions" id="daily-raid-host-actions" hidden>
                      <button type="button" id="daily-raid-recruit-cancel" class="daily-raid-recruit-cancel" hidden>募集を取り消す</button>
                    </div>
                  </section>

                  <section class="daily-raid-super raid-surface" id="daily-raid-super" hidden>
                    <div class="drs-head"><small>RAID MODE</small><b data-drs-label>通常レイド</b></div>
                    <p data-drs-note></p>
                  </section>
                  <section class="daily-raid-progress raid-surface" id="daily-raid-progress" hidden></section>

                  <section class="daily-raid-members raid-surface">
                    <div class="daily-raid-section-title"><div><small>CO-OP UNIT</small><span>RAID MEMBERS</span></div><div class="dr-members-controls"><button type="button" id="daily-raid-members-refresh" class="drp-table-open" aria-label="レイドメンバーとスコアを更新">更新</button><b id="daily-raid-member-count">0 / 4</b></div></div>
                    <div id="daily-raid-member-list" class="daily-raid-member-grid"></div>
                  </section>


                </section>
              </div>
            </main>

            <div class="daily-raid-swipe-indicator" aria-hidden="true">
              <i class="is-active"></i><i></i>
            </div>
          </div>

          <footer class="daily-raid-actions">
            <div class="daily-raid-attempt-copy"><small>TODAY'S ATTEMPT</small><b id="daily-raid-attempt-count">0 / 3</b></div>
            <button type="button" id="daily-raid-finalize-best" class="daily-raid-finalize-best raid-surface" hidden>
              <span>現在BEST：--</span><b>残り挑戦をスキップ</b>
            </button>
            <button type="button" id="daily-raid-start" class="raid-surface"><span>RAID BATTLE</span><b>バトル開始</b></button>
          </footer>
        </div>
        <div id="daily-raid-rule-modal" class="daily-raid-rule-modal" hidden aria-hidden="true">
          <div class="daily-raid-rule-backdrop" data-raid-rule-close></div>
          <section class="daily-raid-rule-dialog" role="dialog" aria-modal="true" aria-labelledby="daily-raid-rule-title">
            <button type="button" class="daily-raid-rule-close" data-raid-rule-close aria-label="ルールを閉じる">×</button>
            <div class="daily-raid-rule-heading">
              <small>RAID RULE</small>
              <strong id="daily-raid-rule-title">BATTLE RULE</strong>
            </div>
            <div class="daily-raid-rule-modal-grid">
              <div><b>01</b><span>1人につき1日3回。BESTダメージを採用</span></div>
              <div><b>02</b><span>全滅または180秒経過で終了</span></div>
              <div><b>03</b><span>3回目終了時にBESTを共有HPへ反映</span></div>
              <div data-raid-rule-break hidden><b>04</b><span>BREAK：全員の全挑戦の合計ダメージで溜まる。満タンで以降の挑戦は全員ダメージ1.5倍</span></div>
              <div><b data-raid-rule-no>04</b><span data-raid-rule-rank>討伐ランク（チーム合計ダメージ）：B 15万（討伐）/ A 16.5万 / S 18万</span></div>
              <div data-rule-special hidden><b>05</b><span data-rule-special-reward></span></div>
              <div data-rule-special hidden><b>06</b><span>挑戦回数・募集は通常レイドと別。レイドリセット券も使える</span></div>
              <div data-rule-daily><b>05</b><span>討伐後、挑戦したメンバーは報酬を受け取れる。S ボスの欠片<i data-raid-rule-piece></i>／A 聖霊花(R)／B 進化素材ランダム2つ。一覧はRAID INFOの「報酬一覧」</span></div>
              <div data-rule-daily><b>06</b><span>累計討伐ボーナス：討伐した日数が節目に届くと結晶。30回ごとにくり返し、累計50回・100回は結晶100</span></div>
              <div data-rule-daily><b>07</b><span>ボスの欠片を集めると、そのボスを入手できる。</span></div>
              <div><b>08</b><span>公開レイドは全国のプレイヤーが参加できます（フレンド登録は不要）。</span></div>
            </div>
          </section>
        </div>
      </div>`;
    document.body.appendChild(root);
    applyRaidCanonicalSurfaces(root);
    bindRaidSurfaceObserver(root);

    root.querySelector('#daily-raid-back').addEventListener('click',()=>{
      if(root.dataset.raidView==='join'){ showEntryMode(); return; }
      close();
    });
    root.querySelector('#daily-raid-recruit-btn').addEventListener('click',startRecruiting);
    root.querySelector('#daily-raid-join-btn').addEventListener('click',showJoinList);
    root.querySelector('#daily-raid-refresh').addEventListener('click',showJoinList);
    root.querySelector('#daily-raid-members-refresh').addEventListener('click', async (event)=>{
      const btn=event.currentTarget;
      if(btn.disabled) return;
      btn.disabled=true;
      const label=btn.textContent;
      btn.textContent='更新中';
      try{
        const status=await fetchStatus();
        if(!status || !status.raid_id) throw new Error('レイド情報がありません');
        await hydrateMemberPanels(status);
        render(status);
        // 編成スナップショットも非同期取得する既存処理に任せる。
        if(typeof window.showToast==='function') window.showToast('レイド情報を更新しました');
      }catch(err){
        console.error('[raid] member status refresh failed',err);
        if(typeof window.showToast==='function') window.showToast('更新できませんでした');
        else alert('レイド情報を更新できませんでした。通信状態をご確認ください。');
      }finally{
        btn.disabled=false;
        btn.textContent=label;
      }
    });
    root.querySelector('#daily-raid-start').addEventListener('click',start);
    root.querySelector('#daily-raid-finalize-best').addEventListener('click',skipRemainingAttempts);
    root.querySelector('#daily-raid-recruit-cancel').addEventListener('click',cancelRecruitment);
    // build2161: 挑戦回数の横から、いつでもレイドリセット券を使える（1回以上挑戦済み・挑戦中でない・未討伐の時）
    root.querySelector('#daily-raid-reset-chip').addEventListener('click',()=>{ void useRaidResetTicket({ fromChip:true }); });

    const ruleModal=root.querySelector('#daily-raid-rule-modal');
    const ruleOpen=root.querySelector('#daily-raid-rule-open');
    const closeRuleModal=()=>{
      if(!ruleModal) return;
      ruleModal.hidden=true;
      ruleModal.setAttribute('aria-hidden','true');
      ruleModal.classList.remove('is-open');
    };
    const openRuleModal=()=>{
      if(!ruleModal) return;
      try{ syncRaidRuleText(ruleModal); }catch(_){}
      ruleModal.hidden=false;
      ruleModal.setAttribute('aria-hidden','false');
      requestAnimationFrame(()=>ruleModal.classList.add('is-open'));
    };
    if(ruleOpen) ruleOpen.addEventListener('click',openRuleModal);
    root.querySelectorAll('[data-raid-rule-close]').forEach(el=>el.addEventListener('click',closeRuleModal));
    root.addEventListener('keydown',e=>{
      if(e.key==='Escape' && ruleModal && !ruleModal.hidden){
        e.preventDefault();
        closeRuleModal();
      }
    });

    bindRaidSwipe(root);
    return root;
  }


  let raidSwipePage=0;

  function setRaidSwipePage(page, immediate){
    const root=document.getElementById('daily-raid-root');
    if(!root) return;
    const track=root.querySelector('#daily-raid-swipe-track');
    const tabs=[...root.querySelectorAll('.daily-raid-swipe-tab')];
    const dots=[...root.querySelectorAll('.daily-raid-swipe-indicator i')];
    page=Math.max(0,Math.min(1,Number(page)||0));
    raidSwipePage=page;
    if(track){
      track.style.transition=immediate?'none':'transform .32s cubic-bezier(.22,.78,.22,1)';
      track.style.transform=`translate3d(${-page*100}%,0,0)`;
      if(immediate){
        requestAnimationFrame(()=>{ track.style.transition='transform .32s cubic-bezier(.22,.78,.22,1)'; });
      }
    }
    tabs.forEach((tab,i)=>{
      const active=i===page;
      tab.classList.toggle('is-active',active);
      tab.setAttribute('aria-selected',active?'true':'false');
    });
    dots.forEach((dot,i)=>dot.classList.toggle('is-active',i===page));
  }

  function bindRaidSwipe(root){
    const viewport=root.querySelector('#daily-raid-swipe-viewport');
    if(!viewport || viewport.dataset.swipeBound==='1') return;
    viewport.dataset.swipeBound='1';

    root.querySelectorAll('.daily-raid-swipe-tab').forEach(tab=>{
      tab.addEventListener('click',()=>setRaidSwipePage(Number(tab.dataset.raidPage)||0,false));
    });

    let pointerId=null;
    let startX=0;
    let startY=0;
    let currentX=0;
    let currentY=0;
    let tracking=false;

    viewport.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse' && e.button!==0) return;
      if(e.target && e.target.closest && e.target.closest('button')) return;
      pointerId=e.pointerId;
      startX=currentX=e.clientX;
      startY=currentY=e.clientY;
      tracking=true;
      try{ viewport.setPointerCapture(pointerId); }catch(_){}
    });

    viewport.addEventListener('pointermove',e=>{
      if(!tracking || e.pointerId!==pointerId) return;
      currentX=e.clientX;
      currentY=e.clientY;
      const dx=currentX-startX;
      const dy=currentY-startY;
      if(Math.abs(dx)>8 && Math.abs(dx)>Math.abs(dy)*1.1 && e.cancelable){
        e.preventDefault();
      }
    });

    function finishSwipe(e){
      if(!tracking || (e && e.pointerId!==pointerId)) return;
      const dx=currentX-startX;
      const dy=currentY-startY;
      tracking=false;
      try{ viewport.releasePointerCapture(pointerId); }catch(_){}
      pointerId=null;
      if(Math.abs(dx)>=44 && Math.abs(dx)>Math.abs(dy)*1.15){
        setRaidSwipePage(raidSwipePage+(dx<0?1:-1),false);
      }else{
        setRaidSwipePage(raidSwipePage,false);
      }
    }

    viewport.addEventListener('pointerup',finishSwipe);
    viewport.addEventListener('pointercancel',finishSwipe);
    viewport.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft'){ e.preventDefault(); setRaidSwipePage(raidSwipePage-1,false); }
      if(e.key==='ArrowRight'){ e.preventDefault(); setRaidSwipePage(raidSwipePage+1,false); }
    });

    setRaidSwipePage(0,true);
  }

  function showOnly(which){
    const root=ensureRoot();
    root.dataset.raidView=String(which||'entry');
    const entry=root.querySelector('#daily-raid-entry');
    const join=root.querySelector('#daily-raid-join-select');
    const lobby=root.querySelector('#daily-raid-lobby');

    const apply=(el,name)=>{
      if(!el) return;
      const active=which===name;
      el.hidden=!active;
      el.setAttribute('aria-hidden',active?'false':'true');

      // Later component CSS uses display:flex!important for the lobby.
      // Inline important guarantees an inactive screen can never remain visible.
      if(active){
        el.style.removeProperty('display');
        el.style.removeProperty('visibility');
        el.style.removeProperty('pointer-events');
      }else{
        el.style.setProperty('display','none','important');
        el.style.setProperty('visibility','hidden','important');
        el.style.setProperty('pointer-events','none','important');
      }
    };

    apply(entry,'entry');
    apply(join,'join');
    apply(lobby,'lobby');
  }

  // build1813: レイドリセット券。本日の3回を終えた（未討伐・挑戦中でない）時、所持していれば
  //  「本日の3回終了」のボタンを「リセットして再挑戦」に変える。1〜2回目の途中で使う場合はアイテム画面から。
  let raidResetOwned=0;
  function canOfferResetTicket(status){
    const me=status&&status.me||{};
    const attempts=Math.max(0,Math.min(3,n(me.attempt_count)));
    const inBattle=!!me.attempt_started_at&&!me.attempt_finished_at;
    const cleared=!!(status&&status.status==='cleared')||(status&&status.raid_id&&n(status.current_hp)<=0);
    return !!(status&&status.raid_id)&&!isAdmin()&&raidResetOwned>0&&attempts>=3&&!inBattle&&!cleared;
  }
  function renderResetTicket(status){
    if(status&&status.raid_id&&ensureRoot().querySelector('#daily-raid-start')) render(status);
  }
  function refreshResetTicketCount(status){
    const T=window.ItemTickets;
    if(!T) return;
    T.fetchCounts().then(()=>{ raidResetOwned=T.getCount('raid_reset_ticket'); renderResetTicket(status||currentStatus); }).catch(()=>{});
  }
  async function useRaidResetTicket(opts){
    const T=window.ItemTickets;
    if(!T) return;
    const btn=ensureRoot().querySelector('#daily-raid-start');
    const chip=ensureRoot().querySelector('#daily-raid-reset-chip');
    if(btn) btn.disabled=true;
    if(chip) chip.disabled=true;
    const used=Math.max(0,Math.min(3,n(currentStatus&&currentStatus.me&&currentStatus.me.attempt_count)));
    try{
      const ok=await T.useRaidReset({slot:raidSlot,message:(isSpecial()?'【正月特別降臨】':'')+'本日のレイドの挑戦回数を 0 / 3 に戻します（いま '+used+' / 3 回挑戦済み）。\nこれまでの挑戦で共有HPへ反映済みのダメージはそのまま残ります。\nよろしいですか？'});
      raidResetOwned=T.getCount('raid_reset_ticket');
      if(ok){
        try{ const status=await fetchStatus(); if(status&&status.raid_id){ await hydrateMemberPanels(status); render(status); } }catch(_){}
      }
      if(currentStatus&&currentStatus.raid_id) render(currentStatus);
    }finally{ if(btn&&btn.dataset.resetTicket==='1') btn.disabled=false; if(chip) chip.disabled=false; }
  }
  // build2161: 挑戦回数の横のリセット券ボタン（1〜3回挑戦済みで使える）
  function canUseResetChip(status){
    const me=status&&status.me||{};
    const attempts=Math.max(0,Math.min(3,n(me.attempt_count)));
    const inBattle=!!me.attempt_started_at&&!me.attempt_finished_at;
    const cleared=!!(status&&status.status==='cleared')||(status&&status.raid_id&&n(status.current_hp)<=0);
    return !!(status&&status.raid_id)&&!isAdmin()&&raidResetOwned>0&&attempts>=1&&!inBattle&&!cleared;
  }
  function syncResetChip(status){
    const chip=ensureRoot().querySelector('#daily-raid-reset-chip');
    if(!chip) return;
    const show=canUseResetChip(status);
    chip.hidden=!show;
    const b=chip.querySelector('b');
    if(b) b.textContent='×'+raidResetOwned;
  }

  function updateAttemptOverview(status){
    const root=ensureRoot();
    const box=root.querySelector('#daily-raid-attempt-overview');
    const value=root.querySelector('#daily-raid-attempt-remaining');
    if(!box || !value) return;

    if(isAdmin()){
      value.textContent='∞';
      box.classList.remove('is-empty');
      syncResetChip(null);
      return;
    }

    const me=status&&status.me||{};
    const used=Math.max(0,Math.min(3,n(me.attempt_count)));
    const remaining=Math.max(0,3-used);
    value.textContent=String(remaining);
    box.classList.toggle('is-empty',remaining<=0);
    syncResetChip(status); // build2161
  }



  function bindRaidChromeNavigation(){
    const nav=document.getElementById('bottom-nav-shared');
    if(!nav || nav.dataset.raidCloseBound==='1') return;
    nav.dataset.raidCloseBound='1';
    nav.addEventListener('click',event=>{
      const item=event.target&&event.target.closest
        ? event.target.closest('.bottom-nav-item')
        : null;
      if(!item) return;
      const root=document.getElementById('daily-raid-root');
      if(root && root.getAttribute('aria-hidden')==='false'){
        close();
      }
    },true);
  }

  function showEntryMode(){ currentStatus=null; updateAttemptOverview(null); setRaidSwipePage(0,true); showOnly('entry'); }

  // ============================================================
  // build1561: 「挑戦中」のまま残った挑戦の復旧
  // 戦闘中にアプリが落ちて再開を破棄した場合などに、サーバー上で挑戦が終了せず
  // ロビーの「バトル開始」「残り挑戦をスキップ」が押せなくなるのを防ぐ。
  // ============================================================
  const RAID_PENDING_FINISH_KEY='zeraphia_raid_pending_finish_v1';
  const SHOOTING_RESUME_KEY='sasaphia_shooting_resume_v1';
  function readJson(key){ try{ const raw=localStorage.getItem(key); return raw?JSON.parse(raw):null; }catch(_){ return null; } }
  function removeKey(key){ try{ localStorage.removeItem(key); }catch(_){ } }
  function isShootingBattleOpenHere(){
    const root=document.getElementById('shooting-event-root');
    return !!(root&&root.classList.contains('open'));
  }
  function isOrphanedAttempt(status){
    if(!status||!status.raid_id||isAdmin()) return false;
    const me=status.me||{};
    const inBattle=!!me.attempt_started_at&&!me.attempt_finished_at;
    const cleared=status.status==='cleared'||n(status.current_hp)<=0;
    return inBattle&&!cleared&&!isShootingBattleOpenHere();
  }
  // 端末に残っている情報から、中断した挑戦のダメージを推定する。
  function getOrphanDamage(raidId){
    const pending=readJson(RAID_PENDING_FINISH_KEY);
    if(pending&&String(pending.raidId||'')===String(raidId||'')) return {damage:n(pending.damage),source:'pending'};
    const snap=readJson(SHOOTING_RESUME_KEY);
    const ctx=snap&&snap.raidContext;
    if(ctx&&String(ctx.raidId||'')===String(raidId||'')){
      const initial=Number(snap.raidInitialHp||ctx.currentHp||0);
      const bossHp=Number(snap.boss&&snap.boss.hp);
      const lapStart=Number(snap.raidLapStartHp||initial); // build1662: 周回をまたいだ分も含める
      const dmg=Number.isFinite(bossHp)&&lapStart>0?Number(snap.raidLapBase||0)+lapStart-bossHp:Number(snap.raidDamageDealt||0);
      return {damage:n(dmg),source:'resume'};
    }
    return {damage:0,source:'none'};
  }
  async function submitOrphanFinish(status,damage){
    const result=normalizeStatus(await submitDamage(damage));
    if(!result||result.ok===false) throw new Error(result&&result.message||'中断した挑戦を終了できませんでした');
    removeKey(RAID_PENDING_FINISH_KEY);
    const snap=readJson(SHOOTING_RESUME_KEY);
    if(snap&&snap.raidContext&&String(snap.raidContext.raidId||'')===String(status.raid_id||'')) removeKey(SHOOTING_RESUME_KEY);
    return result;
  }
  async function recoverOrphanedAttempt(status){
    const info=getOrphanDamage(status.raid_id);
    const me=status.me||{};
    const attemptNo=Math.max(1,Math.min(3,n(me.attempt_count)||1));
    const ok=confirm(
      `${attemptNo}回目の挑戦が「挑戦中」のまま残っています。\n\n`+
      (info.source==='none'
        ? 'この端末に記録が残っていないため、0 DAMAGE として終了します。\n'
        : `中断時点までの ${fmt(info.damage)} DAMAGE で終了します。\n`)+
      'BESTは今までの挑戦と比べて高い方が採用されます。\n'+
      '別の端末でこの挑戦を続けている場合は、そちらで終えてください。\n\nOK？'
    );
    if(!ok) return;
    const btn=document.getElementById('daily-raid-finalize-best');
    if(btn) btn.disabled=true;
    try{
      let result=await submitOrphanFinish(status,info.damage);
      const latest=await fetchStatus();
      if(latest) result=latest;
      currentStatus=result;
      await hydrateMemberPanels(result); render(result);
      refreshFriendHomeNotice();
      if(result&&(result.status==='cleared'||n(result.current_hp)<=0)){
        try{ window.dispatchEvent(new CustomEvent('sasaphia-daily-raid-cleared',{detail:result})); }catch(_){ }
        if(typeof window.refreshRaidClearRewardNotice==='function'){ try{ window.refreshRaidClearRewardNotice(); }catch(_){ } }
      }
    }catch(err){
      console.error('[raid] orphan attempt recovery failed',err);
      alert(err&&err.message?err.message:'中断した挑戦を終了できませんでした。');
      if(btn) btn.disabled=false;
    }
  }
  // 破棄時に送れなかった終了処理（保留キュー）は、ロビーを開いた時に自動で送る。
  let pendingFlushBusy=false;
  async function flushPendingFinish(status){
    if(pendingFlushBusy||!isOrphanedAttempt(status)) return status;
    const pending=readJson(RAID_PENDING_FINISH_KEY);
    if(!pending||String(pending.raidId||'')!==String(status.raid_id||'')) return status;
    pendingFlushBusy=true;
    try{
      await submitOrphanFinish(status,n(pending.damage));
      return normalizeStatus(await rpc('get_my_daily_raid_room',{p_user_id:uid()}))||status;
    }catch(err){ console.warn('[raid] pending finish flush failed',err); return status; }
    finally{ pendingFlushBusy=false; }
  }

  async function fetchStatus(){
    const userId=uid();
    if(!userId) throw new Error('ユーザーIDがありません');
    currentStatus=normalizeStatus(await rpc('get_my_daily_raid_room',{p_user_id:userId}));
    if(currentStatus&&currentStatus.raid_id) currentStatus=await flushPendingFinish(currentStatus);
    if(currentStatus&&currentStatus.raid_id) void fetchBestParties(currentStatus);
    return currentStatus;
  }

  async function showJoinList(){
    const root=ensureRoot(); showOnly('join');
    const list=root.querySelector('#daily-raid-room-list');
    list.innerHTML='<div class="daily-raid-room-empty raid-surface">募集中のレイドを確認中...</div>'; applyRaidCanonicalSurfaces(root);
    try{
      const rooms=normalizeStatus(await rpc('list_recruiting_friend_raids',{p_user_id:uid()}))||[];
      if(!Array.isArray(rooms)||!rooms.length){
        list.innerHTML='<div class="daily-raid-room-empty raid-surface"><strong>現在募集中のレイドはありません</strong><span>全国の誰かが「募集する」を選ぶと、ここに表示されます。</span></div>'; applyRaidCanonicalSurfaces(root);
        return;
      }
      list.innerHTML=rooms.map(room=>{
        const count=Math.max(1,n(room.member_count));
        const hp=n(room.current_hp), max=Math.max(1,n(room.max_hp)||100000);
        const pct=Math.max(0,Math.min(100,Math.round(hp/max*100)));
        // build2346: 募集しているモード（通常／超レイド）を参加前に表示。サーバーが raid_mode を返す時だけ
        const hasMode=supportsSuperRaid(room)&&!isSpecialRule2(), sup=isSuperRaid(room);
        const modeTag=hasMode?(sup?`<em class="drr-mode is-super">${superWord()}</em>`:'<em class="drr-mode">通常</em>'):'';
        return `<button type="button" class="daily-raid-room-card raid-surface${sup?' is-super':''}" data-room-id="${esc(room.raid_id)}" data-room-mode="${sup?'super':'normal'}">
          <div class="daily-raid-room-card-top"><span>HOST</span><strong>${modeTag}${esc(room.host_display_name||room.host_user_id||'PLAYER')}</strong><b>${count} / 4</b></div>
          <div class="daily-raid-room-card-hp"><i style="width:${pct}%"></i></div>
          <div class="daily-raid-room-card-bottom"><span>${fmt(hp)} / ${fmt(max)} HP</span><b>このレイドに参加</b></div>
        </button>`;
      }).join('');
      applyRaidCanonicalSurfaces(root);
      ensureSuperStyle();
      list.querySelectorAll('.daily-raid-room-card').forEach(btn=>btn.addEventListener('click',()=>{
        // build2346: 超レイドに参加する時は確認する
        if(btn.dataset.roomMode==='super'&&!confirm('このレイドは「超レイド」です。\n\n敵の攻撃力2倍・弾幕が速く多く、HPと討伐ランクの基準も2倍です（S 36万）。\nS討伐で'+sRewardText(SUPER_RAID.pieceCount)+' がもらえます。\n\n参加しますか？')) return;
        joinRoom(btn.dataset.roomId,btn);
      }));
    }catch(err){
      console.error('[raid] list failed',err);
      list.innerHTML='<div class="daily-raid-room-empty raid-surface"><strong>募集情報を取得できません</strong><span>'+esc(err&&err.message||'通信エラー')+'</span></div>'; applyRaidCanonicalSurfaces(root);
    }
  }

  async function startRecruiting(){
    const btn=document.getElementById('daily-raid-recruit-btn');
    // build2348: サーバーが超レイドに対応していれば、募集する時に通常／超を選ぶ
    let mode='normal';
    if((superRaidAvailable||isSpecial())&&!isSpecialRule2()&&!isAdmin()){
      // build2349: 選んだあと、もう一度確認する（募集後はその日のモードを変えられないため）
      for(;;){
        mode=await pickRecruitMode();
        if(!mode) return;
        const ok=mode==='super'
          ?confirm('「超レイド」で募集します。超レイドでいいですか？\n\n敵の攻撃力2倍・弾幕が速く多くなり、HPと討伐ランクの基準も2倍（S 36万）になります。\nS討伐で'+sRewardText(SUPER_RAID.pieceCount)+' がもらえます。\n\n募集したあとは、今日のモードを変えられません。')
          :confirm('「通常レイド」で募集します。通常でいいですか？\n\n募集したあとは、今日のモードを変えられません。');
        if(ok) break;
      }
    }
    if(btn) btn.disabled=true;
    try{
      let status;
      if(superRaidAvailable||isSpecial()){
        try{ status=normalizeStatus(await rpc('create_daily_raid_recruitment',{p_user_id:uid(),p_mode:mode})); }
        catch(err){
          if(isSpecial()||!isMissingRpc(err)) throw err;
          if(mode==='super') throw new Error('サーバーの更新が必要です（create_daily_raid_recruitment の p_mode が未適用）。');
          status=normalizeStatus(await rpc('create_daily_raid_recruitment',{p_user_id:uid()}));
        }
      }else{
        status=normalizeStatus(await rpc('create_daily_raid_recruitment',{p_user_id:uid()}));
      }
      if(status&&status.ok===false) throw new Error(status.message||'募集を開始できませんでした');
      currentStatus=status; await hydrateMemberPanels(status); render(status); refreshFriendHomeNotice();
    }catch(err){
      console.error('[raid] recruit failed',err); alert(err&&err.message?err.message:'募集を開始できませんでした。');
    }finally{ if(btn) btn.disabled=false; }
  }

  async function joinRoom(roomId,btn){
    if(!roomId) return;
    if(btn) btn.disabled=true;
    try{
      const status=normalizeStatus(await rpc('join_daily_raid_recruitment',{p_user_id:uid(),p_raid_id:roomId}));
      if(!status || status.ok===false) throw new Error(status&&status.message||'レイドへ参加できませんでした');
      currentStatus=status; await hydrateMemberPanels(status); render(status); refreshFriendHomeNotice();
    }catch(err){
      console.error('[raid] join failed',err); alert(err&&err.message?err.message:'レイドへ参加できませんでした。');
      await showJoinList();
    }finally{ if(btn) btn.disabled=false; }
  }

  async function cancelRecruitment(){
    if(!currentStatus || !currentStatus.is_host) return;
    const me=currentStatus.me||{};
    const members=Array.isArray(currentStatus.members)?currentStatus.members:[];
    const canCancel=members.length===1 && n(me.attempt_count)===0 && !me.attempt_started_at;
    if(!canCancel){
      alert('募集は、まだ誰も参加しておらず一度も挑戦していない場合のみ取り消せます。');
      return;
    }
    if(!confirm('このレイド募集を取り消しますか？')) return;
    const btn=document.getElementById('daily-raid-recruit-cancel');
    if(btn) btn.disabled=true;
    try{
      const result=normalizeStatus(await rpc('cancel_daily_raid_recruitment',{p_user_id:uid()}));
      if(!result || result.ok===false) throw new Error(result&&result.message||'募集を取り消せませんでした');
      currentStatus=null;
      showEntryMode();
      refreshFriendHomeNotice();
    }catch(err){
      console.error('[raid] cancel recruitment failed',err);
      alert(err&&err.message?err.message:'募集を取り消せませんでした。');
      try{
        const status=await fetchStatus();
        if(status&&status.raid_id){ await hydrateMemberPanels(status); render(status); }
      }catch(_){}
    }finally{ if(btn) btn.disabled=false; }
  }

  // build1562: 予測HPバー
  // 共有HPへの反映は従来どおり各メンバーの3回目終了時。まだ反映されていない
  // 暫定BESTを「反映待ち」としてバー上に重ね、戦闘直後から削った手応えを見せる。
  function ensureForecastStyle(){
    if(document.getElementById('daily-raid-forecast-style-v1562')) return;
    const style=document.createElement('style');
    style.id='daily-raid-forecast-style-v1562';
    style.textContent=`
      #daily-raid-root .daily-raid-lobby .daily-raid-hpbar > em{
        position:absolute!important;top:0!important;bottom:0!important;left:0;width:0;
        display:block!important;font-style:normal!important;
        background:repeating-linear-gradient(135deg,rgba(167,135,73,.55) 0 3px,rgba(255,250,236,.85) 3px 6px)!important;
        border-left:1px solid rgba(255,255,255,.9)!important;
        transition:left .45s ease,width .45s ease;
        animation:dailyRaidPendingPulse 1.6s ease-in-out infinite alternate;
        pointer-events:none;
      }
      #daily-raid-root .daily-raid-lobby .daily-raid-hpbar > em[hidden]{display:none!important}
      @keyframes dailyRaidPendingPulse{from{opacity:.62}to{opacity:1}}
      #daily-raid-root .daily-raid-hpforecast{
        display:flex;justify-content:space-between;align-items:baseline;gap:8px;
        margin-top:6px;font-family:"Noto Serif JP","Yu Mincho",serif;font-size:11px;letter-spacing:.06em;
        color:#7a5f3e;font-variant-numeric:tabular-nums;
      }
      #daily-raid-root .daily-raid-hpforecast[hidden]{display:none}
      #daily-raid-root .daily-raid-hpforecast b{font-weight:700;color:#5d4128}
      #daily-raid-root .daily-raid-hpforecast.is-lethal{color:#8b3a2c}
      #daily-raid-root .daily-raid-hpforecast.is-lethal b{color:#8b3a2c}
      @media (prefers-reduced-motion:reduce){#daily-raid-root .daily-raid-lobby .daily-raid-hpbar > em{animation:none;transition:none}}
    `;
    document.head.appendChild(style);
  }
  function getPendingRaidDamage(status){
    const members=Array.isArray(status&&status.members)?status.members:[];
    let pending=0;
    members.forEach(m=>{
      const attempts=Math.max(0,Math.min(3,n(m.attempt_count)));
      const reflected=attempts>=3&&!!m.attempt_finished_at;
      if(!reflected) pending+=n(m.best_damage);
    });
    return pending;
  }
  function renderForecast(root,status,hp,maxHp,cleared){
    ensureForecastStyle();
    const pendingEl=root.querySelector('#daily-raid-hppending');
    const box=root.querySelector('#daily-raid-hpforecast');
    if(!pendingEl||!box) return;
    const pending=cleared?0:getPendingRaidDamage(status);
    if(pending<=0){ pendingEl.hidden=true; box.hidden=true; box.classList.remove('is-lethal'); return; }
    const predicted=Math.max(0,hp-pending);
    pendingEl.hidden=false;
    box.hidden=true; box.classList.remove('is-lethal'); // build2175: 反映待ちの数字はTEAM GOALに集約
    if(true){
      pendingEl.style.left=`${(predicted/maxHp)*100}%`;
      pendingEl.style.width=`${(Math.min(hp,pending)/maxHp)*100}%`;
      return;
    }
    pendingEl.style.left=`${(predicted/maxHp)*100}%`;
    pendingEl.style.width=`${(Math.min(hp,pending)/maxHp)*100}%`;
    box.hidden=false;
    const lethal=predicted<=0;
    box.classList.toggle('is-lethal',lethal);
    const lapNow=status&&status.lap_mode?Math.max(1,n(status.lap)||1):0;
    box.innerHTML=lethal
      ? `<span>反映待ち −${fmt(pending)}</span><b>${lapNow>1?`${lapNow}周目突破圏内`:'討伐確定圏内'}</b>`
      : `<span>反映待ち −${fmt(pending)}</span><span>予測HP <b>${fmt(predicted)}</b></span>`;
    box.title=lethal?'全員の3回目終了（または残り挑戦のスキップ）で討伐されます':'各メンバーの3回目終了時にBESTが共有HPへ反映されます';
  }

  // build1563: 共有ブレイクゲージ / 討伐ランク
  // build2133: ランクはチーム合計ダメージだけで決める（ブレイクは条件にしない）。周回をまたいだ合計で判定。
  //  B＝15万（1周目討伐）／A＝20万／S＝25万。サーバーの clear_rank・報酬判定も同じ基準に合わせること。
  // build2176: 2026-11-25 0:00（日本時間）からBREAK廃止・A 16.5万 / S 18万。それより前は旧ルール（サーバーの切り替えと同時）
  const RAID_RULE_2176_AT=Date.parse('2026-11-25T00:00:00+09:00');
  function isRaidRule2176(){ return Date.now()>=RAID_RULE_2176_AT; }
  const RAID_RANK_OLD={B:150000,A:200000,S:250000}, RAID_RANK_NEW={B:150000,A:165000,S:180000}, RAID_RANK_SPECIAL2={B:150000,A:150000,S:180000};
  function curRankCuts(){ if(isSpecialRule2()) return RAID_RANK_SPECIAL2; const c=isRaidRule2176()?RAID_RANK_NEW:RAID_RANK_OLD; const k=raidRankScale||1; return k===1?c:{B:c.B*k,A:c.A*k,S:c.S*k}; }
  const RAID_RANK_DAMAGE={get B(){return curRankCuts().B;},get A(){return curRankCuts().A;},get S(){return curRankCuts().S;}};
  function manText(v){ return (v/10000).toString()+'万'; }
  const RANK_NOTE={get S(){return 'チーム合計'+manText(RAID_RANK_DAMAGE.S)+'ダメージ';},get A(){return 'チーム合計'+manText(RAID_RANK_DAMAGE.A)+'ダメージ'+(isSpecialRule2()?'（討伐）':'');},get B(){return 'チーム合計'+manText(RAID_RANK_DAMAGE.B)+'ダメージ（討伐）';},C:'討伐（旧基準）'};
  function rankCutsText(sep){ const c=RAID_RANK_DAMAGE; if(isSpecialRule2()) return 'A'+sep[0]+manText(c.A)+'（討伐）'+sep[1]+'S'+sep[0]+manText(c.S); return 'B'+sep[0]+manText(c.B)+'（討伐）'+sep[1]+'A'+sep[0]+manText(c.A)+sep[1]+'S'+sep[0]+manText(c.S); }
  function syncRaidRuleText(root){
    if(isSpecial()&&(root||document).querySelector('.daily-raid-entry-hero')) syncSlotTexts(ensureRoot());
    const r=root||document; const on=isRaidRule2176();
    const br=r.querySelector('[data-raid-rule-break]'); if(br) br.hidden=on;
    const no=r.querySelector('[data-raid-rule-no]'); if(no) no.textContent=on?'04':'05';
    const rk=r.querySelector('[data-raid-rule-rank]'); if(rk) rk.textContent='討伐ランク（チーム合計ダメージ）：'+rankCutsText([' ',' / ']);
    // 後ろの番号を詰める／戻す
    const grid=r.querySelector('.daily-raid-rule-modal-grid');
    if(grid){ let i=0; grid.querySelectorAll(':scope > div').forEach(d=>{ if(d.hidden) return; i++; const b=d.querySelector('b'); if(b) b.textContent=String(i).padStart(2,'0'); }); }
  }
  const RANK_NOTE_LAP=RANK_NOTE;
  function rankNote(status,rank){ return ((status&&status.lap_mode)?RANK_NOTE_LAP:RANK_NOTE)[rank]||''; }
  function rankOfDamage(total){
    const t=n(total);
    return t>=RAID_RANK_DAMAGE.S?'S':t>=RAID_RANK_DAMAGE.A?'A':t>=RAID_RANK_DAMAGE.B?'B':'';
  }
  function provisionalRank(status){
    if(!status||!status.first_kill) return '';
    return rankOfDamage(status.total_best)||'B';
  }
  function ensureBreakStyle(){
    if(document.getElementById('daily-raid-break-style-v1563')) return;
    const style=document.createElement('style');
    style.id='daily-raid-break-style-v1563';
    style.textContent=`
      /* HP枠は従来86px固定。予測HP・ブレイク行の分だけ中身に合わせて伸ばす（ボス画像は背面のまま）。 */
      #daily-raid-root .daily-raid-enemy-page .daily-raid-hpbox{flex:0 0 auto!important;height:auto!important;min-height:86px!important;max-height:none!important;overflow:visible!important}
      #daily-raid-root .daily-raid-break{display:grid;grid-template-columns:auto 1fr auto auto;align-items:center;gap:8px;margin-top:6px}
      #daily-raid-root .daily-raid-break[hidden]{display:none!important}
      #daily-raid-root .daily-raid-break small{font:600 9px/1 "Cinzel",serif;letter-spacing:.22em;color:#7a5f3e}
      #daily-raid-root .daily-raid-break-bar{position:relative;height:6px;min-width:40px;overflow:hidden;border:1px solid rgba(91,72,49,.42);background:rgba(92,76,56,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
      #daily-raid-root .daily-raid-break-bar > i{position:absolute;inset:0;transform-origin:left center;transform:scaleX(0);background:linear-gradient(90deg,#8d5b3a,#c0703f);transition:transform .5s ease}
      #daily-raid-root .daily-raid-break.is-broken .daily-raid-break-bar > i{background:linear-gradient(90deg,#b5442c,#e08a3c,#f3c35a);animation:dailyRaidBreakGlow 1.4s ease-in-out infinite alternate}
      @keyframes dailyRaidBreakGlow{from{filter:brightness(1)}to{filter:brightness(1.18)}}
      #daily-raid-root .daily-raid-break b{font:700 11px/1 "Cinzel",serif;color:#5d4128;font-variant-numeric:tabular-nums;min-width:30px;text-align:right}
      #daily-raid-root .daily-raid-break span{font:400 10.5px/1 "Noto Serif JP",serif;color:#7a5f3e;white-space:nowrap;font-variant-numeric:tabular-nums}
      #daily-raid-root .daily-raid-break.is-broken b,#daily-raid-root .daily-raid-break.is-broken span{color:#9a3f26}
      #daily-raid-root .drt-hp-lap{display:inline-block;margin-right:6px;padding:1px 6px;font:700 11px/1.3 "Noto Serif JP",serif;letter-spacing:.06em;color:#fff8e6;background:linear-gradient(180deg,#9a4a2c,#6e2c18);vertical-align:middle}
      #daily-raid-start .daily-raid-rank-chip{display:inline-block;margin-left:8px;padding:1px 7px;font:700 12px/1.3 "Cinzel",serif;letter-spacing:.06em;color:#fff8e6;background:linear-gradient(180deg,#c9922f,#9a6418)}
      @media (prefers-reduced-motion:reduce){#daily-raid-root .daily-raid-break.is-broken .daily-raid-break-bar > i{animation:none}}
    `;
    document.head.appendChild(style);
  }
  function renderBreakAndRank(root,status,cleared){
    ensureBreakStyle();
    const box=root.querySelector('#daily-raid-break');
    const hasBreak=!!status&&status.break_goal!=null;
    if(!box) return;
    // build2175: ルールはそのまま。表示は発動中だけ1行で（溜まっていく途中のゲージは出さない）
    syncRaidRuleText(root);
    // build2176: 11/25 0:00以降はBREAK廃止で常に非表示。それまではbuild2175と同じ（発動中だけ1行）
    box.hidden=isRaidRule2176()||!hasBreak||status.broken!==true;
    if(box.hidden) return;
    const dmg=n(status.break_damage), goal=Math.max(1,n(status.break_goal));
    const broken=status.broken===true;
    const pct=broken?100:Math.min(99,Math.floor(dmg/goal*100));
    box.classList.toggle('is-broken',broken);
    root.querySelector('#daily-raid-break-fill').style.transform=`scaleX(${broken?1:Math.min(1,dmg/goal)})`;
    root.querySelector('#daily-raid-break-pct').textContent=broken?'MAX':`${pct}%`;
    root.querySelector('#daily-raid-break-text').textContent=broken?(cleared?'ブレイク達成':'発動中 · 全員のダメージ ×1.5'):`ブレイクまで ${fmt(goal-dmg)}`;
    box.title=broken?'ブレイク中：以降の挑戦は全員の与ダメージ1.5倍':'全員の全挑戦の合計ダメージで溜まります。満タンでブレイク（以降の挑戦は全員ダメージ1.5倍）';
  }

  // build1780: チーム合計ダメージとランク到達ゲージ
  //  ランク基準（build2133）：B=チーム合計15万（討伐）/ A=20万 / S=25万。ブレイクは条件にしない
  //  ゲージは合計ダメージだけで埋まる3区画（〜C / C〜A / A〜S）。
  //  Bはダメージ条件がCと同じなので、2区画目の左端にラベルだけ置き、ブレイク済みなら点灯する。
  const RANK_STEPS=['B','A','S'];
  const RANK_SEGS=['B','A','S'];
  function getTeamTotalDamage(status){
    const members=Array.isArray(status&&status.members)?status.members:[];
    const sum=members.reduce((a,m)=>a+n(m.best_damage),0);
    return Math.max(sum,n(status&&status.total_best));
  }
  function teamRankOf(total){ return rankOfDamage(total); }
  // build2210: TEAM GOAL（モック準拠）。現在ランクの帯／次のランクまで あと◯pt／現在 ◯ / S pt／
  //  B・A・Sの目盛りゲージ（現在地ピン、実線＝反映済み・淡色＝反映待ち）／各ランクの状態（達成済み・現在のランク・目標ランク）／チーム合計と反映待ち
  const G4_LAUREL='<svg class="g4-laurel" viewBox="0 0 24 40" aria-hidden="true"><path d="M18 38C8 32 4 22 6 8" fill="none" stroke="currentColor" stroke-width="1.4"/>'+
    '<path d="M6 9c-3-2-3-5-1-7 2 2 2 5 1 7zM6 15c-4-1-5-4-4-7 3 1 4 4 4 7zM7 21c-4 0-6-3-5-6 3 0 5 3 5 6zM9 27c-4 1-6-2-6-5 3 0 5 2 6 5zM12 32c-3 2-6 0-7-3 3-1 6 0 7 3z" fill="currentColor"/></svg>';
  function ensureTeamRankCard(root){
    let card=root.querySelector('#daily-raid-teamrank');
    const box=root.querySelector('.daily-raid-hpbox');
    const anchor=root.querySelector('.daily-raid-hpbox .drt-hp-card');
    if(box) box.classList.add('has-goal2');
    if(card){
      if(anchor&&card.nextElementSibling!==anchor) anchor.insertAdjacentElement('beforebegin',card);
      return card;
    }
    if(!anchor) return null;
    card=document.createElement('div');
    card.className='drt-rank-card drt-goal-card drt-goal4';
    card.id='daily-raid-teamrank';
    const medal=r=>`<img class="zr-rank-emblem" src="images/rank_medal_${r.toLowerCase()}.webp?v=2249" alt="${r}" decoding="async" data-keep-src>`; // build2249: ゲージの目印は紋章だと小さく見づらいので、ランク文字だけの画像（S虹・A金・B銀・C銅・Eシャンパン）
    card.innerHTML=`
      <div class="g4-ribbon"><span class="g4-laurel-wrap is-l">${G4_LAUREL}</span><div class="g4-plate"><span>現在ランク</span><b data-g4-rank>—</b></div><span class="g4-laurel-wrap is-r">${G4_LAUREL}</span></div>
      <div class="g4-next" data-g4-next></div>
      <div class="g4-now" data-g4-now></div>
      <div class="g4-scale">
        <div class="g4-bar"><i data-g4-done></i><s data-g4-pend></s>${['B','A','S'].map(r=>`<u data-g4-tick="${r}"></u>`).join('')}<span class="g4-pin" data-g4-pin><em>現在地</em></span></div>
        <div class="g4-marks">${['B','A','S'].map(r=>`<div class="g4-mark" data-g4-mark="${r}">${medal(r)}<b></b></div>`).join('')}</div>
        <div class="g4-states">${['B','A','S'].map(r=>`<span data-g4-state="${r}"></span>`).join('')}</div>
      </div>
      <div class="g4-total"><span class="g4-total-main"><small>チーム合計</small><b data-g4-total></b><small>pt</small></span><span class="g4-pending" data-g4-pending></span></div>`;
    anchor.insertAdjacentElement('beforebegin',card);
    return card;
  }
  // build2175: いま自分が何をすればいいか（1行）
  function goalNextText(status){
    if(!status||!status.raid_id) return '';
    const me=status.me||{};
    const members=Array.isArray(status.members)?status.members:[];
    const attempts=Math.max(0,Math.min(3,n(me.attempt_count)));
    const inBattle=!!me.attempt_started_at&&!me.attempt_finished_at;
    const cleared=status.status==='cleared'||n(status.current_hp)<=0&&!status.lap_mode;
    if(isAdmin()) return '管理者テスト中（記録には反映されません）';
    if(status.status==='cleared'){
      if(isRankRewardClaimable(status)) return '討伐完了！ 下のボタンで報酬を受け取れます';
      return 'RAID CLEAR'+(status.clear_rank?' · RANK '+status.clear_rank+' 確定':'');
    }
    if(inBattle) return 'あなたは挑戦中です';
    if(attempts<3) return 'あなたの挑戦：残り '+(3-attempts)+' 回';
    const waiting=members.filter(m=>String(m.user_id||'')!==uid()&&!(Math.min(3,n(m.attempt_count))>=3&&m.attempt_finished_at));
    if(waiting.length){
      const names=waiting.slice(0,2).map(m=>m.display_name||'プレイヤー').join('・')+(waiting.length>2?' ほか':'');
      return 'あとは仲間の挑戦待ち（'+names+'）';
    }
    return cleared?'RAID CLEAR':'ランク確定を待っています';
  }
  function renderTeamRank(root,status){
    const card=ensureTeamRankCard(root);
    if(!card) return;
    const total=getTeamTotalDamage(status);
    const rank=teamRankOf(total);
    const cuts=RAID_RANK_DAMAGE;
    const confirmed=!!(status&&status.status==='cleared');
    const pending=confirmed?0:Math.min(total,getPendingRaidDamage(status));
    const done=Math.max(0,total-pending);
    const two=isSpecialRule2(), steps=two?['A','S']:['B','A','S']; // 特別降臨の新ルールはAとSだけ
    card.querySelectorAll('[data-g4-tick="B"],[data-g4-mark="B"],[data-g4-state="B"]').forEach(el=>{ if(two) el.style.setProperty('display','none','important'); else el.style.removeProperty('display'); });
    // 目盛りは B・A・S を見やすい間隔で置く（0〜Bは左端の短い区間、B〜A・A〜Sは同じ幅）
    const P=two?{B:.5,A:.5,S:.95}:{B:.15,A:.55,S:.95};
    const pos=v=>{
      v=Math.max(0,Number(v)||0);
      if(v<=cuts.B) return P.B*v/Math.max(1,cuts.B);
      if(v<=cuts.A) return P.B+(P.A-P.B)*(v-cuts.B)/Math.max(1,cuts.A-cuts.B);
      if(v<=cuts.S) return P.A+(P.S-P.A)*(v-cuts.A)/Math.max(1,cuts.S-cuts.A);
      return Math.min(1,P.S+(1-P.S)*(v-cuts.S)/Math.max(1,(cuts.S-cuts.A)/2));
    };
    const pct=v=>(v*100).toFixed(2)+'%';
    card.querySelector('[data-g4-rank]').textContent=rank||'—';
    card.classList.toggle('is-norank',!rank);
    card.classList.toggle('is-s',rank==='S');
    const target=steps.find(r=>total<cuts[r]);
    const next=card.querySelector('[data-g4-next]');
    next.innerHTML=target
      ?`<b class="g4-next-rank">${target}</b><span>ランクまで　あと</span><b class="g4-next-num">${fmt(cuts[target]-total)}</b><small>pt</small>`
      :`<b class="g4-next-rank">S</b><span>ランク${confirmed?'達成':'到達'}！</span>`;
    card.querySelector('[data-g4-now]').innerHTML=`<span>現在</span><b>${fmt(total)}</b><span>/ ${fmt(cuts.S)} pt</span>`;
    const pDone=pos(done), pTot=pos(total);
    const dEl=card.querySelector('[data-g4-done]'), pEl=card.querySelector('[data-g4-pend]');
    dEl.style.width=pct(pDone);
    pEl.style.left=pct(pDone); pEl.style.width=pct(Math.max(0,pTot-pDone)); pEl.hidden=pTot-pDone<=0.0005;
    const pin=card.querySelector('[data-g4-pin]');
    pin.style.left=pct(pTot); pin.hidden=total<=0;
    steps.forEach(r=>{
      const x=pct(P[r]);
      const t=card.querySelector(`[data-g4-tick="${r}"]`); t.style.left=x; t.classList.toggle('is-done',total>=cuts[r]);
      const m=card.querySelector(`[data-g4-mark="${r}"]`); m.style.left=x; m.classList.toggle('is-done',total>=cuts[r]);
      m.querySelector('b').textContent=fmt(cuts[r]);
      const st=card.querySelector(`[data-g4-state="${r}"]`);
      const reached=total>=cuts[r];
      const kind=r===rank?'current':reached?'done':r===target?'target':'locked';
      st.className='g4-state is-'+kind;
      st.innerHTML=kind==='done'?'<i>✓</i>達成済み':kind==='current'?'現在のランク':kind==='target'?'目標ランク':'未到達';
    });
    // 状態の帯は、隣り合う目盛りの中間で区切る
    const m1=(P.B+P.A)/2, m2=(P.A+P.S)/2;
    card.querySelector('.g4-states').style.gridTemplateColumns=two?`${m2}fr ${1-m2}fr`:`${m1}fr ${m2-m1}fr ${1-m2}fr`;
    card.querySelector('[data-g4-total]').textContent=fmt(total);
    const pend=card.querySelector('[data-g4-pending]');
    pend.hidden=!(pending>0);
    pend.innerHTML=pending>0?`<small>反映待ち</small><b>${fmt(pending)}</b>`:'';
    card.title='全員のBESTダメージの合計（3回目終了前の分も含む）。'+rankCutsText(['：','／']);
  }

  // build1566: HP枠が伸びたとき、下端固定のページ切替インジケータが重ならないよう追従させる。
  function syncSwipeIndicatorPosition(){
    const root=document.getElementById('daily-raid-root');
    if(!root) return;
    const ind=root.querySelector('.daily-raid-swipe-indicator');
    const box=root.querySelector('.daily-raid-enemy-page .daily-raid-hpbox');
    const actions=root.querySelector('.daily-raid-actions');
    if(!ind||!box) return;
    ind.style.removeProperty('bottom');
    ind.style.removeProperty('visibility');
    if(!box.offsetParent||!ind.offsetParent) return;
    const gap=4;
    const boxBottom=box.getBoundingClientRect().bottom;
    const indRect=ind.getBoundingClientRect();
    if(indRect.top>=boxBottom+gap) return; // 重なっていなければ従来位置のまま
    // HP枠とボタンの間の隙間の中央へ。隙間が足りなければ隠す（上部タブでページは分かる）。
    const limit=actions&&actions.offsetParent?actions.getBoundingClientRect().top:window.innerHeight;
    const room=limit-boxBottom;
    if(room<indRect.height+gap*2){ ind.style.setProperty('visibility','hidden','important'); return; }
    const targetTop=boxBottom+(room-indRect.height)/2;
    const base=parseFloat(getComputedStyle(ind).bottom)||0;
    ind.style.setProperty('bottom',`${Math.max(0,base-(targetTop-indRect.top))}px`,'important');
  }
  let swipeIndicatorBound=false;
  function scheduleSwipeIndicatorSync(){
    requestAnimationFrame(()=>requestAnimationFrame(syncSwipeIndicatorPosition));
    if(!swipeIndicatorBound){
      swipeIndicatorBound=true;
      window.addEventListener('resize',()=>requestAnimationFrame(syncSwipeIndicatorPosition));
      if(document.fonts&&document.fonts.ready) document.fonts.ready.then(syncSwipeIndicatorPosition).catch(()=>{});
    }
  }

  // ============================================================
  // build1567: 討伐ランク報酬
  // ============================================================
  const RAID_REWARD_ITEM={
    coin:{name:'コイン',img:'images/icon_coin.webp'},
    gem:{name:'結晶',img:'images/icon_gem.webp'},
    meilin_omikuji_ticket:{name:'焔羊のおみくじ券',img:'images/item_meilin_omikuji.webp'}, // build2542
    level_exp_large:{name:'強化素材・金',img:'images/item_exp_gold.webp'},
    level_exp_medium:{name:'強化素材・銀',img:'images/item_exp_silver.webp'},
    kyoumei_stone:{name:'共鳴石',img:'images/item_kyoumeistone.webp'},
    flower_r:{name:'聖霊花(R)',img:'images/item_flower_r.webp'},
    shinju_nutrition:{name:'聖樹の息吹',img:'images/shinju_aura.webp'},
    flower_sr:{name:'聖霊花(SR)',img:'images/item_flower_sr.webp'},
    special_stage_ticket:{name:'Special Ticket -ノア-',img:'images/special_stage_ticket.webp'},
    soul_vessel_fire:{name:'魂の器(火)',img:'images/item_soul_vessel_fire.webp'},
    soul_vessel_aqua:{name:'魂の器(水)',img:'images/item_soul_vessel_aqua.webp'},
    soul_vessel_wood:{name:'魂の器(木)',img:'images/item_soul_vessel_wood.webp'},
    soul_vessel_dark:{name:'魂の器(闇)',img:'images/item_soul_vessel_dark.webp'},
    soul_vessel_light:{name:'魂の器(光)',img:'images/item_soul_vessel_light.webp'},
    // build1573: 受け取り時に共鳴石・魂の器(5属性)から抽選される枠（一覧表示用）
    raid_random_evo:{name:'進化素材ランダム',img:'images/item_kyoumeistone.webp',note:'共鳴石・魂の器から抽選'}
  };
  function isRankRewardClaimable(status){
    const r=status&&status.rank_reward;
    if(!r||isAdmin()) return false;
    return !!((r.eligible&&!r.claimed)||n(r.unclaimed_count)>0);
  }

  // ============================================================
  // build1568: 日替わりボス / 累計討伐 / 欠片
  // ボスを追加するときは、ここ・shooting_enemies.js・サーバーの daily_raid_boss_master の3か所。
  // ============================================================
  const RAID_BOSS_DEFS={
    // lobbyBg: ロビー全面の背景（背景＋ボスの絵を1枚で描いたもの）。bg_raid_01.webp と同サイズ・同構図で用意する。
    sigma:{name:'テスト',line:'―これより、調査を開始する。',lobbyBg:'images/bg_raid_01.webp',lobbyImage:'images/raid_enemy_01_battle.webp',banner:'images/raid_banner_sigma.webp',enemyId:'shooting_raid_test',pieceImage:'images/raid_piece_test.webp',
      // build2137: RAID INFO のギミック説明
      gimmicks:[
        {name:'弾幕レーザー',desc:'扇状の弾幕に、ときどき赤紫の直線の即死レーザーを混ぜて撃ってくる。当たると即戦闘不能。'},
        {name:'降機',desc:'PHASE3で飛行船を降り、本体が高速で動き回る。3方向レーザー、突進、上空からの強襲を使い、乗り捨てた飛行船も極太レーザーで追ってくる。'},
      ]},
    shien:{name:'シエン',line:'霞の果てで、待つ。',lobbyBg:'images/bg_raid_02.webp?v=1572',lobbyImage:'images/raid_enemy_02_battle.webp',banner:'images/raid_banner_shien.webp',enemyId:'shooting_raid_shien',pieceImage:'images/raid_piece_shien.webp',
      // build2137: RAID INFO のギミック説明
      gimmicks:[
        {name:'斬撃',desc:'予告ありの斬撃攻撃。PHASEが進むほど速くなる。'},
        {name:'霞化',desc:'分身している間は霞となり、すべての攻撃がすり抜ける。'},
        {name:'出血',desc:'斬撃を受けると出血し、毎秒最大HPの3%を失う。キャラを交代すると止まる。'},
      ]},
    camilla:{name:'カミラ',line:'骨になるまで、愛してあげる。',lobbyBg:'images/bg_raid_03.webp',lobbyImage:'images/raid_enemy_03_battle.webp',banner:'images/raid_banner_camilla.webp',enemyId:'shooting_raid_camilla',pieceImage:'images/raid_piece_camilla.webp',
      // build2137: RAID INFO のギミック説明
      gimmicks:[
        {name:'属性バリア',desc:'弱点属性以外の攻撃を無効化する。'},
        {name:'蜘蛛の巣レーザー',desc:'予告のあと、巣の形にレーザーが走る。PHASE2からは赤紫の即死の巣が混ざる（DANGERの予告あり）。'},
        {name:'捕縛罠',desc:'足元に罠を仕掛ける。罠の上にいると捕縛され、しばらく動けなくなる。'},
        {name:'子蜘蛛',desc:'子蜘蛛が張り付いてHPを吸い、ボスを回復する。キャラを交代すると振り払える。'},
        {name:'大蜘蛛',desc:'火の属性バリアをまとう大きな蜘蛛（水属性のみ有効）。子蜘蛛より硬く、張り付くと2倍吸う。各ゲージで出現（3ゲージ目は2体）。'},
      ]},
    // build2119: ネリサ（水属性）。ステージ名「水底の暗躍者」（shooting_enemies.js raidStageTitle）。
    nerisa:{name:'ネリサ',line:'光すら届かない、絶望の底。',lobbyBg:'images/bg_raid_04.webp',lobbyImage:'images/raid_enemy_04_battle.webp',banner:'images/raid_banner_nerisa.webp',enemyId:'shooting_raid_nerisa',pieceImage:'images/raid_piece_nerisa.webp',
      // build2135: RAID INFO に出すギミック説明（ボスごと。未設定のボスは欄を出さない）
      gimmicks:[
        {name:'属性バリア',desc:'弱点属性以外の攻撃を無効化する。'},
        {name:'ヴェール',desc:'すべての攻撃を無に帰す防御。爆風判定のある攻撃を当てると、ヴェールが爆散して剥がれる。'},
        {name:'液状分裂',desc:'ネリサの固有ギミック。1撃300ダメージ以上の攻撃を食らうと、分裂する。分身体は最大2体まで召喚する。'},
      ]},
    // build2361 / build2362: アジュラ（光）。嗤う死神。第一形態は髑髏の盾（300HIT・反射）→ 従者「骸骨パペット」を召喚。
    //  絵：bg_raid_05.webp（ロビー背景）/ raid_enemy_05_battle.webp（戦闘）/ raid_enemy_05_battle_start.webp（開始）/ raid_azura_shield.webp（盾）
    //      raid_azura_puppet_battle.webp（骸骨パペット）/ raid_piece_azura.webp（欠片）/ raid_banner_azura.webp（バナー：未作成）
    azura:{name:'アジュラ',line:'終わりの音が、近づいてくる。',lobbyBg:'images/bg_raid_05.webp',lobbyImage:'images/raid_enemy_05_battle.webp',banner:'images/raid_banner_azura.webp',enemyId:'shooting_raid_azura',pieceImage:'images/raid_piece_azura.webp',
      gimmicks:[
        {name:'属性結界',desc:'闇属性の攻撃だけが通る。'},
        {name:'髑髏の盾',desc:'戦闘開始時と、各ゲージの開始時に張る。300HITで砕ける。盾の間はダメージが入らず、弾はすべて入射角どおりに跳ね返る（反射弾に当たると被弾）。レーザーや斬撃など弾以外は反射しない。'},
        {name:'超速移動',desc:'予告のあと、遠く・前後へ一瞬で移る。'},
        {name:'横レーザー',desc:'3つの高さに予告のあと、→←→の順に横レーザーが走る。'},
        {name:'遮蔽壁',desc:'PHASE2から。自機とボスの間に光の壁が現れ、こちらの弾を止める。貫通する弾（PIERCING・SHOTGUNなど）は壁を抜ける。'},
        {name:'即死弾',desc:'PHASE2から。自機を狙う即死弾と、左右の壁を跳ねながらジグザグに落ちてくる即死弾。'},
        {name:'ブラックホール',desc:'PHASE3から。中央に現れて3秒間吸い寄せ、そのあと中央に縦レーザー（500ダメージ）。'},
        {name:'霊体化',desc:'行動停止・時間停止などで縛られると、すぐ透明になって抜け出し、別の場所へ移る（1秒間は攻撃がすり抜ける）。抜けたあと6秒間は束縛が効かない。'},
        {name:'骸骨パペット',desc:'ゲージごとに1体ずつ増える従者（最大3体）。属性バリアなし（どの属性でも倒せる）。呪詛（移動速度50%・4秒）と、自機を狙う高速レーザー。出現から10秒で消滅する。10秒以内に倒すとレイドの制限時間が20秒延びる（1回の挑戦で最大＋120秒）。消滅しても倒しても、30秒後に蘇生。'},
      ]},
    // build2542: 正月特別降臨「焔羊の眠り姫 メイリン」（火・12/31〜1/4・通常レイドとは別枠）。戦い方は js/meilin_battle.js、おみくじは js/meilin_omikuji.js
    meilin:{name:'メイリン',line:'羊が一匹……ふふ、おやすみなさい。',lobbyBg:'images/bg_raid_06b.webp',lobbyImage:'images/raid_enemy_06_battle.webp',banner:'images/raid_banner_meilin.webp',enemyId:'shooting_raid_meilin',
      gimmicks:[
        {name:'属性バリア',desc:'水属性の攻撃だけが通る。剥がしても、灯の子羊が5秒ごとに駆けつけて張り直す。'},
        {name:'プレッシャー',desc:'メイリンは中央から動かない。近づくと突き飛ばされる。'},
        {name:'遮蔽壁',desc:'2枚の光の壁が前後に揺れ、こちらの弾を止める。貫通する弾やレーザーは通り抜ける。'},
        {name:'拘束耐性',desc:'吸い寄せと行動停止が効かない。ダメージは通る。'},
        {name:'炎の羊',desc:'羊が自機に向かってくる。当たると3秒間眠って動けなくなる（連打すると早く起きる）。当たる前に倒せば消える。'},
        {name:'流星',desc:'炎の弾を8個まわりにため、自機めがけて次々に高速で撃ち出す。チハヤの墨で防げる。'},
        {name:'炎の輪',desc:'切れ目のある炎の輪が広がる。PHASEが進むほど輪が増える。'},
        {name:'燃える突進',desc:'帯の予告のあと、大きな羊になって突っ込む。PHASE2からは画面の端で跳ね返る。チハヤの墨の壁にぶつけると4秒ふらつく。'},
        {name:'10連メテオ',desc:'PHASE3から。WARNINGのあと、10個の炎を次々に撃ち込む。1発1000ダメージ。横に動き続けて避けるか、チハヤの墨で防ぐ。'},
        {name:'目覚め',desc:'PHASE3から。3回跳ね返る「跳弾突進」と、影を追って4回降ってくる「空から踏みつけ」を使う。'},
      ]},
    // boss3:{name:'',line:'',lobbyBg:'images/bg_raid_03.webp',lobbyImage:'images/raid_enemy_03_battle.webp',enemyId:'shooting_raid_boss3',pieceImage:'images/raid_piece_boss3.webp'},
  };
  // build1711: レイドボスの欠片。アイテム名は「〇〇の欠片」、画像は images/raid_piece_<キャラ名>.webp に統一。
  //  サーバーのアイテムIDに piece（または fragment）とボス名（sigma/test・shien・camilla）が含まれていれば欠片として扱う。
  //  アイテム画面（item_management.js）からも window.getRaidPieceItemMeta で同じ定義を使う。
  const RAID_PIECE_KEYS=[
    { re:/sigma|test/i,  key:'test',    name:'テスト', bossKey:'sigma'   },
    { re:/shien/i,       key:'shien',   name:'シエン', bossKey:'shien'   },
    { re:/camilla/i,     key:'camilla', name:'カミラ', bossKey:'camilla' },
    { re:/nerisa/i,      key:'nerisa',  name:'ネリサ', bossKey:'nerisa'  },
    { re:/azura/i,       key:'azura',   name:'アジュラ', bossKey:'azura' }, // build2361
  ];
  const RAID_PIECE_NEED=10; // build2235: 欠片の必要数（サーバー側でも同じ値で判定）
  function getRaidPieceItemMeta(itemId){
    const id=String(itemId||'');
    if(!/piece|fragment/i.test(id) || /noah/i.test(id)) return null;
    const hit=RAID_PIECE_KEYS.find(k=>k.re.test(id));
    if(!hit) return null;
    return {
      id, name:hit.name+'の欠片', shortName:hit.name+'の欠片',
      img:'images/raid_piece_'+hit.key+'.webp',
      // build2235: どの日でもアイテム画面から交換できる（bossKey＝サーバーのボスキー、need＝必要数）
      bossKey:hit.bossKey, charaName:hit.name, need:RAID_PIECE_NEED,
      desc:'デイリーレイドのSランク討伐で手に入る、'+hit.name+'の欠片。'+RAID_PIECE_NEED+'個集めると、'+hit.name+'と交換できる。'
    };
  }
  window.getRaidPieceItemMeta=getRaidPieceItemMeta;
  function rewardItemMeta(itemId){
    return RAID_REWARD_ITEM[itemId] || getRaidPieceItemMeta(itemId) || {name:itemId,img:''};
  }

  function getBossDef(status){
    const key=status&&status.boss&&status.boss.key||'sigma';
    const def=RAID_BOSS_DEFS[key]||RAID_BOSS_DEFS.sigma;
    return Object.assign({key},def,{name:(status&&status.boss&&status.boss.name)||def.name});
  }
  function registerPieceItem(status){
    const b=status&&status.boss;
    if(!b||!b.piece_item_id) return;
    const def=getBossDef(status);
    const pm=getRaidPieceItemMeta(b.piece_item_id);
    RAID_REWARD_ITEM[b.piece_item_id]={name:`${def.name}の欠片`,img:(pm&&pm.img)||def.pieceImage||''};
  }
  // build1576: ロビー表示時に前のボス（既定のSIGMA）が一瞬映らないよう、
  // その日のボスを端末に覚えておき、通信前に即反映する。分からない時は通信が終わるまで伏せる。
  const RAID_BOSS_CACHE_KEY='zeraphia_raid_today_boss_v1';
  function jstDay(){
    try{ return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
    catch(_){ return new Date(Date.now()+9*3600e3).toISOString().slice(0,10); }
  }
  function readCachedBoss(){
    // 通常レイド用。特別降臨の画面では使わない
    const c=readJson(RAID_BOSS_CACHE_KEY);
    return c&&c.day===jstDay()&&c.key&&RAID_BOSS_DEFS[c.key]?c:null;
  }
  function writeCachedBoss(boss){
    if(!boss||!boss.key||boss.key===SPECIAL_BOSS.key) return; // 特別降臨は、ホームの通常レイドのバナーに影響させない
    try{ localStorage.setItem(RAID_BOSS_CACHE_KEY,JSON.stringify({day:jstDay(),key:boss.key,name:boss.name||''})); }catch(_){ }
    try{ applyRaidHomeBanner(); }catch(_){ }
  }

  // ============================================================
  // build1594: ホーム上部のレイドバナーを、その日のボスのバナーへ自動で切り替える
  // ============================================================
  function getRaidHomeBannerImage(fallback){
    const c=readCachedBoss();
    const def=c&&RAID_BOSS_DEFS[c.key];
    return (def&&def.banner)||fallback||null;
  }
  function applyRaidHomeBanner(){
    const src=getRaidHomeBannerImage(null);
    if(!src) return;
    // build2119: ボス別バナーが未配置（404）なら共通バナーに戻す
    document.querySelectorAll('img[data-raid-banner]').forEach(img=>{
      if(img.getAttribute('src')===src) return;
      img.onerror=function(){ img.onerror=null; if(img.getAttribute('src')!=='images/raid_banner_01.webp') img.setAttribute('src','images/raid_banner_01.webp'); };
      img.setAttribute('src',src);
    });
  }
  let raidBannerRefreshing=false;
  async function refreshRaidHomeBanner(attempt){
    attempt=Number(attempt||0);
    applyRaidHomeBanner();
    if(readCachedBoss()||raidBannerRefreshing) return;
    if(!uid()||!window.zsSupabase||typeof window.zsSupabase.rpc!=='function'){
      if(attempt<12) setTimeout(()=>refreshRaidHomeBanner(attempt+1),2500);
      return;
    }
    raidBannerRefreshing=true;
    try{
      const boss=await fetchTodayBoss();
      if(boss) writeCachedBoss(boss);
      else if(attempt<3) setTimeout(()=>refreshRaidHomeBanner(attempt+1),5000);
    }finally{ raidBannerRefreshing=false; }
  }
  window.getRaidHomeBannerImage=getRaidHomeBannerImage;
  window.refreshRaidHomeBanner=refreshRaidHomeBanner;
  function ensureBossPendingStyle(){
    if(document.getElementById('daily-raid-boss-pending-style-v1576')) return;
    const st=document.createElement('style');
    st.id='daily-raid-boss-pending-style-v1576';
    st.textContent=`
      #daily-raid-root.raid-boss-pending{background-image:linear-gradient(180deg,#f3f2f5,#e9e8ec)!important}
      #daily-raid-root .daily-raid-hero-copy,
      #daily-raid-root .daily-raid-enemy-page img,
      #daily-raid-root .daily-raid-hero img{transition:opacity .22s ease}
      #daily-raid-root.raid-boss-pending .daily-raid-hero-copy,
      #daily-raid-root.raid-boss-pending .daily-raid-enemy-page img,
      #daily-raid-root.raid-boss-pending .daily-raid-hero img,
      #daily-raid-root.raid-boss-pending .daily-raid-entry-hero{opacity:0!important}
      #daily-raid-root .daily-raid-entry-hero{transition:opacity .22s ease}
    `;
    document.head.appendChild(st);
  }
  async function fetchTodayBoss(){
    try{
      const r=normalizeStatus(await rpc('get_daily_raid_today_boss',{p_user_id:uid()},'daily'),true);
      return r&&r.key?r:null;
    }catch(err){
      if(!isMissingRpc(err)) console.warn('[raid] today boss failed',err);
      return null;
    }
  }
  // build2135: RAID INFO の先頭にボスのギミック説明を出す
  function renderBossGimmicks(root,def){
    const page=root.querySelector('.daily-raid-info-page');
    if(!page) return;
    let box=page.querySelector('.daily-raid-gimmicks');
    const list=Array.isArray(def&&def.gimmicks)?def.gimmicks:[];
    if(!list.length){ if(box) box.hidden=true; return; }
    if(!box){
      box=document.createElement('section');
      box.className='daily-raid-gimmicks raid-surface';
      page.insertBefore(box,page.firstChild);
    }
    const sig=def.key+':'+list.length;
    box.hidden=false;
    if(box.dataset.sig===sig) return;
    box.dataset.sig=sig;
    // build2138: 最初はたたむ（ギミック名だけ）。見出しをタップで全文を開閉。
    box.classList.remove('is-open');
    box.innerHTML=`<button type="button" class="drg-head" aria-expanded="false">`+
        `<span class="daily-raid-section-title"><span><small>BOSS GIMMICK</small><span>${esc(def.name)}のギミック</span></span></span>`+
        `<i class="drg-chev" aria-hidden="true"></i></button>`+
      `<div class="drg-names">${list.map(g=>`<em>${esc(g.name)}</em>`).join('')}</div>`+
      `<div class="drg-body">${list.map(g=>`<div class="drg-row"><b>${esc(g.name)}</b><p>${esc(g.desc)}</p></div>`).join('')}</div>`;
    const head=box.querySelector('.drg-head');
    head.addEventListener('click',()=>{
      const open=!box.classList.contains('is-open');
      box.classList.toggle('is-open',open);
      head.setAttribute('aria-expanded',open?'true':'false');
    });
  }
  function renderBossHero(root,status){
    if(status&&status.boss&&status.boss.key) writeCachedBoss(status.boss);
    const def=getBossDef(status);
    try{ renderBossGimmicks(root,def); }catch(_){ }
    try{ window.MeilinOmikuji&&window.MeilinOmikuji.mount(root,def.key); }catch(_){ } // build2542
    // build1596: ボス別テーマ（sigma=黒 / shien=紫 / camilla=赤 / nerisa=藍）。css/raid_theme.css
    root.dataset.raidTheme=RAID_BOSS_DEFS[def.key]?def.key:'sigma';
    root.querySelectorAll('[data-raid-boss-name]').forEach(el=>{ el.textContent=def.name; });
    root.querySelectorAll('[data-raid-boss-line]').forEach(el=>{ el.textContent=def.line||''; });
    // build1580: 入口画面（チーム未所属）のボス画像も含めて差し替える
    // build2207: TEAM GOALのメダル画像（data-keep-src）は差し替えない
    root.querySelectorAll('.daily-raid-enemy-page img:not([data-keep-src]), .daily-raid-hero img, .daily-raid-entry-hero img').forEach(img=>{
      if(def.lobbyImage&&img.getAttribute('src')!==def.lobbyImage){ img.setAttribute('src',def.lobbyImage); img.alt=def.name; }
    });
    // ロビー全面の背景をボスごとに差し替える（既存CSSの bg_raid_01.webp は !important のため inline !important で上書き）
    if(def.lobbyBg&&root.dataset.raidBossBg!==def.lobbyBg){
      root.dataset.raidBossBg=def.lobbyBg;
      if(def.lobbyBg==='images/bg_raid_01.webp'){
        root.style.removeProperty('background-image');
      }else{
        root.style.setProperty('background-image',
          `linear-gradient(180deg,rgba(255,255,255,.04) 0%,rgba(255,255,255,.01) 42%,rgba(245,246,247,.08) 70%,rgba(238,240,242,.14) 100%),url("${def.lobbyBg}")`,
          'important');
      }
    }
  }
  function ensureProgressStyle(){
    if(document.getElementById('daily-raid-progress-style-v1568')) return;
    const st=document.createElement('style');
    st.id='daily-raid-progress-style-v1568';
    st.textContent=`
      #daily-raid-root .daily-raid-progress{display:grid;gap:8px;padding:12px 14px}
      #daily-raid-root .daily-raid-progress[hidden]{display:none!important}
      #daily-raid-root .drp-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
      #daily-raid-root .drp-head small{font:600 9px/1 "Cinzel",serif;letter-spacing:.24em;color:#7a5f3e}
      #daily-raid-root .drp-head strong{font:700 16px/1 "Cinzel","Noto Serif JP",serif;color:#4c3020;font-variant-numeric:tabular-nums}
      #daily-raid-root .drp-head strong em{font-style:normal;font-size:11px;margin-left:2px;color:#7a5f3e}
      #daily-raid-root .drp-bar{position:relative;height:6px;overflow:hidden;border:1px solid rgba(91,72,49,.4);background:rgba(92,76,56,.14)}
      #daily-raid-root .drp-bar i{position:absolute;inset:0;transform-origin:left center;background:linear-gradient(90deg,#a77d3a,#e0b55c);transition:transform .5s ease}
      #daily-raid-root .drp-next{display:flex;justify-content:space-between;gap:8px;font:400 11px/1.4 "Noto Serif JP",serif;color:#6a4a24}
      #daily-raid-root .drp-next b{font-weight:700;color:#4c3020;text-align:right}
      #daily-raid-root .drp-piece{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;padding-top:8px;border-top:1px solid rgba(91,72,49,.16)}
      #daily-raid-root .drp-piece img{width:30px;height:30px;object-fit:cover;border:1px solid rgba(160,124,69,.5)}
      #daily-raid-root .drp-piece span{font:600 12px/1.3 "Noto Serif JP",serif;color:#4c3020}
      #daily-raid-root .drp-piece span{min-width:0}
      #daily-raid-root .drp-piece span small{display:block;font:400 10px/1.3 "Noto Serif JP",serif;color:#7a5f3e;white-space:normal!important;overflow-wrap:anywhere}
      #daily-raid-root .drp-piece button{appearance:none;border:1px solid rgba(160,124,69,.6);background:linear-gradient(180deg,#fff,#efe3c6);color:#4c3020;font:700 12px/1 "Noto Serif JP",serif;letter-spacing:.08em;padding:8px 12px;cursor:pointer}
      #daily-raid-root .drp-piece button:disabled{opacity:.45;cursor:default}
      #daily-raid-root .drp-piece button:focus-visible{outline:2px solid #b08a46;outline-offset:2px}
      #daily-raid-root .drp-head small{margin-right:auto}
      #daily-raid-root .drp-table-open{appearance:none;flex:0 0 auto;margin-left:10px;align-self:center;border:1px solid rgba(160,124,69,.55);background:rgba(255,255,255,.6);color:#4c3020;font:700 11px/1 "Noto Serif JP",serif;letter-spacing:.12em;padding:7px 10px;cursor:pointer}
      /* build1579: 画面の低い端末（iPhone SE等）でもメンバー欄まで見られるよう、情報ページは縦スクロール可能に */
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page{overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none;touch-action:pan-y}
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page::-webkit-scrollbar{display:none}
      #daily-raid-root .daily-raid-lobby .daily-raid-info-page > *{flex-shrink:0!important}
      @media (max-height:700px){
        #daily-raid-root .daily-raid-progress{gap:6px;padding:9px 12px}
        #daily-raid-root .drp-piece{padding-top:6px}
        #daily-raid-root .drp-piece img{width:26px;height:26px}
      }
      #daily-raid-root .drp-table-open:focus-visible{outline:2px solid #b08a46;outline-offset:2px}
    `;
    document.head.appendChild(st);
  }
  function itemsText(items){
    return (Array.isArray(items)?items:[]).map(it=>{const m=rewardItemMeta(it.id);return `${m.name}×${fmt(it.qty)}`;}).join('・');
  }
  function renderProgress(root,status){
    ensureProgressStyle();
    const box=root.querySelector('#daily-raid-progress');
    if(!box) return;
    const pr=status&&status.progress, boss=status&&status.boss;
    if(!pr){ box.hidden=true; return; }
    registerPieceItem(status);
    const total=n(pr.total_clears), hasNext=n(pr.next_milestone)>0, next=hasNext?n(pr.next_milestone):total;
    const list=Array.isArray(pr.milestones)?pr.milestones.map(Number):[];
    const prev=[0].concat(list).filter(m=>m<=total).pop()||0;
    const ratio=!hasNext?1:(next>prev?Math.min(1,(total-prev)/(next-prev)):0);
    const def=getBossDef(status);
    const have=n(boss&&boss.pieces), need=Math.max(1,n(boss&&boss.piece_need)||10);
    // build2339: サーバーが chara_id を返さないと「交換」が押せなかった（シエンで発生）。character_id という名前で返っても読む。
    const bossCid=boss?n(boss.chara_id||boss.character_id||boss.reward_chara_id):0;
    if(boss&&!boss.chara_id&&bossCid) boss.chara_id=bossCid;
    const canExchange=bossCid>0&&have>=need;
    if(boss&&!bossCid&&have>=need) console.warn('[raid] 欠片はそろっているが、サーバーの status.boss に chara_id が無いので交換できない',boss);
    box.hidden=false;
    box.innerHTML=`
      <div class="drp-head"><small>TOTAL CLEAR</small><strong>${fmt(total)}<em>回</em></strong><button type="button" class="drp-table-open" id="daily-raid-reward-table-open">報酬一覧</button></div>
      <div class="drp-bar"><i style="transform:scaleX(${ratio})"></i></div>
      ${hasNext?`<div class="drp-next"><span>あと${fmt(next-total)}回（${fmt(next)}回目）</span><b>${esc(itemsText(pr.next_items))}</b></div>`:`<div class="drp-next"><span>累計討伐ボーナスをすべて達成</span></div>`}
      ${n(status.rank_reward&&status.rank_reward.unclaimed_count)>0?`<div class="drp-piece drp-claim"><span style="grid-column:1/3">未受取の討伐報酬<small>${fmt(status.rank_reward.unclaimed_count)}件 · 受け取ると累計に加算されます</small></span><button type="button" id="daily-raid-claim-pending">受け取る</button></div>`:''}
      ${boss&&boss.piece_item_id?`<div class="drp-piece"><img src="${esc(def.pieceImage||'')}" alt="" onerror="this.style.visibility='hidden'"><span>${esc(def.name)}の欠片<small>${fmt(have)} / ${fmt(need)}　S討伐で${isSuperRaid(status)?SUPER_RAID.pieceCount:1}個獲得<br>${fmt(need)}個獲得でキャラ入手。</small></span><button type="button" id="daily-raid-piece-exchange" ${canExchange?'':'disabled'}>交換</button></div>`:''}`;
    const ex=box.querySelector('#daily-raid-piece-exchange');
    if(ex) ex.addEventListener('click',()=>exchangeBossPiece(status));
    const tb=box.querySelector('#daily-raid-reward-table-open');
    if(tb) tb.addEventListener('click',()=>openRewardTable(status));
    const cl=box.querySelector('#daily-raid-claim-pending');
    if(cl) cl.addEventListener('click',()=>{ cl.disabled=true; claimRankReward(); });
  }
  async function exchangeBossPiece(status){
    const boss=status&&status.boss; if(!boss) return;
    const def=getBossDef(status);
    if(!confirm(`${def.name}の欠片を${fmt(boss.piece_need)}個使って、${def.name}を仲間にします。\n\nOK？`)) return;
    const btn=document.getElementById('daily-raid-piece-exchange'); if(btn) btn.disabled=true;
    try{
      let r;
      try{ r=normalizeStatus(await rpc('exchange_daily_raid_boss_piece',{p_user_id:uid(),p_boss_key:boss.key})); }
      catch(err){ if(isMissingRpc(err)) throw new Error('サーバーの更新が必要です（exchange_daily_raid_boss_piece が未適用）。'); throw err; }
      if(!r||r.ok===false) throw new Error(r&&r.message||'交換できませんでした');
      try{ if(typeof window.loadInventoryFromSupabase==='function') await window.loadInventoryFromSupabase(uid()); }catch(_){ }
      // build2236: 再起動なしで所持BOXへ反映し、入手モーダルを出す
      const cid=Number(boss.chara_id||0);
      if(typeof window.syncOwnedCharacterById==='function') await window.syncOwnedCharacterById(cid);
      else { try{ if(typeof window.loadDatabaseFromSupabase==='function') await window.loadDatabaseFromSupabase(); }catch(_){ } }
      if(typeof window.showCharacterObtainModal==='function') window.showCharacterObtainModal({charaId:cid,name:def.name,kicker:'RAID PIECE EXCHANGE'});
      else if(typeof window.showToast==='function') window.showToast(`${def.name}が仲間になりました！`);
      const latest=await fetchStatus(); if(latest){ await hydrateMemberPanels(latest); render(latest); }
    }catch(err){
      console.error('[raid] piece exchange failed',err);
      alert(err&&err.message?err.message:'交換できませんでした。');
      if(btn) btn.disabled=false;
    }
  }
  function rewardItemsHtml(items){
    return (Array.isArray(items)?items:[]).map(it=>{
      const m=rewardItemMeta(it.id);
      return `<li><span class="rw-icon">${m.img?`<img src="${esc(m.img)}" alt="" onerror="this.style.visibility='hidden'">`:''}</span><span class="rw-name">${esc(m.name)}</span><b>×${fmt(it.qty)}</b></li>`;
    }).join('');
  }
  function ensureRewardStyle(){
    if(document.getElementById('daily-raid-reward-style-v1567')) return;
    const st=document.createElement('style');
    st.id='daily-raid-reward-style-v1567';
    st.textContent=`
      #daily-raid-reward-modal{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px 16px;background:rgba(40,30,18,.42);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
      #daily-raid-reward-modal .rw-card{max-height:calc(100vh - 48px);overflow:auto;width:min(100%,340px);padding:22px 20px 18px;background:linear-gradient(180deg,#fffdf7,#f6efe1);border:1px solid rgba(160,124,69,.55);box-shadow:0 18px 40px rgba(60,40,15,.25);text-align:center;animation:dailyRaidRewardIn .32s cubic-bezier(.2,.8,.2,1) both}
      @keyframes dailyRaidRewardIn{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
      #daily-raid-reward-modal small{display:block;font:600 10px/1 "Cinzel",serif;letter-spacing:.32em;color:#8a6a3a}
      #daily-raid-reward-modal .rw-rank{margin:8px 0 2px;font:700 46px/1 "Cinzel",serif;background:linear-gradient(180deg,#b07a26,#f0cf78 52%,#8f5d17);-webkit-background-clip:text;background-clip:text;color:transparent}
      #daily-raid-reward-modal .rw-note{margin:0 0 12px;font:400 11px/1.5 "Noto Serif JP",serif;color:#7a5f3e}
      #daily-raid-reward-modal ul{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:6px;text-align:left}
      #daily-raid-reward-modal li{display:grid;grid-template-columns:30px 1fr auto;align-items:center;gap:10px;padding:6px 10px;background:rgba(255,255,255,.7);border:1px solid rgba(160,124,69,.25)}
      #daily-raid-reward-modal .rw-icon{width:30px;height:30px;display:grid;place-items:center}
      #daily-raid-reward-modal .rw-icon img{max-width:30px;max-height:30px;object-fit:contain}
      #daily-raid-reward-modal .rw-name{font:600 13px/1.3 "Noto Serif JP",serif;color:#4c3020}
      #daily-raid-reward-modal li b{font:700 14px/1 "Cinzel",serif;color:#7a4f16;font-variant-numeric:tabular-nums}
      #daily-raid-reward-modal button{appearance:none;border:1px solid rgba(160,124,69,.6);background:linear-gradient(180deg,#fff,#efe3c6);color:#4c3020;font:700 14px/1 "Noto Serif JP",serif;letter-spacing:.2em;padding:12px 36px;cursor:pointer}
      #daily-raid-reward-modal .rw-omikuji{display:block;width:100%;margin:0 0 9px;padding:15px 10px;border:0;border-radius:4px;background:linear-gradient(180deg,#c8333c,#8f1a26);color:#fff;font-size:16px;letter-spacing:.1em}
      #daily-raid-reward-modal button:focus-visible{outline:2px solid #b08a46;outline-offset:2px}
      #daily-raid-start .daily-raid-reward-ready{display:inline-block;margin-left:6px;width:7px;height:7px;border-radius:50%;background:#d64545;vertical-align:middle;box-shadow:0 0 6px rgba(214,69,69,.7)}
      @media (prefers-reduced-motion:reduce){#daily-raid-reward-modal .rw-card{animation:none}}
    `;
    document.head.appendChild(st);
  }
  function mergeItems(lists){
    const map=new Map();
    lists.forEach(items=>(Array.isArray(items)?items:[]).forEach(it=>{ map.set(it.id,(map.get(it.id)||0)+n(it.qty)); }));
    return [...map.entries()].map(([id,qty])=>({id,qty}));
  }
  function showRewardModal(result){
    ensureRewardStyle();
    document.getElementById('daily-raid-reward-modal')?.remove();
    // build1568: 受け取り忘れをまとめて受け取った場合も1枚で見せる
    if(result&&Array.isArray(result.claims)){
      const claims=result.claims;
      const latest=claims[claims.length-1]||{};
      const miles=Array.isArray(result.milestones)?result.milestones:[];
      result=Object.assign({},result,{
        rank:latest.rank||'',
        items:mergeItems(claims.map(c=>c.items)),
        _count:claims.length,
        _miles:miles
      });
    }
    const rank=String(result&&result.rank||'');
    const wrap=document.createElement('div');
    wrap.id='daily-raid-reward-modal';
    wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label','討伐報酬');
    const countNote=result&&result._count>1?`<p class="rw-note">受け取り忘れを含む ${result._count}回分の討伐報酬</p>`:'';
    const miles=(result&&result._miles)||[];
    const milesHtml=miles.length?miles.map(m=>`<small style="margin-top:4px">TOTAL CLEAR ${esc(String(m.milestone))}</small><p class="rw-note">累計${esc(String(m.milestone))}回討伐ボーナス</p><ul>${rewardItemsHtml(m.items)}</ul>`).join(''):'';
    const nextHtml=result&&result.next_milestone?`<p class="rw-note">累計 ${fmt(result.total_clears)}回 · 次は${fmt(result.next_milestone)}回で ${esc(itemsText(result.next_items))}</p>`:'';
    // build2548: おみくじ券をもらった時は、その場で引けるようにする
    const hasOmikuji=!!window.MeilinOmikuji&&Array.isArray(result&&result.items)&&result.items.some(it=>it&&it.id==='meilin_omikuji_ticket');
    wrap.innerHTML=`<div class="rw-card"><small>RAID CLEAR REWARD</small><div class="rw-rank">${esc(rank)}</div><p class="rw-note">${esc(rankNote(currentStatus||{lap_mode:true},rank))}</p>${countNote}<ul>${rewardItemsHtml(result&&result.items)}</ul>${milesHtml}${nextHtml}${hasOmikuji?'<button type="button" class="rw-omikuji">おみくじを引く</button>':''}<button type="button" class="rw-ok">${hasOmikuji?'あとで引く':'受け取りました'}</button></div>`;
    const close=()=>wrap.remove();
    wrap.querySelector('.rw-ok').addEventListener('click',close);
    wrap.querySelector('.rw-omikuji')?.addEventListener('click',()=>{ close(); window.MeilinOmikuji.open(); });
    wrap.addEventListener('click',e=>{ if(e.target===wrap) close(); });
    document.body.appendChild(wrap);
    wrap.querySelector('button').focus();
  }
  // ============================================================
  // build1573: 報酬一覧（ランク別の討伐報酬 ＋ 累計討伐ボーナス）
  //   数字はサーバーの報酬表（get_daily_raid_reward_table）から取る。
  // ============================================================
  function ensureRewardTableStyle(){
    if(document.getElementById('daily-raid-reward-table-style-v1573')) return;
    const st=document.createElement('style');
    st.id='daily-raid-reward-table-style-v1573';
    st.textContent=`
      #daily-raid-reward-table{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px 16px;background:rgba(40,30,18,.42);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
      #daily-raid-reward-table .rt-card{position:relative;max-height:calc(100vh - 48px);overflow:auto;overscroll-behavior:contain;width:min(100%,360px);padding:20px 16px 16px;background:linear-gradient(180deg,#fffdf7,#f6efe1);border:1px solid rgba(160,124,69,.55);box-shadow:0 18px 40px rgba(60,40,15,.25);animation:dailyRaidRewardIn .28s cubic-bezier(.2,.8,.2,1) both}
      #daily-raid-reward-table .rt-x{position:absolute;top:8px;right:8px;width:32px;height:32px;appearance:none;border:0;background:none;color:#7a5f3e;font:400 22px/1 serif;cursor:pointer}
      #daily-raid-reward-table h3{margin:0 0 2px;font:700 15px/1.3 "Noto Serif JP",serif;color:#4c3020;letter-spacing:.08em}
      #daily-raid-reward-table .rt-label{display:block;font:600 9px/1 "Cinzel",serif;letter-spacing:.3em;color:#8a6a3a;margin-bottom:6px}
      #daily-raid-reward-table .rt-note{margin:2px 0 10px;font:400 10.5px/1.5 "Noto Serif JP",serif;color:#7a5f3e}
      #daily-raid-reward-table section+section{margin-top:18px;padding-top:14px;border-top:1px solid rgba(91,72,49,.18)}
      #daily-raid-reward-table .rt-row{display:grid;grid-template-columns:58px 1fr;gap:10px;align-items:start;padding:8px 0;border-bottom:1px dashed rgba(91,72,49,.16)}
      #daily-raid-reward-table .rt-row:last-child{border-bottom:0}
      #daily-raid-reward-table .rt-rank{font:700 24px/1 "Cinzel",serif;text-align:center;color:#7a5f3e;padding-top:2px}
      #daily-raid-reward-table .rt-rank.s{background:linear-gradient(180deg,#b07a26,#f0cf78 52%,#8f5d17);-webkit-background-clip:text;background-clip:text;color:transparent}
      #daily-raid-reward-table .rt-rank small{display:block;margin-top:3px;font:400 8.5px/1.3 "Noto Serif JP",serif;color:#8a6a3a;letter-spacing:0}
      #daily-raid-reward-table .rt-items{display:flex;flex-wrap:wrap;gap:4px}
      #daily-raid-reward-table .rt-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 7px 3px 4px;background:rgba(255,255,255,.75);border:1px solid rgba(160,124,69,.28);font:600 11px/1.2 "Noto Serif JP",serif;color:#4c3020}
      #daily-raid-reward-table .rt-chip img{width:20px;height:20px;object-fit:contain}
      #daily-raid-reward-table .rt-chip b{font:700 11px/1 "Cinzel",serif;color:#7a4f16}
      #daily-raid-reward-table .rt-chip.add{border-color:rgba(176,122,38,.7);background:rgba(255,244,214,.9)}
      #daily-raid-reward-table .rt-chip small{font:400 9px/1.2 "Noto Serif JP",serif;color:#8a6a3a}
      #daily-raid-reward-table .rt-mile{grid-template-columns:52px 1fr auto;align-items:center}
      #daily-raid-reward-table .rt-mile .rt-count{font:700 14px/1 "Cinzel",serif;color:#4c3020;text-align:right}
      #daily-raid-reward-table .rt-mile .rt-count em{font-style:normal;font-size:9px;margin-left:1px;color:#7a5f3e}
      #daily-raid-reward-table .rt-state{font:600 9.5px/1 "Noto Serif JP",serif;color:#8a6a3a;white-space:nowrap}
      #daily-raid-reward-table .rt-mile.done{opacity:.5}
      #daily-raid-reward-table .rt-mile.special .rt-count{color:#a06a12}
      #daily-raid-reward-table .rt-mile.special .rt-chip{border-color:rgba(176,122,38,.75);background:rgba(255,244,214,.95)}
      #daily-raid-reward-table .rt-mile.next{background:linear-gradient(90deg,rgba(240,207,120,.28),rgba(240,207,120,0));}
      #daily-raid-reward-table .rt-mile.next .rt-state{color:#a0441f}
      #daily-raid-reward-table .rt-close{display:block;margin:16px auto 0;appearance:none;border:1px solid rgba(160,124,69,.6);background:linear-gradient(180deg,#fff,#efe3c6);color:#4c3020;font:700 13px/1 "Noto Serif JP",serif;letter-spacing:.2em;padding:11px 32px;cursor:pointer}
      #daily-raid-reward-table button:focus-visible{outline:2px solid #b08a46;outline-offset:2px}
      #daily-raid-reward-table .rt-loading{padding:30px 0;text-align:center;font:400 12px/1.5 "Noto Serif JP",serif;color:#7a5f3e}
      @media (prefers-reduced-motion:reduce){#daily-raid-reward-table .rt-card{animation:none}}
    `;
    document.head.appendChild(st);
  }
  function rewardChipsHtml(items,prevIds){
    const prev=prevIds||new Set();
    return (Array.isArray(items)?items:[]).map(it=>{
      const m=rewardItemMeta(it.id);
      const add=prevIds&&!prev.has(it.id);
      return `<span class="rt-chip${add?' add':''}">${m.img?`<img src="${esc(m.img)}" alt="" onerror="this.style.visibility='hidden'">`:''}${esc(m.name)}<b>×${fmt(it.qty)}</b>${m.note?`<small>${esc(m.note)}</small>`:''}</span>`;
    }).join('');
  }
  function renderRewardTable(card,data,status){
    const def=getBossDef(status);
    const ranks=Array.isArray(data.ranks)?data.ranks:[];
    const order=['C','B','A','S']; // Cは旧基準のデータ用（サーバーが返した時だけ表示）
    const byRank={}; ranks.forEach(r=>{ byRank[String(r.rank).toUpperCase()]=r.items||[]; });
    const rows=order.slice().reverse().filter(r=>byRank[r]).map(r=>{
      return `<div class="rt-row"><div class="rt-rank ${r==='S'?'s':''}">${r}<small>${esc(rankNote(currentStatus||{lap_mode:true},r))}</small></div><div class="rt-items">${rewardChipsHtml(byRank[r])}</div></div>`;
    }).join('');
    const total=n(data.total_clears);
    const miles=Array.isArray(data.milestones)?data.milestones:[];
    const nextCount=(miles.find(m=>!m.reached)||{}).count;
    const mileRows=miles.map(m=>{
      const special=Array.isArray(data.specials)&&data.specials.map(Number).includes(Number(m.count));
      const cls=(m.claimed?'done':(m.count===nextCount?'next':''))+(special?' special':'');
      const state=m.claimed?'受取済':(m.reached?'未受取':(m.count===nextCount?`あと${fmt(m.count-total)}回`:''));
      return `<div class="rt-row rt-mile ${cls}"><div class="rt-count">${fmt(m.count)}<em>回</em></div><div class="rt-items">${rewardChipsHtml(m.items)}</div><span class="rt-state">${esc(state)}</span></div>`;
    }).join('');
    const after=data.after_50&&Array.isArray(data.after_50.items)&&data.after_50.items.length
      ? `<p class="rt-note">${fmt(miles.length?miles[miles.length-1].count:50)}回以降は${fmt(data.after_50.every||10)}回ごとに ${esc(itemsText(data.after_50.items))}</p>`:'';
    card.innerHTML=`
      <button type="button" class="rt-x" aria-label="閉じる">×</button>
      <section>
        <span class="rt-label">CLEAR REWARD</span>
        <h3>討伐ランク報酬</h3>
        <p class="rt-note">本日のボス：${esc(def.name)}　討伐時のランクで報酬が決まります。挑戦したメンバー全員が受け取れます。</p>
        ${rows}
      </section>
      <section>
        <span class="rt-label">TOTAL CLEAR BONUS</span>
        <h3>累計討伐ボーナス</h3>
        <p class="rt-note">討伐報酬を受け取った回数（現在 ${fmt(total)}回）が節目に届くと追加でもらえます。30回ごとに同じ報酬をくり返し、累計50回・100回は特別に結晶100個。</p>
        ${mileRows}
        ${after}
      </section>
      <button type="button" class="rt-close">閉じる</button>`;
  }
  async function openRewardTable(status){
    ensureRewardStyle();
    ensureRewardTableStyle();
    document.getElementById('daily-raid-reward-table')?.remove();
    const wrap=document.createElement('div');
    wrap.id='daily-raid-reward-table';
    wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label','報酬一覧');
    wrap.innerHTML='<div class="rt-card"><div class="rt-loading">読み込み中…</div></div>';
    const card=wrap.querySelector('.rt-card');
    const opener=document.getElementById('daily-raid-reward-table-open');
    const close=()=>{ wrap.remove(); document.removeEventListener('keydown',onKey,true); if(opener) opener.focus(); };
    const onKey=e=>{ if(e.key==='Escape'){ e.preventDefault(); close(); } };
    wrap.addEventListener('click',e=>{ if(e.target===wrap||e.target.closest('.rt-x,.rt-close')) close(); });
    document.addEventListener('keydown',onKey,true);
    document.body.appendChild(wrap);
    try{
      let data;
      try{ data=normalizeStatus(await rpc('get_daily_raid_reward_table',{p_user_id:uid()})); }
      catch(err){ if(isMissingRpc(err)) throw new Error('サーバーの更新が必要です（get_daily_raid_reward_table が未適用）。'); throw err; }
      if(!data||data.ok===false) throw new Error(data&&data.message||'報酬一覧を読み込めませんでした');
      if(!wrap.isConnected) return;
      renderRewardTable(card,data,status);
      card.scrollTop=0;card.querySelector('.rt-close')?.focus({preventScroll:true});
    }catch(err){
      console.error('[raid] reward table failed',err);
      card.innerHTML=`<div class="rt-loading">${esc(err&&err.message||'報酬一覧を読み込めませんでした')}</div><button type="button" class="rt-close">閉じる</button>`;
    }
  }
  let rankClaimInFlight=false;
  async function claimRankReward(options){
    if(rankClaimInFlight||isAdmin()) return;
    const claimSlot=options&&options.slot||raidSlot;
    rankClaimInFlight=true;
    const btn=document.getElementById('daily-raid-start');
    if(btn) btn.disabled=true;
    try{
      let result;
      try{ result=normalizeStatus(await rpc('claim_daily_raid_rank_reward',{p_user_id:uid()},claimSlot),true); }
      catch(err){ if(claimSlot==='special'&&isMissingRpc(err)&&options&&options.beforeOpen) return; if(isMissingRpc(err)) throw new Error('サーバーの更新が必要です（claim_daily_raid_rank_reward が未適用）。'); throw err; }
      if(claimSlot==='special'&&options&&options.beforeOpen&&(!result||result.ok===false)) return; // 受け取る物がない
      if(!result||result.ok===false) throw new Error(result&&result.message||'報酬を受け取れませんでした');
      // 所持数・結晶/コイン表示を同期
      if(window.userProfile){
        if(Number.isFinite(Number(result.gem))) window.userProfile.gem=Number(result.gem);
        if(Number.isFinite(Number(result.coin))) window.userProfile.coin=Number(result.coin);
        if(Number.isFinite(Number(result.special_stage_ticket))) window.userProfile.special_stage_ticket=Number(result.special_stage_ticket);
      }
      try{ if(typeof window.loadInventoryFromSupabase==='function') await window.loadInventoryFromSupabase(uid()); }catch(_){ }
      try{ if(typeof window.updateMainUI==='function') window.updateMainUI(); }catch(_){ }
      try{ if(typeof window.updateSummonGemUI==='function') window.updateSummonGemUI(); }catch(_){ }
      // build1605: ランク報酬の聖樹の息吹は神聖樹の奉納待ちへ入るので、ホームのバッジも更新
      try{ if(window.ShinjuProgress&&typeof window.ShinjuProgress.refreshFromServer==='function') void window.ShinjuProgress.refreshFromServer(); }catch(_){ }
      if(!Array.isArray(result.claims)||result.claims.length||(result.milestones||[]).length) showRewardModal(result);
      if(options&&options.beforeOpen) return;
      const latest=await fetchStatus();
      const root=document.getElementById("daily-raid-root");
      if(root&&root.getAttribute("aria-hidden")==="false"){
        if(latest&&latest.raid_id){ await hydrateMemberPanels(latest); render(latest); }
        else showEntryMode();
      }
      refreshFriendHomeNotice();
    }catch(err){
      console.error('[raid] rank reward claim failed',err);
      alert(err&&err.message?err.message:'報酬を受け取れませんでした。');
      if(btn) btn.disabled=false;
      const pending=document.getElementById('daily-raid-claim-pending');
      if(pending) pending.disabled=false;
    }finally{ rankClaimInFlight=false; }
  }

  // build2345 / build2348: 今日のモードの表示（build2353: 敵情報ページでは下が見切れたので「レイド情報」ページへ移動）。モードは募集する時に決まり、あとから変えられない
  function renderSuperMode(root,status,cleared){
    ensureSuperStyle();
    const box=root.querySelector('#daily-raid-super');
    const sup=isSuperRaid(status);
    root.classList.toggle('is-super-raid',sup);
    const rulePiece=root.querySelector('[data-raid-rule-piece]');
    if(rulePiece) rulePiece.textContent=sup?' ×'+SUPER_RAID.pieceCount+'（超レイド）':'';
    if(!box) return;
    // 通常レイドの日は欄を出さない（超レイドの日だけ、内容を出す）
    if(isAdmin()||!sup){ box.hidden=true; return; }
    box.hidden=false;
    box.classList.add('is-super');
    // build2354: レイド情報ページのいちばん上に置く（ギミック欄より上）
    const page=box.parentElement;
    if(page&&page.firstElementChild!==box) page.insertBefore(box,page.firstElementChild);
    box.querySelector('[data-drs-label]').innerHTML=superWord('is-label');
    const c=curRankCuts();
    box.querySelector('[data-drs-note]').textContent=`敵の攻撃力2倍・弾幕が速く多い。HPと討伐ランクの基準も2倍（B ${manText(c.B)} / A ${manText(c.A)} / S ${manText(c.S)}）。S討伐で${sRewardText(SUPER_RAID.pieceCount)}。`;
  }
  // build2348: 募集する時のモード選択。null＝やめる
  function pickRecruitMode(){
    ensureSuperStyle();
    return new Promise(resolve=>{
      document.getElementById('daily-raid-mode-picker')?.remove();
      const root=ensureRoot();
      const wrap=document.createElement('div'); wrap.id='daily-raid-mode-picker';
      wrap.innerHTML=`<div class="drmp-card" role="dialog" aria-modal="true" aria-label="募集するレイドを選ぶ">
        <small>RECRUIT</small><strong>募集するレイドを選ぶ</strong>
        <button type="button" class="drmp-opt" data-mode="normal"><b>通常レイド</b><span>${isSpecial()?'':'いつものレイド。'}S討伐で${sRewardText(1)}</span></button>
        <button type="button" class="drmp-opt is-super" data-mode="super"><b>${superWord()}</b><span>敵の攻撃力2倍・弾幕が速く多い。HPとランク基準も2倍（S 36万）。<br>S討伐で${sRewardText(SUPER_RAID.pieceCount)}</span></button>
        <p>募集したあとは、今日のモードを変えられません。</p>
        <button type="button" class="drmp-cancel" data-mode="">やめる</button>
      </div>`;
      const finish=v=>{ wrap.remove(); resolve(v); };
      wrap.addEventListener('click',e=>{
        const b=e.target.closest('[data-mode]');
        if(b) finish(b.getAttribute('data-mode')||null);
        else if(e.target===wrap) finish(null);
      });
      document.body.appendChild(wrap);
    });
  }
  function ensureSuperStyle(){
    if(document.getElementById('daily-raid-super-style-v2345')) return;
    const st=document.createElement('style'); st.id='daily-raid-super-style-v2345';
    st.textContent=`
      #daily-raid-root .daily-raid-super{margin:0 0 8px;padding:10px 12px 11px;display:grid;gap:7px}
      /* build2355: カードの透け方は他の欄（raid-surface）と同じまま、文字を不透明なエンジ色にして読みやすく */
      html body #daily-raid-root#daily-raid-root .daily-raid-super :is(small,b,p,span){opacity:1!important}
      html body #daily-raid-root#daily-raid-root .daily-raid-super .drs-head small{color:#7a1a28!important;-webkit-text-fill-color:#7a1a28!important;text-shadow:0 0 4px rgba(255,255,255,.9)!important}
      html body #daily-raid-root#daily-raid-root .daily-raid-super .drs-head b{font-size:15px!important}
      html body #daily-raid-root#daily-raid-root .daily-raid-super .drs-word.is-label{color:#8b1a2b!important;-webkit-text-fill-color:#8b1a2b!important;text-shadow:0 0 4px rgba(255,255,255,.9),0 0 8px rgba(255,255,255,.6)!important}
      html body #daily-raid-root#daily-raid-root .daily-raid-super p{color:#7a1a28!important;-webkit-text-fill-color:#7a1a28!important;font-weight:700!important;font-size:11.5px!important;line-height:1.65!important;
        text-shadow:0 0 3px rgba(255,255,255,.95),0 0 8px rgba(255,255,255,.7)!important}
      #daily-raid-root .daily-raid-super[hidden]{display:none!important}
      #daily-raid-root .daily-raid-super .drs-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
      #daily-raid-root .daily-raid-super .drs-head small{font:600 9px/1 "Cinzel",serif;letter-spacing:.22em;color:#7a5f3e}
      #daily-raid-root .daily-raid-super .drs-head b{font:700 14px/1.2 "Noto Serif JP",serif;letter-spacing:.1em;color:#4b3a26}
      #daily-raid-root .daily-raid-super.is-super .drs-head b{color:#9b1f2e}
      #daily-raid-root .daily-raid-super p{margin:0;font:400 11px/1.6 "Noto Serif JP",serif;color:#6f5a39}
      /* build2350: 「超」はボス名の頭に並べる（左上に重ねるとボス名に被っていた） */
      html body #daily-raid-root#daily-raid-root.is-super-raid .daily-raid-hero-copy strong::before{content:"";display:inline-block;width:1.12em;height:1.02em;
        margin:0 .06em 0 -.04em;vertical-align:-.14em;background:url('${SUPER_MARK}') center/contain no-repeat;
        filter:drop-shadow(0 0 5px rgba(255,170,80,.7)) drop-shadow(0 2px 3px rgba(80,0,10,.45));animation:drsMarkIn .55s cubic-bezier(.2,1.6,.4,1) both}
      @keyframes drsMarkIn{0%{opacity:0;transform:scale(1.8) rotate(-8deg)}100%{opacity:1;transform:none}}
      #daily-raid-root .drs-word{display:inline-flex;align-items:center;gap:1px;white-space:nowrap}
      #daily-raid-root .drs-word img{height:1.75em;width:auto;margin:-.4em 0 -.35em -.1em;filter:drop-shadow(0 1px 1px rgba(80,0,10,.35))}
      #daily-raid-root .drs-word.is-label{color:#9b1f2e}
      #daily-raid-mode-picker{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(20,16,28,.55);padding:20px}
      #daily-raid-mode-picker .drmp-card{width:min(100%,340px);display:grid;gap:10px;padding:18px 16px 12px;background:linear-gradient(180deg,#fffdf8,#f6efe2);
        border:1px solid rgba(169,130,63,.6);box-shadow:inset 0 0 0 3px #fffdf8,inset 0 0 0 4px rgba(169,130,63,.35),0 14px 34px rgba(0,0,0,.35);text-align:center;color:#4b3a26}
      #daily-raid-mode-picker small{font:600 9px/1 "Cinzel",serif;letter-spacing:.3em;color:#a2834a}
      #daily-raid-mode-picker strong{font:700 17px/1.3 "Noto Serif JP",serif;letter-spacing:.1em;margin-top:-4px}
      #daily-raid-mode-picker .drmp-opt{appearance:none;-webkit-appearance:none;display:grid;gap:4px;padding:11px 12px;text-align:left;cursor:pointer;
        border:1px solid rgba(169,130,63,.55);background:rgba(255,253,247,.95);color:#4b3a26}
      #daily-raid-mode-picker .drmp-opt b{font:700 15px/1.3 "Noto Serif JP",serif;letter-spacing:.08em}
      #daily-raid-mode-picker .drmp-opt > span{font:400 11px/1.55 "Noto Serif JP",serif;color:#6f5a39}
      #daily-raid-mode-picker .drmp-opt.is-super{border-color:rgba(155,31,46,.7);background:linear-gradient(180deg,#fff7f3,#fbe9e3)}
      #daily-raid-mode-picker .drmp-opt.is-super b{color:#9b1f2e}
      #daily-raid-mode-picker .drs-word{display:inline-flex;align-items:center;gap:1px;white-space:nowrap}
      #daily-raid-mode-picker .drs-word img{height:1.9em;width:auto;margin:-.45em 0 -.4em -.1em;filter:drop-shadow(0 1px 1px rgba(80,0,10,.35))}
      #daily-raid-mode-picker .drmp-opt:active{transform:translateY(1px)}
      #daily-raid-mode-picker p{margin:0;font:400 10.5px/1.5 "Noto Serif JP",serif;color:#8f7a58}
      #daily-raid-mode-picker .drmp-cancel{appearance:none;border:0;background:none;padding:6px;font:400 13px/1 "Noto Serif JP",serif;color:#8f7a58;cursor:pointer}
      #daily-raid-root.is-super-raid #daily-raid-hpfill{filter:hue-rotate(-25deg) saturate(1.4)}
      #daily-raid-root .drr-mode{display:inline-block;margin-right:6px;padding:1px 7px;font:700 10.5px/1.5 "Noto Serif JP",serif;font-style:normal;letter-spacing:.08em;
        color:#5d4128;background:rgba(214,189,138,.35);border:1px solid rgba(169,130,63,.55);vertical-align:2px}
      #daily-raid-root .daily-raid-room-card .drr-mode.is-super{color:#9b1f2e!important;-webkit-text-fill-color:#9b1f2e!important;background:transparent!important;border-color:transparent!important;padding:0 2px!important}
      #daily-raid-root .daily-raid-room-card.is-super{box-shadow:inset 0 0 0 1px rgba(179,40,58,.55)!important}
    `;
    document.head.appendChild(st);
  }

  function render(status){
    const root=ensureRoot();
    const lobbyWasHidden=!!(root.querySelector('#daily-raid-lobby')&&root.querySelector('#daily-raid-lobby').hidden);
    updateAttemptOverview(status); showOnly('lobby');
    if(lobbyWasHidden) setRaidSwipePage(0,true);
    const hp=n(status&&status.current_hp);
    const lapMode=!!(status&&status.lap_mode);
    const lap=lapMode?Math.max(1,n(status.lap)||1):1;
    // build1662: 周回制ではHPバーは「今の周」の残りHP / その周のHP
    const maxHp=Math.max(1,(lapMode?n(status.lap_hp):0)||n(status&&status.max_hp)||100000);
    const cleared=!!(status&&status.status==='cleared')||hp<=0;
    const me=status&&status.me||{};
    const admin=isAdmin();
    const attemptCount=Math.max(0,Math.min(3,n(me.attempt_count)));
    const inBattle=!!me.attempt_started_at&&!me.attempt_finished_at;
    const allFinished=attemptCount>=3&&!!me.attempt_finished_at;
    const bestDamage=n(me.best_damage);
    const members=Array.isArray(status&&status.members)?status.members:[];

    // build1596: 現在HPを大きく・最大HPを小さく（テーマスキン用に分けて出力）
    root.querySelector('#daily-raid-hptext').innerHTML=`${lapMode&&!cleared?`<span class="drt-hp-lap">${lap}周目</span>`:''}<em class="drt-hp-now">${fmt(cleared&&lapMode?0:hp)}</em><span class="drt-hp-max"> / ${fmt(maxHp)}</span>`;
    root.querySelector('#daily-raid-hpfill').style.transform=`scaleX(${cleared&&lapMode?0:Math.max(0,Math.min(1,hp/maxHp))})`;
    renderForecast(root,status,hp,maxHp,cleared);
    renderBreakAndRank(root,status,cleared);
    renderTeamRank(root,status);
    renderBossHero(root,status);
    renderProgress(root,status);
    renderSuperMode(root,status,cleared);
    scheduleSwipeIndicatorSync();
    root.querySelector('#daily-raid-member-count').textContent=`${members.length} / 4`;
    root.querySelector('#daily-raid-attempt-count').textContent=admin?'∞ / 3':`${attemptCount} / 3`;
    const teamName=root.querySelector('#daily-raid-team-name');
    if(teamName) teamName.textContent=status&&status.is_host?'あなたの募集レイド':`${status&&status.host_display_name||'プレイヤー'}のレイド`;

    const hostActions=root.querySelector('#daily-raid-host-actions');
    const cancelBtn=root.querySelector('#daily-raid-recruit-cancel');
    const isHost=!!(status&&status.is_host);
    const canCancelRecruitment=!!(isHost && !cleared && members.length===1 && attemptCount===0 && !me.attempt_started_at);
    if(hostActions) hostActions.hidden=!isHost||cleared;
    if(cancelBtn){
      cancelBtn.hidden=!canCancelRecruitment;
      cancelBtn.disabled=!canCancelRecruitment;
    }
    const stat=root.querySelector('#daily-raid-status');
    if(admin) stat.textContent='ADMIN TEST · 挑戦回数/共有HPともに非反映';
    else if(cleared) stat.textContent='RAID CLEAR';
    else if(lapMode&&status.first_kill) stat.textContent=`1周目討伐！ 暫定RANK ${provisionalRank(status)} · 残り${Math.max(0,n(status.pending_members))}人の挑戦終了で確定`;
    else if(allFinished) stat.textContent=`本日のBEST確定 · ${fmt(bestDamage)} DAMAGE`;
    else if(inBattle) stat.textContent=`${attemptCount} / 3 挑戦中`;
    else if(attemptCount>0) stat.textContent=`${attemptCount} / 3 完了 · 暫定BEST ${fmt(bestDamage)} DAMAGE`;
    else stat.textContent=status&&status.recruiting&&status.is_host?'全国に公開中 · そのまま挑戦可能':'挑戦可能 · 3回中BESTを採用';
    stat.setAttribute('data-state',admin?'admin':cleared?'clear':allFinished?'done':inBattle?'active':'ready');

    const list=root.querySelector('#daily-raid-member-list');
    const myId=uid();
    const rows=members.map(m=>{
      const mine=String(m.user_id||'')===myId;
      const attempts=Math.max(0,Math.min(3,n(m.attempt_count)));
      const active=!!m.attempt_started_at&&!m.attempt_finished_at;
      const done=attempts>=3&&!!m.attempt_finished_at;
      const best=n(m.best_damage);
      const state=done?'BEST LOCKED':active?`${attempts}/3 IN BATTLE`:attempts>0?`${attempts}/3 READY`:'READY';
      const panel=m.panel_src?`<img class="daily-raid-member-panel" src="${esc(m.panel_src)}" alt="">`:'<div class="daily-raid-member-panel daily-raid-member-panel-empty"></div>';
      const host=String(m.user_id||'')===String(status&&status.host_user_id||'');
      return `<div class="daily-raid-member${mine?' is-me':''}${done?' is-done':''}${active?' is-active':''}"><span class="daily-raid-member-no">${mine?'YOU':host?'HOST':'ALLY'}</span>${panel}<div class="daily-raid-member-copy"><strong>${esc(m.display_name||m.user_id||'PLAYER')}</strong><small class="daily-raid-member-state">${esc(state)}</small><div class="daily-raid-member-damage"><span>BEST</span><b>${best>0?fmt(best):'—'}</b></div>${best>0?`<button type="button" class="dr-bestparty-btn" data-raid-best-party="${esc(String(m.user_id||''))}" aria-label="編成確認">編成確認</button>`:''}</div></div>`;
    });
    while(rows.length<4) rows.push('<div class="daily-raid-member is-empty"><span class="daily-raid-member-no">ALLY</span><div class="daily-raid-member-copy"><strong>EMPTY</strong><small>参加枠</small></div><b>OPEN</b></div>');
    list.innerHTML=rows.join('');
    applyRaidCanonicalSurfaces(root);

    const finalizeBtn=root.querySelector('#daily-raid-finalize-best');
    const actions=root.querySelector('.daily-raid-actions');
    const orphaned=isOrphanedAttempt(status);
    const canFinalizeEarly=!admin && !cleared && !inBattle && attemptCount>0 && attemptCount<3;
    const showSecondary=canFinalizeEarly||orphaned;
    if(actions) actions.classList.toggle('can-finalize-early',showSecondary);
    if(finalizeBtn){
      finalizeBtn.hidden=!showSecondary;
      finalizeBtn.disabled=!showSecondary;
      if(orphaned){
        finalizeBtn.innerHTML=`<span>${Math.max(1,attemptCount)} / 3 が中断中</span><b>中断した挑戦を終了</b>`;
      } else if(canFinalizeEarly){
        finalizeBtn.innerHTML=`<span>現在BEST：${fmt(bestDamage)}</span><b>残り挑戦をスキップ</b>`;
      }
    }

    const start=root.querySelector('#daily-raid-start');
    const rewardReady=cleared&&isRankRewardClaimable(status);
    start.disabled=admin?false:rewardReady?false:(cleared||inBattle||attemptCount>=3);
    if(admin) start.innerHTML='<span>ADMIN TEST</span><b>テスト挑戦</b>';
    else if(rewardReady){ ensureRewardStyle(); start.innerHTML=`<span>RAID CLEAR · RANK ${esc(status.rank_reward.rank||status.clear_rank||'')}</span><b>報酬を受け取る<i class="daily-raid-reward-ready" aria-hidden="true"></i></b>`; }
    else if(cleared) start.innerHTML=`<span>DAILY RAID</span><b>RAID CLEAR${status&&status.clear_rank?`<i class="daily-raid-rank-chip" title="${esc(rankNote(status,status.clear_rank))}">RANK ${esc(status.clear_rank)}</i>`:''}</b>`;
    else if(inBattle) start.innerHTML='<span>TODAY\'S ATTEMPT</span><b>挑戦中</b>';
    else if(attemptCount>=3) start.innerHTML=lapMode&&status.first_kill?'<span>BEST DAMAGE LOCKED</span><b>ランク確定待ち</b>':'<span>BEST DAMAGE LOCKED</span><b>本日の3回終了</b>';
    else start.innerHTML=`<span>${attemptCount+1} / 3 ATTEMPT</span><b>バトル開始</b>`;
    // build1813: レイドリセット券
    start.dataset.resetTicket=canOfferResetTicket(status)?'1':'';
    if(start.dataset.resetTicket==='1'){
      start.disabled=false;
      start.innerHTML=`<span>本日の3回終了 · リセット券 ×${raidResetOwned}</span><b>リセットして再挑戦</b>`;
    }
  }

  // build2199: 初回だけ上部が約15px詰まる現象を修正。
  // --header-h は通常画面側で遷移時に更新されるが、RAIDを開く時点では
  // 前画面で測定した値のままの場合がある。HUDの実際の下端を参照する。
  let raidHeaderObserver=null;
  function syncRaidHeaderOffset(root){
    const hud=document.getElementById('global-user-frame');
    if(!hud || !root) return;
    const rect=hud.getBoundingClientRect();
    if(!Number.isFinite(rect.bottom) || rect.bottom<=0) return;
    const top=Math.round(rect.bottom*10)/10;
    if(top>0){
      root.style.setProperty('--raid-header-offset',top+'px');
      // 共通値も同期して、レイド以外の参照箇所との不整合を避ける。
      document.documentElement.style.setProperty('--header-h',top+'px');
    }
  }
  function watchRaidHeader(root){
    if(raidHeaderObserver){raidHeaderObserver.disconnect();raidHeaderObserver=null;}
    syncRaidHeaderOffset(root);
    const hud=document.getElementById('global-user-frame');
    if(hud && typeof ResizeObserver!=='undefined'){
      raidHeaderObserver=new ResizeObserver(()=>{
        if(root.getAttribute('aria-hidden')==='false') syncRaidHeaderOffset(root);
      });
      raidHeaderObserver.observe(hud);
    }
  }
  // build2543: 通常レイドと特別降臨で変わる文言・切り替えボタン
  function syncSlotTexts(root){
    const sp=isSpecial(), set=(sel,t)=>root.querySelectorAll(sel).forEach(el=>{ el.textContent=t; });
    root.dataset.raidSlot=raidSlot;
    set('.daily-raid-entry-hero small',sp?'正月特別降臨':'RAID BATTLE');
    set('.daily-raid-entry-hero span',sp?'期間限定レイド 12/31〜1/4':'全国のプレイヤーとレイドに挑戦できます。');
    set('.daily-raid-hero-copy small',sp?'正月特別降臨　期間限定レイド':'RAID ENEMY');
    root.querySelectorAll('[data-rule-daily]').forEach(el=>{ el.hidden=sp; });
    root.querySelectorAll('[data-rule-special]').forEach(el=>{ el.hidden=!sp; });
    set('[data-rule-special-reward]',isRule2()?'報酬はおみくじ券。Aランクで1枚、Sランクで2枚もらえる':'報酬はS討伐だけ。おみくじ券を、通常は1枚、超レイドは2枚もらえる（A・Bは報酬なし）');
    let b=root.querySelector('.raid-slot-switch');
    if(!b){
      if(!document.getElementById('raid-slot-style')){ const st=document.createElement('style'); st.id='raid-slot-style'; st.textContent=`
        html body #daily-raid-root .raid-head-right{position:absolute;right:10px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:6px;z-index:3}
        html body #daily-raid-root .raid-slot-switch{position:static!important;transform:none!important;width:auto!important;min-width:0!important;max-width:none!important;height:36px!important;padding:0 14px!important;margin:0!important;white-space:nowrap!important;writing-mode:horizontal-tb!important;border:1px solid #f1cf8e!important;border-radius:4px!important;background:linear-gradient(180deg,#b3303a,#7d1a26)!important;color:#fff!important;-webkit-text-fill-color:#fff!important;font:700 13px/1 "Noto Serif JP",serif!important;letter-spacing:.04em!important;cursor:pointer;z-index:3}
        html body #daily-raid-root .daily-raid-rule-modal-grid > div[hidden]{display:none!important}
        html body #daily-raid-root#daily-raid-root[data-raid-slot="special"] :is(.daily-raid-entry-hero small,.daily-raid-entry-hero span,.daily-raid-hero-copy small){color:#6b1722!important;-webkit-text-fill-color:#6b1722!important;font-weight:700!important;opacity:1!important;text-shadow:0 0 3px #fff,0 0 8px rgba(255,255,255,.95),0 0 14px rgba(255,255,255,.8)!important}
        html body #daily-raid-root[data-raid-slot="special"] .raid-slot-switch{background:rgba(255,250,242,.94)!important;color:#5a1c1e!important;-webkit-text-fill-color:#5a1c1e!important}
        html body #daily-raid-root .raid-slot-switch[hidden]{display:none!important}`; document.head.appendChild(st); }
      b=document.createElement('button'); b.type='button'; b.className='raid-slot-switch'; b.addEventListener('click',()=>{ if(isSpecial()) void open({}); else void window.openSpecialRaid({}); });
      const head=root.querySelector('.daily-raid-head'); if(head){ if(getComputedStyle(head).position==='static') head.style.position='relative'; const box=document.createElement('div'); box.className='raid-head-right'; box.appendChild(b); head.appendChild(box); }
    }
    b.textContent=sp?'通常レイドへ':'正月特別降臨へ'; b.hidden=!(sp||isAdmin()||isSpecialOpenNow());
  }
  async function open(options){
    if (typeof window.requireChapter03ContentUnlock === 'function' && !window.requireChapter03ContentUnlock()) return false;
    bindRaidChromeNavigation();
    document.body.classList.add('raid-shell-active');
    const root=ensureRoot();
    // HUD高さの確定は非同期のレイド情報取得より先に行う。
    watchRaidHeader(root);
    ensureBossPendingStyle();
    raidSlot=options&&options.slot==='special'?'special':'daily'; currentStatus=null;
    if(isSpecial()) raidRankScale=1;
    syncSlotTexts(root);
    const cached=isSpecial()?SPECIAL_BOSS:readCachedBoss();
    if(cached){ root.classList.remove('raid-boss-pending'); renderBossHero(root,{boss:{key:cached.key,name:cached.name}}); }
    else root.classList.add('raid-boss-pending');
    // build2198: 初回ロビー表示中のレイアウトジャンプ防止。
    // 描画前の非表示状態でサーバー情報を反映し、CSS/font/viewport反映後に公開する。
    root.classList.add('raid-layout-pending');
    ensureRaidLoadingCover(root); // build2213: 準備ができるまで画面全体を落ち着いた読み込み表示で覆う
    root.style.display='block'; root.setAttribute('aria-hidden','false');
    if(options&&options.immediate) root.classList.add('show'); else requestAnimationFrame(()=>root.classList.add('show'));
    try{
      // build2270: claim past rewards independently of today’s raid status/render.
      if(!isAdmin()) await claimRankReward({beforeOpen:true});
      // 特別降臨の受け取り忘れは、期間が終わった後も通常レイドを開いた時に渡す（1/15まで）
      if(!isAdmin()&&!isSpecial()&&Date.now()>=SPECIAL_START&&Date.now()<SPECIAL_END+10*86400000) await claimRankReward({beforeOpen:true,slot:'special'});
      const status=await fetchStatus();
      refreshResetTicketCount(status); // build1813
      if(status&&status.raid_id){
        // build2213: まず敵情報を描く。メンバー画像（レイド情報タブ）は裏で並行取得し、揃ったら描き直す
        const missing=applyCachedMemberPanels(status);
        render(status);
        if(missing){
          hydrateMemberPanels(status).then(()=>{
            if(root.getAttribute('aria-hidden')==='false'&&currentStatus===status) render(status);
          }).catch(()=>{});
        }
      }
      else{
        // チーム未所属でもその日のボスで表示する
        const boss=cached||await fetchTodayBoss();
        if(boss) renderBossHero(root,{boss});
        showEntryMode();
      }
      refreshFriendHomeNotice();
    }catch(err){
      console.error('[raid] open failed',err); showEntryMode();
    }finally{
      root.classList.remove('raid-boss-pending');
      // レイドのDOMを確定した後、2フレーム分レイアウトを反映させて表示する。
      // フォントの到着やSafariのviewport安定化が遅れた場合も再計測する。
      const releaseLayout=()=>{
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          if(root.getAttribute('aria-hidden')!=='false') return;
          // 表示直前のレイアウト（HUD/共通ナビ）をもう一度実測する。
          syncRaidHeaderOffset(root);
          void root.getBoundingClientRect();
          root.classList.remove('raid-layout-pending');
          scheduleSwipeIndicatorSync();
        }));
      };
      if(document.fonts&&document.fonts.ready){
        // build2213: フォントに加えて、背景・ボス絵・メダルの展開も待つ（合わせて最大1.5秒）
        Promise.race([
          Promise.all([document.fonts.ready.catch(()=>{}),waitRaidImages(root,1500)]),
          new Promise(resolve=>setTimeout(resolve,1500))
        ]).then(releaseLayout,releaseLayout);
        document.fonts.ready.then(()=>{
          if(root.getAttribute('aria-hidden')==='false') scheduleSwipeIndicatorSync();
        }).catch(()=>{});
      }else waitRaidImages(root,1500).then(releaseLayout,releaseLayout);
    }
  }
  function close(){
    document.body.classList.remove('raid-shell-active');
    const root=document.getElementById('daily-raid-root'); if(!root) return;
    if(raidHeaderObserver){raidHeaderObserver.disconnect();raidHeaderObserver=null;}
    root.classList.remove('show','raid-layout-pending'); root.setAttribute('aria-hidden','true');
    setTimeout(()=>{ if(root.getAttribute('aria-hidden')==='true') root.style.display='none'; },180);
  }

  async function skipRemainingAttempts(){
    const status=currentStatus||await fetchStatus();
    if(!status||!status.raid_id) return;

    const me=status.me||{};
    const attemptCount=Math.max(0,Math.min(3,n(me.attempt_count)));
    const bestDamage=n(me.best_damage);
    const inBattle=!!me.attempt_started_at&&!me.attempt_finished_at;
    const cleared=status.status==='cleared'||n(status.current_hp)<=0;

    if(cleared){ alert('レイドはすでに討伐されています。'); return; }
    if(inBattle&&isOrphanedAttempt(status)){ await recoverOrphanedAttempt(status); return; }
    if(inBattle){ alert('挑戦中は残り挑戦をスキップできません。'); return; }
    if(attemptCount<=0){ alert('1回以上挑戦してから使用してください。'); return; }
    if(attemptCount>=3){ return; }

    const remaining=Math.max(0,3-attemptCount);
    const ok=confirm(
      `残り${remaining}回の挑戦をスキップします。\n\n`+
      `現在のBEST ${fmt(bestDamage)} DAMAGE が共有HPへ反映されます。\n\n`+
      `この操作は取り消せません。\n\nOK？`
    );
    if(!ok) return;

    const btn=document.getElementById('daily-raid-finalize-best');
    const startBtn=document.getElementById('daily-raid-start');
    if(btn) btn.disabled=true;
    if(startBtn) startBtn.disabled=true;

    try{
      let result=status;

      // build1563: 専用RPCで3/3として確定する。
      // 旧方式（begin→即submit(0)）はサーバーの5秒ガードで必ず失敗し、挑戦中のまま止まっていた。
      try{
        result=normalizeStatus(await rpc('skip_daily_raid_remaining_v2',{p_user_id:uid()}));
      }catch(err){
        if(isMissingRpc(err)) throw new Error('サーバーの更新が必要です（skip_daily_raid_remaining_v2 が未適用）。');
        throw err;
      }
      if(!result || result.ok===false){
        throw new Error(result&&result.message||'残り挑戦のスキップ処理に失敗しました');
      }
      currentStatus=result;

      const latest=await fetchStatus();
      if(latest) result=latest;
      currentStatus=result;

      if(result){
        await hydrateMemberPanels(result);
        render(result);
      }
      refreshFriendHomeNotice();

      if(result&&(result.status==='cleared'||n(result.current_hp)<=0)){
        try{ window.dispatchEvent(new CustomEvent('sasaphia-daily-raid-cleared',{detail:result})); }catch(_){}
        if(typeof window.refreshRaidClearRewardNotice==='function'){
          try{ window.refreshRaidClearRewardNotice(); }catch(_){}
        }
      }
    }catch(err){
      console.error('[raid] skip remaining attempts failed',err);
      alert(err&&err.message?err.message:'残り挑戦をスキップできませんでした。');
      try{
        const latest=await fetchStatus();
        if(latest){ await hydrateMemberPanels(latest); render(latest); }
      }catch(_){}
    }finally{
      if(btn) btn.disabled=false;
      if(startBtn) startBtn.disabled=false;
    }
  }

  // build2120: 管理者試遊のボス選択。キャンセルで null。
  function pickAdminTestBoss(status){
    return new Promise(resolve=>{
      const todayKey=(status&&status.boss&&status.boss.key)||'sigma';
      document.getElementById('raid-admin-boss-picker')?.remove();
      const wrap=document.createElement('div');
      wrap.id='raid-admin-boss-picker';
      wrap.style.cssText='position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(10,10,20,.62);font-family:inherit';
      const box=document.createElement('div');
      box.style.cssText='width:min(86vw,320px);background:#fff;border-radius:14px;padding:16px 14px 12px;box-shadow:0 10px 40px rgba(0,0,0,.4);color:#222';
      box.innerHTML='<div style="font-weight:700;font-size:15px;margin-bottom:4px">管理者試遊：ボスを選択</div>'+
        '<div style="font-size:11px;color:#666;margin-bottom:10px">記録・報酬・挑戦回数には反映されません</div>'+
        '<label style="display:flex;align-items:center;gap:8px;margin:0 0 10px;padding:8px 10px;border-radius:10px;background:#f7ecec;font-size:13px;font-weight:700;color:#7a1f2b"><input type="checkbox" data-admin-super'+(adminSuperTest?' checked':'')+'>超レイドで試遊（敵の攻撃2倍・弾幕強化）</label>';
      const finish=v=>{ const cb=box.querySelector('[data-admin-super]'); adminSuperTest=!!(cb&&cb.checked); wrap.remove(); resolve(v); };
      Object.keys(RAID_BOSS_DEFS).filter(key=>(key===SPECIAL_BOSS.key)===isSpecial()).forEach(key=>{
        const def=RAID_BOSS_DEFS[key];
        const b=document.createElement('button');
        b.type='button';
        b.textContent=def.name+(key===todayKey?'（本日のボス）':'');
        b.style.cssText='display:block;width:100%;margin:0 0 8px;padding:11px 10px;border-radius:10px;border:1px solid #c9a35f;background:'+(key===todayKey?'#f6efe0':'#fafafa')+';font-size:14px;font-weight:700;color:#222';
        b.onclick=()=>finish(key);
        box.appendChild(b);
      });
      const cancel=document.createElement('button');
      cancel.type='button';
      cancel.textContent='キャンセル';
      cancel.style.cssText='display:block;width:100%;padding:9px;border:0;background:none;color:#777;font-size:13px';
      cancel.onclick=()=>finish(null);
      box.appendChild(cancel);
      wrap.appendChild(box);
      wrap.addEventListener('click',e=>{ if(e.target===wrap) finish(null); });
      document.body.appendChild(wrap);
    });
  }

  async function start(){
    const btn=document.getElementById('daily-raid-start');
    if(btn&&btn.dataset.resetTicket==='1'){ await useRaidResetTicket(); return; } // build1813
    if(btn) btn.disabled=true;
    try{
      // ロビーの「挑戦する」では挑戦回数を消費しない。
      // ここではパーティ編成画面を開くだけ。
      const status=currentStatus||await fetchStatus();
      if(!status||!status.raid_id) throw new Error('レイド情報を取得できません');
      const todayCleared=status.status==='cleared'||n(status.current_hp)<=0;
      if(!isAdmin()&&todayCleared&&isRankRewardClaimable(status)){ await claimRankReward(); return; }

      const hp=n(status.current_hp);
      const maxHp=n(status.max_hp)||100000;

      if(isAdmin()){
        // build2120: 管理者試遊はボスを選べる（その日のボス以外も確認できる）。記録は保存しない。
        const pickedKey=await pickAdminTestBoss(status);
        if(!pickedKey){ if(btn) btn.disabled=false; return; }
        close();
        window.__shootingReturnContext={type:'raidLobby',slot:raidSlot};
        const todayKey=status&&status.boss&&status.boss.key;
        const adminBossDef=pickedKey===todayKey?getBossDef(status):Object.assign({key:pickedKey},RAID_BOSS_DEFS[pickedKey]);
        // build2370: 管理者試遊のHPは「通常HP」を基準に、試遊する方式（通常／超）で決める。
        //  その日のレイドが超（HP2倍）のまま通常で試遊すると、ゲージ1本が10万になっていた
        const adminBaseHp=isSuperRaid(status)?Math.max(1,Math.round(maxHp/2)):maxHp;
        const adminMaxHp=adminSuperTest?adminBaseHp*2:adminBaseHp;
        window.openShootingEvent({
          stageId:STAGE_ID,
          enemyId:adminBossDef.enemyId,
          raidContext:{
            bossKey:adminBossDef.key,
            enemyId:adminBossDef.enemyId,
            raidId:status.raid_id||'admin-test',
            currentHp:adminMaxHp,
            maxHp:adminMaxHp,
            raidDate:status.raid_date||'',
            adminTest:true,
            slot:raidSlot,
            pendingAttempt:false,
            attemptStarted:true,
            superRaid:adminSuperTest   // build2345: 管理者試遊で超レイドを確認できる
          }
        });
        return;
      }

      const me=status.me||{};
      const attemptCount=Math.max(0,Math.min(3,n(me.attempt_count)));
      const inBattle=!!me.attempt_started_at&&!me.attempt_finished_at;
      const cleared=status.status==='cleared'||hp<=0;

      if(cleared) throw new Error('レイドはすでに討伐されています');
      if(inBattle) throw new Error('現在挑戦中のレイドがあります');
      if(attemptCount>=3) throw new Error('本日の3回の挑戦は終了しています');

      close();
      window.__shootingReturnContext={type:'raidLobby',slot:raidSlot};
      const bossDef=getBossDef(status);
      window.openShootingEvent({
        stageId:STAGE_ID,
        enemyId:bossDef.enemyId,
        raidContext:{
          bossKey:bossDef.key,
          enemyId:bossDef.enemyId,
          raidId:status.raid_id,
          currentHp:hp,
          maxHp,
          raidDate:status.raid_date||'',
          adminTest:false,
          slot:raidSlot, // build2543
          pendingAttempt:true,
          attemptStarted:false,
          attemptCount,
          broken:status.broken===true,
          // build1662: 周回制
          lapMode:status.lap_mode===true,
          lap:Math.max(1,n(status.lap)||1),
          lapHp:Math.max(1,n(status.lap_hp)||maxHp),
          superRaid:isSuperRaid(status)   // build2345
        }
      });
    }catch(err){
      console.error('[raid] party select open failed',err); alert(err&&err.message?err.message:'レイドを開始できませんでした。');
      if(btn) btn.disabled=false;
      try{ const status=await fetchStatus(); if(status){await hydrateMemberPanels(status);render(status);} }catch(_){ }
    }
  }

  async function finishAttempt(damage,meta){
    if(isAdmin()){ console.info('[raid] ADMIN TEST result (DB not updated)',{damage:n(damage),meta:meta||{}}); return currentStatus; }
    if(finishPromise) return finishPromise;
    const slot=meta&&meta.slot||raidSlot, shown=()=>slot===raidSlot; // 戦った枠へ送る
    finishPromise=(async()=>{
      try{
        const result=normalizeStatus(await submitDamage(damage,slot),!shown());
        if(shown()) currentStatus=result; refreshFriendHomeNotice();
        if(result&&meta&&Array.isArray(meta.partyIds)) await saveBestParty(result,damage,meta,slot);
        if(result&&(result.status==='cleared'||n(result.current_hp)<=0)){
          try{ window.dispatchEvent(new CustomEvent('sasaphia-daily-raid-cleared',{detail:result})); }catch(_){ }
          if(typeof window.refreshRaidClearRewardNotice==='function'){ try{ window.refreshRaidClearRewardNotice(); }catch(_){ } }
        }
        const root=document.getElementById('daily-raid-root');
        if(shown()&&root&&root.getAttribute('aria-hidden')==='false'&&result){ await hydrateMemberPanels(result); render(result); }
        return result;
      }catch(err){ console.error('[raid] damage submit failed',err,meta||{}); return null; }
      finally{ setTimeout(()=>{finishPromise=null;},300); }
    })();
    return finishPromise;
  }

  function setupFriendHomeNotice(){
    ensureFriendNoticeDot();
    ensureRaidNoticeDot();
    try{
      const dbReady=window._dbLoadPromise;
      if(dbReady&&typeof dbReady.then==='function') Promise.resolve(dbReady).catch(()=>null).then(()=>refreshFriendHomeNotice());
    }catch(_){ }
    setTimeout(refreshFriendHomeNotice,500); setTimeout(refreshFriendHomeNotice,1800); setTimeout(refreshFriendHomeNotice,5000);
    window.addEventListener('focus',refreshFriendHomeNotice);
    document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') refreshFriendHomeNotice(); });
    document.addEventListener('click',e=>{ const btn=e.target&&e.target.closest?e.target.closest('.friend-req-accept,.friend-req-decline'):null; if(btn)setTimeout(refreshFriendHomeNotice,450); },true);
    window.addEventListener('sasaphia-daily-raid-cleared',()=>setTimeout(refreshFriendHomeNotice,100));
    setInterval(refreshFriendHomeNotice,60000);
  }

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',setupFriendHomeNotice,{once:true}); else setupFriendHomeNotice();

  window.RaidEvent={fetchStatus,finishAttempt,skipRemainingAttempts,refreshFriendHomeNotice,refreshHomeNotices:refreshFriendHomeNotice,getCurrentStatus:()=>currentStatus,showJoinList,startRecruiting};
  window.openDailyRaid=open;
  window.openSpecialRaid=(options)=>{
    if(!isAdmin()&&!isSpecialOpenNow()){ const t=Date.now()<SPECIAL_START?'正月特別降臨は、まもなく始まります':'正月特別降臨は終了しました'; if(typeof window.showToast==='function') window.showToast(t); else alert(t); return false; }
    return open(Object.assign({},options,{slot:'special'}));
  };
  window.isSpecialRaidOpenNow=isSpecialOpenNow;
  // build1594: 起動時と、日付が変わったあと（5分ごとに確認）にバナーを当日のボスへ。
  setTimeout(()=>refreshRaidHomeBanner(0),1200);
  setInterval(()=>{ if(!readCachedBoss()) refreshRaidHomeBanner(0); },5*60*1000);
  window.closeDailyRaid=close;
  window.startDailyRaidBattle=start;
})();
