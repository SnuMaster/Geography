'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../japan-2027/rail-departure-profiles');require('../japan-2027/live-delay');
const {direction,parse,summary,html}=globalThis.LiveDelay,now=Date.parse('2027-01-08T19:00:00+09:00');
const info=(line,extra={})=>({'odpt:railway':'odpt.Railway:'+line,'dct:valid':'2027-01-08T19:05:00+09:00','odpt:trainInformationText':{ja:'現在、１５分以上の遅延はありません。'},...extra});
const train=(line,dir,delay)=>({'odpt:railway':'odpt.Railway:'+line,'odpt:railDirection':'odpt.RailDirection:'+dir,'odpt:delay':delay});
test('the direction follows station codes, including where the Oedo loop closes',()=>{
 for(const [a,b,want] of [['E29','E27','InnerLoop'],['E27','E29','OuterLoop'],['E01','E28','InnerLoop'],['E28','E29','OuterLoop'],['E28','E01','OuterLoop'],['E29','E31','OuterLoop'],['E29','E18','InnerLoop'],['E21','E19','InnerLoop'],['E29','E20','InnerLoop']])assert.equal(direction('Toei.Oedo',a,b),want,a+'>'+b);
 assert.equal(direction('Toei.Shinjuku','S01','S02'),'Eastbound');assert.equal(direction('Toei.Shinjuku','S02','S01'),'Westbound');
});
test('delays are read in seconds and only for the rider direction',()=>{
 const src={at:now,lines:parse([info('Toei.Oedo')],[train('Toei.Oedo','InnerLoop',430),train('Toei.Oedo','OuterLoop',20)])};
 assert.deepEqual([summary('Toei.Oedo','InnerLoop',src,now).text,summary('Toei.Oedo','InnerLoop',src,now).tone],['지금 최대 7분 지연','late']);
 assert.equal(summary('Toei.Oedo','OuterLoop',src,now).text,'지금 정상 운행');
});
test('suspensions beat train delays, and old or missing data never reads as normal',()=>{
 const src={at:now,lines:parse([info('Toei.Asakusa',{'odpt:trainInformationStatus':{ja:'一部見合わせ'},'odpt:trainInformationCause':{ja:'脱線'}})],[train('Toei.Asakusa','Southbound',0)])};
 assert.equal(summary('Toei.Asakusa','',src,now).text,'일부 구간 운행 중단 · 탈선');assert.equal(summary('Toei.Asakusa','',src,now).tone,'stop');
 assert.equal(summary('Toei.Asakusa','',src,now+7*60000).tone,'none');assert.equal(summary('Toei.Oedo','',null,now).tone,'none');assert.equal(summary('Toei.Oedo','',src,now).tone,'none');
 assert.equal(summary('Toei.Oedo','',{at:now,lines:parse([info('Toei.Oedo')],[])},now).text,'지금 운행 중인 열차 없음');
});
test('Toei rides get a live row, every other railway a link to its live map',()=>{
 const r=(lineId,fromCode,toCode,fromJa)=>({rail:true,short:'x',first:{lineId,fromJa,coords:[[35.7,139.7]]},fromCode,toCode});
 const one=html([r('Toei.Oedo','E29','E27')]);assert.match(one,/data-live-line/);assert.doesNotMatch(one,/minitokyo3d/);
 const jr=html([r('JR-East.Yamanote','JY17','JY20','新宿')]);assert.doesNotMatch(jr,/data-live-line/);assert.match(jr,/실시간 지연 보기/);
 assert.equal(html([{rail:false,first:{lineId:'TobuBus.Nikko.YK'}}]),'');
});
test('every non-Toei train on the trip opens the live map at its station',()=>{
 const trip=JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../japan-2027/trip-update.json'),'utf8')),parts=Object.entries(trip.routes.days).filter(([k])=>k.endsWith('-main')).flatMap(([,l])=>l).flatMap(l=>l?.parts||[]).filter(p=>['rail','metro'].includes(p.mode)&&p.lineId&&!p.lineId.startsWith('Toei.'));
 assert.ok(parts.length>30);const loose=[];
 for(const p of parts){const u=globalThis.LiveDelay.mapUrl(p);assert.match(u||'',/^https:\/\/minitokyo3d\.com\//,p.lineId+' '+p.from);if(!u.includes('selection='))loose.push(p.lineId);}
 assert.deepEqual([...new Set(loose)].filter(id=>id!=='Special.Direct'),[]);
});
