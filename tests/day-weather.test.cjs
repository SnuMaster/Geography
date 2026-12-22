'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),W=require('../japan-2027/day-weather'),trip=require('../japan-2027/trip-update.json');
const day=date=>trip.data.days.find(d=>d.date===date);
const hours=(date,over={})=>{const time=[...Array(24)].map((_,h)=>date+'T'+String(h).padStart(2,'0')+':00'),fill=v=>time.map((_,h)=>typeof v==='function'?v(h):v);return {time,temperature_2m:fill(5),precipitation_probability:fill(over.rain??0),weather_code:fill(over.code??1),wind_gusts_10m:fill(over.gust??4),cloud_cover_low:fill(over.low??0)};};
const raw=(date,over)=>({daily:{time:[date],weather_code:[1],temperature_2m_max:[9.4],temperature_2m_min:[2],precipitation_probability_max:[10],wind_gusts_10m_max:[8],sunset:[date+'T16:52']},hourly:hours(date,over)});
const tips=(date,over)=>W.tips(day(date),W.pick(raw(W.iso(day(date)),over),W.iso(day(date)))).map(t=>t.text).join('\n');
test('every trip day names the public place whose forecast is shown',()=>{for(const d of trip.data.days){assert.ok(d.weather?.label,d.date);assert.ok(d.variants[0].stops.some(s=>s.lat===d.weather.lat&&s.lng===d.weather.lng),d.date+' matches a stop');}});
test('dates outside the forecast range say when the forecast opens instead of guessing',()=>{
 const now=Date.parse('2026-12-22T02:00:00Z');assert.equal(W.message(day('01/08'),now),'예보는 12/24부터 나와요.');assert.equal(W.message(day('01/16'),now),'예보는 1/1부터 나와요.');
 assert.equal(W.message(day('01/08'),Date.parse('2026-12-24T02:00:00Z')),null);assert.equal(W.message(day('01/08'),Date.parse('2027-01-09T02:00:00Z')),'지난 날짜예요.');
});
test('a forecast without the trip date or with missing values is not shown',()=>{assert.equal(W.pick(raw('2027-01-07'),'2027-01-08'),null);const r=raw('2027-01-08');r.daily.temperature_2m_max=[null];assert.equal(W.pick(r,'2027-01-08'),null);assert.equal(W.pick(undefined,'2027-01-08'),null);});
test('advice follows the booked activity of the day',()=>{
 assert.match(tips('01/16',{gust:15}),/^17:15 배 시간/m);assert.match(tips('01/16',{gust:15}),/안 뜰 수 있으니/);assert.match(tips('01/16',{gust:4}),/센 편은 아님/);
 assert.match(tips('01/14',{rain:80}),/카트 시간 비 확률 80%/);assert.doesNotMatch(tips('01/14',{rain:10}),/카트/);
 assert.match(tips('01/12',{low:90}),/가려질 가능성 높음/);assert.match(tips('01/12',{low:5}),/보일 가능성 높음/);assert.match(tips('01/09',{code:73}),/닛코 눈 예보/);
 assert.equal(W.ranges([9,10,11,15]),'9~12시, 15~16시');
});
