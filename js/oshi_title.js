/* =========================================================
   build2583: 称号「○○推し I〜IV」
   ・キャラごとの総使用回数（出撃のたびに編成3人へ1回ずつ。shooting_character_usage）が
     100／300／500／1,000回に届くと、そのキャラの称号がもらえる（title_id = 'oshi_' + キャラID、level = 1〜4）
   ・効果：装備中だけ、そのキャラのATK ×1.10／1.15／1.20／1.25。スコアアタックでは効かない（shooting_core.js）
   ・所持・装備はサーバーが正（get_my_titles / equip_title / get_public_titles）。回数は get_my_character_usage()
   ・サーバーに get_my_character_usage が無い間は、画面に何も出さない
   名前・段階・倍率はこのファイルの先頭だけ直せばよい。称号の仕組み本体は js/title_system.js
   ========================================================= */
(function(){
  'use strict';
  const STEPS = Object.freeze([100, 300, 500, 1000]);
  const ATK = Object.freeze({ base:10, perLv:5 });          // I=10% … IV=25%
  const ROMAN = ['', 'I', 'II', 'III', 'IV'];
  const SEEN = 'zeraphia_oshi_seen_v1:';                    // お知らせ済みの段階（端末に保存）
  const usage = new Map();
  let ready = false, loading = null, waitTimer = 0;

  const uid = () => { try{ return String(localStorage.getItem('zukan_user_id') || '').trim().toLowerCase(); }catch(_){ return ''; } };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = n => Number(n || 0).toLocaleString('ja-JP');
  // CHARACTERS は index.html の const なので window から見えないことがある
  function charaOf(id){ const l = window.CHARACTERS || (typeof CHARACTERS !== 'undefined' ? CHARACTERS : null); return Array.isArray(l) ? l.find(c => c && Number(c.id) === Number(id)) || null : null; }
  const levelOf = n => STEPS.filter(s => Number(n) >= s).length;
  const atkOf = lv => lv > 0 ? ATK.base + (lv - 1) * ATK.perLv : 0;
  const atkText = lv => '+' + atkOf(lv) + '%';
  const titleId = id => 'oshi_' + Number(id);
  const charaIdOf = tid => { const m = /^oshi_(\d+)$/.exec(String(tid || '')); return m ? Number(m[1]) : 0; };

  // title_system.js から呼ばれる：title_id → 称号の定義
  const defs = new Map();
  function titleOf(tid){
    const id = charaIdOf(tid); if(!id) return null;
    if(defs.has(id)) return defs.get(id);
    const c = charaOf(id), name = (c && c.name) || 'キャラ';
    const el = String((c && (Array.isArray(c.element) ? c.element[0] : c.element)) || 'neutral').toLowerCase();
    const d = Object.freeze({
      id: titleId(id), charaId: id, charaName: name, rarity: 'OSHI', name: name + '推し', tone: 'oshi el-' + el + (name.length > 5 ? ' nm-long' : ''),
      desc: name + 'と出撃を重ねた者に贈られる称号。', how: name + 'と' + STEPS[0] + '回出撃する',
      effect: Object.freeze({ kind:'chara_atk', base:ATK.base, perLv:ATK.perLv, maxLv:STEPS.length }),
      tiers: Object.freeze(STEPS.map((_, i) => Object.freeze({ min:i + 1, key:'t' + (i + 1), label:ROMAN[i + 1] })))
    });
    if(c) defs.set(id, d);
    return d;
  }

  async function load(){
    if(loading) return loading;
    const sb = window.zsSupabase;
    if(!sb || typeof sb.rpc !== 'function' || !uid()) return false;
    loading = (async () => {
      try{
        const res = await sb.rpc('get_my_character_usage');
        if(res && res.error) throw res.error;
        const rows = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
        if(!Array.isArray(rows)) return false;
        usage.clear();
        rows.forEach(r => { const id = Number(r && r.character_id), n = Number(r && r.use_count); if(id > 0 && n > 0) usage.set(id, n); });
        ready = true; bindProfile(); return true;
      }catch(err){
        if(!err || err.code !== 'PGRST202') console.warn('[oshi] usage skipped', err && (err.message || err));
        return false;
      }finally{ loading = null; }
    })();
    return loading;
  }
  const count = id => usage.get(Number(id)) || 0;
  const ranking = () => Array.from(usage.entries()).filter(e => charaOf(e[0])).sort((a, b) => b[1] - a[1]);

  const badge = (id, lv) => window.ZeraphiaTitles ? window.ZeraphiaTitles.badgeHTML(titleId(id), lv) : '';

  // 称号の一覧に出す1行
  function progressText(id){
    const n = count(id), lv = levelOf(n), next = STEPS[lv];
    return '一緒に出撃 ' + num(n) + '回' + (next ? '・次の' + ROMAN[lv + 1] + 'まで、あと' + num(next - n) + '回' : '・最高段階');
  }

  // ---------- プロフィールの「総プレイ回数」→ キャラごとの使用回数 ----------
  async function openUsage(){
    if(!(await load()) && !ready){ if(typeof window.showToast === 'function') window.showToast('使用回数を読み込めませんでした'); return; }
    document.getElementById('oshi-usage')?.remove();
    const rows = ranking(), top = rows.length ? rows[0][1] : 1, CC = window.CharaCard, el = document.createElement('div');
    const row = ([id, n], i) => {
      const c = charaOf(id);
      return '<div class="us-row' + (i < 5 ? ' is-top' : '') + '"><b class="no">' + (i + 1) + '</b><span class="fc"><img data-zcc="' + id + '" alt="" loading="lazy" decoding="async"></span>' +
        '<span class="tx"><span class="l1"><span class="nm">' + esc(c.name) + '</span><span class="ct"><b>' + num(n) + '</b>回</span></span>' +
        '<span class="oshi-bar" aria-hidden="true"><i style="width:' + Math.max(1, Math.round(n / top * 100)) + '%"></i></span>' + '</span></div>';
    };
    el.id = 'oshi-usage'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'キャラごとの使用回数');
    el.innerHTML = '<section><h3>キャラごとの使用回数</h3><p class="nt">出撃のたびに、編成した全員を1回ずつ数えています<br>（2026年9月20日から）</p>' +
      '<div class="ls">' + (rows.length ? '<h4>TOP 5</h4>' + rows.slice(0, 5).map(row).join('') : '<div class="zcc-empty">まだ記録がありません</div>') +
      (rows.length > 5 ? '<button type="button" class="zcc-btn more" data-more>その他も見る（' + (rows.length - 5) + '人）</button>' : '') + '</div>' +
      '<button type="button" class="zcc-btn" data-x>閉じる</button></section>';
    el.addEventListener('click', e => {
      if(e.target === el || e.target.closest('[data-x]')){ el.remove(); return; }
      const m = e.target.closest('[data-more]');
      if(m){ m.outerHTML = '<h4>その他</h4>' + rows.slice(5).map((r, i) => row(r, i + 5)).join(''); CC.fillImages(el); }
    });
    document.body.appendChild(el);
    CC.fillImages(el);
  }
  // 回数を読めるようになったら、プロフィールの「総プレイ回数」をタップできるようにする
  function bindProfile(){
    const v = document.getElementById('zpp-plays'), cell = v && v.parentElement;
    if(!cell || cell.classList.contains('zpp-plays-btn')) return;
    cell.classList.add('zpp-plays-btn'); cell.setAttribute('role', 'button'); cell.setAttribute('tabindex', '0'); cell.setAttribute('aria-label', '総プレイ回数。キャラごとの使用回数を見る');
    cell.addEventListener('click', () => { void openUsage(); });
    cell.addEventListener('keydown', e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); void openUsage(); } });
  }

  // ---------- お知らせ ----------
  function readSeen(){ try{ return JSON.parse(localStorage.getItem(SEEN + uid()) || 'null'); }catch(_){ return null; } }
  function saveSeen(){ const o = {}; usage.forEach((n, id) => { const lv = levelOf(n); if(lv) o[id] = lv; }); try{ localStorage.setItem(SEEN + uid(), JSON.stringify(o)); }catch(_){} }
  // ホームが見えていて、上に何も重なっていない時だけ出す
  function homeIsClear(){
    if(document.hidden || window.__zsBattleRunning) return false;
    const e = document.elementFromPoint(innerWidth / 2, innerHeight * .45);
    return !!(e && e.closest('#screen-main'));
  }
  function notice(){
    if(!ready || waitTimer) return;
    const seen = readSeen(), up = ranking().filter(([id, n]) => levelOf(n) > Number(seen && seen[id] || 0));
    if(!up.length){ if(!seen && usage.size) saveSeen(); return; }
    let ok = 0, tries = 0;
    waitTimer = setInterval(() => {
      if(++tries > 600){ clearInterval(waitTimer); waitTimer = 0; return; }
      ok = homeIsClear() ? ok + 1 : 0;
      if(ok < 2) return;
      clearInterval(waitTimer); waitTimer = 0;
      showCard(up, !seen); saveSeen();
    }, 700);
  }
  function showCard(up, first){
    document.getElementById('oshi-card')?.remove();
    const [id, n] = up[0], lv = levelOf(n), c = charaOf(id), el = document.createElement('div');
    el.id = 'oshi-card'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '称号のお知らせ');
    const more = up.length - 1;
    el.innerHTML = '<section><p class="en">' + (first ? 'WITH YOU' : 'NEW TITLE') + '</p><h3>' + (first ? 'いちばん長く<br>一緒にいたのは' : (lv > 1 ? '称号が上がりました' : '新しい称号が届きました')) + '</h3>' +
      '<div class="face"><img data-zcc="' + id + '" alt=""></div><div class="nm">' + esc(c.name) + '</div>' +
      '<div class="ct">一緒に出撃 <b>' + num(n) + '</b>回</div><div class="bd">' + badge(id, lv) + '</div>' +
      '<p class="ef">装備すると、' + esc(c.name) + 'のATK ' + atkText(lv) + '</p>' +
      (more ? '<p class="mr">ほかに' + more + '人の称号が' + (first ? '届いています' : '上がりました') + '</p>' : '') +
      '<div class="bt"><button type="button" class="zcc-btn" data-x>閉じる</button><button type="button" class="zcc-btn ok" data-go>称号を見る</button></div></section>';
    el.addEventListener('click', e => {
      if(e.target.closest('[data-go]')){ el.remove(); void window.ZeraphiaTitles.openSelector(); }
      else if(e.target.closest('[data-x]')) el.remove();
    });
    document.body.appendChild(el);
    window.CharaCard.fillImages(el);
  }

  // 回数を取り直して、段階が上がっていたら知らせる（起動時と、戦闘から戻った時）
  async function refresh(){
    if(!(await load())) return;
    if(window.ZeraphiaTitles){ try{ await window.ZeraphiaTitles.loadMine(true); }catch(_){} }
    notice();
  }
  window.OshiTitle = Object.freeze({ STEPS, titleOf, charaIdOf, levelOf, count, ready: () => ready, load, refresh, progressText, showCard, openUsage, ranking });

  function boot(n){ if(uid() && window.zsSupabase && charaOf(1)){ void refresh(); return; } if(n < 100) setTimeout(() => boot(n + 1), 500); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => boot(0), { once:true }); else boot(0);
})();
