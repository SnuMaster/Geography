'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const T=require('../japan-2027/data-model');
const b=JSON.parse(fs.readFileSync(__dirname+'/../japan-2027/trip-update.json'));
T.prepare(b.data,b.routes);
test('approved calendar with Jan 9 empty and three excursions',()=>{
 assert.equal(b.revision,'20261203-tokyo-shelter-concert-1');
 assert.equal(b.data.version,b.revision);
 assert.equal(b.routes.version,b.revision);
 assert.deepEqual(b.data.days.map(d=>d.n),Array.from({length:13},(_,i)=>i+1));
 assert.deepEqual(b.data.days.filter(d=>[5,8,11].includes(d.n)).map(d=>d.cityLabel),['가와구치코','닛코','요코하마']);
 assert.equal(b.data.days[1].title,'일정 없음');assert.deepEqual(b.data.days[1].variants[0].stops,[]);assert.deepEqual(b.routes.days['2-main'],[]);
 const day11=b.data.days[10],stops=day11.variants[0].stops;
 assert.equal(day11.title,'요코하마 차이나타운·항구 야경');
 assert.deepEqual(stops.slice(1,-1).map(s=>s.planKey),['motomachiChukagai','santon','wangfujing','edosei','osanbashi','zonohanaHarborView','redBrick','nabeGoya','yokohamaSeaBassPier','yokohamaSeaBassBayQuarter','okkon']);
 const market=stops.findIndex(s=>s.planKey==='nabeGoya'),[pier,bay,dinner]=stops.slice(market+1);
 const [walk,ferry,indoor]=b.routes.days['11-main'].slice(market);
 assert.deepEqual([walk.fromUid,walk.toUid],[stops[market].uid,pier.uid]);
 assert.deepEqual(walk.parts.map(part=>[part.mode,part.geometryAccuracy]),[['walk','mapped']]);
 assert.ok(walk.durationMinutes<=T.minutes(pier.start)-T.minutes(stops[market].end));
 assert.deepEqual([pier.end,bay.start,ferry.travel.depart,ferry.fare.min],['17:15','17:50','17:15',1300]);
 assert.deepEqual(ferry.parts.map(part=>[part.mode,part.geometryAccuracy]),[['ferry','schematic']]);
 assert.equal(ferry.travel.scope,'local');
 assert.match(ferry.connectionBackup.text,/바샤미치역.*미나토미라이선.*기타히가시구치 A/);
 const backup=new URL(ferry.connectionBackup.source);
 assert.equal(backup.searchParams.get('travelmode'),'transit');
 assert.match(backup.searchParams.get('origin'),/馬車道駅/);
 assert.deepEqual([indoor.fromUid,indoor.toUid],[bay.uid,dinner.uid]);
 assert.equal(dinner.diningBooking.arrival,'2027-01-18T18:30');
 assert.equal(b.data.nightRows[10][1],day11.title);
 const parks=b.data.days.flatMap(d=>d.variants[0].stops).filter(stop=>stop.kind==='sight'&&/공원|교엔|은사정원/.test(stop.name));
 assert.deepEqual(parks.map(s=>s.name),['이노카시라공원','오이시공원','신주쿠교엔']);
 assert(!b.data.days.some(d=>/메이지신궁|메이지진구|아사쿠사/.test(JSON.stringify(d))));
 assert(!b.data.days.some(d=>/오사카|하코네|아타미|가와고에/.test(d.title)));
});
test('January 10 has enough time for dinner before the SHELTER show and a flexible return',()=>{
 const day=b.data.days[2],stops=day.variants[0].stops;
 const [dinner,show,hotel]=stops.slice(-3);
 const [toShow,toHotel]=b.routes.days['3-main'].slice(-2);
 assert.equal(dinner.planKey,'rakkan');
 assert.equal(dinner.time,'17:05~17:40');
 assert.equal(show.planKey,'shelterStartHereAgain');
 assert.equal(show.eventBooking.doors,'18:00');
 assert.equal(show.eventBooking.starts,'18:30');
 assert.equal(show.eventBooking.priceYen,3500);
 assert.equal(show.eventBooking.ticketUrl,'https://livepocket.jp/e/r7wil');
 assert.ok(T.minutes(show.start)-T.minutes(dinner.end)>=toShow.durationMinutes);
 assert.equal(toShow.toUid,show.uid);
 assert.equal(T.interval(show).end,null);
 assert.equal(hotel.time,'공연 종료 후');
 assert.equal(toHotel.departureAt,null);
 assert.equal(toHotel.arrivalAt,null);
 assert.equal(toHotel.fromUid,show.uid);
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
 assert(!['1-main','12-main','13-main'].some(key=>b.routes.days[key].some(leg=>leg.parts.some(part=>part.mode==='taxi'))));
});
test('the two days swap while the 1/11 holiday stays on the calendar',()=>{
 const day=b.data.days[3],shibuya=b.data.days[9],garden=shibuya.variants[0].stops.find(s=>s.name==='신주쿠교엔');
 assert.match(day.title,/마루노우치/);
 assert.match(shibuya.title,/시부야/);
 assert.equal(shibuya.publicHoliday,undefined);
 assert.equal(day.publicHoliday.name,'성년의 날');
 assert.equal(garden.start,'10:00');
 assert.match(garden.details.hours,/일요일 09:00~16:30/);
 require('../japan-2027/rail-departure-profiles');
 assert(globalThis.RailDepartureProfiles.holidays.includes(T.date(day.n)));
});
test('the museum is open in the Ueno morning itinerary without moving the lunch request',()=>{
 const day=b.data.days[5],stops=day.variants[0].stops,legs=b.routes.days['6-main'];
 const [hotel,museum,market,lunch]=stops;
 assert.equal(day.date,'01/13');
 assert.equal(hotel.end,'08:30');
 assert.equal(museum.planKey,'tokyoNationalMuseum');
 assert.equal(museum.time,'09:30~10:40');
 assert.equal(museum.details.costMax,1000);
 assert(museum.details.sources.some(url=>url.includes('date=2027-01-13')));
 assert.equal(market.time,'11:00~11:20');
 assert.equal(lunch.diningBooking.arrival,'2027-01-13T11:30');
 assert.equal(lunch.diningBooking.status,'requested');
 assert(legs[0].parts.some(p=>p.mode==='transfer'&&p.line.includes('우에노역 공원 개찰구')));
 assert(legs[0].durationMinutes>=legs[0].parts.reduce((total,p)=>total+p.durationMinutes,0));
 const point=[museum.lat,museum.lng];
 assert.deepEqual(legs[0].parts.at(-1).coords.at(-1),point);
 assert.deepEqual(legs[1].parts[0].coords[0],point);
 assert.doesNotMatch(JSON.stringify(day),/에도도쿄박물관|edoTokyoMuseum/);
 const [radio,shops]=stops.slice(4,6);
 assert.equal(radio.planKey,'radio');
 assert.equal(radio.time,'13:00~13:35');
 assert.equal(shops.time,'13:45~16:25');
 const direct=legs[3];
 assert.deepEqual([direct.fromUid,direct.toUid],[lunch.uid,radio.uid]);
 assert.deepEqual(direct.parts.filter(p=>['rail','metro'].includes(p.mode)).map(p=>[p.lineId,p.fromCode,p.toCode]),[['JR-East.Yamanote','JY04','JY03']]);
 assert.equal(direct.fare.icYen,155);
 assert.ok(direct.durationMinutes <= T.minutes(radio.start) - T.minutes(lunch.end));
 const roads=require('../japan-2027/offline-roads'),streetManifest=require('../japan-2027/assets/offline-streets/tokyo-12/manifest.json');
 assert.ok(roads.covers(streetManifest.days['6'],roads.centres(day,b.routes)));
});
test('public map stops have unique new IDs, sources and one connected leg per interval',()=>{
 const ids=new Set();
 for(const d of b.data.days)for(const v of d.variants){const legs=b.routes.days[d.n+'-'+v.id];assert.equal(legs.length,Math.max(0,v.stops.length-1));assert(legs.every(l=>l.parts?.length),'App requires one explicit part per connection');
  v.stops.forEach((s,i)=>{assert(!ids.has(s.uid));ids.add(s.uid);assert.match(s.uid,/^t27-(p1118|12|apa)-/);if(s.kind==='home'){assert.equal(s.lat,null);assert.equal(s.lng,null);}else{assert(Number.isFinite(s.lat)&&Number.isFinite(s.lng),s.name);assert(s.source||s.coordinateSource||s.details?.sources?.length,s.name);}
   if(i){assert.equal(legs[i-1].fromUid,v.stops[i-1].uid);assert.equal(legs[i-1].toUid,s.uid);}
  });
 }
});
test('every requested restaurant has its own dated stop, address and menu',()=>{
 const all=b.data.days.flatMap(d=>d.variants[0].stops);
 const expected=[['tarekatsu','rakkan'],['luvfish','matsumotoro'],['fudoEkimae','mentsudan'],['kurofunetei','aona'],['ikinoya','kukuru','fugetsu'],['restaurantNikko','tsumikko'],['okomeOkazu','sushiden'],['negishi','bebuya'],['santon','wangfujing','edosei','okkon'],['noboritei']];
 const days=b.data.days.slice(2,12);
 for(const [i,d] of days.entries()){
  const dining=d.variants[0].stops.filter(s=>s.kind==='food');
  assert.deepEqual(dining.map(s=>s.planKey),expected[i],d.date);
  for(const s of dining){
   assert(s.jp&&s.address&&s.details.menu&&s.details.mealSlot,s.name);
   assert.equal(b.data.food[s.foodKey].name,s.name);
   if(s.diningBooking){
    const v=d.variants[0],i=v.stops.indexOf(s),legs=b.routes.days[d.n+'-main'];
    assert.equal(s.diningBooking.arrival,T.date(d.n)+'T'+s.start);
    assert.equal(s.diningBooking.partySize,s.planKey==='bebuya'?3:1);
    assert(T.minutes(s.start)-T.minutes(v.stops[i-1].end)>=legs[i-1].durationMinutes,s.name);
    assert(T.minutes(v.stops[i+1].start)-T.minutes(s.end)>=legs[i].durationMinutes,s.name);
   }
  }
 }
 const [firstDinner]=b.data.days[0].variants[0].stops.filter(s=>s.kind==='food');
 assert.equal(firstDinner.planKey,'omoideYokocho');
 assert.equal(firstDinner.details.mealSlot,'저녁');
 assert.deepEqual(b.data.days[0].mealNotes,[{slot:'점심',name:'미정'}]);
 assert.deepEqual(b.data.days[11].mealNotes,[{slot:'저녁',name:'미정'}]);
 assert(b.data.days[7].meals.includes('저녁 자유식 · 당일 결정'));
 assert(!all.some(s=>/도쿄 돔 호텔|스시노미도리/.test(s.name)));
 assert(all.some(s=>s.name==='도쿄 기프트 팔레트'));
 const [dinner,donki,hotel]=b.data.days[0].variants[0].stops.slice(-3);
 assert.deepEqual([dinner.planKey,donki.planKey,hotel.planKey],['omoideYokocho','megaDonkiShibuya','hotel']);
 assert.equal(donki.name,'MEGA 돈키호테 시부야 본점');
 assert.equal(donki.start,'20:15');
 assert.equal(hotel.start,'21:45');
 assert(!b.data.days[0].variants[0].stops.some(s=>s.planKey==='pokemonCenterShibuya'));
 assert(!all.some(s=>s.planKey==='donkiKabukicho'));
 assert(all.some(s=>s.planKey==='drug'));
});
test('budget meal changes retain the bus departures and the confirmed Ginza dinner',()=>{
 const fuji=b.data.days[4].variants[0].stops;
 assert.equal(fuji[3].planKey,'fudoEkimae');
 assert.equal(fuji[3].details.costMin,1320);
 assert.equal(fuji[3].start,'11:45');
 const bus=b.routes.days['5-main'][3];
 assert.equal(bus.fromUid,fuji[3].uid);
 assert.equal(bus.toUid,fuji[4].uid);
 assert.deepEqual(bus.busTimetable.trips.slice(0,2),[['12:45','13:12'],['13:00','13:27']]);
 const ginza=b.data.days[8].variants[0].stops;
 assert.equal(ginza[2].details.costMin,1265);
 assert.equal(ginza[2].diningBooking,undefined);
 assert.equal(ginza.find(stop=>stop.planKey==='sushiden').diningBooking.arrival,'2027-01-16T18:00');
});
test('Shibuya gift shopping leaves time for the confirmed BEBU-YA dinner',()=>{
 const day=b.data.days[9];
 assert.equal(day.variants[0].stops.find(stop=>stop.planKey==='omotesandoHills').time,'13:15~13:45');
 const [centerGai,dinner,hotel]=day.variants[0].stops.slice(-3);
 const [toDinner,toHotel]=b.routes.days['10-main'].slice(-2);
 const pokemon=day.variants[0].stops.at(-4);
 assert.equal(pokemon.planKey,'pokemonCenterShibuya');
 assert.equal(pokemon.time,'16:45~17:35');
 assert.match(pokemon.address,/渋谷PARCO 6F/);
 assert.match(pokemon.description,/친구에게 줄 포켓몬 선물/);
 assert.match(pokemon.details.hours,/10:00~21:00/);
 assert.equal(b.routes.days['10-main'].at(-3).fromUid,pokemon.uid);
 assert.deepEqual([centerGai.planKey,dinner.planKey,hotel.planKey],['shibuya','bebuya','hotel']);
 assert.match(centerGai.name,/선택/);
 assert.match(centerGai.description,/PARCO에서 베부야로 바로/);
 assert.equal(dinner.time,'18:45~20:15');
 assert.equal(dinner.details.costMin,4000);
 assert(day.meals.includes(dinner.name));
 assert.equal(toDinner.parts[0].geometryAccuracy,'mapped');
 assert.equal(toDinner.durationMinutes,6);
 assert.deepEqual(toHotel.parts[0].coords.at(-1),toHotel.parts[1].coords[0]);
 assert.equal(hotel.start,'21:15');
 assert.equal(b.data.nightRows.find(row=>row[0]===day.date)[2],hotel.time);
});
test('Narita Express and airport movements retain the correct local dates and fares',()=>{
 const nex=b.routes.days['1-main'][2];
 assert.match(nex.summary,/나리타 익스프레스 32호/);assert.equal(nex.fare.icYen,3325);
 assert.equal(nex.departureAt,Date.parse('2027-01-08T15:18:00+09:00'));
 assert.equal(nex.arrivalAt,Date.parse('2027-01-08T16:41:00+09:00'));
 assert.equal(nex.parts.filter(p=>p.mode==='rail').length,1);
 const [flightOut]=b.routes.days['1-main'];
 assert(!b.routes.days["1-main"].some(l=>l.parts.some(p=>p.mode==="bus")));
 assert.equal(flightOut.fare.min,359000);
 assert.equal(nex.fare.purchase,undefined);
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
 assert.equal(flightBack.fare.min,28230);
 assert.equal(flightBack.departureAt,Date.parse('2027-01-20T01:55:00+09:00'));
 assert.equal(flightBack.arrivalAt,Date.parse('2027-01-20T04:40:00+09:00'));
 assert.equal(busBack.departureAt,Date.parse('2027-01-20T06:50:00+09:00'));
 assert.equal(busBack.arrivalAt,Date.parse('2027-01-20T10:56:00+09:00'));
 assert.equal(busBack.fare.min,45200);
 assert.match(busBack.travel.notice,/10B-3.*동대구터미널 1층 하차장.*중간 승하차 정류장 없음/);
 assert.match(busBack.travel.notice,/동대구 직통 07:20편 또는 08:00편.*이용일 운행과 좌석은 예매 화면에서 확인/);
 assert.equal(busBack.parts[0].geometryAccuracy,'stop-verified-reference');
 assert.deepEqual(busBack.parts[0].coords,require('../scripts/tokyo-airport-geometry.json').rows.returnAirportBus.coords);
 assert.equal(returnDay.travelBookings.find(item=>item.key==='airport-bus-back-0650').leg,2);
 assert.equal(busBack.parts[0].operatorBrand,'kyungbuk-express');
 assert.equal(walkToTaxi.parts[0].mode,'walk');
 assert(!b.data.days[11].pendingReturn);
 const last=b.data.days[11].variants[0].stops;
 assert.equal(last.at(-2).time,'19:25~19:55');
 assert(last[0].description.includes(last.at(-2).start+' 수령'));
 assert(b.data.lodgingBooking.details.some(note=>note.includes(last.at(-2).start+' 수령')));
 assert.match(last.at(-2).name,/짐 수령/);
 assert.equal(last.at(-1).name,'하네다공항 제3터미널');
 assert.equal(last.at(-1).start,'22:15');
 assert.equal(b.routes.days['12-main'].at(-1).departureLocal,'2027-01-19T20:50');
 const airportStation=b.data.days[0].variants[0].stops.find(s=>s.uid===nex.fromUid);
 assert.match(airportStation.description,/TOURIST PASMO.*JR 개찰구.*15:18/);
 assert.match(airportStation.details.floorMapUrl,/img_map_narita_2-3sta/);
 assert.deepEqual(busBack.connectionBackup.options.map(o=>o.depart),['07:20','08:00']);
});
test('single Nishishinjuku stay, daily breakfasts and lakeshore scenery',()=>{
 assert.match(b.data.days[11].variants[0].stops[0].name,/니시신주쿠 고초메 에키마에 타워 · 체크아웃/);
 assert(b.data.days.slice(2,12).every(d=>d.breakfast.includes('08:00')&&d.breakfast.includes('편의점')));
 const nikko=b.data.days[7].variants[0].stops;
 assert(nikko.some(s=>s.planKey==='kegon'));assert(nikko.some(s=>s.planKey==='chuzenji'));assert(!nikko.some(s=>s.planKey==='sanbon'));
 assert(!nikko.some(s=>/도쇼구/.test(s.name)));
});
test('the Gundam shop and revised restaurant pins have connected routes',()=>{
 const [odaiba,nikko,tower]=[6,7,3].map(i=>b.data.days[i]);
 const gundam=odaiba.variants[0].stops.find(stop=>stop.planKey==='diver');
 assert.equal(gundam.name,'건담 베이스 도쿄');
 assert.match(gundam.address,/7F/);
 assert.doesNotMatch(JSON.stringify([odaiba,b.routes.days['7-main']]),/유니콘 건담|15:00 변신/);
 for(const [day,expectedName] of [[nikko,'레스토랑 닛코'],[tower,'히비야 마츠모토로 본점']]){
  const stops=day.variants[0].stops,index=stops.findIndex(stop=>stop.name===expectedName),meal=stops[index];
  const [inbound,outbound]=b.routes.days[day.n+'-main'].slice(index-1,index+1);
  assert(day.meals.includes(expectedName));
  assert.equal(b.data.food[meal.foodKey].name,expectedName);
  assert.deepEqual(inbound.parts.at(-1).coords.at(-1),[meal.lat,meal.lng]);
  assert.deepEqual(outbound.parts[0].coords[0],[meal.lat,meal.lng]);
  assert(T.minutes(meal.start)-T.minutes(stops[index-1].end)>=inbound.durationMinutes);
  assert(T.minutes(stops[index+1].start)-T.minutes(meal.end)>=outbound.durationMinutes);
 }
 const matsumotoro=tower.variants[0].stops.find(stop=>stop.planKey==='matsumotoro');
 assert.equal(matsumotoro.time,'18:15~19:10');
 assert(b.routes.days['4-main'].find(leg=>leg.fromUid===matsumotoro.uid).parts.some(part=>part.mode==='metro'&&part.from==='가스미가세키'&&part.geometryAccuracy==='mapped'));
});
test('Ginza museum fits between shopping and the confirmed sushi dinner',()=>{
 const day=b.data.days[8],stops=day.variants[0].stops,index=stops.findIndex(s=>s.planKey==='artAquarium');
 const [museum,drug,sushi]=stops.slice(index,index+3);
 assert.equal(day.date,'01/16');
 assert(!stops.some(stop=>stop.planKey==='kabukizaTsuchigumo'));
 assert.equal(museum.time,'16:00~16:55');
 assert.match(museum.address,/銀座三越/);
 assert.deepEqual([museum.details.costMin,museum.details.costMax],[2500,2700]);
 assert.equal(drug.planKey,'drug');
 assert.match(drug.name,/선택/);
 assert.match(drug.description,/늦어지면.*스시 덴으로 바로/);
 assert.equal(sushi.start,'18:00');
 assert.equal(sushi.diningBooking.status,'confirmed');
});
test('Jan 19 uses the Ginza line from lunch to Shibuya and fits Shinjuku before the airport',()=>{
 const day=b.data.days[11],stops=day.variants[0].stops,legs=b.routes.days['12-main'];
 assert.equal(day.date,'01/19');
 assert.deepEqual(stops.slice(1,-2).map(s=>s.planKey),['atreUeno','shitamachiMuseum','noboritei','shibuyaStream','shibuyaSky','shinjukuMinamillumi','tochoNorthObservatory']);
 assert.deepEqual(stops.slice(2,-2).map(s=>s.start),['11:25','12:15','13:55','14:40','16:40','18:05']);
 assert.equal(stops[2].end,'12:00');
 assert.equal(stops[2].details.costMax,300);
 assert(legs.slice(1,3).every(l=>l.parts[0].mode==='walk'&&l.parts[0].geometryAccuracy==='mapped'));
 assert.doesNotMatch(JSON.stringify(day),/SOMPO 미술관|sompoMuseum/);
 const terrace=stops.find(s=>s.planKey==='shinjukuMinamillumi');
 assert.equal(terrace.end,'17:10');
 assert.match(terrace.details.hours,/2\/14.*16:30 점등/);
 const toShibuya=legs.find(l=>l.fromUid===stops.find(s=>s.planKey==='noboritei').uid);
 assert.deepEqual(toShibuya.parts.filter(p=>p.mode==='metro').map(p=>[p.lineId,p.from,p.to]),[['TokyoMetro.Ginza','우에노히로코지','시부야']]);
 assert.equal(toShibuya.fare.icYen,209);
 assert.equal(legs.find(l=>l.fromUid===stops.find(s=>s.planKey==='shibuyaSky').uid).parts.find(p=>p.mode==='rail').lineId,'JR-East.Yamanote');
 assert(legs[0].parts.some(p=>p.mode==='transfer'&&p.line.includes('아트레 역내')));
 const observatory=stops.at(-3);
 const [inbound,outbound]=legs.slice(-3,-1);
 assert.equal(observatory.details.costMax,0);
 assert.match(observatory.details.hours,/북쪽 전망대.*22:00.*21:30/);
 assert.equal(inbound.fromUid,terrace.uid);
 assert.equal(inbound.toUid,observatory.uid);
 assert.equal(outbound.fromUid,observatory.uid);
 assert.deepEqual(inbound.parts[0].coords[0],[terrace.lat,terrace.lng]);
 assert.equal(inbound.parts.length,1);
 assert(inbound.durationMinutes<=T.minutes(observatory.start)-T.minutes(terrace.end));
 assert.deepEqual(inbound.parts.at(-1).coords.at(-1),[observatory.lat,observatory.lng]);
 assert.deepEqual(outbound.parts[0].coords[0],[observatory.lat,observatory.lng]);
 assert([inbound,outbound].every(l=>l.parts[0].mode==='walk'&&l.parts[0].geometryAccuracy==='mapped'));
 assert(outbound.parts.some(p=>p.sourceFromId==='Toei.Oedo.Tochomae.1'&&p.sourceToId==='Toei.Oedo.NishiShinjukuGochome'));
 assert.equal(T.minutes(legs.at(-1).departureLocal.slice(-5))-T.minutes(stops.at(-2).end),55);
 assert.equal(stops.at(-1).start,'22:15');
});
test('mapped geometry has actual intermediate vertices and no airport route is invented',()=>{
 for(const legs of Object.values(b.routes.days))for(const l of legs)for(const p of l.parts){
  if(p.geometryAccuracy==='mapped'&&p.distanceM>1500)assert(p.coords.length>2,p.line);
  if(p.geometryAccuracy==='schematic')assert(p.geometrySource,p.line);
 }
});

test('active routes retain continuous public endpoints and explicit reference-only timing',()=>{
 const G=require('../japan-2027/location-core'),C=require('../japan-2027/command-core');
 let compared=0;
 for(const d of b.data.days)for(const v of d.variants){
  const legs=b.routes.days[d.n+'-'+v.id];
  assert.deepEqual(C.warnings(v.stops,legs).filter(w=>['overlap','travel'].includes(w.type)),[],d.n+' travel window');
  for(const [i,l]of legs.entries()){
   if(l.private||!l.parts.length)continue;
   assert(G.distance([v.stops[i].lat,v.stops[i].lng],l.parts[0].coords[0])<=70,d.n+' start');
   assert(G.distance([v.stops[i+1].lat,v.stops[i+1].lng],l.parts.at(-1).coords.at(-1))<=70,d.n+' finish');
   for(let j=1;j<l.parts.length;j++)assert(G.distance(l.parts[j-1].coords.at(-1),l.parts[j].coords[0])<=70,d.n+' join');
   if(l.timeComparison){compared++;assert.equal(l.timeComparison.live,false);assert.equal(l.timeComparison.travelDateVerified,false);assert.equal(l.timeComparison.departureDate,'2027-'+d.date.replace('/','-'));assert.equal(l.timeComparison.totalMinutes,l.durationMinutes);}
  }
 }
 assert.equal(b.data.days[4].variants[0].stops[1].end,"09:30");
 const fuji=b.data.days[4],returnOrder=fuji.railOrders.find(order=>order.departure.time==='17:41');
 assert(!fuji.variants[0].stops.some(s=>s.planKey==='ropeway'));
 assert.equal(fuji.variants[0].stops[returnOrder.leg-1].end,'17:41');
 assert.match(b.routes.days['5-main'][returnOrder.leg-1].summary,/후지회유 48호/);
 const nikko=b.data.days[7],nikkoStops=nikko.variants[0].stops,nikkoLegs=b.routes.days['8-main'];
 assert.equal(nikkoStops[0].end,'08:35');
 assert.equal(nikkoStops[1].start,'11:49');
 assert.equal(nikkoStops[6].end,'17:44');
 assert.deepEqual(nikkoStops.slice(2,6).map(s=>[s.planKey,s.start]),[['restaurantNikko','13:10'],['kegon','13:55'],['tsumikko','14:28'],['chuzenji','15:00']]);
 assert.match(nikkoStops[2].description,/주젠지 관광센터/);
 assert(nikkoLegs[2].walkDistanceM+nikkoLegs[4].walkDistanceM<1300);
 assert.deepEqual(b.routes.days['5-main'][3].busTimetable.trips[0],['12:45','13:12']);
 assert.deepEqual(nikkoLegs[1].busTimetable.trips,[['12:15','13:00'],['12:45','13:30']]);
 assert.match(nikkoLegs[1].connectionBackup.text,/이로하자카.*신쿄와 도쇼구/);
 assert.match(nikkoLegs[5].connectionBackup.text,/기본 15:50 → 16:26 · 대체 16:30 → 17:06.*17:44.*38분/);
 assert.doesNotMatch(JSON.stringify(b.data.days[11]),/보관함|multiecube/);
});

test('recorded payments and the reference bus fare use separate totals',()=>{
 const Core=require('../japan-2027/assistant-core'),Fare=require('../japan-2027/fare-core');
 const {items,estimates}=Core.tripExpenses(b.data,b.routes,[],()=> 'main');
 assert.deepEqual(Core.expenses(items,1).total,{KRW:471436,JPY:28230});
 assert.equal(estimates.length,1);
 assert.equal(estimates[0].amount,45200);
 assert.equal(estimates[0].currency,'KRW');
 assert.equal(items.filter(row=>row.category==='숙박비').length,0);
 assert.equal(b.data.days.reduce((total,day)=>total+Core.dayExpenses(items,day.n).filter(item=>item.category==='숙박비').reduce((sum,item)=>sum+item.amount,0),0),0);
 const saved=Core.itineraryExpense([],{day:1,variant:'main',type:'leg',uid:'d1-main-leg-1'},'KRW',359000,'항공료');
 assert.deepEqual(Core.expenses(Core.tripExpenses(b.data,b.routes,saved,()=> 'main').items,1).total,Core.expenses(items,1).total);
 const [out]=b.routes.days['8-main'];
 assert.notEqual(b.routes.days['1-main'][2].expenseUid,b.routes.days['1-main'][2].legId);
 const express=Core.itineraryExpense([],{day:8,variant:'main',type:'leg',uid:out.legId},'KRW',23200,'교통비');
 assert.deepEqual(Core.expenses(Core.tripExpenses(b.data,b.routes,express,()=> 'main').items,1).total,Core.expenses(items,1).total);
 assert.equal(Fare.summarize([out],{scope:'japan-rail'}).ic,1989);
 assert.equal(Fare.format(out.fare,out),'특급권 결제 · 23,200원');
});
