(function(){
  'use strict';
  const S=()=>window.Site;let mainMap=null,homeMap=null,mainLayer=null,homeLayer=null,ready=false;
  const $=s=>document.querySelector(s);
  function pinIcon(candidate){return L.divIcon({className:'',html:`<div class="custom-pin ${candidate?'candidate':''}"><span>●</span></div>`,iconSize:[28,28],iconAnchor:[14,26],popupAnchor:[0,-24]});}
  function tiles(map){L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(map);}
  function createMap(el,zoom=5){if(!window.L||!el)return null;const map=L.map(el,{scrollWheelZoom:false,zoomControl:true,preferCanvas:true,minZoom:4,maxZoom:18}).setView([36.2,137.6],zoom);tiles(map);return map;}
  function markerGroup(){return window.L?.markerClusterGroup?L.markerClusterGroup({showCoverageOnHover:false,spiderfyOnMaxZoom:true,disableClusteringAtZoom:15,maxClusterRadius:46}):L.featureGroup();}
  function init(){if(!window.L||!S()?.data.locations.length)return;
    const workSelect=$('#mapWorkFilter'),regionSelect=$('#mapRegionFilter');
    workSelect.innerHTML='<option value="all">すべての作品</option>'+S().data.works.map(w=>`<option value="${w.id}">${S().escapeHtml(w.name)}</option>`).join('');
    const regions=[...new Set(S().data.locations.map(l=>l.region).filter(Boolean))];regionSelect.innerHTML='<option value="all">すべての地域</option>'+regions.map(r=>`<option value="${S().escapeHtml(r)}">${S().escapeHtml(r)}</option>`).join('');
    mainMap=createMap($('#mainMap'));mainLayer=markerGroup();mainMap.addLayer(mainLayer);
    homeMap=createMap($('#homeMap'));homeLayer=markerGroup();homeMap.addLayer(homeLayer);
    ['mapSearch','mapWorkFilter','mapRegionFilter','mapTypeFilter','mapConfidenceFilter'].forEach(id=>$('#'+id).addEventListener(id==='mapSearch'?'input':'change',refresh));
    $('#resetMapFilters').addEventListener('click',()=>{['mapSearch','mapWorkFilter','mapRegionFilter','mapTypeFilter','mapConfidenceFilter'].forEach(id=>$('#'+id).value='all');$('#mapSearch').value='';refresh()});
    const storedWork=sessionStorage.getItem('filterWork');const storedRegion=sessionStorage.getItem('filterRegion');if(storedWork){workSelect.value=storedWork;sessionStorage.removeItem('filterWork')}if(storedRegion){regionSelect.value=storedRegion;sessionStorage.removeItem('filterRegion')}
    document.querySelectorAll('[data-map-view]').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('[data-map-view]').forEach(x=>x.classList.toggle('is-active',x===btn));document.querySelector('.map-layout')?.classList.toggle('show-list',btn.dataset.mapView==='list');document.querySelector('.map-layout')?.classList.toggle('show-map',btn.dataset.mapView==='map');if(btn.dataset.mapView==='map')invalidate()}));
    ready=true;refresh();renderHomeMarkers();
  }
  function filtered(){const query=$('#mapSearch').value.trim().toLowerCase();const w=$('#mapWorkFilter').value,r=$('#mapRegionFilter').value,t=$('#mapTypeFilter').value,c=$('#mapConfidenceFilter').value;
    return S().data.locations.filter(l=>{const works=l.workIds.map(id=>S().data.works.find(x=>x.id===id)?.name||'').join(' ');const hay=[l.name,l.prefecture,l.city,l.address,l.region,l.kind,works].join(' ').toLowerCase();return (!query||hay.includes(query))&&(w==='all'||(l.workIds||[]).includes(w))&&(r==='all'||l.region===r)&&(t==='all'||(l.shootingType||[]).some(x=>x.includes(t)))&&(c==='all'||l.confidence===c);});
  }
  function renderList(rows){const container=$('#mapLocationList');const mapped=rows.filter(l=>Number.isFinite(l.lat)&&Number.isFinite(l.lng));const notMapped=rows.filter(l=>!(Number.isFinite(l.lat)&&Number.isFinite(l.lng)));
    const item=l=>`<button class="map-location-item" data-location-id="${l.id}"><span class="location-item-marker ${l.confidence==='S'||l.confidence==='A'?'':'candidate'}">${l.confidence}</span><span><strong>${S().escapeHtml(l.name)}</strong><small>${S().escapeHtml(l.region||'地域未分類')} · ${S().escapeHtml(S().rankName(l.confidence))}${Number.isFinite(l.lat)?' · 地図表示あり':' · 地図未掲載'}</small></span></button>`;
    container.innerHTML=(mapped.length?`<div class="list-group-label">地図表示あり · ${mapped.length}件</div>${mapped.map(item).join('')}`:'')+(notMapped.length?`<div class="list-group-label">地図未掲載（地域・位置未確認） · ${notMapped.length}件</div>${notMapped.map(item).join('')}`:'')||'<p class="empty-state">該当する地点がありません。</p>';
    container.querySelectorAll('[data-location-id]').forEach(btn=>btn.addEventListener('click',()=>{const id=btn.dataset.locationId;const l=S().data.locations.find(x=>x.id===id);if(Number.isFinite(l?.lat)&&Number.isFinite(l?.lng)){mainMap.setView([l.lat,l.lng],Math.max(mainMap.getZoom(),14),{animate:true});mainLayer.eachLayer(m=>{if(m.options.locationId===id)m.openPopup()})}S().openLocation(id)}));
  }
  function refresh(){if(!ready)return;const rows=filtered(),mapped=rows.filter(l=>Number.isFinite(l.lat)&&Number.isFinite(l.lng));mainLayer.clearLayers();
    mapped.forEach(l=>{const m=L.marker([l.lat,l.lng],{icon:pinIcon(!['S','A'].includes(l.confidence)),locationId:l.id});m.bindPopup(`<strong>${S().escapeHtml(l.name)}</strong><br><span>${S().escapeHtml(l.region||'')}</span><br><button type="button" class="popup-open" data-popup-id="${l.id}">詳細を見る</button>`);m.on('popupopen',e=>{const b=e.popup.getElement()?.querySelector('[data-popup-id]');b?.addEventListener('click',()=>S().openLocation(l.id))});mainLayer.addLayer(m)});
    $('#mapCountLabel').textContent=`${rows.length}地点（地図 ${mapped.length}）`;$('#mapResultCount').textContent=`${rows.length}件`;$('#mapEmpty').classList.toggle('hidden',mapped.length>0);
    renderList(rows);
    if(mapped.length===1)mainMap.setView([mapped[0].lat,mapped[0].lng],12);else if(mapped.length>1)mainMap.fitBounds(L.latLngBounds(mapped.map(l=>[l.lat,l.lng])).pad(.18),{maxZoom:7});else mainMap.setView([36.2,137.6],5);
  }
  function renderHomeMarkers(){if(!homeMap||!homeLayer)return;homeLayer.clearLayers();const rows=S().data.locations.filter(l=>Number.isFinite(l.lat)&&Number.isFinite(l.lng));rows.forEach(l=>{const m=L.marker([l.lat,l.lng],{icon:pinIcon(!['S','A'].includes(l.confidence))});m.bindTooltip(l.name,{direction:'top'});m.on('click',()=>S().openLocation(l.id));homeLayer.addLayer(m)});if(rows.length)homeMap.fitBounds(L.latLngBounds(rows.map(l=>[l.lat,l.lng])).pad(.12),{maxZoom:6});}
  function filterByWork(id){if(!ready)return;$('#mapWorkFilter').value=id;refresh()}
  function filterByRegion(region){if(!ready)return;$('#mapRegionFilter').value=region;refresh()}
  function invalidate(){setTimeout(()=>mainMap?.invalidateSize(),80)}function invalidateHome(){setTimeout(()=>homeMap?.invalidateSize(),80)}
  window.MapUI={init,refresh,invalidate,invalidateHome,filterByWork,filterByRegion};
})();
