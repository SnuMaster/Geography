'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),G=require('../japan-2027/google-weather');
const part=(type,over={})=>({weatherCondition:{type,description:{text:'눈'}},precipitation:{probability:{percent:40}},wind:{gust:{value:36,unit:'KILOMETERS_PER_HOUR'}},...over});
const day={displayDate:{year:2027,month:1,day:9},fullDayForecast:part('SNOW'),maxTemperature:{degrees:-3.9},minTemperature:{degrees:-8},sunEvents:{sunsetTime:'2027-01-09T07:43:00Z'}};
const hour=h=>({displayDateTime:{year:2027,month:1,day:9,...(h?{hours:h}:{})},weatherCondition:{type:'LIGHT_SNOW'},temperature:{degrees:-5},precipitation:{probability:{percent:30}},wind:{gust:{value:54}}});
test('a Japan full-day forecast becomes the planner card data',()=>{
 const w=G.pick([day],[0,7,8,14,22,23].map(hour),'2027-01-09');
 assert.equal(w.name,'눈');assert.equal(w.code,73);assert.equal(w.max,-3.9);assert.equal(w.rain,40);assert.equal(w.gust,10);assert.equal(w.sunset,'16:43');assert.deepEqual(w.hours.map(x=>x.h),[8,14,22]);assert.equal(w.hours[0].gust,15);assert.equal(w.hours[0].code,71);
 assert.equal(G.pick([day],[],'2027-01-10'),null);assert.equal(G.pick([{...day,maxTemperature:{}}],[],'2027-01-09'),null);
});
test('Japan-only condition names map to an icon that keeps rain and snow visible',()=>{
 for(const [t,c] of Object.entries({CLEAR:0,PARTLY_CLOUDY:2,CLOUDY:3,CLEAR_WITH_PERIODIC_CLOUDS_LATER:2,CLOUDY_BUT_CLEAR_LATER:2,CLEAR_WITH_BRIEF_SNOW:85,CLOUDY_WITH_RAIN_LATER:80,RAIN_LATER_BECOMING_CLEAR:63,SLEET:73,HEAVY_SNOW:75,CLOUDY_WITH_BRIEF_THUNDERSTORM:95,FOG:45}))assert.equal(G.code(t),c,t);
 assert.equal(G.code('TYPE_UNSPECIFIED'),null);
});
test('a rejected weather key gets a plain reason and is not saved',async()=>{
 const store=new Map();global.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const calls=[];global.fetch=async u=>{calls.push(new URL(u));return {ok:false,status:403,text:async()=>'{"error":{"details":[{"reason":"SERVICE_DISABLED"}]}}'};};
 await assert.rejects(G.setKey('x'.repeat(39)),/Weather API가 꺼져/);assert.equal(G.hasKey(),false);await assert.rejects(G.setKey('짧음'),/모양/);assert.equal(calls.length,1);assert.equal(calls[0].searchParams.get('languageCode'),'ko');
 store.set('routebook-google-weather-key','x'.repeat(39));let page=0;global.fetch=async u=>{const hours=u.includes('/hours:');return {ok:true,status:200,text:async()=>JSON.stringify(hours?{forecastHours:page++?[hour(14)]:[hour(8)],nextPageToken:page<2?'t':undefined}:{forecastDays:[day]})};};
 const w=await G.load({lat:36.7,lng:139.5},'2027-01-09',1,Date.parse('2027-01-08T12:00:00+09:00'));assert.deepEqual(w.hours.map(x=>x.h),[8,14]);
 store.set('routebook-google-weather-used',new Date().toISOString().slice(0,10)+':'+G.DAILY_LIMIT);await assert.rejects(G.load({lat:1,lng:1},'2027-01-09',1),/많이 써서/);
});

test('air quality shows the worst hour and pollen the strongest plant',()=>{
 assert.deepEqual(G.worstAir([{indexes:[{code:'uaqi',aqi:80,category:'좋음'}]},{indexes:[{code:'uaqi',aqi:55,category:'보통'}]}]),{aqi:55,text:'보통'});assert.equal(G.worstAir([]),null);
 const date={year:2027,month:1,day:9};
 assert.deepEqual(G.pickPollen([{date,plantInfo:[{displayName:'삼나무',indexInfo:{value:2,category:'낮음'}}],pollenTypeInfo:[{displayName:'나무',indexInfo:{value:1,category:'매우 낮음'}}]}],'2027-01-09'),{value:2,name:'삼나무',text:'낮음'});
 assert.equal(G.pickPollen([{date,pollenTypeInfo:[{code:'TREE',inSeason:false}]}],'2027-01-09').text,'철 아님');assert.equal(G.pickPollen([{date,pollenTypeInfo:[{code:'TREE'}]}],'2027-01-09'),null);
});
test('a blocked extra leaves the forecast in place and far dates skip the extras',async()=>{
 const store=new Map([['routebook-google-weather-key','x'.repeat(39)]]);global.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const seen=[];global.fetch=async(u,o)=>{seen.push([u,o]);if(/airquality|pollen/.test(u))return {ok:false,status:403,text:async()=>'{}'};return {ok:true,status:200,text:async()=>JSON.stringify(u.includes('/hours:')?{forecastHours:[hour(8)]}:{forecastDays:[day]})};};
 const w=await G.load({lat:36.7,lng:139.5},'2027-01-09',1,Date.parse('2027-01-08T12:00:00+09:00'));assert.equal(w.code,73);assert.equal(w.air,null);assert.equal(w.pollen,null);
 const body=JSON.parse(seen.find(x=>x[0].includes('airquality'))[1].body);assert.deepEqual(body.period,{startTime:'2027-01-08T23:00:00Z',endTime:'2027-01-09T13:00:00Z'});
 seen.length=0;await G.load({lat:36.7,lng:139.5},'2027-01-09',8,Date.parse('2027-01-01T12:00:00+09:00'));assert.equal(seen.some(x=>/airquality|pollen/.test(x[0])),false);
});

test('Japan gaps are filled from Open-Meteo and named, Google feels-like wins when it covers the day',()=>{
 const D=require('../japan-2027/day-weather'),base={gust:12,feelMin:-11,feelMax:-9,hours:[8,10,20].map(h=>({h,temp:1,rain:5,code:3,gust:9,low:40}))};
 const far=D.merge({gust:null,hours:[]},base);assert.deepEqual(far.hours.map(x=>x.h),[8,10,20]);assert.equal(far.gust,12);assert.equal(far.feelMin,-11);assert.deepEqual(far.filled.sort(),['돌풍','시간별 예보','체감온도'].sort());
 const near=D.merge({gust:null,hours:[...Array(15)].map((_,i)=>({h:8+i,temp:0,feel:-7+i/10,gust:null}))},base);assert.equal(near.feelMin,-7);assert.equal(near.hours[0].gust,9);assert.equal(near.hours[0].low,40);assert.deepEqual(near.filled,['돌풍']);
 assert.equal(D.merge({gust:null,hours:[]},null).hours.length,0);
});
test('warnings are limited to the day and farther dates skip the hourly call',async()=>{
 const a=(t,sev,s,e)=>({alertTitle:{text:t},severity:sev,startTime:s,expirationTime:e,dataSource:{name:'기상청',authorityUri:'javascript:x'}});
 const r=G.pickAlerts([a('강풍주의보','MODERATE','2027-01-08T20:00:00Z','2027-01-09T12:00:00Z'),a('대설경보','SEVERE','2027-01-08T20:00:00Z','2027-01-09T12:00:00Z'),a('지난 특보','EXTREME','2027-01-07T00:00:00Z','2027-01-08T10:00:00Z')],'2027-01-09');
 assert.deepEqual(r.map(x=>x.title),['대설경보','강풍주의보']);assert.equal(r[0].link,'');
 const store=new Map([['routebook-google-weather-key','x'.repeat(39)]]);global.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const seen=[];global.fetch=async u=>{seen.push(u);return {ok:true,status:200,text:async()=>JSON.stringify({forecastDays:[day]})};};await G.load({lat:1,lng:1},'2027-01-09',8,Date.parse('2027-01-01T12:00:00+09:00'));assert.equal(seen.length,1);
});
