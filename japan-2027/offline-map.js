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
 // Stations first, then main streets, places and side streets.
 function collectNames(elements,day,routes){
  const stations=new Map(),streets=[],places=[],side=[];
  for(const variant of day.variants||[])for(const leg of routes?.days?.[day.n+'-'+variant.id]||[])for(const part of leg.parts||[]){
   if(!['rail','metro'].includes(part.mode)||!(part.coords?.length>1))continue;
   for(const [name,at] of [[part.from,part.coords[0]],[part.to,part.coords.at(-1)]])if(name)stations.set(name,at);
  }
  for(const item of elements){const tags=item.tags||{},name=tags['name:ko']||tags.name;if(!name)continue;
   if(item.type==='node'){if(Number.isFinite(item.lat)&&Number.isFinite(item.lon))places.push({kind:'place',name,at:[item.lat,item.lon],minZoom:17});}
   else if(tags.highway&&item.geometry?.length>1){
    const main=/^(trunk|primary|secondary|tertiary)$/.test(tags.highway),p=item.geometry[Math.floor(item.geometry.length/2)];
    if(Number.isFinite(p?.lat)&&Number.isFinite(p?.lon))(main?streets:side).push({kind:'street',name,at:[p.lat,p.lon],minZoom:main?15:17,length:item.geometry.length});
   }
  }
  streets.sort((a,b)=>b.length-a.length);
  return [...[...stations].map(([name,at])=>({kind:'station',name:/역$/.test(name)?name:name+'역',at,minZoom:14})),...streets,...places,...side];
 }
 function attach(owner,{context=mainContext}={}){
  const landLayer=L.layerGroup(),labelsLayer=L.layerGroup(),roads=L.layerGroup(),namesLayer=L.layerGroup();
  const layer=L.layerGroup([landLayer,labelsLayer,namesLayer]);
  const attribution='배경 지도: Natural Earth · 상세 도로: © OpenStreetMap contributors';
  let loading=null,basemap=null,previousMinZoom=null,loadedDay=null,request=0,roadRenderer=null,names=[];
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
   roads.clearLayers();names=[];namesLayer.clearLayers();
   if(!day)return;
   const data=await window.OfflineRoads?.get(day,routes);
   if(serial!==request||!data)return;
   names=collectNames(data.elements||[],day,routes);
   const renderer=roadRenderer||(roadRenderer=L.canvas({padding:.3,pane:'offlineRoads'}));
   for(const item of data.elements||[]){const tags=item.tags||{};
    if(item.type==='way'&&item.geometry?.length>1){const pts=item.geometry.map(p=>[p.lat,p.lon]).filter(p=>p.every(Number.isFinite));if(pts.length<2)continue;
     if(tags.highway)L.polyline(pts,{...roadStyle(tags),pane:'offlineRoads',interactive:false,renderer}).addTo(roads);
     else if(tags.railway)L.polyline(pts,{color:'#a6a8a0',weight:1.5,pane:'offlineRoads',interactive:false,renderer}).addTo(roads);
     else if(tags.building)L.polygon(pts,{color:'#dedbd0',fillColor:'#e9e6dc',fillOpacity:.8,weight:.5,pane:'offlineRoads',interactive:false,renderer}).addTo(roads);
    }
   }
   renderNames();
  }
  // Draw only names in view, so the first area in the file cannot use up every label.
  function renderNames(){
   namesLayer.clearLayers();
   if(!owner.hasLayer(layer)||owner.getZoom()<14)return;
   const zoom=owner.getZoom(),bounds=owner.getBounds(),visible=[];
   for(const item of names){
    if(visible.length>=70)break;
    if(zoom<item.minZoom||!bounds.contains(item.at))continue;
    const point=owner.latLngToContainerPoint(item.at),half=Math.min(75,item.name.length*(item.kind==='station'?6.5:5.5));
    if(visible.some(o=>Math.abs(point.x-o.x)<half+o.half+6&&Math.abs(point.y-o.y)<18))continue;
    if(item.kind==='street'&&visible.some(o=>o.name===item.name&&Math.hypot(point.x-o.x,point.y-o.y)<320))continue;
    visible.push({x:point.x,y:point.y,half,name:item.name});
    const text=document.createElement('span');text.textContent=item.name;
    L.marker(item.at,{pane:'offlineRoads',interactive:false,keyboard:false,icon:L.divIcon({className:'offline-road-label is-'+item.kind,html:text,iconSize:[150,18]})}).addTo(namesLayer);
   }
  }
  function updateRoadVisibility(){
   if(!owner.hasLayer(layer))return;
   const zoom=owner.getZoom();
   owner.getContainer().classList.toggle('offline-show-labels',zoom>=14);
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
  owner.on('moveend',()=>{renderLabels();renderNames();});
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
