'use strict';
// Derive booking dates from the active itinerary instead of maintaining a
// second independent calendar. User completion records keep their stable keys.
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./currency-display'):root.CurrencyDisplay);if(typeof module==='object'&&module.exports)module.exports=api;else root.ReservationPlan=api;})(globalThis,function(Currency){
 const date=day=>day.date.split('/').map(Number).join('/');
 function saleOpening(day,start,hour){
  const [startYear,startMonth]=start.split('-').map(Number);
  const [month,dayOfMonth]=day.date.split('/').map(Number);
  const year=startYear+Number(month<startMonth);
  const monthEnd=new Date(Date.UTC(year,month-1,0)).getUTCDate();
  const opening=dayOfMonth<=monthEnd
   ?new Date(Date.UTC(year,month-2,dayOfMonth))
   :new Date(Date.UTC(year,month-1,1));
  const time=String(hour).padStart(2,'0')+':00';
  return [opening.toISOString().slice(0,10)+'T'+time+':00+09:00',
   (opening.getUTCMonth()+1)+'/'+opening.getUTCDate()+' '+time+' · 지정석 발매 기준 (일본 시각)'];
 }
 const krw=value=>value.toLocaleString('ko-KR')+'원';
 const jrBooking='https://www.eki-net.com/en/jreast-train-reservation/Top/Index';
 const tobuBooking='https://tobu-japantrip-tickets.com/';
 function railTicket({date,service,departure,arrival,seat,bookingSeatKey=seat,shownKrw,status},tripStart,showPrice=true){
  const [startYear,startMonth]=tripStart.split('-').map(Number);
  const rideDate=(startYear+Number(Number(date.split('/')[0])<startMonth))+'-'+date.replace('/','-');
  // Keep existing booking numbers linked when a seat request is replaced by its assignment.
  const selection=JSON.stringify([rideDate,service,departure.station,departure.time,arrival.station,arrival.time,bookingSeatKey]);
  const scheduleLabel=`${date} · ${service} ${departure.time} → ${arrival.time}`;
  return {service,departure,arrival,seat,selection,scheduleLabel,confirmed:status==='confirmed',price:showPrice&&Number.isFinite(shownKrw)?krw(shownKrw):null};
 }
 function orderDetails(day,tripStart,recommendation){
  const orders=(day.railOrders||[]).filter(o=>o.date===day.date);
  if(!orders.length)return null;
  const roundTrip=orders.find(order=>order.roundTripPayment);
  const anyConfirmed=orders.some(order=>order.status==='confirmed');
  const allConfirmed=orders.length===2&&orders.every(order=>order.status==='confirmed');
  const ticketPickup=allConfirmed?day.railTicketPickup:undefined;
  const tickets=orders.map((order,index)=>{
   const ticket=railTicket(order,tripStart,!roundTrip),{service,departure,arrival,seat,price}=ticket;
   const direction=index===0?'가는 편':'돌아오는 편';
   const priceLabel=ticket.confirmed?'결제액':'참고 금액';
   const detail=`${direction} · ${service} · ${departure.station} ${departure.time} → ${arrival.station} ${arrival.time} · ${seat}.`
    +(price?` ${priceLabel} ${price}.`:'')
    +(departure.platform?` 출발 승강장 ${departure.platform}번.`:'')
    +(arrival.platform?` 도착 승강장 ${arrival.platform}번.`:'');
   return {...ticket,slot:index===0?'outbound':'return',direction,priceLabel,detail};
  });
  const payment=roundTrip?' · 왕복 결제액 '+krw(roundTrip.shownKrw)
   :allConfirmed&&tickets.every(ticket=>ticket.price)?' · 왕복 결제액 '+krw(orders.reduce((sum,order)=>sum+order.shownKrw,0))
   :tickets.filter(ticket=>ticket.price).map(({direction,priceLabel,price})=>` · ${direction} ${priceLabel} ${price}`).join('');
  const kind=ticketPickup?`${ticketPickup.provider} 예약 완료 · 종이 승차권 수령 필요`
   :allConfirmed?'왕복 예약 확인':anyConfirmed?'예약 확인 · 귀경편 발권 확인 필요':'공식 판매 대기 중';
  const confirmedNote=ticketPickup?`왕복 예약 완료${payment}. ${ticketPickup.instructions}`:'왕복 발권 확인 완료'+payment;
  return {
   kind,url:orders[0].source,ticketPickup,
   orderSelection:JSON.stringify(orders.map(({date,service,departure,arrival,seat})=>[date,service,departure.time,arrival.time,seat])),
   note:allConfirmed?confirmedNote:anyConfirmed?'가는 편 예약 내역 확인 · 귀경편 최종 발권 확인 필요'+payment:`왕복 ${orders.length}편 신청${payment} · 발권 확인`,
   confirmedNote,
   tickets,
   instructions:ticketPickup?['클룩 MY여행의 각 승차권 바우처에서 수령 가능 역과 매표기를 확인하세요.']
    :['신청처의 발권 완료 메일과 좌석 정보를 확인하세요. 미확인 귀경편은 최종 발권을 확인한 뒤 체크하세요.',recommendation]
  };
 }

 function build(context,legacy){
  const start=context.metadata?.start||'2027-01-08';
  const money=entry=>Currency.money(entry.amount,entry.currency,context.priceDisplay,entry.keepWon);
  const days=context.days||[],find=key=>{for(const day of days)for(const variant of day.variants||[])for(const stop of variant.stops||[])if(stop.planKey===key)return {day,variant,stop};return null;};
  const copy=key=>{const r=legacy.find(i=>i.key===key);return r?structuredClone(r):null;};
  const items=[],push=x=>{if(x)items.push(x);};
  const anchor=(item,key)=>{if(!item)return null;const p=find(key);return p?{...item,day:p.day.n,variant:p.variant.id,stop:p.stop.name,date:date(p.day)+' · '+p.stop.time,stopKey:undefined}:null;};
  const departure=days.find(day=>day.n===1),outbound=departure?.travelBookings;
  if(departure){
   const [,returnMonth,returnDay]=(context.metadata?.returnDate||'').split('-').map(Number);
   const coverageDates=returnMonth&&returnDay?' · '+date(departure)+'~'+returnMonth+'/'+returnDay:'';
   items.push({
    key:'travel-insurance',group:'prep',kind:'가입 확인',name:'해외여행자 보험',day:departure.n,
    date:'출국 전'+coverageDates,note:'출국 전에 가입하고 한국 귀국까지 보장되는지 확인',
    url:'https://e-insmarket.or.kr/',
    source:'https://www.0404.go.kr/bbs/bbsPst/MST0000000000026/ATC0000000047498/detail',
    details:[...(context.prepaidCosts||[]).filter(item=>item.id==='trip-paid-insurance').map(item=>'보험료 결제액 '+money(item)), '보험 시작·종료 시각을 실제 출발과 귀국 일정에 맞추고, 해외 의료비 보장 한도와 제외 항목을 확인하세요.','가입증명서와 긴급지원 연락처를 휴대폰에 저장하세요.']
   },{
    key:'japan-travel-sim',group:'prep',kind:'구매·설치 확인',name:'일본 유심·eSIM',day:departure.n,
    date:date(departure)+' 일본 도착 전 준비',note:'기기 호환 여부와 여행 기간에 맞는 데이터 용량·유효기간 확인',
    url:'https://www.japan.travel/en/plan/wifi-and-connectivity/',
    source:'https://www.japan.travel/en/plan/airport-access/narita-airport/',
    details:['eSIM은 기기 지원 여부와 유효기간이 시작되는 조건을 확인한 뒤 판매처 안내에 따라 설치·활성화하세요.','실물 유심은 잠금이 해제된 휴대폰에서 사용할 수 있어요. 나리타 공항 도착층에서도 구매할 수 있어요.']
   },{
    key:'international-driving-permit',group:'prep',kind:'등기 수령 확인',name:'국제운전면허증 (1/14 스트리트 카트)',day:departure.n,
    date:'12/22 온라인 신청 · 12/29~1/5 등기 도착 예정',note:'부산남부 시험장 접수 · 발송 당일 문자 안내 · 1/5까지 안 오면 051-610-8077 문의',
    url:'https://www.safedriving.or.kr/main.do',
    source:'https://www.safedriving.or.kr/main.do',
    details:['등기우편은 본인 수령 · 부재 시 안내 쪽지의 우체국에서 찾기','받으면 표지의 1949 제네바 협약 표기 확인','받자마자 표지와 사진 면을 찍어 스트리트 카트 예약 메일에 회신 (booking@streetkart.com)','카트 당일 국제운전면허증·한국 운전면허증·여권 3가지 모두 지참','카트는 1/13 10:00(일본 시간)까지 무료 취소']
   });
   const airportTrain=departure.railOrders?.find(order=>order.airportTransfer);
   if(airportTrain)items.push({
    key:'narita-express-outbound',group:'rail',kind:airportTrain.status==='confirmed'?'지정석 발권 확인 완료':'지정석 발권 확인',action:airportTrain.status==='confirmed'?undefined:'confirm',paymentStatus:airportTrain.status==='confirmed'?'paid':undefined,
    name:airportTrain.service,day:departure.n,variant:'main',leg:airportTrain.leg,
    date:date(departure)+' · '+airportTrain.departure.time+' → '+airportTrain.arrival.time,
    note:airportTrain.departure.station+' → '+airportTrain.arrival.station+' · 직통',
    url:airportTrain.source,source:'https://www.jreast.co.jp/multi/en/nex/',
    bookingUrl:jrBooking,bookingLabel:'JR 동일본 예약',railTickets:[railTicket(airportTrain,start)],
    details:[
     ...(Number.isFinite(airportTrain.shownKrw)?['승차권 결제액 '+krw(airportTrain.shownKrw)]:[]),
     '나리타 T2 지하 1층 JR 개찰구 · 출발 1번 승강장, 신주쿠 도착 5번 승강장.',
     airportTrain.status==='confirmed'?'탑승 전에 승차권·지정석권과 탑승 차량을 확인하세요.':'신청처에서 발권을 확인한 뒤 승차권·지정석권과 탑승 차량을 확인하세요.',
     'TOURIST PASMO 구입처는 나리타 T2 지하 1층 게이세이 안내센터예요.'
    ]
   });
   for(const variant of airportTrain?[]:departure.variants||[]){
    const stationIndex=variant.stops.findIndex((stop,index)=>stop.name==='공항제2빌딩역'&&variant.stops[index+1]?.name==='게이세이우에노역');
    if(stationIndex<0)continue;
    const backup=variant.stops[stationIndex].connectionBackup;
    const purchase=context.routeData?.days?.[departure.n+'-'+variant.id]?.[stationIndex]?.fare?.purchase;
    items.push({
     key:'narita-skyliner-outbound',group:'rail',kind:'지정석 구매',name:'나리타 스카이라이너 편도',
     day:departure.n,variant:variant.id,leg:stationIndex+1,
     date:date(departure)+' · 나리타 T2 → 게이세이우에노',note:'전 좌석 지정석 · 공항 도착 후 나리타 제2터미널 지하 1층에서 구매 가능',
     url:'https://www.keisei.co.jp/keisei/tetudou/skyliner/us/skyliner/purchase.php',
     source:backup?.source||'https://www.keisei.co.jp/keisei/tetudou/skyliner/us/findus/skyliner.php',
     details:[...(purchase?['스카이라이너 결제액 '+money(purchase)]:[]),'입국 수속과 수하물 수령을 마치고 지하 1층 스카이라이너 매표소 또는 게이세이 안내센터에서 게이세이우에노행 좌석을 선택하세요.','온라인으로 먼저 구매했다면 구매 경로의 교환·좌석 지정 안내를 확인하세요. 승차권과 지정석이 준비되면 완료로 체크하세요.',...(backup?[backup.text]:[])]
    });
    break;
   }
  }
  if(outbound?.length)items.push(...outbound);else push(copy('flight-tokyo'));
  const lodging=context.lodgingBooking;
  const hotel=lodging?{
   ...lodging,stop:lodging.name,group:'travel',kind:'숙소 예약 확인',action:'confirm',url:lodging.source,
   note:'11박 · Agoda 조회 금액 '+money(lodging.quote)+' · 예약·결제 상태 확인',
   details:[...lodging.details,'Agoda 화면에 표시된 금액이에요. 예약 확인서에서 실제 결제액과 취소 조건을 확인하세요.']
  }:copy('hotel-tokyo');
  const stay=(context.prepaidCosts||[]).find(item=>item.id==='trip-paid-hotel');
  if(hotel&&stay)hotel.details=['숙소 결제액 '+stay.amount.toLocaleString('ko-KR')+'엔 · 11박',...(hotel.details||[])];
  push(hotel);
  const ibuki=anchor(copy('ibuki'),'ibuki');
  if(ibuki){
   ibuki.date=ibuki.date.split(/[~-]/)[0]+' 입장 목표';
   ibuki.kind='사전 예약 권장';
   ibuki.note='1인 카운터석 · 저녁 가이세키 18,150엔부터 (세금·서비스료 포함, 음료 별도)';
   ibuki.details=[
    '공식 TableCheck에서 1명, 카운터석, 일정 시각을 선택해 잔여석을 확인하세요. 예약에 신용카드가 필요해요.',
    '저녁 코스 16,500엔·19,800엔에 서비스료 10%를 더하면 각각 18,150엔·21,780엔이에요. 음료까지 30,000엔 미만인지 확인하세요.',
    '공식 예약 안내 기준으로 예약 시각 72시간 전부터 취소·인원 변경 시 선택한 코스 요금의 100%가 부과돼요.'
   ];
   push(ibuki);
  }
  const diningBookings=[
   ['sushiroShibuya','https://www.akindo-sushiro.co.jp/shop/detail.php?id=2390','시부야역 근처 하이만텐 빌딩 6층 · 라인으로 예약한 회전초밥 · 도착하면 먼저 체크인.'],
   ['newHaloShimokitazawa','https://www.hotpepper.jp/strJ004536765/yoyaku/','시모키타자와에서 공연 전 저녁 · 16:45 금연 테이블석 1인 · 핫페퍼 예약 확정.'],
   ['luvfish','https://www.hotpepper.jp/strJ003560007/','성인의 날 점심 · 카이센동은 현장에서 주문.'],
   ['ninoyaShimbashi','https://www.hotpepper.jp/strJ003648133/','신바시 시오도메점 · 18:30 금연 카운터 1인 · 오뎅 저녁.'],
   ['cafeZukke','https://www.hotpepper.jp/strJ004025966/','신주쿠산초메역 근처 아코드 신주쿠 빌딩 2층 · 음료·디저트.'],
   ['kurofunetei','https://www.hotpepper.jp/strJ000012146/course_cnod41/','핫페퍼에서 매장 승인 알림을 확인하세요.'],
   ['ikinoya','https://www.tablecheck.com/ja/uogashi-ikinoya','도요스 시장 수산중도매동 3층 · 생선조림 정식.'],
   ['idatenKawaguchiko','https://www.tablecheck.com/ko/idaten-kawaguchiko','가와구치코역에서 도보 약 4분 · 카운터석 · 텐동과 요시다 우동.'],
   ['fugetsu','https://tabelog.com/tokyo/A1313/A131306/13017917/','아쿠아시티 오다이바 서관 6층 · 오코노미야키.'],
   ['ginzakashiwa','https://restaurant.ikyu.com/109864','토·일·공휴일 점심 한정 토리마부시.'],
   ['suzuCafeGinza','https://www.hotpepper.jp/strJ000774634/','긴자 트레셔스 6층 · 수제 커스터드 푸딩과 음료.'],
   ['sushiden','https://restaurant.ikyu.com/123384','GIRAC GINZA 11층 · 저녁 오마카세.'],
   ['bebuya','https://tabelog.com/tokyo/A1303/A130301/13249575/','HULIC & New SHIBUYA 5층 · 친구 포함 3인 와규 무한리필.'],
   ['okkon','https://restaurant.ikyu.com/124794','요코하마 베이쿼터 5층 · 와규 스키야키 정식.'],
   ['maruhideNikko','https://tabelog.com/tochigi/A0903/A090301/9010089/','니시산도 정류장에서 도보 약 3분 · 유바동과 유바라멘 · 현금만.'],
   ['kayabaCoffee','https://yoyaku.toreta.in/kayabacoffee','우에노 야나카 · 1916년 목조 건물 2층 다다미방 · 커피와 푸딩.'],
   ['nextDoorShibuya','https://www.hotpepper.jp/strJ003399000/','시부야 기타야 공원 옆 2층 · 밀크티 바스크 치즈케이크 · 좌석만 예약.'],
   ['unagiKikuchi','https://tabelog.com/tokyo/A1302/A130204/13292343/','고덴마초역 근처 이와모토초 매장 · 점심 장어덮밥 세트 1,900엔부터.'],
   ['kamakuraShokudo','https://tabelog.com/kanagawa/A1404/A140402/14056809/','가마쿠라 고마치도리 · 쇼난 돼지고기 된장구이·전갱이 튀김 정식.'],
   ['shaoyangchunAkiba','https://www.hotpepper.jp/strJ001286505/','1/18 12:30 · 1인 금연 테이블 좌석만 · 핫페퍼 즉시 예약 완료 화면 확인. 온라인 변경·취소 조작 기한 1/18 00:00(1/17 자정), 취소 수수료 금액 미표시.'],
   ['haidilaoYokohama','https://tabelog.com/kanagawa/A1401/A140101/14081707/','요코하마역 서쪽 출구 근처 4층 · 훠궈 · 이용 90분.'],
   ['enoshimaOsakana','https://tabelog.com/kanagawa/A1404/A140403/14085770/','가타세에노시마역 인근 · 해산물 덮밥과 조개구이.'],
   ['bistrotAbientot','https://yoyaku.tabelog.com/yoyaku/tabelog_booking/send_remind/','시부야 엑셀 호텔 도큐 25층 · 프렌치 비스트로.']
  ];
  for(const [key,url,note] of diningBookings){
   const match=find(key);
   if(!match)continue;
   const {stop,day}=match;
   const item=anchor({key:key==='bebuya'?'bebuya-shibuya':key,group:'food',kind:'사전 예약 권장',action:'reserve',name:stop.name,note,url,source:stop.source,details:[stop.address,note]},key);
   const start=item.date.split(/[~-]/,1)[0];
   const booking=stop.diningBooking;
   const tripYear=(context.metadata?.start||'2027-01-08').slice(0,4);
   const arrival=tripYear+'-'+day.date.replace('/','-')+'T'+start.slice(-5);
   item.date=start+' 입장 목표';
   item.confirmDate=item.date;
   if(booking?.arrival===arrival){
    item.diningStatus=booking.status;
    item.diningArrival=booking.arrival;
    item.diningOpensOn=booking.opensOn;
    item.cancellation=booking.cancellation;
    item.date=start+' · '+booking.partySize+'인 · '+booking.provider;
    item.confirmDate=booking.statusCheckedAt?`${start} · ${booking.provider} · ${booking.statusCheckedAt}`:start;
    if(booking.status==='confirmed'){item.kind='예약 완료';item.action=undefined;}
    if(booking.status==='requested'){item.kind='예약 요청 · 승인 대기';item.action='confirm';}
    if(booking.status==='opening')item.kind='예약 개시 대기';
    if(booking.status==='planned')item.kind='예약 확인 전';
    item.details.push(stop.details.reservationNote);
    if(booking.confirmation){
     const {plan,seat,conditions=[]}=booking.confirmation;
     item.diningDetails=['예약 메뉴 · '+plan,'좌석 · '+seat,...conditions];
     item.details.push(...item.diningDetails);
    }
    if(item.cancellation){
     item.details.push('취소 권장 기한 · '+item.cancellation.deadline,'취소 수수료 · '+item.cancellation.fee);
    }
   }
   push(item);
  }
  for(const day of days)for(const previous of day.replacedDiningBookings||[]){
   if(previous.hideFromChecklist||previous.diningBooking?.status==='cancelled')continue;
   const {key,uid,name,diningBooking:booking,url,source,note}=previous;
   const {arrival,partySize,provider,confirmation,cancellation}=booking;
   const details=[
    '기존 예약 메뉴 · '+confirmation.plan,
    '좌석 · '+confirmation.seat,
    '취소 권장 기한 · '+cancellation.deadline,
    '취소 수수료 · '+cancellation.fee
   ];
   push({
    key,name,url,source,day:day.n,variant:'main',group:'food',
    kind:'기존 예약 · 취소 확인',action:'confirm',replacedDiningUid:uid,
    date:arrival.slice(5,10).replace('-','/')+' · '+arrival.slice(11)+' · '+partySize+'인 · '+provider,
    confirmDate:'cancel:'+arrival,cancellation,
    note:note||provider+'에서 기존 예약을 취소한 뒤 완료로 체크하세요.',
    details
   });
  }
  const pass=context.metadata?.transportPlan?.pass;
  if(pass?.purchased)push({key:'tokyo-subway-ticket-72h',group:'rail',day:10,variant:'main',name:'Tokyo Subway Ticket 72시간권 (실물)',kind:'결제 완료',paymentStatus:'paid',date:'1/17~1/19 사용 계획',note:'16,400원 선결제 · 첫 개찰부터 72시간 · JR·사철 제외',url:pass.source,source:pass.source,details:['1/17 오전 첫 개찰 목표 · 실제 개시 시각에 따라 만료 시각 변경','1/8 도쿄메트로 신주쿠역(마루노우치선 서쪽 개찰구) 여행자용 발매기에서 QR 바우처를 실물로 교환 · 1/17까지 개찰구에 넣지 않기','도쿄메트로·도에이 지하철만 적용']});
  const romance=find('romancecarEnoshima');
  if(romance){
   const opening=saleOpening(romance.day,start,10),order=romance.day.railOrders?.find(o=>o.service.includes('로망스카'));
   const selected=Boolean(order?.bookingSeatKey);
   const confirmed=order?.status==='confirmed';
   const yen=order?.paidYen??order?.plannedYen;
   const price=Number.isFinite(yen)?`${yen.toLocaleString('ko-KR')}엔`:null;
   const ticket=order?{...railTicket(order,start,false),slot:'return',direction:'돌아오는 편',price,priceLabel:confirmed?'특급권 결제액':'특급권'}:null;
   push({
    key:'odakyu-romancecar-enoshima-6',group:'rail',day:romance.day.n,variant:romance.variant.id,leg:order?.leg,stop:romance.stop.name,
    name:'특급 로망스카 에노시마 6호',kind:confirmed?'특급권 구매 완료':selected?'구매 확인 필요':'특급권 미구매',
    action:confirmed?undefined:selected?'confirm':'reserve',paymentStatus:confirmed?'paid':undefined,
    date:date(romance.day)+(order?` · ${order.departure.time} → ${order.arrival.time}`:''),
    note:'가타세에노시마 → 신주쿠 직통 · 후지사와 19:49 경유'+(selected&&!confirmed?' · e-Romancecar 구입 완료 화면이나 메일 확인':''),
    confirmedNote:'특급권 구매 확인 완료 · PASMO 기본운임 649엔 별도',
    url:'https://odakyu-global.com/korean/passes/romancecar/',bookingUrl:'https://www.web-odakyu.com/e-romancecar/',
    bookingLabel:'로망스카 공식 예매·조회',source:'https://www.odakyu.jp/romancecar/booking/',railTickets:ticket?[ticket]:[],
    details:[
     'PASMO 기본운임 649엔 별도 · 총 1,349엔',
     ...(selected||confirmed?['탑승 때 e-Romancecar에서 구입한 전자 특급권을 표시할 수 있도록 준비하세요.']:[opening[1],'차량·좌석 미확정 · 판매 개시 후 지정석 구매']),
     ...(!confirmed?['매진 시 20:12 일반열차 → 후지사와 환승']:[])
    ],
    milestones:selected||confirmed?[]:[opening]
   });
  }
  const nikkoPass=find('nikkoStation');
  if(nikkoPass)push({key:'nikko-chuzenji-bus-pass',group:'rail',day:nikkoPass.day.n,variant:nikkoPass.variant.id,stop:nikkoPass.stop.name,name:'닛코 주젠지온천 버스 패스',kind:'온라인 또는 현장 구매 예정',action:'purchase',date:date(nikkoPass.day)+' · 12/9부터 온라인 구매 가능',note:'2일권 2,300엔 · NIKKO MaaS 또는 도부닛코역 관광안내센터 8:20~16:20',url:'https://www.tobu-maas.jp/',source:'https://www.tobu-bus.com/pc/service/ticket/nikko.html',details:['스페이시아 X 특급권·도부 기본 승차권 별도','기존 닛코 패스에 버스 구간이 포함되면 중복 구매하지 않기','도부닛코역 도착 뒤 발매처 및 적용 범위 확인']});
  const skytree=anchor(copy('skytree'),'skytree');
  if(skytree){
   skytree.date=skytree.date.split(/[~-]/)[0]+' 입장 목표';
   skytree.note='일몰 무렵에 맞춰 덴보데크(350m) 시간 지정권 예매 권장';
   skytree.source='https://global-official-ticket.tokyo-skytree.jp/zt/faq';
   skytree.details=['공식 해외 판매처는 약 두 달 전부터 달력을 순차 오픈해요. 날짜와 덴보데크 입장 시각을 확인하세요.','덴보회랑(450m)은 선택 사항이에요. 공식 가격은 날짜에 따라 다르고 현장권은 잔여분에 한해 판매해요.'];
   push(skytree);
  }
  const bakery=find('chiikawaBakery');
  if(bakery){
   const {stop,day,variant}=bakery;
   const booking=stop.visitBooking,confirmed=booking?.status==='confirmed';
   const arrival=booking?.arrival?.split('T')[1]||stop.time.split('~')[0];
   const {ticketGuide,ticketUrl,reservationNote}=stop.details;
   push({
    key:'chiikawa-bakery-ticket',group:'visit',kind:confirmed?'예약 완료':'우선입장권 잔여석 확인',
    action:confirmed?undefined:'reserve',visitStatus:booking?.status,visitArrival:booking?.arrival,
    confirmDate:confirmed?booking.arrival:undefined,
    name:'치이카와 베이커리 우선입장권',day:day.n,variant:variant.id,stop:stop.name,
    date:date(day)+' · '+arrival+(confirmed?' 입장':' 입장 목표'),note:reservationNote,
    url:ticketGuide,source:stop.source,bookingUrl:confirmed?undefined:ticketUrl,bookingLabel:'JapanTicket 우선입장권',
    details:[stop.address,...(stop.details.thingsToDo||[]),'회차 시작 후 15분 동안 미도착 시 예약 취소',
     '티켓 QR과 신분증 준비 · 전원 함께 도착','우선입장권에 1,000엔 쇼핑권 포함']
   });
  }
  const maid=find('maidreaminHonten');
  if(maid){
   const {stop,day,variant}=maid;
   const booking=stop.visitBooking,confirmed=booking?.status==='confirmed';
   const arrival=booking?.arrival?.split('T')[1]||stop.time.split('~')[0];
   push({
    key:'maidreaminHonten',group:'visit',kind:confirmed?'예약 완료':'예약 확인',
    action:confirmed?undefined:'reserve',visitStatus:booking?.status,visitArrival:booking?.arrival,
    confirmDate:confirmed?booking.arrival:undefined,
    name:'메이드리밍 본점 마지컬 디저트 플랜',day:day.n,variant:variant.id,stop:stop.name,
    date:date(day)+' · '+arrival+' · '+(booking?.partySize||1)+'인 · '+(booking?.provider||'액티비티재팬'),
    note:stop.details.reservationNote,url:booking?.ticketUrl||stop.source,source:stop.source,
    bookingUrl:confirmed?undefined:booking?.ticketUrl,bookingLabel:'액티비티재팬',
    details:[stop.address,...(stop.details.thingsToDo||[]),stop.details.costLabel]
   });
  }
  const kart=find('streetKartAkiba2');
  if(kart){
   const {stop,day,variant}=kart;
   const booking=stop.visitBooking,confirmed=booking?.status==='confirmed';
   push({
    key:'streetKartAkiba2',group:'visit',kind:confirmed?'예약 완료':'예약 전',
    action:confirmed?undefined:'reserve',visitStatus:booking?.status,visitArrival:booking?.arrival,
    confirmDate:confirmed?booking.arrival:undefined,
    name:'스트리트 카트 시부야·황궁 2시간 코스',day:day.n,variant:variant.id,stop:stop.name,
    date:date(day)+' · 09:30 집합 · 10:00 출발',note:stop.details.reservationNote,url:stop.source,source:stop.source,
    bookingUrl:confirmed?undefined:booking?.ticketUrl,bookingLabel:'Klook',
    details:[stop.address,...(stop.details.thingsToDo||[]),'국제운전면허증(제네바 1949, 종이 수첩)은 출국 전 한국에서 발급',stop.details.costLabel]
   });
  }
  const concert=find('shelterStartHereAgain');
  if(concert?.stop.eventBooking){
   const {title,venue,doors,starts,priceYen,ticketUrl,source,payment,myTicketsUrl,drinkNote}=concert.stop.eventBooking;
   push({
    key:'shelter-start-here-again',group:'visit',kind:payment?'결제 완료':'티켓 구매 확인',
    ...(payment?{paymentStatus:'paid',myTicketsUrl}:{action:'reserve'}),
    name:title+' 공연 티켓',day:concert.day.n,variant:concert.variant.id,stop:concert.stop.name,
    date:date(concert.day)+' · '+doors+' 입장 · '+starts+' 공연',
    note:venue+(payment?' · '+payment.amountYen.toLocaleString('ko-KR')+'엔 결제 완료':' · 예매가 '+priceYen.toLocaleString('ko-KR')+'엔'),
    url:ticketUrl,source,
    details:['ank (앙크) × FOUR GET ME A NOTS (포 겟 미 어 낫츠).',
     ...(payment?[
      payment.paidOn+' LivePocket 결제 · 스탠딩 1매 '+priceYen.toLocaleString('ko-KR')+'엔 + 구매 수수료 '+payment.purchaseFeeYen+'엔 + 시스템 이용료 '+payment.systemFeeYen+'엔.',
      '17:40까지 도착 목표. 마이티켓 QR과 정리번호 21번 확인 · 현장 정렬 안내 우선.',
      drinkNote
     ]:['LivePocket에서 잔여표와 결제 총액을 확인하고, 티켓을 확보한 뒤 완료로 체크하세요.'])]
   });
  }
  const sky=find('shibuyaSky');
  if(sky){
   const [startYear,startMonth]=start.split('-').map(Number);
   const [month,dayOfMonth]=sky.day.date.split('/').map(Number);
   const opens=new Date(Date.UTC(startYear+Number(month<startMonth),month-1,dayOfMonth-14));
   const opening=(opens.getUTCMonth()+1)+'/'+opens.getUTCDate();
   const visitTime=sky.stop.time?.match(/\d{1,2}:\d{2}/)?.[0]||sky.stop.start;
   const visit=[date(sky.day),visitTime].filter(Boolean).join(' ');
   const url='https://www.shibuya-scramble-square.com/sky/ticket/';
   push(anchor({
    key:'shibuya-sky',group:'visit',kind:'시간 지정권 예매 권장',action:'reserve',name:'시부야 스카이 입장권',
    note:visit+' 입장 목표 · 공식 판매처에서 회차 가격 확인',url,source:url,
    details:[opening+'부터 공식 예매 달력에서 '+visit+' 입장권을 확인하세요.',
     '입장 접수는 스크램블 스퀘어 14층. 바람·우천 시 옥상 운영 여부를 확인하세요.'],
    milestones:[[opens.toISOString().slice(0,10)+'T00:00:00+09:00',opening+'부터 공식 예매 달력 확인 (일본 시각)']]
   },'shibuyaSky'));
  }
  const firstDome=find('domeBags')||find('dome'),checkout=find('domeCheckout');
  if(firstDome&&checkout)push({key:'hotel-dome',group:'travel',kind:'필수',name:'도쿄 돔 호텔 · 3박',day:firstDome.day.n,variant:firstDome.variant.id,stop:firstDome.stop.name,date:date(firstDome.day)+' 체크인 → '+date(checkout.day)+' 체크아웃',note:'예약·결제 상태·오전 짐 보관 확인',url:'https://www.tokyodome-hotels.co.jp/',details:['예약 상품의 체크인·체크아웃 시각을 확인하세요.','체크인 전·체크아웃 후 짐 보관을 확인하세요. 예약 완료로 자동 처리하지 않습니다.']});
  items.push(...days.filter(day=>day.n!==1).flatMap(day=>day.travelBookings||[]));
  const last=days.find(d=>d.pendingReturn&&!d.travelBookings?.length);if(last)push({key:'flight-return-tokyo',group:'travel',kind:'필수',name:date(last)+' 저녁 한국 귀국 항공권 · 미정',day:last.n,date:date(last)+' 저녁 예정 · 편명·공항 미정',note:'출발 공항·편명·시각·수하물 확정 필요',details:['하네다·나리타 중 실제 예약한 공항과 터미널을 확인하세요.','현재 비행편·출발·도착 시각은 미정입니다. 예약 완료로 자동 처리하지 않습니다.']});
  const snowTrip=context.metadata?.id==='tokyo-20270108-19';
  const fuji=find('fujiStation');
  if(fuji){
   const opening=saleOpening(fuji.day,start,10);
   const order=orderDetails(fuji.day,start,'발권 메일에서 배정 좌석과 표 수령·탑승 방법을 확인하세요.');
   const pickup=order?.ticketPickup;
   push({
    key:'fuji-excursion',group:'rail',kind:order?.kind||'사전 예매 권장',name:'후지회유 왕복 지정석',
    day:fuji.day.n,variant:fuji.variant.id,stop:fuji.stop.name,date:date(fuji.day)+' · 신주쿠 ↔ 가와구치코',
    orderSelection:order?.orderSelection,roundTrip:true,confirmedNote:order?.confirmedNote,ticketPickup:pickup,
    note:order?.note||'전 좌석 지정석 · JR 동일본 에키넷에서 왕복 2편 예매',
    url:order?.url||jrBooking,bookingUrl:pickup?.bookingUrl||jrBooking,bookingLabel:pickup?`${pickup.provider} 예약 내역`:'JR 동일본 예약',railTickets:order?.tickets||[],
    source:'https://www.jreast.co.jp/kippu/02.html',
    details:[...(pickup?[]:[opening[1]]),...(order?.tickets.map(ticket=>ticket.detail)||[]),...(order?.instructions||
     ['왕복 각각 신주쿠–가와구치코 전 구간의 승차권과 특급권을 확인하세요.'])],
    milestones:pickup?[]:[opening]
   });
  }
  const nikko=find('nikkoStation');
  if(nikko){
   const opening=saleOpening(nikko.day,start,9);
   const pending=orderDetails(nikko.day,start,'특급권과 별도로 도부철도 기본 운임이 필요해요.');
   const trips=pending?.tickets.map(ticket=>ticket.detail)||(snowTrip?[]:['가는 편 · 기타센주 → 도부닛코 리버티 게곤.','돌아오는 편 · 도부닛코 → 시모이마이치 일반열차, 시모이마이치 → 기타센주 스페이시아 X.']);
   push({
    key:'nikko-express',group:'rail',kind:pending?.kind||'사전 예매 권장',name:'닛코 특급 왕복 지정석',
    day:nikko.day.n,variant:nikko.variant.id,stop:nikko.stop.name,
    date:date(nikko.day)+' · 기타센주 ↔ 도부닛코',
    orderSelection:pending?.orderSelection,roundTrip:true,confirmedNote:pending?.confirmedNote,
    note:pending?.note||(snowTrip?'도부 철도에서 스페이시아 X 왕복 지정석 예매':'도부 철도에서 리버티·스페이시아 X 지정석 예매'),
    url:pending?.url||tobuBooking,bookingUrl:tobuBooking,bookingLabel:'도부 특급권 예약',railTickets:pending?.tickets||[],
    source:'https://www.tobu.co.jp/en/express_info/purchase/?version=en',
    details:[opening[1],...trips,...(pending?.instructions||['기본 승차권과 특급권을 확인하고 좌석 종류를 선택하세요.'])],
    milestones:[opening]
   });
  }
  if(find('free')){const show=copy('zutomayo');if(show){const free=find('free');push({...show,day:free.day.n,variant:'concert',kind:'선택',date:date(free.day)+' · 공연 가능일',note:'티켓·공연 확정 시에만 일정 추가',stopKey:undefined,details:[...show.details,'현재 일정은 자유시간이며 공연장 이동·관람을 확정하지 않았습니다.']});}}
  return items;
 }
 function onSite({days=[],metadata}){
  if(metadata?.id!=='tokyo-20270108-19'||!days.length)return [];
  const entries=[];
  const add=(key,name,note,url,group)=>{
   const day=days.find(d=>d.variants.some(v=>v.stops.some(s=>s.planKey===key||s.name===key)));
   if(day)entries.push({name,date:date(day),note,url,group});
  };
  const dining=(key,name,note,url)=>add(key,name,note,url,'food');
  add('공항제2빌딩역','TOURIST PASMO','나리타 제2터미널 지하 1층 SKYLINER & KEISEI INFORMATION CENTER에서 살 수 있어요.','https://www.keisei.co.jp/keisei/tetudou/skyliner/us/findus/skyliner.php');
  entries.push({name:'도쿄 시내 일반 열차·지하철',note:'야마노테선·주오선 쾌속·도쿄메트로·유리카모메·도쿄 모노레일 등은 좌석 예약 없이 PASMO나 Suica로 타면 돼요.',url:'https://www.pasmo.co.jp/visitors/en/'});
  add('gyoen','신주쿠교엔','1월 일반 방문은 현장 입장권을 살 수 있어요.','https://policies.env.go.jp/national-garden/shinjukugyoen/english/guide/information/');
  add('tokyoNationalMuseum','도쿄국립박물관 본관','성인 상설전 1,000엔. 정문 매표소에서 구매할 수 있어요.','https://www.tnm.jp/modules/r_free_page/index.php?id=113-0&lang=en');
  add('edoTokyoMuseum','에도도쿄박물관','성인 상설전 800엔. 1층 매표소에서 당일권을 살 수 있어요.','https://www.edo-tokyo-museum.or.jp/en/information/guide/');
  add('shitamachiMuseum','시타마치 뮤지엄','성인 입장료 300엔. 현장에서 입장권을 살 수 있어요.','https://www.taitogeibun.net/shitamachi/kannai/riyou/');
  add('yokohamaArtRink','아카렌가 야외 아이스스케이트','1월 18일 성인 현장 입장 1,700엔. 스케이트 대여가 포함돼요.','https://akarenga.yafjp.org/event/art_rink_2026_2027/');
  add('sompoMuseum','SOMPO 미술관','현장권 이용 가능. 26세 이상 일반권 현장 1,600엔, 온라인 1,500엔. 25세 이하는 할인 조건과 신분증을 확인하세요.','https://www.sompo-museum.org/en/exhibitions/2025/togoseiji-130th-anniversary/');
  add('tochoNorthObservatory','도쿄도청 북쪽 전망대','무료 현장 입장. 제1본청사 1층에서 북쪽 전망대 전용 엘리베이터를 이용해요.','https://www.zaimu.metro.tokyo.lg.jp/tochousha/goannai/tenbou');
  add('oishi','가와구치코 레드라인 버스','일반 노선버스라 좌석 예약 없이 정류장에서 탑승해요.','https://bus.fujikyu.co.jp/en/fujitour/kawaguchiko/');
  add('toyosu','도요스 시장 일반 견학','일반 견학 통로는 예약 없이 방문할 수 있어요.','https://www.shijou.metro.tokyo.lg.jp/ja/info/0/kenngaku/kenngaku1');
  add('nikkoStation','닛코 주젠지온센 방면 버스','일반 도부 노선버스는 지정석 없이 정류장에서 탑승해요. 개별 승차는 겨울 공표 운임 기준 성인 편도 1,250엔이에요.','https://www.tobu-bus.com/pc/assets/pdf/nikko_rosen_winter_en.pdf?20261118=');
  add('kegon','게곤폭포 엘리베이터','현장에서 표를 살 수 있어요.','https://www.kegon.jp/info/');
  add('sunshineAquarium','이케부쿠로 선샤인 수족관','날짜별 가격과 입장권 잔여는 공식 달력에서 확인하세요. 온라인 입장권과 현장권을 안내해요.','https://sunshinecity.jp/aquarium/ticket/');
  dining('kayashima','가야시마 점심','예약은 16:00 이후에 받는다고 안내돼 있어요. 점심은 현장 방문이에요.','https://tabelog.com/tokyo/A1320/A132001/13040521/');
  dining('poni','포니피리카 저녁','매장 안내 기준으로 토·일·공휴일은 예약을 받지 않아요. 일요일 저녁은 현장에서 줄을 서면 돼요.','https://tabelog.com/tokyo/A1318/A131802/13164953/');
  dining('acacia','아카시아 신주쿠 본점','전 좌석 자유석이라 현장에서 이용해요.','https://www.restaurant-acacia.com/%E3%82%A2%E3%82%AB%E3%82%B7%E3%82%A2shinjuku-honten/');
  dining('fudou','호토 후도 가와구치코 북본점','예약은 10명 이상부터라 1인은 현장 방문이에요. 호토 면이 소진되면 일찍 마감할 수 있어요.','https://tabelog.com/yamanashi/A1903/A190303/19000116/');
  dining('okomeOkazu','오코메토 오카즈 히가시긴자점','금요일 점심은 현장 방문. 치킨 난반 정식 1,265엔.','https://okometookazu-higashiginza.owst.jp/lunches');
  dining('gansen','간센 아키하바라','좌석 예약을 받지 않아요. 수요일 저녁은 현장에서 주문해요.','https://tabelog.com/tokyo/A1311/A131101/13024420/');
  dining('nakaei','나카에이 도요스점','좌석 예약을 받지 않아요. 도요스 시장 수산중도매동 3층에서 현장 주문해요.','https://tabelog.com/tokyo/A1313/A131307/13227147/');
  dining('boteya','보테쥬 오다이바점','아쿠아시티 1층 푸드코트 매장이에요. 현장에서 주문해요.','https://botejyu.co.jp/shop_detail/aquacity/');
  dining('wako','와코 야에스 지하상가점','좌석 예약을 받지 않아요. 현장에서 접수해요.','https://wako-group.co.jp/shop/detai/shop_3064/');
  dining('coco','코코이찌방야 선샤인시티점','알파 지하 1층에서 현장 주문해요.','https://sunshinecity.jp/restaurant/restaurant_list/entry-549.html');
  dining('mutekiya','멘소보 무테키야','이케부쿠로 남동쪽 라멘점에서 현장 주문해요.','https://www.mutekiya.com/en/about/index.html');
  dining('rakkan','락칸 시모키타자와점','미칸 시모키타 D202. 소금라멘은 메뉴에서 시오(塩) 또는 신주(真珠)를 확인하세요.','https://mikanshimokita.jp/areaguide/detail/?cd=000100');
  dining('oyama','니쿠노오야마 우에노점','멘치카츠는 매장 앞에서 주문해요.','https://tabelog.com/tokyo/A1311/A131101/13016728/');
  dining('kukuru','쿠쿠루 오다이바점','덱스 도쿄 비치 4층에서 타코야키를 현장 주문해요.','https://dotonbori-kukuru.com/shop/');
  dining('tsumikko','게곤폭포 츠밋코','엘리베이터 입구 앞 간식점. 겨울에는 당일 영업을 확인하세요.','https://www.kegon.jp/foods_taxonomy/category_meal/');
  dining('yokohamaChinatownWalk','요코하마 차이나타운 간식 (선택)','산책 중 배고프면 왕푸징 본점 샤오롱바오와 에도세이 본점 고기만두 중 하나만 골라요.','https://www.chinatown.or.jp/');
  return entries;
 }
 return {build,onSite};
});
