'use strict';
// Drawing state only. Source itinerary, routes, fares, and GPS matching stay intact.
let routeAll=false,routeVisuals=[],overviewPlaceGroups=[],focusBeforeAll=null;
const focusedLegs=new Map();
function focusedContext(){
 const context=state.view==='overview'?overviewContext:{day:getDay(),variant:getVariant()};
 if(!context)return null;
 return {...context,key:context.day.n+'-'+context.variant.id,legs:state.routeData.days[context.day.n+'-'+context.variant.id]||[]};
}
function focusedIndex(context=focusedContext()){
 if(!context||context.variant.stops.length<2)return null;
 if(!focusedLegs.has(context.key)){
  let first=Math.max(1,context.legs.findIndex(l=>!window.CommandCore?.privateLeg(l,state.data.days))+1);
  if(state.view==='overview'){
   const bounds=map.getBounds(),stops=context.variant.stops;
   const visible=stops.findIndex((s,i)=>i>0&&bounds.contains([s.lat,s.lng])&&bounds.contains([stops[i-1].lat,stops[i-1].lng]));
   if(visible>0)first=visible;
  }
  focusedLegs.set(context.key,first);
 }
 return Math.max(1,Math.min(context.variant.stops.length-1,focusedLegs.get(context.key)));
}
function routeVisual(layer,leg,index=leg?.legIndex,mode=null){
 routeVisuals.push({layer,day:leg?.dayNumber||state.day,variant:leg?.variant||state.variant,index,private:window.CommandCore?.privateLeg(leg,state.data.days)||false,modes:mode?[mode]:(leg?.parts||[]).map(p=>p.mode)});return layer;
}
function focusedMatch(leg,context,index){return !!context&&leg.dayNumber===context.day.n&&leg.variant===context.variant.id&&leg.legIndex===index;}
function fitFocusedLeg(options={}){
 const c=focusedContext(),i=focusedIndex(c);if(!c||i===null)return;
 const leg=c.legs[i-1];if(window.CommandCore?.privateLeg(leg,state.data.days))return;const stops=c.variant.stops,coords=leg?.parts.flatMap(p=>p.coords)||[[stops[i-1].lat,stops[i-1].lng],[stops[i].lat,stops[i].lng]];
 if(coords.length)map.fitBounds(L.latLngBounds(coords),{paddingTopLeft:[50,105],paddingBottomRight:[50,165],maxZoom:16,animate:false,...options});
}
function setFocusedLeg(index,{fit=false}={}){
 const c=focusedContext();if(!c)return;
 if(state.view==='overview')overviewFocus=c.day.n;
 focusedLegs.set(c.key,Math.max(1,Math.min(c.variant.stops.length-1,index)));applyRouteFocus();if(fit)fitFocusedLeg();
}
function applyRouteFocus(){
 const c=focusedContext(),index=focusedIndex(c);
 document.body.classList.toggle('route-all',routeAll);
 for(const item of routeVisuals){
  const chosen=!!c&&item.day===c.day.n&&item.variant===c.variant.id&&item.index===index;
  if((routeAll||chosen)&&(window.CommandCenter?.routeVisible(item)??true)){if(!routeLayer.hasLayer(item.layer))routeLayer.addLayer(item.layer);}else routeLayer.removeLayer(item.layer);
  const node=item.layer.getElement?.();
  if(node){
   node.dataset.focusedRoute=String(chosen);
   node.dataset.routeDay=item.day;
   node.dataset.routeVariant=item.variant;
   node.dataset.routeLeg=item.index;
   // Leaflet recreates the SVG path when a previously hidden movement is added again.
   if(item.role==='movement-hit')node.dataset.movementHit='true';
   if(item.role==='movement-line')node.dataset.movementColor=item.baseStyle.color;
  }
 }
 for(const group of railSymbolGroups.values()){
  const chosen=group.entries.some(e=>focusedMatch(e.leg,c,index));
  const permitted=group.entries.some(e=>window.CommandCenter?.routeVisible({day:e.leg.dayNumber,variant:e.leg.variant,modes:[e.part.mode]})??true);if((routeAll||chosen)&&permitted){if(!routeLayer.hasLayer(group.marker))routeLayer.addLayer(group.marker);}else routeLayer.removeLayer(group.marker);
  const element=group.marker.getElement(),entry=visibleDirectionEntries(group)[0];if(element&&entry){const symbol=entry.part.mapSymbol||entry.part;element.setAttribute('aria-label',symbol.line+' '+stationLabel(symbol.from)+' → '+stationLabel(symbol.to)+' 이동 상세');}if(element&&group.entries.length>1){let count=element.querySelector('.route-direction-count');if(!count){count=document.createElement('b');count.className='route-direction-count';count.textContent='↔';element.append(count);}count.hidden=!routeAll;}
 }
 const groups=state.view==='overview'?overviewPlaceGroups:stopGroups,stops=c?.variant.stops||[];
 for(const group of groups){
  const endpoints=group.indices.filter(i=>i===index-1||i===index),point=endpoints[0]??group.indices[0],stop=stops[point];if(!stop)continue;
  const el=group.marker.getElement();el?.classList.toggle('focus-muted',!routeAll&&!endpoints.length);el?.classList.toggle('focus-from',endpoints.includes(index-1));el?.classList.toggle('focus-to',endpoints.includes(index));
  const number=el?.querySelector('.pin-number>span');if(number)number.textContent=endpoints.length?endpoints.map(i=>i+1).join('→'):String(point+1);
  const label=stopLabel(stop),current=group.marker.getTooltip(),direction=map.latLngToContainerPoint(group.marker.getLatLng()).x<map.getSize().x/2?'right':'left';
  if(!current||current.options.permanent!==!!endpoints.length||current.getContent()!==esc(label)||current.options.direction!==direction){
   group.marker.unbindTooltip();group.marker.bindTooltip(esc(label),{permanent:!!endpoints.length,direction,offset:[direction==='left'?-14:14,-17],className:'stop-tooltip focus-place-label'});
  }
 }
 const panel=$('#routeFocusPanel');panel.dataset.day=c?.day.n||'';panel.dataset.focusedLeg=index??'';
 $('#routeAllToggle').setAttribute('aria-pressed',String(routeAll));$('#routeAllToggle').textContent=routeAll?'전체 경로 끄기':'전체 경로';
 const selected=index!==null;
 $('#routeLegPrevious').disabled=!selected||index<=1;$('#routeLegNext').disabled=!selected||index>=stops.length-1;
 $('#routeFocusDetail').disabled=!selected;
 $('#routeFocusCount').textContent=selected?`${c.day.date} · 이동 ${index} / ${stops.length-1} · 방문 ${index} → ${index+1}`:c?c.day.date+' · 이동 일정 없음':'전체 여정 · 도시를 누르거나 지도를 확대하세요';
 $('#routeFocusTitle').textContent=selected?stopLabel(stops[index-1])+' → '+stopLabel(stops[index]):c?'비워둔 날':'지역을 고르면 한 구간씩 볼 수 있어요';
 const leg=c?.legs[index-1];$('#routeFocusMode').textContent=leg?`${leg.summary||''} · ${leg.durationLabel||distanceText(leg.distanceM)}`:'';
 // A single arrow follows the selected ride; verified through rides share one map color.
 highlightDirection(leg);window.RouteNavigation?.refresh();window.OfflineMap?.refresh();
 window.dispatchEvent(new CustomEvent('routebook:route-focus'));
}
function bindRouteFocus(){
 const move=delta=>{
  RouteUI.userExplore();DetailView.close();
  const i=(focusedIndex()||1)+delta;
  setFocusedLeg(i,{fit:true});
  if(state.view==='daily'&&getStops()[i]?.kind!=='home')selectStop(i,false,false);
  window.RouteNavigation?.showSelectedGoogleRoute();
 };
 $('#routeLegPrevious').addEventListener('click',()=>move(-1));$('#routeLegNext').addEventListener('click',()=>move(1));
 $('#routeAllToggle').addEventListener('click',()=>{
  RouteUI.userExplore();DetailView.close();
  if(!routeAll)focusBeforeAll={center:map.getCenter(),zoom:map.getZoom(),view:state.view};
  routeAll=!routeAll;
  if(!routeAll&&state.view==='overview'&&focusBeforeAll?.view==='overview'){map.setView(focusBeforeAll.center,focusBeforeAll.zoom,{animate:false});renderOverviewMap(false);}
  applyRouteFocus();if(routeAll)fitRoute();else fitFocusedLeg();
 });
 $('#routeFocusDetail').addEventListener('click',()=>{
  const c=focusedContext(),i=focusedIndex(c),leg=c?.legs[i-1];if(!leg)return;RouteUI.userExplore();
  const part=(window.TripPersonal?.displayParts(leg)||leg.parts)[0],point=railMidpoint(part.coords);
  L.popup(symbolOptions(leg)).setLatLng(point).setContent(withDayContext(c.day.n,c.variant.id,()=>legHtml(leg))).openOn(map);
 });
 $('#routePlaybackStart').addEventListener('click',()=>{$('#mapSettings').close();RouteUI.release($('#mapSettings'));$('#playBtn').click();});
}
