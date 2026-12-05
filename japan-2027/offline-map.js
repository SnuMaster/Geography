'use strict';
(function(){
 const regionalCities=[['서울',37.5665,126.978],['대구',35.8714,128.6014],['부산',35.1796,129.0756],['도쿄',35.676,139.65],['오사카',34.6937,135.5023],['교토',35.0116,135.7681],['후쿠오카',33.5902,130.4017],['쓰시마',34.3,129.3]].map(([name,lat,lng])=>({name,lat,lng,minZoom:3}));
 const roadStyle=t=>{const k=t?.highway||'';return {color:/^(motorway|trunk|primary|secondary)/.test(k)?'#c3a88e':/^(footway|path|steps|pedestrian)/.test(k)?'#c8bfb0':'#c6c6b7',weight:/^(motorway|trunk|primary)/.test(k)?3:1.8,opacity:.85};};
 function readBasemap(file){
  const url='assets/maps/'+file+'?v='+TravelStore.VERSION;
  return navigator.onLine?TravelStore.readJson(url,{preferCache:true,timeout:7000}):TravelStore.readCachedJson(url);
 }
 function mainContext(){
  const app=window.__routebook,trip=app?.state;
  const day=trip?.view==='overview'?app.focusedContext()?.day:trip?.data?.days.find(d=>d.n===trip.day);
  return {day,routes:trip?.routeData};
 }
 function attach(owner,{context=mainContext}={}){
  const landLayer=L.layerGroup(),labelsLayer=L.layerGroup(),roads=L.layerGroup();
  const layer=L.layerGroup([landLayer,labelsLayer]);
  const attribution='배경 지도: Natural Earth · 상세 도로: © OpenStreetMap contributors';
  let loading=null,basemap=null,previousMinZoom=null,loadedDay=null,request=0,roadRenderer=null;
  for(const [name,zIndex] of [['offlineBase','210'],['offlineRoads','211']]){
   const pane=owner.getPane(name)||owner.createPane(name);
   pane.style.zIndex=zIndex;
   pane.style.pointerEvents='none';
  }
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
  async function refresh(force=false){
   if(!owner.hasLayer(layer))return;
   const {day=null,routes}=context();
   if(!force&&day===loadedDay)return;
   const serial=++request;
   loadedDay=day;
   roads.clearLayers();
   if(!day)return;
   const data=await window.OfflineRoads?.get(day,routes);
   if(serial!==request||!data)return;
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
  function updateRoadVisibility(){
   if(!owner.hasLayer(layer))return;
   const zoom=owner.getZoom();
   owner.getContainer().classList.toggle('offline-show-labels',zoom>=16);
   if(zoom>=12)roads.addTo(owner);
   else roads.remove();
  }
  async function show(){
   if(!owner.hasLayer(layer)){
    previousMinZoom=owner.getMinZoom();
    owner.getContainer().classList.add('offline-map-active');
    layer.addTo(owner);
    owner.attributionControl.addAttribution(attribution);
    applyBasemap();
    updateRoadVisibility();
   }
   if(!basemap?.world&&!loading)loading=loadBasemap().catch(()=>{}).finally(()=>{loading=null;});
   if(loading)await loading;
   await refresh();
  }
  function invalidate(){
   refresh(true);
  }
  function hide(){
   if(!owner.hasLayer(layer))return;
   request++;
   loadedDay=null;
   roads.clearLayers();
   owner.getContainer().classList.remove('offline-map-active','offline-world-active','offline-show-labels');
   layer.remove();
   roads.remove();
   owner.attributionControl.removeAttribution(attribution);
   owner.setMinZoom(previousMinZoom);
  }
  const onPackReady=()=>{if(owner.hasLayer(layer)&&!basemap?.world)show();};
  owner.on('moveend',renderLabels);
  owner.on('zoomend',updateRoadVisibility);
  window.addEventListener('routebook:offline-ready',onPackReady);
  window.addEventListener('routebook:offline-roads-ready',invalidate);
  owner.once('unload',()=>{
   request++;
   window.removeEventListener('routebook:offline-ready',onPackReady);
   window.removeEventListener('routebook:offline-roads-ready',invalidate);
  });
  return {show,hide,refresh};
 }
 let main=null;
 window.OfflineMap={
  attach,
  show(map){main??=attach(map);return main.show();},
  hide(){main?.hide();},
  refresh(){return main?.refresh();}
 };
})();
