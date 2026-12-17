'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),bundle=require('../japan-2027/trip-update.json'),F=require('../japan-2027/fare-core'),complete=require('../scripts/complete-tokyo-fares.cjs');
const legsFor=date=>bundle.routes.days[bundle.data.days.find(day=>day.date===date).n+'-main'];
test('every planned Japanese rail and bus movement has source-backed reference fares',()=>{
 let priced=0,blank=0;
 for(const [key,legs]of Object.entries(bundle.routes.days))for(const l of legs){
  if(l.fare.currency==='KRW'||!l.parts.some(p=>['rail','metro','bus'].includes(p.mode)))continue;
  if(l.fare.displayBlank){blank++;for(const field of ['min','max','icYen','paperTicketYen'])assert.equal(l.fare[field],null);assert.deepEqual(l.fare.breakdown,[]);continue;}
  priced++;assert(Number.isFinite(l.fare.icYen)&&l.fare.icYen>=0,key+' '+l.summary);assert.equal(l.fare.min,l.fare.icYen);assert.equal(l.fare.max,l.fare.icYen);assert(l.fare.sources.length,key);
  assert.equal(l.fare.breakdown.reduce((n,r)=>n+r.icYen,0),l.fare.icYen,key);
 }
 assert(priced>25);assert.equal(blank,0);assert.equal(bundle.data.metadata.unpricedPublicTransport,0);
});
test('independent operators retain separate IC components',()=>{
 const morning=legsFor('01/11').slice(0,2);
 assert.deepEqual(morning.map(l=>l.fare.icYen),[431,0]);
 assert.deepEqual(morning[0].fare.breakdown.map(r=>[r.operator,r.icYen]),[['Toei',178],['JR-East',253]]);
});
test('Spacia X return includes one whole-OD base fare and one express ticket',()=>{
 const nikko=legsFor('01/09'),[l,hotelReturn]=nikko.slice(-2),t=l.fare.breakdown.find(r=>r.operator==='TobuNikko');
 assert.equal(l.fare.icYen+hotelReturn.fare.icYen,4509);assert.equal(t.baseIcYen,1393);assert.equal(t.reservedSurchargeYen,2520);assert.equal(t.icYen,3913);assert.equal(t.travelDate,'2027-01-09');assert.equal(t.season,'normal');assert(t.ticketRequired);assert.match(t.ticketLabel,/스페이시아 X 프리미엄/);
 assert(l.parts.some(p=>/Spacia.?X|스페이시아.?X|スペーシア.?X/i.test(p.serviceName||'')));
 const out=nikko[0],cockpit=out.fare.breakdown.find(r=>r.operator==='TobuNikko');
 assert.equal(out.fare.icYen,4429);assert.equal(cockpit.reservedSurchargeYen,2440);assert.match(cockpit.ticketLabel,/콕핏 라운지/);
});
test('bus fares are separate from the Japanese rail-only subtotal and carry stop-level evidence',()=>{
 for(const [date,prices] of [['01/09',[1250,1250]],['01/12',[570,280,370]]]){
  const buses=legsFor(date).filter(leg=>leg.parts.some(part=>part.mode==='bus'));
  assert.deepEqual(buses.map(leg=>leg.fare.icYen),prices);
  for(const leg of buses){
   assert(leg.fare.breakdown.every(row=>row.mode==='bus'&&row.fromJa&&row.toJa&&row.checkedAt&&row.sources.length));
   assert.equal(F.summarize([leg],{scope:'japan-rail'}).ic,0);
  }
 }
});
test('Yurikamome amounts follow their exact station pairs',()=>{
 const legs=legsFor('01/14');
 const fares=legs.flatMap(leg=>leg.fare.breakdown.filter(row=>row.operator==='Yurikamome'));
 assert.deepEqual(fares.map(({fromJa,toJa,icYen})=>[fromJa,toJa,icYen]),[
  ['豊洲','市場前',189],['市場前','東京国際クルーズターミナル',325],['お台場海浜公園','汐留',325]
 ]);
});
test('applying fare evidence preserves the current airport train and selected flights',()=>{
 const copy=structuredClone(bundle),before=JSON.stringify(copy.routes),r=complete.apply(copy);assert.deepEqual(r.missing,[]);assert.deepEqual(r.updated,[]);assert.equal(JSON.stringify(copy.routes),before);
 assert.match(copy.routes.days['13-main'].find(l=>l.parts.some(p=>p.mode==='flight')).summary,/MM809/);
 assert.match(copy.routes.days['1-main'][0].summary,/TW251/);
});
