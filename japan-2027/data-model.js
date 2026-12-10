'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TripData=api;})(globalThis,function(){
 function merge(base,tokyo,west){
  base=JSON.parse(JSON.stringify(base));
  if(tokyo){const a=base.days[0],old=a.variants[0],prefix=old.stops.slice(0,8).map((s,i)=>({...s,uid:`d1-main-${i}`,id:`d1-main-${i}`}));
   for(const patch of tokyo.arrival.prefixDetails){Object.assign(prefix[patch.index],patch);delete prefix[patch.index].index;}
   const v={...old,...tokyo.arrival.variant,stops:[...prefix,...tokyo.arrival.variant.stops]};v.schedule=v.stops.map(s=>[s.time,s.name,s.description]);
   Object.assign(a,tokyo.arrival.day,{variants:[v],schedule:v.schedule,rows:v.schedule});base.days.splice(1,10,...tokyo.days);Object.assign(base.food,tokyo.food);
  }
  if(west){const by=new Map(west.days.map(d=>[d.n,d]));base.days=base.days.map(d=>by.get(d.n)||d);Object.assign(base.food,west.food);}
  return base;
 }
 function minutes(t){const m=/^(\d{1,2}):(\d{2})$/.exec(t||'');return m&&Number(m[1])<24&&Number(m[2])<60?Number(m[1])*60+Number(m[2]):null;}
 function clock(value){return minutes(value)!==null?String(value).padStart(5,'0'):null;}
 function interval(s){
  // The displayed source label wins over stale legacy fields when loading data.
  const times=(s.time||'').match(/\d{1,2}:\d{2}/g)||[],unknownEnd=times.length===1&&/공연\s*종료|종료\s*시각\s*미확정/.test(s.time||'');
  const start=times.length?clock(times[0]):clock(s.start),end=unknownEnd?null:times.length>1?clock(times[1]):times.length?start:clock(s.end)||start;
  return {start,end,unknownEnd};
 }
 function formatTime(value){return Number.isInteger(value)&&value>=0&&value<1440?`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`:null;}
 function setTime(s,start,end){s.start=clock(start);s.end=clock(end);s.time=s.start+(s.end&&s.end!==s.start?'~'+s.end:s.end?'':'~종료 시각 미확정');return s;}

 function date(n,offset=0){return `2027-01-${String(n+7+offset).padStart(2,'0')}`;}
 function geometry(part){
  const src=part.geometrySource||'';
  if(part.mode==='bus'&&part.geometryAccuracy==='stop-verified-reference')return {kind:'map-reference',label:'공식 정류장 경유 · 도로 복원 참고'};
  if(part.mode==='bus'&&part.geometryAccuracy==='route-relation-reference')return {kind:'map-reference',label:'방향별 버스 노선 지도 복원 · 실시간 아님'};
  if(part.mode==='bus'&&part.geometryAccuracy==='route-reference-repaired')return {kind:'map-reference',label:'버스 노선 지도 + 일부 도로 연결 참고'};
  if(part.mode==='flight'){const recorded=part.flightTrack?.status==='recorded-reference',screen=part.flightTrack?.status==='screen-reference';return {kind:recorded?'recorded-reference':screen?'map-reference':'schematic',label:recorded?'기록 기반 참고 항로 · 여행 당일 실제 항적 아님':screen?'지도 복원 참고 항로 · 원본 GPS 항적 아님':'개략 항로 · 실제 항적 아님'};}
  if(part.mode==='ferry')return part.geometryAccuracy==='schematic'?{kind:'schematic',label:'항만 연결 개략선 · 실제 항적 아님'}:{kind:'recorded-reference',label:'조사 지도 해상 참고선 · 실제 항적 아님'};
  if(/개략|직선|대표 연결|추정|미확인/.test(src)||!src)return {kind:'schematic',label:'개략선 · 실제 경로 미확인'};
  if(/OSRM|도로|보행|N02|선형|Mini Tokyo|OpenStreetMap|고속선/i.test(src))return {kind:'map-reference',label:'지도 복원 참고 경로'};
  return {kind:'map-reference',label:'지도 복원 참고 경로 · 출입구 확인 필요'};
 }
 // Older itineraries store these through rides under the line they start on.
 const throughStationLines={
  'Odakyu.Enoshima':{ja:/^新宿駅?$/,ko:/^신주쿠\s*역?$/,lineId:'Odakyu.Odawara'},
  'JR-East.ShonanShinjuku':{ja:/^鎌倉駅?$/,ko:/^가마쿠라\s*역?$/,lineId:'JR-East.Yokosuka'}
 };
 function restoreStationLines(part){
  const station=throughStationLines[part.lineId];if(!station)return;
  for(const side of ['from','to']){
   const ja=part[side+'Ja'];
   if(!part[side+'StationLineId']&&(ja?station.ja.test(ja):station.ko.test(part[side]||'')))part[side+'StationLineId']=station.lineId;
  }
 }
 function prepare(data,routes){
  for(const d of data.days)for(const v of d.variants){
   v.stops.forEach((s,i)=>{const t=interval(s);s.start=t.start;s.end=t.end;if(!s.time&&t.start)setTime(s,t.start,t.end);s.uid=s.uid||s.id||`d${d.n}-${v.id}-${i}`;s.mapQuery=s.kind==='home'?'':`${s.lat},${s.lng}`;});
   const legs=routes.days?.[`${d.n}-${v.id}`]||[];
   legs.forEach((l,i)=>{
    if(!l)return;
    const from=v.stops[i]||{},to=v.stops[i+1]||{};
    const depart=interval(from),arrival=interval(to);
    const fromDate=date(d.n,from.dayOffset||0),toDate=date(d.n,to.dayOffset||0);
    const relative=to.timeConfidence==='relative';
    const departure=l.departureLocal||(relative||depart.unknownEnd?null:depart.end&&fromDate+'T'+depart.end);
    l.dayNumber=d.n;l.variant=v.id;l.legIndex=i+1;l.legId='d'+d.n+'-'+v.id+'-leg-'+(i+1);
    l.serviceDate=departure?.slice(0,10)||fromDate;l.departureBasis=relative&&!departure?to.time:'일정 예정 시각';
    l.departureTimeKnown=!!departure;
    l.departureAt=departure?Date.parse(departure+':00+09:00'):null;
    l.arrivalAt=arrival.start?Date.parse(toDate+'T'+arrival.start+':00+09:00'):null;
    for(const p of l.parts||[]){restoreStationLines(p);p.geometry=geometry(p);}
   });
   v.schedule=v.stops.map(s=>[s.time,s.name,s.description]);
  }
  return {data,routes};
 }
 function publicAirportTransfers(data,routes){
  if(data?.metadata?.id!=='tokyo-20270108-19')return false;
  const out=data.days.find(d=>d.n===1),back=data.days.find(d=>d.n===12);
  const outStops=out?.variants.find(v=>v.id==='main')?.stops,outLegs=routes?.days?.['1-main'];
  const backStops=back?.variants.find(v=>v.id==='main')?.stops,backLegs=routes?.days?.['12-main'];
  const changed=[];
  const airport=outStops?.[1];
  if(airport?.name==='대구국제공항'&&['departure','home'].includes(outStops[0]?.kind)&&outLegs?.[0]?.parts.some(p=>p.mode==='taxi')){
   outStops.shift();outLegs.shift();
   delete airport.modeFromPrevious;delete airport.transportFromPrevious;
   out.note='08:20 대구공항 도착 목표 · 11:10 대구발 TW251';
   out.travelBookings=(out.travelBookings||[]).flatMap(b=>b.leg===1?[]:[Number.isInteger(b.leg)?{...b,leg:b.leg-1}:b]);
   changed.push(out);
  }
  if(backStops?.at(-2)?.name==='동대구역 택시 승강장'&&['arrival','home'].includes(backStops.at(-1)?.kind)&&backLegs?.at(-1)?.parts.some(p=>p.mode==='taxi')){
   backStops.pop();backLegs.pop();changed.push(back);
  }
  if(!changed.length)return false;
  prepare({...data,days:changed},routes);
  for(const day of changed)day.schedule=day.rows=day.variants.find(v=>v.id==='main').schedule;
  return true;
 }
 function counts(data,routes){return {days:data.days.length,variants:data.days.reduce((n,d)=>n+d.variants.length,0),stops:data.days.flatMap(d=>d.variants).reduce((n,v)=>n+v.stops.length,0),legs:Object.values(routes.days).reduce((n,ls)=>n+ls.length,0),railParts:Object.values(routes.days).flat().filter(Boolean).flatMap(l=>l.parts).filter(p=>['rail','metro'].includes(p.mode)).length};}
 return {merge,prepare,interval,minutes,formatTime,setTime,date,geometry,counts,publicAirportTransfers};
});
