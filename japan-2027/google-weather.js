'use strict';
// Google Weather for dates within ten days, plus air quality (4 days) and pollen (5 days). The key stays in this browser; forecasts are kept in memory only and never stored.
(function(root){
 const KEY='routebook-google-weather-key',TILES='routebook-google-tiles-key',USED='routebook-google-weather-used',API='https://weather.googleapis.com/v1/forecast/',AIR='https://airquality.googleapis.com/v1/forecast:lookup',POLLEN='https://pollen.googleapis.com/v1/forecast:lookup',RANGE=9,FRESH=3600000,DAILY_LIMIT=150;
 const read=k=>{try{return localStorage.getItem(k)||'';}catch(_){return '';}},write=(k,v)=>{try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch(_){}};
 const key=()=>read(KEY)||read(TILES),hasKey=()=>!!key(),ownKey=()=>!!read(KEY);
 const num=v=>Number.isFinite(v)?v:null,pad=n=>String(n).padStart(2,'0');
 // Google condition names (including the Japan-only ones) to the planner's weather codes.
 function code(type){
  const t=String(type||'');if(!t||t==='TYPE_UNSPECIFIED')return null;
  if(/THUNDER|LIGHTNING/.test(t))return 95;if(/HAIL/.test(t))return 96;
  const mixed=/^(CLEAR|CLOUDY)_/.test(t);
  if(/SNOW|SLEET/.test(t))return mixed||/SHOWER|CHANCE|SCATTERED/.test(t)?85:/^LIGHT_SNOW$/.test(t)?71:/HEAVY|STORM/.test(t)?75:73;
  if(/RAIN|SHOWER/.test(t))return mixed||/SHOWER|CHANCE|SCATTERED/.test(t)?80:/^LIGHT_RAIN$/.test(t)?61:/HEAVY|STORM/.test(t)?65:63;
  if(/^FOG$/.test(t))return 45;if(t==='CLEAR'||t==='VERY_HOT'||t==='CLEAR_AFTER_FOG_IN_THE_MORNING')return 0;if(t==='MOSTLY_CLEAR')return 1;
  if(t==='CLOUDY'||t==='MOSTLY_CLOUDY'||/^CLOUDY_WITH_FOG/.test(t))return 3;if(t==='PARTLY_CLOUDY'||t==='WINDY'||mixed)return 2;
  return null;
 }
 const gust=w=>{const v=num(w?.gust?.value);return v==null?null:w.gust.unit==='MILES_PER_HOUR'?v*0.44704:v/3.6;};
 const dateOf=d=>d&&d.year?`${d.year}-${pad(d.month||1)}-${pad(d.day||1)}`:'';
 function clock(iso){const t=Date.parse(iso||'');return Number.isFinite(t)?new Date(t+9*3600000).toISOString().slice(11,16):null;}
 function pick(days,hours,date){
  const d=(days||[]).find(x=>dateOf(x.displayDate)===date);if(!d)return null;
  const max=num(d.maxTemperature?.degrees),min=num(d.minTemperature?.degrees),parts=[d.fullDayForecast,d.daytimeForecast,d.nighttimeForecast].filter(Boolean),main=parts[0],c=code(main?.weatherCondition?.type);
  if(max==null||min==null||c==null)return null;
  const top=list=>{const v=list.filter(Number.isFinite);return v.length?Math.max(...v):null;};
  const list=(hours||[]).filter(x=>dateOf(x.displayDateTime)===date).map(x=>({h:x.displayDateTime.hours||0,temp:num(x.temperature?.degrees),feel:num(x.feelsLikeTemperature?.degrees),rain:num(x.precipitation?.probability?.percent),code:code(x.weatherCondition?.type),gust:gust(x.wind),low:null})).filter(x=>x.h>=8&&x.h<=22&&x.temp!=null);
  return {code:c,name:main.weatherCondition.description?.text||null,max,min,rain:top(parts.map(p=>p.precipitation?.probability?.percent)),gust:top(parts.map(p=>gust(p.wind))),sunset:clock(d.sunEvents?.sunsetTime),sunrise:clock(d.sunEvents?.sunriseTime),humidity:num((d.daytimeForecast||main).relativeHumidity),uv:top(parts.map(p=>p.uvIndex)),hours:list,google:true};
 }
 function reason(status,text=''){
  if(/API key not valid|API_KEY_INVALID/i.test(text))return '키가 올바르지 않아요. 다시 복사해서 넣어 주세요.';
  if(/referer|REFERRER/i.test(text))return '이 사이트가 키 허용 목록에 없어요. 웹사이트 제한에 이 주소를 넣어 주세요.';
  if(/SERVICE_DISABLED|has not been used|SERVICE_BLOCKED|are blocked/i.test(text))return 'Weather API가 꺼져 있거나 이 키로 막혀 있어요.';
  if(/billing/i.test(text))return '구글 클라우드 결제 계정이 연결되지 않았어요.';
  if(status===429)return '구글 날씨 사용 한도를 다 썼어요.';
  return '구글 날씨를 불러오지 못했어요 ('+status+').';
 }
 // A small per-device daily cap keeps the key inside the free monthly amount.
 function spend(){const today=new Date().toISOString().slice(0,10),[day,n]=read(USED).split(':');const used=day===today?Number(n)||0:0;if(used>=DAILY_LIMIT)throw Error('오늘 구글 날씨를 많이 써서 내일 다시 불러와요.');write(USED,today+':'+(used+1));}
 async function call(url,params,k,body){
  spend();const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
  try{const r=await fetch(url+'?'+new URLSearchParams({key:k,...params}),{signal:ctl.signal,credentials:'omit',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})}),text=await r.text();if(!r.ok)throw Error(reason(r.status,text));return JSON.parse(text);}finally{clearTimeout(timer);}
 }
 const get=(path,params,k)=>call(API+path+':lookup',{languageCode:'ko',...params},k);
 const at=p=>({'location.latitude':String(p.lat),'location.longitude':String(p.lng)});
 async function load(place,date,left,now=Date.now()){
  const k=key();if(!k)throw Error('구글 날씨 키가 없어요.');
  const days=(await get('days',{...at(place),days:String(left+1),pageSize:'10'},k)).forecastDays;
  // Google gives Japan only 72 hourly steps, so farther dates keep the Open-Meteo hours.
  const until=t=>Math.ceil((Date.parse(date+t)-now)/3600000),need=Math.min(72,Math.max(1,until('T23:00:00+09:00'))),hours=[];let token='';
  for(let i=0;i<4&&until('T08:00:00+09:00')<72;i++){const page=await get('hours',{...at(place),hours:String(need),pageSize:'24',...(token?{pageToken:token}:{})},k);hours.push(...(page.forecastHours||[]));token=page.nextPageToken||'';if(!token)break;}
  const w=pick(days,hours,date);if(!w)throw Error('구글 날씨에 이 날짜가 아직 없어요.');
  // Extras never hide the forecast: a missing or blocked one is just left out.
  const [a,p,n]=await Promise.all([air(place,date,now,k).catch(()=>null),pollen(place,date,left,k).catch(()=>null),left>2?[]:alerts(place,date,k).catch(()=>[])]);
  return {...w,air:a,pollen:p,alerts:n};
 }
 // Universal AQI runs 0-100 and higher is cleaner, so the lowest hour of the outing is the one to show.
 function worstAir(list){let out=null;for(const h of list||[]){const x=(h.indexes||[]).find(i=>i.code==='uaqi');if(x&&Number.isFinite(x.aqi)&&(!out||x.aqi<out.aqi))out={aqi:x.aqi,text:x.category||''};}return out;}
 async function air(place,date,now,k){
  const H=3600000,from=Math.max(Date.parse(date+'T08:00:00+09:00'),Math.ceil(now/H)*H+H),to=Math.min(Date.parse(date+'T22:00:00+09:00'),Math.floor(now/H)*H+95*H);if(from>=to)return null;
  const z=t=>new Date(t).toISOString().slice(0,19)+'Z';
  return worstAir((await call(AIR,{},k,{location:{latitude:place.lat,longitude:place.lng},period:{startTime:z(from),endTime:z(to)},pageSize:24,universalAqi:true,languageCode:'ko'})).hourlyForecasts);
 }
 // Official warnings that overlap the day, strongest first, one line per title.
 function pickAlerts(list,date){
  const from=Date.parse(date+'T00:00:00+09:00'),to=from+86400000,rank=['EXTREME','SEVERE','MODERATE','MINOR'],seen=new Set(),order=a=>{const i=rank.indexOf(a.severity);return i<0?rank.length:i;};
  return (list||[]).filter(a=>a.alertTitle?.text&&!(Date.parse(a.startTime)>=to)&&!(Date.parse(a.expirationTime)<=from)).sort((a,b)=>order(a)-order(b)).filter(a=>!seen.has(a.alertTitle.text)&&seen.add(a.alertTitle.text)).slice(0,4).map(a=>({title:a.alertTitle.text,area:a.areaName||'',source:a.dataSource?.name||'',link:/^https:\/\//.test(a.dataSource?.authorityUri||'')?a.dataSource.authorityUri:''}));
 }
 async function alerts(place,date,k){return pickAlerts((await call('https://weather.googleapis.com/v1/publicAlerts:lookup',{...at(place),languageCode:'ko'},k)).weatherAlerts,date);}
 function pickPollen(days,date){
  const d=(days||[]).find(x=>dateOf(x.date)===date);if(!d)return null;
  const all=[...(d.plantInfo||[]),...(d.pollenTypeInfo||[])];let best=null;
  for(const x of all){const v=num(x.indexInfo?.value);if(v>0&&(!best||v>best.value))best={value:v,name:x.displayName||'',text:x.indexInfo.category||''};}
  if(best)return best;if(all.some(x=>x.indexInfo))return {value:0,name:'',text:'없음'};
  return all.some(x=>x.inSeason===false)?{value:0,name:'',text:'철 아님'}:null;
 }
 async function pollen(place,date,left,k){if(left>4)return null;return pickPollen((await call(POLLEN,{...at(place),days:String(left+1),pageSize:'5',languageCode:'ko',plantsDescription:'false'},k)).dailyInfo,date);}
 async function setKey(value){
  const k=String(value||'').trim();if(!/^[\w-]{20,120}$/.test(k))throw Error('키 모양이 이상해요. 다시 복사해 주세요.');
  await get('days',{'location.latitude':'35.6895','location.longitude':'139.6917',days:'1',pageSize:'1'},k);write(KEY,k);
 }
 const clear=()=>write(KEY,'');
 const core={RANGE,FRESH,DAILY_LIMIT,code,pick,worstAir,pickPollen,pickAlerts,reason,hasKey,load,setKey,clear};
 if(typeof module==='object'&&module.exports){module.exports=core;return;}
 function init(){
  const input=document.getElementById('googleWeatherKey'),save=document.getElementById('googleWeatherSave'),remove=document.getElementById('googleWeatherRemove'),status=document.getElementById('googleWeatherStatus');if(!input)return;
  const render=()=>{remove.hidden=!ownKey();input.placeholder=ownKey()?'저장된 키 사용 중':'API 키 붙여넣기';};
  save.addEventListener('click',async()=>{save.disabled=true;status.textContent='확인 중…';try{await setKey(input.value);input.value='';status.textContent='됐어요. 10일 안쪽 날짜는 구글 날씨로 보여요.';root.DayWeather?.reload();}catch(e){status.textContent=e.message==='Failed to fetch'||e.name==='AbortError'?'인터넷 연결을 확인해 주세요.':e.message;}finally{save.disabled=false;render();}});
  remove.addEventListener('click',()=>{clear();status.textContent='이 기기에서 키를 지웠어요.';render();root.DayWeather?.reload();});
  render();
 }
 root.GoogleWeather=core;init();
})(typeof window==='undefined'?globalThis:window);
