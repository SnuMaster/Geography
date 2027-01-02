'use strict';
(function(){
 const localStorage=window.AccountRecords?.storage||window.localStorage;
 const C=globalThis.CommandCore,$=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let exchangeRate=null,app,data,draft,installPrompt=null,seen=new Set(),objectURLs=[],fileRender=0,editingBooking=null;
 const context=()=>{const day=app.state.data.days.find(d=>d.n===app.state.day),variant=day.variants.find(v=>v.id===app.state.variant)||day.variants[0];return {day,variant,stops:variant.stops,legs:app.state.routeData.days[`${day.n}-${variant.id}`]||[],key:C.key(day.n,variant.id)};};
 const personal=()=>TravelAssistant.getPersonal(),name=s=>s.kind==='home'?'비공개 출발·도착지':TripPersonal.stopName(s),save=()=>{try{C.save(localStorage,data);$('#ccSaved').textContent='기기 저장 '+new Date(data.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Tokyo'})+' · '+(window.PersonalSync?.statusText()||'기기 저장')+'';return true;}catch(_){status('기기 저장 실패 · 공간·브라우저 설정을 확인하세요.');return false;}};
 function status(text){$('#ccStatus').textContent=text;}
 function note(uid){return data?.notes[uid]||'';}
 function saveNote(uid,text){
  const previous=data.notes;
  const next={...previous};
  if(text.trim())next[uid]=text;
  else delete next[uid];
  data.notes=next;
  if(!save()){data.notes=previous;return false;}
  window.dispatchEvent(new Event('routebook:notes-change'));
  return true;
 }
 function bookingNumber(key,scheduleKey){
  const record=data?.bookings[key];
  if(arguments.length<2)scheduleKey=ReservationUI.bookingNumberSlot(key)?.scheduleKey;
  return record&&scheduleKey!==null&&record.scheduleKey===scheduleKey?record.number:undefined;
 }
 function bookingNumberNeedsReview(key,scheduleKey){
  return Boolean(data?.bookings[key]?.number&&!bookingNumber(key,scheduleKey));
 }
 function storeBookingNumbers(pairs){
  const previous=data.bookings,bookings={...previous};
  const slots=new Map(ReservationUI.bookingNumberOptions().map(slot=>[slot.key,slot]));
  for(const [key,number] of pairs){
   const slot=slots.get(key);
   if(!slot||slot.scheduleKey===null)return false;
   // Importing the same code again does not confirm that an older number matches a changed ride.
   if(previous[key]?.number!==number){
    const at=previous[key]?.scheduleKey===slot.scheduleKey?previous[key]?.at||'':'';
    bookings[key]={number,at,scheduleKey:slot.scheduleKey};
   }
  }
  if(pairs.every(([key,number])=>previous[key]?.number===number))return true;
  data.bookings=bookings;
  if(!save()){data.bookings=previous;return false;}
  window.dispatchEvent(new Event('routebook:booking-numbers-change'));
  return true;
 }
 function loadBookingEditor(){
  const key=$('#ccPrivateBooking').value,record=data.bookings[key];
  editingBooking=ReservationUI.bookingNumberSlot(key)||null;
  $('#ccBookingNumber').value=record?.number||'';
  $('#ccBookingDate').value=record?.at||'';
  const schedule=editingBooking?.scheduleKey;
  $('#ccSaveBooking').disabled=!editingBooking||schedule===null;
  $('#ccBookingSchedule').textContent=schedule===null?'현재 승차 일정이 확정되면 예약번호를 연결할 수 있어요.'
   :[editingBooking?.scheduleLabel,bookingNumberNeedsReview(key,schedule)?'기존 예약번호예요. 현재 승차권과 일치하는지 확인한 뒤 저장하세요.':''].filter(Boolean).join(' · ');
 }
 function saveBookingEditor(){
  const key=$('#ccPrivateBooking').value,slot=ReservationUI.bookingNumberSlot(key);
  if(!slot||slot.scheduleKey===null)return;
  if(editingBooking?.key!==key||editingBooking.scheduleKey!==slot.scheduleKey){
   loadBookingEditor();
   $('#ccBookingSchedule').textContent='승차 일정이 바뀌었어요. 확인한 뒤 다시 저장하세요. '+$('#ccBookingSchedule').textContent;
   return;
  }
  const previous=data.bookings[key];
  data.bookings[key]={number:$('#ccBookingNumber').value,at:$('#ccBookingDate').value,scheduleKey:slot.scheduleKey};
  if(!save()){
   if(previous)data.bookings[key]=previous;else delete data.bookings[key];
   return;
  }
  loadBookingEditor();
  window.dispatchEvent(new Event('routebook:booking-numbers-change'));
 }
 function openBookingRecord(key){
  const slot=ReservationUI.bookingNumberSlot(key);
  if(!slot)return;
  records();
  const select=$('#ccPrivateBooking');
  if(!Array.from(select.options).some(option=>option.value===key))select.add(new Option(slot.name,key));
  select.value=key;
  select.closest('details').open=true;
  loadBookingEditor();
  $('#ccBookingNumber').focus();
 }
 function renderAlertSettings(){
  const header=$('#ccAlertsToggle');if(!header)return;header.removeAttribute('aria-pressed');header.dataset.alertsEnabled=String(data.alerts);header.title='여행 알림 설정 · 계획 알림 '+(data.alerts?'켜짐':'꺼짐');
  if(!$('#ccAlertsState'))return;$('#ccAlertsState').textContent=data.alerts?'켜짐 · 앱 화면이 열린 동안 계획 시각을 확인해요.':'꺼짐 · 계획 알림을 보내지 않아요.';
  const button=$('#ccAlertsEnabled');button.textContent=data.alerts?'계획 알림 끄기':'계획 알림 켜기';button.setAttribute('aria-pressed',String(data.alerts));
  const permission='Notification'in window?Notification.permission:'unsupported';$('#ccAlertsPermission').textContent=({granted:'허용됨 · 지원되는 브라우저에서 시스템 알림을 표시해요.',denied:'차단됨 · 브라우저 사이트 설정에서 변경할 수 있어요.',default:'아직 요청하지 않음 · 아래 버튼으로 요청할 수 있어요.',unsupported:'이 브라우저에서는 시스템 알림 권한을 지원하지 않아요.'})[permission]||'확인 불가';$('#ccAlertsPermissionRequest').hidden=permission!=='default';
 }

 function dialog(id){RouteUI.showDialog($('#'+id));}
 function closeDialog(id){$('#'+id).close();RouteUI.release($('#'+id));}
 function render(){if(!app)return;const c=context(),p=personal(),rows=C.compare(c.stops,c.legs,data.plans[c.key]),done=TravelAssistantCore.progress(c.stops,c.day.n,c.variant.id,p.visits),next=C.next(c.stops,data.plans[c.key],p.visits,c.day.n,c.variant.id,(c.stops[app.state.selected]||(['hotel','home'].includes(c.stops[0]?.kind)?c.stops[0]:null))?.uid),nextStop=c.stops.find(s=>s.uid===next?.uid),label=MapPlan.label(c.day,c.variant);
  const days=app.state.data.days,dateSelect=$('#ccDaySelect');
  $('.trip-summary strong').textContent=days.length+' DAYS';
  if(dateSelect.options.length!==days.length){
   dateSelect.replaceChildren(...days.map(day=>new Option(day.date+' · '+MapPlan.label(day,MapPlan.variant(day,app.state.selectedVariantByDay)).city,day.n)));
  }
  $('#ccDayNumber').textContent=String(c.day.n).padStart(2,'0');$('#ccCity').textContent=label.city;$('#ccDayDate').textContent=TripData.date(c.day.n)+' · '+c.day.weekday;$('#ccDaySelect').value=c.day.n;const option=$('#ccDaySelect').selectedOptions[0];if(option)option.textContent=c.day.date+' · '+label.city;
  $('#ccVariant').innerHTML=c.day.variants.map(v=>`<option value="${esc(v.id)}">${esc(v.label||v.title||v.id)}</option>`).join('');$('#ccVariant').value=c.variant.id;$('#ccProgress').value=done.done;$('#ccProgress').max=done.total;$('#ccProgressText').textContent=`방문 ${done.done} / ${done.total} · 남음 ${done.remaining}`;
  $('#ccNextName').textContent=nextStop?name(nextStop):'선택 장소 이후 남은 방문 없음';$('#ccNextTime').textContent=next?.time||'방문 체크를 확인하세요';$('#ccNext').disabled=!nextStop;$('#ccNext').dataset.uid=next?.uid||'';
  $('#ccPlanStatus').textContent=data.plans[c.key]?`나의 승인 조정안 · ${rows.filter(r=>!r.routeKnown).length}개 연결 경로 확인 필요 · 지도는 검증된 원본 경로`:'저장된 여행 계획 · 시각·운임은 실시간 정보가 아닙니다.';
  $('#ccTimeline').innerHTML=rows.map((r,i)=>{const s=c.stops.find(s=>s.uid===r.uid),visited=!!p.visits[TravelAssistantCore.visitKey(c.day.n,c.variant.id,r.uid)],leg=c.legs[r.legIndex-1],logo=leg?.travel?travelLogo(leg.parts[0],'leg'):'';return `<article class="cc-stop ${app.state.selected===c.stops.indexOf(s)?'selected':''}"><div class="cc-stop-line"><label><input type="checkbox" data-cc-visit="${esc(r.uid)}" ${visited?'checked':''} aria-label="${esc(name(s))} 방문 완료"></label><button type="button" data-cc-place="${esc(r.uid)}"><small>${esc(r.proposed)}${r.fixed?' · 고정':''}</small><strong>${esc(name(s))}</strong><span>체류 ${r.stayMinutes===null?'확인 필요':r.stayMinutes+'분'}${s.reservationKey?' · 예약 확인':''}</span></button></div>${i>0?`<button class="cc-leg" type="button" data-cc-leg="${r.legIndex||''}" ${!r.routeKnown?'disabled':''}>${logo}<span>↳ 이동 ${r.travelMinutes===null?'확인 필요':r.travelMinutes+'분'}${!r.routeKnown?' · 새 연결 경로 미확인':''}</span></button>`:''}</article>`;}).join('');
  $('#ccSaved').textContent=data.updatedAt?'기기 저장 '+new Date(data.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Tokyo'})+' · '+(window.PersonalSync?.statusText()||'기기 저장')+'':'개인 기록은 이 기기에 저장됩니다 · '+(window.PersonalSync?.statusText()||'기기 저장')+'';
  $('#ccUndo').disabled=!data.previous[c.key]?.length;renderAlertSettings();TravelShell.render(c,rows,nextStop);
 }
 function openPlace(uid){const c=context(),i=c.stops.findIndex(s=>s.uid===uid);if(i<0)return;if(c.stops[i].kind==='home')return status('비공개 출발·도착지의 주소와 지도 표시는 제한합니다.');if(app.state.view==='overview')app.setDay(c.day.n);app.selectStop(i,true);}
 function edit(){const c=context();draft=C.plan(c.stops,data.plans[c.key]);compare();dialog('ccPlanDialog');}
 function compare(){const c=context();$('#ccCompare').innerHTML=C.compare(c.stops,c.legs,draft).map((r,i)=>`<tr><td>${esc(r.name)}${r.fixed?'<small>고정 예약·교통·숙소</small>':''}</td><td>${r.before} · ${esc(r.original)}</td><td>${r.after} · <input data-cc-time="${i}" aria-label="${esc(r.name)} 제안 시각" value="${esc(r.proposed)}" ${r.fixed?'disabled':''}></td><td><button type="button" data-cc-move="${i}" data-delta="-1" ${i===0||r.fixed?'disabled':''} aria-label="${esc(r.name)} 위로">↑</button><button type="button" data-cc-move="${i}" data-delta="1" ${i===draft.length-1||r.fixed?'disabled':''} aria-label="${esc(r.name)} 아래로">↓</button><small>${r.routeKnown?'기존 연결':'경로 확인 필요'}</small></td></tr>`).join('');$('#ccPlanError').textContent='승인 전에는 원본과 나의 일정이 바뀌지 않습니다. 새 순서의 이동시간·영업시간은 확인 필요합니다.';}
 function clearFileLinks(){
  fileRender++;
  for(const url of objectURLs)URL.revokeObjectURL(url);
  objectURLs=[];
  $('#ccFiles').replaceChildren();
 }
 async function showFiles(){
  clearFileLinks();
  const ticket=fileRender,scope=AccountRecords.scope(),owner=$('#ccFileOwner').value;
  const values=(await AccountRecords.files(scope)).filter(f=>f.owner===owner);
  for(const f of values){
   const blob=await (await fetch(f.data)).blob();
   if(ticket!==fileRender||scope!==AccountRecords.scope())return;
   const a=document.createElement('a'),url=URL.createObjectURL(blob);
   objectURLs.push(url);
   a.textContent=f.name+' · 기기 저장';
   a.href=url;a.target='_blank';a.rel='noopener';
   $('#ccFiles').append(a);
  }
 }
 function records(){const c=context(),s=c.stops[app.state.selected]||c.stops.find(s=>s.kind!=='home');const trip=app.state.data,p=personal();const tripCosts=TravelAssistantCore.tripExpenses(trip,app.state.routeData,p.expenses,d=>JourneyState.chosen(d,app.state.selectedVariantByDay),p.removedPayments);const {items:entries}=CurrencyDisplay.travelExpenses(tripCosts,p.expenses,trip.priceDisplay);const costs=TravelAssistantCore.expenses(entries,c.day.n,p.budget),total=values=>values.JPY.toLocaleString()+'엔'+(values.KRW?' · '+values.KRW.toLocaleString()+'원':'');$('#ccBudgetComparison').textContent=`오늘 계획 교통 ${app.dailyCost().ic}엔 · 실제 지출 ${total(costs.daily)} · 전체 실제 ${total(costs.total)}. 계획 교통 외 입장료·숙소·식비는 별도입니다.`;$('#ccNotePlace').textContent=s?name(s):'선택 장소 없음';$('#ccNote').value=s?data.notes[s.uid]||'':'';$('#ccNote').dataset.uid=s?.uid||'';$('#ccFileOwner').innerHTML=`<option value="day:${c.key}">${c.day.date} 장소 사진</option>`+c.stops.filter(s=>s.kind==='food').map(s=>`<option value="place:${esc(s.uid)}">${esc(name(s))} 예약 사진</option>`).join('')+(ReservationUI.getAssistantBookings?.()||[]).map(b=>`<option value="booking:${esc(b.key)}">${esc(b.name||b.key)} 예약 문서</option>`).join('');$('#ccPrivateBooking').innerHTML='<option value="">예약 선택</option>'+(ReservationUI.bookingNumberOptions?.()||ReservationUI.getAssistantBookings?.()||[]).map(b=>`<option value="${esc(b.key)}">${esc(b.name||b.key)}</option>`).join('');loadBookingEditor();$('#ccBackupCandidate').textContent='';showFiles().catch(e=>status(e.message));dialog('ccRecordsDialog');}
 async function backup(){const payload=C.exportBackup(localStorage,await AccountRecords.files()),blob=new Blob([JSON.stringify(payload)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='routebook-personal-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('백업 파일 저장 요청 · 예약번호와 첨부가 포함되므로 개인 보관하세요.');}
 let restoreCandidate=null;
 async function restore(){if(!restoreCandidate)return;const candidate=restoreCandidate,previous=Object.fromEntries(Object.keys(candidate.storage).map(k=>[k,localStorage.getItem(k)]));try{await AccountRecords.putFiles(candidate.attachments);for(const [k,v]of Object.entries(candidate.storage))localStorage.setItem(k,v);}catch(error){for(const [k,v]of Object.entries(previous)){try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch(_){}}throw error;}location.reload();}
 function tick(){if(!app)return;$('#ccClock').textContent=new Date().toLocaleString('ko-KR',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})+' KST/JST';if(!data.alerts)return;const c=context(),p=personal(),events=C.due(c.stops,data.plans[c.key],c.day.n,c.variant.id,p.visits,data.reminders,Date.now(),c.legs);const fix=window.RouteLocation?.getFix(),leg=app.getLeg(app.focusedIndex());if(TripData.date(c.day.n)===new Date(Date.now()+9*3600000).toISOString().slice(0,10)&&fix&&fix.accuracy<=30&&Date.now()-fix.timestamp<30000)for(const [i,part]of (leg?.parts||[]).entries()){const point=part.coords?.at(-1);if(part.mode==='transfer'&&point&&TripPersonal.distance({lat:fix.lat,lng:fix.lng},{lat:point[0],lng:point[1]})<100)events.push({id:'transfer|'+leg.legId+'|'+i,title:'환승 구간 근처 · '+TripPersonal.station(part.to)+' · 현장 표지 확인',at:Date.now()});}for(const e of events){if(seen.has(e.id))continue;seen.add(e.id);status(e.title+' · 계획 기준');if('Notification'in window&&Notification.permission==='granted')navigator.serviceWorker?.ready.then(r=>r.showNotification('KISEKI',{body:e.title,tag:e.id})).catch(()=>{});}}
 function init(value){if(app)return;app=value;data=C.load(localStorage);document.body.classList.add('command-center');
  document.querySelector('meta[name=theme-color]').content='#111418';
  document.querySelector('.brand-year').textContent='JAPAN · COMMAND CENTER';document.querySelector('.trip-summary').innerHTML='<span>2027.01.08 — 01.20</span><strong></strong><time id="ccClock"></time>';
  const header=document.querySelector('.header-actions');for(const selector of ['#dailyView','#overviewView','#tripPlanBtn','#bookingChecklistBtn','#itineraryToggle','#rideToggle','#settingsBtn'])header.append($(selector));$('#itineraryToggle').textContent='원본 일정';$('#aboutBtn').hidden=true;$('#nightBtn').hidden=true;$('#shareBtn').hidden=true;document.querySelector('.workspace-toolbar').hidden=true;
  header.insertAdjacentHTML('afterbegin','<button type="button" id="ccSidebarToggle" aria-expanded="true" aria-controls="ccSidebar">☰ 일정</button>');document.querySelector('.brand').after($('#ccSidebarToggle'));header.insertAdjacentHTML('beforeend','<button type="button" id="ccRecords">기록·백업</button><button type="button" id="ccAlertsToggle" aria-pressed="false">알림</button><button type="button" id="ccInstall">앱 설치</button>');
  const side=document.querySelector('.days-sidebar');side.id='ccSidebar';side.insertAdjacentHTML('afterbegin',`<section class="cc-mission"><div class="cc-kicker">JAPAN 2027 · YOUR JOURNEY</div><div class="cc-day-heading"><span class="cc-day">DAY <b id="ccDayNumber"></b></span><div><strong id="ccCity"></strong><small id="ccDayDate"></small></div></div><label class="cc-sr" for="ccDaySelect">날짜 바로 선택</label><select id="ccDaySelect">${app.state.data.days.map(d=>`<option value="${d.n}">${d.date} · ${esc(MapPlan.label(d,d.variants.find(v=>v.id===(app.state.selectedVariantByDay[d.n]||d.variants[0].id))||d.variants[0]).city)}</option>`).join('')}</select><select id="ccVariant" aria-label="일정 변형"></select><div class="cc-progress"><span id="ccProgressText"></span><progress id="ccProgress" value="0" max="1" aria-label="방문 진행률"></progress></div></section><section class="cc-next"><small>NEXT DESTINATION</small><button id="ccNext" type="button"><strong id="ccNextName"></strong><span id="ccNextTime"></span><b aria-hidden="true">↗</b></button></section><div class="cc-timeline-heading"><strong>오늘의 타임라인</strong><button id="ccEdit" type="button">순서·시간 조정</button><button id="ccUndo" type="button">되돌리기</button></div><p id="ccPlanStatus"></p><div id="ccTimeline"></div>`);
  document.body.insertAdjacentHTML('beforeend',`<div id="ccStatus" role="status" aria-live="polite"></div><dialog id="ccPlanDialog" class="cc-dialog" aria-labelledby="ccPlanTitle"><header><h2 id="ccPlanTitle">일정 변경 전후 비교</h2><button type="button" data-cc-close="ccPlanDialog" aria-label="일정 비교 닫기">×</button></header><div class="cc-dialog-body"><button id="ccDelay" type="button">30분 지각 · 순서 유지안 계산</button><p id="ccPlanError" role="status"></p><div class="cc-table"><table><thead><tr><th>방문지</th><th>원본 순서·시각</th><th>변경 순서·시각</th><th>순서·경로 확인</th></tr></thead><tbody id="ccCompare"></tbody></table></div><button type="button" id="ccApprove" class="cc-primary">확인한 조정안만 별도 적용</button></div></dialog>
  <dialog id="ccAlertsDialog" class="cc-dialog" aria-labelledby="ccAlertsTitle"><header><h2 id="ccAlertsTitle">여행 알림 설정</h2><button type="button" data-cc-close="ccAlertsDialog" aria-label="알림 설정 닫기">×</button></header><div class="cc-dialog-body"><h3>화면 실행 중 계획 알림</h3><p id="ccAlertsState" role="status"></p><button id="ccAlertsEnabled" class="cc-primary" type="button" aria-pressed="false">계획 알림 켜기</button><h3>시스템 알림 권한</h3><p id="ccAlertsPermission" role="status"></p><button id="ccAlertsPermissionRequest" type="button">시스템 알림 권한 요청</button><h3>백그라운드·화면 잠금·앱 종료</h3><p id="ccAlertsBackground">미지원 · 앱 화면이 열려 있어야 계획 알림을 확인할 수 있어요. 시스템 알림을 허용해도 백그라운드 위치 추적이나 잠금·종료 중 알림이 켜지는 것은 아니에요.</p><p>기준: 저장된 여행 계획과 직접 설정한 알림. 실시간 철도 지연·항공 변경·재난 알림 공급원은 연결되지 않았어요.</p><button id="ccAlertsReminders" type="button">예약·체크인 알림 직접 설정</button></div></dialog>
  <dialog id="ccRecordsDialog" class="cc-dialog" aria-labelledby="ccRecordsTitle"><header><h2 id="ccRecordsTitle">개인 기록·기기 백업</h2><button type="button" data-cc-close="ccRecordsDialog" aria-label="개인 기록 닫기">×</button></header><div class="cc-dialog-body"><p id="ccSaved"></p><details><summary>경비·실제 환율</summary><button id="ccExpenses" type="button">엔화·원화 지출 기록 열기</button><button id="ccExchange" type="button">ECB 기준환율 조회</button><p id="ccExchangeStatus">환율 미조회 · 자동 환산 없음</p><label>계산할 엔화 금액<input id="ccFXAmount" type="number" min="0" max="1000000000" value="100"></label><p id="ccFXResult">실제 조회한 환율이 있어야 계산합니다.</p><p id="ccBudgetComparison"></p><button id="ccWeather" type="button">선택 날짜 날씨·대체안 확인</button><p id="ccWeatherStatus">조회한 공개 목적지만 전송 · 예보 기간 밖 일정은 예보를 만들지 않습니다.</p></details><h3 id="ccNotePlace"></h3><label>선택 장소 메모<textarea id="ccNote" maxlength="2000" rows="3"></textarea></label><button type="button" id="ccSaveNote">메모 저장</button><details><summary>예약 번호·일시 (이 기기 비공개 보관)</summary><select id="ccPrivateBooking" aria-label="개인 예약 항목"></select><label>예약 번호<input id="ccBookingNumber" maxlength="120" autocomplete="off"></label><label>예약 일시<input id="ccBookingDate" type="datetime-local"></label><p id="ccBookingSchedule" role="status"></p><button id="ccSaveBooking" type="button">확인한 개인 정보 저장</button><p>원본 예약 확정 상태는 상단 예약 체크에서 관리합니다. 이 정보는 AI에 보내지 않습니다.</p></details><details><summary>사진·탑승권·QR·예약 PDF</summary><select id="ccFileOwner" aria-label="첨부할 장소·예약"></select><input id="ccFile" type="file" accept="image/*,.heic,.heif,application/pdf"><p>큰 사진은 자동으로 줄여 저장해요. PDF는 파일당 2MB 이하, 전체 첨부는 최대 80개·총 약 45MB예요. 로그인하면 계정에 동기화하며 AI로 자동 전송하지 않습니다.</p><div id="ccFiles"></div></details><details><summary>예약·체크인 알림 직접 설정</summary><label>제목<input id="ccReminderTitle" maxlength="100" placeholder="체크인 시작"></label><label>현지 날짜·시간<input id="ccReminderAt" type="datetime-local"></label><button id="ccAddReminder" type="button">알림 저장</button><p>알림을 켜고 앱을 열어 두었을 때 확인합니다. 앱 종료·잠금 중 알림은 보장하지 않습니다.</p></details><details><summary>백업·복원</summary><p>백업에는 개인 메모·예약번호·첨부가 포함됩니다. 개인 보관하세요. GPS·API 키·로그인 코드는 포함하지 않습니다.</p><button type="button" id="ccBackup">백업 다운로드</button><input id="ccRestoreFile" type="file" accept="application/json"><p id="ccBackupCandidate" role="status"></p><button type="button" id="ccRestore" disabled>검토한 백업으로 개인 기록 덮어쓰기</button></details><details><summary>출발 준비·비상 연락처</summary><p>여권·입국 절차·eSIM·여행 보험·결제 수단은 여행비서의 준비물에서 체크할 수 있습니다.</p><button type="button" id="ccPacking">준비물·긴급 표현 열기</button><a href="https://services.digital.go.jp/en/visit-japan-web/" target="_blank" rel="noopener">일본 디지털청 Visit Japan Web 공식 안내</a><p>일본 경찰 110 · 구급/소방 119 · JNTO 050-3816-2787. 실제 긴급 상황은 공식 서비스를 먼저 이용하세요.</p><a href="https://www.japan.travel/en/plan/hotline/" target="_blank" rel="noopener">JNTO 공식 연락처</a></details></div></dialog>`);
  $('#ccSidebarToggle').setAttribute('aria-expanded',String(!document.body.classList.contains('cc-sidebar-closed')));$('#ccSidebarToggle').onclick=()=>{const closed=document.body.classList.toggle('cc-sidebar-closed');$('#ccSidebarToggle').setAttribute('aria-expanded',String(!closed));app.map.invalidateSize();};$('#ccDaySelect').onchange=e=>app.setDay(Number(e.target.value));$('#ccVariant').onchange=e=>app.setVariant(e.target.value);$('#ccNext').onclick=e=>openPlace(e.currentTarget.dataset.uid);$('#ccEdit').onclick=edit;$('#ccUndo').onclick=()=>{const c=context(),old=data.previous[c.key]?.pop();if(old===undefined)return;if(old===null)delete data.plans[c.key];else data.plans[c.key]=old;if(save())render();};
  $('#ccTimeline').onclick=e=>{const place=e.target.closest('[data-cc-place]'),leg=e.target.closest('[data-cc-leg]');if(place)openPlace(place.dataset.ccPlace);if(leg&&leg.dataset.ccLeg)app.selectLeg(Number(leg.dataset.ccLeg));};$('#ccTimeline').onchange=e=>{if(!e.target.dataset.ccVisit)return;const c=context();TravelAssistant.updatePersonal(p=>{p.visits[TravelAssistantCore.visitKey(c.day.n,c.variant.id,e.target.dataset.ccVisit)]=e.target.checked;});render();};
  $('#ccCompare').onclick=e=>{const b=e.target.closest('[data-cc-move]');if(!b)return;try{const c=context();draft=C.move(c.stops,c.legs,draft,Number(b.dataset.ccMove),Number(b.dataset.delta));compare();}catch(error){$('#ccPlanError').textContent=error.message;}};$('#ccCompare').onchange=e=>{if(e.target.dataset.ccTime!==undefined)draft[Number(e.target.dataset.ccTime)].time=e.target.value;};$('#ccDelay').onclick=()=>{const c=context(),proposal=TravelAssistantCore.adjustments(c.stops,c.legs,30,ReservationUI.getRecords())[0];draft=C.plan(c.stops,null).map(row=>{const r=proposal.rows.find(r=>r.id===row.uid);return {...row,time:r&&!r.fixed&&/^\d{2}:\d{2}/.test(r.proposed)?r.proposed:row.time};});compare();$('#ccPlanError').textContent='저장된 이동시간 기반 30분 지각안 · 고정 시각 유지 · 예약 충돌과 영업시간은 확인 필요';};$('#ccApprove').onclick=()=>{try{const c=context(),approved=C.approve(c.stops,c.legs,draft);(data.previous[c.key]??=[]).push(data.plans[c.key]||null);data.previous[c.key]=data.previous[c.key].slice(-5);data.plans[c.key]=approved;if(save()){closeDialog('ccPlanDialog');render();status('승인한 조정안을 별도로 적용했습니다. 원본·경로 좌표는 보존됩니다.');}}catch(error){$('#ccPlanError').textContent=error.message;}};
  document.addEventListener('click',e=>{const b=e.target.closest('[data-cc-close]');if(b)closeDialog(b.dataset.ccClose);});$('#ccRecords').onclick=records;$('#ccSaveNote').onclick=()=>{const field=$('#ccNote');if(field.dataset.uid)saveNote(field.dataset.uid,field.value);};$('#ccPrivateBooking').onchange=loadBookingEditor;$('#ccSaveBooking').onclick=saveBookingEditor;
  $('#ccFileOwner').onchange=()=>showFiles().catch(e=>status(e.message));
  window.addEventListener('routebook:attachments-change',()=>{if($('#ccRecordsDialog').open)showFiles().catch(e=>status(e.message));});
  $('#ccFile').onchange=async e=>{try{
   const file=e.target.files[0];if(!file)return;
   const scope=AccountRecords.scope();
   await AccountRecords.addAttachment($('#ccFileOwner').value,file,scope);
   if(scope===AccountRecords.scope())save();
  }catch(error){status(error.message);}finally{e.target.value='';}};
  $('#ccBackup').onclick=()=>backup().catch(e=>status(e.message));$('#ccRestoreFile').onchange=async e=>{restoreCandidate=null;$('#ccRestore').disabled=true;try{const file=e.target.files[0];if(!file)return;if(file.size>30*1024*1024)throw Error('30MB 이하 백업만 복원합니다.');restoreCandidate=C.parseBackup(JSON.parse(await file.text()));$('#ccBackupCandidate').textContent=`개인 저장소 ${Object.keys(restoreCandidate.storage).length}개 · 첨부 ${restoreCandidate.attachments.length}개. 아래 확인 버튼을 누르면 덮어쓰고 새로고침합니다.`;$('#ccRestore').disabled=false;}catch(error){$('#ccBackupCandidate').textContent=error.message;}};$('#ccRestore').onclick=()=>restore().catch(e=>status(e.message));$('#ccAddReminder').onclick=()=>{const title=$('#ccReminderTitle').value.trim(),at=Date.parse($('#ccReminderAt').value+':00+09:00');if(!title||!Number.isFinite(at))return status('알림 제목·날짜·시각을 입력하세요.');data.reminders.push({id:crypto.randomUUID(),title,at});save();status('현지 시각 알림을 저장했습니다. 앱을 열어 두고 알림을 켜세요.');};
  $('#ccAlertsToggle').setAttribute('aria-haspopup','dialog');$('#ccAlertsToggle').setAttribute('aria-controls','ccAlertsDialog');$('#ccAlertsToggle').onclick=()=>{renderAlertSettings();dialog('ccAlertsDialog');};
  $('#ccAlertsEnabled').onclick=()=>{data.alerts=!data.alerts;save();render();if(data.alerts)tick();};
  $('#ccAlertsPermissionRequest').onclick=async()=>{try{if('Notification'in window&&Notification.permission==='default')await Notification.requestPermission();}catch(_){status('시스템 알림 권한을 요청할 수 없어요. 브라우저 설정을 확인하세요.');}renderAlertSettings();};
  $('#ccAlertsReminders').onclick=()=>{closeDialog('ccAlertsDialog');records();const detail=$('#ccReminderTitle').closest('details');detail.open=true;detail.scrollIntoView({block:'nearest'});$('#ccReminderTitle').focus();};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderAlertSettings();});
  const convert=()=>{const amount=Number($('#ccFXAmount').value);$('#ccFXResult').textContent=exchangeRate&&Number.isFinite(amount)&&amount>=0&&amount<=1e9?`${amount.toLocaleString()}엔 ≈ ${Math.round(amount*exchangeRate.krwPerJpy).toLocaleString()}원 · ECB 참고 환산`:'실제 조회한 환율과 유효한 금액이 필요합니다.';};$('#ccFXAmount').oninput=convert;$('#ccExpenses').onclick=()=>{closeDialog('ccRecordsDialog');ExpenseUI.open();};const applyExchange=rate=>{if(!rate)return;exchangeRate=rate;convert();$('#ccExchangeStatus').textContent='100엔 = '+(rate.krwPerJpy*100).toFixed(2)+'원 · 고시 기준일 '+rate.date+' · 조회 '+rate.checkedAt+' · ECB 기준환율';};window.addEventListener('routebook:exchange',event=>applyExchange(event.detail));$('#ccExchange').onclick=async()=>{try{applyExchange(await DailyExchange.refresh({force:true}));}catch(error){$('#ccExchangeStatus').textContent=error.message;}};$('#ccWeather').onclick=async()=>{try{const c=context(),s=c.stops[app.state.selected]||c.stops.find(s=>s.kind==='sight');if(!s||s.kind==='home')throw Error('공개 관광지를 먼저 선택하세요.');const w=await TravelAssistant.external('/weather',{date:TripData.date(c.day.n),lat:s.lat,lng:s.lng});$('#ccWeatherStatus').textContent=w.status+(w.daily?' · 최고 '+w.daily.temperature_2m_max?.[0]+'℃ / 최저 '+w.daily.temperature_2m_min?.[0]+'℃ · 강수 '+w.daily.precipitation_sum?.[0]+'mm · 최대 바람 '+w.daily.wind_speed_10m_max?.[0]+(w.units?.wind_speed_10m_max||''):'')+' · 출처 '+w.source+' · 조회 '+(w.checkedAt||'확인 필요')+' · 기존 대체안: '+c.day.variants.map(v=>v.label||v.id).join(' / ');}catch(e){$('#ccWeatherStatus').textContent=e.message;if(e.authentication){closeDialog('ccRecordsDialog');TravelAssistant.openTool('연결·개인정보·사용량');}}};$('#ccPacking').onclick=()=>{closeDialog('ccRecordsDialog');TravelAssistant.openTool('경비·준비물·저장 조정안');};$('#ccInstall').onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;}else status('iPhone: Safari 공유 → 홈 화면에 추가. Android/PC: 브라우저 메뉴 → 앱 설치. 설치 기능은 브라우저 지원에 따릅니다.');};
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});const safety=document.createElement('section');safety.className='cc-safety';safety.innerHTML='<h3>기상·재난·운행 확인</h3><p>실시간 철도 지연·항공 변경·재난 푸시 공급원은 미연결입니다. 아래 공식 자료에서 확인하세요.</p><a href="https://www.jma.go.jp/bosai/" target="_blank" rel="noopener">일본 기상청 방재 정보 ↗</a><p>앱 알림은 화면을 열어 둔 동안의 계획 기준이며, 앱 종료·휴대폰 잠금 중에는 보장하지 않습니다.</p>';$('#noticeDialog').append(safety);for(const event of ['routebook:state','routebook:personal-change','routebook:reservation-change'])window.addEventListener(event,render);TravelShell.init({app,context,data,personal,name,save,status});tick();setInterval(tick,30000);render();
 }
 window.CommandCenter={init,reloadPersonal:()=>{data=C.load(localStorage);draft=null;clearFileLinks();document.querySelector('#ccNote').value='';$('#ccPrivateBooking').value='';loadBookingEditor();render();window.dispatchEvent(new Event('routebook:booking-numbers-change'));},note,saveNote,bookingNumber,bookingNumberNeedsReview,storeBookingNumbers,openBookingRecord,routeVisible:item=>!item.private,approved:(day,variant)=>app?data.plans[day!==undefined?C.key(day,variant):context().key]||null:null,refresh:render};
})();
