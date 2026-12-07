'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../japan-2027/currency-display');
test('currency totals keep won and yen separate, including zeros and ranges',()=>{
 assert.equal(C.total({JPY:1417}),'0원 + 1,417엔');
 assert.equal(C.total({JPY:356,KRW:76590}),'76,590원 + 356엔');
 assert.equal(C.total({KRW:1000,JPY:100},{KRW:1500,JPY:500}),'1,000~1,500원 + 100~500엔');
});
test('travel expenses preserve recorded payment currency while retaining reference conversion',()=>{
 const recorded={id:'saved',currency:'KRW',amount:10000};
 const imported={id:'prepaid',currency:'KRW',amount:20000};
 const estimate={currency:'KRW',amount:4000};
 const result=C.travelExpenses({items:[recorded,imported],estimates:[estimate]},[recorded],{krwPerJpy:8});
 assert.deepEqual(result.items,[recorded,{...imported,currency:'JPY',amount:2500,approximate:true}]);
 assert.deepEqual(result.estimates,[{...estimate,currency:'JPY',amount:500,approximate:true}]);
});
test('yen presentation is consistent and idempotent without changing Japanese place names or won',()=>{for(const [input,expected]of [['3천엔 · 0.5만엔','3천 JP¥ · 0.5만 JP¥'],['2,567엔','2,567 JP¥'],['0~500엔 / 6,000원','0~500 JP¥ / 6,000원'],['¥100 = ₩849.13','JP¥100 = ₩849.13'],['엔 (JPY)','JP¥'],['엔 (¥)','JP¥'],['엔화 예산 · JPY / KRW','JP¥ 예산 · JP¥ / KRW'],['엔 기준','JP¥ 기준'],['1,000円です','1,000 JP¥です'],['신주쿠교엔 · 도부쓰엔마에 · 엔도','신주쿠교엔 · 도부쓰엔마에 · 엔도'],['JP¥','JP¥']]){assert.equal(C.text(input),expected);assert.equal(C.text(C.text(input)),expected);}});
