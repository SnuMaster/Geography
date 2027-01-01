'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const T=require('../japan-2027/data-model');
const b=JSON.parse(fs.readFileSync(__dirname+'/../japan-2027/trip-update.json'));
T.prepare(b.data,b.routes);
const dayFor=date=>b.data.days.find(d=>d.date===date);
test('approved calendar has four excursions and the Yokohama waterfront itinerary',()=>{
 assert.equal(b.data.version,b.revision);
 assert.equal(b.routes.version,b.revision);
 assert.deepEqual(b.data.days.map(d=>d.n),Array.from({length:13},(_,i)=>i+1));
 assert.deepEqual(['01/09','01/12','01/13','01/16'].map(date=>dayFor(date).cityLabel),['닛코','가와구치코','가마쿠라·에노시마','요코하마']);
 const day=dayFor('01/16'),stops=day.variants[0].stops;
 assert.equal(day.title,'요코하마');
 assert.deepEqual(stops.slice(1,-1).map(s=>s.planKey),['kannai','bashamichiJubankan','nabegoya2027','zonohanaHarborView','osanbashi','minatonomieruoka','hikawamaru','yokohamaSeaBassPier','yokohamaSeaBassBayQuarter','kaldiYokohama','donkiKabukicho','haidilaoShinjuku']);
 assert.deepEqual(stops.filter(stop=>stop.kind==='food').map(stop=>stop.planKey),['bashamichiJubankan','nabegoya2027','haidilaoShinjuku']);
 const shipIndex=stops.findIndex(s=>s.planKey==='hikawamaru');
 const [ship,pier,bay,kaldi,donki,hotpot]=stops.slice(shipIndex);
 const [walk,ferry,upstairs,homeward,toHotpot]=b.routes.days[day.n+'-main'].slice(shipIndex);
 assert.deepEqual([kaldi.time,donki.time,hotpot.start],['18:00~18:40','19:45~20:20','20:30']);
 for(const [from,to,leg] of [[bay,kaldi,upstairs],[kaldi,donki,homeward],[donki,hotpot,toHotpot]]){
  assert.deepEqual([leg.fromUid,leg.toUid],[from.uid,to.uid]);
  assert.ok(leg.durationMinutes<=T.minutes(to.start)-T.minutes(from.end));
 }
 assert.deepEqual([walk.fromUid,walk.toUid],[ship.uid,pier.uid]);
 assert(T.minutes(pier.end)-T.minutes(pier.start)>=30);
 assert.ok(walk.parts.some(part=>part.mode==='walk'&&part.geometryAccuracy==='mapped'));
 assert.ok(walk.durationMinutes<=T.minutes(pier.start)-T.minutes(ship.end));
 assert.deepEqual([pier.end,bay.start,ferry.travel.depart,ferry.fare.min],['17:10','17:50','17:10',1500]);
 assert.deepEqual(ferry.parts.map(part=>[part.mode,part.geometryAccuracy]),[['ferry','schematic']]);
 assert.equal(ferry.travel.scope,'local');
 assert.match(ferry.connectionBackup.text,/모토마치·주카가이역.*미나토미라이선.*요코하마역/);
 const backup=new URL(ferry.connectionBackup.source);
 assert.equal(backup.searchParams.get('travelmode'),'transit');
 assert.match(backup.searchParams.get('origin'),/山下公園/);
 assert.deepEqual([homeward.fromUid,homeward.toUid],[kaldi.uid,donki.uid]);
 assert.equal(homeward.parts[0].from,kaldi.name);
 assert.equal(b.data.nightRows.find(row=>row[0]===day.date)[1],day.title);
 const parks=b.data.days.flatMap(d=>d.variants[0].stops).filter(stop=>stop.kind==='sight'&&/공원|교엔|은사정원/.test(stop.name));
 assert.deepEqual(parks.map(s=>s.name),['이노카시라공원','돈구리 히로바 공원','오이시공원','미나토노미에루오카 공원 전망대','신주쿠교엔']);
 assert(!b.data.days.some(d=>d.variants.some(v=>v.stops.some(s=>/메이지신궁|아사쿠사/.test(s.name)))));
 assert(!b.data.days.some(d=>/오사카|하코네|아타미|가와고에/.test(d.title)));
});
test('January 10 has enough time for dinner before the SHELTER show and a flexible return',()=>{
 const day=b.data.days[2],stops=day.variants[0].stops;
 const [park,locker,dinner,show,ramen,hotel]=stops.slice(-6);
 assert.equal(ramen.planKey,'ichiranNishiShinjuku');
 const legs=b.routes.days['3-main'];
 const [toShop,toPark,toLocker,toDinner,toShow,toRamen,toHotel]=legs.slice(-7);
 assert.deepEqual([toRamen.fromUid,toRamen.toUid,toRamen.fare.icYen+toHotel.fare.icYen],[show.uid,ramen.uid,345]);
 const [entry,record,shop]=stops.slice(-9,-6);
 assert.deepEqual([entry.planKey,record.planKey,shop.planKey,record.time,shop.time],['villageVanguardShimokitazawa','diskunionShimokitazawa','ragtagShimokitazawa','15:03~15:38','15:43~16:08']);
 const toRecord=legs.at(-8);
 assert.deepEqual([toRecord.fromUid,toRecord.toUid],[entry.uid,record.uid]);
 assert.ok(toRecord.durationMinutes<=T.minutes(record.start)-T.minutes(entry.end));
 assert.match(record.details.hours,/토일·공휴일 11:00~20:00/);
 assert(!stops.some(stop=>/VintageJam$/.test(stop.planKey||'')));
 for(const [from,to,leg] of [[record,shop,toShop],[shop,park,toPark],[park,locker,toLocker],[locker,dinner,toDinner]]){
  assert.deepEqual([leg.fromUid,leg.toUid],[from.uid,to.uid]);
  assert.ok(leg.durationMinutes<=T.minutes(to.start)-T.minutes(from.end));
 }
 assert.deepEqual([park.planKey,park.time],['donguriHirobaPark','16:12~16:17']);
 assert(!stops.some(stop=>/BONUS TRACK/.test(stop.name)));
 assert.deepEqual(stops.slice(1,6).map(s=>[s.name,s.time]),[['에테코 브레드','09:45~10:10'],['이노카시라공원','10:52~11:16'],['타레카츠 기치조지 북쪽 출구점','11:32~12:15'],['기치조지 선로드·다이쇼도리','12:18~12:33'],['고토쿠지','13:25~13:50']]);
 assert.equal(entry.time,'14:20~15:00');
 assert.match(day.important,/09:45.*13:25.*16:36.*16:45/);
 assert.equal(T.minutes(dinner.start)-T.minutes(locker.end)-toDinner.durationMinutes,9);
 assert.equal(locker.planKey,'shimokitazawaLocker');
 assert.equal(locker.time,'16:23~16:31');
 assert.match(locker.description,/중앙구 개찰구 밖 자동발매기 옆/);
 assert.equal(dinner.planKey,'newHaloShimokitazawa');
 assert.equal(dinner.time,'16:45~17:30');
 assert.equal(dinner.diningBooking.status,'confirmed');
 assert.equal(show.planKey,'shelterStartHereAgain');
 assert.equal(show.eventBooking.doors,'18:00');
 assert.equal(show.eventBooking.starts,'18:30');
 assert.equal(show.eventBooking.priceYen,3500);
 const {payment}=show.eventBooking;
 assert.deepEqual(payment,{amountYen:3840,paidOn:'2026-12-03',purchaseFeeYen:175,systemFeeYen:165});
 assert.equal(show.eventBooking.priceYen+payment.purchaseFeeYen+payment.systemFeeYen,payment.amountYen);
 assert.equal(show.details.costMin,payment.amountYen);
 assert.equal(show.eventBooking.ticketUrl,'https://livepocket.jp/e/r7wil');
 assert.equal(show.eventBooking.myTicketsUrl,'https://livepocket.jp/mytickets');
 assert.ok(T.minutes('17:40')-T.minutes(dinner.end)>=toShow.durationMinutes);
 assert.equal(toShow.toUid,show.uid);
 assert.equal(T.interval(show).end,null);
 assert.equal(hotel.time,'공연 종료 후');
 assert.equal(toHotel.departureAt,null);
 assert.equal(toHotel.arrivalAt,null);
 assert.equal(toHotel.fromUid,ramen.uid);
 assert.match(hotel.description,/짐 수령.*오다큐선 신주쿠.*니시신주쿠 고초메역 A2/);
 const paid=b.data.prepaidCosts.filter(item=>item.itinerary?.uid===show.uid);
 assert.deepEqual(paid.map(item=>[item.day,item.currency,item.amount]),[[3,'JPY',3840]]);
 const assistant=require('../japan-2027/assistant-core');
 const duplicate={...paid[0],id:'manual-ticket',category:'기타',memo:'공연 티켓'};
 const drink={...duplicate,id:'manual-drink',amount:600,memo:'음료'};
 const expenseRows=recorded=>assistant.tripExpenses(b.data,b.routes,recorded,()=> 'main').items.filter(item=>item.itinerary?.uid===show.uid);
 assert.deepEqual(expenseRows([duplicate]).map(item=>item.amount),[3840]);
 assert.deepEqual(expenseRows([drink]).map(item=>item.amount),[3840,600]);
});
test('the public itinerary begins at Daegu Airport and ends at Dongdaegu Station',()=>{
 const [airport]=b.data.days[0].variants[0].stops;
 const station=b.data.days[12].variants[0].stops.at(-1);
 const [flight]=b.routes.days['1-main'];
 const walk=b.routes.days['13-main'].at(-1);
 assert.equal(airport.name,'대구국제공항');
 assert.equal(station.name,'동대구역 택시 승강장');
 assert.equal(station.time,'버스 도착·짐 수령 후');
 assert.match(station.description,/도보 약 10분/);
 assert.equal(station.start,null);
 assert.equal(walk.departureAt,null);
 assert.equal(walk.arrivalAt,null);
 assert.equal(b.data.nightRows.at(-1)[2],station.time);
 assert.deepEqual(flight.parts[0].coords[0],[airport.lat,airport.lng]);
 assert.deepEqual(walk.parts.at(-1).coords.at(-1),[station.lat,station.lng]);
 assert(!['1-main','13-main'].some(key=>b.routes.days[key].slice(0,key==='1-main'?-1:undefined).some(leg=>leg.parts.some(part=>part.mode==='taxi'))));
});
test('the two days swap while the 1/11 holiday stays on the calendar',()=>{
 const day=b.data.days[3],shibuya=b.data.days[9],garden=shibuya.variants[0].stops.find(s=>s.name==='신주쿠교엔');
 assert.match(day.title,/마루노우치/);
 assert.match(shibuya.title,/시부야/);
 assert.equal(shibuya.publicHoliday,undefined);
 assert.equal(day.publicHoliday.name,'성년의 날');
 assert.equal(garden.start,'09:10');
 assert.match(garden.details.hours,/일요일 09:00~16:30/);
 require('../japan-2027/rail-departure-profiles');
 assert(globalThis.RailDepartureProfiles.holidays.includes(T.date(day.n)));
});
test('Jan 18 visits Sensoji before lunch and keeps Jinbocho and the bass street and the screw shop before the 16:20 meetup',()=>{
 const day=dayFor('01/18'),stops=day.variants[0].stops,legs=b.routes.days[day.n+'-main'];
 const [hotel,temple,lunch,street,shosen,bass,bridge,screw,meet,sushiro,night]=stops;
 assert.deepEqual(stops.map(s=>s.planKey),['hotel','sensoji','shaoyangchunAkiba','jimbochoBookStreet','shosenGrande','ochanomizuBassStreet','hijiribashi','sengokuDensho','akihabaraMeet','sushiroAkihabara','hotel']);
 assert.deepEqual([bridge.time,screw.time,meet.time,sushiro.time,night.time],['15:34~15:50','15:59~16:13','16:20~18:20','18:30~20:00','21:45~22:05']);
 assert.equal(hotel.end,'09:00');
 assert.deepEqual([temple.time,street.time,shosen.time,bass.time],['09:48~11:50','13:50~14:30','14:35~14:55','15:05~15:30']);
 assert.match(shosen.details.hours,/11:00~20:00/);
 assert.deepEqual(legs.flatMap(l=>l.parts.filter(p=>['metro','rail'].includes(p.mode)).map(p=>[p.lineId,p.from,p.to])),[
  ['Toei.Oedo','니시신주쿠 고초메','도초마에'],['Toei.Oedo','도초마에','우에노오카치마치'],['TokyoMetro.Ginza','우에노히로코지','아사쿠사'],['TokyoMetro.Ginza','아사쿠사','스에히로초'],['Toei.Shinjuku','이와모토초','진보초'],
  ['JR-East.ChuoSobuLocal','아키하바라','신주쿠'],['Toei.Oedo','신주쿠','니시신주쿠 고초메']
 ]);
 assert.equal(b.data.metadata.transportPlan.pasmo.days.find(r=>r.day===day.n).amount,209);
 assert.deepEqual(legs.map(l=>l.fare.passEligible?l.fare.passExtraMin:l.fare.icYen),[0,0,0,0,0,0,0,0,0,209]);
 assert.equal(lunch.diningBooking.arrival,'2027-01-18T12:30');
 assert.equal(lunch.diningBooking.status,'confirmed');
 assert.match(bass.address,/神田駿河台2-2/);
 assert.match(meet.description,/16:20.*아키하바라.*친구/);
 assert.doesNotMatch(JSON.stringify(day),/포켓몬/);
 assert.equal(b.data.nightRows.find(row=>row[0]===day.date)[2],night.time);
 for(const [i,leg] of legs.entries()){
  const from=stops[i],to=stops[i+1];
  assert.deepEqual([leg.fromUid,leg.toUid],[from.uid,to.uid]);
  assert.deepEqual(leg.parts[0].coords[0],[from.lat,from.lng]);
  assert.deepEqual(leg.parts.at(-1).coords.at(-1),[to.lat,to.lng]);
 }
 const roads=require('../japan-2027/offline-roads'),streetManifest=require('../japan-2027/assets/offline-streets/tokyo-12/manifest.json');
 assert.ok(roads.covers(streetManifest.days[day.n],roads.centres(day,b.routes)));
 for(const [i,leg] of legs.entries())if(stops[i+1].start)assert(T.minutes(stops[i+1].start)-T.minutes(stops[i].end)>=leg.durationMinutes,leg.from+' → '+leg.to);
});
test('public map stops have unique new IDs, sources and one connected leg per interval',()=>{
 const ids=new Set();
 for(const d of b.data.days)for(const v of d.variants){const legs=b.routes.days[d.n+'-'+v.id];assert.equal(legs.length,Math.max(0,v.stops.length-1));assert(legs.every(l=>l.parts?.length),'App requires one explicit part per connection');
  v.stops.forEach((s,i)=>{assert(!ids.has(s.uid));ids.add(s.uid);assert.match(s.uid,/^t27-[a-z0-9]+-[a-z0-9_.-]+$/i);if(s.kind==='home'){assert.equal(s.lat,null);assert.equal(s.lng,null);}else{assert(Number.isFinite(s.lat)&&Number.isFinite(s.lng),s.name);assert(s.source||s.coordinateSource||s.details?.sources?.length,s.name);}
   if(i){assert.equal(legs[i-1].fromUid,v.stops[i-1].uid);assert.equal(legs[i-1].toUid,s.uid);}
  });
 }
});
test('scheduled meals have a dated stop, address and menu',()=>{
 const all=b.data.days.flatMap(d=>d.variants[0].stops);
 const expected=[
  ['maruhideNikko','sakaeyaNikko','meijiCakeNikko','kanayaTerrace','negishiShinjuku','misterDonutShinjuku'],['etecoBread','tarekatsu','newHaloShimokitazawa','ichiranNishiShinjuku'],['luvfish','nezuKamachiku','cafeZukke'],['idatenKawaguchiko','tonchinkan'],
  ['kamakuraShokudo','enoshimaOsakana'],['iroriToyosu','takoyakiMuseum','fugetsu'],['okomeOkazu','painMaisonGinza','kanadayaGinza','tricoloreGinza','sushiden'],
  ['bashamichiJubankan','nabegoya2027','haidilaoShinjuku'],['shinpachiGyoen','katsugyuHarajuku','nextDoorShibuya','bebuya'],['shaoyangchunAkiba','sushiroAkihabara'],['kayabaCoffee','unagiKikuchi','bistrotAbientot']
 ];
 const days=b.data.days.slice(1,12);
 for(const [i,d] of days.entries()){
  const dining=d.variants[0].stops.filter(s=>s.kind==='food');
  assert.deepEqual(dining.map(s=>s.planKey),expected[i],d.date);
  for(const s of dining){
   assert(s.jp&&s.address&&s.details.menu&&s.details.mealSlot,s.name);
   assert.equal(b.data.food[s.foodKey||s.planKey].name,s.name);
   if(s.diningBooking){
    const v=d.variants[0],i=v.stops.indexOf(s),legs=b.routes.days[d.n+'-main'];
    assert.equal(s.diningBooking.arrival,T.date(d.n)+'T'+s.start);
    assert.equal(s.diningBooking.partySize,['bebuya','sushiroAkihabara'].includes(s.planKey)?3:1);
    assert(T.minutes(s.start)-T.minutes(v.stops[i-1].end)>=legs[i-1].durationMinutes,s.name);
    assert(T.minutes(v.stops[i+1].start)-T.minutes(s.end)>=legs[i].durationMinutes,s.name);
   }
  }
 }
 const [firstDinner]=b.data.days[0].variants[0].stops.filter(s=>s.kind==='food');
 assert.equal(firstDinner.planKey,'sushiroShibuya');
 assert.equal(firstDinner.diningBooking.arrival,'2027-01-08T18:45');
 assert.match(firstDinner.details.reservationNote,/예약 완료/);
 assert.equal(firstDinner.details.mealSlot,'저녁');
 assert.deepEqual(b.data.days[0].mealNotes,[{slot:'점심',name:'미정'}]);
 assert.deepEqual(b.data.days[11].mealNotes,[]);
 assert(dayFor('01/09').meals.some(name=>name.startsWith('네기시')));
 assert(dayFor('01/10').meals.includes('이치란 니시신주쿠점'));
 assert(!all.some(s=>/도쿄 돔 호텔|스시노미도리/.test(s.name)));
 assert(all.some(s=>s.name==='도쿄 기프트 팔레트'));
 const [checkin,dinner,bic,drug,gu,donki,hotel]=b.data.days[0].variants[0].stops.slice(-7);
 assert.deepEqual([checkin,dinner,bic,drug,gu,donki,hotel].map(stop=>stop.planKey),[undefined,'sushiroShibuya','bicShibuyaEast','sunDrugShibuya','guShibuya','megaDonkiShibuya','hotel']);
 assert.deepEqual([checkin,dinner,bic,drug,gu,donki,hotel].map(stop=>stop.start),['17:30','18:45','20:00','20:30','21:07','21:44','22:55']);
 assert.match(gu.details.hours,/11:00~22:00/);
 assert(gu.end<'22:00');assert(bic.end<'22:00');assert.equal(bic.details.hours,'10:00~22:00');
 assert.equal(b.data.nightRows.find(row=>row[0]==='01/08')[2],hotel.time);
 assert.equal(donki.details.hours,'24시간 영업');
 assert.equal(drug.details.hours,'09:30~23:00');assert.equal(drug.end,'21:00');assert(!b.data.days[0].variants[0].stops.some(s=>/OS드럭/.test(s.name)));
 const dayOne=b.routes.days['1-main'];
 assert(dayOne.slice(-5,-1).every((leg,i)=>leg.durationMinutes<=(i?6:10)&&leg.parts.every(part=>part.mode==='walk'&&part.geometryAccuracy==='mapped')));
 for(const [leg,rail,metro] of [[dayOne.at(-6),['신주쿠','시부야'],['니시신주쿠 고초메','신주쿠']]]){
  assert.deepEqual(leg.parts.filter(part=>part.mode==='rail').map(part=>[part.from,part.to]),[rail]);
  assert.deepEqual(leg.parts.filter(part=>part.mode==='metro').map(part=>[part.from,part.to]),[metro]);
  assert.equal(leg.fare.icYen,377);
 }
 const taxiHome=dayOne.at(-1);
 assert.deepEqual(taxiHome.parts.map(part=>part.mode),['taxi']);
 assert.equal(taxiHome.fare.status,'variable');assert.match(taxiHome.connectionBackup.text,/渋64.*230엔/);
 assert.equal(b.data.metadata.transportPlan.pasmo.days[0].amount,178+377);
 for(const [i,d] of b.data.metadata.transportPlan.pasmo.days.entries())if([2,3,6,8,11].includes(i))assert.equal(d.amount,b.routes.days[(i+1)+'-main'].filter(l=>l.fare?.currency==='JPY'&&!l.travel&&!l.parts.some(p=>['flight','ferry','taxi'].includes(p.mode))).reduce((n,l)=>n+(i===11||(i===8&&l.legIndex===13)?l.fare.passEligible?0:l.fare.passExtraMin??l.fare.icYen??0:l.fare.icYen??0),0),d.date);
 assert(!b.data.days[0].variants[0].stops.some(s=>/규카츠 아오나|빅카메라 신주쿠|타워레코드 신주쿠/.test(s.name)));
 assert(!b.data.days[0].variants[0].stops.some(s=>s.planKey==='pokemonCenterShibuya'));
 assert.deepEqual(all.filter(s=>s.planKey==='donkiKabukicho').map(s=>s.uid),['t27-20261228-d9-donkiKabukicho']);
});
test('budget meal changes retain the bus departures and the confirmed Ginza dinner',()=>{
 const fuji=b.data.days[4].variants[0].stops;
 assert.equal(fuji[3].planKey,'idatenKawaguchiko');
 assert.equal(fuji[3].diningBooking.arrival,'2027-01-12T12:00');
 assert.equal(fuji[3].start,'12:00');
 const bus=b.routes.days['5-main'][3];
 assert.equal(bus.fromUid,fuji[3].uid);
 assert.equal(bus.toUid,fuji[4].uid);
 assert.deepEqual(bus.busTimetable.trips.slice(0,2),[['12:45','13:12'],['13:00','13:27']]);
 assert.equal(bus.connectionBackup.options[0].depart,'13:00');
 assert.equal(bus.connectionBackup.options[0].arrive,'13:27');
 assert.equal(bus.connectionBackup.options[0].visitStart,'13:31');
 assert.equal(fuji[4].end,'14:32');
 assert.match(fuji[4].description,/14:42.*13:31~14:32/);
 const ginza=dayFor('01/15').variants[0].stops;
 assert.equal(ginza[2].details.costMin,1265);
 assert.equal(ginza[2].diningBooking,undefined);
 assert.equal(ginza.find(stop=>stop.planKey==='sushiden').diningBooking.arrival,'2027-01-15T18:00');
});
test('Jan 17 Harajuku shopping reaches bakery reception before the confirmed entry',()=>{
 const day=b.data.days.find(day=>day.n===10),stops=day.variants[0].stops,legs=b.routes.days['10-main'];
 const [lunch,humanMade,ragtag,fender,bakery,teras,cafe,hmv,union,dinner,tower,bar,hotel]=stops.slice(3);
 assert.deepEqual(stops.slice(3).map(stop=>stop.planKey),['katsugyuHarajuku','humanMadeTokyo','ragtagHarajuku','fenderFlagshipTokyo','chiikawaBakery','terasHarakado','nextDoorShibuya','hmvRecordShibuya','unionRecordShibuya','bebuya','towerRecordsShibuya','heavenTokyo','hotel']);
 assert.deepEqual([lunch.time,humanMade.time,ragtag.time,fender.time,bakery.time,teras.time,cafe.time,hmv.time,union.time],['10:30~11:05','11:15~11:55','12:01~12:15','12:23~13:15','13:45~14:45','14:55~15:25','15:45~16:40','16:50~17:30','17:35~18:12']);
 assert.match(union.address,/渋谷PARCO B1F/);
 assert.match(lunch.address,/神宮前4-31-11.*B1F/);
 assert.match(lunch.details.reservationNote,/네기시 하라주쿠점/);
 assert.equal(humanMade.modeFromPrevious,'walk');
 assert.equal(fender.modeFromPrevious,'walk');
 const surface=legs[2].parts.find(part=>part.lineId==='JR-East.Yamanote');
 assert.deepEqual([surface.fromJa,surface.toJa,surface.geometryAccuracy],['新宿','原宿','mapped']);
 assert.equal(legs[2].fare.passExtraMax,155);
 assert.match(humanMade.address,/神宮前6-25-10/);
 assert.match(teras.address,/ハラカド.*3F/);
 assert.match(bakery.address,/オモカド.*3F/);
 assert.match(bakery.details.reservationNote,/13:45.*13:30/);
 assert.equal(bakery.timeConfidence,'user-confirmed-start');
 assert.equal(bakery.visitBooking.status,'confirmed');
 assert(T.minutes(fender.end)+legs[6].durationMinutes<=T.minutes(bakery.visitBooking.checkIn));
 for(const [index,leg] of legs.entries()){
  assert.deepEqual([leg.fromUid,leg.toUid],[stops[index].uid,stops[index+1].uid]);
  assert(leg.durationMinutes<=T.minutes(stops[index+1].start)-T.minutes(stops[index].end));
 }
 assert.ok([legs[3],legs[4],legs[5],legs[6],legs[7],legs[8],legs[10],legs[11]].every(leg=>leg.parts.every(part=>part.mode==='walk'&&part.geometryAccuracy==='mapped')));
 assert.deepEqual([cafe.diningBooking.status,cafe.diningBooking.arrival],['confirmed','2027-01-17T15:45']);
 assert.match(cafe.details.reservationNote,/예약 완료.*전석 금연/);
 assert(!stops.some(s=>s.planKey==='pokemonCenterShibuya'));
 assert.match(bakery.details.thingsToDo.join(' '),/14:45.*TERAS/);
 assert.doesNotMatch(JSON.stringify(stops.slice(7,11)),/친구 합류|친구 약속|15:15|17:25/);
 assert.match(dinner.details.reservationNote,/18:45 식당에서 친구 합류/);
 assert.deepEqual(day.rows,stops.map(s=>[s.time,s.name,s.description]));
 assert.ok(legs[11].walkDistanceM<350);
 assert.match(hmv.address,/宇田川町36-2/);
 assert.ok(legs[9].parts.every(p=>p.mode==='walk'));assert.ok(legs[9].walkDistanceM<550);assert.ok(legs[8].walkDistanceM<1200);
 assert.ok(T.minutes(dinner.start)-T.minutes(union.end)-legs[11].durationMinutes>=20);
 assert.equal(dinner.time,'18:45~20:15');
 assert.equal(dinner.diningBooking.status,'confirmed');
 assert.equal(dinner.diningBooking.partySize,3);
 assert(day.meals.includes(dinner.name));
 const toHotel=legs.at(-2);
 assert.deepEqual(toHotel.parts[0].coords.at(-1),toHotel.parts[1].coords[0]);
 assert.deepEqual([bar.time,hotel.time],['22:10~23:25','23:50~23:59']);
 assert.equal(toHotel.toUid,bar.uid);
 assert(legs.at(-1).parts.some(p=>p.lineId==='Toei.Oedo'));
 assert.equal(tower.time,'20:30~21:30');
 assert.match(tower.details.hours,/11:00~22:00/);
 assert.equal(tower.jp,'タワーレコード 渋谷店');
 assert.ok(legs[11].walkDistanceM<550);
 assert.equal(toHotel.parts[0].from,tower.name);
 assert.equal(toHotel.parts[0].to,'시부야');
 assert.equal(hotel.start,'23:50');
 assert.equal(b.data.nightRows.find(row=>row[0]===day.date)[2],hotel.time);
});
test('PASMO estimates and walking summaries agree with the active trip',()=>{
 const plan=b.data.metadata.transportPlan.pasmo;
 for(const row of plan.days){
  const day=b.data.days.find(d=>d.n===row.day);
  const notedAmount=day.note.match(/스이카 예상 ([\d,]+)엔/);
  if(notedAmount)assert.equal(row.amount,Number(notedAmount[1].replaceAll(',','')),day.date);
 }
 for(const date of ['01/11','01/15']){
  const day=dayFor(date);
  const fares=b.routes.days[day.n+'-main'].reduce((yen,leg)=>yen+(leg.fare.icYen??0),0);
  assert.equal(plan.days.find(row=>row.day===day.n).amount,fares,date);
 }
 assert.equal(plan.total,plan.days.reduce((yen,row)=>yen+row.amount,0));
 assert.equal(plan.totalWithSeaBass,plan.total+plan.seaBass);
 assert(plan.note.includes(plan.totalWithSeaBass.toLocaleString('ko-KR')+'엔'));
 for(const leg of b.routes.days['6-main']){
  const minutes=leg.summary.match(/^도보 · 약 (\d+)분$/);
  if(minutes)assert.equal(Number(minutes[1]),leg.durationMinutes,leg.to);
 }
});
test('Narita Express and airport movements retain the correct local dates and fares',()=>{
 const nex=b.routes.days['1-main'][2];
 assert.match(nex.summary,/나리타 익스프레스 32호/);assert.equal(nex.fare.icYen,3325);
 assert.equal(nex.departureAt,Date.parse('2027-01-08T15:18:00+09:00'));
 assert.equal(nex.arrivalAt,Date.parse('2027-01-08T16:41:00+09:00'));
 assert.equal(nex.parts.filter(p=>p.mode==='rail').length,1);
 const [flightOut]=b.routes.days['1-main'];
 assert.deepEqual(b.routes.days['1-main'].flatMap(l=>l.parts).filter(p=>p.mode==='bus').map(p=>p.lineId),[]);
 assert.equal(flightOut.fare.min,359000);
 assert.equal(flightOut.fare.purchase.keepWon,true);
 assert.equal(nex.fare.purchase.amount,29767);
 assert.equal(nex.fare.purchase.keepWon,true);
 assert.match(flightOut.summary,/TW251/);
 assert.equal(flightOut.departureAt,Date.parse("2027-01-08T11:10:00+09:00"));assert.equal(flightOut.arrivalAt,Date.parse("2027-01-08T13:20:00+09:00"));
 const [flightBack,busBack,walkToTaxi]=b.routes.days['13-main'];
 const local=b.data.days[11],returnDay=b.data.days[12];
 assert.equal(local.date,'01/19');
 assert.equal(returnDay.date,'01/20');
 assert(b.routes.days['12-main'].every(l=>l.serviceDate==='2027-01-19'&&l.parts.every(p=>p.mode!=='flight')));
 assert(b.routes.days['13-main'].every(l=>l.serviceDate==='2027-01-20'));
 assert.equal(local.variants[0].stops.at(-1).name,returnDay.variants[0].stops[0].name);
 assert(returnDay.variants[0].stops.every(s=>!s.dayOffset));
 assert.match(flightBack.summary,/MM809/);
 assert.equal(flightBack.fare.currency,'JPY');
 assert.equal(flightBack.fare.min,33130);
 assert.equal(flightBack.departureAt,Date.parse('2027-01-20T01:55:00+09:00'));
 assert.equal(flightBack.arrivalAt,Date.parse('2027-01-20T04:40:00+09:00'));
 assert.equal(busBack.departureAt,Date.parse('2027-01-20T06:20:00+09:00'));
 assert.equal(busBack.arrivalAt,Date.parse('2027-01-20T10:26:00+09:00'));
 assert.equal(busBack.fare.min,58800);
 assert.match(busBack.travel.notice,/10B-3.*동대구터미널 1층 하차장.*중간 승하차 정류장 없음/);
 assert.match(busBack.travel.notice,/동대구 직통 06:50편 또는 07:20편.*변경은 티머니GO/);
 assert.equal(busBack.parts[0].geometryAccuracy,'stop-verified-reference');
 assert.deepEqual(busBack.parts[0].coords,require('../scripts/tokyo-airport-geometry.json').rows.returnAirportBus.coords);
 assert.equal(returnDay.travelBookings.find(item=>item.key==='airport-bus-back-0620').leg,2);
 assert.equal(busBack.parts[0].operatorBrand,'kyungbuk-express');
 assert.equal(walkToTaxi.parts[0].mode,'walk');
 assert(!b.data.days[11].pendingReturn);
 const last=b.data.days[11].variants[0].stops;
 assert.equal(last.at(-3).time,'21:30~21:55');
 assert(last[0].description.includes(last.at(-3).start+' 수령'));
 assert(b.data.lodgingBooking.details.some(note=>note.includes(last.at(-3).start+' 수령')));
 assert.match(last.at(-3).name,/짐 수령/);
 assert.equal(last.at(-2).planKey,'bustaShinjuku');
 assert.equal(last.at(-2).time,'22:20~22:50');
 assert.equal(last.at(-1).name,'하네다공항 제3터미널');
 assert.equal(last.at(-1).start,'23:30');
 assert.match(last.at(-1).details.reservationNote,/1\/19 23:25부터 1\/20 01:05까지/);
 const airportLeg=b.routes.days['12-main'].at(-1);
 assert.equal(airportLeg.departureLocal,'2027-01-19T22:50');
 assert.equal(airportLeg.arrivalAt,Date.parse('2027-01-19T23:30:00+09:00'));
 assert.deepEqual(airportLeg.parts.map(p=>p.mode),['bus']);assert.equal(airportLeg.fare.min,1400);
 const toBus=b.routes.days['12-main'].at(-2);
 assert.deepEqual(toBus.choices.map(c=>c.key),['subway','taxi']);
 for(const c of toBus.choices){assert(c.set.parts.some(p=>p.mode===(c.key==='taxi'?'taxi':'metro')));assert(c.set.arrivalAt<=Date.parse('2027-01-19T22:20:00+09:00'));}
 assert.deepEqual(toBus.parts,toBus.choices[0].set.parts);
 assert.equal(airportLeg.routePreference,'google-maps-live-transit');
 assert.match(airportLeg.connectionBackup.text,/예약한 22:50편이 막차.*택시/);assert.deepEqual([airportLeg.fare.purchase.amount,airportLeg.fare.purchase.currency],[11500,'KRW']);
 assert.equal(b.data.days[11].travelBookings.find(item=>item.key==='airport-bus-haneda-2250').leg,airportLeg.legIndex);
 const airportStation=b.data.days[0].variants[0].stops.find(s=>s.uid===nex.fromUid);
 assert.match(airportStation.description,/일반 스이카.*기념용 일반 파스모.*JR 개찰구.*15:18/);
 assert.match(airportStation.details.floorMapUrl,/img_map_narita_2-3sta/);
 assert.deepEqual(busBack.connectionBackup.options.map(o=>o.depart),['06:50','07:20']);
});
test('single Nishishinjuku stay, daily breakfasts and lakeshore scenery',()=>{
 assert.match(b.data.days[11].variants[0].stops[0].name,/니시신주쿠 고초메 에키마에 타워 · 체크아웃/);
 assert(b.data.days.slice(1,12).every(d=>d.breakfast.startsWith(d.variants[0].stops[0].start+'쯤 기상')&&T.minutes(d.variants[0].stops[0].end)-T.minutes(d.variants[0].stops[0].start)>=60&&/맥도날드|마쓰야|고마치|쓰키지|주반칸|신파치|카야바/.test(d.breakfast)));
 const nikko=dayFor('01/09').variants[0].stops;
 assert(nikko.some(s=>s.planKey==='kegon'));assert(nikko.some(s=>s.planKey==='chuzenji'));assert(!nikko.some(s=>s.planKey==='sanbon'));
 assert(!nikko.some(s=>/도쇼구/.test(s.name)));
});
test('the Odaiba deck and revised restaurant pins have connected routes',()=>{
 const [odaiba,nikko,tower]=['01/14','01/09','01/11'].map(dayFor);
 const stops=odaiba.variants[0].stops,deckIndex=stops.findIndex(stop=>stop.planKey==='odaibaDecksSea');
 const [market,deck]=stops.slice(deckIndex-1,deckIndex+1);
 const deckLeg=b.routes.days['7-main'][deckIndex-1];
 assert.equal(market.planKey,'senkyaku');
 assert(!stops.some(stop=>stop.planKey==='toyosu'));
 assert.deepEqual(stops.slice(1,4).map(s=>s.planKey),['streetKartAkiba2','iroriToyosu','senkyaku']);
 assert.equal(stops.find(stop=>stop.planKey==='iroriToyosu').time,'13:30~14:20');
 assert.equal(deck.time,'16:00~16:18');
 assert.deepEqual([deckLeg.fromUid,deckLeg.toUid],[market.uid,deck.uid]);
 assert.equal(deckLeg.parts.at(-1).mode,'walk');
 assert.deepEqual(deckLeg.parts.at(-1).coords.at(-1),[deck.lat,deck.lng]);
 assert.doesNotMatch(JSON.stringify([odaiba,b.routes.days['7-main']]),/건담 베이스|gundam-base\.net|유니콘 건담|15:00 변신/);
 for(const [day,expectedName] of [[nikko,'마루히데 식당'],[tower,'네즈 카마치쿠']]){
  const stops=day.variants[0].stops,index=stops.findIndex(stop=>stop.name===expectedName),meal=stops[index];
  const [inbound,outbound]=b.routes.days[day.n+'-main'].slice(index-1,index+1);
  assert(day.meals.includes(expectedName));
  assert.equal(b.data.food[meal.foodKey].name,expectedName);
  assert.deepEqual(inbound.parts.at(-1).coords.at(-1),[meal.lat,meal.lng]);
  assert.deepEqual(outbound.parts[0].coords[0],[meal.lat,meal.lng]);
  assert(T.minutes(meal.start)-T.minutes(stops[index-1].end)>=inbound.durationMinutes);
  assert(T.minutes(stops[index+1].start)-T.minutes(meal.end)>=outbound.durationMinutes);
 }
 const towerStops=tower.variants[0].stops,photoIndex=towerStops.findIndex(stop=>stop.planKey==='shibaSevenElevenTower');
 const [hotel,mocha,gift,lunch,character,stamp,kitte,marunouchi]=towerStops;
 assert(!towerStops.some(stop=>stop.planKey==='chiikawaBakeryMini'));
 assert.equal(hotel.end,'09:20');
 assert.equal(mocha.planKey,'mochaShinjuku');
 assert.equal(mocha.time,'10:00~11:15');
 assert.match(mocha.details.hours,/밥 시간 10:30/);
 assert.match(mocha.description,/09:45~09:50.*현장 대기.*11:15/);
 assert.match(mocha.details.reservationNote,/현장 도착 순서/);
 assert.equal(mocha.details.costLabel,'공휴일 10분당 407엔');
 assert.match(mocha.details.costNote,/80분 3,256엔.*클룩 24,600원.*30분/);
 assert.equal(gift.time,'11:55~12:25');
 assert.equal(lunch.diningBooking.arrival,'2027-01-11T12:45');
 assert.equal(character.planKey,'character');
 assert.equal(character.time,'14:00~15:00');
 assert.equal(stamp.planKey,'tokyoStationStamp');
 assert.match(kitte.name,/KITTE/);
 assert.equal(kitte.time,'15:30~16:10');
 assert.equal(marunouchi.planKey,'marunouchi');
 assert.equal(marunouchi.time,'16:15~16:25');
 assert.equal(towerStops[8].planKey,'portDeck');
 assert.equal(towerStops[8].time,'16:43~16:58');
 assert(!towerStops.some(stop=>stop.planKey==='butterBieiMarunouchi'));
 assert.equal(b.data.food.butterBieiMarunouchi,undefined);
 assert.doesNotMatch(JSON.stringify(tower),/BUTTER|구움과자/);
 assert.match(dayFor('01/11').note,/14:00~15:00.*KITTE.*16:25 출발.*포트 데크/);
 const jan11Legs=b.routes.days['4-main'];
 assert.deepEqual(jan11Legs.slice(0,2).map(l=>l.parts.find(p=>p.lineId).lineId),['Toei.Oedo','JR-East.ChuoRapid']);
 assert.equal(jan11Legs.reduce((sum,l)=>sum+l.fare.icYen,0),1411);
 for(const [i,leg] of jan11Legs.entries()){
  assert(T.minutes(towerStops[i+1].start)-T.minutes(towerStops[i].end)>=leg.durationMinutes,leg.from+' → '+leg.to);
 }
 const [view,photo,kamachiku,cafe]=towerStops.slice(photoIndex-1,photoIndex+3);
 assert.deepEqual([view.planKey,photo.planKey,kamachiku.planKey,cafe.planKey],
  ['tower','shibaSevenElevenTower','nezuKamachiku','cafeZukke']);
 assert.equal(view.time,'17:20~17:32');
 assert.equal(photo.time,'17:45~18:00');
 assert.equal(photo.address,'東京都港区芝3丁目15-9');
 assert.equal(kamachiku.diningBooking.arrival,'2027-01-11T19:00');
 assert.equal(cafe.diningBooking.arrival,'2027-01-11T21:00');
 const [photoWalk,toDinner,outbound]=b.routes.days['4-main'].slice(photoIndex-1,photoIndex+2);
 assert.equal(photoWalk.routePreference,'google-maps-live-walking');
 assert.equal(photoWalk.fare.icYen,0);
 assert(T.minutes(photo.start)-T.minutes(view.end)>=photoWalk.durationMinutes);
 assert.deepEqual(photoWalk.parts.at(-1).coords.at(-1),[photo.lat,photo.lng]);
 assert.deepEqual(toDinner.parts[0].coords[0],[photo.lat,photo.lng]);
 assert.deepEqual(toDinner.parts.filter(part=>part.mode==='metro').map(p=>[p.lineId,p.from,p.to]),
  [['Toei.Mita','시바코엔','오테마치'],['TokyoMetro.Chiyoda','오테마치','네즈']]);
 assert.deepEqual(outbound.parts.filter(part=>part.mode==='metro').map(part=>[part.from,part.to]),[['네즈','신오차노미즈'],['오가와마치','신주쿠산초메']]);
});
test('Naka-dori lights fit after the Ginza sushi booking and before the hotel return',()=>{
 const day=dayFor('01/15'),[sushi,light,hotel]=day.variants[0].stops.slice(-3),[inbound,outbound]=b.routes.days['8-main'].slice(-2);
 assert.deepEqual([sushi.planKey,light.planKey,hotel.planKey],['sushiden','marunouchiNakadori','hotel']);
 assert.equal(sushi.diningBooking.arrival,'2027-01-15T18:00');
 assert.equal(light.time,'20:24~20:46');
 assert.match(light.details.hours,/2027\/2\/14까지 16:00~23:00/);
 assert(T.minutes(light.start)-T.minutes(sushi.end)>=inbound.durationMinutes);
 assert(T.minutes(hotel.start)-T.minutes(light.end)>=outbound.durationMinutes);
 assert.deepEqual(inbound.parts.at(-1).coords.at(-1),[light.lat,light.lng]);
 assert.deepEqual(outbound.parts[0].coords[0],[light.lat,light.lng]);
 assert.deepEqual(outbound.parts.filter(p=>['rail','metro'].includes(p.mode)).map(p=>[p.lineId,p.from,p.to]),[['JR-East.ChuoRapid','도쿄','신주쿠'],['Toei.Oedo','신주쿠','니시신주쿠 고초메']]);
 assert.equal(outbound.fare.icYen,431);
});
test('Ginza keeps the pudding shop, the non-smoking coffee house, a sunset roof and a clothing stop before the confirmed sushi dinner',()=>{
 const day=dayFor('01/15'),stops=day.variants[0].stops,index=stops.findIndex(s=>s.planKey==='ginzaSixGarden');
 const chain=stops.slice(index-5,index+4),[muji,daiso,hands,pudding,cafe,roof,ancora,dover,sushi]=chain;
 assert.doesNotMatch(JSON.stringify(day),/artAquarium|아트 아쿠아리움|kabukizaTsuchigumo|ginzaLion|midtownGardenIllumination/);
 assert.deepEqual([stops[index-6],...chain].map(s=>[s.planKey,s.time]),[['itoya','13:00~13:50'],['muji','14:00~14:30'],['daisoGinza','14:34~14:57'],['handsGinza','15:00~15:20'],['kanadayaGinza','15:29~15:42'],['tricoloreGinza','15:50~16:17'],['ginzaSixGarden','16:25~17:00'],['ancoraGinza','17:06~17:24'],['doverStreetMarketGinza','17:30~17:48'],['sushiden','18:00~20:00']]);
 assert.equal(cafe.diningBooking,undefined);
 assert.match(cafe.description,/전석 금연/);
 assert.doesNotMatch(JSON.stringify(day),/suzuCafe|스즈카페/);
 assert.equal(dover.kind,'shopping');
 assert.match(dover.address,/銀座6丁目9-5 ギンザコマツ西館/);
 assert.equal(sushi.diningBooking.status,'confirmed');
 for(const [offset,from] of [muji,daiso,hands,pudding,cafe,roof,ancora,dover].entries()){
  const to=chain[offset+1],leg=b.routes.days[day.n+'-main'][index-5+offset];
  assert.deepEqual([leg.fromUid,leg.toUid],[from.uid,to.uid]);
  assert.deepEqual([leg.from,leg.to],[from.name,to.name]);
  assert(leg.parts.some(part=>part.mode==='walk'&&part.geometryAccuracy==='mapped'));
  assert(leg.parts.every(part=>part.mode==='walk'&&part.geometryAccuracy==='mapped'||part.mode==='transfer'&&(part.geometryAccuracy==='mapped'||part.geometryAccuracy==='schematic'&&part.distanceM<=35)));
  assert(leg.durationMinutes<=T.minutes(to.start)-T.minutes(from.end));
 }
});
test('Jan 19 goes from Ueno to Iwamotocho and reaches Shibuya before Shinjuku and the airport',()=>{
 const day=b.data.days[11],stops=day.variants[0].stops,legs=b.routes.days['12-main'];
 assert.equal(day.date,'01/19');
 assert.deepEqual(stops.slice(1,-3).map(s=>s.planKey),['kayabaCoffee','unagiKikuchi','atreUeno','shibuyaStream','ikebeShibuya','bistrotAbientot','tochoNorthObservatory','shinjukuSignRing']);
 assert.deepEqual(stops.slice(2,-3).map(s=>s.start),['12:15','13:40','15:35','16:10','17:30','20:00','21:08']);
 assert.equal(stops[1].time,'10:15~11:20');
 assert.equal(stops[3].end,'14:50');
 assert(legs.slice(1,3).every(l=>l.parts[0].mode==='walk'&&l.parts[0].geometryAccuracy==='mapped'));
 assert.doesNotMatch(JSON.stringify(day),/빈티지 JAM|모노레일|SOMPO 미술관|sompoMuseum|시부야 스카이|신주쿠 미나미루미/);
 const lunch=stops.find(s=>s.planKey==='unagiKikuchi');
 assert.equal(lunch.time,'12:15~13:15');
 assert.equal(lunch.details.costMin,2100);
 assert.equal(lunch.diningBooking.status,'confirmed');assert.equal(lunch.diningBooking.arrival,'2027-01-19T12:15');assert.equal(lunch.diningBooking.partySize,1);assert.equal(lunch.diningBooking.cancellation.at,'2027-01-17T23:59');
 const toLunch=legs.find(l=>l.toUid===lunch.uid),toAtre=legs.find(l=>l.fromUid===lunch.uid),toShibuya=legs.find(l=>l.toUid===stops[4].uid);
 assert.deepEqual(toLunch.parts.filter(p=>p.mode==='metro').map(p=>[p.lineId,p.from,p.to]),[['TokyoMetro.Chiyoda','네즈','신오차노미즈'],['Toei.Shinjuku','오가와마치','이와모토초']]);
 assert.equal(toLunch.fare.icYen,286);
 assert.deepEqual(toAtre.parts.filter(p=>p.mode==='metro').map(p=>[p.lineId,p.fromCode,p.toCode]),[['TokyoMetro.Hibiya','H15','H18']]);
 assert.equal(toAtre.fare.icYen,178);
 assert.deepEqual(toShibuya.parts.filter(p=>p.mode==='metro').map(p=>[p.lineId,p.fromCode,p.toCode]),[['TokyoMetro.Ginza','G16','G01']]);
 assert.equal(toShibuya.fare.icYen,209);
 const dinner=stops.find(s=>s.planKey==='bistrotAbientot');
 assert.equal(dinner.time,'17:30~19:00');
 assert.equal(dinner.diningBooking.status,'confirmed');
 assert.equal(dinner.diningBooking.provider,'타베로그');
 assert.match(dinner.details.address,/渋谷エクセルホテル東急25F/);
 const [stream,ikebe]=stops.slice(4,6);
 assert.equal(ikebe.time,'16:10~17:10');
 assert.match(ikebe.address,/道玄坂1-7-4/);
 const [ikebeWalk,dinnerWalk]=legs.slice(4,6);
 for(const [from,to,leg] of [[stream,ikebe,ikebeWalk],[ikebe,dinner,dinnerWalk]]){
  assert.deepEqual([leg.fromUid,leg.toUid],[from.uid,to.uid]);
  assert(leg.parts.every(part=>part.mode==='walk'&&part.geometryAccuracy==='mapped'));
  assert(leg.durationMinutes<=T.minutes(to.start)-T.minutes(from.end));
 }
 assert.deepEqual(legs.find(l=>l.fromUid===dinner.uid).parts.filter(p=>['rail','metro'].includes(p.mode)).map(p=>p.lineId),['JR-East.Yamanote']);
 assert.deepEqual(legs[0].parts.filter(p=>p.mode==='metro').map(p=>p.to),['신주쿠','오가와마치','네즈']);
 const observatory=stops.at(-5);
 const [inbound,outbound,home]=legs.slice(-5,-2);
 assert.equal(observatory.end,'21:00');assert.equal(home.toUid,stops.at(-3).uid);assert(home.parts.every(p=>p.mode==='walk'&&p.geometryAccuracy==='mapped')&&home.durationMinutes<=T.minutes(stops.at(-3).start)-T.minutes(stops.at(-4).end));
 assert.equal(observatory.details.costMax,0);
 assert.match(observatory.details.hours,/북쪽 전망대.*22:00.*21:30/);
 assert.equal(inbound.fromUid,dinner.uid);
 assert.equal(inbound.toUid,observatory.uid);
 assert.equal(outbound.fromUid,observatory.uid);
 assert.deepEqual(inbound.parts[0].coords[0],[dinner.lat,dinner.lng]);
 assert(inbound.durationMinutes<=T.minutes(observatory.start)-T.minutes(dinner.end));
 assert.deepEqual(inbound.parts.at(-1).coords.at(-1),[observatory.lat,observatory.lng]);
 assert.deepEqual(outbound.parts[0].coords[0],[observatory.lat,observatory.lng]);
 assert([inbound.parts.at(-1),outbound.parts[0]].every(p=>p.mode==='walk'&&p.geometryAccuracy==='mapped'));
 assert(outbound.parts.every(p=>p.mode==='walk')&&outbound.durationMinutes<=15);
 assert.equal(T.minutes(legs.at(-1).departureLocal.slice(-5)),T.minutes(stops.at(-2).end));
 assert.ok(T.minutes(stops.at(-1).start)-T.minutes(stops.at(-2).end)>=legs.at(-1).durationMinutes);
 assert.equal(stops.at(-1).start,'23:30');
});
test('mapped geometry has actual intermediate vertices and no airport route is invented',()=>{
 for(const legs of Object.values(b.routes.days))for(const l of legs)for(const p of l.parts){
  if(p.geometryAccuracy==='mapped'&&p.distanceM>1500)assert(p.coords.length>2,p.line);
  if(p.geometryAccuracy==='schematic')assert(p.geometrySource,p.line);
 }
});

test('the reviewed outdoor walks use mapped paths with short entrance connections',()=>{
 for(const date of ['01/13','01/14','01/15','01/18']){
  const day=dayFor(date),legs=b.routes.days[day.n+'-main'];
  for(const leg of legs){
   assert(!leg.parts.some(part=>part.mode==='walk'&&part.geometryAccuracy==='schematic'&&part.distanceM>=35),leg.legId);
   for(const part of leg.parts.filter(part=>part.line==='출입구 참고 연결')){
    assert.equal(part.geometryAccuracy,'schematic');
    assert(part.distanceM<=35,leg.legId);
   }
  }
 }
});

test('active routes retain continuous public endpoints and explicit reference-only timing',()=>{
 const G=require('../japan-2027/location-core'),C=require('../japan-2027/command-core');
 let googleRoutes=0;
 for(const d of b.data.days)for(const v of d.variants){
  const legs=b.routes.days[d.n+'-'+v.id];
  assert.deepEqual(C.warnings(v.stops,legs).filter(w=>['overlap','travel'].includes(w.type)),[],d.n+' travel window');
  for(const [i,l]of legs.entries()){
   if(l.private||!l.parts.length)continue;
   const modes=l.parts.map(part=>part.mode);
   if(!modes.includes('flight')&&!modes.includes('ferry')){
    const mode=modes.some(mode=>['rail','metro','bus'].includes(mode))?'transit':modes.includes('taxi')?'driving':'walking';
    assert.equal(l.routePreference,'google-maps-live-'+mode);
    googleRoutes++;
   }else assert(!l.routePreference?.startsWith('google-maps-live-'));
   assert(G.distance([v.stops[i].lat,v.stops[i].lng],l.parts[0].coords[0])<=70,d.n+' start');
   assert(G.distance([v.stops[i+1].lat,v.stops[i+1].lng],l.parts.at(-1).coords.at(-1))<=70,d.n+' finish');
   for(let j=1;j<l.parts.length;j++)assert(G.distance(l.parts[j-1].coords.at(-1),l.parts[j].coords[0])<=70,d.n+' join');
   if(l.timeComparison){assert.equal(l.timeComparison.live,false);assert.equal(l.timeComparison.travelDateVerified,false);assert.equal(l.timeComparison.departureDate,'2027-'+d.date.replace('/','-'));assert.equal(l.timeComparison.totalMinutes,l.durationMinutes);}
  }
 }
 assert(googleRoutes>100);
 assert.equal(b.data.days[4].variants[0].stops[1].end,"09:30");
 const fuji=b.data.days[4],returnOrder=fuji.railOrders.find(order=>order.departure.time==='17:41');
 assert(!fuji.variants[0].stops.some(s=>s.planKey==='ropeway'));
 assert.match(fuji.variants[0].stops[1].description,/10번 승강장.*1호차 2A.*QR로 종이 승차권 수령/);
 assert.match(fuji.variants[0].stops[7].description,/48호 17:41 출발.*2호차 1A/);
 assert.equal(fuji.variants[0].stops[returnOrder.leg-1].end,'17:41');
 assert.match(b.routes.days['5-main'][returnOrder.leg-1].summary,/후지회유 48호/);
 const nikko=b.data.days.find(day=>day.date==='01/09'),nikkoStops=nikko.variants[0].stops,nikkoLegs=b.routes.days[nikko.n+'-main'];
 assert.equal(nikkoStops[0].end,'08:35');
 assert.equal(nikkoStops[1].start,'11:49');
 assert.equal(nikkoStops[9].end,'17:44');
 const [ichiran,,hotel]=nikkoStops.slice(-3),[toIchiran,,toHotel]=nikkoLegs.slice(-3);
 assert.equal(ichiran.planKey,'negishiShinjuku');
 assert.equal(ichiran.time,'20:20~21:10');
 assert.equal(ichiran.details.costMin,1500);
 assert.equal(ichiran.diningBooking,undefined);
 assert.equal(nikko.railOrders.find(order=>order.service==='스페이시아 X 12호').leg,toIchiran.legIndex);
 assert.equal(toIchiran.fare.purchaseQuote.amount,21700);
 assert.equal(toIchiran.fare.icYen+toHotel.fare.icYen,4432);
 assert.deepEqual(toHotel.parts.filter(part=>part.mode==='metro').map(part=>[part.fromJa,part.toJa]),[['新宿西口','都庁前'],['都庁前','西新宿五丁目']]);
 assert(T.minutes(ichiran.start)-T.minutes(nikkoStops[8].end)>=toIchiran.durationMinutes);
 assert(T.minutes(hotel.start)-T.minutes(ichiran.end)>=toHotel.durationMinutes);
 assert.deepEqual(nikkoStops.slice(2,5).map(s=>[s.planKey,s.start]),[['maruhideNikko','12:30'],['kegon','14:05'],['chuzenji','15:15']]);
 assert.equal(nikkoStops[2].diningBooking.arrival,'2027-01-09T12:30');
 assert(nikkoLegs[2].walkDistanceM+nikkoLegs[3].walkDistanceM<1700);
 assert.deepEqual(b.routes.days['5-main'][3].busTimetable.trips[0],['12:45','13:12']);
 assert.deepEqual(nikkoLegs[1].busTimetable.trips,[['12:15','12:21'],['12:45','12:51']]);
 assert.deepEqual(nikkoLegs[2].busTimetable.trips,[['13:19','13:58'],['13:36','14:15']]);
 assert.match(nikkoLegs[2].connectionBackup.text,/이로하자카.*신쿄와 도쇼구/);
 assert.match(nikkoLegs[4].connectionBackup.text,/기본 15:50 → 16:26 · 대체 16:30 → 17:06.*17:44.*38분/);
 assert.doesNotMatch(JSON.stringify(b.data.days[11]),/보관함|multiecube/);
});

test('recorded payments and the reference bus fare use separate totals',()=>{
 const Core=require('../japan-2027/assistant-core'),Fare=require('../japan-2027/fare-core'),Currency=require('../japan-2027/currency-display');
 const {items,estimates}=Core.tripExpenses(b.data,b.routes,[],()=> 'main');
 assert.deepEqual(Core.expenses(items,1).total,{KRW:624277,JPY:41789});
 const display=items.map(entry=>Currency.expense(entry,b.data.priceDisplay));
 assert.deepEqual(display.filter(entry=>entry.currency==='KRW').map(entry=>entry.amount),[26320,16400,83700,359000,29767,21000,38295,38295,11500]);
 assert.deepEqual(Core.expenses(display,1).total,{KRW:624277,JPY:41789});
 assert.equal(estimates.length,1);
 assert.deepEqual([estimates[0].amount,estimates[0].currency],[58800,'KRW']);
 assert.equal(Currency.expense(estimates[0],b.data.priceDisplay).amount,7135);
 assert.equal(items.filter(row=>row.category==='숙박비').length,0);
 assert.equal(b.data.days.reduce((total,day)=>total+Core.dayExpenses(items,day.n).filter(item=>item.category==='숙박비').reduce((sum,item)=>sum+item.amount,0),0),0);
 const saved=Core.itineraryExpense([],{day:1,variant:'main',type:'leg',uid:'d1-main-leg-1'},'KRW',359000,'항공료');
 assert.deepEqual(Core.expenses(Core.tripExpenses(b.data,b.routes,saved,()=> 'main').items,1).total,Core.expenses(items,1).total);
 const nikko=dayFor('01/09'),[out]=b.routes.days[nikko.n+'-main'];
 assert.notEqual(b.routes.days['1-main'][2].expenseUid,b.routes.days['1-main'][2].legId);
 const express=Core.itineraryExpense([],{day:nikko.n,variant:'main',type:'leg',uid:out.legId},'KRW',21000,'교통비');
 assert.deepEqual(Core.expenses(Core.tripExpenses(b.data,b.routes,express,()=> 'main').items,1).total,Core.expenses(items,1).total);
 assert.equal(Fare.summarize([out],{scope:'japan-rail'}).ic,1912);
 assert.equal(Fare.format(out.fare,out),'특급권 결제 · 21,000원');
 const [back,,hotelReturn]=b.routes.days[nikko.n+'-main'].slice(-3);
 const planned=Fare.summarize([back,hotelReturn],{scope:'japan-rail'});
 assert.equal(Fare.format(back.fare,back),'특급권 기록 금액 · 21,700원');
 assert.deepEqual([planned.krw,planned.ic,planned.prepaid.KRW],[21700,1912,0]);
 const correction=Core.itineraryExpense([],{day:nikko.n,variant:'main',type:'leg',uid:back.legId},'KRW',21700,'교통비');
 const actual=Core.tripExpenses(b.data,b.routes,correction,()=> 'main').items.find(item=>item.id===correction[0].id);
 assert.equal(actual.tripPayment,undefined);
 assert.equal(actual.paymentKey,undefined);
 assert.equal(Currency.expense(actual,b.data.priceDisplay).currency,'KRW');
 const fuji=b.routes.days['5-main'];
 assert.equal(Fare.format(fuji[1].fare,fuji[1]),'결제액 · 38,295원');
 assert.equal(Fare.format(fuji[7].fare,fuji[7]),'결제액 · 38,295원');
 assert.deepEqual(Fare.summarize([fuji[1],fuji[7]]).prepaid,{KRW:76590,JPY:0});
});
test('the Nikko afternoon takes the bus straight to the station, with one spare bus before the express',()=>{
 const day=dayFor('01/09'),stops=day.variants[0].stops,leg=b.routes.days['2-main'][4];
 assert(!stops.some(s=>s.planKey==='meguriCoffee'));assert.deepEqual(stops.slice(5,10).map(s=>s.time),['16:30~16:38','16:40~17:10','17:15~17:21','17:26~17:29','17:31~17:44']);
 assert.equal(leg.parts.find(p=>p.mode==='bus').toJa,'東武日光駅');assert.deepEqual(leg.busTimetable.trips,[['15:50','16:26'],['16:30','17:06']]);
 assert.equal(day.railOrders[1].leg,10);assert(T.minutes(stops[5].start)-T.minutes(stops[4].end)>=leg.durationMinutes);
});
test('morning cafes open the Yokohama and Ueno days',()=>{
 const at=(date,key)=>dayFor(date).variants[0].stops.find(s=>s.planKey===key);
 assert.equal(at('01/16','bashamichiJubankan').time,'10:08~10:40');
 assert.equal(dayFor('01/16').variants[0].stops[0].end,'08:50');
 const kayaba=at('01/19','kayabaCoffee');
 assert.equal(dayFor('01/19').variants[0].stops[0].end,'09:10');
 assert.match(kayaba.details.reservationNote,/예약 완료.*座敷/);assert.equal(kayaba.diningBooking.arrival,'2027-01-19T10:15');
 assert.equal(b.routes.days['12-main'][0].fare.icYen,317);
 assert.equal(at('01/19','shitamachiMuseum'),undefined);
});
test('outside the 72-hour pass, city hops use JR where the fare gap is small',()=>{
 const lines=(key,i)=>b.routes.days[key].at(i).parts.filter(p=>p.mode==='rail').map(p=>p.lineId);
 assert.deepEqual(lines('7-main',0),['JR-East.ChuoSobuLocal']);assert.deepEqual(lines('7-main',-1),['JR-East.ChuoSobuLocal']);
 assert.deepEqual(lines('8-main',-1),['JR-East.ChuoRapid']);
 assert.deepEqual(lines('9-main',0),['JR-East.ShonanShinjuku','JR-East.KeihinTohokuNegishi']);
 assert.deepEqual(lines('9-main',-3),['JR-East.ShonanShinjuku']);
 assert.equal(b.routes.days['1-main'].at(-1).parts[0].mode,'taxi');assert.deepEqual(lines('11-main',0),[]);
 assert.deepEqual(lines('4-main',7),['JR-East.KeihinTohokuNegishi']);assert.ok(lines('7-main',-3).includes('JR-East.KeihinTohokuNegishi'));assert.deepEqual(lines('9-main',-2),[]);
 const p=b.data.metadata.transportPlan.pasmo;assert.equal(p.total,p.days.reduce((n,d)=>n+d.amount,0));assert.ok(p.topups.reduce((n,d)=>n+d.amount,0)>=p.totalWithSeaBass);
});
