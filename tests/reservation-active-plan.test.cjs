'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../japan-2027/reservation-plan'),bundle=require('../japan-2027/trip-update.json');
const legacy=[{key:'ibuki',group:'food',name:'긴자 이부키',details:[]},{key:'flight-tokyo',day:1},{key:'hotel-tokyo',day:1},{key:'zutomayo',details:[]},{key:'skytree',group:'visit',details:[]}];
const context=()=>({days:structuredClone(bundle.data.days),metadata:bundle.data.metadata,lodgingBooking:bundle.data.lodgingBooking,priceDisplay:bundle.data.priceDisplay,prepaidCosts:bundle.data.prepaidCosts});
test('booking checklist follows the actual itinerary dates and removes retired trips',()=>{
 const rows=P.build(context(),legacy),by=Object.fromEntries(rows.map(r=>[r.key,r]));
 const insurance=by['travel-insurance'],sim=by['japan-travel-sim'],nex=by['narita-express-outbound'];
 assert.equal(insurance.group,'prep');assert.equal(insurance.date,'출국 전 · 1/8~1/20');
 assert.equal(sim.group,'prep');assert.match(sim.details.join(' '),/eSIM.*유심.*나리타 공항/);
 assert.equal(nex.day,1);assert.equal(nex.leg,3);assert.equal(nex.group,'rail');
 assert.equal(nex.railTickets[0].price,'29,767원');assert.match(nex.bookingUrl,/eki-net\.com/);
 assert.match(nex.date,/15:18 → 16:41/);assert.match(nex.details.join(' '),/1번 승강장.*5번 승강장/);
 assert.match(nex.details.join(' '),/29,767원/);
 assert.equal(by['narita-skyliner-outbound'],undefined);
 assert.equal(by['hotel-tokyo'],undefined);
 assert.match(by['hotel-apa-nishishinjuku'].note,/약 129,723엔/);
 assert.match(insurance.details.join(' '),/26,320원/);
 assert.equal(by['art-aquarium-ginza'],undefined);
 assert(!rows.some(item=>/GINZA SIX 옥상정원|긴자 츠타야 서점/.test(item.stop??item.name)));
 const show=by['shelter-start-here-again'];
 assert.equal(show.day,3);
 assert.equal(show.date,'1/10 · 18:00 입장 · 18:30 공연');
 assert.equal(show.url,'https://livepocket.jp/e/r7wil');
 assert.equal(show.paymentStatus,'paid');
 assert.equal(show.action,undefined);
 assert.equal(show.myTicketsUrl,'https://livepocket.jp/mytickets');
 assert.match(show.note,/시모키타자와 SHELTER.*3,840엔 결제 완료/);
 assert.match(show.details.join(' '),/3,500엔.*175엔.*165엔.*음료비.*별도.*600엔/);
 const newHalo=by.newHaloShimokitazawa;
 assert.equal(newHalo.date,'1/10 · 16:45 · 1인 · 핫페퍼');
 assert.equal(newHalo.diningStatus,'confirmed');
 assert.equal(newHalo.action,undefined);
 assert.equal(by['shibuya-sky'],undefined);
 assert(!P.onSite(context()).some(item=>item.name==='도쿄국립박물관 본관'));
 assert(!P.onSite(context()).some(item=>item.name==='에도도쿄박물관'));
 assert(P.onSite(context()).some(item=>item.name==='시타마치 뮤지엄'&&item.date==='1/19'&&item.note.includes('300엔')));
 assert(!P.onSite(context()).some(item=>item.name==='아카렌가 야외 아이스스케이트'));
 assert(!P.onSite(context()).some(item=>item.name==='SOMPO 미술관'));
 assert(P.onSite(context()).some(item=>item.name==='도쿄도청 북쪽 전망대'&&item.date==='1/19'&&item.note.includes('무료 현장 입장')));
 const bus=by['airport-bus-back-0620'];
 const flight=by['flight-tw251-20270108'];
 assert(flight.details.includes('항공권 결제액 359,000원'));
 assert.equal(flight.kind,'전자항공권 발권 완료');
 assert.equal(flight.paymentStatus,'paid');
 assert.match(flight.note,/전자항공권.*11:10.*13:20/);
 assert.equal(bus.date,'1/20 06:20 → 10:26');
 assert.equal(bus.paymentStatus,'paid');
 assert.match(bus.note,/예매 완료 · 좌석 12번/);
 assert.match(bus.details.join(' '),/10B-3.*직통 06:50편 또는 07:20편/);
 assert.match(bus.details.at(-1),/경북고속.*06:20 공개 배차/);
 const fuji=by['fuji-excursion'];
 assert.equal(fuji.day,5);assert.match(fuji.date,/1\/12/);assert.deepEqual(fuji.milestones,[]);
 assert.equal(fuji.group,'rail');assert.equal(fuji.kind,'클룩 예약 완료 · 종이 승차권 수령 필요');
 assert.equal(fuji.bookingUrl,'https://www.klook.com/ko/bookings/');
 assert.match(fuji.note,/왕복 결제액 76,590원.*매표기.*QR 코드.*종이 승차권/);
 const [outbound,inbound]=fuji.railTickets;
 assert.match(outbound.detail,/11호.*09:30.*11:28.*1호차 2A.*38,295원.*출발 승강장 10번/);
 assert.match(inbound.detail,/48호.*17:41.*19:48.*2호차 1A.*38,295원.*도착 승강장 9번/);
 assert.equal(inbound.departure.platform,undefined);
 for(const ticket of fuji.railTickets){
  assert(ticket.confirmed);
  assert.equal(JSON.parse(ticket.selection).at(-1),'일반 객차 지정석 · 창가 희망');
 }
 assert.equal(by['nikko-express'].day,2);assert.match(by['nikko-express'].date,/1\/9/);assert.match(by['nikko-express'].details.join(' '),/5호.*10:12.*11:49.*콕핏 라운지.*12호.*17:44.*19:21.*프리미엄/);
 assert.equal(by['nikko-express'].kind,'왕복 예약 확인');
 assert.match(by['nikko-express'].note,/왕복 발권 확인 완료 · 왕복 결제액 42,700원/);
 assert.equal(by['nikko-express'].group,'rail');assert.equal(by['nikko-express'].milestones[0][0],'2026-12-09T09:00:00+09:00');
 assert.deepEqual(by['nikko-express'].railTickets.map(ticket=>[ticket.direction,ticket.priceLabel,ticket.price,ticket.confirmed]),[
  ['가는 편','결제액','21,000원',true],['돌아오는 편','결제액','21,700원',true]
 ]);
 assert.equal(by['nikko-express'].bookingUrl,'https://tobu-japantrip-tickets.com/');
 assert.equal(by['nikko-maas-chuzenji-kegon'],undefined);
 assert.equal(by['nikko-pass-all-area'],undefined);
 assert.doesNotMatch(by['nikko-express'].details.join(' '),/프리패스|NIKKO MaaS/);
 const romancecar=by['odakyu-romancecar-enoshima-6'];
 assert.equal(romancecar.kind,'특급권 구매 완료');
 assert.equal(romancecar.paymentStatus,'paid');
 assert.equal(romancecar.date,'1/13 · 19:39 → 20:48');
 assert.deepEqual(romancecar.milestones,[]);
 const [enoshimaTicket]=romancecar.railTickets;
 assert.equal(enoshimaTicket.seat,'EXE6 · 6호차 8D 창가');
 assert.equal(enoshimaTicket.price,'700엔');
 assert.equal(enoshimaTicket.confirmed,true);
 assert.equal(JSON.parse(enoshimaTicket.selection).at(-1),'지정석 · 차량·좌석 미확정');
 assert.match(romancecar.details.join(' '),/PASMO 기본운임 649엔 별도/);
 const enoshimaDay=bundle.data.days.find(day=>day.n===6);
 assert.match(enoshimaDay.note,/기존 19:00 예약은 취소 완료.*700엔 구매 완료.*6호차 8D/);
 assert.match(bundle.data.food.enoshimaOsakana.note,/기존 19:00 예약은 타베로그에서 취소 완료/);
 assert.equal(bundle.data.metadata.transportPlan.purchaseLinks.romancecar.status,'confirmed');
 assert.match(bundle.data.metadata.transportPlan.pasmo.note,/로망스카 특급권 700엔 온라인 결제 완료/);
 const bakery=by['chiikawa-bakery-ticket'];
 assert.equal(bakery.kind,'예약 완료');
 assert.equal(bakery.visitStatus,'confirmed');
 assert.equal(bakery.date,'1/17 · 13:45 입장');
 assert.equal(bakery.confirmDate,'2027-01-17T13:45');
 assert.equal(bakery.action,undefined);
 assert.match(bakery.note,/13:45 우선입장 예약 완료.*13:30/);
 assert.match(bakery.details.join(' '),/13:30.*QR/);
 assert.equal(by.ibuki,undefined);
 const confirmed={luvfish:['1/11 · 12:45','핫페퍼'],ikinoya:['1/14 · 14:00','TableCheck'],fugetsu:['1/14 · 18:00','타베로그'],sushiden:['1/15 · 18:00','이큐'],'bebuya-shibuya':['1/17 · 18:45','타베로그',3]};
 for(const [key,[start,provider,partySize=1]] of Object.entries(confirmed)){
  assert.equal(by[key].date,`${start} · ${partySize}인 · ${provider}`);
  assert.equal(by[key].diningStatus,'confirmed');
  assert.equal(by[key].action,undefined);
  assert(by[key].cancellation?.deadline && by[key].cancellation?.fee);
 }
 const confirmations={
  fugetsu:['예약 메뉴 · 좌석만 예약','좌석 · 금연 테이블석','당일 현장 결제','최대 2시간 이용','별도 룸 요금 없음'],
  sushiden:['예약 메뉴 · 디너 【上】 덴 오마카세 코스 · 16,280엔','좌석 · 금연 카운터석','현장 결제 · 포인트 즉시 할인 적용 여부는 최종 확인서 확인']
 };
 for(const [key,details] of Object.entries(confirmations)){
  assert.deepEqual(by[key].diningDetails,details);
  assert(details.every(detail=>by[key].details.includes(detail)));
 }
 assert.equal(by.ginzakashiwa,undefined);
 assert.equal(by.kurofunetei,undefined);
 assert.equal(by.okkon,undefined);
 assert.equal(by.matsumotoro,undefined);
 assert.equal(by.ninoyaShimbashi.date,'1/11 · 18:30 · 1인 · 핫페퍼');
 assert.equal(by.ninoyaShimbashi.kind,'예약 완료');
 assert.deepEqual(by.ninoyaShimbashi.diningDetails,['예약 메뉴 · 좌석만 예약 · 코스 없이 현장 주문','좌석 · 금연 카운터석','식사값은 당일 주문에 따라 결정됩니다.']);
 assert.equal(by.goku,undefined);
 assert(rows.filter(x=>x.group==='food').every(x=>!x.cancellationConfirmed&&(!x.replacedDiningUid||x.key==='haidilaoShinjuku')));
 assert.equal(by.unagiKikuchi.date,'1/19 · 12:15 · 1인 · 타베로그');
 assert.equal(by.unagiKikuchi.diningStatus,'confirmed');
 const bebuya=by['bebuya-shibuya'];
 assert.equal(bebuya.day,10);assert.equal(bebuya.stop,'BEBU-YA 시부야점');
 assert.equal(bebuya.url,'https://tabelog.com/tokyo/A1303/A130301/13249575/');
 assert.match(bebuya.details.join(' '),/SHIBUYA 5층.*친구 포함 3인/);
 assert.equal(by.skytree,undefined);assert.equal(by.zutomayo,undefined);
 assert(!rows.some(r=>/hakone|ishikawa|osaka|fukuoka|yamazaki/.test(r.key)));
 assert.equal(by['hotel-dome'],undefined);assert.equal(by['flight-tw251-20270108'].leg,1);
 assert.equal(by['flight-mm809-20270120'].day,13);
 assert.equal(by['flight-mm809-20270120'].leg,1);
 assert.equal(bus.day,13);assert.equal(bus.leg,2);
 assert(!by['flight-tokyo']);assert(!by['flight-7c1129-20270108']);assert(!by['airport-bus-out']);assert(!by['flight-return-tokyo']);
});
test('the nine dining reservations match the latest reservation lists',()=>{
 const by=Object.fromEntries(P.build(context(),legacy).map(item=>[item.key,item]));
 const confirmed={
  sushiroShibuya:'1/8 · 18:45 · 1인 · 라인',maruhideNikko:'1/9 · 12:30 · 1인 · 타베로그',
  kamakuraShokudo:'1/13 · 12:45 · 1인 · 타베로그',enoshimaOsakana:'1/13 · 17:30 · 1인 · 타베로그',
  ikinoya:'1/14 · 14:00 · 1인 · TableCheck',fugetsu:'1/14 · 18:00 · 1인 · 타베로그',
  'bebuya-shibuya':'1/17 · 18:45 · 3인 · 타베로그',
  unagiKikuchi:'1/19 · 12:15 · 1인 · 타베로그',bistrotAbientot:'1/19 · 17:30 · 1인 · 타베로그'
 };
 for(const [key,date]of Object.entries(confirmed)){
  assert.equal(by[key].date,date,key);
  assert.equal(by[key].diningStatus,'confirmed',key);
  assert.equal(by[key].kind,'예약 완료',key);
  assert.equal(by[key].action,undefined,key);
 }
 assert.match(by.bistrotAbientot.url,/^https:\/\/yoyaku\.tabelog\.com\//);
 assert.notEqual(by.bistrotAbientot.confirmDate,'1/19 · 17:30');
 assert.match(by.enoshimaOsakana.details.join(' '),/기존 19:00 예약 취소 완료 확인/);
});
test('the Hot Pepper confirmations and Ginza sushi use the booked times and linked routes',()=>{
 const by=Object.fromEntries(P.build(context(),legacy).map(item=>[item.key,item]));
 for(const [key,date]of Object.entries({
  luvfish:'1/11 · 12:45 · 1인 · 핫페퍼',ninoyaShimbashi:'1/11 · 18:30 · 1인 · 핫페퍼',cafeZukke:'1/11 · 20:30 · 1인 · 핫페퍼',
  suzuCafeGinza:'1/15 · 15:30 · 1인 · 핫페퍼',sushiden:'1/15 · 18:00 · 1인 · 이큐',
  shaoyangchunAkiba:'1/18 · 12:30 · 1인 · 핫페퍼'
 })){
  assert.equal(by[key].date,date,key);
  assert.equal(by[key].diningStatus,'confirmed',key);
 }
 const january11=bundle.data.days[3].variants[0].stops;
 const [dinner,cafe,hotel]=january11.slice(-3),[out,back]=bundle.routes.days['4-main'].slice(-2);
 assert.deepEqual([dinner.planKey,cafe.planKey,hotel.planKey],['ninoyaShimbashi','cafeZukke','hotel']);
 assert.deepEqual([out.fromUid,out.toUid,back.fromUid,back.toUid],[dinner.uid,cafe.uid,cafe.uid,hotel.uid]);
 assert.deepEqual(out.parts.at(-1).coords.at(-1),[cafe.lat,cafe.lng]);
 assert.deepEqual(back.parts[0].coords[0],[cafe.lat,cafe.lng]);
 assert.deepEqual([out.fare.icYen,back.fare.icYen],[209,286]);
 assert.equal(january11.at(-1).start,'21:50');
 assert.equal(bundle.data.days[8].variants[0].stops.some(stop=>stop.planKey==='sushiden'),false);
});
test('canceled and replaced bookings leave the checklist',()=>{
 const c=context(),rows=P.build(c,legacy);
 const previous=c.days.flatMap(day=>day.replacedDiningBookings||[]).find(item=>item.key==='ginzakashiwa');
 assert.equal(previous.hideFromChecklist,true);
 assert.equal(c.metadata.cancelledBookings.length,3);
 const shinjuku=rows.find(item=>item.key==='haidilaoShinjuku');
 assert.equal(shinjuku.kind,'기존 예약 · 취소 확인');
 assert.match(shinjuku.note,/요코하마점 18:30 예약이 된 다음/);
 assert.equal(rows.find(item=>item.key==='haidilaoYokohama').action,'reserve');
 assert(!rows.some(item=>item.key==='ginzakashiwa'||item.key.startsWith('winter-cancelled-')));
 assert.deepEqual(rows.filter(item=>item.key==='sushiden').map(item=>item.date),['1/15 · 18:00 · 1인 · 이큐']);
 assert(!rows.some(item=>item.key==='matsumotoro'));
});
test('Shibuya Sky booking text and reminder use the current visit time when present',()=>{
 const c=context(),day=c.days.find(d=>d.n===11);
 day.variants[0].stops.push({planKey:'shibuyaSky',name:'시부야 스카이',time:'16:00~17:00'});
 const sky=P.build(c,legacy).find(item=>item.key==='shibuya-sky');
 assert.equal(sky.date,'1/18 · 16:00~17:00');
 assert.match(sky.note,/1\/18 16:00 입장 목표/);
 assert.match(sky.details[0],/1\/4부터.*1\/18 16:00/);
 assert.equal(sky.milestones[0][0],'2027-01-04T00:00:00+09:00');
});
test('booking dates and visit time derive from the plan without editing checklist literals',()=>{
 const c=context(),day=date=>c.days.find(d=>d.date===date);
 c.metadata={...c.metadata,returnDate:'2027-01-21'};
 day('01/09').date='01/16';
 day('01/12').date='01/13';
 day('01/15').variants[0].stops.find(s=>s.planKey==='sushiden').time='18:30-20:30';
 day('01/17').variants[0].stops.find(s=>s.planKey==='bebuya').time='19:00~20:30';
 const r=P.build(c,legacy);assert.match(r.find(x=>x.key==='fuji-excursion').date,/1\/13/);assert.match(r.find(x=>x.key==='fuji-excursion').milestones[0][0],/^2026-12-13/);assert.match(r.find(x=>x.key==='sushiden').date,/18:30/);
 assert.equal(r.find(x=>x.key==='sushiden').diningStatus,undefined);
 assert.equal(r.find(x=>x.key==='sushiden').diningDetails,undefined);
 assert.equal(r.find(x=>x.key==='bebuya-shibuya').date,'1/17 · 19:00 입장 목표');
 assert.equal(r.find(x=>x.key==='travel-insurance').date,'출국 전 · 1/8~1/21');
 assert.equal(r.find(x=>x.key==='nikko-express').milestones[0][0],'2026-12-16T09:00:00+09:00');
 assert(!r.find(x=>x.key==='fuji-excursion').orderSelection);assert(!r.find(x=>x.key==='nikko-express').orderSelection);
});
test('a removed destination removes its booking instead of keeping an unrelated day link',()=>{
 const c=context();for(const d of c.days)for(const v of d.variants)v.stops=v.stops.filter(s=>s.planKey!=='fujiStation');
 assert(!P.build(c,legacy).some(x=>x.key==='fuji-excursion'));
});
test('the arrival IC card and local buses are listed as on-site purchases for the active itinerary',()=>{
 const rows=P.onSite(context());
 assert(!rows.some(x=>x.name.includes('로프웨이')));
 assert.match(rows.find(x=>x.name==='TOURIST PASMO').note,/제2터미널 지하 1층/);
 assert(!rows.some(x=>x.name.includes('스카이라이너')));
 assert.equal(rows.find(x=>x.name.includes('레드라인')).date,'1/12');
 const nikkoBus=rows.find(x=>x.name.includes('주젠지온센'));
 assert.equal(nikkoBus.date,'1/9');
 assert.doesNotMatch(nikkoBus.note,/프리패스|NIKKO MaaS/);
 const dining=rows.filter(x=>x.group==='food');
 assert(!dining.some(x=>/오모이데 요코초|규카츠 아오나/.test(x.name)));
 assert(!dining.some(x=>/무기토로|요로이야|미즈마치/.test(x.name)));
 const chinatownSnack=dining.find(x=>x.name==='요코하마 차이나타운 간식 (선택)');
 assert.equal(chinatownSnack.date,'1/16');
 assert.match(chinatownSnack.note,/왕푸징.*에도세이.*하나만/);
 assert(!dining.some(x=>x.name.includes('민테이')));
 assert(dining.some(x=>x.name.includes('츠밋코')));
 assert(!dining.some(x=>/난타이|마루히데/.test(x.name)));
 assert(!dining.some(x=>/무테키야|가야시마|포니피리카|호토 후도 가와구치코 북본점/.test(x.name)));
 assert.equal(dining.find(x=>x.name==='호토 후도 가와구치코역 앞점').date,'1/12');
 assert.equal(dining.find(x=>x.name==='오코메토 오카즈 히가시긴자점').date,'1/15');
 assert.deepEqual(P.onSite({days:[]}),[]);
});
test('pre-departure prep items open the reservation photo dialog like other bookings',()=>{
 const src=require('node:fs').readFileSync(require.resolve('../japan-2027/reservations.js'),'utf8');
 const fn=src.slice(src.indexOf('function bookingPhoto'),src.indexOf('function railTickets'));
 assert.doesNotMatch(fn,/'prep'/);
 assert.match(fn,/group!=='food'/);
});
