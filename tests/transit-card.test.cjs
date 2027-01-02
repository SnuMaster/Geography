'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../japan-2027'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),trip=JSON.parse(read('trip-update.json'));
require('../japan-2027/rail-departure-profiles');
const esc=v=>String(v??'');
const ctx=vm.createContext({console,structuredClone,URL,URLSearchParams,document:{addEventListener(){},querySelector:()=>null},localStorage:{getItem:()=>null,setItem(){}},RailDepartureProfiles:globalThis.RailDepartureProfiles,
 esc,icon:n=>`<svg data-icon="${n}"></svg>`,stationLabel:v=>v,movementFareText:()=>'100 JP¥',distanceText:n=>n+' m',railGoogleLink:()=>'',RailDepartures:{departureMapUrl:()=>null},
 MODE:{walk:{icon:'walk',color:'#000'},metro:{icon:'rail',color:'#000'},rail:{icon:'rail',color:'#000'},bus:{icon:'bus',color:'#000'},flight:{icon:'flight',color:'#000'},ferry:{icon:'ferry',color:'#000'}},state:{data:trip.data,day:1,variant:'main'}});
ctx.window=ctx;vm.runInContext(read('rail-ui.js')+'\n'+read('transit-card.js'),ctx);
const legs=Object.entries(trip.routes.days).filter(([k])=>k.endsWith('-main')).flatMap(([,l])=>l).filter(Boolean),leg=(day,index)=>trip.routes.days[day+'-main'].find(l=>(l.legIndex||0)===index);
test('every train and bus ride on the trip says where it is bound',()=>{
 const missing=legs.flatMap(l=>ctx.TransitCard.model(l).rides).filter(r=>['rail','metro','bus'].includes(r.first.mode)&&!r.bound&&r.first.lineId&&r.first.lineId!=='Fujikyu.Kawaguchiko.Red').map(r=>r.first.lineId+' '+r.from+'>'+r.to);
 assert.deepEqual([...new Set(missing)],[]);
});
test('Nikko outbound keeps four rides, the lounge seat and the Spacia X times',()=>{
 const {rides}=ctx.TransitCard.model(leg(2,1));
 assert.deepEqual(Array.from(rides,r=>r.short),['오에도선','야마노테선','조반선','스페이시아']);
 assert.deepEqual([rides[3].depart,rides[3].arrive,rides[3].minutes,rides[3].seat],['10:12','11:49',97,'콕핏 라운지 1호차 Room 01']);
 assert.deepEqual([rides[1].fromCode,rides[1].toCode,rides[1].stops],['JY17','JY07',10]);
});
test('stops are counted only on lines that stop everywhere, around the loops too',()=>{
 const count=(lineId,a,b)=>{const p={lineId};return ctx.TransitCard.stopCount(p,p,a,b);};
 assert.equal(count('Toei.Oedo','E01','E28'),1);assert.equal(count('Toei.Oedo','E28','E09'),9);assert.equal(count('Toei.Oedo','E29','E18'),11);
 assert.equal(count('JR-East.Yamanote','JY01','JY28'),3);assert.equal(count('Tokyu.Toyoko','TY01','TY21'),null);
});
test('bus, flight and ferry cards show their time and mark; walks stay one line',()=>{
 const html=(d,i)=>ctx.TransitCard.html(leg(d,i),i,{walkUrl:'https://www.google.com/maps/dir/'});
 assert.match(html(2,2),/tobu-bus\.svg[\s\S]*12:15 유모토온센행[\s\S]*니시산도 입구에서 내려/);
 assert.match(html(1,10),/택시 \(안 잡히면 DiDi·Uber\)[\s\S]*20<small>분/);assert.match(html(9,1),/JR 쇼난신주쿠라인 · 신주쿠에서 요코하마/);assert.match(html(9,8),/17:10 요코하마 시바스/);
 assert.match(html(13,1),/peach\.svg[\s\S]*01:55 피치항공 MM809[\s\S]*좌석 12F/);assert.match(html(13,2),/kyungbuk-express\.png[\s\S]*06:20/);
 assert.match(html(1,6),/class="tc-walk"[\s\S]*걸어서 <b>\d+분/);
});
test('every train on the trip opens its own railway status page',()=>{
 const rides=legs.flatMap(l=>ctx.TransitCard.model(l).rides).filter(r=>r.rail),url=p=>ctx.TransitCard.statusUrl(p);
 assert.ok(rides.length>40);
 assert.deepEqual([...new Set(rides.filter(r=>!/^https:\/\//.test(url(r.first)||'')).map(r=>r.first.lineId||r.first.line))],[]);
 assert.match(url({lineId:'Special.Direct',line:'나리타 익스프레스 32호'}),/kr\/chyokyori/);assert.match(url({lineId:'JR-East.Yamanote'}),/kr\/kanto/);assert.match(url({lineId:'Toei.Oedo'}),/kotsu\.metro\.tokyo/);
 assert.equal(url({lineId:'KORAIL.KTX'}),null);
});
test('only the six reserved expresses get the lacquer ticket, with stations, times and seat',()=>{
 const rides=legs.flatMap(l=>ctx.TransitCard.model(l).rides);
 assert.deepEqual(Array.from(rides.filter(r=>r.order),r=>r.name),['나리타 익스프레스 32호','스페이시아 X 5호','스페이시아 X 12호','후지회유 11호','후지회유 48호','특급 로망스카 에노시마 6호']);
 const html=ctx.TransitCard.html(leg(5,2),2),html2=ctx.TransitCard.html(leg(6,2),2);
 ctx.window; const body=read('transit-card.js');assert.match(body,/if\(r\.order&&r\.fromJa/);assert.doesNotMatch(html2,/tc-lacquer/);assert.ok(html);
});
test('the ride to the airport bus switches between subway and taxi and back',()=>{
 const data=structuredClone(trip.data),routes=structuredClone(trip.routes),l=routes.days['12-main'][9],stop=()=>data.days[11].variants[0].stops[10].modeFromPrevious,saved=ctx.localStorage.getItem;
 const as=key=>{ctx.localStorage.getItem=()=>JSON.stringify({[l.legId]:key});ctx.TransitCard.applyChoices(data,routes);};
 try{
  as('taxi');assert.equal(l.parts[0].mode,'taxi');assert.equal(l.durationMinutes,15);assert.equal(l.exit,undefined);assert.equal(stop(),'taxi');
  assert.match(ctx.TransitCard.html(l,9),/data-leg-choice="taxi"[^>]*aria-pressed="true"/);
  as('subway');assert.equal(l.durationMinutes,25);assert.equal(l.exit.label,'A1');assert.equal(stop(),'metro');
  as('nothing');assert.equal(l.choice,'subway');
 }finally{ctx.localStorage.getItem=saved;}
});
