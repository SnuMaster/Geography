'use strict';
const ICON_PATHS={
 locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
 file:'<path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h6"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 moon:'<path d="M20.5 13.5A9 9 0 0 1 10.5 3a9 9 0 1 0 10 10.5Z"/>',
 link:'<path d="m10 13 4-4M8.5 16.5l-2 2a4 4 0 0 1-5.5-5.5l4-4a4 4 0 0 1 5.5 0m3 6a4 4 0 0 0 5.5 0l4-4A4 4 0 0 0 17.5 5l-2 2" transform="translate(1 -1) scale(.9)"/>',
 expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
 pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 chevronLeft:'<path d="m15 6-6 6 6 6"/>',chevronRight:'<path d="m9 6 6 6-6 6"/>',
 arrowLeft:'<path d="M20 12H4m6-6-6 6 6 6"/>',arrowRight:'<path d="M4 12h16m-6-6 6 6-6 6"/>',arrowUpRight:'<path d="M6 18 18 6M6 6h12v12"/>',
 play:'<path d="m8 4 12 8-12 8z"/>',pause:'<path d="M8 5v14M16 5v14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 walk:'<circle cx="14" cy="4" r="2"/><path d="m7 9 4-2 4 3h4M11 7l-2 7 5 2 2 6M9 14l-4 7"/>',
 rail:'<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M9 18l-3 4m9-4 3 4M9 14h.01M15 14h.01M12 3v7"/>',
 bus:'<rect x="4" y="4" width="16" height="15" rx="3"/><path d="M4 11h16M8 19v2m8-2v2M8 15h.01M16 15h.01"/>',
 flight:'<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>',
 ferry:'<path d="M12 3v5M7 8h10v4l4 2-4 6H7l-4-6 9-4 9 4M3 22l3-1 3 1 3-1 3 1 3-1 3 1"/>',
 taxi:'<path d="m5 8 2-4h10l2 4M3 10h18v9H3zM6 19v2m12-2v2M6 14h1m10 0h1"/>',
 coffee:'<path d="M4 8h12v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM16 9h2a3 3 0 1 1 0 6h-2M7 3v2m5-2v2M2 23h18"/>',
 star:'<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3.2 9.6l6.3-.9z"/>'
};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[n]||ICON_PATHS.pin}</svg>`;
function icons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});}
icons();
const MODE={walk:{label:'도보',color:'#78b995',icon:'walk'},metro:{label:'지하철',color:'#477b95',icon:'rail'},rail:{label:'철도',color:'#477b95',icon:'rail'},bus:{label:'버스',color:'#477b95',icon:'bus'},taxi:{label:'Uber Taxi',color:'#b9a7e8',icon:'taxi'},flight:{label:'비행기',color:'#c97a4c',icon:'flight'},ferry:{label:'배',color:'#73cdd2',icon:'ferry'}};
const state={selectedVariantByDay:{},data:null,day:1,variant:'main',view:'daily',night:false,selected:-1,playing:null,routeData:null,passEnabled:false,pass:{enabled:false,kind:'physical',startAt:null,purchased:false}};
let screenGeneration=0;
// One atomic revision: never mix the former 22-day itinerary with the new trip.
const tripFiles=['trip-update.json'];
const ACTIVE_TRIP='tokyo-20270108-19';
let tripSignature='',tripRefresh=null,pendingTripUpdate=null,tripUpdateTimer=null,tripLastRefresh=0,tripInteractionAt=-Infinity;
const journeyStorage=window.AccountRecords?.storage||localStorage;
let tileProvider='',tilePreference='auto',flightPreviousProvider=null;const failedTileProviders=new Set();try{tilePreference=localStorage.getItem('routebook-map-provider')||'auto';}catch(_){}
let map, tiles, routeLayer, markers=[],legLines=[],stopGroups=[],arrows=[],overviewFocus=null,overviewMoveFrame=null,overviewRendering=false,overviewContext=null;
const isNight=s=>s.kind==='sight'&&/야경|조명|등불|네온|겨울 조명|밤거리|밤바다|노을/.test(s.name+' '+s.description);
const getDay=()=>state.data.days.find(d=>d.n===state.day);
const getVariant=()=>getDay().variants.find(v=>v.id===state.variant)||getDay().variants[0];
const getStops=()=>getVariant().stops;
const getLeg=i=>state.routeData?.days?.[`${state.day}-${getVariant().id}`]?.[i-1]||null;
const hasDetailedRoutes=()=>!!state.routeData?.days?.[`${state.day}-${getVariant().id}`];
const distanceText=m=>m>=1000?`${(m/1000).toFixed(1)} km`:`${Math.round(m)} m`;
function summarizeDayDistance(legs,stops,isPrivate){
 const by={walk:0,transfer:0,rail:0,metro:0,bus:0,taxi:0,flight:0,ferry:0,other:0};
 let total=0,missing=0,excluded=0,known=0,approximate=0;
 const count=Math.max(legs.length,Math.max(0,stops.length-1));
 for(let i=0;i<count;i++){
  const leg=legs[i];
  if(leg?.private||[stops[i],stops[i+1]].some(s=>s?.kind==='home'||s?.privateLocation)||leg&&isPrivate(leg)){excluded++;continue;}
  if(!leg||!Array.isArray(leg.parts)||!leg.parts.length){missing++;continue;}
  let incomplete=false;
  for(const part of leg.parts){
   if(!part||!Number.isFinite(part.distanceM)||part.distanceM<0){incomplete=true;continue;}
   const mode=Object.prototype.hasOwnProperty.call(by,part.mode)?part.mode:'other';
   by[mode]+=part.distanceM;total+=part.distanceM;known++;
   if(part.geometryAccuracy==='schematic')approximate++;
  }
  if(incomplete)missing++;
 }
 return {by,total,walk:by.walk+by.transfer,missing,excluded,known,approximate,count};
}
function dailyDistanceSummary(n,id){
 const d=state.data.days.find(day=>day.n===Number(n)),v=d?.variants.find(a=>a.id===id)||d?.variants[0];
 return summarizeDayDistance(state.routeData?.days?.[`${n}-${v?.id}`]||[],v?.stops||[],leg=>!!window.CommandCore?.privateLeg(leg,state.data.days));
}
function distanceTotalLabel(s){
 return s.known||s.count===0?'약 '+distanceText(s.total):'미확인';
}
function dailyDistanceCaption(n,id){
 const s=dailyDistanceSummary(n,id);
 return '총 이동 '+distanceTotalLabel(s)+(s.known?' · 도보·환승 약 '+distanceText(s.walk):'')+(s.missing||s.excluded?' · 일부 구간 제외':'');
}
function dailyDistanceContent(n,id){
 const s=dailyDistanceSummary(n,id),labels={rail:'철도',metro:'지하철',bus:'버스',taxi:'택시',flight:'항공',ferry:'선박',other:'기타'};
 const parts=Object.entries(labels).filter(([mode])=>s.by[mode]>0).map(([mode,label])=>label+' '+distanceText(s.by[mode]));
 const notices=['일정에 등록된 경로의 예상 거리','관광·쇼핑 중 추가 도보 제외'];
 if(s.approximate)notices.push('개략 경로 포함');
 if(s.by.flight)notices.push('항공 참고 항로 포함');
 if(s.excluded)notices.push('비공개 '+s.excluded+'구간 제외');
 if(s.missing)notices.push('거리 미확인 '+s.missing+'구간 제외');
 return `<small>하루 총 이동 거리 · ${s.missing||s.excluded?'확인된 구간':'예상'}</small><strong>${esc(distanceTotalLabel(s))}</strong>${s.known?`<small>도보·환승 약 ${esc(distanceText(s.walk))} (도보 ${esc(distanceText(s.by.walk))} · 환승 연결 ${esc(distanceText(s.by.transfer))})</small>${parts.length?`<small>${esc(parts.join(' · '))}</small>`:''}`:''}<small>${esc(notices.join(' · '))}</small>`;
}
function dailyDistanceCard(n,id){
 return `<div data-day-distance-card="${Number(n)}" data-distance-variant="${esc(id)}">${dailyDistanceContent(n,id)}</div>`;
}
function refreshDistanceSummaries(){
 for(const node of $$('[data-day-distance-card]'))node.innerHTML=dailyDistanceContent(Number(node.dataset.dayDistanceCard),node.dataset.distanceVariant);
 for(const node of $$('[data-day-distance-caption]'))node.textContent=dailyDistanceCaption(Number(node.dataset.dayDistanceCaption),node.dataset.distanceVariant);
}
const fareOptions=(enabled=state.passEnabled)=>({pass:{...state.pass,enabled},day:state.day,priceDisplay:state.data?.priceDisplay});
const fareText=(f,leg)=>FareCore.format(f,leg,fareOptions());
function movementFareText(leg){
 const options={...fareOptions(),day:leg.dayNumber||state.day},fare=leg.fare;
 if((fare?.purchase||fare?.purchaseQuote)?.scope==='express'){
  const total=FareCore.summarize([leg],{...options,scope:'japan-rail'});
  if(!total.unknown&&(total.ic||total.krw||total.prepaid.JPY||total.prepaid.KRW))return FareCore.totalLabel(total);
 }
 return FareCore.format(fare,leg,options);
}
const movementFareSummary=leg=>(leg.fare?.purchase||leg.fare?.purchaseQuote)?.scope==='express'?
 `<p class="departure-plan-total">${leg.fare.purchaseQuote?'전체 예상 이동':'전체 이동'} · ${esc(movementFareText(leg))}</p>`:'';
function dailyCost(n=state.day,id=null,pass=state.passEnabled){return FareCore.summarize(state.routeData?.days?.[`${n}-${id||JourneyState.chosen(state.data.days.find(d=>d.n===n),state.selectedVariantByDay)}`]||[],{...fareOptions(pass),day:n});}
function dailyRailLegs(n=state.day,id=null){
 const variant=id||JourneyState.chosen(state.data.days.find(day=>day.n===n),state.selectedVariantByDay);
 const legs=state.routeData?.days?.[`${n}-${variant}`]||[];
 return legs.map(leg=>leg?.private||window.CommandCore?.privateLeg(leg,state.data.days)?null:leg);
}
function dailyRailCost(n=state.day,id=null,pass=state.passEnabled){return FareCore.summarize(dailyRailLegs(n,id),{...fareOptions(pass),day:n,scope:'japan-rail'});}
function passEditor(){const w=FareCore.passWindow(state.pass),value=w.startAt===null?'':new Date(w.startAt+9*3600000).toISOString().slice(0,16);return `<fieldset class="pass-editor"><legend>Tokyo Subway Ticket · 72시간</legend><label class="pass-toggle"><input id="passToggle" type="checkbox" ${state.passEnabled?'checked':''}>패스 운임 비교·적용</label><label>권종<select id="passKind"><option value="physical" ${state.pass.kind==='physical'?'selected':''}>실물권 · 첫 개찰부터</option><option value="qr" ${state.pass.kind==='qr'?'selected':''}>QR · 첫 개찰부터</option><option value="pasmo" ${state.pass.kind==='pasmo'?'selected':''}>PASMO IC형 · 구매부터</option></select></label><label>${state.pass.kind==='pasmo'?'구매 시각':'첫 개찰 시각'} (일본)<input id="passStart" type="datetime-local" value="${value}"></label><label><input id="passPurchased" type="checkbox" ${state.pass.purchased?'checked':''}>구매 완료 · 2,000엔 별도 합산</label><p role="status">${w.expiresAt?'만료 '+new Date(w.expiresAt+9*3600000).toISOString().slice(0,16).replace('T',' ')+' JST':'사용 시작 미설정 · 가상 비교 (실제 적용 상태 아님)'}</p><small>이 계산은 일정 예정 승차 시각 기준입니다. 실제 승차가 유효시간 경계를 넘으면 현장에서 다시 확인하세요. 메트로·도에이만 대상. JR·사철·모노레일·공항철도·버스 제외. 첫 승차 전 구매·교환 필요. IC형은 EX예약 이용 등 구매 자격 제한이 있으니 공식 조건 확인.</small><a href="https://www.tokyometro.jp/ticket/value/travel/index.html" target="_blank" rel="noopener">공식 권종·구매 조건 ↗</a></fieldset>`;}
// The bought ticket comes from the plan; the owner's own edits win, also after an account sync.
function loadPass(){
 const plan=state.data.metadata?.transportPlan?.pass;let saved=null;
 try{saved=JSON.parse(journeyStorage.getItem('routebook-pass-v2')||'null');}catch(_){}
 if(saved&&plan?.purchased&&(!Number.isFinite(saved.startAt)||saved.startAt===Date.parse('2027-01-17T08:25:00+09:00')))saved=null;
 const planned=plan?.purchased?{enabled:true,purchased:true,kind:plan.type||'physical',startAt:Date.parse(plan.firstUse)}:{enabled:false,kind:'physical',startAt:null,purchased:false};
 state.pass={...planned,...saved};state.passEnabled=!!state.pass.enabled;
}
function savePass(){try{journeyStorage.setItem('routebook-pass-v2',JSON.stringify(state.pass));}catch(_){}}
function bindPass(){for(const id of ['passToggle','passKind','passStart','passPurchased'])$('#'+id)?.addEventListener('change',()=>{state.pass.enabled=state.passEnabled=$('#passToggle').checked;state.pass.kind=$('#passKind').value;const value=$('#passStart').value;state.pass.startAt=value?Date.parse(value+':00+09:00'):null;state.pass.purchased=$('#passPurchased').checked;savePass();preserveDetails(()=>{renderHeader();renderStops();});renderMap(false);});}
function preserveDetails(render){
 const focusId=document.activeElement?.id,selector='#dayHeader details,#stopList details,#routeDetails details';
 const key=node=>[
  node.closest('[data-overview-timetable-day]')?.dataset.overviewTimetableDay,
  node.closest('[data-stop]')?.dataset.stop,
  node.closest('[data-expense-leg]')?.dataset.expenseLeg,
  node.closest('[data-departure-profile]')?.dataset.departureProfile,
  node.className
 ].join(':');
 const open=new Set([...$$(selector)].filter(node=>node.open).map(key));
 const scroll=$('#itineraryScroll').scrollTop,y=scrollY;
 render();
 for(const node of $$(selector))if(open.has(key(node)))node.open=true;
 $('#itineraryScroll').scrollTop=scroll;
 window.scrollTo({top:y,behavior:'instant'});
 if(focusId&&!document.activeElement?.id)document.getElementById(focusId)?.focus({preventScroll:true});
}
function fareDetails(f){if(!f)return '';return `<div class="fare-proof"><b>${f.purchase?'사용자가 입력한 결제액':f.confidence==='official-current'?'공식 현재 운임 · 여행 전 재확인':f.status==='exact'?'검색 확인 운임 · 여행 전 재확인':f.status==='selectedQuote'?'이전 선택 견적':f.status==='publishedTariff'?'현재 공시 요금':'변동·확인 필요'}</b>${f.icYen!=null&&f.currency==='JPY'&&f.status==='exact'?`<p>IC ${f.icYen.toLocaleString()}엔</p>`:''}<p>${esc(f.basis)}</p>${(f.breakdown||[]).map(g=>`<div>${esc(stationLabel(g.from||g.from_||g.fromJa))} → ${esc(stationLabel(g.to||g.toJa))} <strong>${(g.icYen??0).toLocaleString()}엔</strong></div>`).join('')}</div>`;}
function stationLabel(v){return window.TripPersonal?.station(v)||v;}function stopLabel(s){return s?.kind==='home'?'비공개 출발·도착지':window.TripPersonal?.stopName(s)||s.name;}function serviceLogo(p){return travelLogo(p,'leg')||operatorLogo(p);}
function travelHtml(leg){const t=leg.travel;return `${travelLogo(leg.parts[0],'popup')}<div class="popup-time">${icon(leg.parts[0].mode)} ${esc(t.operator)}</div><div class="popup-title">${esc(leg.from)} → ${esc(leg.to)}</div><div class="travel-clock"><span><small>출발</small><b>${esc(t.depart)}</b></span><span>→</span><span><small>도착</small><b>${esc(t.arrive)}</b></span></div><div class="travel-fare">${esc(leg.durationLabel)} · ${esc(fareText(leg.fare,leg))}</div>${fareDetails(leg.fare)}${window.FlightPlayback?.button(leg)||''}${window.FlightPlayback?.provenanceHtml(leg)||''}<p class="geometry-note">${esc((leg.parts.find(p=>p.mode==='ferry'&&p.geometryAccuracy!=='schematic')||leg.parts.find(p=>!p.suppressSymbol)||leg.parts[0]).geometrySource)}${t.geometryNotice?'<br>'+esc(t.geometryNotice):''}</p><p class="geometry-note">${esc(t.notice)}</p>${connectionBackupHtml(leg,t.scope==='local')}${movementPartsHtml(leg)}<div class="popup-links"><a href="${esc(t.source)}" target="_blank" rel="noopener">공식 안내 ↗</a>${t.operatorSource?`<a href="${esc(t.operatorSource)}" target="_blank" rel="noopener noreferrer">${t.scope==='local'?'당일 운항 정보':'배차 출처'} ↗</a>`:''}</div>`;}

function costText(s){const d=s.details;if(!d)return '';if(!Number.isFinite(d.costMin)||!Number.isFinite(d.costMax))return d.costLabel||'비용 미확인';return d.costLabel||(d.costMin===0&&d.costMax===0?'무료':d.costMin===d.costMax?`${d.costMin.toLocaleString()}엔`:`${d.costMin.toLocaleString()}~${d.costMax.toLocaleString()}엔`);}
function stayText(s){const matches=[...s.time.matchAll(/(\d{1,2}):(\d{2})/g)];if(s.kind!=='hotel'&&matches.length===2){const mins=(Number(matches[1][1])-Number(matches[0][1]))*60+Number(matches[1][2])-Number(matches[0][2]);if(mins>=0&&mins<720)return mins>=60?`${Math.floor(mins/60)}시간${mins%60?' '+mins%60+'분':''}`:`${mins}분`;}return s.details.stayLabel||s.details.typicalStayMin+'분';}
function placeFacts(s,compact=false){const d=s.details;if(!d)return '';const stay=stayText(s),stayLabel=compact&&stay==='현장 상황에 따라 조정'?'체류 현장 조정':'체류 '+stay,showCost=!compact||!['station','airport','port'].includes(s.kind);return `<div class="place-facts"><span>${compact?'':icon('calendar')}${esc(stayLabel)}</span>${showCost?`<span>${compact?'':icon('star')}${esc(costText(s))}</span>`:''}</div>`;}
function fukuokaPassHtml(){const legs=state.routeData.days['18-main']||[],ic=legs.filter(l=>l?.parts.some(p=>p.lineId==='West.FK'||p.lineId==='West.FN')).reduce((n,l)=>n+(l.fare?.min||0),0);return `<section class="reservation-info"><h3>공항역 첫 승차 전 · 1일권 비교</h3><p>공식 현재 성인640엔 · 공항·하코자키·나나쿠마선. 각 역 발매기에서 개찰 전에 구매. 발매기권은 구매 당일 첫차~막차, JR·니시테쓰 제외.</p><p>오늘 대상 IC합계${ic.toLocaleString()}엔 / 1일권640엔 / 절약${Math.max(0,ic-640).toLocaleString()}엔. 공항역에서 첫 승차 전 구매해야 공항→하카타도 포함됩니다.</p><a href="https://subway.city.fukuoka.lg.jp/fare/card/oneday.php" target="_blank" rel="noopener">공식1일권 ↗</a></section>`;}
function detailHtml(s,popup=false){if(s.kind==='home')return '<p>정확한 출발·도착지 주소는 화면에서 표시하지 않습니다.</p>';const d=s.details;if(!d)return '';const sources=(d.sources||[]).filter(u=>/^https?:\/\//.test(u)),things=(d.thingsToDo||[]).filter(t=>typeof t==='string'&&t.trim());return `<div class="place-detail-content"><div class="detail-section"><b>특징</b><p>${esc(d.feature||cleanDesc(s))}</p></div>${d.menu?`<div class="detail-section"><b>메뉴</b><p>${esc(d.menu)}</p></div>`:''}${things.length?`<div class="detail-section"><b>할 것</b><ul>${things.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>`:''}<div class="detail-section"><b>비용</b><p>${esc(costText(s))}<small class="cost-confidence">${esc(({ 'official-current':'공식 현재 요금 · 여행 전 재확인','historical-official':'과거 공식 자료',paid:'결제 확인',estimate:'예상 범위',unknown:'미확정','source-reference':'자료 참고 · 여행 전 재확인'})[d.costConfidence]||'자료 참고 · 여행 전 재확인')}</small>${d.costNote?` · ${esc(d.costNote)}`:''}</p></div>${d.hours?`<div class="detail-section"><b>영업시간·운영</b><p>${esc(d.hours)}</p></div>`:''}${d.soloNote?`<div class="detail-section"><b>1인 이용</b><p>${esc(d.soloNote)}</p></div>`:''}${s.timeConfidence==='target'?'<p class="timetable-warning">목표 회차 · 예약 확정 아님</p>':''}${s.reservationKey?ReservationUI.html(s.reservationKey,{popup,timing:s.reservationTiming}):''}${s.fukuokaPassInfo?fukuokaPassHtml():''}${d.reservationNote?`<div class="detail-section"><b>예약·방문 팁</b><p>${esc(d.reservationNote)}</p></div>`:''}${sources.length?`<div class="detail-source-links">${sources.slice(0,3).map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener">${u===d.floorMapUrl?'B1 판매 위치 지도':`공식·참고 안내 ${i+1}`} ↗</a>`).join('')}</div>`:''}</div>`;}
function legDirectionsUrl(leg){
 const first=leg.parts[0].coords[0],last=leg.parts.at(-1).coords.at(-1);
 const a=getStops().find(s=>s.uid===leg.fromUid)||{lat:first[0],lng:first[1]};
 const b=getStops().find(s=>s.uid===leg.toUid)||{lat:last[0],lng:last[1],modeFromPrevious:leg.parts[0].mode};
 return directionsUrl(a,b,TravelAssistantCore.googleMapsMode(leg)||undefined);
}
function railGoogleDirections(leg){
 if(!leg||leg.private||!leg.parts.some(p=>['rail','metro'].includes(p.mode))||leg.parts.some(p=>p.lineId==='Special.Direct'))return null;
 const day=state.data.days.find(d=>d.n===leg.dayNumber);
 if(day?.railOrders?.some(order=>order.leg===leg.legIndex))return null;
 const stops=day?.variants.find(v=>v.id===leg.variant)?.stops;
 const from=stops?.find(s=>s.uid===leg.fromUid),to=stops?.find(s=>s.uid===leg.toUid);
 if(!from||!to||[from,to].some(s=>s.kind==='home'||s.privateLocation||!Number.isFinite(s.lat)||!Number.isFinite(s.lng)))return null;
 return directionsUrl(from,{...to,modeFromPrevious:'rail'});
}
function railGoogleLink(leg){
 const url=railGoogleDirections(leg);
 return url?`<a class="leg-direction" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Google 지도 대중교통 길찾기 ↗</a>`:'';
}
const connectionChoices=new Map();
function connectionVisitTime(leg,stop){
 const depart=leg&&connectionChoices.get(leg.fromUid);
 const option=leg?.connectionBackup?.options?.find(item=>item.depart===depart);
 return option?.visitStart&&stop.end?option.visitStart+'~'+stop.end:stop.time;
}
function connectionTimeAttribute(leg,format){
 return leg?.connectionBackup?.options?.some(option=>option.visitStart)?
  ` data-connection-visit-${format}="${esc(leg.fromUid)}"`:'';
}
function connectionImpact(leg,depart){
 const backup=leg.connectionBackup,service=backup.options?.find(option=>option.depart===depart);
 if(!service)return '';
 const stops=state.data.days.find(day=>day.n===leg.dayNumber)?.variants.find(v=>v.id===leg.variant)?.stops||[];
 const checkpoints=backup.checkpoints.map(uid=>stops.find(stop=>stop.uid===uid)).filter(Boolean);
 const timing=service.arrive?'예정 도착 '+service.arrive:'예상 도착은 해당 편 발권 화면에서 확인';
 return `<p><strong>${esc(service.label)}</strong> · ${esc(timing)}</p><ul>${checkpoints.map(stop=>{
  if(service.visitStart&&stop.uid===leg.toUid)return `<li>${esc(stop.name)} ${esc(connectionVisitTime(leg,stop))} · 하차 후 방문 시각</li>`;
  if(!stop.start)return `<li>${esc(stop.name)} · ${esc(stop.time)}</li>`;
  const passed=service.arrive&&TripData.minutes(stop.start)<TripData.minutes(service.arrive);
  if(service.visitStart&&!passed)return `<li>${esc(stop.name)} ${esc(stop.time)} · 기존 일정 유지</li>`;
  return `<li>${esc(stop.name)} ${esc(stop.start)} 기준 · ${passed?'열차 도착 전이므로 다시 잡기':'시각 다시 확인'}</li>`;
 }).join('')}</ul>`;
}
function connectionBackupHtml(leg,showGuide=true){
 const backup=leg?.connectionBackup;
 if(!backup)return '';
 const selected=connectionChoices.get(leg.fromUid)||'';
 const guide=showGuide?`<p>${esc(backup.text)} <a href="${esc(backup.source)}" target="_blank" rel="noopener noreferrer">${esc(backup.sourceLabel||'운행 시간표')} ↗</a></p>`:'';
 return `<section class="connection-backup" data-connection-key="${esc(leg.fromUid)}">${guide}${backup.options?.length?
  `<label>대체편 고르기<select data-connection-choice aria-label="대체편 고르기"><option value="">기본 일정</option>${backup.options.map(({depart,label})=>`<option value="${esc(depart)}"${selected===depart?' selected':''}>${esc(label)}</option>`).join('')}</select></label><div data-connection-impact aria-live="polite">${connectionImpact(leg,selected)}</div>`:''
 }</section>`;
}
function legHtml(leg,part=null){if(leg.travel)return travelHtml(leg);const walk=part&&['walk','transfer'].includes(part.mode);const partFare=walk?'도보·환승 추가 0엔':fareText(leg.fare,leg);const paidParts=leg.parts.filter(p=>['rail','metro','bus','taxi'].includes(p.mode)),geometryPart=part||paidParts[0]||leg.parts[0];
 const fareQuote=FareCore.quote(leg.fare,leg,fareOptions());
 const fareLabel=(paidParts.length>1?'전체 ':'')+(fareQuote.passApplied?'패스 적용 요금':leg.fare?.currency==='JPY'&&leg.fare?.icYen!=null?'IC 요금':'요금');
 const backup=connectionBackupHtml(leg);
 const order=railOrderDetails(leg)+movementFareSummary(leg),departures=RailDepartures.html(leg.dayNumber||state.day,leg,part,{distanceLabel:part?'선 거리':'전체 거리',distance:distanceText(part?part.distanceM:leg.distanceM),fareLabel,fare:fareText(leg.fare,leg)},true);
 if(departures)return `${railGoogleLink(leg)}${order}${departures}${backup}${movementPartsHtml(leg)}<details class="compact-route-details"><summary>경로 출처·지도 설정</summary><p>${esc(leg.durationLabel)} · 전체 ${distanceText(leg.distanceM)}</p>${part?.throughService||leg.parts.some(p=>p.lineId==='Special.Direct')?'<p>직통 열차 · 환승 없이 계속 탑승</p>':''}<p class="geometry-note">${esc(TripData.geometry(geometryPart).label)} · ${esc(part?.geometrySource||leg.note)}</p><button type="button" class="outline-button" data-location-set="${leg.legIndex-1}" data-day="${leg.dayNumber}" data-variant="${esc(leg.variant)}">현재 이동 구간으로 설정</button><div class="popup-links"><button type="button" data-detail-itinerary>일정에서 보기</button><button type="button" data-detail-map>지도에서 보기</button>${(leg.fare.sources||[]).slice(0,1).map(u=>`<a href="${esc(u)}" target="_blank" rel="noopener">운임 안내 ↗</a>`).join('')}</div></details>`;
 return `${railGoogleLink(leg)}${order}${departures}${backup}<button type="button" class="outline-button" data-location-set="${leg.legIndex-1}" data-day="${leg.dayNumber}" data-variant="${esc(leg.variant)}">현재 이동 구간으로 설정</button><div class="popup-time"><span class="popup-line-badges">${part?railBadge(part):railLegBadges(leg)}</span>${esc(part?.line||leg.summary)}</div><div class="popup-title">${esc(stationLabel(part?part.from:leg.from))} → ${esc(stationLabel(part?part.to:leg.to))}</div><div class="route-metrics"><span><small>${part?'선택한 선 거리':'전체 구간 거리'}</small><b>${distanceText(part?part.distanceM:leg.distanceM)}</b></span><span><small>${walk?'선택한 선 요금':'환승 포함 구간 총운임'}</small><b>${esc(partFare)}</b></span></div><div class="popup-desc">전체 이동 ${esc(leg.durationLabel)} · 총 ${distanceText(leg.distanceM)}<br>${esc(leg.summary)}</div>${part&&walk&&leg.fare.max>0?`<p class="route-fare-note">철도 포함 전체 구간 운임: ${esc(fareText(leg.fare,leg))}</p>`:''}${fareDetails(leg.fare)}${busRouteDetails(leg)}<p class="route-fare-note">${state.passEnabled&&state.day<=11?' · 72시간권 '+(FareCore.passWindow(state.pass).simulation?'가상 비교 · ':'')+'구입비 2,000엔 별도':''}</p>${part?.throughService||leg.parts.some(p=>p.lineId==='Special.Direct')?'<p class="through-service-note">직통 운행 구간은 환승 없이 같은 열차로 이동합니다.</p>':''}${movementPartsHtml(leg)}<p class="geometry-note">${(part?railInfo(part)?.colorUnknown:leg.parts.some(p=>railInfo(p)?.colorUnknown))?'노선색 미확인 · ':''}${esc(TripData.geometry(geometryPart).label)} · ${esc(part?.geometrySource||leg.note)}</p><div class="popup-links"><a href="${legDirectionsUrl(leg)}" target="_blank" rel="noopener">출구·출발시각 길찾기 ↗</a>${(leg.fare.sources||[]).slice(0,1).map(u=>`<a href="${esc(u)}" target="_blank" rel="noopener">운임 안내 ↗</a>`).join('')}</div>`;}
function applyTokyoData(base,tokyo){
 const arrival=base.days[0],original=arrival.variants[0];
 const prefix=original.stops.slice(0,8).map((s,i)=>({...s,uid:`d1-main-${i}`,id:`d1-main-${i}`}));
 for(const patch of tokyo.arrival.prefixDetails){Object.assign(prefix[patch.index],patch);delete prefix[patch.index].index;}
 const variant={...original,...tokyo.arrival.variant,stops:[...prefix,...tokyo.arrival.variant.stops],schedule:[...prefix.map(s=>[s.time,s.name,s.description]),...tokyo.arrival.variant.schedule]};
 Object.assign(arrival,tokyo.arrival.day,{variants:[variant],schedule:variant.schedule,rows:variant.schedule});
 base.days.splice(1,10,...tokyo.days);Object.assign(base.food,tokyo.food);
 base.nightRows=[...tokyo.nightRows,...base.nightRows.filter(r=>Number(r[0].split('/')[1])>=19)];
 base.version=tokyo.version;base.tokyoUpdatedAt=tokyo.updatedAt;base.otherRegionsVersion='2026-10-23';return base;
}
function applyWestData(base,west){
 const patch=new Map(west.days.map(d=>[d.n,d]));base.days=base.days.map(d=>patch.get(d.n)||d);
 Object.assign(base.food,west.food);base.nightRows=[...base.nightRows.filter(r=>Number(r[0].split('/')[1])<19||Number(r[0].split('/')[1])>27),...west.nightRows];
 base.westUpdatedAt=west.updatedAt;base.version=west.version;return base;
}
let flightRouteReferences=null;
async function loadFlightRouteReferences(){try{return await TravelStore.readJson('flight-route-overrides.json?v='+TravelStore.VERSION,{timeout:6000});}catch(_){return null;}}
function applyFlightRouteReferences(routes,payload){
 const distance=window.FlightPlayback?.core?.distance;
 if(!routes?.days||!Array.isArray(payload?.flights)||typeof distance!=='function')return routes;
 const point=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=85&&Math.abs(p[1])<=180;
 const references=payload.flights.filter(r=>r&&typeof r.id==='string'&&typeof r.flightNumber==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.referenceDate||'')&&Array.isArray(r.airportReferenceCoordinates)&&r.airportReferenceCoordinates.length===2&&r.airportReferenceCoordinates.every(point)&&Array.isArray(r.coords)&&r.coords.length>=2&&r.coords.every(point)&&Number.isFinite(r.distanceM)&&r.distanceM>0&&typeof r.geometrySource==='string'&&typeof r.geometryNotice==='string'&&['screen-reference','recorded-reference'].includes(r.flightTrack?.status)&&r.flightTrack.flightNumber===r.flightNumber&&r.flightTrack.referenceDate===r.referenceDate&&typeof r.flightTrack.sourceUrl==='string'&&/^https:\/\//.test(r.flightTrack.sourceUrl)&&distance(r.coords[0],r.airportReferenceCoordinates[0])<=10000&&distance(r.coords.at(-1),r.airportReferenceCoordinates[1])<=10000);
 for(const legs of Object.values(routes.days)){
  if(!Array.isArray(legs))continue;
  for(const leg of legs){
   if(!Array.isArray(leg?.parts))continue;
   const notices=[];let changed=false;
   for(const part of leg.parts){
    if(part?.mode!=='flight'||!Array.isArray(part.coords)||!point(part.coords[0])||!point(part.coords.at(-1)))continue;
    const flightNumber=(part.line||leg.travel?.operator||'').match(/\b[A-Z][A-Z0-9]\d{1,4}\b/)?.[0];
    const matches=references.filter(r=>distance(part.coords[0],r.airportReferenceCoordinates[0])<=10000&&distance(part.coords.at(-1),r.airportReferenceCoordinates[1])<=10000&&(!flightNumber||r.flightNumber===flightNumber||r.flightTrack.referenceRole==='same-airport-pair'));
    if(matches.length!==1)continue;
    const reference=matches[0];
    part.coords=reference.coords.map(p=>[p[0],p[1]]);part.distanceM=reference.distanceM;
    part.source=reference.flightTrack.sourceUrl;part.geometrySource=reference.geometrySource;part.geometryAccuracy=reference.flightTrack.status;part.flightTrack={...reference.flightTrack};
    notices.push(reference.geometryNotice);changed=true;
   }
   if(changed){
    if(leg.parts.every(p=>Number.isFinite(p?.distanceM))){leg.distanceM=Math.round(leg.parts.reduce((total,p)=>total+p.distanceM,0));leg.distanceLabel=`참고 항로 약 ${Math.round(leg.distanceM/1000).toLocaleString()} km`;}
    if(leg.travel&&typeof leg.travel==='object')leg.travel.geometryNotice=[...new Set(notices)].join(' ');
   }
  }
 }
 return routes;
}
function selectLeg(i,{showGoogle=false}={}){
 setFocusedLeg(i);window.RouteLocation?.pauseFollow();hideRailHover();
 const leg=getLeg(i);if(!leg)return;
 if(window.CommandCore?.privateLeg(leg,state.data.days)){announce('비공개 출발·도착 구간은 지도 표시를 제한합니다.');return;}
 pausePlay();window.FlightPlayback?.pause();map.stop();
 const coords=leg.parts.flatMap(p=>p.coords);
 map.fitBounds(L.latLngBounds(coords),{padding:[50,80],maxZoom:16,animate:false});highlightDirection(leg);
 const middle=coords[Math.floor(coords.length/2)];
 L.popup(DetailView.options('route-info-popup',{routeLegIndex:i,routeDay:leg.dayNumber,routeVariant:leg.variant,interactionSource:'user'})).setLatLng(middle).setContent(legHtml(leg)).openOn(map);
 if(showGoogle)window.RouteNavigation?.showSelectedGoogleRoute();
}


const modesIn=stops=>[...new Set(stops.slice(1).map(s=>s.modeFromPrevious))];
const kindLabel=k=>({hotel:'숙소',sight:'관광',food:'식사',cafe:'카페',event:'공연',locker:'짐 보관',station:'역·환승',airport:'공항',port:'항구'}[k]||'방문');
function mapUrl(s){return window.TripPersonal?.placeMapUrl(s)||null;}
function directionsUrl(a,b,mode=['walk','transfer'].includes(b.modeFromPrevious)?'walking':b.modeFromPrevious==='taxi'?'driving':'transit'){
 const origin=TripPersonal.directionsPoint(a),destination=TripPersonal.directionsPoint(b);
 return origin&&destination?'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',origin,destination,travelmode:mode}):null;
}
function announce(t){const el=$('#toast');el.textContent=t;el.classList.add('visible');clearTimeout(announce.timer);announce.timer=setTimeout(()=>el.classList.remove('visible'),2500);}
function cleanDesc(s){if(s.kind==='home')return '비공개 출발·도착지 · 정확한 주소는 화면에 표시하지 않습니다.';return String(s.description??s.details?.feature??'').replace(/지도상 대표 지점\. 실제 출입구는 현장 안내를 확인한다\.?/g,'').replace(/지도점은 주소 기준점으로 실제 출입구와 다를 수 있다\.?/g,'').replace(/주소의 블록 대표 좌표이며 실제 매장 입구와 다를 수 있음\.?/g,'').trim();}

function showItineraryLeg(index){
 const card=window.TransitCard?.reveal(index);
 card?.classList.add('search-highlight');
 return card;
}
function renderDays(){
 const list=$('#dayList');
 list.innerHTML=state.data.days.map(day=>{
  const variant=day.variants.find(v=>v.id===JourneyState.chosen(day,state.selectedVariantByDay));
  const label=MapPlan.label(day,variant),active=day.n===state.day&&state.view==='daily',date=day.date.slice(3);
  return `<button class="day-item ${active?'active':''}" data-day="${day.n}" aria-label="1월 ${date}일 ${esc(label.city+' · '+label.places)}" ${active?'aria-current="date"':''}><div class="day-date">${date}<small>JAN · ${day.weekday}</small></div><div><div class="day-caption">${esc(label.city)}</div><div class="day-city">${esc(label.places)}</div></div></button>`;
 }).join('');
 for(const button of list.querySelectorAll('[data-day]'))button.addEventListener('click',()=>setDay(Number(button.dataset.day)));
 if(innerWidth<=740&&state.view==='daily'){const active=list.querySelector('.day-item.active');if(active){const a=active.getBoundingClientRect(),b=list.getBoundingClientRect();list.scrollLeft+=a.left-b.left-(b.width-a.width)/2;}}
}
function reservationWarningsHtml(v){return v.reservationWarnings?.length?`<section class="reservation-alert" role="status"><strong>예약 시각·연결 일정 확인 필요</strong><ul>${v.reservationWarnings.map(w=>`<li><b>${esc(w.name)}</b> · ${esc(w.message)}</li>`).join('')}</ul></section>`:'';}
function renderHeader(){
 $('.day-pagination').hidden=false;
 const d=getDay(),v=getVariant();
 $('#dailyView').classList.toggle('active',state.view==='daily');$('#overviewView').classList.toggle('active',state.view==='overview');
 $('#nightBtn').setAttribute('aria-pressed',state.night);$('#nightBtn').disabled=state.view==='overview';$('#nightSetting').disabled=state.view==='overview';$('#nightSetting').setAttribute('aria-pressed',String(state.night));$('#dailyView').setAttribute('aria-pressed',String(state.view==='daily'));$('#overviewView').setAttribute('aria-pressed',String(state.view==='overview'));
 $('#mapTitle').innerHTML=`<div class="map-kicker">${esc(d.date)} ${d.weekday} · ${esc(MapPlan.label(d,v).city)}</div>`;
 const railTotal=FareCore.totalLabel(dailyRailCost(state.day,v.id,false));
 $('#dayHeader').innerHTML=`<div class="detail-date-row"><span class="detail-date">2027.${d.date.replace('/','.')} · ${d.weekday}요일</span><span class="detail-badge">DAY ${String(d.n).padStart(2,'0')}</span></div><h2>${esc(v.title||d.shortTitle)}</h2>${d.variants.length>1?`<div class="variant-tabs" role="group" aria-label="${esc(d.date)} 일정 선택">${d.variants.map(a=>`<button data-variant="${a.id}" class="${state.variant===a.id?'active':''}" aria-pressed="${state.variant===a.id}">${esc(a.label||a.title||a.id)}</button>`).join('')}</div>`:''}<div class="day-glance"><div><small>일본 내 철도 총액</small><strong>${esc(railTotal)}</strong></div>${dailyDistanceCard(d.n,v.id)}</div><details class="day-tools"><summary>철도 요금 계산·노선 보기</summary>${dailyRailFareHtml(railTotal)}</details>`;

 $$('#dayHeader [data-variant]').forEach(b=>b.addEventListener('click',()=>setVariant(b.dataset.variant)));
 if(d.publicHoliday){const notice=document.createElement('p');notice.className='day-public-holiday';notice.innerHTML=`<a href="${esc(d.publicHoliday.source)}" target="_blank" rel="noopener noreferrer">${esc(d.publicHoliday.name)} ↗</a> · ${esc(d.publicHoliday.timetable)}`;$('#dayHeader .day-glance').before(notice);}
 if(d.breakfast){const breakfast=document.createElement('p');breakfast.className='day-breakfast';breakfast.textContent=[d.breakfast,d.breakfastNote].filter(Boolean).join(' · ');$('#dayHeader .day-glance').before(breakfast);}
 const transportPlan=state.data.metadata?.transportPlan?.pasmo,icDay=transportPlan?.days?.find(p=>p.day===d.n);
 if(icDay){const p=document.createElement('p');p.className='day-breakfast';p.textContent='PASMO 계획 '+icDay.amount.toLocaleString()+'엔 · '+icDay.note;$('#dayHeader .day-glance').after(p);}
 bindPass();
 $('#dayCounter').textContent=`${String(d.n).padStart(2,'0')} / ${state.data.days.length}`;$('#prevDay').disabled=!state.data.days.some(day=>day.n<d.n);$('#nextDay').disabled=!state.data.days.some(day=>day.n>d.n);
 $('#dayNote').innerHTML=(d.important?`<div class="day-note ${d.event?'fixed-event':''}"><strong>${icon(d.event?'star':'info')} ${d.event?'1월 23일 고정 행사':'오늘 기억할 것'}</strong>${esc(d.important)}</div>`:'')+reservationWarningsHtml(v);
 window.DayWeather?.render(d,state.data.days);
 window.DayHelp?.render(d,state.routeData?.days?.[d.n+'-'+v.id]);
 window.TripNow?.render(d);
}

function routeServiceNames(leg){
 return movementPartGroups(leg.parts).filter(([part])=>!isPedestrianPart(part)).map(group=>movementServiceName(leg,group));
}
const itineraryColumns='<div class="itinerary-columns" aria-hidden="true"><span>시간</span><span>일정</span></div>';
function itineraryClock(value){
 const clock=/^(\d{1,2}:\d{2})(\s*[~–-]\s*(?:\d{1,2}:\d{2}|공연 종료|종료 시각 미확정))$/.exec(value);
 return clock?`<span>${esc(clock[1])}</span><span class="stop-time-end">${esc(clock[2])}</span>`:esc(value);
}
function itineraryTransport(s,prev,route,i){
 let leg='',card=false;
 const privateEndpoints=prev&&[prev,s].some(stop=>stop.kind==='home'||stop.privateLocation);
 if(privateEndpoints||window.CommandCore?.privateLeg(route,state.data.days)){
  leg='<div class="leg-row">비공개 출발·도착 구간 · 경로 표시 제한</div>';
 }else if(route&&!(route.distanceM<20&&route.fare.min===0)){
  card=true;leg=TransitCard.html(route,i,{walkUrl:prev&&directionsUrl(prev,s,'walking')});
 }else if(!route&&prev){
  const m=MODE[s.modeFromPrevious]||MODE.walk;
  const isTravel=['flight','ferry'].includes(s.modeFromPrevious);
  leg=`<div class="leg-row">${icon(m.icon)}<div class="leg-content"><span class="leg-mode">${m.label}</span>${esc(s.transportFromPrevious&&s.transportFromPrevious!==m.label?s.transportFromPrevious:'')}</div><a class="leg-direction" target="_blank" rel="noopener" href="${isTravel?mapUrl(s):directionsUrl(prev,s)}" aria-label="${esc(stopLabel(prev))}에서 ${esc(stopLabel(s))} ${isTravel?'도착 장소':'길찾기'}">${isTravel?'도착지':'길찾기'} ${icon('arrowUpRight')}</a></div>`;
 }
 return leg?`<div class="itinerary-leg-row${card?' has-transit-card':''}" data-expense-leg="${i}"><span class="itinerary-leg-label">이동</span>${leg}${window.TripNow?.exitHtml(route)||''}${connectionBackupHtml(route)}</div>`:'';
}
function renderStops(){
 const d=getDay(),v=getVariant(),stops=v.stops;let previousPeriod='';
 if(!stops.length){
  $('#stopList').innerHTML='<p class="day-note">이날은 비워뒀어요.</p>';
  $('#routeDetails').replaceChildren();
  return;
 }
 $('#stopList').innerHTML=itineraryColumns+stops.map((s,i)=>{
  const f=state.data.food[s.foodKey];const hour=Number(s.time.match(/^(\d{1,2}):/)?.[1]);const period=Number.isFinite(hour)?hour<12?'오전':hour<18?'오후':'저녁':'';const section=period&&period!==previousPeriod?`<div class="timeline-period">${period}</div>`:'';if(period)previousPeriod=period;
  const route=getLeg(i),prev=stops[i-1],gap=prev&&s.start&&prev.end?TripData.minutes(s.start)-TripData.minutes(prev.end):0,plannedTravel=route?.durationMinutes??0;
  const buffer=gap-plannedTravel>=60?`<div class="schedule-buffer">${gap}분 간격 · 이동 및 ${['airport','port','station'].includes(s.kind)?'수속·승차 여유':'자유시간·주변 산책·대기·지연 흡수'} (새 방문지 추가 없음)</div>`:'';
  const transport=itineraryTransport(s,prev,route,i),time=connectionVisitTime(route,s);
  return section+buffer+transport+`<div class="stop-row" id="stop-${i}" data-itinerary-stop="${i}">
   <div class="stop-card ${i===state.selected?'active':''} ${state.night&&isNight(s)?'night-focus':''}" data-stop="${i}" tabindex="0" role="button" aria-label="${i+1}. ${esc(time)} ${esc(stopLabel(s))} 지도에서 보기" aria-pressed="${i===state.selected}">
    <div class="stop-time"${connectionTimeAttribute(route,'clock')}>${itineraryClock(time)}</div>
    <div class="stop-content">
     <div class="stop-name">${esc(stopLabel(s))}</div>
     ${s.reservationTiming?.applied||isNight(s)?`<div class="stop-status">${s.reservationTiming?.applied?'<span class="reservation-time-pill">사용자 확인 시각</span>':''}${isNight(s)?'<span class="night-pill">노을·야경</span>':''}</div>`:''}
     <div class="stop-desc">${esc(cleanDesc(s))}</div>${s.kind!=='hotel'?placeFacts({...s,time},true):''}
     <div class="stop-links">${mapUrl(s)?`<a href="${mapUrl(s)}" target="_blank" rel="noopener noreferrer" class="place-map">장소 보기 ${icon('arrowUpRight')}</a>`:''}${eventTicketLink(s)}${f?`<a href="${esc(f.url)}" target="_blank" rel="noopener">매장 안내 ${icon('arrowUpRight')}</a>`:''}</div>
     ${d.n===1&&['donkiShinjukuSoutheast','megaDonkiShibuya'].includes(s.planKey)?'<button type="button" class="shopping-memo-open" data-shopping-memo-open aria-haspopup="dialog" aria-controls="shoppingMemo">쇼핑 메모장</button>':''}
     ${s.kind==='food'?ReservationPhotos.button(s):''}
    </div>
   </div>
  </div>`;
 }).join('');
 $$('#stopList [data-stop]').forEach(el=>{el.addEventListener('click',e=>{if(e.target.closest('a,button,details'))return;selectStop(Number(el.dataset.stop),true,false);});el.addEventListener('keydown',e=>{if(e.target.closest('a,button,details'))return;if(e.key==='Enter'||e.key===' '){e.preventDefault();selectStop(Number(el.dataset.stop),true,false);}});});
 $$('#stopList [data-leg]').forEach(b=>b.addEventListener('click',()=>selectLeg(Number(b.dataset.leg),{showGoogle:true})));
 const schedule=stops.map((stop,i)=>{
  const leg=getLeg(i),time=connectionVisitTime(leg,stop);
  return `<div class="schedule-row"><b${connectionTimeAttribute(leg,'time')}>${esc(time)}</b><div><strong>${esc(stopLabel(stop))}</strong><br>${esc(cleanDesc(stop))}</div></div>`;
 }).join('');
 $('#routeDetails').innerHTML=`<details><summary>이동 메모·시간표 전체</summary><h3>${icon('rail')} 오늘의 이동 메모</h3>${(v.routes||d.routes).map(s=>`<p>${esc(s)}</p>`).join('')}<p>${esc(v.note||d.note)}</p><details class="full-schedule"><summary>시간표 전체 보기</summary>${schedule}</details></details>`;
}

function initMap(){
 map=L.map('map',{zoomControl:false,scrollWheelZoom:true,zoomSnap:.25,center:[35.7,139.8],zoom:10,minZoom:3,maxZoom:19,preferCanvas:false});
 map.attributionControl.addAttribution('<a href="https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html" target="_blank" rel="noopener">MLIT N02-25 (가공)</a>');
 map.attributionControl.addAttribution('경로: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">지도 수정</a>');
 L.control.zoom({position:'topright'}).addTo(map);L.control.scale({imperial:false,position:'bottomright',maxWidth:90}).addTo(map);
 showGoogleCredit=window.GoogleTiles?.attach(map);setTiles('gsi');map.createPane('liveDelay').style.cssText='z-index:660;pointer-events:none';routeLayer=L.layerGroup().addTo(map);map.on('zoomend',updateArrowAngles);initRailHover();RailDepartures.attach(map);window.ItineraryDrawer?.attach(map);DetailView.attach(map);window.addEventListener('resize',()=>map.invalidateSize());
 map.on('moveend zoomend',()=>{if(state.view!=='overview'||overviewRendering||DetailView.isOpen()||window.FlightPlayback?.isActive())return;cancelAnimationFrame(overviewMoveFrame);overviewMoveFrame=requestAnimationFrame(()=>{if(state.view==='overview'&&!DetailView.isOpen())renderOverviewMap(false);});});
 window.addEventListener('offline',()=>setTiles('offline',{temporary:true}));window.addEventListener('online',()=>setTiles(state.view==='overview'||isIntercityDay()||state.day>=21?'world':'gsi',{force:true}));
}
let showGoogleCredit=null;
function mapTileDefinition(provider){
 if(provider==='google')return GoogleTiles.definition();
 const defs={gsi:{url:`https://cyberjapandata.gsi.go.jp/xyz/${document.body.dataset.mapStyle==='detailed'?'std':'pale'}/{z}/{x}/{y}.png`,options:{minNativeZoom:5,maxNativeZoom:18,attribution:'出典: <a href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a>'}},world:{url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',options:{maxNativeZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}},topo:{url:'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',options:{maxNativeZoom:17,subdomains:'abc',attribution:'© OpenStreetMap · SRTM · OpenTopoMap (CC-BY-SA)'}}};
 return defs[provider]||defs.world;
}
function setTiles(provider,{temporary=false,force=false}={}){
 const regional=provider==='google'?(state.day>=21?'world':'gsi'):provider;
 if(!temporary&&tilePreference!=='auto')provider=tilePreference;
 if(provider==='google'&&navigator.onLine&&!window.GoogleTiles?.ready()){window.GoogleTiles?.ensure().then(()=>{if(tilePreference==='google'&&!window.FlightPlayback?.isActive())setTiles('google',{force:true});},error=>{if(GoogleTiles.hasKey())announce(error.message);});provider=regional==='offline'?'gsi':regional;}
 const previousProvider=tileProvider;
 if(!navigator.onLine||provider==='offline'){tileProvider='offline';document.body.dataset.tileProvider='offline';showGoogleCredit?.(false);if(tiles){map.removeLayer(tiles);tiles=null;}OfflineMap.show(map);$('#tileError').classList.add('hidden');if(previousProvider!==tileProvider)window.dispatchEvent(new Event('routebook:map-provider'));return;}
 OfflineMap.hide();
 if(tileProvider===provider&&tiles&&!force)return;tileProvider=provider;
 if(tiles)map.removeLayer(tiles);
 document.body.dataset.tileProvider=provider;showGoogleCredit?.(provider==='google');
 const def=mapTileDefinition(provider);let errors=0,switched=false;
 tiles=L.tileLayer(def.url,{maxZoom:19,...def.options}).addTo(map);
 tiles.on('tileload',()=>{if(!failedTileProviders.size)$('#tileError').classList.add('hidden');});
 tiles.on('tileerror',()=>{if(++errors<3||switched)return;switched=true;if(provider==='google')GoogleTiles.reset();failedTileProviders.add(provider);$('#tileError').classList.remove('hidden');const next=['world','topo','gsi'].find(p=>p!==provider&&!failedTileProviders.has(p)&&(p!=='gsi'||(map.getCenter().lat>24&&map.getCenter().lng>122)));if(next){setTiles(next,{temporary:true});$('#tileError').firstChild.textContent='배경 요청 실패 · 다른 제공자로 전환했어요. 장소·일정은 계속 사용할 수 있어요. ';}else{setTiles('offline',{temporary:true});announce('연결이 불안정해 내장 간략 지도로 전환했어요.');}});
 if(previousProvider!==tileProvider)window.dispatchEvent(new Event('routebook:map-provider'));
}
function eventTicketLink(stop){const ticket=stop.eventBooking,url=ticket?.myTicketsUrl||ticket?.ticketUrl;return /^https:\/\//.test(url||'')?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">LivePocket ${ticket.myTicketsUrl?'마이티켓':'예매'} ${icon('arrowUpRight')}</a>`:'';}
function popupHtml(s,i){if(s.kind==='home')return '<div class="popup-title">비공개 출발·도착지</div><p>정확한 주소·위치의 화면 표시와 외부 길찾기 전송을 제한합니다.</p>';const f=state.data.food[s.foodKey],time=connectionVisitTime(getLeg(i),s);return `<div class="popup-time">${i+1}. ${esc(time)} · ${kindLabel(s.kind)}</div><div class="popup-title">${esc(stopLabel(s))}</div>${placeFacts({...s,time})}<div class="popup-address">${esc(s.address||s.area)}</div>${s.details?detailHtml(s,true):`<div class="popup-desc">${esc(cleanDesc(s))}</div>`}<div class="popup-links"><a href="${mapUrl(s)}" target="_blank" rel="noopener noreferrer">장소 보기 ↗</a>${eventTicketLink(s)}${f?`<a href="${esc(f.url)}" target="_blank" rel="noopener">매장 안내 ↗</a>`:''}</div>`;}

function pathPoints(a,b){
 // These lines communicate visit order; they are intentionally not a navigation trace.
 if(!['flight','ferry'].includes(b.modeFromPrevious))return [[a.lat,a.lng],[b.lat,b.lng]];
 const points=[];for(let j=0;j<=20;j++){const t=j/20;points.push([a.lat+(b.lat-a.lat)*t+.11*Math.sin(Math.PI*t),a.lng+(b.lng-a.lng)*t]);}return points;
}
function arrowFor(points,color){
 let mid=Math.floor((points.length-1)/2),a,b,pos;
 if(points.length===2){a=points[0];b=points[1];pos=[a[0]+(b[0]-a[0])*.57,a[1]+(b[1]-a[1])*.57];}else{a=points[mid];b=points[mid+1];pos=b;}
 const marker=L.marker(pos,{interactive:false,keyboard:false,zIndexOffset:-500,icon:L.divIcon({className:'route-arrow-icon',html:`<svg viewBox="0 0 18 18" aria-hidden="true"><path d="m5 4 7 5-7 5" fill="none" stroke="${color}" stroke-width="3.3" stroke-linejoin="round" stroke-linecap="round"/></svg>`,iconSize:[18,18],iconAnchor:[9,9]})}).addTo(routeLayer);arrows.push({marker,a,b});
}
function updateArrowAngles(){if(!map)return;arrows.forEach(x=>{const a=map.latLngToLayerPoint(x.a),b=map.latLngToLayerPoint(x.b),el=x.marker.getElement();if(el){const svg=el.querySelector('svg');svg.style.transform=`rotate(${Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI}deg)`;svg.style.opacity=map.distance(x.a,x.b)<20?'0':'1';}});}
function highlightDirection(leg){if(window.CommandCore?.privateLeg(leg,state.data.days))leg=null;for(const a of arrows)routeLayer.removeLayer(a.marker);arrows=[];if(!leg)return;const part=railMapDrawParts(leg).filter(p=>hasRouteLine(p)&&p.geometryAccuracy!=='schematic'&&!isReferenceConnection(p)).sort((a,b)=>b.distanceM-a.distanceM)[0];if(part?.coords?.length>1){arrowFor(part.coords,routeLineStyles(part).line.color);updateArrowAngles();}}
function isIntercityDay(){return (state.routeData?.days?.[state.day+'-'+state.variant]||[]).some(leg=>leg?.travel?.scope!=='local'&&leg?.parts.some(part=>['flight','ferry'].includes(part.mode)));}
function renderMap(fit=true){
 if(window.FlightPlayback?.isActive())stopPlay();
 window.RouteLocation?.refresh();
 hideRailHover();railSymbolKeys.clear();railSymbolGroups.clear();map.closePopup();
 setTiles(state.view==='overview'||isIntercityDay()||state.day>=21||window.RouteLocation?.isInteractive?.()?'world':'gsi');
 routeLayer.clearLayers();routeVisuals=[];overviewPlaceGroups=[];markers=[];arrows=[];legLines=[];stopGroups=[];
 if(state.view==='overview'){renderOverviewMap(fit);return;}
 const stops=getStops();
 for(let i=1;i<stops.length;i++){
  const a=stops[i-1],b=stops[i],m=MODE[b.modeFromPrevious]||MODE.walk;
  const detailed=getLeg(i);
  if(detailed){
   legLines.push(...drawMapMovement(detailed,{index:i}));
   if(window.LiveDelay&&!window.CommandCore?.privateLeg(detailed,state.data.days))for(const tag of LiveDelay.mapTags(TransitCard.model(detailed).rides))routeVisual(L.marker(tag.at,{pane:'liveDelay',interactive:false,keyboard:false,zIndexOffset:300,icon:L.divIcon({className:'map-live-icon',html:tag.html,iconSize:[0,0]})}).on('add',LiveDelay.paintMap).addTo(routeLayer),detailed,i,'metro');
   continue;
  }
  if(map.distance([a.lat,a.lng],[b.lat,b.lng])<15)continue;
  const points=pathPoints(a,b),style={color:m.color,weight:3.1,opacity:state.night?.45:.88,lineCap:'round',lineJoin:'round',dashArray:null};
  routeVisual(L.polyline(points,{color:'#172532',weight:6.7,opacity:.9,interactive:false}).addTo(routeLayer),null,i,b.modeFromPrevious);
  const line=routeVisual(L.polyline(points,style).addTo(routeLayer),null,i,b.modeFromPrevious);line.bindPopup(`<div class="popup-time">${m.label} · ${i} → ${i+1}</div><div class="popup-title">${esc(a.name)} → ${esc(b.name)}</div><div class="popup-desc">${esc(b.transportFromPrevious)}</div>${['flight','ferry'].includes(b.modeFromPrevious)?'':`<div class="popup-links"><a href="${directionsUrl(a,b)}" target="_blank" rel="noopener">실제 경로 길찾기 ↗</a></div>`}`);legLines.push({line,index:i,color:m.color});
 }
 stops.forEach((s,i)=>{const c=s.activityCourse;if(!c||!(c.coords?.length>1))return;routeVisual(L.polyline(c.coords,{color:'#172532',weight:6.4,opacity:.85,interactive:false}).addTo(routeLayer),null,i,'kart');const line=routeVisual(L.polyline(c.coords,{color:'#ff5a3c',weight:3.4,opacity:state.night?.5:.92,lineCap:'round',lineJoin:'round',className:'activity-course-line'}).addTo(routeLayer),null,i,'kart');line.bindPopup(`<div class="popup-time">${esc(c.label||'코스')} · 약 ${Math.round((c.distanceM||0)/100)/10}km</div><div class="popup-title">${esc(s.name)}</div><div class="popup-desc">${esc(c.note||'')}</div>`);});
 const groups=new Map();stops.forEach((s,i)=>{if(s.kind==='home'||!Number.isFinite(s.lat)||!Number.isFinite(s.lng))return;const key=s.lat.toFixed(5)+','+s.lng.toFixed(5);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);});
 groups.forEach(indices=>{
  const i=indices[0],s=stops[i];if(s.kind==='home')return;const marker=L.marker([s.lat,s.lng],{icon:markerIcon(indices),keyboard:true,alt:indices.map(i=>`${i+1}. ${stopLabel(stops[i])}`).join(' / '),title:stopLabel(s),zIndexOffset:s.kind==='station'?0:100}).addTo(routeLayer);
  marker.bindTooltip(`${indices.map(i=>i+1).join('·')} · ${esc(stopLabel(s))}`,{direction:'top',offset:[0,-25],className:'stop-tooltip'});
  marker.on('click',()=>{let idx=indices[0];if(indices.includes(state.selected))idx=indices[(indices.indexOf(state.selected)+1)%indices.length];selectStop(idx,false,false,{source:'user'});marker.bindPopup(popupHtml(stops[idx],idx),DetailView.options('place-info-popup',{routeStopIndex:idx})).openPopup();});
  indices.forEach(idx=>markers[idx]=marker);stopGroups.push({indices,marker});
 });
 $('.map-legend').classList.toggle('line-colors-active',hasDetailedRoutes());$('.map-legend>span:nth-child(2)').innerHTML=hasDetailedRoutes()?'<i class="legend-line rail"></i>철도: 노선색·기호':'<i class="legend-line rail"></i>전철·버스';
 const flightLegs=(state.routeData?.days?.[`${state.day}-${getVariant().id}`]||[]).filter(l=>l?.parts.some(p=>p.mode==='flight'));
 $('.route-caution').textContent=hasDetailedRoutes()?'선·기호를 누르면 이동 상세가 열려요. 흐린 선은 실제 선형이 확인되지 않은 개략 연결입니다.'+(flightLegs.length?' 항공: '+[...new Set(flightLegs.map(l=>window.FlightPlayback?.geometryLabel(l)||'개략 항로'))].join(' · ')+'. 재생 화면에서 따라갈 수 있어요.':''):'이 지역은 기존 방문 순서 표시입니다. 실제 경로는 구간별 길찾기를 확인하세요.';
 applyRouteFocus();if(fit){if(!stops.length)fitRoute();else if(routeAll)fitRoute((isIntercityDay()||[16,18].includes(state.day))&&hasDetailedRoutes());else fitFocusedLeg();}requestAnimationFrame(updateArrowAngles);
}
function markerIcon(indices){const stops=getStops(),first=stops[indices[0]],active=indices.includes(state.selected),night=state.night&&indices.some(i=>isNight(stops[i]));return L.divIcon({className:'route-marker',html:`<div class="pin-number ${first.kind} ${active?'active':''} ${night?'night':''}"><span>${indices[0]+1}</span>${indices.length>1?'<small class="repeat-place" title="같은 장소 재방문">↻</small>':''}</div>`,iconSize:[44,44],iconAnchor:[22,38]});}
function fitRoute(focus=false){
 map.stop();
 if(focus&&state.view==='overview'){const day=state.data.days.find(d=>d.n===(overviewContext?.day.n||overviewFocus||state.day)),variant=MapPlan.variant(day,state.selectedVariantByDay),local=variant.stops.filter(s=>['sight','cafe','food'].includes(s.kind));if(local.length){map.fitBounds(L.latLngBounds(local.map(s=>[s.lat,s.lng])),{padding:[55,70],maxZoom:14,animate:false});return;}}
 const stops=state.view==='overview'?overviewStops():getStops().filter(s=>s.kind!=='home');let coords=stops.map(s=>[s.lat,s.lng]);
 if(state.view==='overview')coords.push(...overviewLegs().filter(l=>!window.CommandCore?.privateLeg(l,state.data.days)).flatMap(l=>l.parts.flatMap(p=>p.coords)));
 if(!focus&&state.view==='daily'&&hasDetailedRoutes())coords.push(...(state.routeData.days[`${state.day}-${getVariant().id}`]||[]).filter(l=>l&&!window.CommandCore?.privateLeg(l,state.data.days)).flatMap(l=>l.parts.flatMap(p=>p.coords)));
 if(focus&&state.view==='daily'){
  let local=stops.filter(s=>['sight','food','cafe'].includes(s.kind));
  // Long-distance day trips should be explorable without the departure-city anchor.
  if(local.length>=2){let best=[];for(const a of local){const near=local.filter(b=>map.distance([a.lat,a.lng],[b.lat,b.lng])<22000);if(near.length>best.length)best=near;}if(best.length>=2)local=best;coords=local.map(s=>[s.lat,s.lng]);}
 }
 if(!coords.length&&state.view==='daily'&&Array.isArray(getDay().mapCenter))map.setView(getDay().mapCenter,14,{animate:false});
 if(coords.length)map.fitBounds(L.latLngBounds(coords),{paddingTopLeft:[window.innerWidth<=740?25:42,window.innerWidth<=740?155:175],paddingBottomRight:[window.innerWidth<=740?25:42,window.innerWidth<=740?110:133],maxZoom:15,animate:false});updateArrowAngles();
}
function selectStop(index,fly=true,scroll=false,options={}){
 if(state.view!=='daily')return;if(options.source!=='auto'){pausePlay();window.FlightPlayback?.pause();}window.RouteLocation?.pauseFollow();const stops=getStops();if(index<0||index>=stops.length)return;if(stops[index].kind==='home'){announce('비공개 출발·도착지의 지도 표시는 제한합니다.');return;}state.selected=index;
 $$('.stop-card').forEach(el=>{const active=Number(el.dataset.stop)===index;el.classList.toggle('active',active);el.setAttribute('aria-pressed',active);});
 stopGroups.forEach(g=>{g.marker.setIcon(markerIcon(g.indices));g.marker.setZIndexOffset(g.indices.includes(index)?1000:100);});
 legLines.forEach(({line,index:i,color})=>line.setStyle({color,weight:i===index?6:4.5,opacity:state.night?(i===index?.95:.4):(i===index?1:.75)}));
 setFocusedLeg(Math.max(1,index));const s=stops[index];if(fly){const z=['airport','port'].includes(s.kind)?12:15;map.stop();map.setView([s.lat,s.lng],Math.max(map.getZoom(),z),{animate:false});if(options.source!=='auto'||!RouteUI.mobile())markers[index]?.bindPopup(popupHtml(s,index),DetailView.options('place-info-popup',{routeStopIndex:index,interactionSource:options.source||'user'})).openPopup();}
 if(scroll){const el=$(`#stop-${index}`),scroller=$('#itineraryScroll');if(window.innerWidth>1024&&el){scroller.scrollTo({top:Math.max(0,scroller.scrollTop+el.getBoundingClientRect().top-scroller.getBoundingClientRect().top-35),behavior:'smooth'});}else if(window.innerWidth<=1024&&el){el.scrollIntoView({behavior:'smooth',block:'center'});}}
 renderPlayback();
 if(options.history!==false)updateUrl('replace');
}
function renderPlayback(){
 const overview=state.view==='overview',running=!!state.playing&&!state.playing.paused;document.body.classList.toggle('route-playing',!!state.playing);
 $('#previousStop').hidden=overview;$('#nextStop').hidden=overview;
 $('#previousStop').disabled=!overview&&state.selected<=0;$('#nextStop').disabled=!overview&&state.selected>=getStops().length-1;
 $('#playBtn').innerHTML=icon(running?'pause':'play')+'<span>'+(overview?'1일차부터 보기':running?'일시정지':state.playing?.paused?'계속 재생':'동선 따라가기')+'</span>';
 $('#playBtn').disabled=!overview&&!getStops().length;
 $('#playBtn').setAttribute('aria-pressed',String(running));window.dispatchEvent(new CustomEvent('routebook:playback',{detail:{active:!!state.playing,running}}));
 $('#routePlaybackStatus').textContent=!overview&&state.selected>=0?`${state.selected+1} / ${getStops().length} · ${getStops()[state.selected].name}`:'';
}
function pausePlay(){const run=state.playing;if(run&&!run.paused){run.paused=true;clearTimeout(run.timer);run.timer=null;renderPlayback();}}
function stopPlay(options={}){const run=state.playing;state.playing=null;if(run)clearTimeout(run.timer||run);if(!options.keepFlight)window.FlightPlayback?.stop({notify:false});if(state.data)renderPlayback();}
function startPlay(){
 if(state.playing?.paused){const run=state.playing;run.paused=false;DetailView.close();if(window.FlightPlayback?.isActive())window.FlightPlayback.resume();else run.tick();renderPlayback();return;}
 window.FlightPlayback?.stop({notify:false});DetailView.close();
 const run={timer:null,paused:false,nextIndex:state.selected===getStops().length-1?0:state.selected+1};state.playing=run;
 run.tick=()=>{
  if(state.playing!==run||run.paused)return;const n=run.nextIndex;
  if(n>=getStops().length){stopPlay();announce('오늘의 동선을 모두 둘러봤어요.');return;}
  run.nextIndex=n+1;const leg=getLeg(n);
  if(leg&&window.FlightPlayback?.canPlay(leg)){
   selectStop(n,false,false,{source:'auto'});
   const started=window.FlightPlayback.play(leg,{onComplete:()=>{if(state.playing===run&&!run.paused)run.timer=setTimeout(run.tick,800);},onCancel:()=>{if(state.playing===run)stopPlay({keepFlight:true});}});
   if(started)return;
  }
  selectStop(n,true,false,{source:'auto'});run.timer=setTimeout(run.tick,3300);
 };run.tick();renderPlayback();
}
function selectedPlaceId(){const i=state.selected;return i>=0?JourneyState.placeId(getDay(),getVariant(),getStops()[i],i):null;}
function screenSnapshot(){return {routebook:2,day:state.day,variant:state.variant,view:state.view,routeAll,placeId:state.view==='daily'?selectedPlaceId():null,night:state.night,passEnabled:state.passEnabled,itineraryOpen:!!window.ItineraryDrawer?.isOpen(),scroll:{itinerary:$('#itineraryScroll').scrollTop,days:$('#dayList').scrollTop,x:window.scrollX,y:window.scrollY}};}
function updateUrl(mode='replace'){
 const snapshot=screenSnapshot(),url=JourneyState.url(location.href,snapshot,state.data.days);
 if(mode==='push'&&url!==location.href)history.pushState(snapshot,'',url);else history.replaceState(snapshot,'',url);
 window.dispatchEvent(new CustomEvent('routebook:state'));
}
function navigateScreen(target,options={}){
 if(!state.data)return;
 const generation=++screenGeneration,previous=screenSnapshot();
 if(options.history!=='none')history.replaceState(previous,'',JourneyState.url(location.href,previous,state.data.days));
 const requested=state.data.days.find(d=>d.n===Number(target.day))||getDay();
 const moved=target.view!=='overview'&&target.placeId&&state.data.days.find(day=>day.variants.some(v=>v.stops.some(s=>s.uid===target.placeId)));
 const d=moved||requested;
 if(options.snapshot&&Object.hasOwn(options.snapshot,'itineraryOpen')){if(options.snapshot.itineraryOpen)window.ItineraryDrawer?.open({focus:false});else window.ItineraryDrawer?.close({restore:false});}
 const variant=Object.hasOwn(target,'variant')?JourneyState.variant(d,target.variant):JourneyState.chosen(d,state.selectedVariantByDay);
 state.selectedVariantByDay[d.n]=variant;JourneyState.save(state.selectedVariantByDay,journeyStorage);
 window.RouteLocation?.pauseFollow();stopPlay();map.stop();
 state.day=d.n;state.variant=variant;state.view=target.view==='overview'?'overview':'daily';state.selected=-1;
 if(typeof options.snapshot?.routeAll==='boolean')routeAll=options.snapshot.routeAll;
 else if(state.view==='overview')routeAll=true;
 if(options.snapshot)state.night=!!options.snapshot.night;state.passEnabled=!!state.pass.enabled;
 $('#itineraryScroll').scrollTop=0;
 if(state.view==='overview')renderOverview({fit:!options.preserveMapView});else{renderDays();renderHeader();renderStops();renderMap(!options.preserveMapView);}renderPlayback();
 if(state.view==='daily'&&target.placeId){const stops=getStops(),index=stops.findIndex((stop,i)=>JourneyState.placeId(d,getVariant(),stop,i)===target.placeId);if(index>=0&&stops[index].kind!=='home'){selectStop(index,false,false,{history:false});const stop=stops[index];if(!options.preserveMapView)map.setView([stop.lat,stop.lng],15,{animate:false});if(options.restorePopup!==false&&!options.snapshot?.itineraryOpen)markers[index]?.bindPopup(popupHtml(stop,index),DetailView.options('place-info-popup',{routeStopIndex:index,interactionSource:'restore'})).openPopup();}}
 if($('#tripPlanDialog')?.open)renderTripPlan({preserveScroll:true});
 if(options.history!=='none')updateUrl(options.history||'push');
 else window.dispatchEvent(new CustomEvent('routebook:state'));
 const snapshot=options.snapshot;
 requestAnimationFrame(()=>{
  if(generation!==screenGeneration)return;
  if(snapshot?.scroll){$('#itineraryScroll').scrollTop=snapshot.scroll.itinerary||0;$('#dayList').scrollTop=snapshot.scroll.days||0;window.scrollTo({left:snapshot.scroll.x||0,top:snapshot.scroll.y||0,behavior:'instant'});}
  else if(options.scrollNav)$('#dayList .day-item.active')?.scrollIntoView({block:'nearest',inline:'center',behavior:'instant'});
  if(options.history!=='none')updateUrl('replace');
 });
}
function setDay(n,options={}){if(Number(n)===state.day&&state.view==='daily'&&!options.force)return;navigateScreen({day:Math.max(1,Math.min(state.data.days.at(-1).n,n)),view:'daily'},options);}
function setVariant(id,options={}){if(id===state.variant&&state.view==='daily')return;navigateScreen({day:state.day,variant:id,view:'daily'},options);}
function showOverview(){if(state.view==='overview')return;navigateScreen({day:state.day,variant:state.variant,view:'overview'});}
function overviewStops(){return state.data.days.filter(d=>[2,4,5,8].includes(d.n)).flatMap(d=>{const v=d.variants[0],p=v.stops.find(s=>!['hotel','home','station'].includes(s.kind)&&Number.isFinite(s.lat));return p?[{name:MapPlan.label(d,v).city,lat:p.lat,lng:p.lng,n:d.n,days:d.n===4?'1/8–19 · 11박':d.date+' 당일치기'}]:[];});}
function overviewLegs(){return state.data.days.flatMap(d=>state.routeData.days[`${d.n}-${JourneyState.chosen(d,state.selectedVariantByDay)}`]||[]).filter(Boolean);}
function overviewCities(){return [{name:'대구',lat:state.data.days[0].variants[0].stops.find(s=>s.kind==='airport').lat,lng:state.data.days[0].variants[0].stops.find(s=>s.kind==='airport').lng,n:1},...overviewStops()];}
function renderOverviewTimetable(){
 const dates=state.data.days.map(day=>{
  const variant=MapPlan.variant(day,state.selectedVariantByDay),label=MapPlan.label(day,variant);
  const {stops}=variant;
  const rows=withDayContext(day.n,variant.id,()=>stops.map((stop,i)=>{
   const privatePlace=stop.kind==='home'||stop.privateLocation,leg=getLeg(i);
   const timeAndPlace=`<span class="stop-time"${connectionTimeAttribute(leg,'clock')}>${itineraryClock(connectionVisitTime(leg,stop))}</span><span class="stop-name">${esc(privatePlace?'비공개 출발·도착지':stopLabel(stop))}</span>`;
   const row=privatePlace?`<div class="stop-card overview-timetable-stop">${timeAndPlace}</div>`:`<button type="button" class="stop-card overview-timetable-stop" data-overview-timetable-place="${i}">${timeAndPlace}</button>`;
   return itineraryTransport(stop,stops[i-1],leg,i)+`<div class="stop-row" data-itinerary-stop="${i}">${row}</div>`;
  }).join(''));
  return `<details class="overview-timetable-day" data-overview-timetable-day="${day.n}" data-overview-timetable-variant="${esc(variant.id)}">
   <summary class="overview-timetable-heading"><strong>${esc(day.date)} ${esc(day.weekday)}</strong><span>${esc(label.city)}<small>${esc(stops.length?label.places:'등록된 일정 없음')}</small><small data-day-distance-caption="${day.n}" data-distance-variant="${esc(variant.id)}">${esc(dailyDistanceCaption(day.n,variant.id))}</small></span></summary>
   ${rows?`<div class="day-glance">${dailyDistanceCard(day.n,variant.id)}</div>${itineraryColumns}${rows}<button type="button" class="overview-timetable-open" data-overview-timetable-open>이 날짜 전체 일정 열기</button>`:'<p class="overview-timetable-empty">이날은 비워뒀어요.</p>'}
  </details>`;
 }).join('');
 $('#stopList').innerHTML=`<details class="overview-region"><summary>지도에서 지역 찾기</summary><div id="overviewRegionContent"></div></details><div id="overviewTimetable">${dates}</div>`;
 $('#overviewTimetable').addEventListener('click',event=>{
  const button=event.target.closest('[data-overview-timetable-open],[data-overview-timetable-place],[data-leg]');
  if(!button)return;
  const group=button.closest('[data-overview-timetable-day]');
  const day=state.data.days.find(d=>d.n===Number(group.dataset.overviewTimetableDay));
  const variant=day.variants.find(v=>v.id===group.dataset.overviewTimetableVariant);
  if(button.hasAttribute('data-overview-timetable-place')){
   openOverviewPlace(day,variant,Number(button.dataset.overviewTimetablePlace));
   return;
  }
  navigateScreen({day:day.n,variant:variant.id,view:'daily'});
  if(button.hasAttribute('data-leg'))selectLeg(Number(button.dataset.leg));
 });
}
function openOverviewPlace(day,variant,i){
 const s=variant.stops[i];
 if(s.kind==='home'||s.privateLocation)return;
 overviewFocus=day.n;
 map.setView([s.lat,s.lng],Math.max(12,map.getZoom()),{animate:false});
 renderOverviewMap(false);
 L.popup(DetailView.options('place-info-popup',{routeStopIndex:i,routeDay:day.n,routeVariant:variant.id})).setLatLng([s.lat,s.lng]).setContent(withDayContext(day.n,variant.id,()=>popupHtml(s,i))).openOn(map);
}
function renderOverviewPreview(focus){
 overviewContext=focus;
 const preview=$('#overviewRegionContent');
 if(!preview)return;
 if(!focus){
  const stays=['1/8 출국',...overviewStops().map(s=>s.days)];
  preview.innerHTML=overviewCities().map((s,i)=>`<button type="button" class="overview-city-row" data-overview-city="${i}"><strong>${esc(stopLabel(s))}</strong><span>${stays[i]}</span>${icon('chevronRight')}</button>`).join('');
  preview.querySelectorAll('[data-overview-city]').forEach(button=>button.addEventListener('click',()=>{const city=overviewCities()[Number(button.dataset.overviewCity)];overviewFocus=city.n;map.setView([city.lat,city.lng],12,{animate:false});renderOverviewMap(false);}));return;
 }
 const {day,variant}=focus,label=MapPlan.label(day,variant);
 const legs=state.routeData.days[`${day.n}-${variant.id}`]||[];
 const rows=variant.stops.map((stop,i)=>{
  const leg=legs[i-1],time=connectionVisitTime(leg,stop);
  return `<button type="button" class="stop-card overview-timetable-stop overview-stop-row" data-overview-place="${i}"${stop.kind==='home'||stop.privateLocation?' disabled':''}><span class="stop-time"${connectionTimeAttribute(leg,'clock')}>${itineraryClock(time)}</span><strong class="stop-name">${esc(stop.privateLocation?'비공개 출발·도착지':stopLabel(stop))}</strong></button>`;
 }).join('');
 preview.innerHTML=`<div class="overview-preview-heading"><small>${esc(day.date+' · '+label.city)}</small><h3>${esc(label.places)}</h3><button type="button" class="outline-button" data-open-day="${day.n}">이 날짜 전체 일정 보기</button></div>`+rows;
 preview.querySelector('[data-open-day]').addEventListener('click',()=>navigateScreen({day:day.n,variant:variant.id,view:'daily'}));
 preview.querySelectorAll('[data-overview-place]').forEach(button=>button.addEventListener('click',()=>openOverviewPlace(day,variant,Number(button.dataset.overviewPlace))));
}
function withDayContext(day,variant,render){const before={day:state.day,variant:state.variant};state.day=Number(day);state.variant=variant;try{return render();}finally{Object.assign(state,before);}}
function overviewLegHtml(leg,part){return withDayContext(leg.dayNumber,leg.variant,()=>legHtml(leg,part));}
function renderOverviewMap(fit=true){
 if(overviewRendering||state.view!=='overview')return;overviewRendering=true;
 try{
  hideRailHover();routeLayer.clearLayers();routeVisuals=[];overviewPlaceGroups=[];railSymbolKeys.clear();railSymbolGroups.clear();arrows=[];
  const detailed=!fit&&map.getZoom()>=10,stops=overviewCities(),legs=overviewLegs();
  for(const leg of legs)drawMapMovement(leg,{overview:true,symbols:!detailed});
  if(!detailed){
   renderOverviewPreview(null);
   $('#mapTitle').innerHTML='<div class="map-kicker">전체 여정</div><p class="overview-map-instruction">지도를 확대하면 해당 지역의 상세 일정이 나와요.</p>';
   stops.forEach(s=>{const mk=L.marker([s.lat,s.lng],{icon:L.divIcon({className:'route-marker city-marker',html:'<span class="city-map-dot"></span>',iconSize:[44,44],iconAnchor:[22,22]}),title:s.name,alt:s.name+' 지역 일정 확대'}).addTo(routeLayer);mk.bindTooltip(esc(stopLabel(s)),{permanent:true,direction:'right',offset:[17,0],className:'stop-tooltip'});mk.on('click',()=>{overviewFocus=s.n;map.setView([s.lat,s.lng],12,{animate:false});renderOverviewMap(false);});});
   $('.route-caution').textContent=`전체 ${state.data.days.length}일 경로 · 저장된 계획·지도 복원·개략 연결 구분`;
  }else{
   const b=map.getBounds(),context=MapPlan.context(state.data.days,state.selectedVariantByDay,{south:b.getSouth(),north:b.getNorth(),west:b.getWest(),east:b.getEast()},map.getCenter(),overviewFocus),focus=context.focus;renderOverviewPreview(focus);
   $('#mapTitle').innerHTML=`<div class="map-kicker">${focus?esc(MapPlan.label(focus.day,focus.variant).city):'이 지역에 일정이 없어요'}</div><div class="overview-day-chips" aria-label="지도 지역의 날짜">${context.visible.map(x=>`<button type="button" data-overview-day="${x.day.n}" aria-pressed="${x===focus}">${x.day.date.slice(3)}일</button>`).join('')}</div>${focus?`<small>${esc(focus.day.date+' · '+MapPlan.label(focus.day,focus.variant).places)}</small>`:''}`;
   $('#mapTitle').querySelectorAll('[data-overview-day]').forEach(button=>button.addEventListener('click',()=>{overviewFocus=Number(button.dataset.overviewDay);renderOverviewMap(false);}));
   if(focus){
    const {day,variant}=focus;
    // Every date's route is already plotted; focus only changes place pins.
    for(const group of MapPlan.groups(variant.stops)){
     const s=group.stop;if(s.kind==='home')continue;if(!b.pad(.15).contains([s.lat,s.lng]))continue;const i=group.indices[0];
     const marker=L.marker([s.lat,s.lng],{icon:L.divIcon({className:'route-marker overview-place-marker',html:`<div class="pin-number ${s.kind}"><span>${i+1}</span>${group.indices.length>1?'<small class="repeat-place">↻</small>':''}</div>`,iconSize:[44,44],iconAnchor:[22,38]}),title:day.date+' '+stopLabel(s),alt:day.date+' '+stopLabel(s)}).addTo(routeLayer);
     overviewPlaceGroups.push({indices:group.indices,marker});marker.on('click',()=>{focusedLegs.set(day.n+'-'+variant.id,Math.max(1,i));applyRouteFocus();});marker.bindTooltip(esc(stopLabel(s)),{direction:'top',offset:[0,-25],className:'stop-tooltip'});
     marker.bindPopup(()=>withDayContext(day.n,variant.id,()=>popupHtml(s,i)),DetailView.options('place-info-popup',{routeStopIndex:i,routeDay:day.n,routeVariant:variant.id}));
    }
    $('.route-caution').textContent=`전체 ${state.data.days.length}일 동선 · 선택 날짜의 장소 표시`;
   }else $('.route-caution').textContent='이동하거나 지도를 축소해 다른 지역을 찾아보세요.';
  }
  applyRouteFocus();if(fit)fitRoute();
 }finally{overviewRendering=false;}
}

function renderOverview({redraw=true,fit=true}={}){
 $('.day-pagination').hidden=true;
 window.RouteLocation?.pauseFollow();
 stopPlay();state.view='overview';renderDays();$('#dailyView').classList.remove('active');$('#overviewView').classList.add('active');$('#dailyView').setAttribute('aria-pressed','false');$('#overviewView').setAttribute('aria-pressed','true');$('#nightBtn').disabled=true;$('#nightSetting').disabled=true;
 $('#mapTitle').innerHTML='<div class="map-kicker"><span class="city-dot"></span>JAN 08 — JAN 20, 2027</div><h2>도쿄와 근교,<br>여유롭게 머무는 여행.</h2><div class="map-route-subtitle">대구공항 → 도쿄·근교 → 인천 → 1/20 동대구</div><div class="map-card-stats"><span>'+icon('calendar')+state.data.metadata.nights+'박 '+state.data.days.length+'일</span><span>'+icon('flight')+'1/20 새벽 귀국</span></div>';
 const baseline=JourneyState.totals(state.data.days,state.routeData.days),selected=JourneyState.totals(state.data.days,state.routeData.days,state.selectedVariantByDay,{pass:state.pass});
 const summary=(label,c)=>`<div class="trip-cost" data-summary="${label==='기본안 기준'?'baseline':'selected'}"><small>${label} · ${label==='기본안 기준'?'패스 미적용':FareCore.passWindow(state.pass).simulation?'시작 미설정 · 전체 합계 미적용':state.passEnabled?'설정한 유효시간 반영':'패스 미적용'}</small><strong>교통 ${c.transportJPY.toLocaleString()}엔${c.transportKRW?' + '+c.transportKRW.toLocaleString()+'원':''}</strong><p>관광·입장료 ${c.admissionMin.toLocaleString()}~${c.admissionMax.toLocaleString()}엔${c.admissionUnknown?' · 미확인 '+c.admissionUnknown+'곳':''}<br>변동 교통 ${c.transportVariableJPY.min.toLocaleString()}~${c.transportVariableJPY.max.toLocaleString()}엔 · 미확인 ${c.transportUnknown}구간 별도${c.passCost?'<br>패스 구매 '+c.passCost.toLocaleString()+'엔 별도':''}${c.prepaid.JPY?'<br>선결제 '+c.prepaid.JPY+'엔':''}</p><details class="category-costs"><summary>식음료·쇼핑 등 별도 예산</summary>${Object.entries(c.categories).filter(([kind])=>['food','cafe','drink','shopping'].includes(kind)).map(([kind,value])=>`<p>${({food:'식비',cafe:'카페',drink:'음료·시음',shopping:'쇼핑'})[kind]}: ${['JPY','KRW'].map(cur=>{const r=value[cur];return r.min+'~'+r.max+(cur==='JPY'?'엔':'원')+(r.unknown?' · 미확인'+r.unknown+'곳':'');}).join(' / ')}</p>`).join('')}</details></div>`;
 const days=state.data.days;
 $('#dayHeader').innerHTML=`<div class="detail-date-row"><span class="detail-date">${esc(days[0].date)} – ${esc(days.at(-1).date)}, 2027</span><span class="detail-badge">${state.data.metadata.nights}박 ${days.length}일</span></div><h2>전체 시간표</h2>`;
 $('#dayNote').innerHTML=`<details class="overview-budget"><summary>여행 예산·비용 비교</summary><div class="trip-cost-comparison">${summary('기본안 기준',baseline)}${summary('현재 선택 기준',selected)}</div><p class="summary-scope">교통은 확인된 시내·근교 계획값입니다. 항공·숙소·식음료 별도. 관광·입장료는 입장료·체험만 합산합니다. 식사·카페·음료·시음·쇼핑은 별도이며 중복 합산하지 않습니다.</p></details>`;
 const p=state.data.metadata?.transportPlan?.pasmo,pass=state.data.metadata?.transportPlan?.pass;
 if(p){const box=document.createElement('details');box.className='overview-budget';box.open=true;box.innerHTML='<summary>PASMO 예상 사용·충전 계획</summary><div class="trip-cost"><strong>권장 총 충전 '+esc(p.recommended.toLocaleString())+'엔</strong><p>기본 '+esc(p.total.toLocaleString())+'엔 · 시바스 포함 '+esc(p.totalWithSeaBass.toLocaleString())+'엔</p><p>'+p.topups.map(t=>esc(t.date+' '+t.amount.toLocaleString()+'엔'+(t.note?' · '+t.note:''))).join('<br>')+'</p><details><summary>날짜별 예상 사용액</summary>'+p.days.map(t=>'<p>'+esc(t.date+' · '+t.amount.toLocaleString()+'엔 · '+t.note)+'</p>').join('')+'</details><p>'+esc(p.note)+'</p>'+(pass?'<p>도쿄 지하철 72시간권 '+esc(pass.amount.toLocaleString())+'원 구매 완료 · 1/16 밤 첫 개찰 계획</p>':'')+'</div>';$('#dayNote').append(box);}
 renderOverviewTimetable();
 renderOverviewPreview(overviewContext);
 $('#routeDetails').replaceChildren();
 if(redraw)renderMap(fit);
}

function renderTripPlan({preserveScroll=false}={}){
 const dialog=$('#tripPlanDialog'),body=$('#tripPlanBody');
 if(!dialog||!body)return;
 const scroll=preserveScroll?body.scrollTop:0;
 try{
  const days=state.data.days.slice().sort((a,b)=>a.n-b.n);
  const sections=days.map(day=>{
   const variant=day.variants.find(v=>v.id===JourneyState.chosen(day,state.selectedVariantByDay)),label=MapPlan.label(day,variant);
   const legs=state.routeData.days[`${day.n}-${variant.id}`]||[];
   const rows=variant.stops.map((stop,index)=>{
    const leg=legs[index-1],time=connectionVisitTime(leg,stop);
    const movement=index?window.TripPlanTransport?.html(day,variant,leg,index-1)||'':'';
    return movement+`<li class="trip-plan-stop" data-plan-stop="${index}"><span class="trip-plan-time"${connectionTimeAttribute(leg,'time')}>${esc(time)}</span><div><strong>${esc(stopLabel(stop))}</strong>${stop.reservationTiming?.applied?'<small class="trip-plan-confirmed">확정 예약 시각 반영</small>':''}<div class="trip-plan-description">${index&&stop.transportFromPrevious?`<p class="trip-plan-transfer">이동 · ${esc(stop.transportFromPrevious)}</p>`:''}<p>${esc(cleanDesc(stop))}</p></div></div></li>`;
   }).join('');
   return `<section class="trip-plan-day" id="trip-plan-day-${day.n}" data-plan-day="${day.n}" data-plan-variant="${esc(variant.id)}"><header><div><small>DAY ${String(day.n).padStart(2,'0')}</small><h3>${esc(day.date)} ${esc(day.weekday)} <span>${esc(label.city)}</span></h3><p>${esc(variant.title||day.shortTitle)}${day.variants.length>1?` · ${esc(variant.label||'선택한 일정')}`:''}</p></div><button type="button" data-plan-map="${day.n}">지도에서 보기</button></header><ol>${rows}</ol>${variant.note||day.note?`<p class="trip-plan-description trip-plan-note">${esc(variant.note||day.note)}</p>`:''}${reservationWarningsHtml(variant)}</section>`;
  }).join('');
  $('#tripPlanDay').innerHTML='<option value="">날짜 선택</option>'+days.map(day=>`<option value="${day.n}">${esc(day.date)} ${esc(day.weekday)} · ${esc(MapPlan.label(day,day.variants.find(v=>v.id===JourneyState.chosen(day,state.selectedVariantByDay))).city)}</option>`).join('');
  $('#tripPlanStatus').textContent=state.incompleteData?`불러온 ${days.length}일 일정 · 일부 지역 자료 연결을 확인해 주세요.`:`${days.length}일 전체 일정 · 선택한 대체안과 확정 예약 시각 반영`;
  body.innerHTML=sections;body.scrollTop=scroll;if(dialog.open)mountTripPlanTransport();
 }catch(error){
  window.TripPlanTransport?.stop();console.error('Trip plan rendering failed',error);
  body.innerHTML='<div class="trip-plan-error" role="alert"><p>여행 계획을 표시하지 못했어요.</p><button type="button" data-plan-retry>다시 불러오기</button></div>';
 }
}
function mountTripPlanTransport(){window.TripPlanTransport?.mount($('#tripPlanDialog'),{
 context:()=>({routes:state.routeData}),
 openTimetable:(key,date,day,variant)=>{closeTripPlan();DetailView.close();navigateScreen({day,variant,view:'daily'});window.RideTracker?.open(key,date);}
});}
function closeTripPlan(){const dialog=$('#tripPlanDialog');if(dialog?.open){window.TripPlanTransport?.stop();dialog.close();RouteUI.release(dialog);}}
function bindTripPlan(){
 const dialog=$('#tripPlanDialog'),body=$('#tripPlanBody');if(!dialog||!body||!$('#tripPlanBtn'))return;
 $('#tripPlanBtn').addEventListener('click',()=>{renderTripPlan();$('#tripPlanBtn').focus({preventScroll:true});RouteUI.showDialog(dialog);dialog.scrollTop=0;body.scrollTop=0;mountTripPlanTransport();});
 $('#closeTripPlan').addEventListener('click',closeTripPlan);
 dialog.addEventListener('close',()=>window.TripPlanTransport?.stop());
 $('#tripPlanDay').addEventListener('change',event=>{const section=body.querySelector(`[data-plan-day="${Number(event.target.value)}"]`);if(!section)return;const scroller=getComputedStyle(dialog).overflowY==='auto'?dialog:body;scroller.scrollTop+=section.getBoundingClientRect().top-scroller.getBoundingClientRect().top-12;});
 $('#tripPlanDetails').addEventListener('click',event=>{const show=event.currentTarget.getAttribute('aria-pressed')!=='true';event.currentTarget.setAttribute('aria-pressed',String(show));event.currentTarget.textContent=show?'설명 숨기기':'설명 보기';dialog.dataset.details=String(show);});
 body.addEventListener('click',event=>{
  if(event.target.closest('[data-plan-retry]')){renderTripPlan();return;}
  const movement=event.target.closest('[data-plan-movement]');
  if(movement){
   const section=movement.closest('[data-plan-day]');
   closeTripPlan();DetailView.close();window.ItineraryDrawer?.close({restore:false});
   navigateScreen({day:Number(section.dataset.planDay),variant:section.dataset.planVariant,view:'daily'},{scrollNav:true});
   selectLeg(Number(movement.dataset.planMovement));
   return;
  }
  const button=event.target.closest('[data-plan-map]');if(!button)return;
  const day=state.data.days.find(day=>day.n===Number(button.dataset.planMap));if(!day)return;
  closeTripPlan();DetailView.close();window.ItineraryDrawer?.close({restore:false});
  navigateScreen({day:day.n,variant:JourneyState.chosen(day,state.selectedVariantByDay),view:'daily'},{scrollNav:true});
 });
}
function bindEvents(){
 document.addEventListener('change',event=>{
  if(!event.target.matches('[data-connection-choice]'))return;
  const key=event.target.closest('[data-connection-key]').dataset.connectionKey;
  const leg=Object.values(state.routeData.days).flat().find(route=>route?.fromUid===key&&route.connectionBackup);
  if(!leg)return;
  const depart=event.target.value;connectionChoices.set(key,depart);
  for(const section of document.querySelectorAll('[data-connection-key]'))if(section.dataset.connectionKey===key){
   section.querySelector('[data-connection-choice]').value=depart;
   section.querySelector('[data-connection-impact]').innerHTML=connectionImpact(leg,depart);
  }
  if(!leg.connectionBackup.options?.some(option=>option.visitStart))return;
  const stops=state.data.days.find(day=>day.n===leg.dayNumber)?.variants.find(variant=>variant.id===leg.variant)?.stops||[];
  const index=stops.findIndex(stop=>stop.uid===leg.toUid);
  if(index<0)return;
  const stop=stops[index],time=connectionVisitTime(leg,stop);
  for(const clock of $$('[data-connection-visit-clock]'))if(clock.dataset.connectionVisitClock===key){
   clock.innerHTML=itineraryClock(time);
   const card=clock.closest('[data-stop]');
   if(!card)continue;
   card.setAttribute('aria-label',`${index+1}. ${time} ${stopLabel(stop)} 지도에서 보기`);
   const stay=card.querySelector('.place-facts span');
   if(stay)stay.textContent='체류 '+stayText({...stop,time});
  }
  for(const label of $$('[data-connection-visit-time]'))if(label.dataset.connectionVisitTime===key)label.textContent=time;
 });
 bindTripPlan();
 bindRouteFocus();
 ReservationUI.initChecklist?.({context:()=>({days:state.data.days,preferences:state.selectedVariantByDay,metadata:state.data.metadata,prepaidCosts:state.data.prepaidCosts,lodgingBooking:state.data.lodgingBooking,priceDisplay:state.data.priceDisplay,routeData:state.routeData})});
 window.addEventListener('routebook:booking-jump',event=>{
  const target=event.detail;DetailView.close();navigateScreen({day:target.day,variant:target.variant,view:'daily'});window.ItineraryDrawer?.open();
  if(Number.isInteger(target.leg)){window.dispatchEvent(new CustomEvent('routebook:detail-jump',{detail:{itinerary:true,kind:'leg',index:target.leg,day:target.day,variant:target.variant}}));return;}
  const index=getStops().findIndex(stop=>target.stopKey?stop.reservationKey===target.stopKey:target.stop&&stop.name.includes(target.stop));
  if(index>=0)selectStop(index,false,true,{source:'user'});
 });
 $('#closeNotices').addEventListener('click',()=>{$('#noticeDialog').close();RouteUI.release($('#noticeDialog'));});
 document.addEventListener('click',event=>{if(event.target.closest('[data-show-notices]'))RouteUI.showDialog($('#noticeDialog'));});
 window.addEventListener('routebook:online',()=>{refreshTrip();announce('연결 복구 · 새 일정 자료를 확인 중입니다.');});
 bindTripUpdates();
 window.addEventListener('routebook:reservation-change',handleReservationChange);
 window.addEventListener('routebook:reservation-alt',event=>{DetailView.close();navigateScreen({...event.detail,view:'daily'});});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){pausePlay();window.FlightPlayback?.pause();}});window.addEventListener('pagehide',()=>{pausePlay();window.FlightPlayback?.pause();});
 window.addEventListener('routebook:user-explore',()=>{pausePlay();window.FlightPlayback?.pause();});
 const mapContainer=map.getContainer(),exploreMap=event=>{if(!event.target.closest?.('[data-detail-play]'))RouteUI.userExplore();};mapContainer.addEventListener('pointerdown',exploreMap,{passive:true,capture:true});mapContainer.addEventListener('click',exploreMap,true);mapContainer.addEventListener('wheel',exploreMap,{passive:true,capture:true});mapContainer.addEventListener('keydown',exploreMap,true);map.on('dragstart',RouteUI.userExplore);
 window.addEventListener('routebook:detail-jump',event=>{const {itinerary,index,kind,day,variant}=event.detail;if(itinerary&&Number.isInteger(index)){if(day&&(state.day!==day||state.variant!==variant||state.view!=='daily'))navigateScreen({day,variant,view:'daily'});if(kind==='leg'){const el=showItineraryLeg(index);if(innerWidth>1024&&el){const scroller=$('#itineraryScroll');scroller.scrollTop+=el.getBoundingClientRect().top-scroller.getBoundingClientRect().top-25;}else el?.scrollIntoView({block:'center',behavior:'instant'});}else selectStop(index,false,true,{source:'user'});}else $('#map').scrollIntoView({block:'center',behavior:'instant'});});
 document.addEventListener('click',event=>{const b=event.target.closest('[data-location-set]');if(!b)return;const day=Number(b.dataset.day),index=Number(b.dataset.locationSet);if(day!==state.day||state.view!=='daily'){navigateScreen({day,variant:b.dataset.variant,view:'daily'});}if(!window.RouteLocation?.isActive())window.RouteLocation?.start();window.RouteLocation?.selectLeg(index);announce('현재 이동 구간을 수동 선택했어요. 자동 모드로 되돌릴 수 있어요.');});
 const renderGoogleSetup=window.GoogleTiles?.initSettings({select:$('#mapProvider'),apply:()=>{failedTileProviders.clear();setTiles('google',{force:true});}});
 $('#settingsBtn').addEventListener('click',()=>{RouteUI.showDialog($('#mapSettings'));$('#mapProvider').value=tilePreference;renderGoogleSetup?.();$('#mapAppearance').value=document.body.dataset.mapStyle;});$('#mapProvider').addEventListener('change',e=>{tilePreference=e.target.value;try{localStorage.setItem('routebook-map-provider',tilePreference);}catch(_){}failedTileProviders.clear();setTiles(tilePreference==='auto'?(state.day===1||state.day>=21?'world':'gsi'):tilePreference,{force:true});});$('#closeSettings').addEventListener('click',()=>{const dialog=$('#mapSettings');dialog.close();RouteUI.release(dialog);});$('#nightSetting').addEventListener('click',()=>$('#nightBtn').click());$('#mapAppearance').addEventListener('change',e=>{document.body.dataset.mapStyle=e.target.value;try{localStorage.setItem('routebook-map-style',e.target.value);}catch(_){}setTiles(tileProvider,{force:true});});

 history.scrollRestoration='manual';
 $('.brand').addEventListener('click',event=>{event.preventDefault();navigateScreen({day:1,variant:'main',view:'daily'});});
 window.addEventListener('popstate',event=>{const target=JourneyState.read(location.href,state.data.days,state.selectedVariantByDay);navigateScreen(target,{history:'none',snapshot:event.state?.routebook===2?event.state:null});});
 window.addEventListener('pagehide',()=>{screenGeneration++;if(state.data)try{sessionStorage.setItem('routebook-screen-snapshot-v1',JSON.stringify({url:location.href,snapshot:screenSnapshot()}));}catch(_){} });
 $('#dailyView').addEventListener('click',()=>setDay(state.day));$('#overviewView').addEventListener('click',showOverview);
 $('#prevDay').addEventListener('click',()=>setDay(state.day-1,{scrollNav:true}));$('#nextDay').addEventListener('click',()=>setDay(state.day+1,{scrollNav:true}));
 $('#fitBtn').addEventListener('click',()=>{pausePlay();window.FlightPlayback?.pause();window.RouteLocation?.pauseFollow();map.closePopup();routeAll=true;applyRouteFocus();fitRoute();});$('#focusBtn').addEventListener('click',()=>{pausePlay();window.FlightPlayback?.pause();window.RouteLocation?.pauseFollow();map.closePopup();fitRoute(true);});
 $('#nightBtn').addEventListener('click',()=>{state.night=!state.night;$('#nightBtn').setAttribute('aria-pressed',state.night);$('#nightSetting').setAttribute('aria-pressed',state.night);preserveDetails(renderStops);renderMap(false);if(state.night){const ns=getStops().filter(isNight);if(ns.length)map.fitBounds(L.latLngBounds(ns.map(s=>[s.lat,s.lng])),{paddingTopLeft:[30,window.innerWidth<=740?155:175],paddingBottomRight:[30,window.innerWidth<=740?110:135],maxZoom:15});else announce('이 날은 이동·낮 산책 위주 일정이에요.');}else fitRoute();});
 $('#previousStop').addEventListener('click',()=>{pausePlay();selectStop(Math.max(0,state.selected-1));});$('#nextStop').addEventListener('click',()=>{pausePlay();selectStop(Math.min(getStops().length-1,state.selected+1));});
 $('#playBtn').addEventListener('click',()=>{if(state.view==='overview'){setDay(1);return;}if(state.playing&&!state.playing.paused){pausePlay();window.FlightPlayback?.pause();return;}startPlay();});
 $('#shareBtn').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);announce('현재 날짜의 지도 링크를 복사했어요.');}catch{announce('주소창의 링크로 현재 날짜를 공유할 수 있어요.');}});
 $('#aboutBtn').addEventListener('click',()=>RouteUI.showDialog($('#aboutDialog')));$('#closeAbout').addEventListener('click',()=>{$('#aboutDialog').close();RouteUI.release($('#aboutDialog'));});$('#aboutDialog').addEventListener('click',e=>{if(e.target===$('#aboutDialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){e.target.close();RouteUI.release(e.target);}}});
 $('#alternateTiles').addEventListener('click',()=>{failedTileProviders.clear();setTiles(tileProvider==='world'?'topo':'world',{temporary:true,force:true});});
 $('#retryTiles').addEventListener('click',()=>{const provider=tileProvider;failedTileProviders.clear();setTiles(provider,{force:true,temporary:true});$('#tileError').classList.add('hidden');});
 document.addEventListener('keydown',e=>{if(e.defaultPrevented||e.target.closest('input,textarea,select,[contenteditable=true]')||RouteUI.hasLayer())return;if(e.altKey&&e.shiftKey&&e.key==='ArrowRight'){e.preventDefault();setDay(state.day+1,{scrollNav:true});}else if(e.altKey&&e.shiftKey&&e.key==='ArrowLeft'){e.preventDefault();setDay(state.day-1,{scrollNav:true});}});
}

function focusRideProfile(key,station,selection={}){
 const preferred=`${state.day}-${getVariant().id}`;
 const selectedDays=Object.fromEntries(Object.entries(state.routeData.days).filter(([dayKey])=>{const [n,...id]=dayKey.split('-'),d=state.data.days.find(d=>d.n===Number(n));return d&&id.join('-')===JourneyState.chosen(d,state.selectedVariantByDay);}));
 const match=RideCore.itineraryMatch(selectedDays,key,selection.serviceDate,RailDepartures.keysFor,preferred);
 if(!match){announce(`${selection.serviceDate||'선택한 운행일'}에 현재 선택한 일정의 같은 승차 구간이 없어요. 일정 선택을 확인해 주세요.`);return false;}
 const {dayKey,leg}=match;
  const [n,...rest]=dayKey.split('-'),variant=rest.join('-');
  if(state.day!==Number(n)||getVariant().id!==variant||state.view!=='daily')navigateScreen({day:Number(n),variant,view:'daily'});
  window.RouteLocation?.pauseFollow();stopPlay();map.closePopup();
  const coords=leg.parts.filter(part=>RailDepartures.keyFor(leg,part)===key).flatMap(part=>part.coords||[]);
  if(Array.isArray(station?.coord)){map.setView(station.coord,14,{animate:false});L.popup({maxWidth:240}).setLatLng(station.coord).setContent(`<div class="popup-time">선택한 열차 · 시간표 기준</div><div class="popup-title">${esc(station.name)}</div><p>실제 현재 위치는 GPS와 현장 안내를 확인하세요.</p>`).openOn(map);}
  else if(coords.length)map.fitBounds(L.latLngBounds(coords),{padding:[45,60],maxZoom:15,animate:false});
  if(window.innerWidth<=740)$('#map').scrollIntoView({behavior:'smooth',block:'center'});return true;
}

function renderNotices(){
 const items=RailDepartures.noticeItems(state.data.days,state.routeData),list=$('#noticeList');
 if(!list)return;
 list.innerHTML=`<p class="notice-note">열차 시각은 시간표 기준이며 실시간 지연은 반영되지 않아요. 교통 요금은 2026년 10월 검색 기준으로 여행 전 확인해 주세요.</p>${items.length?`<h3>시간표 확인 필요</h3>${items.map(item=>`<article class="notice-item"><strong>${esc(item.line)} · ${esc(item.from)} → ${esc(item.to)}</strong><p>여행일 ${esc(item.dates.map(date=>date.slice(5).replace('-','/')).join(', '))} · ${item.validUntil?`기존 시간표 ${esc(item.validUntil)}까지`:'시간표 적용 범위 밖'}</p><p>새 시간표 확인 전에는 열차 시각과 탑승 선택을 표시하지 않아요.</p>${item.url?`<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">공식 시간표 ↗</a>`:''}</article>`).join('')}`:'<p class="notice-empty">현재 갱신이 필요한 시간표가 없어요.</p>'}`;
}
function preparePersonalTrip(){
 window.TransitCard?.applyChoices(state.data,state.routeData);
 window.TripPersonal.registerStations(state.data.metadata?.stationNames||{});
 ReservationCore.restore(state.data);TripData.prepare(state.data,state.routeData);
 ReservationCore.apply(state.data,state.routeData,ReservationUI.getRecords());TripData.prepare(state.data,state.routeData);
 RailDepartures.setRouteReferences(state.routeData);
 renderNotices();
}
function handleReservationChange(){
 const detail=DetailView.context();pausePlay();window.FlightPlayback?.pause();preparePersonalTrip();
 if($('#tripPlanDialog')?.open)renderTripPlan({preserveScroll:true});
 if(state.view==='overview'){preserveDetails(()=>renderOverview({redraw:false}));if(Number.isInteger(detail?.routeStopIndex)){const day=state.data.days.find(d=>d.n===detail.routeDay),v=day?.variants.find(v=>v.id===detail.routeVariant);if(v)DetailView.refreshContent(withDayContext(day.n,v.id,()=>popupHtml(v.stops[detail.routeStopIndex],detail.routeStopIndex)));}return;}
 preserveDetails(()=>{renderHeader();renderStops();});renderDays();
 if(Number.isInteger(detail?.routeStopIndex))DetailView.refreshContent(popupHtml(getStops()[detail.routeStopIndex],detail.routeStopIndex));
 else if(detail)DetailView.close();
}
function mergeTripFiles([update]){
 if(update?.data?.metadata?.id!==ACTIVE_TRIP||update.revision!==update.data.version||update.routes?.version!==update.revision)throw Error('일정 개편 자료를 다시 불러와 주세요.');
 const trip=JSON.parse(JSON.stringify(update));
 window.TripPersonal.registerStations(trip.data.metadata.stationNames);
 return window.TripPersonal.patch(trip.data,trip.routes);
}
async function sourceSignature(trip){const bytes=new TextEncoder().encode(JSON.stringify([trip.data,trip.routes])),digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function finalizeOfflineTrip(){const values=await Promise.all(tripFiles.map(file=>TravelStore.readCachedJson(file+'?v='+TravelStore.VERSION))),trip=mergeTripFiles(values),signature=await sourceSignature(trip);TripData.prepare(trip.data,trip.routes);for(const d of trip.data.days)for(const v of d.variants){if(trip.routes.days[`${d.n}-${v.id}`]?.length!==Math.max(0,v.stops.length-1))throw Error('전체 일정 저장을 확인할 수 없습니다. 다시 저장해 주세요.');}const snapshot=await TravelStore.saveSnapshot(trip.data,trip.routes,signature,TravelStore.checkedAt(tripFiles.map(file=>file+'?v='+TravelStore.VERSION))||Date.now());if(signature!==tripSignature)TravelStore.offerSnapshot(snapshot);}
function validateTrip(trip){
 const days=trip.data?.days;
 if(trip.data?.metadata?.id!==ACTIVE_TRIP||![12,13].includes(days?.length)||days.some((day,index)=>day.n!==index+1))throw Error('incomplete itinerary');
 TripData.prepare(trip.data,trip.routes);
 for(const day of trip.data.days)for(const variant of day.variants){const legs=trip.routes.days[`${day.n}-${variant.id}`];if(!legs||legs.length!==Math.max(0,variant.stops.length-1)||legs.some(l=>!l?.parts?.length))throw Error('incomplete routes');}
}
function refreshTrip(){
 if(tripRefresh)return tripRefresh;
 tripLastRefresh=Date.now();
 tripRefresh=(async()=>{
  try{
   // Never combine fresh files with cache fallbacks into a supposedly fresh trip.
   const files=await Promise.all(tripFiles.map(f=>TravelStore.readJson(f+'?v='+TravelStore.VERSION,{networkOnly:true})));
   const trip=mergeTripFiles(files),signature=await sourceSignature(trip);validateTrip(trip);
   const snapshot=await TravelStore.saveSnapshot(trip.data,trip.routes,signature);
   if(signature===tripSignature){pendingTripUpdate=null;if(tripUpdateTimer){clearTimeout(tripUpdateTimer);tripUpdateTimer=null;}TravelStore.useSnapshot(snapshot);}else TravelStore.offerSnapshot(snapshot);
  }catch(_){TravelStore.markStale();}
  finally{tripRefresh=null;}
 })();return tripRefresh;
}
function tripUpdateBlocked(){
 return document.hidden||performance.now()-tripInteractionAt<1200||DetailView.isOpen()||window.RouteUI?.hasLayer()||document.querySelector('dialog[open]')||window.RouteNavigation?.isActive()||window.RouteLocation?.isInteractive?.()||!!state.playing||window.FlightPlayback?.isActive()||document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
}
function flushTripUpdate(){
 if(tripUpdateTimer){clearTimeout(tripUpdateTimer);tripUpdateTimer=null;}
 if(!pendingTripUpdate)return;
 if(tripUpdateBlocked()){tripUpdateTimer=setTimeout(flushTripUpdate,1000);return;}
 const snapshot=pendingTripUpdate;pendingTripUpdate=null;applyTripUpdate(snapshot);
}
function queueTripUpdate(snapshot){
 if(!snapshot?.sourceSignature||snapshot.sourceSignature===tripSignature)return;
 try{validateTrip({data:snapshot.data,routes:snapshot.routes});}catch(_){TravelStore.markStale();return;}
 pendingTripUpdate=snapshot;flushTripUpdate();
}
function bindTripUpdates(){
 window.addEventListener('routebook:trip-update-ready',event=>queueTripUpdate(event.detail));
 window.addEventListener('routebook:apply-trip-update',event=>queueTripUpdate(event.detail));
 for(const type of ['pointerdown','touchstart','wheel','keydown','input'])document.addEventListener(type,()=>{tripInteractionAt=performance.now();},{capture:true,passive:true});
 const resume=()=>{if(document.hidden)return;flushTripUpdate();if(navigator.onLine&&Date.now()-tripLastRefresh>=60000)refreshTrip();};
 window.addEventListener('pageshow',resume);window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
 setInterval(()=>{if(!document.hidden&&navigator.onLine)refreshTrip();},300000);
}
function applyTripUpdate(snapshot){
 const screen=screenSnapshot(),centre=map.getCenter(),zoom=map.getZoom(),all=routeAll,focus=focusedContext(),leg=focusedIndex(focus),overviewDay=overviewFocus;
 const active=document.activeElement,activeId=active?.id,hadFocus=!!active&&active!==document.body&&active!==document.documentElement;
 const expanded=[...document.querySelectorAll('#dayHeader details,#stopList details,#routeDetails details')].map((node,index)=>node.open?index:null).filter(index=>index!==null);
 DetailView.close();stopPlay();
 state.data=snapshot.data;state.routeData=snapshot.routes;tripSignature=snapshot.sourceSignature;
 if(flightRouteReferences)applyFlightRouteReferences(state.routeData,flightRouteReferences);
 state.incompleteData=false;$('#overviewView').disabled=false;preparePersonalTrip();
 state.selectedVariantByDay=JourneyState.preferences(state.data.days,state.selectedVariantByDay);
 overviewFocus=overviewDay;navigateScreen(screen,{history:'replace',snapshot:screen,restorePopup:false,preserveMapView:true});
 routeAll=all;if(leg!==null&&focus?.key===focusedContext()?.key)setFocusedLeg(leg);else applyRouteFocus();
 const details=[...document.querySelectorAll('#dayHeader details,#stopList details,#routeDetails details')];for(const index of expanded)if(details[index])details[index].open=true;
 map.setView(centre,zoom,{animate:false,reset:true});$('#itineraryScroll').scrollTop=screen.scroll.itinerary;$('#dayList').scrollTop=screen.scroll.days;window.scrollTo({left:screen.scroll.x,top:screen.scroll.y,behavior:'instant'});if(hadFocus&&activeId)document.getElementById(activeId)?.focus({preventScroll:true});updateUrl('replace');
 TravelStore.useSnapshot(snapshot);announce('새 일정 자료를 자동 반영했어요.');
}
async function main(){
 try{if(localStorage.getItem('routebook-map-style')==='detailed')document.body.dataset.mapStyle='detailed';}catch(_){}
 try{
 OfflinePack.configure({finalize:finalizeOfflineTrip});
 const stored=await TravelStore.snapshot();const saved=stored?.data?.metadata?.id===ACTIVE_TRIP?{...stored,...window.TripPersonal.patch(stored.data,stored.routes)}:null;
 if(saved){await TravelStore.saveSnapshot(saved.data,saved.routes,saved.sourceSignature,saved.updatedAt);state.data=saved.data;state.routeData=saved.routes;tripSignature=saved.sourceSignature||await sourceSignature({data:state.data,routes:state.routeData});TravelStore.useSnapshot(saved);}
 else{
  const results=await Promise.allSettled(tripFiles.map(f=>TravelStore.readJson(f+'?v='+TravelStore.VERSION)));
  if(results[0].status!=='fulfilled')throw Error('개편된 도쿄 일정을 처음 열 때는 인터넷 연결이 필요합니다. 저장 후에는 오프라인으로 볼 수 있어요.');
  const trip=mergeTripFiles([results[0].value]);validateTrip(trip);tripSignature=await sourceSignature(trip);state.data=trip.data;state.routeData=trip.routes;TravelStore.useSnapshot(await TravelStore.saveSnapshot(state.data,state.routeData,tripSignature,TravelStore.checkedAt(tripFiles.map(f=>f+'?v='+TravelStore.VERSION))));
  if(results.some(r=>r.status==='rejected'))TravelStore.markStale();
 }
 preparePersonalTrip();loadPass();
 for(const [dayKey,legs] of Object.entries(state.routeData.days))for(const leg of legs)if(leg)leg.dayNumber=Number(dayKey.split('-')[0]);if(!window.L)throw Error('지도 구성 요소를 불러오지 못했어요.');initMap();bindEvents();window.FlightPlayback?.init({map,pauseLocation:()=>window.RouteLocation?.pauseFollow(),prepareMap:()=>{flightPreviousProvider=tileProvider;setTiles('world',{temporary:true});},restoreMap:()=>{if(flightPreviousProvider){const previous=flightPreviousProvider;flightPreviousProvider=null;setTiles(previous,{temporary:tilePreference==='auto'});}},revealMap:()=>$('#map').scrollIntoView({block:'center',behavior:'instant'}),onManualStart:stopPlay,onManualControl:()=>stopPlay({keepFlight:true})});window.addEventListener('routebook:location-start',stopPlay);window.RouteLocation?.init({map,context:()=>({day:getDay(),variant:getVariant(),view:state.view,legs:state.routeData.days[`${state.day}-${getVariant().id}`]||[]}),selectDay:setDay,prepareMap:()=>setTiles('world')});state.selectedVariantByDay=JourneyState.load(state.data.days,journeyStorage);const initial=JourneyState.read(location.href,state.data.days,state.selectedVariantByDay);let restoredScreen=history.state?.routebook===2?history.state:null;try{const savedScreen=JSON.parse(sessionStorage.getItem('routebook-screen-snapshot-v1')||'null');if(savedScreen?.url===location.href)restoredScreen=savedScreen.snapshot;}catch(_){}if(state.incompleteData){initial.view='daily';$('#overviewView').disabled=true;}navigateScreen(initial,{history:'replace',snapshot:restoredScreen});TravelStore.status();window.RideTracker?.init({map,context:()=>({day:getDay(),variant:getVariant(),legs:state.routeData.days[`${state.day}-${getVariant().id}`]||[]}),focusProfile:focusRideProfile});if(saved)refreshTrip();window.__routebook={reloadPreferences:()=>{state.selectedVariantByDay=JourneyState.load(state.data.days,journeyStorage);loadPass();if(state.view==='overview')preserveDetails(()=>renderOverview({fit:false}));else{renderHeader();renderStops();}},state,map,getStops,setDay,setVariant,selectStop,selectLeg,showOverview,stopPlay,getLeg,dailyCost,dailyRailCost,rail:RailDepartures,focusedContext,focusedIndex,focusLeg:setFocusedLeg,command:{refreshRoutes:applyRouteFocus,allRoutes:value=>{if(value&&state.view!=='overview')showOverview();routeAll=!!value;applyRouteFocus();if(value)fitRoute();}}};try{window.TravelAssistant?.init(window.__routebook);}catch(_){console.warn('Travel assistant unavailable');}
 window.CommandCenter.init(window.__routebook);
 document.documentElement.removeAttribute('data-startup');
 $('#mapLoading').remove();
 window.PersonalSync?.init(window.__routebook);loadFlightRouteReferences().then(references=>{if(references){flightRouteReferences=references;applyFlightRouteReferences(state.routeData,references);preparePersonalTrip();refreshDistanceSummaries();if(!state.playing&&!DetailView.isOpen()&&!window.FlightPlayback?.isActive())renderMap(false);}});}
 catch(e){
  if(document.documentElement.dataset.startup){
   $('#startupErrorMessage').textContent=e.message||'KISEKI를 불러오지 못했어요.';
   document.documentElement.dataset.startup='error';
  }
  console.error(e);
 }
}
main();
