'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),b=require('../japan-2027/trip-update.json'),G=require('../japan-2027/location-core'),C=require('../japan-2027/command-core');

test('Kawaguchiko and Nikko both stop for dinner in Shinjuku before returning to the hotel',()=>{
 const [fuji,nikko]=['01/12','01/09'].map(date=>b.data.days.find(d=>d.date===date));
 const fujiStops=fuji.variants[0].stops,nikkoStops=nikko.variants[0].stops;
 const dinner=fujiStops.at(-5),fujiLegs=b.routes.days[fuji.n+'-main'],nikkoLegs=b.routes.days[nikko.n+'-main'];
 const [toDinner,fromDinner,toGu,toHeaven,toHotel]=fujiLegs.slice(-5);
 assert.equal(fujiStops.at(-2).planKey,'heavenTokyo');
 assert.deepEqual([fromDinner.fromUid,fromDinner.toUid,toGu.toUid,toHeaven.toUid,toHotel.fromUid],[dinner.uid,fujiStops.at(-4).uid,fujiStops.at(-3).uid,fujiStops.at(-2).uid,fujiStops.at(-2).uid]);
 assert.equal(dinner.planKey,'tonchinkan');
 assert.equal(dinner.time,'20:05~20:50');
 assert.match(dinner.details.hours,/17:00~21:30/);
 assert.match(dinner.details.reservationNote,/예약 없이 방문/);
 assert(fuji.meals.includes(dinner.name));
 assert.equal(toDinner.from,'JR 신주쿠역');
 assert.equal(fujiStops.at(-3).planKey,'guShinjuku');assert.equal(fujiStops.at(-4).planKey,'shinjukuOgadoBridge');assert.equal(fujiStops.at(-6).planKey,'fujiShinjuku');
 assert.equal(toDinner.toUid,dinner.uid);
 assert.equal(toDinner.fare.icYen,0);
 assert.equal(toDinner.parts[0].mode,'walk');
 assert(G.distance([dinner.lat,dinner.lng],toDinner.parts.at(-1).coords.at(-1))<2);
 assert(toHotel.parts.some(p=>p.mode==='metro'));
 assert(G.distance([dinner.lat,dinner.lng],fromDinner.parts[0].coords[0])<2);
 const ichiran=nikkoStops.at(-3),[toIchiran,fromIchiran,nikkoHotel]=nikkoLegs.slice(-3);
 assert.equal(nikkoStops.at(-2).planKey,'misterDonutShinjuku');
 assert.equal(ichiran.planKey,'negishiShinjuku');
 assert(nikko.meals.includes(ichiran.name));
 assert.deepEqual([toIchiran.toUid,fromIchiran.fromUid,fromIchiran.toUid,nikkoHotel.toUid],[ichiran.uid,ichiran.uid,nikkoStops.at(-2).uid,nikkoStops.at(-1).uid]);
 assert.equal(toIchiran.fare.icYen+fromIchiran.fare.icYen+nikkoHotel.fare.icYen,4432);
 for(const [stops,legs] of [[fujiStops,fujiLegs],[nikkoStops,nikkoLegs]]){
  assert.deepEqual(C.warnings(stops,legs).filter(w=>['overlap','travel'].includes(w.type)),[]);
 }
});
