(function(){
  'use strict';
  const DATA={works:[],locations:[],sources:[]};
  const SITE={data:DATA, currentCategory:'all', currentWork:null, toastTimer:null};
  const $=(s,r=document)=>r.querySelector(s);
  const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const escapeHtml=(v='')=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtDate=d=>d?d.replaceAll('-','/'):'発売日未確認';
  const categoryName=c=>({single:'シングル',album:'アルバム',photo:'写真集・フォトブック'}[c]||c);
  const rankName=r=>({S:'公式確認',A:'特定済み',B:'有力候補',C:'地域のみ',U:'調査中'}[r]||'調査中');
  function toast(message){const el=$('#toast');if(!el)return;el.textContent=message;el.classList.add('show');clearTimeout(SITE.toastTimer);SITE.toastTimer=setTimeout(()=>el.classList.remove('show'),2300);}
  function navigate(view){location.hash=view;}
  function setActiveView(){const key=(location.hash||'#home').slice(1).split('/')[0];const view=['home','map','works','plan','sources'].includes(key)?key:'home';$$('.view').forEach(el=>el.classList.toggle('is-active',el.dataset.view===view));$$('.main-nav a').forEach(a=>a.classList.toggle('active',a.dataset.nav===view));$('#mainNav')?.classList.remove('open');$('#navToggle')?.setAttribute('aria-expanded','false');if(view==='map')window.MapUI?.invalidate();if(view==='home')window.MapUI?.invalidateHome();if(view==='works')renderWorks();if(view==='plan')window.FavoritesUI?.render();}
  function confidenceClass(rank){return 'rank-'+String(rank||'u').toLowerCase();}
  function sourceById(id){return DATA.sources.find(s=>s.id===id);}
  function renderHome(){
    $('#statWorks').textContent=DATA.works.length;
    $('#statLocations').textContent=DATA.locations.length;
    $('#statOfficial').textContent=DATA.locations.filter(l=>l.confidence==='S').length;
    $('#statUnverified').textContent=DATA.locations.filter(l=>['U','C'].includes(l.confidence)).length;
    $('#homeRegions').innerHTML=[...new Set(DATA.locations.map(l=>l.region).filter(Boolean))].map(region=>{const rows=DATA.locations.filter(l=>l.region===region);const mapped=rows.filter(l=>Number.isFinite(l.lat)&&Number.isFinite(l.lng)).length;return `<button class="region-card" data-region="${escapeHtml(region)}"><span><strong>${escapeHtml(region)}</strong><small>${rows.length}件の記録／地図表示 ${mapped}件</small></span><span class="region-count">${rows.length.toString().padStart(2,'0')}</span></button>`}).join('');
    $('#homeNotes').innerHTML=`<article class="research-note"><strong>『恋はMovie』× 大慶園</strong><p>本人インタビューでMV撮影地と説明されています。施設内のカット位置は調査継続中です。</p></article><article class="research-note"><strong>『パスタ』× 喫茶銀座</strong><p>旧住所と2026年8月9日の閉店は確認済み。MVとの関連はまだ確定していません。</p></article><article class="research-note"><strong>『Sheer』の撮影地域</strong><p>種子島・伊東は確認済み。海岸や喫茶店の個別地点は特定していません。</p></article>`;
  }
  function renderSources(){
    $('#sourcesList').innerHTML=DATA.sources.map(s=>`<article class="source-card"><span class="source-type ${s.type==='fan'?'fan':''}">${s.type==='official'?'公式':s.type==='interview'?'インタビュー':s.type==='fan'?'ファン情報':'施設情報'}</span><div><strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.publisher)}　${escapeHtml(s.date||'')}</small><p>${escapeHtml(s.note||'')}</p><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">出典を開く ↗</a></div></article>`).join('');
  }
  function renderWorks(){
    const cat=SITE.currentCategory;const term=($('#worksSearch')?.value||'').trim().toLowerCase();
    const filtered=DATA.works.filter(w=>(cat==='all'||w.category===cat)&&(!term||(w.name+' '+w.description+' '+w.track).toLowerCase().includes(term)));
    $('#worksCountLabel').textContent=`${filtered.length}作品`;
    $('#worksGrid').innerHTML=filtered.map(w=>{const n=w.locationIds.map(id=>DATA.locations.find(l=>l.id===id)).filter(Boolean).length;const style=w.category==='album'?'album-art':w.category==='photo'?'photo-art':'';const label=w.category==='single'?'SINGLE':w.category==='album'?'ALBUM':'PHOTO';return `<article class="work-card" data-work-id="${w.id}" tabindex="0" role="button" aria-label="${escapeHtml(w.name)}の詳細"><div class="work-art ${style}"><span>${escapeHtml(w.name)}</span><small>${label} · ITO MIKU</small></div><div class="work-card-body"><div class="work-card-meta"><span class="work-category">${categoryName(w.category)}</span><span>${fmtDate(w.releaseDate)}</span></div><h3>${escapeHtml(w.name)}</h3><p>${escapeHtml(w.status||'調査中')}</p><div class="work-card-foot"><span>関連記録 ${n}件</span><span class="work-open">詳細を見る ↗</span></div></div></article>`}).join('')||'<p class="empty-state">該当する作品はありません。</p>';
    $$('.work-card').forEach(card=>{const open=()=>showWorkDetail(card.dataset.workId);card.addEventListener('click',open);card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}})});
  }
  function showWorkDetail(id){
    const w=DATA.works.find(x=>x.id===id);if(!w)return;SITE.currentWork=id;
    const locs=w.locationIds.map(lid=>DATA.locations.find(l=>l.id===lid)).filter(Boolean);
    const node=$('#workDetail');node.classList.remove('hidden');node.innerHTML=`<div class="work-detail-head"><div><p class="eyebrow">${categoryName(w.category)} · ${fmtDate(w.releaseDate)}</p><h2>${escapeHtml(w.name)}</h2><p>${escapeHtml(w.description)}</p><span class="status-label">${escapeHtml(w.status||'調査中')}</span></div><button class="mini-button" id="closeWorkDetail">閉じる ×</button></div><div class="work-detail-actions"><a class="button button-quiet" href="${escapeHtml(w.officialUrl||'#')}" target="_blank" rel="noopener noreferrer">公式作品情報 ↗</a>${w.videoUrl?`<a class="button button-quiet" href="${escapeHtml(w.videoUrl)}" target="_blank" rel="noopener noreferrer">公式動画・検索 ↗</a>`:''}<button class="button button-primary" id="showWorkMap">関連地点をマップで見る ↗</button></div><h3>関連する聖地・候補地点（${locs.length}件）</h3><div class="detail-locations">${locs.map(l=>`<article class="detail-location"><strong>${escapeHtml(l.name)}</strong><small>${escapeHtml(l.prefecture)} ${escapeHtml(l.city||'')} · ${l.confidence}：${rankName(l.confidence)}</small><button data-open-location="${l.id}">地点の詳細を見る →</button></article>`).join('')||'<p>現在、撮影地として登録できる地点はありません。一般公開の屋外撮影地が確認できた場合に追加します。</p>'}</div>`;
    $('#closeWorkDetail').addEventListener('click',()=>node.classList.add('hidden'));
    $('#showWorkMap').addEventListener('click',()=>{window.MapUI?.filterByWork(id);navigate('map')});
    $$('[data-open-location]',node).forEach(btn=>btn.addEventListener('click',()=>openLocation(btn.dataset.openLocation)));
    node.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function openLocation(id){
    const l=DATA.locations.find(x=>x.id===id);if(!l)return;
    const workNames=l.workIds.map(wid=>DATA.works.find(w=>w.id===wid)?.name).filter(Boolean).join('、')||'作品未紐付け';
    const srcs=(l.sources||[]).map(sid=>sourceById(sid)).filter(Boolean);
    const hasCoords=Number.isFinite(l.lat)&&Number.isFinite(l.lng);
    const rank=`<span class="rank ${confidenceClass(l.confidence)}">${escapeHtml(l.confidence||'U')}</span>`;
    $('#locationModalContent').innerHTML=`<p class="eyebrow">LOCATION DETAIL · ${escapeHtml(l.region||'地域未分類')}</p><h2 id="modalTitle">${escapeHtml(l.name)}</h2><div class="modal-meta">${rank}<span class="pill">${escapeHtml(rankName(l.confidence))}</span><span class="pill status">${escapeHtml(l.relation||'関連調査中')}</span></div><p class="modal-summary">${escapeHtml(l.scene||'撮影場面の詳細は未確認です。')}</p><div class="modal-info-grid"><div class="modal-info"><small>住所</small><strong>${escapeHtml(l.address||'未確認')}</strong></div><div class="modal-info"><small>関連作品</small><strong>${escapeHtml(workNames)}</strong></div><div class="modal-info"><small>撮影区分</small><strong>${escapeHtml((l.shootingType||[]).join('／')||'未確認')}</strong></div><div class="modal-info"><small>地図精度</small><strong>${escapeHtml(l.mapPrecision||'地図未掲載（位置未確認）')}</strong></div><div class="modal-info"><small>最寄り駅</small><strong>${escapeHtml(l.nearest||'未確認')}</strong></div><div class="modal-info"><small>現状</small><strong>${escapeHtml(l.currentStatus||'未確認')}</strong></div></div><section class="modal-section"><h3>アクセス</h3><p>${escapeHtml(l.access||'アクセス情報は未確認です。')}</p></section><section class="modal-section"><h3>現地での注意</h3><p>${escapeHtml(l.notes||'訪問前に施設・自治体の最新案内を確認してください。')}</p></section><section class="modal-section"><h3>根拠・出典</h3><p>${escapeHtml(l.relation||'関連調査中')}<br>最終確認日：${escapeHtml(l.lastChecked||'未記録')}</p>${srcs.length?srcs.map(s=>`<p><a class="text-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title)} ↗</a></p>`).join(''):'<p>紐付けられた出典はありません。</p>'}</section><div class="modal-actions"><button class="button button-primary" id="modalFavorite">♡ お気に入りに追加</button>${hasCoords?`<a class="button button-quiet" href="${escapeHtml(l.googleMaps||`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address||l.name)}`)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>`:`<a class="button button-quiet" href="${escapeHtml(l.googleMaps||`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address||l.name)}`)}" target="_blank" rel="noopener noreferrer">場所を検索 ↗</a>`}<button class="button button-quiet" id="copyAddress">住所をコピー</button></div>`;
    $('#locationModal').classList.remove('hidden');document.body.style.overflow='hidden';
    $('#modalFavorite').addEventListener('click',()=>window.FavoritesUI?.toggle(id));
    $('#copyAddress').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(l.address||l.name);toast('住所をコピーしました');}catch(e){toast('コピーできませんでした。住所を選択してください');}});
  }
  function closeLocation(){ $('#locationModal').classList.add('hidden');document.body.style.overflow=''; }
  async function init(){
    try{const [works,locations,sources]=await Promise.all(['works','locations','sources'].map(n=>fetch(`assets/data/${n}.json`).then(r=>{if(!r.ok)throw new Error(`${n}.json`);return r.json()})));DATA.works=works;DATA.locations=locations;DATA.sources=sources;
      renderHome();renderSources();renderWorks();window.FavoritesUI?.init();window.MapUI?.init();window.RouteUI?.init();setActiveView();
      $('#navToggle').addEventListener('click',()=>{const open=$('#mainNav').classList.toggle('open');$('#navToggle').setAttribute('aria-expanded',String(open));});
      window.addEventListener('hashchange',setActiveView);
      $('#closeLocationModal').addEventListener('click',closeLocation);$('#locationModal').addEventListener('click',e=>{if(e.target.id==='locationModal')closeLocation()});window.addEventListener('keydown',e=>{if(e.key==='Escape'){closeLocation();$('#searchOverlay').classList.add('hidden')}});
      $$('[data-open-category]').forEach(b=>b.addEventListener('click',()=>{SITE.currentCategory=b.dataset.openCategory;$$('[data-work-category]').forEach(t=>t.classList.toggle('is-active',t.dataset.workCategory===SITE.currentCategory));navigate('works');renderWorks()}));
      $$('[data-work-category]').forEach(b=>b.addEventListener('click',()=>{SITE.currentCategory=b.dataset.workCategory;$$('[data-work-category]').forEach(t=>t.classList.toggle('is-active',t===b));renderWorks();$('#workDetail').classList.add('hidden')}));
      $('#worksSearch').addEventListener('input',renderWorks);
      $$('#homeRegions .region-card').forEach(()=>{});
      $('#homeRegions').addEventListener('click',e=>{const b=e.target.closest('[data-region]');if(b){window.MapUI?.filterByRegion(b.dataset.region);navigate('map')}});
    }catch(err){console.error(err);document.body.insertAdjacentHTML('afterbegin','<div style="padding:15px;background:#fff0f0;color:#822">データの読み込みに失敗しました。GitHub PagesまたはローカルWebサーバー上で開いてください（file:// 直開きは非対応です）。</div>');}
  }
  SITE.$=$;SITE.$$=$$;SITE.escapeHtml=escapeHtml;SITE.toast=toast;SITE.navigate=navigate;SITE.rankName=rankName;SITE.categoryName=categoryName;SITE.openLocation=openLocation;SITE.showWorkDetail=showWorkDetail;
  window.Site=SITE;document.addEventListener('DOMContentLoaded',init);
})();
