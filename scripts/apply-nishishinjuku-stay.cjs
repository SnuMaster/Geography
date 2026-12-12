'use strict';

// Rebuild the live itinerary after the hotel and reserved train changes.
// Use the pinned railway map inputs documented by fetch-tokyo-replan-sources.cjs.
const fs=require('node:fs');
const path=require('node:path');
const {gunzipSync}=require('node:zlib');
const M=require('./tokyo-plan-map-tools.cjs');
const Trip=require('../japan-2027/data-model');
const Roads=require('../japan-2027/offline-roads');
const file=path.join(M.root,'trip-update.json');
const revision='20261128-tokyo-nishishinjuku-2';
const bundle=JSON.parse(fs.readFileSync(process.argv[2]||file,'utf8'));
if(bundle.revision!=='20261128-tokyo-timetable-copy-1')throw Error('Expected the original Tokyo itinerary before the Nishishinjuku stay');
const {data,routes}=bundle;
const hotelName='APA 호텔 앤 리조트 니시신주쿠 고초메 에키마에 타워';
const hotel='https://www3.apahotel.com/en/hotel/syutoken/tokyo/nishishinjuku-tower/';
const aquatics='https://artaquarium.jp/info/';
const aquariumPrices='https://artaquarium.jp/time_price/';
const nex='https://timetables.jreast.co.jp/en/2612/train/060/063491.html';
const nexFares='https://www.jreast.co.jp/multi/nex/tickets/';
const fuji11='https://timetables.jreast.co.jp/2612/train/050/054891.html';
const toei='https://www.kotsu.metro.tokyo.jp/subway/fare/';
const jr='https://www.jreast.co.jp/2026unchin-kaitei/assets/pdf/kansen.pdf';
const metro='https://www.tokyometro.jp/support/guide/operation/pdf/fare_202603.pdf';
const subwayDiscount='https://www.tokyometro.jp/ticket/types/connecting/index.html';
const yurikamome='https://www.yurikamome.co.jp/ride-guidance/fare.html';
const city='도쿄';

const day=n=>data.days.find(d=>d.n===n);
const stops=n=>day(n).variants[0].stops;
const legs=n=>routes.days[n+'-main'];
const summary=(d,title)=>{
 for(const field of ['title','shortTitle','summary','focus','mapSummary'])d[field]=title;
 for(const field of ['title','summary','focus'])d.variants[0][field]=title;
 d.mapLabel.places=title;
};
function revise(s,time,note,tasks=[]){
 Object.assign(s,{time,description:note});
 Object.assign(s.details,{feature:note,thingsToDo:tasks});
}
function place(s,fields,note,tasks,details={}){
 const {time=s.time,...location}=fields;
 const next={...s,...location,details:{feature:note,thingsToDo:tasks,
  sources:[location.source],sourceCheckedAt:'2026-11-28',...details}};
 for(const key of ['connectionBackup','reservationTiming','visitLabel','verificationRun','verifiedAt','precision'])delete next[key];
 revise(next,time,note,tasks);
 return next;
}
const addrPoint=(address,lat,lng)=>({address,lat,lng,area:city,coordinateAccuracy:'address-reference',
 coordinateNote:'국토지리원 주소 대표 위치 · 공식 입구 안내 확인'});
const stayPoint={...addrPoint('東京都渋谷区本町3-14-1',35.689526,139.683548),jp:'アパホテル＆リゾート〈西新宿五丁目駅前タワー〉',source:hotel};
const stay=(s,name,time,note,tasks=[])=>place(s,{...stayPoint,name,time,kind:'hotel'},note,tasks,{
 costLabel:'숙박비 별도',reservationNote:'1/8 체크인 · 1/19 체크아웃 · 11박 · 예약·결제 상태 확인',
 sources:[hotel,'https://msearch.gsi.go.jp/address-search/AddressSearch?q='+encodeURIComponent(stayPoint.address)]
});
function stopAt(id,name){
 return {...M.station(id),name};
}
const nw=stopAt('Toei.Oedo.NishiShinjukuGochome','니시신주쿠 고초메');
const oShinjuku=stopAt('Toei.Oedo.Shinjuku','신주쿠');
const shinjuku=stopAt('JR-East.ChuoRapid.Shinjuku','신주쿠');
const akiba=M.S.akihabara;
const aJR=stopAt('JR-East.ChuoSobuLocal.Akihabara','아키하바라');
const uJR=stopAt('JR-East.Yamanote.Ueno','우에노');
const oShiodome=stopAt('Toei.Oedo.Shiodome','시오도메');
const oTsukiji=stopAt('Toei.Oedo.Tsukijishijo','쓰키지시조');
const rail=(line,a,b,minutes,options={})=>M.rail(line,a,b,{minutes,...options});
const oedo=(a,b,min)=>rail('Toei.Oedo',a,b,min,{line:'도에이 오에도선'});
const toJR=()=>oedo(nw,oShinjuku,5);
const fromJR=()=>oedo(oShinjuku,nw,5);
const chuo=(a,b,min)=>rail('JR-East.ChuoRapid',a,b,min,{line:'JR 주오선 쾌속'});
const sobu=(a,b,min)=>rail('JR-East.ChuoSobuLocal',a,b,min,{line:'JR 주오·소부선 각역정차'});
const yama=(a,b,min)=>rail('JR-East.Yamanote',a,b,min,{line:'JR 야마노테선'});
const toUeno=()=>[toJR(),sobu(shinjuku,aJR,18),yama(aJR,uJR,4)];
const fromUeno=()=>[yama(uJR,aJR,4),sobu(aJR,shinjuku,18),fromJR()];
const getTransit=(n,index,line)=>legs(n).at(index).parts.find(p=>p.lineId===line);
const endpoint=(p,end)=>({name:end?p.to:p.from,lat:p.coords.at(end?-1:0)[0],lng:p.coords.at(end?-1:0)[1]});
const srcNikko='TobuNikko';
const transferDiscount=new Map([
 ['4:7','TokyoMetro'],['7:0','TokyoMetro'],['10:0','TokyoMetro']
]);
const lastMileMaps=new Map();
function storedWalk(n,p){
 if(p.mode!=='walk'||p.geometryAccuracy!=='schematic'||p.distanceM<75||!p.coords?.length)return p;
 const manifest=require('../japan-2027/assets/offline-streets/tokyo-12/manifest.json');
 if(!lastMileMaps.has(n)){
  const file=manifest.days[n]?.path;
  lastMileMaps.set(n,file?JSON.parse(gunzipSync(fs.readFileSync(path.join(M.root,'assets/offline-streets/tokyo-12',file)))):null);
 }
 const map=lastMileMaps.get(n);
 if(!map)return p;
 const route=Roads.findRoute(map,p.coords[0],p.coords.at(-1));
 if(!route?.coords?.length||M.length(route.coords)>p.distanceM*1.8)return p;
 const coords=[p.coords[0],...route.coords,p.coords.at(-1)];
 const distanceM=Math.round(M.length(coords));
 return {...p,line:'도보',coords,distanceM,durationMinutes:Math.ceil(distanceM/65),geometryAccuracy:'mapped',
  geometrySource:'OpenStreetMap 저장 도로 · 보행 경로 탐색',source:'https://www.openstreetmap.org/copyright'};
}

function fareRow(operator,parts,icYen,paperTicketYen,source){
 const first=parts[0],last=parts.at(-1);
 return {operator,from:first.from,to:last.to,fromJa:first.fromJa,toJa:last.toJa,
  lineIds:[...new Set(parts.map(p=>p.lineId))],icYen,paperTicketYen,currency:'JPY',status:'exact',
  checkedAt:'2026-11-28',sources:[source],basis:'성인 편도 기본 운임'};
}
function fareFrom(rows,other={}){
 const ic=rows.reduce((sum,r)=>sum+r.icYen,0),paper=rows.reduce((sum,r)=>sum+r.paperTicketYen,0);
 const extra=rows.filter(r=>!['Toei','TokyoMetro'].includes(r.operator)).reduce((sum,r)=>sum+r.icYen,0);
 return {...other,min:ic,max:ic,icYen:ic,paperTicketYen:paper,currency:'JPY',status:'exact',
  passEligible:extra===0,passExtraMin:extra,passExtraMax:extra,
  breakdown:rows,sources:[...new Set(rows.flatMap(r=>r.sources||[]))],checkedAt:'2026-11-28',
  label:ic.toLocaleString('ko-KR')+' JP¥',basis:'성인 편도 · 운영사별 기본 운임과 별도 좌석권'};
}
const coreLocalFares=new Map([
 ['Toei.Oedo',p=>[p.from==='신주쿠'||p.to==='신주쿠'?178:272,p.from==='신주쿠'||p.to==='신주쿠'?180:280,toei]],
 ['JR-East.ChuoRapid',()=>[253,260,jr]],['JR-East.ChuoSobuLocal',()=>[209,210,jr]],
 ['JR-East.Yamanote',()=>[199,200,jr]],['JR-East.ShonanShinjuku',()=>[616,620,jr]],
 ['TokyoMetro.Hibiya',()=>[209,210,metro]],['TokyoMetro.Marunouchi',()=>[178,180,metro]],
 ['TokyoMetro.Yurakucho',()=>[178,180,metro]],
 ['Yurikamome.Yurikamome',p=>p.from==='도요스'?[189,190,yurikamome]:[325,330,yurikamome]],
 ['Minatomirai.Minatomirai',()=>[224,230,'https://www.mm21railway.co.jp/info/news/uploads/information_ticket_20230127.pdf']],
 ['Odakyu.Odawara',()=>[167,170,'https://www.odakyu.jp/rail/ticket/fare/']]
]);
function localFares(parts){
 const rows=[];
 for(const part of parts){
  if(!['metro','rail'].includes(part.mode))continue;
  const price=coreLocalFares.get(part.lineId);
  if(!price)throw Error('Missing local fare source for '+part.lineId);
  const operator=part.lineId.split('.')[0],previous=rows.at(-1);
  if(operator==='JR-East'&&previous?.operator===operator&&previous.to===part.from){
   // The Shinjuku–Ueno transfer at Akihabara stays inside the JR gates.
   Object.assign(previous,{to:part.to,toJa:part.toJa,icYen:253,paperTicketYen:260,
    lineIds:[...previous.lineIds,part.lineId]});
  }else rows.push(fareRow(operator,[part],...price(part)));
 }
 return rows;
}
function build(n,i,parts,minutes,options={}){
 const a=stops(n)[i],b=stops(n)[i+1];
 const isRail=parts.some(p=>p.mode==='rail'||p.mode==='metro');
 const rows=options.fare||!isRail?[]:localFares(parts);
 const discounted=rows.find(r=>r.operator===transferDiscount.get(n+':'+i));
 if(discounted){
  discounted.icYen-=70;
  discounted.paperTicketYen-=70;
  discounted.basis+=' · 도에이 연결 할인 70엔 적용';
  discounted.sources.push(subwayDiscount);
 }
 const fare=options.fare||(rows.length?fareFrom(rows):undefined);
 const leg=M.connection(a,b,{parts,minutes,...options,fare});
 if(!fare?.purchase)leg.expenseUid='t27-apa-d'+n+'-leg-'+(i+1);
 leg.parts=leg.parts.map(p=>storedWalk(n,p));
 for(const [stop,leading] of [[a,true],[b,false]]){
  const p=leading?leg.parts[0]:leg.parts.at(-1),end=p.coords.at(leading?0:-1),point=M.point(stop);
  if(end[0]!==point[0]||end[1]!==point[1]){
   const edge=M.connector(leading?stop:end,leading?end:stop);
   if(leading)leg.parts.unshift(edge);else leg.parts.push(edge);
  }
 }
 leg.distanceM=leg.parts.reduce((sum,p)=>sum+p.distanceM,0);
 leg.walkDistanceM=leg.parts.filter(p=>p.mode==='walk'||p.mode==='transfer').reduce((sum,p)=>sum+p.distanceM,0);
 leg.distanceLabel=leg.distanceM>=1000?(leg.distanceM/1000).toFixed(1)+' km':Math.round(leg.distanceM)+' m';
 if(isRail){
  leg.routePreference='google-maps-live-transit';
  leg.routePreferenceNotice='출발할 때 Google 지도에서 현재 시각의 대중교통 길찾기';
 }
 b.modeFromPrevious=parts.find(p=>['metro','rail'].includes(p.mode))?.mode||'walk';
 b.transportFromPrevious=leg.summary+' · '+leg.durationLabel;
 return legs(n)[i]=leg;
}
function walk(n,i){
 const p=M.walk(stops(n)[i],stops(n)[i+1]);
 return build(n,i,[p],p.durationMinutes,{fare:M.free()});
}
function homeEnds(n,out,back,outMin,backMin){
 build(n,0,out,outMin);
 build(n,stops(n).length-2,back,backMin);
}

// Leave expenses and visits recorded for the old hotel attached to the old hotel.
for(const d of data.days)for(const [i,s] of stops(d.n).entries()){
 if(s.kind==='hotel'){
  const uid='t27-apa-d'+d.n+'-hotel-'+i;
  stops(d.n)[i]=stay({...s,uid,id:uid},hotelName,s.time,
   i===0?'숙소에서 출발 준비. 니시신주쿠 고초메역 A2 출입구 이용.':'숙소 도착·휴식.');
 }
}
data.lodgingBooking={key:'hotel-apa-nishishinjuku',name:hotelName,day:1,variant:'main',date:'1/8 체크인 → 1/19 체크아웃 · 11박 · 1인',
 source:hotel,quote:{amount:1069097,currency:'KRW'},
 details:['체크인 15:00부터 · 체크아웃 10:00까지. 예약 상품의 실제 적용 시각을 확인하세요.',
  '도에이 오에도선 니시신주쿠 고초메역 A2에서 도보 약 1분.',
  '1/19 체크아웃 후 당일 짐 보관과 18:30 수령 가능 여부를 프런트에 확인하세요.']};
data.prepaidCosts=data.prepaidCosts.filter(x=>x.id!=='trip-paid-hotel');
delete data.metadata.skylinerFare;

// Jan 8 · JR Narita Express via Tokyo, Shinagawa and Shibuya.
const s1=stops(1),l1=legs(1);
const narita=stopAt('JR-East.SobuRapid.NaritaAirportTerminal2and3','나리타공항 제2·3터미널');
const tokyo=stopAt('JR-East.SobuRapid.Tokyo','도쿄');
const shinagawa=stopAt('JR-East.Yokosuka.Shinagawa','시나가와');
const osaki=stopAt('JR-East.ShonanShinjuku.Osaki','오사키');
const expressShinjuku=stopAt('JR-East.ShonanShinjuku.Shinjuku','신주쿠');
const sections=[
 rail('JR-East.SobuRapid',narita,tokyo,56),
 rail('JR-East.Yokosuka',tokyo,shinagawa,7),
 rail('JR-East.Yamanote',shinagawa,osaki,4),
 rail('JR-East.ShonanShinjuku',osaki,expressShinjuku,11)
];
if(sections.some(p=>p.geometryAccuracy!=='mapped'))throw Error('Missing rail corridor for Narita Express');
const railCoords=[];
for(const section of sections)for(const coord of section.coords){
 if(!railCoords.length||M.dist(coord,railCoords.at(-1))>=1)railCoords.push(coord);
}
railCoords[0]=M.point(narita);
railCoords[railCoords.length-1]=M.point(expressShinjuku);
const serviceName='나리타 익스프레스 32호';
const express={mode:'rail',line:serviceName,lineId:'Special.Direct',airportExpress:true,from:narita.name,to:expressShinjuku.name,
 fromJa:narita.jp,toJa:expressShinjuku.jp,coords:railCoords,distanceM:Math.round(M.length(railCoords)),
 durationMinutes:83,geometryAccuracy:'mapped',
 geometrySource:'JR 공식 정차역과 Mini Tokyo 3D의 철도 선형을 연결한 운행 경로',source:nex};
const pasmo='https://www.pasmo.co.jp/kr/tourist-pasmo/';
const pasmoMap='https://www.pasmo.co.jp/kr/assets/images/touristpasmo/img_map_narita_2-3sta.webp';
s1[2]=place(s1[2],{...narita,name:'공항제2빌딩역',source:nex,time:'14:20~15:18'},
 '나리타 T2 본관 지하 1층에서 TOURIST PASMO를 산 뒤 JR 개찰구로 이동. 15:18 나리타 익스프레스 32호 탑승.',
 ['게이세이 개찰구 밖 SKYLINER & KEISEI INFORMATION CENTER에서 카드 구입 · 2,000엔 충전 포함.',
  'JR 승차권과 지정석권을 확인하고 신청 화면 기준 1번 승강장으로 이동.'],{
  costLabel:'TOURIST PASMO 2,000엔 전액 충전',hours:'게이세이 안내센터 07:00~21:00',
  floorMapUrl:pasmoMap,sources:[pasmoMap,pasmo,nex]
 });
s1[2].visitLabel='TOURIST PASMO 구매';
s1.splice(3,3,place({uid:'t27-apa-d1-shinjuku',id:'t27-apa-d1-shinjuku',timeConfidence:'planned'},
 {...expressShinjuku,name:'JR 신주쿠역',source:nex,time:'16:41~16:55'},
 '나리타 익스프레스 32호 도착. 도에이 오에도선 신주쿠역(E27)으로 환승.',
 ['도착 승강장 5번 · JR 개찰구를 나와 오에도선 표지를 따라 이동.',
  '오에도선 히카리가오카 방면에 탑승해 니시신주쿠 고초메역에서 내립니다.']));
s1[4]=stay(s1[4],hotelName,'17:20~18:20','숙소 체크인·짐 정리. 니시신주쿠 고초메역 A2에서 도보 약 1분.');
s1[5]=place({...s1[5],uid:'t27-apa-d1-donki',id:'t27-apa-d1-donki'},
 {...addrPoint('東京都新宿区歌舞伎町1-16-5',35.69379,139.701645),
 name:'돈키호테 신주쿠 가부키초점',jp:'ドン・キホーテ 新宿歌舞伎町店',planKey:'donkiKabukicho',
 source:'https://www.donki.com/store/shop_list.php?pref=13',time:'19:15~20:00'},
 '숙소와 가까운 신주쿠 가부키초점에서 생활용품과 간식을 구매해요.',[]);
s1[6]=stay(s1[6],hotelName,'20:45~21:00','숙소로 돌아와 휴식.');
l1.splice(1,7);
const stationTransfer=M.connector(s1[1],s1[2],'나리타 제2터미널 본관 → 지하 1층 JR·게이세이');
stationTransfer.source='https://www.narita-airport.jp/en/access/train/railway-route-2/';
build(1,1,[stationTransfer],5,{fare:M.free(),summary:stationTransfer.line});
const nexFare=fareRow('Special',[express],3325,3330,nexFares);
Object.assign(nexFare,{baseIcYen:1595,basePaperTicketYen:1600,reservedSurchargeYen:1730,
 ticketRequired:true,ticketLabel:'나리타 익스프레스 지정석권',basis:'JR 통상기 공표 편도 비교 요금 · 실제 결제액 확인'});
build(1,2,[express],83,{summary:serviceName+' · 직통',departureLocal:'2027-01-08T15:18',fare:fareFrom([nexFare])});
const arrivalRail=fromJR();
build(1,3,[arrivalRail],22);
walk(1,4);
walk(1,5);
day(1).railOrders=[{date:'01/08',leg:3,service:serviceName,airportTransfer:true,departure:{station:'나리타공항 제2·3터미널',time:'15:18',platform:'1'},
 arrival:{station:'신주쿠',time:'16:41',platform:'5'},seat:'지정석',source:nex}];
day(1).note='13:20 나리타 T2 도착 · 15:18 나리타 익스프레스 · 니시신주쿠 호텔 체크인';
summary(day(1),'입국·신주쿠·돈키호테');

homeEnds(3,[toJR(),chuo(shinjuku,M.S.kichijoji,16)],
 [rail('Odakyu.Odawara',stopAt('Odakyu.Odawara.ShimoKitazawa','시모키타자와'),stopAt('Odakyu.Odawara.Shinjuku','신주쿠'),10),fromJR()],50,44);
homeEnds(4,[toJR(),chuo(shinjuku,M.S.tokyo,14)],
 [rail('TokyoMetro.Marunouchi',stopAt('TokyoMetro.Marunouchi.Kasumigaseki','가스미가세키'),stopAt('TokyoMetro.Marunouchi.Shinjuku','신주쿠'),13),fromJR()],36,42);

// Jan 12 · keep the existing Red Line connection and unchanged return reservation.
const s5=stops(5),f5=legs(5),out=day(5).railOrders[0],back=day(5).railOrders[1];
s5[0].details.thingsToDo=['08:30까지 숙소에서 출발해 JR 신주쿠역 10번 승강장으로 이동.'];
day(5).important='후지회유 11호 09:30 출발 → 가와구치코 11:28 · 오이시공원 14:42 레드라인 · 미술관 정류장 15:50 레드라인 → 가와구치코역 16:09 · 후지회유 48호 17:41 출발.';
s5[0].time='08:00~08:30';
revise(s5[1],'08:55~09:30','후지회유 11호 · 신주쿠 09:30 출발',
 ['신주쿠 10번 승강장 · 09:30 → 가와구치코 11:28.',
  '발권 안내에서 탑승 차량과 좌석을 확인하세요.']);
revise(s5[2],'11:28~12:40','후지회유 11호 도착 · 역 주변에서 쉬고 레드라인으로 환승',
 ['가와구치코역에서 정류장을 확인하고 주변에서 쉬어요.',
  '12:45 레드라인 → 오이시공원 13:12. 다음 후보 13:00 → 13:27.']);
revise(s5[7],s5[7].time,'후지회유 48호 · 신주쿠역 19:48 도착',['신주쿠역 도착 승강장 9번.']);
Object.assign(out,{service:'후지회유 11호',departure:{station:'신주쿠',time:'09:30',platform:'10'},arrival:{station:'가와구치코',time:'11:28'},source:fuji11});
delete out.shownKrw;
back.arrival.platform='9';
const fOutbound=f5[1],fPart=fOutbound.parts.find(p=>p.mode==='rail');
Object.assign(fPart,{serviceName:out.service,durationMinutes:118,minutes:118,source:fuji11});
Object.assign(fOutbound,{summary:out.service+' · 직통',durationMinutes:118,minutes:118,durationLabel:'1시간 58분 · 직통',departureLocal:'2027-01-12T09:30'});
fOutbound.expenseUid='t27-apa-d5-leg-2';
delete fOutbound.fare.purchase;
s5[2].transportFromPrevious=out.service+' · 1시간 58분';
const od=toJR(),returnOd=fromJR();
build(5,0,[od],22);
build(5,8,[returnOd],24);

homeEnds(6,toUeno(),fromUeno(),46,44);
stops(6)[0].time='08:00~09:50';
stops(6).at(-1).time='19:25~19:55';

const marketEnd=M.clone(getTransit(7,0,'Yurikamome.Yurikamome'));
const odaiba=stopAt('Yurikamome.Yurikamome.OdaibaKaihinkoen','오다이바카이힌코엔');
const yShiodome=stopAt('Yurikamome.Yurikamome.Shiodome','시오도메');
homeEnds(7,[oedo(nw,stopAt('Toei.Oedo.Tsukishima','쓰키시마'),32),
 rail('TokyoMetro.Yurakucho',stopAt('TokyoMetro.Yurakucho.Tsukishima','쓰키시마'),stopAt('TokyoMetro.Yurakucho.Toyosu','도요스'),3),marketEnd],
 [rail('Yurikamome.Yurikamome',odaiba,yShiodome,14),oedo(oShiodome,nw,28)],56,53);

// Retain both SPACIA X purchases and update the separately paid local access.
const nikko=legs(8);
for(const inbound of [false,true]){
 const index=inbound?6:0;
 const old=nikko[index];
 const tobu=old.parts.filter(p=>p.lineId?.startsWith('Tobu.'));
 const k=M.S.kitasenju;
 const local=inbound?[rail('TokyoMetro.Hibiya',k,akiba,13),sobu(aJR,shinjuku,18),fromJR()]
  :[toJR(),sobu(shinjuku,aJR,18),rail('TokyoMetro.Hibiya',akiba,k,13)];
 const localRows=localFares(local);
 const tobuRow=old.fare.breakdown.find(r=>r.operator===srcNikko);
 const fares=inbound?[tobuRow,...localRows]:[...localRows,tobuRow];
 build(8,index,inbound?[...tobu,...local]:[...local,...tobu],inbound?157:174,{
  fare:fareFrom(fares,{purchase:old.fare.purchase}),
  summary:inbound?'스페이시아 X 12호 → 히비야선 → JR 주오·소부선 → 오에도선':'오에도선 → JR 주오·소부선 → 히비야선 → 스페이시아 X 5호'
 });
}
revise(stops(8)[0],'08:00~08:55','08:55까지 숙소 출발. 신주쿠와 아키하바라를 거쳐 기타센주로 이동.',
 ['기타센주 도부 개찰구에 09:55까지 도착 목표 · 스페이시아 X 5호 10:12 출발.']);
revise(stops(8).at(-1),'20:25~21:00','도쿄 복귀 후 저녁 자유식 · 당일 결정. 숙소 도착·휴식.');

const s9=stops(9);
s9[6]=place({...s9[6],uid:'t27-apa-d9-art-aquarium',id:'t27-apa-d9-art-aquarium'},
 {...addrPoint('東京都中央区銀座4丁目6-16 銀座三越',35.671577,139.765594),name:'아트 아쿠아리움 뮤지엄 GINZA',
  jp:'アートアクアリウム美術館 GINZA',source:aquatics,kind:'sight',planKey:'artAquarium',time:'16:45~17:40'},
 '긴자 미쓰코시 신관 9층에서 입장해 8층 금붕어 전시 관람. 18:00 스시 덴 예약 전 이동.',
 ['긴자역 A7 또는 미쓰코시 입구에서 신관 9층 입장 접수로 이동.',
  '온라인 입장권은 2,500엔부터, 현장권은 2,700엔. 1월 16일 판매 상태와 입장 가능 시간을 확인하세요.'],{
  hours:'10:00~19:00 · 입장 마감 18:00',costMin:2500,costMax:2700,costCurrency:'JPY',costKind:'admission',
  costConfidence:'reference',costNote:'공식 공시 일반권 · 온라인 지정일권 2,500엔 / 현장권 2,700엔',
  reservationNote:'1/16 16:45 관람 계획 · 공식 온라인권 구매 권장',
  sources:[aquatics,aquariumPrices,'https://ticket.artaquarium.jp/']
 });
summary(day(9),'쓰키지·긴자·아트 아쿠아리움');
homeEnds(9,[oedo(nw,oTsukiji,27)],[oedo(oTsukiji,nw,27)],38,38);
walk(9,5);
walk(9,6);

homeEnds(10,[toJR(),rail('TokyoMetro.Marunouchi',stopAt('TokyoMetro.Marunouchi.Shinjuku','신주쿠'),
  stopAt('TokyoMetro.Marunouchi.ShinjukuGyoemmae','신주쿠교엔마에'),4)],
 [yama(stopAt('JR-East.Yamanote.Shibuya','시부야'),shinjuku,7),fromJR()],34,40);

const yoko=stopAt('JR-East.ShonanShinjuku.Yokohama','요코하마');
const shonan=(a,b)=>rail('JR-East.ShonanShinjuku',a,b,34,{line:'JR 쇼난신주쿠라인'});
homeEnds(11,[toJR(),shonan(shinjuku,yoko),M.clone(getTransit(11,0,'Minatomirai.Minatomirai'))],
 [shonan(yoko,shinjuku),fromJR()],73,60);

const s12=stops(12),l12=legs(12);
s12[0]=stay(s12[0],hotelName+' · 체크아웃','08:00~10:00',
 '10:00까지 체크아웃. 프런트에 당일 짐 보관과 18:30 수령이 가능한지 확인.');
s12[6]=stay(s12[6],'APA 호텔 · 짐 수령','18:30~19:00',
 '18:30부터 호텔 프런트에서 짐 수령. 20:50에 하네다공항 제3터미널로 출발.');
day(12).note='저녁 장소 미정 · APA 호텔에서 짐을 찾고 다이몬역에서 도쿄 모노레일로 환승.';
build(12,0,toUeno(),46);
build(12,5,fromUeno(),45);
const airportRail=M.clone(getTransit(12,-1,'TokyoMonorail.HanedaAirport'));
const airportFare=l12.at(-1).fare.breakdown.find(r=>r.operator==='TokyoMonorail');
const daimon=oedo(nw,stopAt('Toei.Oedo.Daimon','다이몬'),24);
const transfer=M.walk(endpoint(daimon,true),endpoint(airportRail,false));
transfer.line='다이몬역 → 모노레일 하마마쓰초역 환승';
build(12,6,[daimon,transfer,airportRail],62,{
 departureLocal:'2027-01-19T20:50',
 fare:fareFrom([fareRow('Toei',[daimon],272,280,toei),airportFare]),
 durationLabel:'계획 약 62분 · 공항에서 출국 수속 여유'
});

for(const d of data.days){
 const active=stops(d.n);
 active.forEach((s,index)=>{s.selectionId=index;});
 if(legs(d.n).length!==Math.max(0,active.length-1))throw Error('Leg/stop count mismatch on day '+d.n);
 for(const [index,l] of legs(d.n).entries()){
  if(l.fromUid!==active[index].uid||l.toUid!==active[index+1].uid)throw Error('Leg/stop mismatch on day '+d.n+' leg '+index);
 }
}
Trip.prepare(data,routes);
for(const d of data.days)d.rows=d.schedule=d.variants[0].schedule;
data.nightRows=data.days.map(d=>[d.date,d.title,stops(d.n).at(-1)?.time||'']);
Object.assign(bundle,{revision});
Object.assign(data,{version:revision});
Object.assign(data.metadata,{revision,unpricedPublicTransport:Object.values(routes.days).flat().filter(l=>l.fare.status==='unverified'&&l.parts.some(p=>['rail','metro','bus'].includes(p.mode))).length});
Object.assign(routes,{version:revision});
fs.writeFileSync(file,JSON.stringify(bundle)+'\n');
console.log('Updated APA stay, N’EX, Fuji Excursion and Ginza visit.');
if(M.warnings.length)console.log(M.warnings);
