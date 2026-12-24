'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
require('../japan-2027/rail-departure-profiles');
const manifest=global.RailDepartureProfiles,bundle=require('../japan-2027/trip-update.json'),D=require('../japan-2027/departure-core'),R=require('../japan-2027/ride-core'),F=require('../japan-2027/fare-core');
const entries=Object.entries(manifest.profiles).filter(([key])=>key.startsWith('tokyo27-'));
const pack=p=>require('../japan-2027/'+p.file),schedule=(k,p)=>pack(p).profiles[k];
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ctx={URL,URLSearchParams,DepartureCore:D,FareCore:F,TravelStore:{VERSION:'test'},RailDepartureProfiles:manifest,BoundedCache:require('../japan-2027/lru-cache'),window:{TripPersonal:{station:(a,b)=>b?`${a}(${b})`:a}},TripPersonal:{station:(a,b)=>b?`${a}(${b})`:a},document:{addEventListener(){}},esc:h,railBadge:()=>'<span>노선</span>'};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../japan-2027/rail-departures.js'),'utf8')+';globalThis.api=RailDepartures;',ctx);

test('every active rail part has a timetable profile, booked service or official lookup',()=>{
 const lunchRouteLookups={
  H17:['https://www.tokyometro.jp/station/naka-okachimachi/timetable/index.html','히비야선 공식 시간표'],
  H15:['https://www.tokyometro.jp/station/kodemmacho/timetable/index.html','히비야선 공식 시간표'],
  G09:['https://www.tokyometro.jp/station/ginza/timetable/index.html','긴자선 공식 시간표']
 };
 const kamakuraLookups={
  2:['https://timetables.jreast.co.jp/en/timetable/list0866.html','쇼난신주쿠라인 공식 시간표'],
  7:['https://www.enoden.co.jp/train/station/kamakura/time-table/','에노덴 공식 시간표'],
  8:['https://www.enoden.co.jp/train/station/shichirigahama/time-table/','에노덴 공식 시간표'],
  12:['https://www.odakyu.jp/romancecar/timetable/','로망스카 공식 시간표']
 };
 const cafeLookups={
  M15:['https://www.tokyometro.jp/station/kasumigaseki/timetable/index.html','마루노우치선 공식 시간표'],
  M09:['https://www.tokyometro.jp/station/shinjuku-sanchome/timetable/index.html','마루노우치선 공식 시간표']
 };
 const yokohamaLookups={
  'Minatomirai.Minatomirai':['https://www.mm21railway.co.jp/m/jikokuhyo/index.html','미나토미라이선 공식 시간표'],
  'Tokyu.Toyoko':['https://www.tokyu.co.jp/area/yokohama/station/index.html#timetable','도큐 도요코선 공식 시간표'],
  'Tokyu.Toyoko:out':['https://www.tokyu.co.jp/railway/ty/','도큐 도요코선 공식 시간표']
 };
 const remaining=[];let total=0;
 for(const legs of Object.values(bundle.routes.days))for(const leg of legs)for(const part of leg.parts.filter(p=>['rail','metro'].includes(p.mode))){
  total++;
  const booked=part.lineId==='Special.Direct'&&bundle.data.days.find(d=>d.n===leg.dayNumber)?.railOrders?.some(o=>o.leg===leg.legIndex);
  if(ctx.api.keyFor(leg,part)||booked)continue;
  if(part.lineId==='Tokyu.Setagaya'){
   assert.equal(part.departureInfo?.kind,'official-lookup');
   assert.equal(part.departureInfo.source,'https://www.tokyu.co.jp/railway/nekodensya/timetable/');
   assert.match(ctx.api.html(leg.dayNumber,leg,part,{},true),/고양이 전차 운행표/);
   continue;
  }
  if(part.lineId==='Yurikamome.Yurikamome'&&part.from==='신바시'&&part.departureInfo?.kind==='official-lookup'){
   assert.equal(part.departureInfo.source,'https://www.yurikamome.co.jp/');
   assert.match(ctx.api.html(leg.dayNumber,leg,part,{},true),/유리카모메 공식 시간표/);
   continue;
  }
  if(part.lineId==='JR-East.Yamanote'&&part.departureInfo?.kind==='official-lookup'){
   assert.match(part.departureInfo.source,/^https:\/\/timetables\.jreast\.co\.jp\/en\//);
   assert.match(ctx.api.html(leg.dayNumber,leg,part,{},true),/JR 야마노테선 공식 시간표/);
   continue;
  }
  const lookup=(leg.dayNumber===12&&[3,4].includes(leg.legIndex)&&lunchRouteLookups[part.fromCode])||
   (leg.dayNumber===11&&part.lineId==='Toei.Shinjuku'&&['S01','S06'].includes(part.fromCode)&&
    ['https://www.kotsu.metro.tokyo.jp/subway/timetable/','도에이 신주쿠선 공식 시간표'])||
   (leg.dayNumber===11&&((part.lineId==='Toei.Oedo'&&part.from==='우에노오카치마치')||(part.lineId==='Toei.Mita'&&part.from==='가스가'))&&
    ['https://www.kotsu.metro.tokyo.jp/subway/timetable/',part.lineId==='Toei.Oedo'?'도에이 오에도선 공식 시간표':'도에이 미타선 공식 시간표'])||
   (part.lineId==='Toei.Oedo'&&part.from==='신주쿠니시구치'&&part.to==='도초마에'&&
    ['https://www.kotsu.metro.tokyo.jp/subway/timetable/','도에이 오에도선 공식 시간표'])||
   (leg.dayNumber===6&&kamakuraLookups[leg.legIndex])||
   (leg.dayNumber===9&&yokohamaLookups[part.lineId==='Tokyu.Toyoko'&&part.from==='시부야'?'Tokyu.Toyoko:out':part.lineId])||
   (leg.dayNumber===4&&cafeLookups[part.fromCode])||
   (leg.dayNumber===10&&part.lineId==='TokyoMetro.Ginza'&&part.from==='오모테산도'&&
    ['https://www.tokyometro.jp/station/omote-sando/timetable/ginza/index.html','긴자선 공식 시간표'])||
   (leg.dayNumber===10&&leg.legIndex===2&&part.fromCode==='F13'&&
    ['https://www.tokyometro.jp/station/shinjuku-sanchome/timetable/index.html#fukutoshin','후쿠토신선 공식 시간표']);
  if(lookup){
   assert.equal(part.departureInfo?.kind,'official-lookup');
   assert.equal(part.departureInfo.source,lookup[0]);
   const html=ctx.api.html(leg.dayNumber,leg,part,{},true);
   assert.ok(html.includes(lookup[1]));
   assert.ok(html.includes('href="'+lookup[0]+'"'));
   continue;
  }
  // Routes switched on 2026-12-23 after comparing every transit leg with Google Maps.
  const compared={'TokyoMetro.Marunouchi':'마루노우치선 공식 시간표','Toei.Oedo':'도에이 오에도선 공식 시간표','Toei.Shinjuku':'도에이 신주쿠선 공식 시간표','TokyoMetro.Hanzomon':'한조몬선 공식 시간표','TokyoMetro.Hibiya':'히비야선 공식 시간표','TokyoMetro.Chiyoda':'지요다선 공식 시간표','JR-East.ChuoSobuLocal':'주오·소부선 공식 시간표','JR-East.JobanRapid':'JR 조반선 공식 시간표'}[part.lineId];
  if(compared&&part.departureInfo?.checkedAt==='2026-12-23'){
   assert.equal(part.departureInfo.kind,'official-lookup');
   assert.ok(ctx.api.html(leg.dayNumber,leg,part,{},true).includes(compared));
   continue;
  }
  remaining.push(part.lineId);
 }
 assert.ok(total>20);assert.deepEqual(remaining,[]);
 assert.ok(entries.length>10);assert.ok(Object.keys(manifest.profiles).length-entries.length>=102);
});
test('all active train cards and reverse directions have measured distances and fares',()=>{
 ctx.api.setRouteReferences(bundle.routes);
 assert.equal(ctx.api.noticeItems(bundle.data.days,bundle.routes).length,0);
 for(const [day,legs] of Object.entries(bundle.routes.days))for(const leg of legs){
  if(!ctx.api.keysFor(leg).length)continue;
  const html=ctx.api.html(Number(day.split('-')[0]),leg,null,{fare:F.format(leg.fare,leg)},true);
  assert.doesNotMatch(html,/확인 필요|요금 미확인|저장 시간표 없음/);
  for(const [,data] of html.matchAll(/data-compact-metrics="(.*?)" data-query-mode/g)){
   const {byProfile}=JSON.parse(data.replace(/&quot;|&lt;|&gt;|&amp;|&#39;/g,c=>({'&quot;':'"','&lt;':'<','&gt;':'>','&amp;':'&','&#39;':"'"}[c])));
   for(const [key,quote] of Object.entries(byProfile)){
    assert.match(quote.distance,/^\d+\.\d km$/,key);
    const ticket=leg.fare.purchase||leg.fare.purchaseQuote;
    if(ctx.api.keysFor(leg).includes(key)&&(leg.fare.coveredByRoundTrip||ticket&&(ticket.scope==='full'||manifest.profiles[key]?.lineId.startsWith('Tobu.'))))assert.equal(quote.fare,F.format(leg.fare,leg),key);
    else if(leg.fare.displayBlank){assert.equal(quote.fare,'');assert.equal(quote.displayBlank,true);}
    else if(quote.fare===undefined){
     const reverse=manifest.profiles[key]?.reverseKey;
     const planned=manifest.profiles[reverse];
     assert(ctx.api.keysFor(leg).includes(reverse)&&F.boardingFare(leg,planned)?.joined,key);
    }else assert.match(quote.fare,/^[\d,]+ JP¥$/,key);
   }
  }
 }
});
test('Haneda rail cards use Oedo to Daimon and the Monorail terminal 3 stop',()=>{
 const leg=bundle.routes.days['12-main'].at(-1);
 const [metro,mono]=ctx.api.keysFor(leg);
 const route=manifest.profiles[metro];
 assert.equal(route.sourceFromId,'Toei.Oedo.NishiShinjukuGochome');
 assert.equal(route.sourceToId,'Toei.Oedo.Daimon');
 assert.equal(mono,'monorail-hamamatsucho-haneda-t3');
 const p=manifest.profiles[mono],data=schedule(mono,p);
 assert.deepEqual([data.Weekday.length,data.SaturdayHoliday.length],[215,203]);
 for(const row of [...data.Weekday,...data.SaturdayHoliday]){
  assert(row.id.startsWith(p.lineId+'.'));
  assert.equal(row.stops[0].id,p.sourceFromId);
  assert.equal(row.stops.at(-1).id,p.sourceToId);
  assert.equal(row.destinationArrival,row.stops.at(-1).arrival??null);
  assert.equal(row.destinationDeparture,row.stops.at(-1).departure??null);
 }
});
test('Tochomae branch timetable uses the western platforms for both hotel rides',()=>{
 const inbound=bundle.routes.days['7-main'].at(-1);
 assert(!bundle.routes.days['1-main'][4].parts.some(part=>part.to==='도초마에'));
 for(const [leg,ids] of [
  [inbound,['Toei.Oedo.Tochomae.1','Toei.Oedo.NishiShinjukuGochome']]
 ]){
  const branch=leg.parts.find(part=>part.sourceFromId===ids[0]&&part.sourceToId===ids[1]);
  assert(branch.distanceM<1000);
  const key=ctx.api.keyFor(leg,branch),profile=manifest.profiles[key];
  assert.deepEqual([profile.sourceFromId,profile.sourceToId],ids);
  assert(Object.values(schedule(key,profile)).flat().every(row=>row.stops.length===2));
  assert.equal(leg.fare.icYen,272);
 }
});
test('every new train survives real weekday and Japanese-holiday normalization with ordered source stop events',()=>{
 let rows=0;
 for(const[key,p]of entries)for(const [calendar,records]of Object.entries(schedule(key,p))){
  const date=calendar==='Weekday'?'2027-01-13':'2027-01-11',trains=R.trainsForDate(schedule(key,p),date,{...p,holidays:manifest.holidays});assert.equal(trains.length,records.length,key+' '+calendar);
  for(const t of trains){assert.ok(Number.isFinite(t.departureAt)&&Number.isFinite(t.destinationAt)&&t.destinationAt>t.departureAt,key);let last=t.departureAt;for(const s of t.stops.slice(1)){for(const at of [s.arrivalAt,s.timeAt,s.departureAt].filter(Number.isFinite)){assert.ok(at>=last,key+' reversed stop time');last=at;}}}
  for(const r of records){assert.equal(r.departure,r.stops[0].departure);assert.equal(r.destinationArrival,r.stops.at(-1).arrival||null);assert.equal(r.destinationDeparture,r.stops.at(-1).departure||null);if(p.sourceClass==='public-reference')assert.ok(r.sourceTrainIds.every(id=>id.split('.').includes(calendar)));}
  rows+=records.length;
 }
 assert.ok(rows>1000);
});
test('selected Nikko express chains preserve explicit through connections and exclude local trains',()=>{
 const both=entries.filter(([,p])=>p.throughParts?.some(q=>q.lineId==='Tobu.Nikko'));assert.ok(both.length>=2);
 for(const[k,p]of both){assert.ok(p.throughParts.length>=2);for(const r of Object.values(schedule(k,p)).flat()){assert.equal(r.type,'LimitedExpress');assert.ok(r.sourceTrainIds.length>=2);assert.ok(r.stops.length>=2);assert.equal(r.stops[0].id,p.sourceFromId);assert.equal(r.stops.at(-1).id,p.sourceToId);assert.match(r.number,/게곤|けごん|기누|きぬ|스페이시아|スペーシア|아이즈|会津/);}}
});

test('active Yamanote directions preserve the selected OD without traversing the opposite loop',()=>{
 for(const legs of Object.values(bundle.routes.days))for(const leg of legs)for(const part of leg.parts.filter(p=>p.lineId==='JR-East.Yamanote'&&!p.departureInfo)){
  const k=ctx.api.keyFor(leg,part),p=manifest.profiles[k];assert.ok(p);
  for(const r of Object.values(schedule(k,p)).flat()){assert.equal(r.stops[0].id,p.sourceFromId);assert.equal(r.stops.at(-1).id,p.sourceToId);const ids=r.stops.map(s=>s.id);assert.equal(new Set(ids).size,ids.length);}
 }
});
test('official cable columns preserve all 30 departures per direction and calendar without inventing arrival events',()=>{
 for(const [k,p]of entries.filter(([,p])=>p.lineId==='Hakone.Cable')){assert.equal(p.sourceClass,'official-current');for(const records of Object.values(schedule(k,p))){assert.equal(records.length,30);for(const r of records){assert.equal(r.destinationArrival,null);assert.equal(r.destinationDeparture,null);assert.equal(r.stops.length,6);assert.ok(r.stops.slice(1).every(s=>s.time&&!s.arrival&&!s.departure));assert.ok(r.sourcePage&&r.sourceColumn);}}}
 const [k,p]=entries.find(([,p])=>p.lineId==='Hakone.Cable'&&p.from==='고라'),r=schedule(k,p).Weekday.find(r=>r.departure==='10:01');assert.equal(r.stops.at(-1).time,'10:12');
});
test('public projections remain labeled as references and every pack fits the bounded timetable cache',()=>{
 const files=new Set();for(const[k,p]of entries){const meta=pack(p).metadata[k];assert.equal(p.sourceDate,meta.verifiedSourceDate||meta.retrievedAt);assert.equal(p.validUntil,null);if(p.sourceClass==='public-reference'){const validity=D.validity(p,'2027-01-13');assert.equal(validity.travelVerified,false);assert.match(validity.label,/공개 시간표 참고/);assert.doesNotMatch(validity.label,/공식 현재/);assert.equal(meta.upstreamCommit,'c708abea8bf05ab56137a50e52c032112b6f9beb');for(const sha of Object.values(meta.sourceSha256))assert.match(sha,/^[a-f0-9]{64}$/);}if(!files.has(p.file)){files.add(p.file);assert.ok(JSON.stringify(pack(p)).length*2<8*1024*1024,p.file+' exceeds mobile cache budget');}}
});
test('ropeway operating hours and official Shinkansen lookup cannot create countdowns or boarding actions',()=>{
 for(const[day,index,line,label]of [[6,1,'Hakone.Ropeway','연속 순환운행'],[14,0,'JR-Central.TokaidoShinkansen','공식 시간표 확인']]){
  const legacy=require('./fixtures/tokyo-plan-20261111.json'),leg=legacy.routes.days[day+'-main'][index],part=leg.parts.find(p=>p.lineId===line),html=ctx.api.html(day,leg,part,{},true);assert.match(html,new RegExp(label));assert.doesNotMatch(html,/data-departure-profile=|data-departure-countdown|data-ride-choose|data-ride-next/);assert.match(html,/공식 운행·시간표 확인/);
 }
});
