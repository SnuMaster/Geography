'use strict';
(function(){
 const KEY='routebook-navigation-v1',$=s=>document.querySelector(s),metres=n=>n>=1000?(n/1000).toFixed(1)+'km':Math.max(0,Math.round(n/5)*5)+'m';
 let ready=false,active=null,transit=null,timer=null,ownsGPS=false,packageReady=false,generation=0,rerouteLine=null;
 const symbols={left:'↰',right:'↱',uturn:'↶',straight:'↑',arrive:'⚑',rail:'⇄',transfer:'⇄',taxi:'↗',flight:'✈',ferry:'⚓',bus:'B'};
 const isRail=part=>part.mode==='rail'||part.mode==='metro';
 const isTransit=leg=>!!leg?.parts.some(part=>isRail(part)||part.mode==='bus')&&!leg.parts.some(part=>part.mode==='flight'||part.mode==='ferry');
 const googleFirst=()=>state.data?.navigationProvider==='google-maps';
 const transitPane=()=>$('.app-layout > #navigationTransit');
 const wideTransit=matchMedia('(min-width:600px)');
 const nativeMapsApp=/\bKisekiMapsSplit\/1\b/.test(navigator.userAgent);
 const unfoldNotice=()=>$('#transitUnfoldNotice');
 const transitUsesGPS=()=>!!(transit?.tracking||transit?.googleTracking);
 const matchesSelection=(session,context,index)=>context&&session.day===context.day.n&&session.variant===context.variant.id&&session.index===index;
 function savedIndex(context){
  if(!context)return null;
  try{
   const saved=JSON.parse(localStorage.getItem(KEY)||'null');
   if(saved?.version!==2||saved.day!==context.day.n||saved.variant!==context.variant.id||!saved.destinationUid)return null;
   const index=context.variant.stops.findIndex(stop=>stop.uid===saved.destinationUid);
   return index>0&&context.legs[index-1]?.toUid===saved.destinationUid?index:null;
  }catch(_){return null;}
 }
 function save(){if(!active?.destinationUid)return;try{const {day,variant,destinationUid}=active;localStorage.setItem(KEY,JSON.stringify({version:2,day,variant,destinationUid}));}catch(_){}}
 function clear(){try{localStorage.removeItem(KEY);}catch(_){}}
 function setText(id,text){const node=$(id);if(node.textContent!==text)node.textContent=text;}
 const publicMapPoint=stop=>stop&&stop.kind!=='home'&&!stop.privateLocation&&
  Number.isFinite(stop.lat)&&Math.abs(stop.lat)<=90&&Number.isFinite(stop.lng)&&Math.abs(stop.lng)<=180;
 function mapsDestination(context,index,{allowTransit=false}={}){
  const leg=context?.legs[index-1],destination=context?.variant.stops[index];
  if(!leg||!publicMapPoint(destination)||leg.private||CommandCore.privateLeg(leg,state.data.days))return null;
  if(allowTransit&&isTransit(leg))return {destination,mode:'transit'};
  const modes=new Set(leg.parts.map(part=>part.mode));
  if(!modes.size||[...modes].some(mode=>!['walk','transfer','taxi'].includes(mode)))return null;
  return {destination,mode:modes.has('taxi')?'driving':'walking'};
 }
 function mapsNavigationUrl(context,index){
  const target=mapsDestination(context,index);
  if(!target)return null;
  const {destination,mode}=target;
  const params=new URLSearchParams({api:'1',destination:`${destination.lat},${destination.lng}`,travelmode:mode,dir_action:'navigate'});
  return `https://www.google.com/maps/dir/?${params}`;
 }
 function androidWalkingUrl(context,index){
  if(!navigator.onLine||!/\bKisekiWalkingNavigation\/1\b/.test(navigator.userAgent))return null;
  const target=mapsDestination(context,index);
  if(target?.mode!=='walking')return null;
  const stop=target.destination;
  const params=new URLSearchParams({lat:stop.lat,lng:stop.lng,name:stopLabel(stop)});
  const booking=stop.diningBooking;
  if(booking?.status==='confirmed'&&/T\d\d:\d\d$/.test(booking.arrival))params.set('reservation',booking.arrival.slice(-5));
  return `/japan-2027/android-walking-navigation?${params}`;
 }
 function selectedGoogleDirections(context,index){
  const target=mapsDestination(context,index,{allowTransit:true});
  const origin=context?.variant.stops[index-1];
  if(!target||!publicMapPoint(origin))return null;
  return directionsUrl(origin,target.destination,target.mode);
 }
 function showSelectedGoogleRoute(){
  if(!ready||!googleFirst()||!navigator.onLine)return;
  const context=focusedContext(),index=focusedIndex(context);
  if(index===null||transitSessionMatches(context,index)||!selectedGoogleDirections(context,index))return;
  if(nativeMapsApp&&navigator.userActivation&&!navigator.userActivation.isActive)return;
  start({automatic:true});
 }
 function transitMapsUrl(context,index,leg){
  if(nativeMapsApp||googleFirst())return selectedGoogleDirections(context,index);
  if(leg.parts.some(isRail))return railGoogleDirections(leg);
  if(leg.travel)return null;
  const [from,to]=context.variant.stops.slice(index-1,index+1);
  if([from,to].some(stop=>!stop||stop.kind==='home'||stop.privateLocation))return null;
  return TravelAssistantCore.googleMapsOptions(from,to,leg,stopLabel)?.href||null;
 }
 function routeEmbedUrl(context,index){
  const stops=context.variant.stops.slice(index-1,index+1);
  const target=mapsDestination(context,index,{allowTransit:true});
  if(!target||stops.length!==2||!stops.every(publicMapPoint))return null;
  const [saddr,daddr]=stops.map(s=>{
   const url=googleFirst()?null:mapUrl(s);
   return url?new URL(url).searchParams.get('query'):`${s.lat},${s.lng}`;
  });
  const dirflg={walking:'w',driving:'d',transit:'r'}[target.mode];
  return 'https://www.google.com/maps?'+new URLSearchParams({saddr,daddr,dirflg,output:'embed',hl:'ko'});
 }
 function refresh(){
  if(!ready)return;const c=focusedContext(),index=focusedIndex(c);
  if(active&&(!matchesSelection(active,c,index)||c.legs[index-1]!==active.source)){stopWalking({clearSaved:false});return;}
  const leg=c?.legs[index-1],available=!!leg?.parts.some(p=>p.coords?.length>1);
  const startButton=$('#routeNavigationStart'),transit=isTransit(leg);
  const googleUrl=googleFirst()&&navigator.onLine?selectedGoogleDirections(c,index):null;
  startButton.disabled=!available&&!googleUrl;
  startButton.textContent=googleUrl?'Google 추천 경로':transit?leg.parts.some(isRail)?'전철 경로':'버스 경로':index!==null&&savedIndex(c)===index?'길 안내 계속':'길 안내';
  startButton.removeAttribute('aria-haspopup');
  if((transit||googleUrl)&&transitPane()){
   const notice=unfoldNotice();
   const showNotice=notice&&!nativeMapsApp&&!wideTransit.matches;
   startButton.setAttribute('aria-controls',showNotice?notice.id:'navigationTransit');
   if(showNotice)startButton.setAttribute('aria-haspopup','dialog');
   startButton.setAttribute('aria-expanded',String(!!transitSessionMatches(c,index)));
  }else{
   startButton.removeAttribute('aria-controls');startButton.removeAttribute('aria-expanded');
  }
  const nativeLink=$('#routeGoogleNavigation');
  if(nativeLink){
   const nativeUrl=nativeMapsApp?(navigator.onLine?selectedGoogleDirections(c,index):null):androidWalkingUrl(c,index);
   nativeLink.textContent=nativeMapsApp?(googleUrl?'Google 추천 경로':'Google 지도 앱'):'구글 도보';
   if(nativeUrl)nativeLink.href=nativeUrl;
   else nativeLink.removeAttribute('href');
   if(nativeMapsApp&&nativeUrl){
    const [from,to]=c.variant.stops.slice(index-1,index+1);
    nativeLink.setAttribute('aria-label',`Google 지도 앱에서 ${stopLabel(from)} → ${stopLabel(to)} 길찾기`);
   }else nativeLink.removeAttribute('aria-label');
   nativeLink.hidden=!nativeUrl;
   $('#routeNavigationStart').hidden=!!nativeUrl;
   $('#routeLocalNavigation').hidden=!(nativeUrl||googleUrl)||!available;
  }
 }
 function transitSessionMatches(context,index){return transit&&matchesSelection(transit,context,index);}
 function renderDirection(){if(!active)return;const heading=RouteLocation.getHeading();setText('#navigationDirection',heading?`${heading.source==='compass'?'휴대폰':'이동'} 방향 · ${RouteMatch.directionName(heading.degrees)} ${Math.round(heading.degrees)%360}°`:$('#locationDirection').textContent||'방향 확인 중');}
 async function tryReroute(fix){
  if(!active||active.rerouting||!fix||fix.accuracy>30||active.plan.parts.some(p=>p.mode!=='walk'))return;
  if(active.lastRerouteAttempt&&Date.now()-active.lastRerouteAttempt<30000)return;
  const current=active,currentGeneration=generation;current.rerouting=true;current.lastRerouteAttempt=Date.now();
  try{
   const day=state.data.days.find(d=>d.n===current.day);
   const roads=await OfflineRoads.get(day,state.routeData);if(!roads||!active||currentGeneration!==generation)return;
   const end=current.source.parts.at(-1)?.coords?.at(-1),path=OfflineRoads.findRoute(roads,[fix.lat,fix.lng],end);
   if(!path?.coords?.length||!active||currentGeneration!==generation)return;
   const part={mode:'walk',line:'저장된 도보 도로',from:current.source.from,to:current.source.to,coords:path.coords,geometryAccuracy:'mapped',geometrySource:'OfflineRoads · OpenStreetMap'};
   const plan=TripNavigation.build({from:current.source.from,to:current.source.to,parts:[part]});if(!plan.segments.length)return;
   current.plan=plan;current.rerouted=true;current.offFixes=0;current.previous=null;$('#navigationProgress').max=plan.totalM;steps();
   if(rerouteLine)map.removeLayer(rerouteLine);rerouteLine=L.polyline(path.coords,{color:'#197962',weight:6,opacity:.95,dashArray:'8 5',interactive:false}).addTo(map);
   announce('저장된 도로에서 도보 경로를 다시 찾았어요. 현장 보행로와 횡단보도를 확인하세요.');
  }catch(_){/* Keep the original route and ask the traveler to return to it. */}
  finally{current.rerouting=false;}
 }
 function navigationValue(session,fix,status){
  const value=TripNavigation.guide(session.plan,fix,session.previous);
  if(status.phase==='denied'||status.phase==='unsupported'){value.state='permission';value.text=$('#locationStatus').textContent;}
  else if(status.pending){value.state=fix?'stale':'waiting';value.text=status.pending;session.previous=null;}
  else if(status.rejectedNotice){value.state='uncertain';value.text='GPS 위치 도약 · 다음 관측을 기다려요';}
  if(session===active){
   if(value.state==='off'&&fix?.timestamp!==active.lastOffTimestamp){active.lastOffTimestamp=fix.timestamp;active.offFixes=(active.offFixes||0)+1;if(active.offFixes>=3)tryReroute(fix);}else if(value.state!=='off')active.offFixes=0;
  }
  if(value.match&&['guiding','near','transit','reference'].includes(value.state)&&value.match.distanceM<=80+fix.accuracy)session.previous=value.match;
  if(value.part?.to&&value.text)value.text=value.text.replace(value.part.to,stationLabel(value.part.to));
  return value;
 }
 function renderTransit(){
  const mapsLink=$('#transitGoogleMaps');
  if(mapsLink)mapsLink.hidden=!transit.mapsUrl||!navigator.onLine;
  renderGoogleTransit();
  if(!transit.tracking||transitPane().hidden||$('#transitSavedPanel')?.hidden)return;
  const fix=RouteLocation.getFix(),status=RouteLocation.getStatus(),value=navigationValue(transit,fix,status);
  transitPane().dataset.state=value.state;
  setText('#transitStatus',value.state==='transit'?`${value.part.line} · ${value.text}`:value.text);
  $('#transitTrack').textContent=status.canRetry?'위치 다시 시도':transit.following?'위치 추적 중':'내 위치';
  $('#transitTrack').setAttribute('aria-pressed',String(transit.following));
  if(fix&&!status.pending){
   const point=[fix.lat,fix.lng];
   if(!transit.position)transit.position=L.circleMarker(point,{radius:5,weight:2,color:'#fff',fillColor:'#1873d1',fillOpacity:1,interactive:false}).addTo(transit.preview);
   transit.position.setLatLng(point).bringToFront();
   if(transit.following)transit.preview.panTo(point,{animate:false});
  }
 }
 function render(){
  if(transit)renderTransit();
  if(!active)return;
  $('#navigationMaps').hidden=!active.mapsUrl||!navigator.onLine;
  if(active.paused){setText('#navigationInstruction','길 안내 일시정지 · 재개를 눌러 계속하세요.');return;}
  const fix=RouteLocation.getFix(),status=RouteLocation.getStatus(),value=navigationValue(active,fix,status);
  $('#navigationCard').dataset.state=value.state;
  setText('#navigationInstruction',value.text);
  const actionable=['guiding','near','transit'].includes(value.state);
  setText('#navigationDistance',actionable&&Number.isFinite(value.nextDistanceM)?value.nextDistanceM<12?'바로 앞':metres(value.nextDistanceM)+' 앞':value.state==='off'?metres(value.routeDistanceM)+' · 저장 경로까지':value.state==='reference'?'저장된 이동 정보':'GPS 확인 중');
  setText('#navigationSymbol',symbols[actionable||value.state==='reference'?value.kind:'']||'·');
  const reliable=actionable||value.state==='reference';
  setText('#navigationRemaining',reliable&&Number.isFinite(value.remainingM)?(value.state==='reference'?'참고선 남은 ':'남은 경로 ')+metres(value.remainingM):'남은 거리 확인 중');
  $('#navigationProgress').value=reliable?Math.max(0,active.plan.totalM-value.remainingM):0;
  $('#navigationFollow').textContent=status.following?'내 위치 따라가는 중':'내 위치로';$('#navigationFollow').disabled=!fix||!!status.pending||value.state==='stale';$('#navigationFollow').setAttribute('aria-pressed',String(status.following));
  $('#navigationCompass').hidden=Boolean(RouteLocation.getHeading())||status.orientationPermission==='unsupported';
  $('#navigationArrived').hidden=value.state!=='near';
  const accurate=fix&&!status.pending&&Date.now()-fix.timestamp<=30000;setText('#navigationAccuracy',accurate?'GPS ±'+metres(fix.accuracy):'위치 갱신 대기');
  const explanation=value.state==='off'?'저장된 도보 지도에서 재탐색을 시도해요. 경로를 찾지 못하면 안전한 보행로로 기존 경로에 돌아와 주세요.':value.state==='transit'?`${value.part.line||'철도'} · 승하차는 현장 안내와 탑승 열차에서 확인하세요.`:value.state==='reference'?'개략선·역내 통로·차량 이동은 회전 안내를 하지 않아요. 현장 안내를 확인하세요.':value.state==='permission'?'위치 접근이 허용되면 ‘위치 다시 시도’를 눌러 주세요.':value.state==='stale'||value.state==='uncertain'?'화면을 켜고 GPS가 다시 잡힐 때까지 기다려 주세요.':active.rerouted?'저장된 도로로 재탐색한 도보 경로 · 실제 표지판과 횡단보도를 따라 이동하세요.':'저장된 보행 경로 기준 · 실제 표지판과 횡단보도를 따라 이동하세요.';
  setText('#navigationNote',explanation);$('#navigationRetry').hidden=!status.canRetry;
  setText('#navigationOffline',navigator.onLine?packageReady?'오프라인 준비됨':'출발 전 오프라인 저장':packageReady?'오프라인 길 안내':'오프라인 · 열린 경로 안내');
  const walking=active.plan.parts.every(p=>p.mode==='walk');setText('#navigationETA',actionable&&walking&&Number.isFinite(value.remainingM)?'도보 추정 도착 '+new Date(Date.now()+value.remainingM/1.2*1000).toLocaleTimeString('ko-KR',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'})+' · 신호·휴식 미반영':active.source.arrivalAt?'계획 도착 '+new Date(active.source.arrivalAt).toLocaleTimeString('ko-KR',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}):'도착 예상 확인 필요');renderDirection();
 }
 function steps(){
  const list=$('#navigationSteps');list.replaceChildren();
  for(const p of active.plan.parts){
   const step=isPedestrianPart(p)?pedestrianStep(active.plan,p):null;
   const li=document.createElement('li');li.textContent=step?[step.title,[...new Set([step.from,step.to])].map(stationLabel).join(' → '),step.notes].filter(Boolean).join(' · '):`${p.line||p.mode} · ${stationLabel(p.from)} → ${stationLabel(p.to)}`;list.append(li);
   for(const cue of active.plan.cues.filter(c=>c.partIndex===p.index)){const item=document.createElement('li');item.textContent=metres(cue.atM-p.startM)+' 지점 · '+cue.text;item.className='navigation-step-turn';list.append(item);}
  }
 }
 function transitSteps(leg){
  const rows=[];
  for(const part of leg.parts){
   const walking=isPedestrianPart(part);
   const last=rows.at(-1);
   const previous=last?.parts.at(-1);
   const sameLine=isRail(part)&&previous?.mode===part.mode&&previous.lineId===part.lineId&&previous.line===part.line&&previous.serviceName===part.serviceName&&previous.to===part.from;
   if(sameLine||isThroughRailContinuation(previous,part)){
    last.parts.push(part);continue;
   }
   rows.push({walking,parts:[part]});
  }
  const list=$('#transitSteps');
  list.replaceChildren(...rows.map(({walking,parts})=>{
   const li=document.createElement('li'),first=parts[0],last=parts.at(-1);
   const from=parts.find(part=>part.from)?.from,to=parts.findLast(part=>part.to)?.to;
   const step=walking?pedestrianStep(leg,first):null;
   const through=parts.some((part,i)=>isThroughRailContinuation(parts[i-1],part));
   const label=walking?step.title:movementServiceName(leg,parts)+(through?' · 직통':'');
   li.className=walking?'transit-connection':'transit-boarding';
   li.dataset.movementPart=first.mode;
   const badge=document.createElement('span');badge.className='transit-badge';badge.innerHTML=walking?icon('walk'):railLineBadge(first);li.append(badge);
   const details=document.createElement('span'),title=document.createElement('strong'),endpoints=document.createElement('span');
   title.textContent=label;
   if(isRail(first))endpoints.innerHTML=RailDepartures.stationPair(first,last);
   else endpoints.textContent=[...new Set((step?[step.from,step.to]:[from,to]).filter(Boolean).map(stationLabel))].join(' → ');
   details.append(title,endpoints);
   if(step?.notes){const note=document.createElement('small');note.textContent=step.notes;details.append(note);}
   li.append(details);
   return li;
  }));
 }
 function fitTransit(){
  if(!transit?.preview)return;
  transit.following=false;
  const bounds=transit.showDay?transit.dayLayer.getBounds():transit.bounds;
  transit.preview.fitBounds(bounds,{paddingTopLeft:[18,18],paddingBottomRight:[18,27],maxZoom:16,animate:false});
  render();
 }
 function showTransitDay(show){
  if(!transit?.preview)return;
  if(show&&!transit.dayLayer){
   const parts=transit.legs.filter(leg=>leg&&!leg.private&&!CommandCore.privateLeg(leg,state.data.days))
    .flatMap(leg=>leg.parts.filter(part=>part.coords?.length>1));
   transit.dayLayer=L.featureGroup(parts.map(part=>L.polyline(part.coords,{
    ...routeLineStyles(part,{overview:true}).line,opacity:.65,interactive:false,className:'transit-day-line'
   })));
   if(!transit.dayLayer.getBounds().isValid())return;
  }
  transit.showDay=show;
  if(show){transit.dayLayer.addTo(transit.preview);transit.dayLayer.bringToBack();}
  else transit.dayLayer?.remove();
  $('#transitDay').setAttribute('aria-pressed',String(show));
  fitTransit();
 }
 function updateTransitTiles(){
  if(!transit?.preview)return;
  const provider=navigator.onLine?tileProvider:'offline';
  if(provider===transit.tileProvider)return;
  transit.tileProvider=provider;
  transit.tiles?.remove();transit.tiles=null;
  if(provider==='offline'){transit.offlineMap.show();return;}
  transit.offlineMap.hide();
  const def=mapTileDefinition(provider);
  transit.tiles=L.tileLayer(def.url,def.options).addTo(transit.preview);
 }
 function showTransit(leg,{day,variant},index){
  const pane=transitPane();
  const fare=fareText(leg.fare,leg);
  const order=day.railOrders?.find(order=>order.leg===leg.legIndex);
  const service=order?`${order.service} ${order.departure.time} → ${order.arrival.time}`:null;
  const mode=mapsDestination({day,variant,legs:transit.legs},index,{allowTransit:true})?.mode;
  setText('#transitMode',mode==='walking'?'도보 경로':mode==='driving'?'차량 경로':leg.parts.some(isRail)?'전철 경로':'버스 경로');
  setText('#transitTitle',stopLabel(variant.stops[index]));
  const date=TripData.date(day.n).slice(5).replace('-','/');
  transit.savedSummary=[date+' 일정',leg.durationLabel||leg.summary,fare,service,leg.parts.some(part=>hasRouteLine(part)&&isReferenceConnection(part))?'점선은 참고 연결':null].filter(Boolean).join(' · ');
  const scheduled=service?'신청 열차 '+service:leg.travel?.depart?`${leg.travel.operator} ${leg.travel.depart} → ${leg.travel.arrive}`:null;
  transit.googleSummary=[stopLabel(variant.stops[index-1])+' 출발',scheduled].filter(Boolean).join(' · ');
  setText('#transitSummary',transit.savedSummary);
  transitSteps(leg);
  delete pane.dataset.state;
  $('#transitStatus').hidden=true;
  $('#transitTrack').textContent='내 위치';
  $('#transitTrack').setAttribute('aria-pressed','false');
  $('#transitDay').setAttribute('aria-pressed','false');
  transit.embedUrl=nativeMapsApp?null:routeEmbedUrl({day,variant,legs:transit.legs},index);
  updateTransitLayout();
 }
 function renderGoogleTransit(){
  const frame=$('#transitGoogleFrame');
  if(!frame||frame.hidden||transit.googleFailed||transitPane().hidden||!navigator.onLine||document.hidden)return;
  const url=new URL(transit.embedUrl);
  const button=$('#transitGoogleLocation'),message=$('#transitGoogleLocationStatus');
  if(button){
   button.setAttribute('aria-pressed',String(!!transit.googleTracking));
   message.hidden=!transit.googleTracking;
   if(transit.googleTracking){
    const fix=RouteLocation.getFix(),status=RouteLocation.getStatus(),now=Date.now(),last=transit.googleFix;
    const fresh=fix&&!status.pending&&!status.rejectedNotice&&now-fix.timestamp<=30000;
    const denied=status.phase==='denied'||status.phase==='unsupported';
    if(denied)transit.googleFix=null;
    // Updating an embed reloads it. Re-route only after meaningful movement.
    if(fresh&&fix.accuracy<=100&&(!last||now-last.sentAt>=30000&&
      RouteMatch.distance([last.lat,last.lng],[fix.lat,fix.lng])>=Math.max(75,last.accuracy,fix.accuracy))){
     transit.googleFix={...fix,sentAt:now};
    }
    const position=transit.googleFix;
    if(position)url.searchParams.set('saddr',`${position.lat.toFixed(6)},${position.lng.toFixed(6)}`);
    setText('#transitGoogleLocationStatus',status.phase==='denied'?'기기 설정에서 위치 권한을 허용해 주세요.':
     status.phase==='unsupported'?'이 기기에서 위치를 사용할 수 없어요.':
     position?(fresh&&fix.accuracy<=100?'GPS 위치를 출발점으로 표시 중':'마지막으로 확인한 위치를 표시 중'):
     fresh?'GPS 정확도가 좋아지면 표시해요.':status.pending||'현재 위치를 확인 중…');
   }
  }
  if(frame.getAttribute('src')!==url.href)loadGoogleTransit(frame,url.href);
 }
 function cancelGoogleLoad(session){
  const attempt=session.googleLoad;
  if(!attempt)return;
  session.googleLoad=null;
  clearTimeout(attempt.timer);
  attempt.controller.abort();
 }
 function loadGoogleTransit(frame,href){
  const session=transit;
  cancelGoogleLoad(session);
  const controller=new AbortController(),{signal}=controller;
  const attempt=session.googleLoad={controller,loaded:false,reachable:false};
  const complete=()=>{
   if(attempt.loaded&&attempt.reachable)cancelGoogleLoad(session);
  };
  const fail=()=>{
   if(session!==transit||session.googleLoad!==attempt)return;
   cancelGoogleLoad(session);
   session.googleFailed=true;
   if(session.googleTracking)resetGoogleTracking();
   renderTransitView();
  };
  frame.addEventListener('load',()=>{attempt.loaded=true;complete();},{signal,once:true});
  frame.addEventListener('error',fail,{signal,once:true});
  attempt.timer=setTimeout(fail,15000);
  frame.src=href;
  // Cross-origin iframes can emit load even on a connection error.
  // Check reachability using only the original itinerary endpoints.
  fetch(session.embedUrl,{method:'HEAD',mode:'no-cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal})
   .then(()=>{attempt.reachable=true;complete();},()=>{if(!signal.aborted)fail();});
 }
 function renderTransitView(){
  if(!transit||transitPane().hidden)return;
  const frame=$('#transitGoogleFrame');
  if(frame){
   const available=!!transit.embedUrl&&navigator.onLine;
   const showGoogle=available&&!transit.preferSaved&&!transit.googleFailed;
   setText('#transitSummary',showGoogle&&googleFirst()?transit.googleSummary:transit.savedSummary);
   $('#transitViewControls').hidden=!transit.embedUrl;
   $('#transitViewGoogle').disabled=!available;
   $('#transitViewGoogle').setAttribute('aria-pressed',String(showGoogle));
   $('#transitViewSaved').setAttribute('aria-pressed',String(!showGoogle));
   $('#transitSavedPanel').hidden=showGoogle;
   $('#transitGoogleFallback').hidden=!transit.googleFailed||!available;
   const panel=$('#transitGooglePanel'),locationButton=$('#transitGoogleLocation');
   if(panel)panel.hidden=!showGoogle;
   if(locationButton)locationButton.hidden=!showGoogle;
   frame.hidden=!showGoogle;
   if(showGoogle){
    renderGoogleTransit();
    return;
   }
   cancelGoogleLoad(transit);
   if(frame.hasAttribute('src'))frame.removeAttribute('src');
  }
  if(!transit.preview)initTransitPreview();
 }
 function updateTransitLayout(){
  if(transit){
   const pane=transitPane(),notice=unfoldNotice();
   const options={opener:transit.opener,close:()=>stopTransit(),fallback:()=>$('#routeNavigationStart')};
   if(notice&&!nativeMapsApp&&!wideTransit.matches){
    pane.hidden=true;
    document.body.classList.remove('transit-split');
    RouteUI.release(pane,{restore:false});
    RouteUI.open(notice,options);
   }else{
    if(notice?.open){notice.close();RouteUI.release(notice,{restore:false});}
    document.body.classList.add('transit-split');
    RouteUI.open(pane,{...options,modal:false,focus:!transit.automatic});
    renderTransitView();
   }
   render();
  }
  refresh();
 }
 function initTransitPreview(){
  $('#transitSteps').scrollTop=0;
  const parts=transit.source.parts.filter(part=>part.coords?.length>1);
  const preview=L.map('transitMap',{zoomControl:false,scrollWheelZoom:false,trackResize:false,zoomSnap:.25,minZoom:1,maxZoom:19});
  transit.preview=preview;
  const {mapDay,mapRoutes}=transit;
  transit.offlineMap=OfflineMap.attach(preview,{context:()=>({day:mapDay,routes:mapRoutes})});
  transit.bounds=L.latLngBounds(parts.flatMap(part=>part.coords));
  const strokes=parts.map(part=>({part,...routeLineStyles(part)}));
  for(const {part,casing} of strokes)L.polyline(part.coords,casing).addTo(preview);
  for(const {part,line} of strokes)L.polyline(part.coords,{
   ...line,interactive:false,className:isReferenceConnection(part)?'transit-station-connector':'transit-route-line'
  }).addTo(preview);
  for(const [point,color] of [[parts[0].coords[0],'#277966'],[parts.at(-1).coords.at(-1),'#9b4831']]){
   L.circleMarker(point,{radius:5,weight:2,color:'#fff',fillColor:color,fillOpacity:1,interactive:false}).addTo(preview);
  }
  preview.attributionControl.addAttribution('MLIT N02-25 · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  preview.on('dragstart',()=>{transit.following=false;render();});
  fitTransit();updateTransitTiles();
  if(window.ResizeObserver){
   transit.resize=new ResizeObserver(()=>{
    const container=preview.getContainer();
    if(transit?.preview!==preview||!container.clientWidth||!container.clientHeight)return;
    preview.invalidateSize({animate:false});
    if(transit.following)render();
   });
   transit.resize.observe(preview.getContainer());
  }
 }
 function startTransitTracking(){
  if(!RouteLocation.isActive()){
   ownsGPS=true;
   RouteLocation.start({passive:true,remember:false,displayOnMap:!!active||RouteLocation.showsOnMap()});
  }
  else if(RouteLocation.getStatus().canRetry)RouteLocation.retry({remember:false});
  if(!timer)timer=setInterval(render,1000);
 }
 function trackTransit(){
  if(!transit)return;
  transit.tracking=true;
  transit.following=true;
  $('#transitStatus').hidden=false;
  startTransitTracking();
  render();
 }
 function resetGoogleTracking(){
  transit.googleTracking=false;
  transit.googleFix=null;
  releaseTransitGPS();
 }
 function start({saved=false,automatic=false}={}){
  let c=focusedContext(),index=focusedIndex(c);if(!c||index===null)return;
  const leg=c.legs[index-1],plan=TripNavigation.build(leg);
  const googleUrl=!saved&&googleFirst()&&navigator.onLine?selectedGoogleDirections(c,index):null;
  if(leg?.private||CommandCore.privateLeg(leg,state.data.days)||(!plan.segments.length&&!googleUrl)){announce('이 구간의 저장 경로가 없어요.');return;}
  if(googleUrl&&nativeMapsApp){$('#routeGoogleNavigation').click();return;}
  const session={day:c.day.n,variant:c.variant.id,index,plan,source:leg};
  if((isTransit(leg)||googleUrl)&&transitPane()){
   if(transit&&automatic){
    disposeTransit(transit);
    transit=null;
    releaseTransitGPS();
   }else if(transit)stopTransit({restoreFocus:false});
   transit={...session,legs:c.legs,mapDay:c.day,mapRoutes:state.routeData,opener:document.activeElement,mapsUrl:transitMapsUrl(c,index,leg),preferSaved:saved,automatic};
   if(transit.mapsUrl)$('#transitGoogleMaps').href=transit.mapsUrl;else $('#transitGoogleMaps').removeAttribute('href');
   showTransit(leg,c,index);return;
  }
  if(active)stopWalking({clearSaved:false,keepGPS:true});
  RouteUI.userExplore();stopPlay();
  if(state.view==='overview'){navigateScreen({day:c.day.n,variant:c.variant.id,view:'daily'});setFocusedLeg(index);c=focusedContext();}
  DetailView.close();ItineraryDrawer.close();routeAll=false;applyRouteFocus();
  const mapsUrl=nativeMapsApp?selectedGoogleDirections(c,index):mapsNavigationUrl(c,index);
  const hadMapLocation=RouteLocation.showsOnMap();
  ownsGPS||=!RouteLocation.isActive();
  active={...session,destinationUid:c.variant.stops[index].uid,mapsUrl,hadMapLocation};generation++;packageReady=false;
  $('#navigationPause').textContent='일시정지';$('#navigationPause').setAttribute('aria-pressed','false');
  if(mapsUrl)$('#navigationMaps').href=mapsUrl;else $('#navigationMaps').removeAttribute('href');
  document.querySelector('.map-panel').classList.add('navigation-active');
  $('#navigationCard').hidden=false;
  $('#navigationMore').open=false;
  setText('#navigationDestination',stopLabel(c.variant.stops[index]));save();
  $('#navigationProgress').max=plan.totalM;steps();
  // Keep permission requests in the original button activation, including iOS compass permission.
  RouteLocation.start({preserveDay:true,remember:false});RouteLocation.selectLeg(index-1);RouteLocation.follow();render();
  if(!timer)timer=setInterval(render,1000);
  const current=generation;OfflinePack.verifyStored().then(value=>{if(active&&generation===current){packageReady=value;render();}});
 }
 function releaseTransitGPS(){
  if(active||transitUsesGPS())return;
  if(timer)clearInterval(timer);timer=null;
  const stopGPS=!RouteLocation.showsOnMap()&&(ownsGPS||RouteLocation.isActive());
  ownsGPS=false;
  if(stopGPS)RouteLocation.stop();
 }
 function disposeTransit(session){
  cancelGoogleLoad(session);
  session.resize?.disconnect();session.offlineMap?.hide();session.preview?.remove();
 }
 function stopTransit({restoreFocus=true}={}){
  if(!transit)return;
  const current=transit;transit=null;
  disposeTransit(current);
  $('#transitGoogleFrame')?.removeAttribute('src');
  const pane=transitPane();pane.hidden=true;
  document.body.classList.remove('transit-split');
  RouteUI.release(pane,{restore:restoreFocus});
  const notice=unfoldNotice();
  if(notice?.open){notice.close();RouteUI.release(notice,{restore:restoreFocus});}
  releaseTransitGPS();refresh();
 }
 function stopWalking({clearSaved=true,keepGPS=false}={}){
  if(!active)return;
  const hadMapLocation=active.hadMapLocation;
  active=null;generation++;
  if(rerouteLine){map.removeLayer(rerouteLine);rerouteLine=null;}
  $('#navigationCard').hidden=true;document.querySelector('.map-panel').classList.remove('navigation-active');
  if(clearSaved)clear();
  if(!keepGPS){
   if(transitUsesGPS()&&!hadMapLocation)RouteLocation.setMapDisplay(false);
   else if(!transitUsesGPS()&&ownsGPS&&!hadMapLocation){ownsGPS=false;RouteLocation.stop();}
   else if($('#locationCard').hidden)RouteLocation.pauseFollow();
  }
  if(!transitUsesGPS()&&timer){clearInterval(timer);timer=null;}
  refresh();
 }
 function stop(options){
  stopTransit();stopWalking(options);
 }
 function init(){
  if(ready)return;ready=true;$('#navigationPause').onclick=()=>{if(!active)return;active.paused=!active.paused;$('#navigationPause').textContent=active.paused?'재개':'일시정지';$('#navigationPause').setAttribute('aria-pressed',String(active.paused));if(active.paused)RouteLocation.pauseFollow();render();};
  $('#routeNavigationStart').addEventListener('click',()=>{if(transitSessionMatches(focusedContext(),focusedIndex()))stopTransit();else start();});
  $('#navigationStop').addEventListener('click',()=>stopWalking());
  $('#navigationFollow').addEventListener('click',()=>{RouteLocation.follow();render();});$('#navigationCompass').addEventListener('click',()=>RouteLocation.requestHeading());
  $('#navigationRetry').addEventListener('click',()=>{RouteLocation.retry({remember:false});if(active)RouteLocation.selectLeg(active.index-1);render();});
  $('#navigationSave').addEventListener('click',()=>OfflinePack.show());
  $('#routeLocalNavigation')?.addEventListener('click',()=>start({saved:true}));
  $('#transitFit')?.addEventListener('click',()=>showTransitDay(false));
  $('#transitTrack')?.addEventListener('click',trackTransit);
  $('#transitDay')?.addEventListener('click',()=>showTransitDay(!transit?.showDay));
  $('#transitClose')?.addEventListener('click',()=>stopTransit());
  $('#transitUnfoldClose')?.addEventListener('click',()=>stopTransit());
  $('#transitGoogleLocation')?.addEventListener('click',()=>{
   if(!transit||$('#transitGoogleFrame').hidden||!navigator.onLine)return;
   if(transit.googleTracking)resetGoogleTracking();
   else{transit.googleTracking=true;startTransitTracking();}
   render();
  });
  for(const id of ['#transitViewGoogle','#transitViewSaved'])$(id)?.addEventListener('click',()=>{
   if(!transit)return;
   transit.preferSaved=id==='#transitViewSaved';
   transit.googleFailed=false;
   if(transit.preferSaved&&transit.googleTracking)resetGoogleTracking();
   renderTransitView();render();
  });
  wideTransit.addEventListener('change',updateTransitLayout);
  $('#navigationArrived').addEventListener('click',()=>{const c=focusedContext(),next=active?.index+1;stopWalking();if(c&&next<c.variant.stops.length)setFocusedLeg(next,{fit:true});announce('도착 확인 · 다음 이동은 길 안내를 눌러 시작하세요.');});
  window.addEventListener('routebook:location',event=>{
   if(event.detail===null){
    ownsGPS=false;
    if(active)stopWalking({clearSaved:false});
    if(transit){
     transit.tracking=false;transit.following=false;transit.googleTracking=false;transit.googleFix=null;
     transit.position?.remove();transit.position=null;$('#transitStatus').hidden=true;
    }
    if(timer)clearInterval(timer);timer=null;
    $('#transitTrack').textContent='내 위치';$('#transitTrack').setAttribute('aria-pressed','false');
   }
   render();
  });window.addEventListener('routebook:heading',renderDirection);
  window.addEventListener('routebook:map-provider',updateTransitTiles);
  for(const event of ['offline','online'])window.addEventListener(event,()=>{refresh();updateTransitTiles();renderTransitView();render();});window.addEventListener('routebook:offline-ready',()=>{if(active){packageReady=true;render();}});
  window.addEventListener('pagehide',event=>{if(!event.persisted)stop({clearSaved:false});});
  window.addEventListener('pageshow',render);document.addEventListener('visibilitychange',render);
  const index=savedIndex(focusedContext());if(index!==null)setFocusedLeg(index,{fit:true});refresh();
 }
 window.RouteNavigation={init,start,stop,refresh,showSelectedGoogleRoute,stopWalking,isActive:()=>!!(active||transit),isWalkingActive:()=>!!active,transitUsesGPS};
})();
