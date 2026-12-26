'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../japan-2027/assistant-core');
const a={name:'우에노역(上野)',area:'도쿄',kind:'station'},b={name:'이리야역(入谷)',area:'도쿄',kind:'station'},leg=(...m)=>({parts:m.map(mode=>({mode}))});
test('Maps directions explicitly use the selected public endpoints and appropriate ground transport',()=>{for(const [modes,mode]of [[['walk'],'walking'],[['taxi'],'driving'],[['walk','rail','transfer'],'transit'],[['bus'],'transit']]){const result=C.googleMapsOptions(a,b,leg(...modes)),url=new URL(result.href);assert.equal(url.pathname,'/maps/dir/');assert.equal(url.searchParams.get('origin'),'上野駅 도쿄');assert.equal(url.searchParams.get('destination'),'入谷駅 도쿄');assert.equal(url.searchParams.get('travelmode'),mode);assert.doesNotMatch(url.href,/my_location|latitude|longitude/);}});
test('Flight and ferry open their named destination map without inventing driving directions',()=>{for(const [mode,label]of [['flight','도착 공항 지도'],['ferry','도착 항구 지도']]){const r=C.googleMapsOptions(a,{name:'나리타공항 제2터미널',area:'나리타'},leg('transfer',mode)),u=new URL(r.href);assert.equal(r.label,label);assert.equal(u.pathname,'/maps/search/');assert.equal(u.searchParams.get('query'),'나리타공항 제2터미널 나리타');assert.equal(u.searchParams.has('origin'),false);assert.equal(u.searchParams.has('travelmode'),false);}});
test('Private home, missing endpoints and unknown modes never leak private origins or default to driving',()=>{const home={name:'PRIVATE HOME',kind:'home',lat:35.1,lng:128.1};assert.equal(C.googleMapsOptions(a,home,leg('walk')),null);for(const from of [home,undefined]){const u=new URL(C.googleMapsOptions(from,b,leg('taxi')).href);assert.equal(u.pathname,'/maps/search/');assert.doesNotMatch(u.href,/PRIVATE|35.1|128.1/);}assert.equal(new URL(C.googleMapsOptions(a,b,leg('unknown')).href).pathname,'/maps/search/');assert.equal(C.googleMapsOptions(a,null,leg('walk')),null);});

test('Known flight and port coordinates open the public destination map, avoiding ambiguous bus stop search results',()=>{const r=C.googleMapsOptions(a,{name:'나리타공항 제2터미널',kind:'airport',lat:35.7732,lng:140.3879},leg('flight')),u=new URL(r.href);assert.equal(u.pathname,'/maps/@');assert.equal(u.searchParams.get('map_action'),'map');assert.equal(u.searchParams.get('center'),'35.7732,140.3879');assert.equal(u.searchParams.has('travelmode'),false);});

test('Hotel directions use the property name and address even when a restaurant shares its map pin',()=>{
 const {data}=require('../japan-2027/trip-update.json'),P=require('../japan-2027/personal-trip');
 const hotels=data.days.flatMap(day=>day.variants.flatMap(variant=>variant.stops.filter(stop=>stop.kind==='hotel'&&stop.jp?.includes('西新宿五丁目駅前タワー'))));
 assert.ok(hotels.length>0);
 const query='アパホテル＆リゾート〈西新宿五丁目駅前タワー〉 東京都渋谷区本町3-14-1 日本';
 for(const hotel of hotels)assert.equal(P.directionsPoint(hotel),query);
 const hotel=hotels[0];
 assert.equal(new URL(C.googleMapsOptions(hotel,b,leg('rail')).href).searchParams.get('origin'),query);
 assert.equal(new URL(C.googleMapsOptions(a,hotel,leg('walk')).href).searchParams.get('destination'),query);
 assert.equal(P.directionsPoint({...hotel,privateLocation:true}),null);
 assert.equal(P.directionsPoint({...hotel,googleMapsNamed:false}),'35.689526,139.683548');
});
