(function(){
  'use strict';const $=s=>document.querySelector(s);let ready=false;
  function open(){ $('#searchOverlay').classList.remove('hidden');$('#globalSearch').focus();render($('#globalSearch').value)}
  function close(){ $('#searchOverlay').classList.add('hidden')}
  function render(term){if(!window.Site?.data.works.length)return;const q=(term||'').trim().toLowerCase();const works=window.Site.data.works.filter(w=>!q||(w.name+' '+w.description).toLowerCase().includes(q)).slice(0,8);const locs=window.Site.data.locations.filter(l=>!q||[l.name,l.address,l.region,l.city,l.prefecture,l.scene].join(' ').toLowerCase().includes(q)).slice(0,10);const html=[...works.map(w=>`<button class="global-result" data-result-work="${w.id}"><span><strong>${window.Site.escapeHtml(w.name)}</strong><small>${window.Site.categoryName(w.category)} · ${window.Site.escapeHtml(w.status)}</small></span><span>作品 ↗</span></button>`),...locs.map(l=>`<button class="global-result" data-result-location="${l.id}"><span><strong>${window.Site.escapeHtml(l.name)}</strong><small>${window.Site.escapeHtml(l.region||'地域未分類')} · ${l.confidence}：${window.Site.rankName(l.confidence)}</small></span><span>聖地 ↗</span></button>`)].join('');$('#globalSearchResults').innerHTML=html||'<p>該当する作品・地点はありません。</p>';
    document.querySelectorAll('[data-result-work]').forEach(b=>b.addEventListener('click',()=>{window.Site.navigate('works');setTimeout(()=>window.Site.showWorkDetail(b.dataset.resultWork),80);close()}));
    document.querySelectorAll('[data-result-location]').forEach(b=>b.addEventListener('click',()=>{window.Site.openLocation(b.dataset.resultLocation);close()}));
  }
  function init(){if(ready)return;ready=true;$('#openSearch').addEventListener('click',open);$('#closeSearch').addEventListener('click',close);$('#searchOverlay').addEventListener('click',e=>{if(e.target.id==='searchOverlay')close()});$('#globalSearch').addEventListener('input',e=>render(e.target.value));}
  document.addEventListener('DOMContentLoaded',init);
})();
