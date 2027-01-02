'use strict';
(function(root,factory){const common=typeof module==='object'&&module.exports;const api=factory(common?require('./data-model'):root.TripData,common?require('./personal-trip'):root.TripPersonal);if(common)module.exports=api;else root.TravelAssistantCore=api;})(globalThis,function(T,Personal){
 const STORE='routebook-assistant-v1',categories=['식비','교통비','입장료','쇼핑','기타','항공료','숙박비','선박료'];
 const preparationCategory='여행 준비용품';
 const packing=['여권','교통권','충전기','보조배터리','예약 확인','필수 서류','Visit Japan Web 입국 절차 확인','eSIM·로밍 개통 확인','결제 카드·현금 확인','여행 보험','상비약','겨울 외투','인스탁스 카메라·필름·AA 건전지','쓰레기용 작은 비닐봉지','LP 보호용 판지·단단한 봉투'];
 function dayBudget(day,values){if(!Number.isInteger(day)||day<1||day>22||!values||typeof values!=='object'||Array.isArray(values))throw Error('예산 날짜·금액을 확인하세요.');const result={};for(const currency of ['JPY','KRW']){const value=values[currency];if(value===undefined||value===null||typeof value==='string'&&!value.trim())continue;if(!['number','string'].includes(typeof value))throw Error('예산은 0~100,000,000 사이의 정수로 입력하세요.');const amount=Number(value);if(!Number.isSafeInteger(amount)||amount<0||amount>100000000)throw Error('예산은 0~100,000,000 사이의 정수로 입력하세요.');result[currency]=amount;}return result;}
 function cleanDayBudgets(value){const result={};if(!value||typeof value!=='object'||Array.isArray(value))return result;for(const [key,budget]of Object.entries(value)){const day=Number(key);if(String(day)!==key)continue;try{const clean=dayBudget(day,budget);if(Object.keys(clean).length)result[key]=clean;}catch(_){}}return result;}
 function load(storage){try{const v=JSON.parse(storage.getItem(STORE)||'{}');return {visits:v.visits||{},expenses:Array.isArray(v.expenses)?v.expenses:[],removedPayments:Array.isArray(v.removedPayments)?v.removedPayments.filter(key=>typeof key==='string'):[],packing:v.packing||{},adjustments:v.adjustments||[],budget:v.budget||{JPY:0,KRW:0},dailyBudgets:cleanDayBudgets(v.dailyBudgets)};}catch(_){return {visits:{},expenses:[],removedPayments:[],packing:{},adjustments:[],budget:{JPY:0,KRW:0},dailyBudgets:{}};}}
 function save(storage,value){storage.setItem(STORE,JSON.stringify(value));}
 const visitKey=(day,variant,uid)=>`${day}|${variant}|${uid}`;
 function progress(stops,day,variant,records){const done=stops.filter(s=>records[visitKey(day,variant,s.uid)]===true).length;return {done,remaining:stops.length-done,total:stops.length};}
 function next(stops,day,variant,records,start=0){return stops.slice(start).find(s=>!records[visitKey(day,variant,s.uid)])||null;}
 // All external context uses this whitelist. Never spread source stops, routes or reservation records.
 function publicStop(s){if(!s)return null;return {id:s.uid,name:s.kind==='home'?'비공개 출발·도착지':s.name,jp:s.kind==='home'?undefined:s.jp,time:s.time,kind:s.kind,reservationKey:s.reservationKey||null};}
 function stationLabel(part,value,station){const label=station(value)||'',kr=part.coords?.[0]?.[1]<130&&part.coords?.[0]?.[0]>34;return !kr&&['rail','metro'].includes(part.mode)&&label&&!/[（(][\u3040-\u30ff\u3400-\u9fff]/.test(label)?label+' (日本語 확인 필요)':label;}
 function route(leg,station=x=>x){if(!leg)return null;return {id:leg.legId,index:leg.legIndex,status:'저장된 여행 계획',realtime:'실시간 정보 미지원',departureAt:leg.departureAt,arrivalAt:leg.arrivalAt,durationMinutes:leg.durationMinutes??null,durationLabel:leg.durationLabel,walkDistanceM:leg.walkDistanceM??null,fare:leg.fare?{min:leg.fare.min,max:leg.fare.max,currency:leg.fare.currency,status:leg.fare.status,checkedAt:leg.fare.checkedAt,sources:(leg.fare.sources||[]).filter(x=>typeof x==='string').slice(0,2)}:null,parts:(leg.parts||[]).map(p=>({mode:p.mode,line:p.line,from:stationLabel(p,p.from,station),to:stationLabel(p,p.to,station),durationMinutes:p.durationMinutes,source:p.source||null,geometry:p.geometry?.label})),travel:leg.travel?{operator:leg.travel.operator,depart:leg.travel.depart,arrive:leg.travel.arrive,source:leg.travel.source,notice:leg.travel.notice}:null};}
 function context({day,variant,selected,leg,records,personal,online,now=Date.now(),station}){const stops=variant.stops,n=next(stops,day.n,variant.id,personal.visits,Math.max(0,selected+1));return {day:day.n,variant:variant.id,date:T.date(day.n),localTime:new Date(now+9*3600000).toISOString().slice(0,19)+'+09:00',online,selected:publicStop(stops[selected]),next:publicStop(n),progress:progress(stops,day.n,variant.id,personal.visits),stops:stops.map(publicStop),route:leg&&variant.stops.some(s=>s.kind==='home'&&(s.uid===leg.fromUid||s.uid===leg.toUid))?{id:leg.legId,status:'비공개 출발·도착 구간'}:route(leg,station),bookings:[...new Set(stops.map(s=>s.reservationKey).filter(Boolean))].map(key=>({key,status:records[key]?.status||'미신청',time:records[key]?.time||null,confirmed:['예약완료','티켓 확보'].includes(records[key]?.status)}))};}
 function stayRange(x){const a=x?.allocation;return x?.category==='숙박비'&&a&&Number.isInteger(a.startDay)&&Number.isInteger(a.endDay)&&a.startDay>=1&&a.endDay<=23&&a.endDay>a.startDay&&x.day===a.startDay&&Number.isSafeInteger(x.amount)&&x.amount>=0?a:null;}
 // A stay is one payment. Distribute integer currency units over its nights without losing the remainder.
 function expenseOnDay(x,day){const a=stayRange(x);if(!a)return x.day===day?x.amount:0;if(day<a.startDay||day>=a.endDay)return 0;const nights=a.endDay-a.startDay;return Math.floor(x.amount/nights)+(day-a.startDay<x.amount%nights?1:0);}
 function dayExpenses(items,day){return items.filter(x=>{const a=stayRange(x);return a?day>=a.startDay&&day<a.endDay:x.day===day;}).map(x=>({...x,amount:expenseOnDay(x,day),...(stayRange(x)?{paymentAmount:x.amount}:{} )}));}
 function tripExpenses(data,routes,recorded,selectedVariant,removedPayments=[]){
  const paid=[],estimates=[],paymentRecords=new Map(),removed=new Set(removedPayments);
  for(const item of data.prepaidCosts||[]){
   const paymentKey='prepaid:'+item.id,record={prepaidSourceId:item.id,paymentKey,keepWon:item.keepWon};
   // An explicit correction keeps the prepaid ID even if its date, currency or amount changes.
   const replacement=recorded.find(saved=>saved.id===item.id)||recorded.find(saved=>{
    if(saved.currency!==item.currency||saved.amount!==item.amount)return false;
    if(item.itinerary&&saved.itinerary&&saved.day===item.day
     &&saved.itinerary.type===item.itinerary.type&&saved.itinerary.variant===item.itinerary.variant
     &&saved.itinerary.uid===item.itinerary.uid)return true;
    if(saved.category!==item.category)return false;
    const range=stayRange(item),savedRange=stayRange(saved);
    if(range)return savedRange?.startDay===range.startDay&&savedRange.endDay===range.endDay;
    return saved.day===item.day&&saved.memo===item.memo;
   });
   if(replacement)paymentRecords.set(replacement.id,record);
   else if(!removed.has(paymentKey))paid.push({...item,tripPayment:true,...record});
  }
  const findRecord=(day,variant,uid)=>recorded.find(item=>item.day===day&&item.itinerary?.variant===variant&&item.itinerary.type==='leg'&&item.itinerary.uid===uid);
  for(const day of data.days){
   const variant=selectedVariant(day);
   for(const leg of routes?.days?.[day.n+'-'+variant]||[]){
    if(!leg)continue;
    const fare=leg.fare,purchase=fare?.purchase,uid=leg.expenseUid||leg.legId;
    const paymentKey='route:'+day.n+':'+variant+':'+uid;
    const record=findRecord(day.n,variant,uid)||findRecord(day.n,variant,leg.legId);
    if(record){
     if(!paymentRecords.has(record.id)){
      if(purchase)paymentRecords.set(record.id,{paymentKey,keepWon:purchase.keepWon});
      else if(fare?.purchaseQuote?.keepWon)paymentRecords.set(record.id,{keepWon:true});
     }
     continue;
    }
    if(purchase){
     if(!removed.has(paymentKey))paid.push({id:'trip-paid-'+leg.legId,day:day.n,amount:purchase.amount,currency:purchase.currency,category:purchase.category,memo:purchase.label,tripPayment:true,paymentKey,itinerary:{variant,type:'leg',uid},...(purchase.keepWon?{keepWon:true}:{})});
    }
    else if(fare?.status==='publishedTariff'&&leg.parts.some(part=>part.mode==='bus'))estimates.push({day:day.n,memo:leg.summary,amount:fare.min,currency:fare.currency});
   }
  }
  return {items:[...paid,...recorded.map(item=>{
   const payment=paymentRecords.get(item.id);
   if(!payment)return item;
   return {...item,...(payment.paymentKey?{tripPayment:true,paymentKey:payment.paymentKey}:{}),...(payment.prepaidSourceId?{prepaidSourceId:payment.prepaidSourceId}:{}),...(payment.keepWon?{keepWon:true}:{})};
  })],estimates};
 }
 // Store the source key so removing a payment also suppresses its imported copy.
 function deleteExpense(personal,entry){
  personal.expenses=personal.expenses.filter(saved=>saved.id!==entry.id);
  if(entry.paymentKey&&!personal.removedPayments.includes(entry.paymentKey))personal.removedPayments.push(entry.paymentKey);
 }
 function expenses(items,day,budget={}){const sums={JPY:0,KRW:0},daily={JPY:0,KRW:0};for(const x of items)if(['JPY','KRW'].includes(x.currency)&&Number.isFinite(x.amount)&&x.amount>=0){sums[x.currency]+=x.amount;daily[x.currency]+=expenseOnDay(x,day);}return {total:sums,daily,remaining:{JPY:(budget.JPY||0)-sums.JPY,KRW:(budget.KRW||0)-sums.KRW}};}
 function lodgingExpense(startDay,endDay,currency,amount,memo=''){if(!Number.isInteger(endDay)||endDay>23||endDay<=startDay)throw Error('체크아웃은 체크인 다음 날짜부터 선택하세요.');const entry=expense(startDay,currency,amount,'숙박비',memo);entry.allocation={startDay,endDay};return entry;}
 function expense(day,currency,amount,category,memo='',allowZero=false){
  const preparation=day===0;
  const validDay=preparation?category===preparationCategory:Number.isInteger(day)&&day>=1&&day<=22&&categories.includes(category);
  amount=Number(amount);
  if(!validDay||!['JPY','KRW'].includes(currency)||!Number.isSafeInteger(amount)||amount<(allowZero?0:1)||amount>100000000)throw Error('날짜·통화·정수 금액·분류를 확인하세요.');
  if(typeof memo!=='string'||memo.trim().length>200)throw Error('지출 메모는 200자 이하로 입력하세요.');
  memo=memo.trim();
  return {id:globalThis.crypto.randomUUID(),day,currency,amount,category,...(preparation?{keepWon:true}:{}),...(memo?{memo}:{})};
 }
 // One editable actual payment per itinerary item; replacement never duplicates totals.
 function itineraryExpense(items,ref,currency,value,category,memo=''){
  if(!ref||!Number.isInteger(ref.day)||ref.day<1||ref.day>22||!['stop','leg'].includes(ref.type)||![ref.variant,ref.uid].every(v=>typeof v==='string'&&v.length>0&&v.length<=160))throw Error('일정 항목을 확인하세요.');
  const matches=e=>e.day===ref.day&&e.itinerary?.variant===ref.variant&&e.itinerary.type===ref.type&&e.itinerary.uid===ref.uid,old=items.find(matches),others=items.filter(e=>!matches(e));
  if(typeof value==='string'&&!value.trim())return others;
  if(!['number','string'].includes(typeof value)||!Number.isSafeInteger(Number(value))||Number(value)<0)throw Error('실제 비용은 0~100,000,000 사이의 정수로 입력하세요.');
  const entry=expense(ref.day,currency,value,category,memo,true);entry.itinerary={variant:ref.variant,type:ref.type,uid:ref.uid};if(old)entry.id=old.id;return [...others,entry];
 }
 function adjustments(stops,legs,minutes,records,start=0){
  if(!Number.isInteger(minutes)||minutes<1||minutes>720)throw Error('지연은 1~720분으로 입력하세요.');
  return ['순서 유지','체류 단축','선택 방문 생략'].map((label,option)=>{let previousEnd=null,skipped=false;
   const rows=stops.slice(start).map((s,j)=>{const i=start+j,t=T.interval(s),planned=T.minutes(t.start),end=T.minutes(t.end),travel=legs[i-1]?.durationMinutes??null,fixed=!!s.reservationKey||['airport','port','station'].includes(s.kind)||!!legs[i]?.travel||!!legs[i-1]?.travel||['flight','ferry'].includes(s.modeFromPrevious),unknown=planned===null||(j>0&&(previousEnd===null||!Number.isFinite(travel))),earliest=planned===null?null:j===0?planned+minutes:unknown?null:Math.max(planned,previousEnd+travel),duration=planned!==null&&end!==null?Math.max(0,end-planned):null,skip=option===2&&!fixed&&!skipped&&j>0&&s.kind==='sight';
    if(skip)skipped=true;
    const stay=duration===null?null:skip?0:!fixed&&option===1?Math.max(0,duration-Math.min(15,Math.floor(duration/3))):duration;
    const shift=earliest===null?null:Math.max(0,earliest-planned),conflict=fixed&&shift>0;
    let proposed=fixed?s.time:'계산 불가 · 날짜 경계/시각 미확정';
    if(!fixed&&earliest!==null&&T.formatTime(earliest)){const finish=stay===null?null:T.formatTime(earliest+stay);proposed=T.formatTime(earliest)+(finish&&finish!==T.formatTime(earliest)?'~'+finish:stay===null?'~종료 미확정':'');}
    if(skip)proposed='방문 생략 제안 · 기존 연결 경로는 유지';
    previousEnd=unknown||earliest===null||stay===null?null:Math.max(earliest,fixed?planned:earliest)+stay;
    return {id:s.uid,name:s.name,original:s.time,proposed,fixed,conflict,lateMinutes:shift,unknown,skip,travelMinutes:travel,bookingStatus:s.reservationKey?records[s.reservationKey]?.status||'미신청':null};
   });return {label,delayMinutes:minutes,rows,note:'저장된 이동시간·체류·여유 기준 제안 · 고정 일정 충돌은 이용 가능 보장이 아닙니다. 시각 미확정 이후는 계산을 보류합니다. 원본 일정은 변경하지 않습니다.'};
  });
 }
 function rest(stop,nextStop,leg){const end=T.interval(stop||{}).end,start=T.interval(nextStop||{}).start,travel=leg?.durationMinutes;if(!end||!start||!Number.isFinite(travel))return null;return Math.max(0,T.minutes(start)-T.minutes(end)-travel-10);}
 function uber(stop,clientId){if(!stop||stop.kind==='home'||!Number.isFinite(stop.lat)||!Number.isFinite(stop.lng)||!clientId)return null;const u=new URL('https://m.uber.com/looking');u.searchParams.set('client_id',clientId);u.searchParams.set('drop[0]',JSON.stringify({latitude:stop.lat,longitude:stop.lng,addressLine1:stop.name}));return u.href;}
 function uberOptions(stop){if(!stop||stop.kind==='home'||!Number.isFinite(stop.lat)||!Number.isFinite(stop.lng)||Math.abs(stop.lat)>90||Math.abs(stop.lng)>180)return null;const app=new URL('uber://riderequest');app.searchParams.set('pickup','my_location');app.searchParams.set('dropoff[latitude]',String(stop.lat));app.searchParams.set('dropoff[longitude]',String(stop.lng));app.searchParams.set('dropoff[nickname]',stop.name);return {app:app.href};}
 function googleMapsMode(leg){
  const modes=(leg?.parts||[]).map(part=>part.mode);
  if(modes.includes('flight')||modes.includes('ferry'))return null;
  if(modes.some(mode=>['rail','metro','bus'].includes(mode)))return 'transit';
  if(modes.includes('taxi'))return 'driving';
  return modes.length&&modes.every(mode=>['walk','transfer'].includes(mode))?'walking':null;
 }
 // Maps URLs have no flight/ferry mode. Use named public endpoints, never a device/home origin.
 function googleMapsOptions(from,to,leg,label=s=>s.name){
  const query=s=>{if(!s||s.kind==='home'||s.privateLocation||!String(s.name||'').trim())return null;if(s.googleMapsNamed)return Personal.directionsPoint(s);const name=String(label(s)||s.name),ja=name.match(/[（(]([^()（）]*[\u3040-\u30ff\u3400-\u9fff][^()（）]*)[)）]/)?.[1];return [ja&&!/[가-힣]/.test(ja)?(s.kind==='station'?ja.replace(/駅$/,'')+'駅':ja):name,s.area].filter(Boolean).join(' ');};
  const destination=query(to);if(!destination)return null;
  const modes=(leg?.parts||[]).map(p=>p.mode),special=modes.includes('flight')?'flight':modes.includes('ferry')?'ferry':null,origin=query(from);
  const mode=googleMapsMode(leg);
  const directions=!!origin&&!special&&!!mode,center=!!special&&Number.isFinite(to.lat)&&Number.isFinite(to.lng)&&Math.abs(to.lat)<=90&&Math.abs(to.lng)<=180,u=new URL(directions?'https://www.google.com/maps/dir/':center?'https://www.google.com/maps/@':'https://www.google.com/maps/search/');u.searchParams.set('api','1');
  if(directions){u.searchParams.set('origin',origin);u.searchParams.set('destination',destination);u.searchParams.set('travelmode',mode);}else if(center){u.searchParams.set('map_action','map');u.searchParams.set('center',to.lat+','+to.lng);u.searchParams.set('zoom','17');}else u.searchParams.set('query',destination);
  return {href:u.href,label:special==='flight'?'도착 공항 지도':special==='ferry'?'도착 항구 지도':directions?'Google Maps 길찾기':'목적지 지도',directions,special};
 }
 function validAction(action,days){return action?.type==='open_place_on_map'&&days.some(d=>d.n===action.day&&d.variants.some(v=>v.id===action.variant&&v.stops.some(s=>s.uid===action.placeId)));}
 return {STORE,categories,preparationCategory,packing,load,save,dayBudget,visitKey,progress,next,publicStop,route,context,expenses,tripExpenses,deleteExpense,expense,expenseOnDay,dayExpenses,stayRange,lodgingExpense,itineraryExpense,adjustments,rest,uber,uberOptions,googleMapsMode,googleMapsOptions,validAction};
});
