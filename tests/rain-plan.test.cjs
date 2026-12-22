'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),trip=require('../japan-2027/trip-update.json');
const plans=trip.data.days.filter(d=>d.rainPlan);
test('outdoor days carry a rainy-day swap that leaves bookings alone',()=>{
 assert.deepEqual(plans.map(d=>d.date),['01/09','01/10','01/11','01/12','01/13','01/14','01/16','01/17']);
 for(const d of plans){
  assert(d.rainPlan.when&&d.rainPlan.items.length&&d.rainPlan.checkedAt);
  const booked=d.variants[0].stops.filter(s=>(s.diningBooking||s.visitBooking)&&s.planKey!=='streetKartAkiba2').map(s=>s.name);
  for(const x of d.rainPlan.items){assert(x.skip&&x.go&&x.text);assert(!booked.some(n=>x.skip.includes(n)),d.date);for(const u of [x.url,x.map])if(u)assert.match(u,/^https:/);}
 }
});
test('booking numbers stay out of the public files',()=>{
 for(const f of ['trip-update.json','reservation-plan.js','reservations.js'])assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../japan-2027',f),'utf8'),/2612218618224|\bSEC\d{6}\b|예약번호\s*[(:]?\s*[A-Z0-9]{8,}/,f);
});
