'use strict';
// Trip-day first screen, cancellation deadlines and phone calendar export. All times are Japan time (same offset as Korea).
(function(root){
 const YEAR='2027-',iso=day=>YEAR+day.date.replace('/','-'),FLIGHT=/(\d{1,2})\/(\d{1,2}) (\d\d:\d\d) → (\d\d:\d\d)/;
 const mins=t=>/^\d\d:\d\d$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
 const night=t=>{const m=mins(t);return m===null?null:m<240?m+1440:m;};
 const stamp=(date,time)=>Date.parse(`${date}T${time}:00+09:00`);
 const stopsOf=day=>day.variants[0].stops,bookingOf=s=>[s.diningBooking,s.visitBooking].find(b=>b?.status==='confirmed');
 // After midnight still belongs to the evening before, except on the flight day.
 function tripDay(days,now){
  const real=new Date(now+9*3600000).toISOString(),last=days.at(-1);
  if(real.slice(0,10)===iso(last))return {day:last,minute:mins(real.slice(11,16))};
  const shifted=new Date(now+5*3600000).toISOString().slice(0,10),day=days.find(d=>iso(d)===shifted);
  return day?{day,minute:night(real.slice(11,16))}:null;
 }
 function indexAt(day,minute){const stops=stopsOf(day),clock=day.n===13?mins:night;let found=0;stops.forEach((s,i)=>{const m=clock(s.start);if(m!==null&&m<=minute)found=i;});return Math.min(found,stops.length-1);}
 function step(day,legs,index,minute){
  const stops=stopsOf(day),here=stops[index],next=stops[index+1]||null,leg=next?legs?.[index]||null:null,clock=day.n===13?mins:night;
  if(!next)return {here,next:null};
  const boarding=(day.railOrders||[]).find(o=>here.kind==='station'&&o.departure?.time===here.end)||null,order=boarding||(day.railOrders||[]).find(o=>leg&&o.leg===leg.legIndex)||null;
  let leave=clock(here.end),label=here.end;
  if(leave===null){const t=here.kind==='event'?day.lastTrain?.leaveBy:null;leave=clock(t);label=t||null;}
  const booking=bookingOf(next),arrive=clock(next.start),moving=leave!==null&&arrive!==null&&minute>leave&&minute<=arrive&&here.kind!=='event';
  return {here,next,leg,order,boarding:!!boarding,moving,toArrive:arrive===null?null:arrive-minute,leave,leaveLabel:label,left:leave===null?null:leave-minute,exit:leg?.exit||null,booked:booking?booking.checkIn||booking.arrival?.slice(11,16):next.eventBooking?.doors||null,then:stops.slice(index+2,index+4)};
 }
 function deadlines(days,lodging){
  const dated=[],unknown=[];
  for(const day of days)for(const s of stopsOf(day)){const b=bookingOf(s);if(!b)continue;const c=b.cancellation,row={name:s.name,day:day.n,visit:`${Number(day.date.slice(0,2))}/${Number(day.date.slice(3))} ${b.arrival.slice(11,16)}`,provider:b.provider};if(c?.at)dated.push({...row,at:Date.parse(c.at+':00+09:00'),label:c.at,after:c.after,soft:!!c.soft});else unknown.push(row);}
  if(lodging){const c=lodging.cancellation,row={name:lodging.name,day:lodging.day||1,visit:'1/8~1/19',provider:'아고다'};if(c?.at)dated.push({...row,at:Date.parse(c.at+':00+09:00'),label:c.at,after:c.after,soft:false});else unknown.push(row);}
  return {dated:dated.sort((a,b)=>a.at-b.at),unknown};
 }
 const due=(list,now)=>list.dated.filter(x=>x.at>=now&&x.at-now<=24*3600000).sort((a,b)=>a.soft-b.soft||a.at-b.at);
 const when=label=>{const [d,t]=label.split('T');return `${Number(d.slice(5,7))}/${Number(d.slice(8))} ${t}`;};
 function calendar(days,lodging){
  const out=[],used={},add=(id,title,start,end,place,note,alarms)=>out.push({id:(used[id]=(used[id]||0)+1)>1?id+'-'+used[id]:id,title,start,end:Math.max(end||0,start+15*60000),place,note,alarms});
  for(const day of days){const date=iso(day);
   for(const b of day.travelBookings||[]){const m=FLIGHT.exec(b.date);if(m)add(b.key,b.name,stamp(date,m[3]),stamp(date,m[4]),'',b.key.startsWith('flight')?'공항에는 2시간 전까지':'',b.key.startsWith('flight')?[1440,180]:[60]);}
   for(const o of day.railOrders||[])add(`rail-${day.n}-${o.leg}`,`${o.service} · ${o.departure.station} → ${o.arrival.station}`,stamp(date,o.departure.time),stamp(date,o.arrival.time),o.departure.station,[o.departure.platform&&o.departure.platform+'번 승강장',o.seat].filter(Boolean).join(' · '),[60,20]);
   for(const s of stopsOf(day)){const b=bookingOf(s);
    if(b){const t=[b.checkIn,b.arrival.slice(11,16)].filter(Boolean).sort()[0];add('booking-'+s.uid,`${s.name} 예약`,stamp(date,t),mins(s.end)>mins(t)?stamp(date,s.end):0,[s.jp,s.address].filter(Boolean).join(' '),[b.partySize&&b.partySize+'명',b.provider,s.bring&&'챙길 것: '+s.bring].filter(Boolean).join(' · '),[90,30]);}
    if(s.eventBooking)add('event-'+s.uid,s.name,stamp(date,s.eventBooking.doors),stamp(date,'21:00'),[s.jp,s.address].join(' '),`입장 ${s.eventBooking.doors} · 공연 ${s.eventBooking.starts} · 끝나는 시각 미공개 · 챙길 것: ${s.bring||'티켓'}`,[60,30]);}
  }
  for(const x of deadlines(days,lodging).dated.filter(x=>!x.soft))add('cancel-'+x.day+'-'+x.label.replace(/\D/g,''),`취소 마감 · ${x.name}`,x.at-15*60000,x.at,'',`${x.after} · ${x.provider}`,[1440,180]);
  if(lodging?.autoPayment)add('pay-hotel','호텔 자동 결제일 · '+lodging.autoPayment.provider,stamp(lodging.autoPayment.date,'09:00'),0,'',lodging.autoPayment.note,[1440,60]);
  return out.sort((a,b)=>a.start-b.start);
 }
 const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',text=v=>String(v||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
 function fold(line){const out=[];let part='',size=0;for(const c of line){const n=c.codePointAt(0)<128?1:c.codePointAt(0)<2048?2:c.codePointAt(0)<65536?3:4;if(size+n>73){out.push(part);part=' ';size=1;}part+=c;size+=n;}out.push(part);return out.join('\r\n');}
 function ics(events,now){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//KISEKI//Japan 2027//KO','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:도쿄 여행'];
  for(const e of events){lines.push('BEGIN:VEVENT','UID:'+e.id+'@kiseki-japan-2027','DTSTAMP:'+utc(now),'DTSTART:'+utc(e.start),'DTEND:'+utc(e.end),'SUMMARY:'+text(e.title));if(e.place)lines.push('LOCATION:'+text(e.place));if(e.note)lines.push('DESCRIPTION:'+text(e.note));for(const m of e.alarms)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+text(e.title),'TRIGGER:-PT'+m+'M','END:VALARM');lines.push('END:VEVENT');}
  lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
 }
 const core={tripDay,indexAt,step,deadlines,due,when,calendar,ics,night};
 if(typeof module==='object'&&module.exports){module.exports=core;return;}
 const $=id=>document.getElementById(id),el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=value;return n;};
 const button=(label,fn,cls)=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;};
 // ?now=2027-01-14T13:00 previews a moment of the trip.
 const asked=/^2027-01-\d\dT\d\d:\d\d$/.exec(new URL(performance.getEntriesByType('navigation')[0]?.name||location.href).searchParams.get('now')||'')?.[0],shift=asked?Date.parse(asked+':00+09:00')-Date.now():0;
 const now=()=>Date.now()+shift,data=()=>window.__routebook?.state.data,legsOf=day=>window.__routebook?.state.routeData?.days?.[day.n+'-'+day.variants[0].id]||[];
 let selected=null,preview=false,offset=0,lastBase=null,started=false;
 const left=m=>m<0?`${-m}분 지남`:m<60?`${m}분 남음`:`${Math.floor(m/60)}시간 ${m%60?m%60+'분 ':''}남음`;
 function dueBanner(){const list=data()&&due(deadlines(data().days,data().lodgingBooking),now());if(!list?.length)return null;const x=list[0],b=button('',openDeadlines,'due-banner');b.append(el('b',null,`취소 마감 ${when(x.label)}`),el('span',null,x.name+(list.length>1?` 외 ${list.length-1}건`:'')));return b;}
 function ensurePanel(){
  let p=$('nowPanel');if(p)return p;const map=document.querySelector('.map-panel');if(!map)return null;
  p=el('section','now-panel');p.id='nowPanel';p.hidden=true;p.setAttribute('aria-label','지금 할 일');const chip=button('지금 할 일',()=>openNow(),'now-chip');chip.id='nowChip';chip.hidden=true;map.append(p,chip);return p;
 }
 // The itinerary behind this screen follows the calendar, also when the app stays open past midnight.
 const isToday=n=>!!data()&&tripDay(data().days,now())?.day.n===n;
 function showToday(){const live=data()&&tripDay(data().days,now()),current=window.__routebook?.state.day;if(live&&current!==live.day.n&&typeof navigateScreen==='function')navigateScreen({day:live.day.n,variant:live.day.variants[0].id,view:'daily'});}
 function closeNow(){const p=$('nowPanel');if(p)p.hidden=true;
  // The map opens on the ride this screen was talking about, not on the first one of the day.
  const live=!preview&&data()&&tripDay(data().days,now());if(live){showToday();const at=Math.max(0,indexAt(live.day,live.minute)+offset)+1;if(at<stopsOf(live.day).length&&typeof setFocusedLeg==='function'){setFocusedLeg(at,{fit:true});}}syncChip();$('nowChip')?.focus({preventScroll:true});}
 function syncChip(){const chip=$('nowChip');if(chip)chip.hidden=!$('nowPanel')?.hidden||!data()||!tripDay(data().days,now());}
 function openNow(){if(!ensurePanel()||!data())return;preview=!tripDay(data().days,now());offset=0;lastBase=null;if(preview&&window.ItineraryDrawer?.isOpen()||matchMedia('(max-width:699px)').matches)window.ItineraryDrawer?.close({restore:false});$('nowPanel').hidden=false;drawNow();syncChip();$('nowPanel').querySelector('button')?.focus({preventScroll:true});}
 function drawNow(){
  const p=$('nowPanel');if(!p||p.hidden||!data())return;
  let live=tripDay(data().days,now());if(live)preview=false;if(!live){if(!preview){p.hidden=true;return;}const day=selected||data().days[0],first=night(stopsOf(day)[0].end);live={day,minute:first===null?480:first-10};}
  const {day,minute}=live,stops=stopsOf(day),base=indexAt(day,minute);if(lastBase!==null&&lastBase!==day.n+':'+base)offset=0;lastBase=day.n+':'+base;
  const index=Math.max(0,Math.min(stops.length-1,base+offset)),s=step(day,legsOf(day),index,minute),out=[];
  const head=el('header','now-head');head.append(el('span',null,preview?`미리 보기 · ${day.date} ${day.weekday}`:`${day.date} ${day.weekday} · ${String(Math.floor(minute/60)%24).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`),button('지도 보기',closeNow));out.push(head);
  const banner=dueBanner();if(banner)out.push(banner);
  out.push(el('p','now-here',s.moving&&!offset?`이동 중 · ${s.here.name}에서 출발`:`${offset?'':'지금 '}${s.here.name}${s.here.end?` · ${s.here.end}까지`:''}`));
  if(!s.next){out.push(el('h2','now-next',day.n===13?'여행 끝':day.n===12?'01:55 피치항공 MM809':'오늘 일정 끝'));const next=data().days.find(d=>d.n===day.n+1),a=next&&stopsOf(next);if(a&&day.n<12)out.push(el('p','now-tomorrow',`내일 ${a[0].end}에 나가기 · ${a[1].name}`));}
  else{
   if(s.moving&&!offset){const t=el('p','now-leave');t.append(el('b',null,s.next.start),el('span',null,'도착 예정'),el('em',null,left(s.toArrive)));out.push(t);}
   else if(s.leaveLabel){const t=el('p','now-leave');t.append(el('b',null,s.leaveLabel),el('span',null,s.boarding?(day.n===13?'출발':'열차 출발'):s.here.kind==='event'?'까지 나가기 (막차)':s.here.kind==='airport'&&day.n!==1||s.here.kind==='bus'?'출발':'에 나가기'));if(!offset&&!preview)t.append(el('em',s.left<0?'is-late':null,left(s.left)));out.push(t);}
   const target=el('div','now-target');target.append(el('small',null,'다음'),el('h2','now-next',s.next.name),el('p',null,[s.next.start&&!(s.moving&&!offset)&&s.next.start+' 도착',s.booked&&(s.next.eventBooking?`${s.booked} 입장 · ${s.next.eventBooking.starts} 공연`:s.next.visitBooking?.checkIn?s.booked+'까지 접수':s.booked+' 예약')].filter(Boolean).join(' · ')));if(s.next.bring)target.append(el('p','now-bring','챙길 것: '+s.next.bring));out.push(target);
   if(s.order){const o=el('div','now-train');o.append(el('b',null,`${s.order.departure.time} ${s.order.service}`),el('span',null,[s.order.departure.platform&&s.order.departure.platform+'번 승강장',s.order.seat].filter(Boolean).join(' · ')),el('span',null,`${s.boarding?'':s.order.departure.station+'에서 탑승 · '}${s.order.arrival.time} ${s.order.arrival.station} 도착`));out.push(o);}
   if(s.leg&&!s.boarding){const o=el('div','now-train'),line=s.leg.summary||'도보';o.append(el('b',null,line),el('span',null,`${s.leg.durationLabel||''}`));const live=typeof TransitCard!=='undefined'&&window.LiveDelay?.html(TransitCard.model(s.leg).rides);if(live)o.insertAdjacentHTML('beforeend',live);out.push(o);}
   if(s.exit){const x=el('div','now-exit');x.append(el('small',null,s.exit.station+'역에서'),el('b',null,exitName(s.exit)),el('span',null,s.exit.hint));out.push(x);}
   const actions=el('div','now-actions'),go=el('a',null,'길찾기');go.href=`https://www.google.com/maps/dir/?api=1&destination=${s.next.lat},${s.next.lng}&travelmode=${(s.leg?.parts||[]).every(x=>x.mode==='walk')&&s.leg?'walking':'transit'}`;go.target='_blank';go.rel='noopener noreferrer';actions.append(go);
   if(day.n<13)actions.append(button('늦었을 때',()=>window.DayHelp.show('late',day,legsOf(day))));actions.append(button('일본어 카드',()=>window.DayHelp.show('cards',day,legsOf(day))));out.push(actions);
   if(s.then.length){const list=el('ol','now-then');for(const x of s.then){const li=el('li');li.append(el('time',null,x.start||''),el('span',null,x.name));list.append(li);}out.push(list);}
  }
  const nav=el('div','now-nav'),back=button('‹ 이전',()=>{offset--;drawNow();}),forward=button('다음 ›',()=>{offset++;drawNow();});back.disabled=index===0;forward.disabled=index>=stops.length-1;nav.append(back);if(offset)nav.append(button('지금으로',()=>{offset=0;drawNow();}));nav.append(forward);out.push(nav);p.replaceChildren(...out);
 }
 const exitName=x=>/^[A-Z]?\d+[a-z]?번?$/.test(x.label)?x.label.replace(/번$/,'')+'번 출구':x.label;
 function openDeadlines(){
  const {d,body}=window.DayHelp.dialog('deadlineDialog','취소 마감'),list=deadlines(data().days,data().lodgingBooking),t=now(),rows=el('ol','deadline-list');
  for(const x of list.dated){const li=el('li',x.at<t?'is-past':x.at-t<=86400000?'is-due':null);li.append(el('b',null,when(x.label)+(x.soft?'까지 권장':'까지')),el('span',null,x.name),el('small',null,`${x.visit}${x.visit.includes('~')?' 숙박':' 방문'} · ${x.provider} · ${x.after}`));rows.append(li);}
  const unknown=el('ul','deadline-list');for(const x of list.unknown){const li=el('li');li.append(el('b',null,x.visit),el('span',null,x.name),el('small',null,x.provider||'예약처 확인'));unknown.append(li);}
  body.append(el('p','day-help-note','일본 시간 기준이에요. 취소는 예약한 곳에서 직접 해야 해요.'),rows,...(data().lodgingBooking?.autoPayment?[el('p','day-help-note',`호텔 요금은 1/5에 ${data().lodgingBooking.autoPayment.note}`)]:[]),...(unknown.childNodes.length?[el('h3',null,'마감을 모르는 예약 · 예약 화면에서 확인'),unknown]:[]));RouteUI.showDialog(d);
 }
 function openCalendar(){
  const {d,body}=window.DayHelp.dialog('calendarDialog','폰 캘린더'),events=calendar(data().days,data().lodgingBooking),count=k=>events.filter(e=>e.id.startsWith(k)).length;
  body.append(el('p',null,`예약 ${count('booking')+count('event')}개, 열차 ${count('rail')}개, 비행기·버스 ${events.length-count('booking')-count('event')-count('rail')-count('cancel')-count('pay')}개, 호텔 결제일, 취소 마감 ${count('cancel')}개를 알림과 함께 넣어요.`));
  body.append(button('캘린더 파일 받기',()=>{const url=URL.createObjectURL(new Blob([ics(events,Date.now())],{type:'text/calendar;charset=utf-8'})),a=el('a');a.href=url;a.download='kiseki-tokyo-2027.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);},'late-card'),el('p','day-help-note','받은 파일을 열고 캘린더 앱을 고르면 돼요. 일정이 바뀌면 자동으로 안 바뀌니 출국 전날 한 번만 넣는 게 편해요.'));RouteUI.showDialog(d);
 }
 function exitHtml(leg){const x=leg?.exit;if(!x)return '';const h=v=>String(v||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));return `<div class="leg-exit"><b>${h(exitName(x))}</b><span>${h(x.station)}역 · ${h(x.hint)}</span></div>`;}
 function render(day){
  selected=day;const box=$('dayHelp');if(!box)return;$('dueBox')?.remove();const banner=dueBanner();if(banner){banner.id='dueBox';box.before(banner);}
  const bar=box.querySelector('.day-help-buttons');bar.append(button('지금 할 일',openNow),button('취소 마감',openDeadlines),button('폰 캘린더',openCalendar));
  drawNow();
  if(!started){started=true;setTimeout(()=>{ensurePanel();if(data()&&tripDay(data().days,now())){if(performance.getEntriesByType('navigation')[0]?.type!=='reload')showToday();openNow();}},0);setInterval(drawNow,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){drawNow();syncChip();}});}
 }
 window.TripNow={render,isToday,openNow,openDeadlines,openCalendar,exitHtml};
})(typeof window==='undefined'?globalThis:window);
