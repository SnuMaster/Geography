'use strict';
(function(){
 let layer=null,landLayer=null,labelsLayer=null,roads=null,loading=null,owner=null,basemap=null,previousMinZoom=null,loadedDay=null,request=0,roadRenderer=null;
 const regionalCities=[['서울',37.5665,126.978],['대구',35.8714,128.6014],['부산',35.1796,129.0756],['도쿄',35.676,139.65],['오사카',34.6937,135.5023],['교토',35.0116,135.7681],['후쿠오카',33.5902,130.4017],['쓰시마',34.3,129.3]].map(([name,lat,lng])=>({name,lat,lng,minZoom:3}));
 const roadStyle=t=>{const k=t?.highway||'';return {color:/^(motorway|trunk|primary|secondary)/.test(k)?'#c3a88e':/^(footway|path|steps|pedestrian)/.test(k)?'#c8bfb0':'#c6c6b7',weight:/^(motorway|trunk|primary)/.test(k)?3:1.8,opacity:.85};};
 function renderLabels(){
  if(!basemap||!owner.hasLayer(layer))return;
  const zoom=owner.getZoom(),bounds=owner.getBounds(),visible=[];
  labelsLayer.clearLayers();
  const groups=zoom<6?['countries','cities']:['cities'];
  for(const group of groups)for(const label of basemap.labels[group]){
   const position=[label.lat,label.lng];
   if(zoom<label.minZoom||!bounds.contains(position))continue;
   const point=owner.latLngToContainerPoint(position);
   if(visible.some(other=>Math.abs(point.x-other.x)<102&&Math.abs(point.y-other.y)<22))continue;
   visible.push(point);
   const text=document.createElement('span');text.textContent=label.name;
   L.marker(position,{pane:'offlineBase',interactive:false,keyboard:false,icon:L.divIcon({className:group==='countries'?'offline-country-label':'offline-city-label',html:text,iconSize:[110,20]})}).addTo(labelsLayer);
  }
 }
 function applyBasemap(){
  if(!owner.hasLayer(layer)||!basemap)return;
  owner.getContainer().classList.toggle('offline-world-active',basemap.world);
  if(basemap.world)owner.setMinZoom(0);
  renderLabels();
 }
 function readBasemap(file){
  const url='assets/maps/'+file+'?v='+TravelStore.VERSION;
  return navigator.onLine?TravelStore.readJson(url,{preferCache:true,timeout:7000}):TravelStore.readCachedJson(url);
 }
 function installBasemap(land,world){
  landLayer.clearLayers();
  L.geoJSON(land,{pane:'offlineBase',interactive:false,style:{color:'#a9bcad',weight:.8,fillColor:'#f4f4e9',fillOpacity:1}}).addTo(landLayer);
  basemap={world,labels:world?land.labels:{countries:[],cities:regionalCities}};
  applyBasemap();
 }
 async function loadBasemap(){
  try{installBasemap(await readBasemap('offline-world.json'),true);}
  catch(_){if(!basemap)installBasemap(await readBasemap('offline-land.json'),false);}
 }
 async function refresh(){
  if(!owner||!roads||!owner.hasLayer(layer))return;
  const app=window.__routebook,trip=app?.state;
  const day=(trip?.view==='overview'?app.focusedContext()?.day:trip?.data?.days.find(d=>d.n===trip.day))??null;
  if(day===loadedDay)return;
  const serial=++request;loadedDay=day;roads.clearLayers();
  if(!day)return;
  const data=await window.OfflineRoads?.get(day,trip.routeData);if(serial!==request||!data)return;
  const renderer=roadRenderer||(roadRenderer=L.canvas({padding:.3,pane:'offlineRoads'}));let labelCount=0,labels=[];
  for(const item of data.elements||[]){const tags=item.tags||{};
   if(item.type==='way'&&item.geometry?.length>1){const pts=item.geometry.map(p=>[p.lat,p.lon]).filter(p=>p.every(Number.isFinite));if(pts.length<2)continue;
    if(tags.highway)L.polyline(pts,{...roadStyle(tags),pane:'offlineRoads',interactive:false,renderer}).addTo(roads);
    else if(tags.railway)L.polyline(pts,{color:'#a6a8a0',weight:1.5,dashArray:'3 4',pane:'offlineRoads',interactive:false,renderer}).addTo(roads);
    else if(tags.building)L.polygon(pts,{color:'#dedbd0',fillColor:'#e9e6dc',fillOpacity:.8,weight:.5,pane:'offlineRoads',interactive:false,renderer}).addTo(roads);
   }
   if(item.type==='node'&&tags.name&&Number.isFinite(item.lat)&&Number.isFinite(item.lon)&&labelCount<80&&!labels.some(p=>RouteMatch.distance(p,[item.lat,item.lon])<180)){labels.push([item.lat,item.lon]);labelCount++;
    const label=String(tags['name:ko']||tags.name).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    L.marker([item.lat,item.lon],{pane:'offlineRoads',interactive:false,keyboard:false,icon:L.divIcon({className:'offline-road-label',html:label,iconSize:[100,18]})}).addTo(roads);
   }
  }
 }
 async function show(map){
  owner=map;map.getContainer().classList.add('offline-map-active');
  const pane=map.getPane('offlineBase')||map.createPane('offlineBase');pane.style.zIndex='210';pane.style.pointerEvents='none';
  const roadPane=map.getPane('offlineRoads')||map.createPane('offlineRoads');roadPane.style.zIndex='211';roadPane.style.pointerEvents='none';
  if(!layer){
   landLayer=L.layerGroup();labelsLayer=L.layerGroup();layer=L.layerGroup([landLayer,labelsLayer]);roads=L.layerGroup();
   map.on('moveend',renderLabels);
   map.on('zoomend',()=>{if(!roads||!owner)return;owner.getContainer().classList.toggle('offline-show-labels',owner.getZoom()>=16);if(owner.getZoom()<12){if(owner.hasLayer(roads))owner.removeLayer(roads);}else if(owner.hasLayer(layer)&&!owner.hasLayer(roads))roads.addTo(owner);});
  }
  map.getContainer().classList.toggle('offline-show-labels',map.getZoom()>=16);
  if(!map.hasLayer(layer)){
   previousMinZoom=map.getMinZoom();layer.addTo(map);applyBasemap();
   map.attributionControl.addAttribution('배경 지도: Natural Earth · 상세 도로: © OpenStreetMap contributors');
  }
  if(map.getZoom()>=12&&!map.hasLayer(roads))roads.addTo(map);
  if(!basemap?.world&&!loading)loading=loadBasemap().catch(()=>{}).finally(()=>{loading=null;});
  if(loading)await loading;await refresh();
 }
 function invalidate(){loadedDay=null;if(owner&&owner.hasLayer(layer))refresh();}
 function hide(){
  if(!owner?.hasLayer(layer))return;
  request++;loadedDay=null;
  owner.getContainer().classList.remove('offline-map-active','offline-world-active');
  owner.removeLayer(layer);if(owner.hasLayer(roads))owner.removeLayer(roads);
  owner.attributionControl.removeAttribution('배경 지도: Natural Earth · 상세 도로: © OpenStreetMap contributors');
  if(previousMinZoom!==null)owner.setMinZoom(previousMinZoom);
 }
 window.addEventListener('routebook:offline-ready',()=>{if(owner?.hasLayer(layer)&&!basemap?.world)show(owner);});
 window.OfflineMap={show,hide,refresh,invalidate};
})();
