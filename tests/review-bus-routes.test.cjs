'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),b=require('../japan-2027/trip-update.json'),e=require('../scripts/tokyo-reviewed-bus-geometry.json'),G=require('../japan-2027/location-core'),P=require('../scripts/apply-review-buses.cjs');
const T=require('../japan-2027/data-model');
const dayKey=date=>b.data.days.find(day=>day.date===date).n+'-main';
const nikko=dayKey('01/09'),fuji=dayKey('01/12');
const reviewed=[
 [fuji,570,'河口湖駅','河口湖自然生活館'],
 [fuji,280,'河口湖自然生活館','河口湖美術館']
].map(([key,fare,from,to])=>{
 const index=b.routes.days[key].findIndex(leg=>leg.parts.some(part=>part.mode==='bus'&&part.fromJa===from&&part.toJa===to));
 const evidence=e.routes.find(route=>route.boarding.name===from&&route.alighting.name===to);
 return {key,index,fare,evidence};
});
test('unchanged bus legs use reviewed boarding, alighting and ordered intermediate stops',()=>{
 assert.equal(e.routes.length,6);
 for(const {key,index,fare,evidence:r} of reviewed){
  const l=b.routes.days[key][index],p=l.parts.find(p=>p.mode==='bus');
  assert.equal(p.fromJa,r.boarding.name);assert.equal(p.toJa,r.alighting.name);assert.deepEqual(p.coords,r.bus.coords);assert(p.coords.length>20);assert.equal(p.stopSequence.length,r.stops.length);assert.equal(l.busRoute.live,false);assert.equal(l.busRoute.checkedAt,'2026-11-18');
  for(let i=1;i<l.parts.length;i++)assert(G.distance(l.parts[i-1].coords.at(-1),l.parts[i].coords[0])<=2.1,key+' joins');
  assert.equal(l.durationMinutes,l.parts.reduce((n,p)=>n+p.durationMinutes,0)+l.busRoute.waitMinutes);
  assert.equal(l.fare.icYen,fare);
 }
});
test('the Red Line return follows verified stops from the art museum to Kawaguchiko Station',()=>{
 const reviewed=require('../scripts/tokyo-fuji-station-return-geometry.json');
 const leg=b.routes.days[fuji][5],bus=leg.parts.find(p=>p.mode==='bus');
 assert.equal(bus.fromJa,'河口湖美術館');
 assert.equal(bus.toJa,'河口湖駅');
 assert.deepEqual(bus.coords,reviewed.bus.coords);
 assert.deepEqual(bus.stopSequence.map(s=>s.name),reviewed.stops.map(s=>s.name));
 assert.deepEqual(leg.busTimetable.trips,[['15:50','16:09'],['16:05','16:24']]);
 assert.equal(leg.durationMinutes,leg.parts.reduce((n,p)=>n+p.durationMinutes,0)+leg.busRoute.waitMinutes);
});
test('Nikko outbound and inbound use different Irohazaka alignments and directional platforms',()=>{
 const [firstLeg,outLeg,backLeg]=b.routes.days[nikko].filter(leg=>leg.parts.some(p=>p.mode==='bus'));
 const [out,back]=[outLeg,backLeg].map(leg=>leg.parts.find(p=>p.mode==='bus'));
 assert(out.source.includes('8170947'));assert(back.source.includes('8269070'));assert.notDeepEqual(out.coords,back.coords.toReversed());
 assert.notDeepEqual(out.boardingStop.point,back.alightingStop.point);
 assert.equal(back.boardingStop.name,'中禅寺温泉');assert.equal(back.stopSequence[0].name,'中禅寺温泉');assert.equal(back.alightingStop.name,'東武日光駅');
 assert.equal(backLeg.fare.icYen,1250);
});
test('the Nikko lunch stop splits one reviewed bus alignment at Nishisando',()=>{
 const legs=b.routes.days[nikko].filter(leg=>leg.parts.some(p=>p.mode==='bus')).slice(0,2),[first,second]=legs.map(leg=>leg.parts.find(p=>p.mode==='bus'));
 const whole=e.routes.find(r=>r.boarding.name==='東武日光駅'&&r.alighting.name==='中禅寺温泉');
 assert.deepEqual([...first.coords.slice(0,-1),...second.coords.slice(1)],whole.bus.coords);
 assert.deepEqual(first.coords.at(-1),second.coords[0]);
 assert.equal(first.toJa,'西参道入口');assert.equal(second.fromJa,'西参道入口');
 assert.deepEqual([...first.stopSequence,...second.stopSequence.slice(1)].map(s=>s.name),whole.stops.map(s=>s.name));
 for(const leg of legs)assert.equal(leg.durationMinutes,leg.parts.reduce((n,p)=>n+p.durationMinutes,0)+leg.busRoute.waitMinutes);
});
test('Fujikyu Red Line respects the official stop order rather than a direct car shortcut',()=>{
 const p=b.routes.days['5-main'][3].parts.find(p=>p.mode==='bus'),names=p.stopSequence.map(s=>s.name);
 assert.equal(names[0],'河口湖駅');assert.equal(names.at(-1),'河口湖自然生活館');assert(names.indexOf('河口湖ハーブ館')<names.indexOf('遊覧船ロープウェイ入口'));assert(names.indexOf('遊覧船ロープウェイ入口')<names.indexOf('河口湖美術館'));
 assert.equal(p.geometryAccuracy,'stop-verified-reference');assert.match(p.geometrySource,/道路|도로/);
 const park=b.data.days[4].variants[0].stops.find(s=>s.planKey==='oishi');assert(G.distance([park.lat,park.lng],p.alightingStop.point)<2);assert.match(park.coordinateNote,/입구/);
});
test('reviewed bus patch is idempotent and preserves the Narita Express fare',()=>{
 const copy=structuredClone(b);
 T.prepare(copy.data,copy.routes);
 const before=structuredClone(copy.routes);
 const routes=reviewed.map(({key,index,evidence})=>({...evidence,key,index,lineId:copy.routes.days[key][index].parts.find(p=>p.mode==='bus').lineId}));
 P.apply(copy,{checkedAt:e.checkedAt,routes});
 assert.deepEqual(copy.routes,before);
 assert.equal(copy.routes.days['1-main'][2].fare.min,3325);
});
