'use strict';
// Forecast card for the selected day. Only public place coordinates are sent; dates outside the forecast range are never estimated.
(function(root){
 const KEY='routebook-day-weather-v1',RANGE=15,STALE=3*3600000,DAY=86400000;
 const HOURLY=['temperature_2m','precipitation_probability','weather_code','wind_gusts_10m','cloud_cover_low'];
 const DAILY=['weather_code','temperature_2m_max','temperature_2m_min','precipitation_probability_max','wind_gusts_10m_max','sunset','apparent_temperature_max','apparent_temperature_min'];
 const iso=day=>'2027-'+day.date.replace('/','-'),today=now=>new Date(now+9*3600000).toISOString().slice(0,10);
 const daysUntil=(date,now)=>Math.round((Date.parse(date)-Date.parse(today(now)))/DAY);
 function sky(code){
  if(code===0)return ['☀️','맑음'];if(code===1)return ['🌤️','대체로 맑음'];if(code===2)return ['⛅','구름 조금'];if(code===3)return ['☁️','흐림'];
  if([45,48].includes(code))return ['🌫️','안개'];if(code>=51&&code<=57)return ['🌦️','이슬비'];if(code>=61&&code<=67)return ['🌧️','비'];
  if(code>=71&&code<=77)return ['🌨️','눈'];if(code>=80&&code<=82)return ['🌦️','소나기'];if([85,86].includes(code))return ['🌨️','소낙눈'];if(code>=95)return ['⛈️','뇌우'];
  return ['·','확인 필요'];
 }
 function url(days){
  const q=new URLSearchParams({latitude:days.map(d=>d.weather.lat).join(','),longitude:days.map(d=>d.weather.lng).join(','),daily:DAILY.join(','),hourly:HOURLY.join(','),wind_speed_unit:'ms',timezone:'Asia/Tokyo',forecast_days:'16'});
  return 'https://api.open-meteo.com/v1/forecast?'+q;
 }
 // Keep the trip date only, 08:00-22:00.
 function pick(raw,date){
  const i=raw?.daily?.time?.indexOf(date);if(!(i>=0)||!Number.isFinite(raw.daily.temperature_2m_max?.[i])||!Number.isFinite(raw.daily.temperature_2m_min?.[i])||!Number.isFinite(raw.daily.weather_code?.[i]))return null;
  const hours=[];(raw.hourly?.time||[]).forEach((t,n)=>{const h=Number(t.slice(11,13));if(t.startsWith(date)&&h>=8&&h<=22&&Number.isFinite(raw.hourly.temperature_2m?.[n]))hours.push({h,temp:raw.hourly.temperature_2m[n],rain:raw.hourly.precipitation_probability?.[n]??null,code:raw.hourly.weather_code?.[n]??null,gust:raw.hourly.wind_gusts_10m?.[n]??null,low:raw.hourly.cloud_cover_low?.[n]??null});});
  return {code:raw.daily.weather_code[i],max:raw.daily.temperature_2m_max[i],min:raw.daily.temperature_2m_min[i],rain:raw.daily.precipitation_probability_max?.[i]??null,gust:raw.daily.wind_gusts_10m_max?.[i]??null,sunset:raw.daily.sunset?.[i]?.slice(11,16)||null,feelMax:raw.daily.apparent_temperature_max?.[i]??null,feelMin:raw.daily.apparent_temperature_min?.[i]??null,hours};
 }
 const between=(w,from,to)=>w.hours.filter(x=>x.h>=from&&x.h<=to),top=(list,key)=>Math.max(...list.map(x=>x[key]).filter(Number.isFinite));
 function tips(day,w){
  const out=[],stops=day.variants[0].stops,at=key=>stops.find(s=>s.planKey===key),hour=s=>Number(s.start.slice(0,2));
  const wet=w.hours.filter(x=>x.rain>=50).map(x=>x.h);
  if(wet.length)out.push({text:`비·눈 확률 50% 이상: ${ranges(wet)} · 우산 챙기기${day.rainPlan?', 바꿀 곳은 아래 \'비 올 때\'':''}`});
  if(w.min<=0)out.push({text:'아침 영하 · 빙판 조심, 장갑·핫팩'});
  const boat=stops.find(s=>s.kind==='port'&&s.start&&s.end);
  if(boat){const g=top(between(w,hour(boat),hour(boat)+1),'gust');if(Number.isFinite(g))out.push({text:g>=10?`${boat.end} 배 시간 돌풍 ${Math.round(g)}m/s · 안 뜰 수 있으니 운항부터 확인`:`${boat.end} 배 시간 돌풍 ${Math.round(g)}m/s · 센 편은 아님`,link:'https://yokohama-cruising.jp/operation/',label:'운항 확인'});}
  const kart=at('streetKartAkiba2');
  if(kart){const r=top(between(w,10,12),'rain');if(r>=50)out.push({text:`카트 시간 비 확률 ${r}% · 날씨 취소면 무료 변경이나 전액 환불, Klook 알림 확인`});}
  const fuji=at('oishi');
  if(fuji){const list=between(w,hour(fuji),hour(fuji)+1).map(x=>x.low).filter(Number.isFinite);if(list.length){const c=Math.round(list.reduce((a,b)=>a+b,0)/list.length);out.push({text:`오이시공원 시간 낮은 구름 ${c}% · 후지산이 ${c<=30?'보일 가능성 높음':c<=70?'가려질 수도 있음':'가려질 가능성 높음'}`});}}
  if(at('kegon')&&w.hours.some(x=>x.code>=71&&x.code<=77||x.code===85||x.code===86))out.push({text:'닛코 눈 예보 · 이로하자카 버스 지연 확인, 방수 신발'});
  return out;
 }
 function ranges(hours){const out=[];for(const h of hours){const last=out.at(-1);if(last&&last[1]===h-1)last[1]=h;else out.push([h,h]);}return out.map(([a,b])=>`${a}~${b+1}시`).join(', ');}
 function message(day,now){const left=daysUntil(iso(day),now);if(left<0)return '지난 날짜예요.';if(left>RANGE){const open=new Date(Date.parse(iso(day))-RANGE*DAY);return `예보는 ${open.getUTCMonth()+1}/${open.getUTCDate()}부터 나와요.`;}return null;}
 // Google leaves out gusts, low cloud and later hours in Japan; Open-Meteo fills exactly those and is credited.
 function merge(g,base){
  const near=new Map((g.hours||[]).map(x=>[x.h,x])),far=new Map((base?.hours||[]).map(x=>[x.h,x])),hs=[...new Set([...near.keys(),...far.keys()])].sort((a,b)=>a-b),filled=new Set();
  const hours=hs.map(h=>{const a=near.get(h),b=far.get(h);if(!a){filled.add('시간별 예보');return b;}const gust=a.gust??b?.gust??null;return {...a,gust,low:b?.low??null};});
  const gust=g.gust??base?.gust??null;if(g.gust==null&&gust!=null)filled.add('돌풍');
  const feels=[...near.values()].map(x=>x.feel).filter(Number.isFinite),full=feels.length>=8;let feelMin=null,feelMax=null;
  if(full){feelMin=Math.min(...feels);feelMax=Math.max(...feels);}else if(Number.isFinite(base?.feelMin)&&Number.isFinite(base?.feelMax)){feelMin=base.feelMin;feelMax=base.feelMax;filled.add('체감온도');}
  return {...g,hours,gust,feelMin,feelMax,filled:[...filled]};
 }
 // Only values that really arrived are listed.
 function extras(w){return [Number.isFinite(w.feelMin)&&Number.isFinite(w.feelMax)?`체감 ${Math.round(w.feelMin)}° / ${Math.round(w.feelMax)}°`:null,w.air?(/공기/.test(w.air.text)?w.air.text:`공기질 ${w.air.text||w.air.aqi+'점'}`):null,w.pollen?`꽃가루 ${[w.pollen.name,w.pollen.text].filter(Boolean).join(' ')}`:null,Number.isFinite(w.humidity)?`습도 ${w.humidity}%`:null,Number.isFinite(w.uv)?`자외선 ${w.uv}`:null,w.sunrise?`일출 ${w.sunrise}`:null].filter(Boolean);}
 const core={KEY,RANGE,iso,daysUntil,sky,url,pick,tips,ranges,message,extras,merge};
 if(typeof module==='object'&&module.exports){module.exports=core;return;}
 let saved={},pending=null,retryAt=0,failed=false,current=null;
 try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');if(v&&typeof v==='object')saved=v;}catch{}
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 // Google answers for near dates live in memory only; Open-Meteo stays as the saved fallback.
 const google=new Map(),G=()=>window.GoogleWeather;
 const gkey=day=>[iso(day),day.weather.lat,day.weather.lng].join('|');
 const near=day=>{const left=daysUntil(iso(day),Date.now());return left>=0&&left<=(G()?.RANGE??-1);};
 const live=day=>G()?.hasKey()&&near(day)?google.get(gkey(day)):null;
 async function refreshGoogle(day,force=false){
  if(!day.weather||!G()?.hasKey()||!near(day)||navigator.onLine===false)return;
  const id=gkey(day),old=google.get(id),now=Date.now();if(old?.loading||(!force&&old&&now-old.at<(old.w?G().FRESH:300000)))return;
  google.set(id,{at:now,w:old?.w||null,got:old?.got,loading:true});draw();
  try{const w=await G().load(day.weather,iso(day),daysUntil(iso(day),now),now);google.set(id,{at:now,got:Date.now(),w});}
  catch(e){google.set(id,{at:now,w:old?.w&&now-old.got<3*G().FRESH?old.w:null,got:old?.got,error:e.name==='AbortError'||e.message==='Failed to fetch'?'구글 날씨에 연결하지 못했어요.':e.message});}
  draw();
 }
 // A changed place must not keep showing the old place's forecast.
 const usable=day=>{const s=saved[iso(day)];return s&&s.lat===day.weather.lat&&s.lng===day.weather.lng?s:null;};
 async function refresh(days,force=false){
  const now=Date.now(),want=days.filter(d=>d.weather&&!message(d,now)&&(force||!usable(d)||now-usable(d).at>STALE));
  if(!want.length||pending||navigator.onLine===false||(!force&&now<retryAt))return;
  retryAt=now+300000;failed=false;
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
  pending=(async()=>{try{
   const r=await fetch(url(want),{signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('weather '+r.status);
   const raw=await r.json(),list=Array.isArray(raw)?raw:[raw];let ok=0;
   want.forEach((d,i)=>{const w=pick(list[i],iso(d));if(w){saved[iso(d)]={...w,at:Date.now(),lat:d.weather.lat,lng:d.weather.lng};ok++;}});
   if(!ok)failed=true;try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{}
  }catch{failed=true;}finally{clearTimeout(timer);pending=null;draw();}})();
  draw();
 }
 function draw(){
  const note=document.getElementById('dayNote');if(!note||!current)return;
  let box=document.getElementById('dayWeather');if(!box){box=el('section','day-weather');box.id='dayWeather';box.setAttribute('aria-label','선택한 날짜의 날씨');note.before(box);}
  const day=current.day;box.hidden=!day.weather;if(!day.weather)return;
  const head=el('div','day-weather-head');head.append(el('strong',null,day.weather.label+' 날씨'));box.replaceChildren(head);
  const why=message(day,Date.now()),base=why?null:usable(day),g=why?null:live(day);
  const w=g?.w?{...merge(g.w,base),at:g.got}:base;
  if(!w){box.append(el('p','day-weather-empty',why||(pending?'예보 불러오는 중…':navigator.onLine===false?'저장된 예보가 없어요. 인터넷 연결 후 확인해요.':failed?'예보를 불러오지 못했어요.':'예보 불러오는 중…')));if(failed&&!why)head.append(button());return;}
  head.append(button());
  if(w.alerts?.length){const ul=el('ul','day-weather-alerts');for(const a of w.alerts){const li=el('li',null,`⚠️ ${a.title}${a.area?' · '+a.area:''}`);if(a.source){const s=el(a.link?'a':'span',null,a.source);if(a.link){s.href=a.link;s.target='_blank';s.rel='noopener noreferrer';}li.append(' · ',s);}ul.append(li);}box.append(ul);}
  const [icon,name]=sky(w.code),main=el('div','day-weather-main');main.append(el('span','day-weather-icon',icon));
  const text=el('div');text.append(el('b',null,`${w.name||name} · ${Math.round(w.min)}° / ${Math.round(w.max)}°`),el('span',null,[Number.isFinite(w.rain)?'비·눈 '+w.rain+'%':null,Number.isFinite(w.gust)?'돌풍 '+Math.round(w.gust)+'m/s':null,w.sunset?'일몰 '+w.sunset:null].filter(Boolean).join(' · ')));main.append(text);box.append(main);const more=extras(w);if(more.length)box.append(el('p','day-weather-extra',more.join(' · ')));
  const row=el('ol','day-weather-hours');for(const x of w.hours.filter(x=>x.h%2===0)){const li=el('li');li.append(el('small',null,x.h+'시'),el('span',null,Number.isFinite(x.code)?sky(x.code)[0]:'·'),el('b',null,Math.round(x.temp)+'°'),el('small',null,Number.isFinite(x.rain)?x.rain+'%':'-'));row.append(li);}box.append(row);
  const list=tips(day,w);if(list.length){const ul=el('ul','day-weather-tips');for(const t of list){const li=el('li',null,t.text);if(t.link){const a=el('a',null,t.label+' ↗');a.href=t.link;a.target='_blank';a.rel='noopener noreferrer';li.append(' · ',a);}ul.append(li);}box.append(ul);}
  const foot=el('p','day-weather-foot',`${new Date(w.at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} 기준${daysUntil(iso(day),Date.now())>7?' · 아직 멀어서 참고만':''}${!w.google&&failed?' · 갱신 실패, 저장된 예보':''} · `);
  if(w.google){const by=el('span','day-weather-google','Google Maps'),jp=el('a','day-weather-google','気象データ提供：株式会社ウェザーニューズ');jp.lang='ja';jp.href='https://jp.weathernews.com/';jp.target='_blank';jp.rel='noopener noreferrer';foot.append(by,' · ',jp);if(w.filled?.length){const om=el('a',null,'Open-Meteo');om.href='https://open-meteo.com/';om.target='_blank';om.rel='noopener noreferrer';foot.append(` · ${w.filled.join('·')}은 `,om);}box.append(foot);return;}
  const src=el('a',null,'Open-Meteo');src.href='https://open-meteo.com/';src.target='_blank';src.rel='noopener noreferrer';foot.append(src);
  if(g?.loading)foot.append(' · 구글 날씨 불러오는 중…');else if(g?.error)foot.append(' · '+g.error);else if(G()?.hasKey()&&!near(day)){const open=new Date(Date.parse(iso(day))-G().RANGE*DAY);foot.append(` · 구글 날씨는 ${open.getUTCMonth()+1}/${open.getUTCDate()}부터`);}
  box.append(foot);
 }
 function button(){const b=el('button',null,pending?'확인 중…':'새로고침');b.type='button';b.disabled=!!pending||navigator.onLine===false;b.onclick=()=>{refresh(current.days,true);refreshGoogle(current.day,true);};return b;}
 function render(day,days){current={day,days};draw();refresh(days);refreshGoogle(day);}
 function reload(){google.clear();if(!current)return;draw();refreshGoogle(current.day);}
 window.addEventListener('online',()=>{if(current){retryAt=0;refresh(current.days);refreshGoogle(current.day);}});
 window.addEventListener('offline',draw);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current){refresh(current.days);refreshGoogle(current.day);}});
 window.DayWeather={render,reload};
})(typeof window==='undefined'?globalThis:window);
