'use strict';
// Live Toei Subway status. Bureau of Transportation, Tokyo Metropolitan Government / ODPT,
// CC BY 4.0. The public endpoint needs no key and nothing about the trip is sent to it.
(function(root){
 const API='https://api-public.odpt.org/api/v4/',NAMES={'Toei.Oedo':'오에도선','Toei.Shinjuku':'신주쿠선','Toei.Asakusa':'아사쿠사선','Toei.Mita':'미타선'};
 const STATUS=[[/一部見合わせ/,'일부 구간 운행 중단'],[/見合わせ/,'운행 중단'],[/直通/,'직통 운행 중단'],[/一部運休|運休/,'일부 열차 운휴'],[/再開/,'운행 재개, 아직 늦을 수 있어요'],[/遅延|遅れ/,'지연 중']];
 const CAUSE=[[/人身事故/,'인명 사고'],[/脱線/,'탈선'],[/車両/,'차량 점검'],[/信号/,'신호 문제'],[/停電/,'정전'],[/線路|踏切/,'선로 점검'],[/急病|救護/,'환자 구호'],[/強風/,'강풍'],[/雪/,'눈'],[/雨/,'비'],[/地震/,'지진'],[/混雑/,'혼잡']];
 const pick=(table,text)=>table.find(([re])=>re.test(text||''))?.[1]||'';
 const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let data=null,failed=false,busy=null,tried=0;
 // Codes rise along Oedo's outer loop and Shinjuku's eastbound track; E28 (Tochomae) is where the loop closes.
 function direction(line,from,to){
  const a=Number(/\d+$/.exec(from||'')),b=Number(/\d+$/.exec(to||''));if(!a||!b||a===b)return null;
  if(line==='Toei.Shinjuku')return b>a?'Eastbound':'Westbound';
  if(line!=='Toei.Oedo')return null;
  if(a===28&&b<=13)return 'OuterLoop';if(b===28&&a<=13)return 'InnerLoop';
  return b>a?'OuterLoop':'InnerLoop';
 }
 function parse(info,trains){
  const lines={};
  for(const x of Array.isArray(info)?info:[]){
   const id=String(x['odpt:railway']||'').split(':')[1];if(!NAMES[id])continue;
   lines[id]={status:x['odpt:trainInformationStatus']?.ja||'',cause:x['odpt:trainInformationCause']?.ja||'',text:x['odpt:trainInformationText']?.ja||'',until:Date.parse(x['dct:valid'])||0,trains:[]};
  }
  for(const x of Array.isArray(trains)?trains:[]){const id=String(x['odpt:railway']||'').split(':')[1];lines[id]?.trains.push({dir:String(x['odpt:railDirection']||'').split(':')[1]||'',delay:Math.max(0,Number(x['odpt:delay'])||0)});}
  return lines;
 }
 // tone: ok, late, stop, none
 function summary(line,dir,source,now=Date.now()){
  const row=source?.lines[line],name=NAMES[line]||'';
  if(!row||now-source.at>6*60000)return {tone:'none',name,text:'지연 정보 못 받음'};
  const status=pick(STATUS,row.status),cause=pick(CAUSE,row.cause||row.text);
  if(row.status&&!/平常/.test(row.status))return {tone:status==='지연 중'?'late':'stop',name,text:[status||'운행에 문제 있음',cause].filter(Boolean).join(' · '),ja:row.text};
  const same=row.trains.filter(t=>!dir||t.dir===dir),worst=Math.floor(Math.max(0,...same.map(t=>t.delay))/60);
  if(worst>0)return {tone:'late',name,text:`지금 최대 ${worst}분 지연`,minutes:worst};
  if(!row.trains.length)return {tone:'none',name,text:'지금 운행 중인 열차 없음'};
  return {tone:'ok',name,text:'지금 정상 운행'};
 }
 const clock=t=>new Date(t+32400000).toISOString().slice(11,16);
 const supported=line=>!!NAMES[line];
 function slotHtml(line,dir){
  if(!data&&!failed)return `<i></i><b>${h(NAMES[line])}</b><span>지연 확인 중…</span>`;
  const s=summary(line,dir,data);
  return `<i></i><b>${h(s.name)}</b><span>${h(s.text)}</span>${s.tone==='none'?'':`<small>${clock(data.at)} 기준</small>`}`;
 }
 const tone=(line,dir)=>!data&&!failed?'none':summary(line,dir,data).tone;
 // Every other railway opens its own official status page.
 const official=part=>typeof TransitCard!=='undefined'?TransitCard.statusUrl(part):null;
 function html(rides){
  const seen=new Set();
  const rows=rides.filter(r=>r.rail&&supported(r.first.lineId)).map(r=>({line:r.first.lineId,dir:direction(r.first.lineId,r.fromCode,r.toCode)||''})).filter(r=>{const k=r.line+r.dir;return !seen.has(k)&&seen.add(k);});
  const pages=new Map();
  for(const r of rides){if(!r.rail||supported(r.first.lineId))continue;const url=official(r.first),name=r.short||r.name||'';if(!url)continue;const names=pages.get(url)||[];if(!names.includes(name))names.push(name);pages.set(url,names);}
  return rows.length||pages.size?`<div class="tc-live-list">${rows.map(r=>`<p class="tc-live is-${tone(r.line,r.dir)}" data-live-line="${h(r.line)}" data-live-dir="${h(r.dir)}">${slotHtml(r.line,r.dir)}</p>`).join('')}${[...pages].map(([url,names])=>`<a class="tc-live is-link" href="${h(url)}" target="_blank" rel="noopener noreferrer"><i></i><b>${h(names.join(' · '))}</b><span>공식 운행정보 ↗</span></a>`).join('')}</div>`:'';
 }
 // On the map the same status is a small tag on the ride's own line.
 function mapTagHtml(line,dir){const s=data?summary(line,dir,data):null;return !s||s.tone==='none'?'':s.tone==='ok'?'정상':s.minutes?`${s.minutes}분 지연`:h(s.text.split(' · ')[0]);}
 function along(coords,share){
  const steps=coords.slice(1).map((c,i)=>Math.hypot(c[0]-coords[i][0],(c[1]-coords[i][1])*.81)),goal=steps.reduce((a,b)=>a+b,0)*share;let sum=0;
  for(let i=0;i<steps.length;i++){if(sum+steps[i]>=goal&&steps[i]){const t=(goal-sum)/steps[i];return [0,1].map(k=>coords[i][k]+(coords[i+1][k]-coords[i][k])*t);}sum+=steps[i];}
  return coords[0];
 }
 function mapTags(rides){
  return rides.filter(r=>r.rail&&supported(r.first.lineId)).map(r=>{const line=r.first.lineId,dir=direction(line,r.fromCode,r.toCode)||'',coords=r.group.flatMap(p=>p.coords||[]);
   return coords.length>1&&{at:along(coords,.3),html:`<span class="map-live is-${tone(line,dir)}" data-live-map="${h(line)}" data-live-dir="${h(dir)}">${mapTagHtml(line,dir)}</span>`};}).filter(Boolean);
 }
 function paintMap(){for(const el of document.querySelectorAll('[data-live-map]')){el.className='map-live is-'+tone(el.dataset.liveMap,el.dataset.liveDir);el.innerHTML=mapTagHtml(el.dataset.liveMap,el.dataset.liveDir);}}
 function alertBox(slots){
  const list=document.getElementById('stopList');if(!list)return;
  let box=document.getElementById('liveDelayAlert');
  const today=root.DepartureCore?.japanDate(Date.now()),viewed=typeof state!=='undefined'&&root.RailDepartures?.travelDate?.(state.day);
  const found=new Map();
  if(data&&today&&today===viewed)for(const el of slots){const s=summary(el.dataset.liveLine,el.dataset.liveDir,data);if((s.tone==='stop'||s.tone==='late'&&(!s.minutes||s.minutes>=5))&&!found.has(s.name))found.set(s.name,s);}
  if(!found.size){box?.remove();return;}
  if(!box){box=document.createElement('div');box.id='liveDelayAlert';box.setAttribute('role','status');list.before(box);}
  box.innerHTML=[...found.values()].map(s=>`<p class="is-${s.tone}"><b>${h(s.name)}</b> ${h(s.text)}</p>`).join('');
 }
 function paint(){
  const slots=[...document.querySelectorAll('[data-live-line]')];
  for(const el of slots){el.className='tc-live is-'+tone(el.dataset.liveLine,el.dataset.liveDir);el.innerHTML=slotHtml(el.dataset.liveLine,el.dataset.liveDir);}
  paintMap();alertBox(slots);
 }
 async function get(path){const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(API+path,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal});if(!r.ok)throw Error(r.status);return await r.json();}finally{clearTimeout(t);}}
 function refresh(){
  return busy||=(async()=>{tried=Date.now();try{const q='?odpt:operator=odpt.Operator:Toei',[info,trains]=await Promise.all([get('odpt:TrainInformation'+q),get('odpt:Train'+q)]);data={at:Date.now(),lines:parse(info,trains)};failed=false;}catch(_){failed=true;}finally{busy=null;paint();}})();
 }
 function tick(){if(document.visibilityState==='hidden'||!document.querySelector('[data-live-line],[data-live-map]'))return;if(navigator.onLine===false){failed=true;paint();return;}if(Date.now()-tried>=60000)refresh();else alertBox([...document.querySelectorAll('[data-live-line]')]);}
 if(typeof document!=='undefined'&&document.addEventListener&&typeof setInterval==='function'&&root.fetch){setInterval(tick,5000);setTimeout(tick,1200);document.addEventListener('visibilitychange',tick);}
 root.LiveDelay={html,mapTags,paintMap,direction,parse,summary,supported,refresh};
})(typeof window==='undefined'?globalThis:window);
