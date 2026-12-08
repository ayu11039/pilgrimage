(function(){
  'use strict';
  const KEY='itoMikuPilgrimage.v1';let store={savedIds:[],visitedIds:[],notes:{}};
  const S=()=>window.Site;const $=s=>document.querySelector(s);
  function load(){try{const parsed=JSON.parse(localStorage.getItem(KEY)||'{}');store={savedIds:Array.isArray(parsed.savedIds)?parsed.savedIds:[],visitedIds:Array.isArray(parsed.visitedIds)?parsed.visitedIds:[],notes:parsed.notes&&typeof parsed.notes==='object'?parsed.notes:{}};}catch(e){store={savedIds:[],visitedIds:[],notes:{}}}}
  function save(){localStorage.setItem(KEY,JSON.stringify(store));updateCount()}
  function updateCount(){const count=$('#headerFavCount');if(count)count.textContent=store.savedIds.length;const plan=$('#planCountLabel');if(plan)plan.textContent=`${store.savedIds.length}件`}
  function toggle(id){if(store.savedIds.includes(id)){store.savedIds=store.savedIds.filter(x=>x!==id);S().toast('お気に入りから削除しました')}else{store.savedIds.push(id);S().toast('お気に入りに追加しました')}save();render()}
  function setVisited(id,checked){if(checked){if(!store.visitedIds.includes(id))store.visitedIds.push(id)}else store.visitedIds=store.visitedIds.filter(x=>x!==id);save();render()}
  function setNote(id,value){store.notes[id]=value;save()}
  function move(id,delta){const i=store.savedIds.indexOf(id),j=i+delta;if(i<0||j<0||j>=store.savedIds.length)return;[store.savedIds[i],store.savedIds[j]]=[store.savedIds[j],store.savedIds[i]];save();render()}
  function remove(id){store.savedIds=store.savedIds.filter(x=>x!==id);save();render();S().toast('リストから削除しました')}
  function render(){if(!S()?.data.locations.length)return;const list=$('#planList'),empty=$('#planEmpty');const rows=store.savedIds.map(id=>S().data.locations.find(l=>l.id===id)).filter(Boolean);empty.classList.toggle('hidden',rows.length>0);list.innerHTML=rows.map((l,i)=>{const visited=store.visitedIds.includes(l.id);const mapLink=l.googleMaps||`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address||l.name)}`;return `<article class="plan-item ${visited?'is-visited':''}" data-plan-id="${l.id}"><span class="plan-number">${String(i+1).padStart(2,'0')}</span><div class="plan-item-main"><strong>${S().escapeHtml(l.name)}</strong><small>${S().escapeHtml(l.region||'地域未分類')} · ${S().escapeHtml(l.prefecture||'')} · ${l.confidence}：${S().escapeHtml(S().rankName(l.confidence))}</small><label class="plan-checkbox"><input type="checkbox" data-visited="${l.id}" ${visited?'checked':''}> 訪問済みにする</label><textarea class="plan-note" data-note="${l.id}" rows="1" placeholder="訪問メモ・確認したいこと">${S().escapeHtml(store.notes[l.id]||'')}</textarea></div><div class="plan-item-actions"><button class="mini-button" data-move="${l.id}" data-delta="-1" aria-label="上へ" ${i===0?'disabled':''}>↑</button><button class="mini-button" data-move="${l.id}" data-delta="1" aria-label="下へ" ${i===rows.length-1?'disabled':''}>↓</button><a class="mini-button" href="${S().escapeHtml(mapLink)}" target="_blank" rel="noopener noreferrer">地図 ↗</a><button class="mini-button danger" data-remove="${l.id}">削除</button></div></article>`}).join('');
    list.querySelectorAll('[data-visited]').forEach(el=>el.addEventListener('change',()=>setVisited(el.dataset.visited,el.checked)));
    list.querySelectorAll('[data-note]').forEach(el=>el.addEventListener('input',()=>setNote(el.dataset.note,el.value)));
    list.querySelectorAll('[data-move]').forEach(el=>el.addEventListener('click',()=>move(el.dataset.move,Number(el.dataset.delta))));
    list.querySelectorAll('[data-remove]').forEach(el=>el.addEventListener('click',()=>remove(el.dataset.remove)));
    updateCount();window.RouteUI?.updateRouteLink();
  }
  function getData(){return structuredClone(store)}
  function replaceData(data){if(!data||!Array.isArray(data.savedIds)||!Array.isArray(data.visitedIds)||typeof data.notes!=='object')throw new Error('JSONの形式が違います');const known=new Set(S().data.locations.map(l=>l.id));store={savedIds:[...new Set(data.savedIds.filter(id=>known.has(id)))],visitedIds:[...new Set(data.visitedIds.filter(id=>known.has(id)))],notes:{}};for(const [id,note] of Object.entries(data.notes||{})){if(known.has(id)&&typeof note==='string')store.notes[id]=note}save();render()}
  window.FavoritesUI={init(){load();render()},toggle,render,getData,replaceData,raw:()=>store};
})();
