'use strict';

const fs=require('node:fs');
const path=require('node:path');
const {gunzipSync}=require('node:zlib');
const Trip=require('../japan-2027/data-model');
const Roads=require('../japan-2027/offline-roads');
const M=require('./tokyo-plan-map-tools.cjs');

const file=path.join(M.root,'trip-update.json');
const bundle=JSON.parse(fs.readFileSync(process.argv[2]||file,'utf8'));
if(bundle.revision!=='20261128-tokyo-nishishinjuku-2')throw Error('Expected the active plan before the final Tokyo day update');
const revision='20261128-tokyo-shibuya-final-day-1';
const {data,routes}=bundle;
const day=data.days.find(d=>d.n===12);
const variant=day.variants.find(v=>v.id==='main');
const oldStops=variant.stops;
const oldLegs=routes.days['12-main'];
const shibuyaLocal=routes.days['10-main'].at(-1);
const skyTickets='https://www.shibuya-scramble-square.com/sky/ticket/';
const skyPrice='https://www.shibuya-scramble-square.com/assets/pdf/about/20250409scsq.pdf';
const sompo='https://www.sompo-museum.org/en/exhibitions/2025/togoseiji-130th-anniversary/';
const sompoPress='https://www.sompo-museum.org/wp-content/uploads/2026/09/togoseiji-130th-anniversary_release.pdf';
const lights='https://www.odakyu-ag.co.jp/minamillumi2026/';
const stream='https://shibuyastream.jp/about/';
const fares='https://www.tokyometro.jp/info/files/20260414_jp.pdf';
const ginzaFareSearch='https://www.jorudan.co.jp/norikae/route/%E4%B8%8A%E9%87%8E%E5%BA%83%E5%B0%8F%E8%B7%AF-%E6%B8%8B%E8%B0%B7.html';

function findStop(uid){
 const stop=oldStops.find(s=>s.uid===uid);
 if(!stop)throw Error('Missing preserved stop '+uid);
 return stop;
}
function sight(planKey,name,jp,time,address,lat,lng,source,description,details){
 const uid='t27-12-d12-'+planKey;
 return {id:uid,uid,planKey,name,jp,time,kind:'sight',lat,lng,address,area:'도쿄',source,
  coordinateAccuracy:'map-reference',coordinateNote:'시설 대표 위치 · 현장 입구 안내 확인',timeConfidence:'planned',
  description,details:{feature:description,thingsToDo:[],costKind:'admission',costCurrency:'JPY',costConfidence:'official-current',
   sources:[source],sourceCheckedAt:'2026-11-28',...details}};
}

const atre=findStop('t27-12-uenoPark');
atre.time='11:00~11:50';
atre.description=atre.details.feature='JR 우에노역 아트레에서 마지막 기념품과 간식 쇼핑.';
atre.details.thingsToDo=['JR 우에노역에서 이어지는 아트레 매장에 들른 뒤 도보로 점심 식당에 이동해요.'];
const lunch=findStop('t27-12-d12-main-noboritei');
const pickup=findStop('t27-apa-d12-hotel-6');
const airport=findStop('t27-12-hanedaT3');
const promenade=sight('shibuyaStream','시부야 스트림 · 이나리바시 광장','渋谷ストリーム・稲荷橋広場','13:55~14:25',
 '東京都渋谷区渋谷3-21-3',35.657696,139.7030219,stream,
 '시부야역 남쪽 시부야강을 따라 이나리바시 광장과 리버스트리트 산책.',
 {costMin:0,costMax:0,thingsToDo:['이나리바시 광장에서 강변 보행로를 둘러보고 스크램블 스퀘어로 이동.'],
  sources:[stream,'https://shibuyastream.jp/access/']});
const sky=sight('shibuyaSky','시부야 스카이','SHIBUYA SKY','14:40~15:35',
 '東京都渋谷区渋谷2-24-12 渋谷スクランブルスクエア',35.657951,139.702316,skyTickets,
 '스크램블 스퀘어 14층에서 14:40 입장 목표. 45·46층 실내와 옥상에서 도쿄 전망을 봐요.',
 {costMin:2700,costMax:3000,hours:'10:00~22:30 · 입장 마감 21:20',
  reservationNote:'14:40 시간 지정권 · 1/5부터 공식 예매 달력 확인',
  thingsToDo:['15:00 전 입장 기준 온라인 2,700엔, 현장 3,000엔. 공식 판매처의 14:40 회차를 확인하세요.',
   '바람·우천 등으로 옥상이 닫힐 수 있어요. 옥상 운영 여부를 당일 확인하세요.'],
  sources:[skyTickets,skyPrice]});
const museum=sight('sompoMuseum','SOMPO 미술관','SOMPO美術館','16:20~17:05',
 '東京都新宿区西新宿1-26-1',35.692894,139.696777,sompo,
 '고흐의 《해바라기》와 도고 세이지 탄생 130주년 회고전 관람.',
 {costMin:1500,costMax:1600,costLabel:'26세 이상 온라인 1,500엔 · 현장 1,600엔',
  hours:'화요일 10:00~18:00 · 입장 마감 17:30',
  costNote:'18~25세는 온라인 1,000엔 · 현장 1,100엔. 연령 할인은 신분증 지참.',
  reservationNote:'현장권 이용 가능 · 전시 온라인권 선택',
  sources:[sompo,sompoPress,'https://www.sompo-museum.org/en/information/visit/']});
const illumination=sight('shinjukuMinamillumi','신주쿠 미나미루미 · 서던테라스','新宿ミナミルミ・新宿サザンテラス','17:25~18:00',
 '東京都渋谷区代々木2-2-1 新宿サザンテラス',35.6877258,139.7004395,lights,
 '신주쿠 남쪽 출구의 겨울 조명 산책. 서던테라스에서 스이카 펭귄 광장까지 둘러봐요.',
 {costMin:0,costMax:0,hours:'2027/2/14까지 · 서던테라스·스이카 펭귄 광장 16:30 점등',
  thingsToDo:['서던테라스 보행 데크와 JR 신주쿠역 신남개찰 밖 펭귄 광장 포토존을 방문하세요.'],
  sources:[lights,'https://www.gotokyo.org/en/spot/ev134/index.html']});
const stops=[oldStops[0],atre,lunch,promenade,sky,museum,illumination,pickup,airport];

// Reuse the public street extracts around the selected places for short station connections.
const streetWays=new Map();
for(const n of [1,6,10,12]){
 const name=path.join(M.root,'assets/offline-streets/tokyo-12','day-'+n+'.json.gz');
 const {elements}=JSON.parse(gunzipSync(fs.readFileSync(name)));
 for(const way of elements)if(way.type==='way'&&way.tags?.highway)streetWays.set(way.id,way);
}
function connectWalk(part){
 if(part.mode!=='walk'||part.distanceM<65)return part;
 const from=part.coords[0],to=part.coords.at(-1);
 const [south,west]=from.map((n,i)=>Math.min(n,to[i])-.008);
 const [north,east]=from.map((n,i)=>Math.max(n,to[i])+.008);
 const elements=[...streetWays.values()].filter(way=>way.geometry.some(p=>p.lat>=south&&p.lat<=north&&p.lon>=west&&p.lon<=east));
 const road=Roads.findRoute({elements},from,to);
 if(!road?.coords?.length)return part;
 const coords=[from,...road.coords,to],distanceM=Math.round(M.length(coords));
 if(distanceM>=part.distanceM&&part.geometryAccuracy==='mapped')return part;
 if(distanceM>Math.max(150,1.9*M.dist(from,to)))return part;
 return {...part,line:'도보',coords,distanceM,durationMinutes:Math.ceil(distanceM/65),geometryAccuracy:'mapped',
  geometrySource:'OpenStreetMap 저장 도로 · 보행 경로 탐색',source:'https://www.openstreetmap.org/copyright'};
}
function fareFor(leg,lineId){
 const row=leg.fare.breakdown.find(r=>r.lineIds.includes(lineId));
 return {min:row.icYen,max:row.icYen,icYen:row.icYen,paperTicketYen:row.paperTicketYen,currency:'JPY',
  status:'exact',checkedAt:row.checkedAt,passEligible:row.operator==='Toei',
  passExtraMin:row.operator==='Toei'?0:row.icYen,passExtraMax:row.operator==='Toei'?0:row.icYen,
  sources:row.sources,breakdown:[row],basis:row.basis};
}
const linePart=(leg,id)=>M.clone(leg.parts.find(p=>p.lineId===id));
const yamanote=linePart(shibuyaLocal,'JR-East.Yamanote');
const oedo=linePart(shibuyaLocal,'Toei.Oedo');
const ginza=M.rail('TokyoMetro.Ginza',M.station('TokyoMetro.Ginza.UenoHirokoji'),M.S.shibuya,{line:'긴자선',minutes:26});
const metroRow={operator:'TokyoMetro',from:ginza.from,to:ginza.to,fromJa:ginza.fromJa,toJa:ginza.toJa,lineIds:[ginza.lineId],
 icYen:209,paperTicketYen:210,currency:'JPY',status:'exact',checkedAt:'2026-11-28',sources:[fares,ginzaFareSearch],
 basis:'성인 편도 IC · 우에노히로코지 → 시부야 긴자선 직통'};
const ginzaFare={min:209,max:209,icYen:209,paperTicketYen:210,currency:'JPY',status:'exact',checkedAt:metroRow.checkedAt,
 passEligible:true,passExtraMin:0,passExtraMax:0,sources:metroRow.sources,breakdown:[metroRow],basis:metroRow.basis};
function route(i,parts=[],duration=0,fare=M.free()){
 const from=stops[i],to=stops[i+1];
 const leg=M.connection(from,to,{parts:parts.length?parts:[M.walk(from,to)],fare});
 leg.parts=leg.parts.map(connectWalk);
 const partMinutes=leg.parts.reduce((sum,p)=>sum+(p.durationMinutes||0),0);
 leg.durationMinutes=Math.max(duration,partMinutes);
 leg.durationLabel='계획 약 '+leg.durationMinutes+'분';
 leg.distanceM=leg.parts.reduce((sum,p)=>sum+(p.distanceM||0),0);
 leg.distanceLabel=leg.distanceM>=1000?(leg.distanceM/1000).toFixed(1)+' km':Math.round(leg.distanceM)+' m';
 leg.walkDistanceM=leg.parts.filter(p=>['walk','transfer'].includes(p.mode)).reduce((sum,p)=>sum+p.distanceM,0);
 leg.expenseUid='t27-12-d12-shibuya-leg-'+(i+1);
 if(parts.length){
  leg.routePreference='google-maps-live-transit';
  leg.routePreferenceNotice='출발할 때 Google 지도에서 현재 시각의 대중교통 길찾기';
 }
 to.modeFromPrevious=parts.find(p=>['rail','metro'].includes(p.mode))?.mode||'walk';
 to.transportFromPrevious=leg.summary+' · '+leg.durationLabel;
 return leg;
}

variant.stops=stops;
const uenoArrival=oldLegs[0].parts.findLastIndex(p=>p.mode==='rail');
const toUeno=oldLegs[0].parts.slice(0,uenoArrival+1);
const atreAccess=M.connector(toUeno.at(-1).coords.at(-1),atre,'JR 우에노역 → 아트레 역내 연결');
Object.assign(atreAccess,{from:'JR 우에노역',durationMinutes:6,source:'https://www.atre.co.jp/ueno/access/'});
routes.days['12-main']=[
 route(0,[...toUeno,atreAccess],46,oldLegs[0].fare),route(1),
 route(2,[ginza],38,ginzaFare),route(3),
 route(4,[yamanote],35,fareFor(shibuyaLocal,'JR-East.Yamanote')),route(5),
 route(6,[oedo],25,fareFor(shibuyaLocal,'Toei.Oedo')),oldLegs.at(-1)
];
const title='우에노 점심·시부야 스카이·신주쿠 야경';
for(const key of ['title','shortTitle','summary','focus','mapSummary'])day[key]=title;
for(const key of ['title','summary','focus'])variant[key]=title;
day.mapLabel.places='시부야 스카이·신주쿠 미나미루미·하네다 T3';
day.photoDay=6;
day.note='긴자선으로 시부야까지 직통. 신주쿠에서 겨울 조명을 본 뒤 APA 호텔에서 짐을 찾아 하네다로 이동.';
day.important='14:40 시부야 스카이 입장 목표 · 18:30~19:00 APA 호텔 짐 수령 · 20:50 출발 · 22:15 하네다 제3터미널 도착 목표.';
stops.forEach((s,i)=>{s.selectionId=i;});
Trip.prepare({days:[day]},routes);
day.rows=day.schedule=variant.schedule;
data.nightRows=data.nightRows.map(row=>row[0]===day.date?[day.date,title,airport.time]:row);
for(const [i,leg] of routes.days['12-main'].entries()){
 if(leg.fromUid!==stops[i].uid||leg.toUid!==stops[i+1].uid)throw Error('Route endpoints do not match stops after '+stops[i].name);
 const gap=Trip.minutes(stops[i+1].start)-Trip.minutes(stops[i].end);
 if(leg.durationMinutes>gap)throw Error('Insufficient travel time after '+stops[i].name+' ('+leg.durationMinutes+' / '+gap+' min)');
}
if(M.warnings.length)throw Error(M.warnings.join('\n'));
Object.assign(bundle,{revision});
Object.assign(data,{version:revision});
Object.assign(data.metadata,{revision});
Object.assign(routes,{version:revision});
fs.writeFileSync(file,JSON.stringify(bundle)+'\n');
console.log('Updated Jan 19 Shibuya–Shinjuku itinerary.');
