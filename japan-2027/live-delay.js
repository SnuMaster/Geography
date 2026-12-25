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
 // Mini Tokyo 3D shows every other railway live, in Korean, opened at the boarding station.
 const EXTRA={'JR-East.SaikyoKawagoe|渋谷':'Shibuya','JR-East.JobanRapid|日暮里':'Nippori','Tobu.Nikko|春日部':'Kasukabe','Tobu.TobuSkytree|春日部':'Kasukabe','JR-East.JobanRapid|北千住':'KitaSenju','JR-East.ChuoSobuLocal|東中野':'HigashiNakano','Tokyu.Setagaya|宮の坂':'Miyanosaka','JR-East.KeihinTohokuNegishi|東京':'Tokyo','Odakyu.Enoshima|片瀬江ノ島':'KataseEnoshima','Yurikamome.Yurikamome|新橋':'Shimbashi','JR-East.KeihinTohokuNegishi|新橋':'Shimbashi','JR-East.Tokaido|横浜':'Yokohama','JR-East.Yamanote|品川':'Shinagawa','JR-East.SaikyoKawagoe|新宿':'Shinjuku','TokyoMetro.Chiyoda|新御茶ノ水':'ShinOchanomizu','TokyoMetro.Hanzomon|九段下':'Kudanshita'};
 let stations=null;
 function mapUrl(part){
  if(!part?.lineId||/^(KORAIL|Toei)\./.test(part.lineId))return null;
  if(!stations){stations=new Map(Object.entries(EXTRA).map(([k,v])=>[k,k.split('|')[0]+'.'+v]));for(const p of Object.values(root.RailDepartureProfiles?.profiles||{}))for(const [ja,id] of [[p.fromJa,p.sourceFromId],[p.toJa,p.sourceToId]])if(id?.startsWith(p.lineId+'.'))stations.set(p.lineId+'|'+ja,id);}
  const id=stations.get(part.lineId+'|'+String(part.fromJa||'').replace(/駅$/,'')),c=part.coords?.[0],base='https://minitokyo3d.com/?lang=ko';
  return id?base+'&selection='+encodeURIComponent(id):c?`${base}#15/${Number(c[0]).toFixed(4)}/${Number(c[1]).toFixed(4)}/0/50`:null;
 }
 function html(rides){
  const seen=new Set();
  const rows=rides.filter(r=>r.rail&&supported(r.first.lineId)).map(r=>({line:r.first.lineId,dir:direction(r.first.lineId,r.fromCode,r.toCode)||''})).filter(r=>{const k=r.line+r.dir;return !seen.has(k)&&seen.add(k);});
  const maps=rides.filter(r=>r.rail).map(r=>({name:r.short||r.name||'',url:mapUrl(r.first)})).filter(m=>m.url&&!seen.has(m.url)&&seen.add(m.url));
  return rows.length||maps.length?`<div class="tc-live-list">${rows.map(r=>`<p class="tc-live is-${tone(r.line,r.dir)}" data-live-line="${h(r.line)}" data-live-dir="${h(r.dir)}">${slotHtml(r.line,r.dir)}</p>`).join('')}${maps.map(m=>`<a class="tc-live is-map" href="${h(m.url)}" target="_blank" rel="noopener noreferrer"><i></i><b>${h(m.name)}</b><span>실시간 지연 보기 ↗</span></a>`).join('')}</div>`:'';
 }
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
  alertBox(slots);
 }
 async function get(path){const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(API+path,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal});if(!r.ok)throw Error(r.status);return await r.json();}finally{clearTimeout(t);}}
 function refresh(){
  return busy||=(async()=>{tried=Date.now();try{const q='?odpt:operator=odpt.Operator:Toei',[info,trains]=await Promise.all([get('odpt:TrainInformation'+q),get('odpt:Train'+q)]);data={at:Date.now(),lines:parse(info,trains)};failed=false;}catch(_){failed=true;}finally{busy=null;paint();}})();
 }
 function tick(){if(document.visibilityState==='hidden'||!document.querySelector('[data-live-line]'))return;if(navigator.onLine===false){failed=true;paint();return;}if(Date.now()-tried>=60000)refresh();else alertBox([...document.querySelectorAll('[data-live-line]')]);}
 if(typeof document!=='undefined'&&document.addEventListener&&typeof setInterval==='function'&&root.fetch){setInterval(tick,5000);setTimeout(tick,1200);document.addEventListener('visibilitychange',tick);}
 root.LiveDelay={html,mapUrl,direction,parse,summary,supported,refresh};
})(typeof window==='undefined'?globalThis:window);
