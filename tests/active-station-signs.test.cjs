'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {data,routes}=require('../japan-2027/trip-update.json');
const TripData=require('../japan-2027/data-model');

const context={
 URL,URLSearchParams,DepartureCore:require('../japan-2027/departure-core'),
 TravelStore:{VERSION:'test'},BoundedCache:require('../japan-2027/lru-cache'),FareCore:require('../japan-2027/fare-core'),
 document:{addEventListener(){}},window:{TripPersonal:require('../japan-2027/personal-trip')},
 esc:String,icon:String,MODE:{rail:{color:'#777'}}
};
vm.createContext(context);
for(const name of ['rail-departure-profiles','rail-ui','rail-departures']){
 vm.runInContext(fs.readFileSync(require.resolve('../japan-2027/'+name+'.js'),'utf8'),context);
}
const {api,number}=vm.runInContext('({api:RailDepartures,number:railStationNumber})',context);

// Independent check of the active stops against the operators' numbering maps.
const verified={
 'JR-East.ChuoRapid':{'新宿':'JC05','吉祥寺':'JC11','東京':'JC01'},
 'JR-East.ChuoSobuLocal':{'新宿':'JB10','東中野':'JB08','吉祥寺':'JB02','秋葉原':'JB19','両国':'JB21'},
 'JR-East.KeihinTohokuNegishi':{'関内':'JK10','桜木町':'JK11','横浜':'JK12','浜松町':'JK23','新橋':'JK24','東京':'JK26','秋葉原':'JK28'},
 'JR-East.Tokaido':{'横浜':'JT05','品川':'JT03'},
 'JR-East.SaikyoKawagoe':{'渋谷':'JA10','新宿':'JA11','池袋':'JA12'},
 'JR-East.ShonanShinjuku':{'新宿':'JS20','渋谷':'JS19','横浜':'JS13'},
 'JR-East.Yokosuka':{'鎌倉':'JO07'},
 'JR-East.JobanRapid':{'日暮里':'JJ02','北千住':'JJ05'},
 'JR-East.Yamanote':{'東京':'JY01','日暮里':'JY07','品川':'JY25','浜松町':'JY28','新宿':'JY17','新大久保':'JY16','新橋':'JY29','渋谷':'JY20','原宿':'JY19','秋葉原':'JY03','御徒町':'JY04','上野':'JY05','池袋':'JY13'},
 'Keio.Inokashira':{'吉祥寺':'IN17','下北沢':'IN05','池ノ上':'IN04','井の頭公園':'IN16'},
 'Minatomirai.Minatomirai':{'横浜':'MM01','馬車道':'MM04'},
 'Odakyu.Odawara':{'下北沢':'OH07','豪徳寺':'OH10','新宿':'OH01'},
 'Odakyu.Enoshima':{'片瀬江ノ島':'OE16'},
 'Enoden.Enoden':{'江ノ島':'EN06','鎌倉高校前':'EN08','七里ヶ浜':'EN09','長谷':'EN12','鎌倉':'EN15'},
 'Tokyu.Toyoko':{'横浜':'TY21','渋谷':'TY01'},
 'Tokyu.Setagaya':{'宮の坂':'SG07','山下':'SG08'},
 'NaritaExpress':{'나리타공항 제2·3터미널':'JO36','신주쿠':'JS20'},
 'FujiExcursion':{'신주쿠':'JC05','가와구치코':'FJ18'},
 'Tobu.Nikko':{'春日部':'TS27','東武日光':'TN25'},
 'Tobu.TobuSkytree':{'北千住':'TS09','春日部':'TS27'},
 'Toei.Shinjuku':{'新宿':'S01','新宿三丁目':'S02','九段下':'S05','馬喰横山':'S09','神保町':'S06','岩本町':'S08','小川町':'S07'},
 'TokyoMetro.Chiyoda':{'大手町':'C11','新御茶ノ水':'C12','根津':'C14'},
 'Toei.Mita':{'芝公園':'I05','御成門':'I06','内幸町':'I07','大手町':'I09','春日':'I12','神保町':'I10'},
 'Toei.Oedo':{'春日':'E07','青山一丁目':'E24','中野坂上':'E30','東中野':'E31','新宿西口':'E01','東新宿':'E02','都庁前':'E28','上野御徒町':'E09','両国':'E12','西新宿五丁目':'E29','新宿':'E27','月島':'E16','築地市場':'E18','汐留':'E19','大門':'E20','赤羽橋':'E21','六本木':'E23'},
 'TokyoMetro.Ginza':{'表参道':'G02','浅草':'G19','末広町':'G14','上野':'G16','上野広小路':'G15','銀座':'G09','渋谷':'G01','新橋':'G08','赤坂見附':'G05'},
 'TokyoMetro.Hanzomon':{'渋谷':'Z01','表参道':'Z02','青山一丁目':'Z03','九段下':'Z06'},
 'TokyoMetro.Fukutoshin':{'新宿三丁目':'F13','明治神宮前〈原宿〉':'F15','渋谷':'F16'},
 'TokyoMetro.Hibiya':{'上野':'H18','北千住':'H22','秋葉原':'H16','仲御徒町':'H17','小伝馬町':'H15','銀座':'H09','東銀座':'H10','六本木':'H04'},
 'TokyoMetro.Marunouchi':{'中野坂上':'M06','東京':'M17','霞ケ関':'M15','新宿':'M08','新宿三丁目':'M09','新宿御苑前':'M10','赤坂見附':'M13'},
 'TokyoMetro.Yurakucho':{'月島':'Y21','豊洲':'Y22'},
 'TokyoMonorail.HanedaAirport':{'モノレール浜松町':'MO01','羽田空港第3ターミナル':'MO08'},
 'Yurikamome.Yurikamome':{'新橋':'U01','豊洲':'U16','市場前':'U14','東京国際クルーズターミナル':'U08','お台場海浜公園':'U06','汐留':'U02'}
};
function expected(part,side){
 const edge=side==='to'?part.throughParts?.at(-1):part.throughParts?.[0];
 const lineId=part[side+'StationLineId']||edge?.lineId||part.lineId;
 if(lineId==='Special.Direct')return verified[part.airportExpress?'NaritaExpress':'FujiExcursion'][part[side]];
 return verified[lineId]?.[part[side+'Ja']];
}
function assertEndpoint(part,side,label){
 const code=expected(part,side);
 assert.ok(code,label+' is missing from the verification list');
 assert.equal(number(part,side).code,code,label);
 return code;
}

test('all active rail legs and their departure profiles show the checked station numbers',()=>{
 api.setRouteReferences(routes);
 const profileKeys=new Set();
 let rides=0;
 for(const legs of Object.values(routes.days))for(const leg of legs){
  const parts=leg.parts.filter(p=>['metro','rail'].includes(p.mode));
  if(!parts.length)continue;
  const html=api.html(leg.dayNumber,leg,null,{},true);
  for(const part of parts){
   rides++;
   const pair=api.stationPair(part);
   for(const side of ['from','to']){
    const code=assertEndpoint(part,side,`${leg.legId} ${part.lineId} ${part[side]}`);
    assert.match(pair,new RegExp(`aria-label="역 번호 ${code}(?: · |")`),leg.legId);
   }
   const key=api.keyFor(leg,part),profile=context.RailDepartureProfiles.profiles[key];
   for(const profileKey of [key,profile?.reverseKey].filter(Boolean))profileKeys.add(profileKey);
   for(const side of ['from','to']){
    const code=profile?assertEndpoint(profile,side,key):expected(part,side);
    assert.match(html,new RegExp(`aria-label="역 번호 ${code}(?: · |")`),leg.legId);
   }
  }
 }
 assert.ok(rides>50);
 for(const key of profileKeys){
  const profile=context.RailDepartureProfiles.profiles[key];
  for(const side of ['from','to'])assertEndpoint(profile,side,key+' '+side);
 }
});

test('compact pairs keep verified line shapes and separate direct-service endpoint styles',()=>{
 const parts=Object.values(routes.days).flat().flatMap(leg=>leg.parts);
 const find=id=>parts.find(part=>part.lineId===id);
 const metro=api.stationPair(find('TokyoMetro.Chiyoda'));
 assert.match(metro,/endpoint-circle operator-station-number operator-outline/);
 assert.match(metro,/operator-station-line">C<\/span>/);
 const setagaya=api.stationPair({mode:'rail',lineId:'Tokyu.Setagaya',line:'도큐 세타가야선',from:'미야노사카',fromJa:'宮の坂',to:'야마시타',toJa:'山下'});
 assert.match(setagaya,/endpoint-rounded operator-station-number operator-filled[^>]+--station-color:#fcc800;--station-ink:#111/);
 const keio=api.stationPair(find('Keio.Inokashira'));
 assert.match(keio,/endpoint-circle keio-station-number[^>]+--station-color:#024287/);
 const spacia=api.stationPair(find('Tobu.TobuSkytree'),find('Tobu.Nikko'));
 assert.match(spacia,/--station-color:#0f6cc3[^>]+역 번호 TS09/);
 assert.match(spacia,/--station-color:#ffa500[^>]+역 번호 TN25/);
 const rom=api.stationPair(find('Odakyu.Enoshima'));
 assert.match(rom,/역 번호 OE16.*역 번호 OH01/s);
 const ordinary=api.stationPair(find('JR-East.ChuoSobuLocal'));
 assert.match(ordinary,/endpoint-square jr-station-number/);
});

test('station sign lookups keep JR and subway codes separate at shared stations',()=>{
 const narita=routes.days['1-main'][2].parts.find(p=>p.airportExpress);
 assert.equal(number({...narita,toCode:'JC05'},'to').lineId,'JR-East.ShonanShinjuku');
 assert.equal(number({...narita,fromCode:'KS41'}).code,'JO36');
 assert.equal(number({lineId:'Toei.Oedo',from:'신주쿠',fromJa:'新宿駅',fromCode:'M08'}).code,'E27');
 assert.equal(number({lineId:'Toei.Oedo',from:'신주쿠',fromJa:'未確認駅',fromCode:'M08'}).code,null);
 const haneda=require('./fixtures/haneda-monorail-leg.json');
 const html=api.html(12,haneda,null,{},true);
 for(const code of ['MO01','MO08']){
  assert.match(html,new RegExp('endpoint-circle operator-station-number operator-outline[^>]+aria-label="역 번호 '+code+'"'));
 }
});

test('Romancecar and Narita Express display a service mark alongside their station numbers',()=>{
 const cases=[
  {day:6,index:11,asset:'romancecar.svg',codes:['OE16','OH01']},
  {day:1,index:2,asset:'narita-express.png',codes:['JO36','JS20']}
 ];
 for(const {day,index,asset,codes} of cases){
  const leg=routes.days[`${day}-main`][index],ride=leg.parts.find(part=>part.mode==='rail');
  const row=api.html(day,leg,null,{},true);
  assert.ok(context.railLineBadge(ride).includes(`/operators/${asset}`));
  assert.ok(row.includes(`/operators/${asset}`));
  for(const code of codes)assert.match(row,new RegExp(`aria-label="역 번호 ${code}`));
 }
 const ordinary={mode:'rail',lineId:'Odakyu.Enoshima',line:'오다큐 에노시마선'};
 assert.doesNotMatch(context.railLineBadge(ordinary),/operator-romancecar/);
 assert.match(context.railLineBadge(ordinary),/>OE<\/span>/);
});

test('loading a saved Romancecar route restores its Shinjuku station sign and fare split',()=>{
 const savedDay=structuredClone(data.days.find(day=>day.n===6));
 const savedLegs=structuredClone(routes.days['6-main']);
 const leg=savedLegs[11],morning=savedLegs[1];
 for(const saved of [leg,morning]){
  const ride=saved.parts.find(part=>part.mode==='rail');
  delete ride.toStationLineId;
  delete ride.toCode;
 }
 TripData.prepare({days:[savedDay]},{days:{'6-main':savedLegs}});
 const html=api.html(6,leg,null,{},true);
 assert.match(html,/departure-origin.*aria-label="역 번호 OE16"/);
 assert.match(html,/departure-destination.*aria-label="역 번호 OH01"/);
 assert.match(html,/<small>IC 649엔 \+ 특급권 700엔<\/small><b>1,349 JP¥<\/b>/);
 assert.match(api.html(6,morning,null,{},true),/departure-destination.*aria-label="역 번호 JO07"/);
});
