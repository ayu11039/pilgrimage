(function(){
  'use strict';
  const $=s=>document.querySelector(s);const S=()=>window.Site;
  function download(filename,text,type='application/json'){const blob=new Blob([text],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url)}
  function updateRouteLink(){const ids=window.FavoritesUI?.raw().savedIds||[];const locs=ids.map(id=>S().data.locations.find(l=>l.id===id)).filter(Boolean);const link=$('#openGoogleRoute');if(!link)return;const mode=$('#routeTravelMode')?.value||'driving';if(!locs.length){link.href='https://www.google.com/maps';link.classList.add('disabled');link.setAttribute('aria-disabled','true');return}const addresses=locs.map(l=>l.address||l.name);const destination=addresses[addresses.length-1];const waypoints=addresses.slice(0,-1);const params=new URLSearchParams({api:'1',destination,travelmode:mode});if(waypoints.length)params.set('waypoints',waypoints.join('|'));link.href=`https://www.google.com/maps/dir/?${params.toString()}`;link.classList.remove('disabled');link.removeAttribute('aria-disabled');}
  function init(){
    $('#routeTravelMode').addEventListener('change',updateRouteLink);
    $('#exportData').addEventListener('click',()=>{const payload={app:'ito-miku-pilgrimage',schemaVersion:1,exportedAt:new Date().toISOString(),data:window.FavoritesUI.getData()};download('ito-miku-pilgrimage-backup.json',JSON.stringify(payload,null,2));S().toast('バックアップJSONを書き出しました')});
    $('#importTrigger').addEventListener('click',()=>$('#importFile').click());
    $('#importFile').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const json=JSON.parse(await file.text());window.FavoritesUI.replaceData(json.data||json);S().toast('バックアップを復元しました')}catch(err){console.error(err);S().toast('復元できません。JSONファイルを確認してください')}finally{e.target.value=''}});
  }
  window.RouteUI={init,updateRouteLink};
})();
