'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),b=require('../japan-2027/trip-update.json'),G=require('../japan-2027/location-core'),C=require('../japan-2027/command-core');

test('Kawaguchiko and Nikko both stop for dinner in Shinjuku before returning to the hotel',()=>{
 const [fuji,nikko]=['01/12','01/09'].map(date=>b.data.days.find(d=>d.date===date));
 const fujiStops=fuji.variants[0].stops,nikkoStops=nikko.variants[0].stops;
 const dinner=fujiStops.at(-3),fujiLegs=b.routes.days[fuji.n+'-main'],nikkoLegs=b.routes.days[nikko.n+'-main'];
 const [toDinner,fromDinner,toHotel]=fujiLegs.slice(-3);
 assert.equal(fujiStops.at(-2).planKey,'heavenTokyo');
 assert.deepEqual([fromDinner.fromUid,fromDinner.toUid,toHotel.fromUid],[dinner.uid,fujiStops.at(-2).uid,fujiStops.at(-2).uid]);
 assert.equal(dinner.planKey,'spontiniShinjuku');
 assert.equal(dinner.time,'20:52~21:22');
 assert.deepEqual([fujiStops.at(-4).planKey,fujiStops.at(-4).time],['kaldiShinjuku','20:00~20:40']);
 assert.match(dinner.details.hours,/라스트오더 21:30/);
 assert.match(dinner.details.reservationNote,/현장 방문 · 포장 가능/);
 assert(fuji.meals.includes(dinner.name));
 assert.equal(toDinner.from,fujiStops.at(-4).name);
 assert.deepEqual([fujiLegs.at(-4).from,fujiLegs.at(-4).toUid],['JR 신주쿠역',fujiStops.at(-4).uid]);
 assert.equal(fujiStops.at(-5).planKey,'fujiShinjuku');
 assert.equal(toDinner.toUid,dinner.uid);
 assert.equal(toDinner.fare.icYen,0);
 assert.equal(toDinner.parts[0].mode,'walk');
 assert(G.distance([dinner.lat,dinner.lng],toDinner.parts.at(-1).coords.at(-1))<2);
 assert(toHotel.parts.some(p=>p.mode==='metro'));
 assert(G.distance([dinner.lat,dinner.lng],fromDinner.parts[0].coords[0])<2);
 const ichiran=nikkoStops.at(-2),[toIchiran,fromIchiran]=nikkoLegs.slice(-2);
 assert.equal(ichiran.planKey,'saizeriyaShinjuku');
 assert(nikko.meals.includes(ichiran.name));
 assert.deepEqual([toIchiran.toUid,fromIchiran.fromUid,fromIchiran.toUid],[ichiran.uid,ichiran.uid,nikkoStops.at(-1).uid]);
 assert.equal(toIchiran.fare.icYen+fromIchiran.fare.icYen,4432);
 for(const [stops,legs] of [[fujiStops,fujiLegs],[nikkoStops,nikkoLegs]]){
  assert.deepEqual(C.warnings(stops,legs).filter(w=>['overlap','travel'].includes(w.type)),[]);
 }
});
