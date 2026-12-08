(() => {
  'use strict';

  const DATA_BASE = 'assets/data/';
  const STORAGE_KEY = 'itoMikuPilgrimage.v1';
  const BACKUP_VERSION = 1;
  const state = {
    works: [], locations: [], sources: [],
    favorites: { version: 1, ids: [], visited: [], notes: {}, order: [] },
    activeWorkCategory: 'all',
    selectedWorkId: null,
    maps: {}, markers: {},
    mapFilters: { q: '', work: 'all', region: 'all', type: 'all', confidence: 'all', status: 'all' },
    mapBounds: null,
    toastTimer: null
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const byId = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const formatDate = value => {
    if (!value) return '発売日未確認';
    const d = new Date(`${value}T00:00:00`);
    return Number.isNaN(d.getTime()) ? '発売日未確認' : `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}`;
  };
  const categoryName = c => ({single:'シングル',album:'アルバム',photo:'写真集・フォトブック'}[c] || c || 'その他');
  const rankName = r => ({S:'公式確認',A:'特定済み',B:'有力候補',C:'地域のみ',U:'調査中'}[r] || '未分類');
  const validCoords = l => Number.isFinite(Number(l.lat)) && Number.isFinite(Number(l.lng)) && l.lat !== null && l.lng !== null;
  const getWork = id => state.works.find(w => w.id === id);
  const getLocation = id => state.locations.find(l => l.id === id);
  const getSource = id => state.sources.find(s => s.id === id);
  const isFavorite = id => state.favorites.ids.includes(id);

  function toast(message) {
    const el = byId('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  function loadSavedData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') throw new Error('invalid storage');
      const validIds = new Set(state.locations.map(l => l.id));
      const ids = Array.isArray(parsed.ids) ? parsed.ids.filter(id => validIds.has(id)) : [];
      const visited = Array.isArray(parsed.visited) ? parsed.visited.filter(id => validIds.has(id) && ids.includes(id)) : [];
      const rawOrder = Array.isArray(parsed.order) ? parsed.order.filter(id => validIds.has(id) && ids.includes(id)) : [];
      const order = [...new Set([...rawOrder, ...ids])];
      const notes = {};
      if (parsed.notes && typeof parsed.notes === 'object' && !Array.isArray(parsed.notes)) {
        for (const [id, note] of Object.entries(parsed.notes)) if (validIds.has(id) && typeof note === 'string') notes[id] = note.slice(0, 5000);
      }
      state.favorites = { version: 1, ids: [...new Set(ids)], visited: [...new Set(visited)], notes, order };
    } catch (err) {
      console.warn('保存データを読み込めませんでした。初期状態で起動します。', err);
      try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
      toast('保存データを読み込めなかったため、初期状態で起動しました');
    }
  }

  function saveData(showMessage = false) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.favorites));
      updateHeaderCount();
      if (showMessage) toast('このブラウザに保存しました');
      return true;
    } catch (err) {
      console.warn('localStorageへ保存できませんでした。', err);
      toast('ブラウザ保存が利用できません。JSONバックアップを使ってください');
      return false;
    }
  }

  function updateHeaderCount() {
    const count = state.favorites.ids.length;
    if (byId('headerFavCount')) byId('headerFavCount').textContent = count;
    if (byId('planCountLabel')) byId('planCountLabel').textContent = `${count}件`;
  }

  async function loadData() {
    const [works, locations, sources] = await Promise.all([
      fetch(`${DATA_BASE}works.json`).then(r => { if (!r.ok) throw new Error(`works.json: ${r.status}`); return r.json(); }),
      fetch(`${DATA_BASE}locations.json`).then(r => { if (!r.ok) throw new Error(`locations.json: ${r.status}`); return r.json(); }),
      fetch(`${DATA_BASE}sources.json`).then(r => { if (!r.ok) throw new Error(`sources.json: ${r.status}`); return r.json(); })
    ]);
    if (!Array.isArray(works) || !Array.isArray(locations) || !Array.isArray(sources)) throw new Error('JSONの形式が配列ではありません');
    state.works = works;
    state.locations = locations;
    state.sources = sources;
    validateDataLinks();
  }

  function validateDataLinks() {
    const workIds = new Set(state.works.map(w => w.id));
    const locIds = new Set(state.locations.map(l => l.id));
    const sourceIds = new Set(state.sources.map(s => s.id));
    state.works.forEach(w => {
      w.locationIds = (w.locationIds || []).filter(id => locIds.has(id));
    });
    state.locations.forEach(l => {
      l.works = (l.works || []).filter(id => workIds.has(id));
      l.sourceIds = (l.sourceIds || []).filter(id => sourceIds.has(id));
    });
    const duplicateWorks = state.works.length !== workIds.size;
    const duplicateLocations = state.locations.length !== locIds.size;
    if (duplicateWorks || duplicateLocations) console.warn('データ内に重複IDがあります。');
  }

  function renderHome() {
    const official = state.locations.filter(l => l.confidence === 'S' || l.confidence === 'A').length;
    const uncertain = state.locations.filter(l => ['B','C','U'].includes(l.confidence)).length;
    byId('statWorks').textContent = state.works.length;
    byId('statLocations').textContent = state.locations.length;
    byId('statOfficial').textContent = official;
    byId('statUnverified').textContent = uncertain;

    const regions = [...new Set(state.locations.map(l => l.region).filter(Boolean))];
    byId('homeRegions').innerHTML = regions.map(region => {
      const count = state.locations.filter(l => l.region === region).length;
      return `<button class="region-card" type="button" data-region-jump="${escapeHtml(region)}"><span>${count}件</span><strong>${escapeHtml(region)}</strong><small>候補・調査中を含む</small></button>`;
    }).join('');

    const noteItems = [
      ['喫茶銀座は閉業記録を保持','住所・閉業情報と『パスタ』MVとの関連確度は分けて掲載しています。'],
      ['『閃きハートビート』の公式クレジット','Special Thanks等のクレジットは、撮影カットの確証とは区別しています。'],
      ['39rpm「rotate」の撮影地','公式にMVとメイキングは確認できますが、海岸名・個別地点は未特定です。']
    ];
    byId('homeNotes').innerHTML = noteItems.map(([title, body]) => `<article class="note-card"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p></article>`).join('');
  }

  function renderWorks() {
    const q = (byId('worksSearch')?.value || '').trim().toLowerCase();
    const list = state.works.filter(w => (state.activeWorkCategory === 'all' || w.category === state.activeWorkCategory) && `${w.title} ${w.track} ${w.notes}`.toLowerCase().includes(q));
    byId('worksCountLabel').textContent = `${list.length}作品`;
    byId('worksGrid').innerHTML = list.length ? list.map(w => {
      const linked = (w.locationIds || []).length;
      const linkedLocs = w.locationIds.map(getLocation).filter(Boolean);
      const best = linkedLocs.some(l => ['S','A'].includes(l.confidence));
      return `<article class="work-card" role="button" tabindex="0" data-work-open="${escapeHtml(w.id)}" aria-label="${escapeHtml(w.title)}の詳細を開く">
        <div class="work-cover"><span class="cover-kind">${escapeHtml(categoryName(w.category).toUpperCase())}</span><span class="cover-title">${escapeHtml(w.title)}</span></div>
        <div class="work-meta"><h3>${escapeHtml(w.title)}</h3><p>${escapeHtml(formatDate(w.releaseDate))} ・ ${escapeHtml(w.track || '')}</p><div class="work-badges"><span class="pill">関連記録 ${linked}件</span><span class="pill ${best?'':'warn'}">${best?'根拠ありの地点':'調査・候補を含む'}</span></div></div>
      </article>`;
    }).join('') : '<div class="no-results">条件に一致する作品はありません。</div>';
    if (state.selectedWorkId && !getWork(state.selectedWorkId)) state.selectedWorkId = null;
    if (!state.selectedWorkId) byId('workDetail').classList.add('hidden');
  }

  function openWork(id) {
    const work = getWork(id);
    if (!work) return;
    state.selectedWorkId = id;
    const locs = (work.locationIds || []).map(getLocation).filter(Boolean);
    const detail = byId('workDetail');
    const yt = work.mvUrl || 'https://columbia.jp/artist-info/itomiku/movie/';
    const videoLabel = work.mvUrl && work.mvUrl.includes('youtube.com/watch') ? '公式MVを開く' : '公式動画情報を見る';
    detail.innerHTML = `<div class="detail-head"><div><p class="eyebrow">${escapeHtml(categoryName(work.category))} / WORK DETAIL</p><h2>${escapeHtml(work.title)}</h2><p>${escapeHtml(formatDate(work.releaseDate))}　${escapeHtml(work.track || '')}</p></div><div class="detail-actions"><a class="button button-outline" href="${escapeHtml(work.officialUrl || 'https://columbia.jp/itomiku/') }" target="_blank" rel="noopener noreferrer">公式作品情報 ↗</a><a class="button button-quiet" href="${escapeHtml(yt)}" target="_blank" rel="noopener noreferrer">${escapeHtml(videoLabel)} ↗</a><button class="button button-primary" type="button" id="workShowOnMap">関連地点を地図で見る</button></div></div>
      <div class="modal-section"><h3>作品メモ</h3><p>${escapeHtml(work.notes || '作品情報を確認中です。')}</p></div>
      <div class="modal-section"><h3>関連する聖地・調査記録（${locs.length}件）</h3><p>撮影地との関連が未確定の候補も含みます。各地点の確度と根拠を確認してください。</p>
      <div class="detail-locations">${locs.length ? locs.map(l => `<article class="detail-location-card"><div class="modal-tags"><span class="rank rank-${l.confidence.toLowerCase()}">${escapeHtml(l.confidence)}</span><span class="pill">${escapeHtml(l.status)}</span></div><strong>${escapeHtml(l.name)}</strong><p>${escapeHtml(l.relation)}</p><button class="button button-quiet" type="button" data-location-open="${escapeHtml(l.id)}">地点の詳細</button></article>`).join('') : '<p>現在、作品に紐づく地点データはありません。屋外ロケ地が見つからない場合は無理に登録しません。</p>'}</div></div>`;
    detail.classList.remove('hidden');
    detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const mapButton = byId('workShowOnMap');
    if (mapButton) mapButton.addEventListener('click', () => {
      state.mapFilters.work = id;
      byId('mapWorkFilter').value = id;
      navigate('map');
    });
  }

  function populateFilters() {
    byId('mapWorkFilter').innerHTML = '<option value="all">すべての作品</option>' + state.works.map(w => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.title)}</option>`).join('');
    const regions = [...new Set(state.locations.map(l => l.region).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'));
    byId('mapRegionFilter').innerHTML = '<option value="all">すべての地域</option>' + regions.map(r => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
  }

  function createLeafletMap(containerId, isMain = false) {
    const container = byId(containerId);
    if (!container || state.maps[containerId]) return state.maps[containerId] || null;
    if (!window.L || typeof window.L.map !== 'function') {
      container.innerHTML = `<div class="map-fallback"><strong>地図ライブラリを読み込めませんでした</strong><p>インターネット接続を確認してください。作品一覧・地点一覧・お気に入り機能は引き続き利用できます。</p><a class="text-link" href="https://www.openstreetmap.org/" target="_blank" rel="noopener">OpenStreetMapを開く ↗</a></div>`;
      if (isMain) byId('mainMapStatus').hidden = false, byId('mainMapStatus').textContent = '地図ライブラリが読み込めないため、地点一覧をご利用ください。';
      return null;
    }
    try {
      const map = L.map(containerId, { scrollWheelZoom: true, preferCanvas: true, zoomControl: true });
      map.fitBounds([[24.0, 122.0], [46.2, 146.2]], { padding: [10, 10] });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).addTo(map);
      const cluster = window.L.markerClusterGroup ? L.markerClusterGroup({ showCoverageOnHover: false, spiderfyOnMaxZoom: true, maxClusterRadius: 48 }) : L.layerGroup();
      cluster.addTo(map);
      state.maps[containerId] = { map, cluster, isMain };
      map.on('moveend', () => {
        if (containerId === 'mainMap') {
          state.mapBounds = map.getBounds();
          renderMapList();
        }
      });
      if (containerId === 'homeMap') setTimeout(() => map.invalidateSize(), 80);
      if (containerId === 'mainMap') {
        setTimeout(() => map.invalidateSize(), 100);
        renderMapMarkers(containerId);
      }
      return state.maps[containerId];
    } catch (err) {
      console.error('地図を初期化できませんでした。', err);
      container.innerHTML = `<div class="map-fallback"><strong>地図を表示できませんでした</strong><p>${escapeHtml(err.message)}</p><p>地点一覧と検索機能は利用できます。</p></div>`;
      return null;
    }
  }

  function markerColor(location) {
    if (location.visitStatus === 'closed' || String(location.status || '').includes('閉業')) return '#a56f70';
    if ((location.type || []).some(t => t.includes('写真集') || t.includes('フォトブック'))) return '#947eb0';
    if ((location.type || []).some(t => t.includes('メイキング'))) return '#bd895c';
    return ['S','A'].includes(location.confidence) ? '#5f8f84' : '#bf965d';
  }

  function renderMapMarkers(containerId = 'mainMap') {
    const mapObj = state.maps[containerId];
    if (!mapObj) return;
    mapObj.cluster.clearLayers();
    state.markers[containerId] = {};
    state.locations.filter(validCoords).forEach(location => {
      const marker = L.circleMarker([Number(location.lat), Number(location.lng)], {
        radius: containerId === 'homeMap' ? 7 : 9,
        color: '#ffffff', weight: 2,
        fillColor: markerColor(location), fillOpacity: .95
      });
      marker.bindPopup(`<strong>${escapeHtml(location.name)}</strong><br><span>${escapeHtml(location.region || '')} ・ ${escapeHtml(location.confidence)}：${escapeHtml(rankName(location.confidence))}</span><br><a href="#" data-popup-location="${escapeHtml(location.id)}">詳細を見る</a>`);
      marker.on('click', () => markSelectedList(location.id));
      marker.on('popupopen', e => {
        const link = e.popup.getElement()?.querySelector('[data-popup-location]');
        if (link) link.addEventListener('click', ev => { ev.preventDefault(); openLocation(location.id); });
      });
      mapObj.cluster.addLayer(marker);
      state.markers[containerId][location.id] = marker;
    });
    if (containerId === 'mainMap') applyMarkerFilters();
  }

  function markerPassesFilters(location) {
    const f = state.mapFilters;
    if (f.work !== 'all' && !(location.works || []).includes(f.work)) return false;
    if (f.region !== 'all' && location.region !== f.region) return false;
    if (f.confidence !== 'all' && location.confidence !== f.confidence) return false;
    if (f.status !== 'all' && (location.visitStatus || 'unknown') !== f.status) return false;
    if (f.type !== 'all' && !(location.type || []).some(t => t.includes(f.type) || (f.type === 'ジャケット' && t.includes('ジャケット')) || (f.type === '写真集' && t.includes('写真集')))) return false;
    const q = f.q.trim().toLowerCase();
    if (q) {
      const workNames = (location.works || []).map(id => getWork(id)?.title || '').join(' ');
      const hay = `${location.name} ${location.prefecture} ${location.city} ${location.region} ${location.address} ${location.station} ${location.relation} ${workNames}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function applyMarkerFilters() {
    const mapObj = state.maps.mainMap;
    if (!mapObj) return;
    Object.entries(state.markers.mainMap || {}).forEach(([id, marker]) => {
      const loc = getLocation(id);
      if (loc && markerPassesFilters(loc)) mapObj.cluster.addLayer(marker);
      else mapObj.cluster.removeLayer(marker);
    });
    const noPins = state.locations.filter(markerPassesFilters).every(l => !validCoords(l));
    byId('mapEmpty').classList.toggle('hidden', !noPins);
  }

  function renderMapList() {
    const f = state.mapFilters;
    const bounds = state.mapBounds;
    let list = state.locations.filter(markerPassesFilters);
    if (bounds) {
      list = list.filter(l => !validCoords(l) || bounds.contains([Number(l.lat), Number(l.lng)]));
    }
    const pinned = list.filter(validCoords).length;
    byId('mapResultCount').textContent = `${list.length}件`;
    byId('mapCountLabel').textContent = `${pinned}地点＋未掲載 ${list.length-pinned}件`;
    byId('mapLocationList').innerHTML = list.length ? list.map(l => `<button type="button" class="map-list-item" data-location-open="${escapeHtml(l.id)}"><strong><span class="rank rank-${l.confidence.toLowerCase()}">${escapeHtml(l.confidence)}</span> ${escapeHtml(l.name)}</strong><small>${escapeHtml(l.region)} ・ ${escapeHtml(l.status)}</small></button>`).join('') : '<div class="no-results">条件に一致する地点がありません。</div>';
    applyMarkerFilters();
  }

  function markSelectedList(id) {
    $$('.map-list-item').forEach(el => el.classList.toggle('selected', el.dataset.locationOpen === id));
    const target = $(`.map-list-item[data-location-open="${CSS.escape(id)}"]`);
    if (target) target.scrollIntoView({ block: 'nearest' });
  }

  function renderMap() {
    if (!state.maps.mainMap) createLeafletMap('mainMap', true);
    const mapObj = state.maps.mainMap;
    if (mapObj) setTimeout(() => mapObj.map.invalidateSize(), 80);
    state.mapBounds = mapObj ? mapObj.map.getBounds() : null;
    renderMapList();
    if (mapObj) renderMapMarkers('mainMap');
  }

  function openLocation(id) {
    const loc = getLocation(id);
    if (!loc) return;
    const works = (loc.works || []).map(getWork).filter(Boolean);
    const sources = (loc.sourceIds || []).map(getSource).filter(Boolean);
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.address || `${loc.name} ${loc.city || ''}`)}`;
    const favoriteLabel = isFavorite(id) ? 'お気に入りから削除' : 'お気に入りに追加';
    byId('locationModalContent').innerHTML = `
      <p class="eyebrow">LOCATION DETAIL / ${escapeHtml(loc.region || '地域未分類')}</p>
      <h2 id="modalTitle">${escapeHtml(loc.name)}</h2>
      <p class="modal-sub">${escapeHtml(loc.prefecture || '')} ${escapeHtml(loc.city || '')}</p>
      <div class="modal-tags"><span class="rank rank-${String(loc.confidence || 'U').toLowerCase()}">${escapeHtml(loc.confidence || 'U')}：${escapeHtml(rankName(loc.confidence))}</span><span class="pill">${escapeHtml(loc.status || '状況未確認')}</span>${(loc.type||[]).map(t=>`<span class="pill">${escapeHtml(t)}</span>`).join('')}</div>
      <div class="modal-section"><h3>作品との関係</h3><p>${escapeHtml(loc.relation || '作品との関係は未確認です。')}</p><p><strong>関連作品：</strong>${works.length ? works.map(w=>escapeHtml(w.title)).join('、') : '未登録'}</p></div>
      <div class="modal-section"><h3>住所・アクセス</h3><p><strong>住所：</strong>${escapeHtml(loc.address || '未確認')}</p><p><strong>最寄り駅：</strong>${escapeHtml(loc.station || '未確認')}</p><p><strong>アクセス：</strong>${escapeHtml(loc.access || '未確認')}</p>${loc.pinNote ? `<p><strong>地図ピン：</strong>${escapeHtml(loc.pinNote)}</p>` : ''}</div>
      <div class="modal-section"><h3>現地情報・注意事項</h3><p><strong>公開・営業状況：</strong>${escapeHtml(loc.status || '未確認')}</p><p><strong>立入・利用条件：</strong>${escapeHtml(loc.accessibility || '未確認')}</p><p><strong>巡礼時の注意：</strong>${escapeHtml(loc.notes || '訪問前に現地の最新案内を確認してください。')}</p></div>
      <div class="modal-section"><h3>情報の確度・未確認事項</h3><p>${escapeHtml(loc.confidence === 'S' ? '公式・本人発言等による根拠があります。' : loc.confidence === 'A' ? '複数の根拠が一致しています。' : loc.confidence === 'B' ? '有力な候補ですが、未確定部分があります。' : loc.confidence === 'C' ? '地域レベルまでの情報です。個別地点は特定されていません。' : '十分な根拠がないため調査中です。')}</p><p><strong>最終確認日：</strong>${escapeHtml(loc.lastChecked || '未記録')}</p>${sources.length ? sources.map(s=>`<a class="source-mini" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title)} ↗</a>`).join('') : '<p>出典URLは未登録です。</p>'}</div>
      <div class="modal-actions"><button class="button button-primary" type="button" data-favorite-toggle="${escapeHtml(loc.id)}">${favoriteLabel}</button><button class="button button-outline" type="button" data-copy-address="${escapeHtml(loc.id)}">住所をコピー</button><a class="button button-quiet" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>${validCoords(loc) ? `<button class="button button-outline" type="button" data-show-pin="${escapeHtml(loc.id)}">地図で位置を見る</button>` : ''}</div>`;
    byId('locationModal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    byId('locationModal').classList.add('hidden');
    document.body.style.overflow = '';
  }

  function toggleFavorite(id) {
    if (!getLocation(id)) return;
    if (isFavorite(id)) {
      state.favorites.ids = state.favorites.ids.filter(x => x !== id);
      state.favorites.visited = state.favorites.visited.filter(x => x !== id);
      delete state.favorites.notes[id];
      state.favorites.order = state.favorites.order.filter(x => x !== id);
      toast('お気に入りから削除しました');
    } else {
      state.favorites.ids.push(id);
      state.favorites.order.push(id);
      toast('お気に入りに追加しました');
    }
    saveData();
    if (!byId('locationModal').classList.contains('hidden')) openLocation(id);
    renderPlan();
    renderWorks();
  }

  function orderedFavoriteIds() {
    const favorites = state.favorites.ids;
    const order = state.favorites.order.filter(id => favorites.includes(id));
    return [...order, ...favorites.filter(id => !order.includes(id))];
  }

  function renderPlan() {
    const ids = orderedFavoriteIds();
    updateHeaderCount();
    byId('planEmpty').classList.toggle('hidden', ids.length > 0);
    byId('planList').classList.toggle('hidden', ids.length === 0);
    byId('planList').innerHTML = ids.map((id, index) => {
      const l = getLocation(id);
      if (!l) return '';
      const visited = state.favorites.visited.includes(id);
      return `<article class="plan-item" data-plan-id="${escapeHtml(id)}"><div class="plan-number">${index+1}</div><div><h3>${escapeHtml(l.name)}</h3><p class="plan-sub">${escapeHtml(l.region)} ・ ${escapeHtml(l.status)}</p><label class="plan-check"><input type="checkbox" data-visited="${escapeHtml(id)}" ${visited?'checked':''}> 訪問済み</label><textarea data-note="${escapeHtml(id)}" maxlength="5000" placeholder="訪問メモ・撮影したいカットなど…">${escapeHtml(state.favorites.notes[id] || '')}</textarea></div><div class="plan-item-buttons"><button type="button" data-plan-up="${escapeHtml(id)}" aria-label="上へ">↑</button><button type="button" data-plan-down="${escapeHtml(id)}" aria-label="下へ">↓</button><button type="button" data-location-open="${escapeHtml(id)}">詳細</button><button type="button" data-favorite-toggle="${escapeHtml(id)}" aria-label="削除">×</button></div></article>`;
    }).join('');
    const routeLink = byId('openGoogleRoute');
    if (routeLink) {
      const locations = ids.map(getLocation).filter(Boolean).filter(l => l.address && !l.address.includes('未確認'));
      if (!locations.length) {
        routeLink.href = 'https://www.google.com/maps';
        routeLink.setAttribute('aria-disabled','true');
      } else {
        const origin = locations[0].address;
        const destination = locations[locations.length - 1].address;
        const waypoints = locations.slice(1,-1).map(l => l.address).join('|');
        const mode = byId('routeTravelMode')?.value || 'driving';
        const params = new URLSearchParams({ api: '1', origin, destination, travelmode: mode });
        if (waypoints) params.set('waypoints', waypoints);
        routeLink.href = `https://www.google.com/maps/dir/?${params.toString()}`;
        routeLink.removeAttribute('aria-disabled');
      }
    }
  }

  function movePlan(id, direction) {
    const order = orderedFavoriteIds();
    const i = order.indexOf(id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    state.favorites.order = order;
    saveData();
    renderPlan();
  }

  function exportBackup() {
    const payload = { app: 'ito-miku-pilgrimage', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data: state.favorites };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `ito-miku-pilgrimage-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    toast('JSONバックアップを書き出しました');
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const payload = parsed?.data && parsed.app === 'ito-miku-pilgrimage' ? parsed.data : parsed;
        if (!payload || typeof payload !== 'object' || !Array.isArray(payload.ids)) throw new Error('バックアップ形式が正しくありません');
        const known = new Set(state.locations.map(l => l.id));
        const ids = [...new Set(payload.ids.filter(id => typeof id === 'string' && known.has(id)))];
        const visited = Array.isArray(payload.visited) ? [...new Set(payload.visited.filter(id => ids.includes(id)))] : [];
        const order = Array.isArray(payload.order) ? [...new Set(payload.order.filter(id => ids.includes(id)))] : [];
        const notes = {};
        if (payload.notes && typeof payload.notes === 'object' && !Array.isArray(payload.notes)) {
          for (const [id, note] of Object.entries(payload.notes)) if (ids.includes(id) && typeof note === 'string') notes[id] = note.slice(0,5000);
        }
        state.favorites = { version: 1, ids, visited, order: [...order, ...ids.filter(id => !order.includes(id))], notes };
        saveData(); renderPlan();
        toast(`バックアップを復元しました（${ids.length}件）`);
      } catch (err) { toast(`読み込み失敗：${err.message}`); }
      byId('importFile').value = '';
    };
    reader.onerror = () => toast('ファイルを読み込めませんでした');
    reader.readAsText(file);
  }

  async function copyAddress(id) {
    const l = getLocation(id);
    const text = l?.address || '';
    if (!text || text.includes('未確認')) { toast('コピーできる住所が登録されていません'); return; }
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const textarea = document.createElement('textarea'); textarea.value = text; textarea.style.position='fixed'; textarea.style.opacity='0'; document.body.appendChild(textarea); textarea.select();
        const ok = document.execCommand('copy'); textarea.remove(); if (!ok) throw new Error('copy unavailable');
      }
      toast('住所をコピーしました');
    } catch (_) { toast('コピーできませんでした。住所を選択してコピーしてください'); }
  }

  function renderSources() {
    byId('sourcesList').innerHTML = state.sources.map(s => `<article class="source-item"><strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.publisher)} ・ ${escapeHtml(s.kind)} ・ 確認：${escapeHtml(s.checked || '未記録')}</small><p>${escapeHtml(s.note || '')}</p><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">出典を開く ↗</a></article>`).join('');
  }

  function openGlobalSearch() {
    byId('searchOverlay').classList.remove('hidden');
    byId('globalSearch').focus();
    renderGlobalSearch('');
  }
  function renderGlobalSearch(q) {
    const query = q.trim().toLowerCase();
    const workMatches = state.works.filter(w => !query || `${w.title} ${w.track} ${w.notes}`.toLowerCase().includes(query)).slice(0,7);
    const locMatches = state.locations.filter(l => !query || `${l.name} ${l.prefecture} ${l.city} ${l.region} ${l.station} ${l.address}`.toLowerCase().includes(query)).slice(0,10);
    let html = '';
    workMatches.forEach(w => html += `<button class="global-result" type="button" data-global-work="${escapeHtml(w.id)}"><strong>作品｜${escapeHtml(w.title)}</strong><small>${escapeHtml(categoryName(w.category))} ・ ${escapeHtml(formatDate(w.releaseDate))}</small></button>`);
    locMatches.forEach(l => html += `<button class="global-result" type="button" data-location-open="${escapeHtml(l.id)}"><strong>聖地｜${escapeHtml(l.name)}</strong><small>${escapeHtml(l.region)} ・ ${escapeHtml(rankName(l.confidence))}</small></button>`);
    byId('globalSearchResults').innerHTML = html || '<p class="no-results">一致する作品・地点がありません。</p>';
  }

  function navigate(view) {
    const valid = ['home','map','works','plan','sources'].includes(view) ? view : 'home';
    if (location.hash !== `#${valid}`) location.hash = valid;
    else activateView(valid);
  }
  function activateView(view) {
    $$('.view').forEach(el => el.classList.toggle('is-active', el.dataset.view === view));
    $$('.main-nav a').forEach(el => el.classList.toggle('active', el.dataset.nav === view));
    byId('mainNav').classList.remove('open');
    byId('navToggle').setAttribute('aria-expanded','false');
    if (view === 'map') {
      renderMap();
      const m = state.maps.mainMap;
      if (m) setTimeout(() => m.map.invalidateSize(), 120);
    }
    if (view === 'plan') renderPlan();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setMapFilterFromControls() {
    state.mapFilters = {
      q: byId('mapSearch').value,
      work: byId('mapWorkFilter').value,
      region: byId('mapRegionFilter').value,
      type: byId('mapTypeFilter').value,
      confidence: byId('mapConfidenceFilter').value,
      status: byId('mapVisitFilter').value
    };
    renderMapList();
  }

  function bindEvents() {
    window.addEventListener('hashchange', () => activateView(location.hash.slice(1) || 'home'));
    $$('.main-nav a').forEach(a => a.addEventListener('click', () => activateView(a.dataset.nav)));
    byId('navToggle').addEventListener('click', () => {
      const open = byId('mainNav').classList.toggle('open');
      byId('navToggle').setAttribute('aria-expanded', String(open));
    });
    byId('openSearch').addEventListener('click', openGlobalSearch);
    byId('closeSearch').addEventListener('click', () => byId('searchOverlay').classList.add('hidden'));
    byId('globalSearch').addEventListener('input', e => renderGlobalSearch(e.target.value));
    byId('closeLocationModal').addEventListener('click', closeModal);
    byId('locationModal').addEventListener('click', e => { if (e.target === byId('locationModal')) closeModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeModal(); byId('searchOverlay').classList.add('hidden'); }
    });
    byId('searchOverlay').addEventListener('click', e => { if (e.target === byId('searchOverlay')) byId('searchOverlay').classList.add('hidden'); });

    byId('worksSearch').addEventListener('input', renderWorks);
    $$('.works-tabs button').forEach(btn => btn.addEventListener('click', () => {
      state.activeWorkCategory = btn.dataset.workCategory;
      $$('.works-tabs button').forEach(b => b.classList.toggle('is-active', b === btn));
      renderWorks();
    }));

    ['mapSearch','mapWorkFilter','mapRegionFilter','mapTypeFilter','mapConfidenceFilter','mapVisitFilter'].forEach(id => byId(id).addEventListener(id === 'mapSearch' ? 'input' : 'change', setMapFilterFromControls));
    byId('resetMapFilters').addEventListener('click', () => {
      byId('mapSearch').value = '';
      ['mapWorkFilter','mapRegionFilter','mapTypeFilter','mapConfidenceFilter','mapVisitFilter'].forEach(id => byId(id).value = 'all');
      setMapFilterFromControls();
    });
    $$('.mobile-map-tabs button').forEach(btn => btn.addEventListener('click', () => {
      $$('.mobile-map-tabs button').forEach(b => b.classList.toggle('is-active', b === btn));
      const layout = $('.map-layout');
      layout.classList.toggle('show-map', btn.dataset.mapView === 'map');
      layout.classList.toggle('show-list', btn.dataset.mapView === 'list');
      if (btn.dataset.mapView === 'map' && state.maps.mainMap) setTimeout(() => state.maps.mainMap.map.invalidateSize(), 120);
    }));

    byId('exportData').addEventListener('click', exportBackup);
    byId('importTrigger').addEventListener('click', () => byId('importFile').click());
    byId('importFile').addEventListener('change', e => importBackup(e.target.files?.[0]));
    byId('routeTravelMode').addEventListener('change', renderPlan);

    document.addEventListener('click', e => {
      const openLocationButton = e.target.closest('[data-location-open]');
      if (openLocationButton) { e.preventDefault(); openLocation(openLocationButton.dataset.locationOpen); return; }
      const favButton = e.target.closest('[data-favorite-toggle]');
      if (favButton) { e.preventDefault(); toggleFavorite(favButton.dataset.favoriteToggle); return; }
      const copyButton = e.target.closest('[data-copy-address]');
      if (copyButton) { e.preventDefault(); copyAddress(copyButton.dataset.copyAddress); return; }
      const pinButton = e.target.closest('[data-show-pin]');
      if (pinButton) {
        const l = getLocation(pinButton.dataset.showPin);
        closeModal();
        if (l) {
          state.mapFilters = { q: '', work: 'all', region: 'all', type: 'all', confidence: 'all' };
          byId('mapSearch').value = '';
          ['mapWorkFilter','mapRegionFilter','mapTypeFilter','mapConfidenceFilter','mapVisitFilter'].forEach(id => byId(id).value = 'all');
        }
        navigate('map');
        if (l && validCoords(l)) setTimeout(() => {
          const m = state.maps.mainMap;
          if (!m) return;
          m.map.setView([l.lat,l.lng], 14);
          renderMapList();
          const marker = state.markers.mainMap?.[l.id];
          if (marker && m.cluster.zoomToShowLayer) m.cluster.zoomToShowLayer(marker, () => marker.openPopup());
          else if (marker) marker.openPopup();
        }, 250);
        return;
      }
      const workButton = e.target.closest('[data-work-open]');
      if (workButton) { openWork(workButton.dataset.workOpen); return; }
      const globalWorkButton = e.target.closest('[data-global-work]');
      if (globalWorkButton) { byId('searchOverlay').classList.add('hidden'); navigate('works'); setTimeout(() => openWork(globalWorkButton.dataset.globalWork), 80); return; }
      const regionButton = e.target.closest('[data-region-jump]');
      if (regionButton) { state.mapFilters.region = regionButton.dataset.regionJump; navigate('map'); byId('mapRegionFilter').value = regionButton.dataset.regionJump; renderMapList(); return; }
      const categoryButton = e.target.closest('[data-open-category]');
      if (categoryButton) {
        const cat = categoryButton.dataset.openCategory;
        state.activeWorkCategory = cat;
        $$('.works-tabs button').forEach(b => b.classList.toggle('is-active', b.dataset.workCategory === cat));
        navigate('works'); renderWorks(); return;
      }
      const planUp = e.target.closest('[data-plan-up]'); if (planUp) { movePlan(planUp.dataset.planUp,-1); return; }
      const planDown = e.target.closest('[data-plan-down]'); if (planDown) { movePlan(planDown.dataset.planDown,1); return; }
    });

    document.addEventListener('keydown', e => {
      const workCard = e.target.closest('[data-work-open]');
      if (workCard && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openWork(workCard.dataset.workOpen); }
    });

    document.addEventListener('change', e => {
      const check = e.target.closest('[data-visited]');
      if (check) {
        const id = check.dataset.visited;
        if (check.checked && !state.favorites.visited.includes(id)) state.favorites.visited.push(id);
        if (!check.checked) state.favorites.visited = state.favorites.visited.filter(x => x !== id);
        saveData();
      }
    });
    document.addEventListener('input', e => {
      const note = e.target.closest('[data-note]');
      if (note) { state.favorites.notes[note.dataset.note] = note.value.slice(0,5000); saveData(); }
    });
  }

  function initHomeMap() {
    const map = createLeafletMap('homeMap', false);
    if (map) {
      renderMapMarkers('homeMap');
      map.map.fitBounds([[24.0, 122.0], [46.2, 146.2]], { padding: [10, 10] });
    }
  }

  async function init() {
    try {
      await loadData();
      loadSavedData();
      populateFilters();
      renderHome(); renderWorks(); renderSources(); renderPlan();
      bindEvents();
      initHomeMap();
      activateView(location.hash.slice(1) || 'home');
      console.info(`伊藤美来 聖地巡礼ガイド: works=${state.works.length}, locations=${state.locations.length}, sources=${state.sources.length}`);
    } catch (err) {
      console.error('サイトデータを読み込めませんでした。', err);
      document.querySelector('main').innerHTML = `<section class="view is-active"><div class="page-intro"><div><p class="eyebrow">LOAD ERROR</p><h1>データを読み込めませんでした</h1><p>GitHub Pagesにアップロードするとき、index.htmlとassetsフォルダーを同じ階層に置いてください。ローカル確認時はfile://ではなくHTTPサーバーを使ってください。</p><p><code>${escapeHtml(err.message)}</code></p></div></div></section>`;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
