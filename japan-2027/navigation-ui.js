'use strict';
(function(){
 const KEY='routebook-navigation-v1',$=s=>document.querySelector(s),metres=n=>n>=1000?(n/1000).toFixed(1)+'km':Math.max(0,Math.round(n/5)*5)+'m';
 let ready=false,active=null,timer=null,previous=null,ownsGPS=false,packageReady=false,generation=0,rerouteLine=null;
 const symbols={left:'↰',right:'↱',uturn:'↶',straight:'↑',arrive:'⚑',rail:'⇄',transfer:'⇄',taxi:'↗',flight:'✈',ferry:'⚓',bus:'B'};
 function record(){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');return v?.version===1&&Number.isInteger(v.day)&&typeof v.variant==='string'&&Number.isInteger(v.index)&&v.index>0?v:null;}catch(_){return null;}}
 function save(){if(!active)return;try{localStorage.setItem(KEY,JSON.stringify({version:1,day:active.day,variant:active.variant,index:active.index}));}catch(_){}}
 function clear(){try{localStorage.removeItem(KEY);}catch(_){}}
 function setText(id,text){const node=$(id);if(node.textContent!==text)node.textContent=text;}
 function mapsDestination(context,index){
  const leg=context?.legs[index-1],destination=context?.variant.stops[index];
  if(!leg||!destination||leg.private||CommandCore.privateLeg(leg,state.data.days)||destination.privateLocation||destination.kind==='home')return null;
  if(!Number.isFinite(destination.lat)||Math.abs(destination.lat)>90||!Number.isFinite(destination.lng)||Math.abs(destination.lng)>180)return null;
  const modes=new Set(leg.parts.map(part=>part.mode).filter(mode=>mode!=='transfer'));
  if(!modes.size||[...modes].some(mode=>mode!=='walk'&&mode!=='taxi'))return null;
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
 function refresh(){
  if(!ready)return;const c=focusedContext(),index=focusedIndex(c),saved=record();
  if(active&&(!c||c.day.n!==active.day||c.variant.id!==active.variant||index!==active.index||c.legs[index-1]!==active.source)){stop({clearSaved:false});return;}
  const available=!!c&&!!c.legs[index-1]?.parts?.some(p=>p.coords?.length>1);$('#routeNavigationStart').disabled=!available;
  $('#routeNavigationStart').textContent=navigator.onLine&&c&&railGoogleDirections(c.legs[index-1])?'Google 지도':saved&&c&&saved.day===c.day.n&&saved.variant===c.variant.id&&saved.index===index?'길 안내 계속':'길 안내';
  const nativeLink=$('#routeGoogleNavigation');
  if(nativeLink){
   const nativeUrl=androidWalkingUrl(c,index);
   if(nativeUrl)nativeLink.href=nativeUrl;
   else nativeLink.removeAttribute('href');
   nativeLink.hidden=!nativeUrl;
   $('#routeNavigationStart').hidden=!!nativeUrl;
   $('#routeLocalNavigation').hidden=!nativeUrl||!available;
  }
 }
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
   current.plan=plan;current.rerouted=true;current.offFixes=0;previous=null;$('#navigationProgress').max=plan.totalM;steps();
   if(rerouteLine)map.removeLayer(rerouteLine);rerouteLine=L.polyline(path.coords,{color:'#197962',weight:6,opacity:.95,dashArray:'8 5',interactive:false}).addTo(map);
   announce('저장된 도로에서 도보 경로를 다시 찾았어요. 현장 보행로와 횡단보도를 확인하세요.');
  }catch(_){/* Keep the original route and ask the traveler to return to it. */}
  finally{current.rerouting=false;}
 }
 function render(){
  if(!active)return;
  const mapsLink=$('#navigationMaps');
  if(mapsLink)mapsLink.hidden=!active.mapsUrl||!navigator.onLine;
  if(active.paused){setText('#navigationInstruction','길 안내 일시정지 · 재개를 눌러 계속하세요.');return;}
  const fix=RouteLocation.getFix(),status=RouteLocation.getStatus(),value=TripNavigation.guide(active.plan,fix,previous);
  if(status.phase==='denied'||status.phase==='unsupported'){value.state='permission';value.text=$('#locationStatus').textContent;}
  else if(status.pending){value.state=fix?'stale':'waiting';value.text=status.pending;previous=null;}
  else if(status.rejectedNotice){value.state='uncertain';value.text='GPS 위치 도약 · 다음 관측을 기다려요';}
  if(value.state==='off'&&fix?.timestamp!==active.lastOffTimestamp){active.lastOffTimestamp=fix.timestamp;active.offFixes=(active.offFixes||0)+1;if(active.offFixes>=3)tryReroute(fix);}else if(value.state!=='off')active.offFixes=0;
  if(value.match&&['guiding','near','transit','reference'].includes(value.state)&&value.match.distanceM<=80+fix.accuracy)previous=value.match;
  if(value.part?.to&&value.text)value.text=value.text.replace(value.part.to,stationLabel(value.part.to));
  const card=$('#navigationCard');card.dataset.state=value.state;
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
   const li=document.createElement('li');li.textContent=p.walkPath?`${stationLabel(p.from||active.plan.from)} → ${stationLabel(p.to||active.plan.to)} · 도보`:p.mode==='transfer'?`${stationLabel(p.to)} · 현장 표지판 확인`:`${p.line||p.mode} · ${stationLabel(p.from)} → ${stationLabel(p.to)}`;list.append(li);
   for(const cue of active.plan.cues.filter(c=>c.partIndex===p.index)){const item=document.createElement('li');item.textContent=metres(cue.atM-p.startM)+' 지점 · '+cue.text;item.className='navigation-step-turn';list.append(item);}
  }
 }
 function start(){
  let c=focusedContext(),index=focusedIndex(c);if(!c||index===null)return;
  const external=navigator.onLine&&railGoogleDirections(c.legs[index-1]);
  if(external){window.open(external,'_blank','noopener,noreferrer');return;}
  const inheritedOwnership=!!active&&ownsGPS;if(active)stop({clearSaved:false,keepGPS:true});
  if(state.view==='overview'){const target={day:c.day.n,variant:c.variant.id,view:'daily'};navigateScreen(target);setFocusedLeg(index);c=focusedContext();}
  const leg=c.legs[index-1],plan=TripNavigation.build(leg);if(!plan.segments.length){announce('이 구간의 저장 경로가 없어요.');return;}
  RouteUI.userExplore();stopPlay();DetailView.close();ItineraryDrawer.close();routeAll=false;applyRouteFocus();
  ownsGPS=inheritedOwnership||!RouteLocation.isActive();active={day:c.day.n,variant:c.variant.id,index,plan,source:leg,mapsUrl:mapsNavigationUrl(c,index)};previous=null;generation++;packageReady=false;$('#navigationPause').textContent='일시정지';$('#navigationPause').setAttribute('aria-pressed','false');
  const mapsLink=$('#navigationMaps');
  if(mapsLink){if(active.mapsUrl)mapsLink.href=active.mapsUrl;else mapsLink.removeAttribute('href');}
  document.querySelector('.map-panel').classList.add('navigation-active');$('#navigationCard').hidden=false;$('#navigationMore').open=false;
  setText('#navigationDestination',stopLabel(c.variant.stops[index]));$('#navigationProgress').max=plan.totalM;steps();save();
  // Keep permission requests in the original button activation, including iOS compass permission.
  RouteLocation.start({preserveDay:true,remember:false});RouteLocation.selectLeg(index-1);RouteLocation.follow();render();
  if(timer)clearInterval(timer);timer=setInterval(render,1000);
  const current=generation;OfflinePack.verifyStored().then(value=>{if(active&&generation===current){packageReady=value;render();}});
 }
 function stop({clearSaved=true,keepGPS=false}={}){
  if(!active)return;active=null;previous=null;if(rerouteLine){map.removeLayer(rerouteLine);rerouteLine=null;}generation++;if(timer)clearInterval(timer);timer=null;
  $('#navigationCard').hidden=true;document.querySelector('.map-panel').classList.remove('navigation-active');
  if(clearSaved)clear();if(!keepGPS){if(ownsGPS)RouteLocation.stop();else if($('#locationCard').hidden)RouteLocation.pauseFollow();}ownsGPS=false;refresh();
 }
 function init(){
  if(ready)return;ready=true;$('#navigationPause').onclick=()=>{if(!active)return;active.paused=!active.paused;$('#navigationPause').textContent=active.paused?'재개':'일시정지';$('#navigationPause').setAttribute('aria-pressed',String(active.paused));if(active.paused)RouteLocation.pauseFollow();render();};$('#routeNavigationStart').addEventListener('click',start);$('#navigationStop').addEventListener('click',()=>stop());
  $('#navigationFollow').addEventListener('click',()=>{RouteLocation.follow();render();});$('#navigationCompass').addEventListener('click',()=>RouteLocation.requestHeading());
  $('#navigationRetry').addEventListener('click',()=>{RouteLocation.retry({remember:false});if(active)RouteLocation.selectLeg(active.index-1);render();});
  $('#navigationSave').addEventListener('click',()=>OfflinePack.show());
  $('#routeLocalNavigation')?.addEventListener('click',start);
  $('#navigationArrived').addEventListener('click',()=>{const c=focusedContext(),next=active?.index+1;stop();if(c&&next<c.variant.stops.length)setFocusedLeg(next,{fit:true});announce('도착 확인 · 다음 이동은 길 안내를 눌러 시작하세요.');});
  window.addEventListener('routebook:location',event=>{if(active&&event.detail===null){stop({clearSaved:false});return;}render();});window.addEventListener('routebook:heading',renderDirection);
  for(const event of ['offline','online'])window.addEventListener(event,()=>{refresh();render();});window.addEventListener('routebook:offline-ready',()=>{if(active){packageReady=true;render();}});
  window.addEventListener('pagehide',event=>{if(!event.persisted)stop({clearSaved:false});});
  window.addEventListener('pageshow',render);document.addEventListener('visibilitychange',render);
  const saved=record(),c=focusedContext();if(saved&&c&&saved.day===c.day.n&&saved.variant===c.variant.id&&saved.index<c.variant.stops.length)setFocusedLeg(saved.index,{fit:true});refresh();
 }
 window.RouteNavigation={init,start,stop,refresh,isActive:()=>!!active};
})();
