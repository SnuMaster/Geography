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
test('Toei rides get a live row, other railways one link per official page, the map a tag on Toei lines only',()=>{
 globalThis.TransitCard={statusUrl:p=>/^JR-East/.test(p.lineId)?'https://traininfo.jreast.co.jp/x':null};
 const r=(lineId,fromCode,toCode,short)=>({rail:true,short,first:{lineId},fromCode,toCode,group:[{coords:[[35.69,139.68],[35.69,139.70]]}]});
 const rides=[r('Toei.Oedo','E29','E27','오에도선'),r('JR-East.Yamanote','JY17','JY20','야마노테선'),r('JR-East.ChuoRapid','JC05','JC01','주오선')],out=html(rides);
 assert.equal((out.match(/data-live-line/g)||[]).length,1);assert.equal((out.match(/공식 운행정보/g)||[]).length,1);assert.match(out,/야마노테선 · 주오선/);assert.doesNotMatch(out,/minitokyo3d/);
 const tags=globalThis.LiveDelay.mapTags(rides);assert.equal(tags.length,1);assert.ok(Math.abs(tags[0].at[1]-139.686)<1e-6);assert.match(tags[0].html,/data-live-map="Toei\.Oedo"/);
 assert.equal(html([{rail:false,first:{lineId:'TobuBus.Nikko.YK'}}]),'');
});
test('the trip-day screen shows live status and the map follows today',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../japan-2027/trip-now.js'),'utf8');
 assert.match(src,/LiveDelay\?\.html\(TransitCard\.model\(s\.leg\)\.rides\)/);assert.match(src,/function showToday\(\)/);assert.match(src,/window\.TripNow=\{render,isToday/);
});
