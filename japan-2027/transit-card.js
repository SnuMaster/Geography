'use strict';
// One itinerary movement as a card: every ride in order, where to board and where to get off.
window.TransitCard=(()=>{
 const STORE='kiseki-transit-steps-v1',cards=new Map(),view=new Map();
 let steps=null;
 const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const loadSteps=()=>{if(!steps){try{steps=JSON.parse(localStorage.getItem(STORE))||{};}catch(_){steps={};}}return steps;};
 function saveStep(id,step){const all=loadSteps();if(step<0)delete all[id];else all[id]=step;try{localStorage.setItem(STORE,JSON.stringify(all));}catch(_){}}

 // A movement can offer two ways to go. The picked one replaces the leg, so the map, times and fares follow it.
 const CHOICE='kiseki-leg-choice-v1';
 const loadChoices=()=>{try{return JSON.parse(localStorage.getItem(CHOICE))||{};}catch(_){return {};}};
 function applyChoice(data,leg,key){
  const pick=leg.choices.find(c=>c.key===key)||leg.choices[0];
  for(const name of new Set(leg.choices.flatMap(c=>Object.keys(c.set))))delete leg[name];
  Object.assign(leg,structuredClone(pick.set));leg.choice=pick.key;
  for(const day of data?.days||[])for(const variant of day.variants)for(const stop of variant.stops)if(stop.uid===leg.toUid&&day.n===leg.dayNumber)Object.assign(stop,pick.stop);
  return pick.key;
 }
 function applyChoices(data,routes){const saved=loadChoices();for(const legs of Object.values(routes?.days||{}))for(const leg of legs)if(leg?.choices?.length)applyChoice(data,leg,saved[leg.legId]);}
 const choiceHtml=leg=>leg.choices?.length?`<div class="tc-choice" role="group" aria-label="가는 방법 고르기">${leg.choices.map(c=>`<button type="button" data-leg-choice="${h(c.key)}" data-leg-id="${h(leg.legId)}" aria-pressed="${c.key===(leg.choice||leg.choices[0].key)}"><strong>${h(c.label)}</strong><small>${h(c.hint)}</small></button>`).join('')}</div>`:'';
 function choose(button){
  const leg=Object.values(state.routeData?.days||{}).flat().find(l=>l?.legId===button.dataset.legId);if(!leg?.choices)return;
  const key=applyChoice(state.data,leg,button.dataset.legChoice),all=loadChoices();all[leg.legId]=key;
  try{localStorage.setItem(CHOICE,JSON.stringify(all));}catch(_){}
  const id=button.parentElement.nextElementSibling?.dataset.transitCard;if(id){saveStep(id,-1);view.delete(id);}
  RailDepartures.setRouteReferences(state.routeData);refreshDistanceSummaries();
  if(state.view!=='overview'){renderHeader();renderStops();}
  renderMap(false);
  document.querySelector(`#stopList [data-leg-id="${leg.legId}"][data-leg-choice="${key}"]`)?.focus({preventScroll:true});
 }

 const LINES={
  'Toei.Oedo':['도에이 오에도선','오에도선'],'Toei.Shinjuku':['도에이 신주쿠선','신주쿠선'],
  'TokyoMetro.Ginza':['도쿄메트로 긴자선','긴자선'],'TokyoMetro.Marunouchi':['도쿄메트로 마루노우치선','마루노우치선'],
  'Toei.Mita':['도에이 미타선','미타선'],'TokyoMetro.Chiyoda':['도쿄메트로 지요다선','지요다선'],
  'TokyoMetro.Hibiya':['도쿄메트로 히비야선','히비야선'],'TokyoMetro.Hanzomon':['도쿄메트로 한조몬선','한조몬선'],
  'JR-East.Yamanote':['JR 야마노테선','야마노테선'],'JR-East.JobanRapid':['JR 조반선 쾌속','조반선'],
  'JR-East.ChuoRapid':['JR 주오선 쾌속','주오선'],'JR-East.ChuoSobuLocal':['JR 주오·소부선 각역정차','주오·소부선'],
  'JR-East.ShonanShinjuku':['JR 쇼난신주쿠라인','쇼난신주쿠'],'JR-East.KeihinTohokuNegishi':['JR 게이힌도호쿠·네기시선','게이힌도호쿠선'],'JR-East.SaikyoKawagoe':['JR 사이쿄선','사이쿄선'],'JR-East.Tokaido':['JR 도카이도선','도카이도선'],'Keio.Inokashira':['게이오 이노카시라선','이노카시라선'],
  'Odakyu.Odawara':['오다큐 오다와라선','오다와라선'],'Odakyu.Enoshima':['오다큐 에노시마선','에노시마선'],
  'Tokyu.Setagaya':['도큐 세타가야선','세타가야선'],'Tokyu.Toyoko':['도큐 도요코선','도요코선'],
  'Minatomirai.Minatomirai':['미나토미라이선','미나토미라이'],'Yurikamome.Yurikamome':['유리카모메','유리카모메'],
  'Enoden.Enoden':['에노덴','에노덴'],'TokyoMonorail.HanedaAirport':['도쿄 모노레일','모노레일'],
  'TobuBus.Nikko.YK':['도부 버스','도부 버스'],'Fujikyu.Kawaguchiko.Red':['후지큐 버스 레드라인','레드라인'],
  'KeioBus.Shibu64':['게이오 버스 渋64','渋64']
 };
 // Bound-for wording follows the operators' platform signs and the saved timetables' terminals.
 const E='신주쿠·롯폰기 방면|新宿・六本木方面',H='히카리가오카행|光が丘行';
 const BOUND={
  'Toei.Oedo|신주쿠니시구치|도초마에':'도초마에 방면|都庁前方面','Toei.Oedo|히가시신주쿠|도초마에':'도초마에 방면|都庁前方面','JR-East.Yamanote|신주쿠|신오쿠보':'이케부쿠로·우에노 방면|池袋・上野方面','Toei.Oedo|도초마에|니시신주쿠 고초메':H,'Toei.Oedo|신주쿠|니시신주쿠 고초메':H,
  'Toei.Oedo|롯폰기|니시신주쿠 고초메':H,'Toei.Oedo|니시신주쿠 고초메|히가시나카노':H,'Toei.Oedo|니시신주쿠 고초메|신주쿠':E,
  'Toei.Oedo|니시신주쿠 고초메|쓰키지시조':E,'Toei.Oedo|니시신주쿠 고초메|아오야마잇초메':E,'Toei.Oedo|니시신주쿠 고초메|다이몬':E,
  'Toei.Oedo|니시신주쿠 고초메|도초마에':E,'Toei.Oedo|아카바네바시|시오도메':'다이몬·료고쿠 방면|大門・両国方面',
  'Toei.Mita|시바코엔|오테마치':'오테마치·니시타카시마다이라 방면|大手町・西高島平方面','TokyoMetro.Chiyoda|오테마치|네즈':'기타아야세 방면|北綾瀬方面','TokyoMetro.Chiyoda|네즈|신오차노미즈':'요요기우에하라 방면|代々木上原方面','Toei.Shinjuku|오가와마치|신주쿠산초메':'신주쿠·하시모토 방면|新宿・橋本方面',
  'Toei.Oedo|도초마에|우에노오카치마치':'이다바시·료고쿠 방면|飯田橋・両国方面','Toei.Oedo|우에노오카치마치|도초마에':'이다바시·도초마에 방면|飯田橋・都庁前方面',
  'JR-East.Yamanote|신주쿠|시부야':'시부야·시나가와 방면|渋谷・品川方面','JR-East.Yamanote|신주쿠|하라주쿠':'시부야·시나가와 방면|渋谷・品川方面',
  'JR-East.Yamanote|신주쿠|닛포리':'이케부쿠로·우에노 방면|池袋・上野方面','JR-East.Yamanote|신주쿠|이케부쿠로':'이케부쿠로·우에노 방면|池袋・上野方面',
  'JR-East.Yamanote|닛포리|신주쿠':'이케부쿠로·신주쿠 방면|池袋・新宿方面','JR-East.Yamanote|도쿄|하마마쓰초':'시나가와 방면|品川方面',
  'JR-East.Yamanote|아키하바라|신바시':'도쿄·시나가와 방면|東京・品川方面','JR-East.Yamanote|신바시|아키하바라':'우에노·이케부쿠로 방면|上野・池袋方面',
  'JR-East.Yamanote|시부야|신주쿠':'신주쿠·이케부쿠로 방면|新宿・池袋方面','JR-East.Yamanote|이케부쿠로|아키하바라':'우에노 방면|上野方面',
  'JR-East.JobanRapid|닛포리|기타센주':'도리데 방면|取手方面','JR-East.JobanRapid|기타센주|닛포리':'우에노 방면|上野方面',
  'JR-East.ChuoRapid|신주쿠|도쿄':'도쿄행|東京行','JR-East.ChuoSobuLocal|히가시나카노|기치조지':'미타카 방면|三鷹方面','JR-East.ChuoSobuLocal|아키하바라|신주쿠':'신주쿠·미타카 방면|新宿・三鷹方面',
  'JR-East.Yamanote|신바시|신주쿠':'시나가와·시부야 방면|品川・渋谷方面','JR-East.ChuoRapid|도쿄|신주쿠':'신주쿠·다카오 방면|新宿・高尾方面','JR-East.ChuoSobuLocal|신주쿠|아키하바라':'오차노미즈·지바 방면|御茶ノ水・千葉方面',
  'JR-East.ShonanShinjuku|신주쿠|요코하마':'요코하마·오후나 방면|横浜・大船方面','JR-East.ShonanShinjuku|요코하마|시부야':'시부야·신주쿠 방면|渋谷・新宿方面','JR-East.ShonanShinjuku|요코하마|신주쿠':'시부야·신주쿠 방면|渋谷・新宿方面','JR-East.KeihinTohokuNegishi|요코하마|간나이':'이소고·오후나 방면|磯子・大船方面',
  'JR-East.Tokaido|요코하마|시나가와':'시나가와·도쿄 방면|品川・東京方面','JR-East.Yamanote|시나가와|시부야':'시부야·신주쿠 방면|渋谷・新宿方面',
  'JR-East.SaikyoKawagoe|시부야|신주쿠':'신주쿠·이케부쿠로 방면|新宿・池袋方面','JR-East.SaikyoKawagoe|신주쿠|이케부쿠로':'이케부쿠로·오미야 방면|池袋・大宮方面','JR-East.KeihinTohokuNegishi|도쿄|하마마쓰초':'시나가와·요코하마 방면|品川・横浜方面','JR-East.KeihinTohokuNegishi|신바시|아키하바라':'우에노·오미야 방면|上野・大宮方面',
  'JR-East.ShonanShinjuku|신주쿠|가마쿠라':'요코하마·오후나 방면|横浜・大船方面','Keio.Inokashira|기치조지|시모키타자와':'시부야행|渋谷行','Keio.Inokashira|이케노우에|이노카시라코엔':'각역정차 · 기치조지행|各駅停車 吉祥寺行',
  'Odakyu.Odawara|시모키타자와|고토쿠지':'각역정차 · 혼아쓰기 방면|各駅停車 本厚木方面','Odakyu.Odawara|고토쿠지|시모키타자와':'신주쿠 방면|新宿方面','Odakyu.Odawara|시모키타자와|신주쿠':'신주쿠행|新宿行','Odakyu.Odawara|신주쿠|시모키타자와':'쾌속급행·급행 · 오다와라 방면|快速急行・急行 小田原方面',
  'Odakyu.Enoshima|가타세에노시마|신주쿠':'신주쿠행|新宿行','Tokyu.Setagaya|미야노사카|야마시타':'시모타카이도행|下高井戸行',
  'TokyoMetro.Ginza|신바시|아카사카미쓰케':'시부야행|渋谷行','TokyoMetro.Marunouchi|아카사카미쓰케|신주쿠산초메':'오기쿠보 방면|荻窪方面','TokyoMetro.Marunouchi|도쿄|나카노사카우에':'신주쿠·오기쿠보 방면|新宿・荻窪方面','Toei.Oedo|나카노사카우에|니시신주쿠 고초메':'도초마에 방면|都庁前方面',
  'Toei.Shinjuku|신주쿠산초메|신주쿠':'사사즈카·하시모토 방면|笹塚・橋本方面','Toei.Shinjuku|신주쿠|오가와마치':'모토야와타 방면|本八幡方面','Toei.Shinjuku|신주쿠|이와모토초':'모토야와타 방면|本八幡方面','Toei.Shinjuku|신주쿠|신주쿠산초메':'모토야와타 방면|本八幡方面',
  'Toei.Shinjuku|오가와마치|이와모토초':'모토야와타 방면|本八幡方面','Toei.Shinjuku|이와모토초|진보초':'신주쿠 방면|新宿方面','Toei.Shinjuku|바쿠로요코야마|구단시타':'신주쿠 방면|新宿方面',
  'Enoden.Enoden|가마쿠라|시치리가하마':'후지사와행|藤沢行','Enoden.Enoden|시치리가하마|에노시마':'후지사와행|藤沢行',
  'Yurikamome.Yurikamome|신바시|시조마에':'도요스행|豊洲行','Yurikamome.Yurikamome|시조마에|도쿄국제크루즈터미널':'신바시행|新橋行','Yurikamome.Yurikamome|오다이바카이힌코엔|시오도메':'신바시행|新橋行',
  'TokyoMetro.Hibiya|히가시긴자|롯폰기':'나카메구로 방면|中目黒方面','TokyoMetro.Hibiya|나카오카치마치|고덴마초':'나카메구로 방면|中目黒方面','TokyoMetro.Ginza|우에노|시부야':'시부야행|渋谷行','TokyoMetro.Ginza|우에노히로코지|아사쿠사':'아사쿠사행|浅草行','TokyoMetro.Ginza|아사쿠사|스에히로초':'시부야행|渋谷行','TokyoMetro.Hibiya|고덴마초|우에노':'기타센주 방면|北千住方面','TokyoMetro.Hibiya|우에노|고덴마초':'나카메구로 방면|中目黒方面','TokyoMetro.Chiyoda|신오차노미즈|네즈':'아야세 방면|綾瀬方面',
  'TokyoMetro.Hanzomon|아오야마잇초메|시부야':'시부야 방면|渋谷方面','TokyoMetro.Hanzomon|오모테산도|시부야':'시부야·주오린칸 방면|渋谷・中央林間方面','TokyoMetro.Hanzomon|구단시타|시부야':'시부야 방면|渋谷方面',
  'Tokyu.Toyoko|시부야|요코하마':'모토마치·주카가이행 급행|元町・中華街行 急行','Minatomirai.Minatomirai|요코하마|바샤미치':'모토마치·주카가이행|元町・中華街行','Tokyu.Toyoko|요코하마|시부야':'시부야 방면|渋谷方面',
  'TokyoMonorail.HanedaAirport|모노레일 하마마쓰초|하네다공항 제3터미널':'하네다공항 방면|羽田空港方面',
  'Special.Direct|나리타공항 제2·3터미널|신주쿠':'신주쿠행|新宿行','Special.Direct|신주쿠|가와구치코':'가와구치코행|河口湖行','Special.Direct|가와구치코|신주쿠':'신주쿠행|新宿行',
  'Tobu.TobuSkytree|기타센주|도부닛코':'도부닛코행|東武日光行','Tobu.Nikko|도부닛코|기타센주':'아사쿠사행|浅草行',
  'TobuBus.Nikko.YK|東武日光駅|西参道入口':'유모토온센행|湯元温泉行','TobuBus.Nikko.YK|西参道入口|中禅寺温泉':'유모토온센행|湯元温泉行','TobuBus.Nikko.YK|中禅寺温泉|東武日光駅':'도부닛코역 방면|東武日光駅方面','TobuBus.Nikko.YK|中禅寺温泉|神橋':'도부닛코역 방면|東武日光駅方面',
  'KeioBus.Shibu64|진난 1초메|혼마치 3초메':'나카노역행|中野駅行'
 };
 const STOPS_KO={'東武日光駅':'도부닛코역','西参道入口':'니시산도 입구','神橋':'신쿄','中禅寺温泉':'주젠지온센','河口湖駅':'가와구치코역','河口湖自然生活館':'가와구치코 자연생활관','河口湖美術館':'가와구치코 미술관'};
 // Only lines whose trains stop everywhere: station numbers then count the stops.
 const EVERY_STOP=new Set(['Toei.Oedo','JR-East.Yamanote','JR-East.ChuoSobuLocal','Yurikamome.Yurikamome','TokyoMetro.Ginza','TokyoMetro.Marunouchi','TokyoMetro.Hibiya','TokyoMetro.Hanzomon','TokyoMetro.Chiyoda']);
 const LOOP={'JR-East.Yamanote':30};
 const ORDINAL=['','한','두','세','네','다섯','여섯'];

 // Japanese names have their own line on the card.
 const korean=text=>String(text||'').replace(/\s*[(（][^)）]*[\u3040-\u30ff\u4e00-\u9fff][^)）]*[)）]/g,'').replace(/ · \d+\/\d+$/,'').trim();
 const station=name=>korean(stationLabel(STOPS_KO[name]||name||''));
 const place=name=>{const label=korean(stationLabel(name||''));return /^APA 호텔/.test(label)?'APA 호텔':label;};
 const minutes=(n,big=true)=>{
  if(!Number.isFinite(n))return '';
  const unit=(value,text)=>big?`${value}<small>${text}</small>`:`${value}${text}`;
  const hours=Math.floor(n/60),rest=n%60;
  return [hours&&unit(hours,'시간'),(rest||!hours)&&unit(rest,'분')].filter(Boolean).join(big?'<wbr>':' ');
 };
 const clock=value=>/(\d{1,2}:\d{2})/.exec(value||'')?.[1]||'';
 function stopCount(first,last,from,to){
  if(first!==last||!EVERY_STOP.has(first.lineId)||!from||!to||from.slice(0,-2)!==to.slice(0,-2))return null;
  const a=Number(from.slice(-2)),b=Number(to.slice(-2));let n=Math.abs(a-b);
  if(LOOP[first.lineId])n=Math.min(n,LOOP[first.lineId]-n);
  // The Oedo line closes its loop at Tochomae (E28), next to Shinjuku-nishiguchi (E01).
  if(first.lineId==='Toei.Oedo'&&Math.max(a,b)===28)n=Math.min(n,28-n);
  return n||null;
 }
 function describe(group,leg,day){
  const first=group[0],last=group.at(-1),rail=['rail','metro'].includes(first.mode),travel=leg.travel;
  const order=rail?plannedRailOrder(day,leg,group):null;
  const known=LINES[first.lineId],plain=first.line.replace(/ · .*$/,'').replace(/ → .*$/,'');
  const logo=(rail?namedTrainLogo({...first,serviceName:order?.service||first.serviceName}):'')||airlineLogo(first)||busCompanyLogo(first)||ferryLogo(first)||operatorLogo(first);
  const name=order?.service||first.serviceName||known?.[0]||plain;
  const info=railInfo(first)||{color:MODE[first.mode]?.color||'#8c6b3a',shape:'rounded'};
  const [bound='',boundJa='']=(BOUND[[first.lineId,first.from,last.to].join('|')]||'').split('|');
  const code=side=>rail?railStationNumber(side==='from'?first:last,side)?.code||'':'';
  const fromCode=code('from'),toCode=code('to');
  const seatParts=(order?.seat||first.greenCar?.seat||'').replace('예약 내역 표시','예약 확인').split(' · ').filter(Boolean),seatMain=seatParts.find(p=>/호차|Room/.test(p))||seatParts[0]||(/좌석 (\d+[A-Z]|\d+번)/.exec(travel?.notice||'')||[])[0]||'';
  const depart=order?.departure.time||clock(first.boardingStop?.departure)||clock(travel?.depart?.replace(/^\d+\/\d+ /,''))||(/(\d{1,2}:\d{2}) [가-힣]+행/.exec(first.departureInfo?.description||'')||[])[1]||'';
  const arrive=order?.arrival.time||clock(last.alightingStop?.arrival)||clock(travel?.arrive?.replace(/^\d+\/\d+ /,''))||clock(last.plannedArrival)||'';
  const span=depart&&arrive?(([a,b])=>(b-a+1440)%1440)([depart,arrive].map(t=>{const [x,y]=t.split(':');return x*60+Number(y);})):null;
  return {group,first,last,rail,order,logo,name,short:order?order.service.replace(/ ?\d+호$/,'').replace(/^특급 /,'').replace(/ 에노시마$| X$/,''):known?.[1]||plain,color:info.color,round:info.shape==='circle',named:!!(rail&&logo),
   mark:first.mode==='bus'&&railInfo(first)?transitVehicleBadge(first,{vehicle:'bus',...railInfo(first)}):logo?'':railCompanyLogo(first)+railLineBadge(first)+greenCarMark(first),bound,boundJa,from:station(first.from),to:station(last.to),fromJa:order||rail||first.fromJa?first.fromJa||'':'',toJa:last.toJa||'',fromCode,toCode,
   platform:order?.departure.platform||(/(\d+)번 승강장/.exec(first.departureInfo?.description||'')||[])[1]||'',depart,arrive,
   stops:rail?stopCount(first,last,fromCode,toCode):null,seat:seatMain,seatNote:seatParts.filter(p=>p!==seatMain).join(' · '),
   minutes:order&&span?span:group.reduce((n,p)=>n+(p.durationMinutes||0),0)||span||leg.durationMinutes};
 }
 function model(leg){
  const day=state.data?.days.find(d=>d.n===leg.dayNumber),rides=[];let foot=[];
  for(const group of movementPartGroups(leg.parts)){
   if(isPedestrianPart(group[0])){foot.push(group[0]);continue;}
   const ride=describe(group,leg,day),previous=rides.at(-1),walk=foot.reduce((n,p)=>n+(p.durationMinutes||0),0);
   ride.board=previous?(!foot.length?'내리지 말고 그대로 타고 가기':foot.some(p=>/같은 홈/.test(p.line))?`같은 승강장에서 갈아타기 · ${walk}분`:`${walk||1}분 걸어 갈아타기`):walk?`${walk}분 걸어서 타러 가기`:'';
   rides.push(ride);foot=[];
  }
  return {rides,egress:foot.reduce((n,p)=>n+(p.durationMinutes||0),0),day};
 }
 const same=(a,b)=>a.replace(/역$/,'')===b.replace(/역$/,'');
 const fare=leg=>leg.fare?.displayBlank?'':movementFareText(leg).replace(/^패스 적용으로 추가부담 0.*$/,'72시간권 사용');
 const arrival=leg=>Number.isFinite(leg.arrivalAt)?new Date(leg.arrivalAt+32400000).toISOString().slice(11,16):'';
 const ja=(text,cls='')=>text?`<span lang="ja" class="tc-ja ${cls}">${h(text)}</span>`:'';
 function sign(r){
  if(r.fromCode)return `<span class="tc-sign${r.round?' is-round':''}" style="--line:${h(r.color)}"><i>${h(r.fromCode.slice(0,-2))}</i><b>${h(r.fromCode.slice(-2))}</b></span>`;
  const code=/渋\d+/.exec(r.first.line)?.[0];
  return `<span class="tc-sign is-vehicle" style="--line:${h(r.color)}">${icon(MODE[r.first.mode]?.icon||'rail')}${code?`<i>${h(code)}</i>`:''}</span>`;
 }
 const marks=r=>(r.logo?`<span class="tc-logo">${r.logo}</span>`:'')+r.mark;
 const lineName=r=>`<span class="tc-line">${marks(r)}<span>${h(r.name)}</span></span>`;
 // Each railway's own service-status page, opened in Korean where the railway offers it.
 const JR_STATUS='https://traininfo.jreast.co.jp/train_info/';
 const STATUS=[[/^JR-East\./,JR_STATUS+'kr/kanto.aspx'],[/^Toei\./,'https://www.kotsu.metro.tokyo.jp/subway/schedule/'],[/^TokyoMetro\./,'https://www.tokyometro.jp/kr/index.html'],[/^Tobu\./,'https://www.tobu.co.jp/service_status/'],[/^Odakyu\./,'https://www.odakyu.jp/cgi-bin/user/emg/emergency_bbs.pl'],[/^Keio\./,'https://www.keio.co.jp/unkou/unkou_pc.html'],[/^Tokyu\./,'https://www.tokyu.co.jp/unten2/unten.html'],[/^Enoden\./,'https://www.enoden.co.jp/'],[/^Yurikamome\./,'https://www.yurikamome.co.jp/ride-guidance/operation.html'],[/^TokyoMonorail\./,JR_STATUS+'line.aspx?gid=1&lineid=monorail']];
 const statusUrl=p=>/나리타 익스프레스|후지회유/.test(p.line||'')?JR_STATUS+'kr/chyokyori.aspx':STATUS.find(([id])=>id.test(p.lineId||''))?.[1]||null;
 function links(card,r,i){
  const id=h(card.id),p=r.first,open=card.panel===i;
  const a=(url,text,extra='')=>url?`<a href="${h(url)}" target="_blank" rel="noopener noreferrer"${extra}>${text}</a>`:'';
  let directions='';
  if(p.mode!=='flight'){
   const point=(part,end)=>{const c=end?part.coords?.at(-1):part.coords?.[0];return c?c.join(','):'';};
   const origin=r.rail&&p.fromJa?p.fromJa.replace(/駅$/,'')+'駅':point(p),destination=r.rail&&r.last.toJa?r.last.toJa.replace(/駅$/,'')+'駅':point(r.last,true);
   if(origin&&destination)directions='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',origin,destination,travelmode:'transit'});
  }
  const status=r.rail?statusUrl(p):null,delay=r.rail&&!status?RailDepartures.departureMapUrl({...p,country:p.lineId?.startsWith('KORAIL.')?'KR':'JP'}):null;
  return `<div class="tc-links"><button type="button" data-tc="panel" data-tc-step="${i}" aria-expanded="${open}">${p.mode==='flight'?'탑승 안내':p.mode==='ferry'?'운항 안내':'시간표'}</button>${a(directions,'길찾기')}${a(status,'지연 확인',' data-rail-status')}${a(delay,'지연 확인',' data-rail-station-map')}<button type="button" data-tc="map">지도</button></div>${open?`<div class="tc-panel">${panel(card,r)}</div>`:''}`;
 }
 function panel(card,r){
  const {leg}=card,day=leg.dayNumber||state.day;
  if(r.rail){
   // A reserved train needs only its own booking; the live board is for trains taken as they come.
   if(r.order)return railOrderDetails(leg);
   return r.group.map(part=>RailDepartures.html(day,leg,part,{},true)).join('');
  }
  const bus=r.first.mode==='bus'?busRouteDetails(leg):'';if(bus)return bus;
  const source=leg.travel?.operatorSource;
  return `<p>${h(leg.travel?.notice||leg.note||'')}</p>${/^https:/.test(source||'')?`<a href="${h(source)}" target="_blank" rel="noopener noreferrer">공식 안내 ↗</a>`:''}`;
 }
 // A reserved express gets the lacquer ticket; everything taken as it comes keeps the ink plate.
 const kanjiName=text=>String(text||'').replace(/駅$/,'');
 function lacquer(card,r,i,total){
  const size=Math.max(...[r.fromJa,r.toJa].map(x=>[...kanjiName(x)].length))-1,side=(name,ja,time)=>`<div class="tc-side-stop"><span lang="ja" class="tc-tate" style="--n:${size}">${h(kanjiName(ja))}</span><span>${h(name)}</span><b>${h(time)}</b></div>`;
  return `<div class="tc-now">${r.board?`<span class="tc-board">${h(r.board)}</span>`:''}
   <div class="tc-plate tc-lacquer" style="--line:${h(r.color)}"><div class="tc-lacquer-in">
    <div class="tc-lacquer-head">${r.logo?`<span class="tc-logo">${r.logo}</span>`:''}<strong>${h(r.name)}</strong></div>
    <div class="tc-lacquer-way">${side(r.from,r.fromJa,r.depart)}<i aria-label="에서"></i>${side(r.to,r.toJa,r.arrive)}</div>
    <div class="tc-lacquer-seat">${r.seat?`<strong>${h(r.seat)}</strong>`:''}<span>${h([r.platform&&r.platform+'번 승강장',minutes(r.minutes,false),r.seatNote].filter(Boolean).join(' · '))}</span></div>
    <button type="button" class="tc-next" data-tc="step" data-tc-step="${i+1}">${i===total-1?'도착했어요':'탔어요, 다음'}</button>
   </div></div>${links(card,r,i)}</div>`;
 }
 function plate(card,r,i,total){
  if(r.order&&r.fromJa&&r.toJa&&r.depart&&r.arrive)return lacquer(card,r,i,total);
  const id=h(card.id),last=i===total-1,when=[r.depart&&`${r.depart} 출발`,r.platform&&`${r.platform}번 승강장`].filter(Boolean).join(' · ');
  return `<div class="tc-now">${r.board?`<span class="tc-board">${h(r.board)}</span>`:''}
   <div class="tc-plate${r.named?' is-named':''}" style="--line:${h(r.color)}">
    <div class="tc-from">${sign(r)}<div><strong>${h(r.from)}</strong>${ja(r.fromJa)}</div></div>
    <div class="tc-ride">${lineName(r)}${r.bound?`<span class="tc-bound"><span>${h(r.bound)}</span>${ja(r.boundJa)}</span>`:''}${when?`<span class="tc-when">${h(when)}</span>`:''}</div>
    ${r.seat?`<div class="tc-seatbox"><strong>${h(r.seat)}</strong>${r.seatNote?`<span>${h(r.seatNote)}</span>`:''}</div>`:''}
    <div class="tc-off"><div>${r.stops?`<span class="tc-stops">${r.stops}정거장</span>`:r.arrive?`<span class="tc-stops">${h(r.arrive)} 도착</span>`:''}<strong>${h(r.to)}에서 내리기</strong>${ja([r.toJa,r.toCode].filter(Boolean).join(' '))}</div><span class="tc-min">${minutes(r.minutes)}</span></div>
    <button type="button" class="tc-next" data-tc="step" data-tc-step="${i+1}">${last?'도착했어요':'탔어요, 다음'}</button>
   </div>${links(card,r,i)}</div>`;
 }
 function rideRow(card,r,i,step,total){
  const phase=step>i?'past':step===i?'now':'future',id=h(card.id);let content;
  if(phase==='past')content=`<button type="button" class="tc-past" data-tc="step" data-tc-step="${i}"><span>${h(r.from)}</span><small>${h(r.short)} 탔음</small></button>`;
  else if(phase==='now')content=plate(card,r,i,total);
  else content=`<button type="button" class="tc-future" data-tc="step" data-tc-step="${i}"><span class="tc-station"><strong>${h(r.from)}</strong>${ja([r.fromJa,r.fromCode].filter(Boolean).join(' '))}</span>${r.board?`<span class="tc-board">${h(r.board)}</span>`:''}<span class="tc-leg"><span>${lineName(r)}<small>${h([r.depart&&r.depart+' 출발',r.bound,r.stops&&r.stops+'정거장'].filter(Boolean).join(' · '))}</small></span><span class="tc-min">${minutes(r.minutes)}</span></span>${r.seat?`<span class="tc-seat">${h([r.seat,r.seatNote].filter(Boolean).join(' · '))}</span>`:''}</button>`;
  return `<li class="is-${phase}" style="--line:${h(r.color)}"${phase==='now'?' aria-current="step"':''}>${content}</li>`;
 }
 const CURATED=/^(?!저장된|고정 철도|계획 이동|지도 선형|승차 )/;
 function bodyHtml(card){
  const {leg,rides,egress,step}=card,total=rides.length,last=rides.at(-1),done=step>=total,note=leg.note&&!leg.travel&&CURATED.test(leg.note)?leg.note:'';
  const all=total>1?railGoogleLink(leg).replace('Google 지도 대중교통 길찾기 ↗','전체 길찾기 ↗'):'';
  return `<div class="tc-body"><ol>${rides.map((r,i)=>rideRow(card,r,i,step,total)).join('')}<li class="tc-end${done?' is-done':''}"><span class="tc-station"><strong>${h(last.to)}</strong>${ja([last.toJa,last.toCode].filter(Boolean).join(' '))}</span>${egress&&!same(place(leg.to),last.to)?`<span class="tc-board">${egress}분 걸어서 ${h(place(leg.to))}</span>`:''}</li></ol>
   ${note?`<p class="tc-note">${h(note)}</p>`:''}
   ${step<0?`<button type="button" class="tc-start" data-tc="step" data-tc-step="0">출발하기</button>`:done?'<button type="button" class="tc-again" data-tc="step" data-tc-step="-1">처음부터 보기</button>':''}
   ${all?`<div class="tc-all">${all}</div>`:''}</div>`;
 }
 function inner(card){
  const {leg,rides,step,open,egress}=card,total=rides.length,done=step>=total,label=open?'접기':'펼치기',live=globalThis.LiveDelay?.html(done?[]:rides.slice(Math.max(0,step)))||'';
  if(total===1){
   const [r]=rides,title=[r.depart,r.first.mode==='bus'?r.bound||r.short:r.rail&&!r.order?r.short:r.name].filter(Boolean).join(' ');
   const sub=[r.rail&&!r.order&&r.bound,`${r.to}에서 내려${egress&&!same(place(leg.to),r.to)?` ${egress}분 걷기`:'요'}`].filter(Boolean).join(' · ');
   const status=done?'도착했어요':r.first.mode==='flight'?`${r.arrive} ${r.to} 도착`:sub;
   return `<button type="button" class="tc-head is-single" data-tc="toggle" aria-expanded="${open}"><span class="tc-main"><span class="tc-mark">${marks(r)||icon(MODE[r.first.mode]?.icon||'rail')}</span><strong>${h(title)}</strong><span class="tc-sub">${h(status)}</span>${r.seat?`<span class="tc-seat">${h(r.seat)}</span>`:''}</span><span class="tc-side"><span class="tc-min">${minutes(r.minutes)}</span><small>${label}</small></span></button>${live}${open?bodyHtml(card):''}`;
  }
  const status=done?'도착했어요':step>=0?`${ORDINAL[total]||total} 번 중 ${step+1}번째 · ${rides[step].name}`:[minutes(leg.durationMinutes,false),fare(leg)].filter(Boolean).join(' · ');
  return `<button type="button" class="tc-head" data-tc="toggle" aria-expanded="${open}"><span class="tc-main"><strong>${h(place(leg.to))}까지</strong><span class="tc-sub">${h(status)}</span></span><span class="tc-side">${arrival(leg)?`<span class="tc-arrive">${arrival(leg)}</span>`:`<span class="tc-min">${minutes(leg.durationMinutes)}</span>`}<small>${label}</small></span></button>
   <div class="tc-track" style="--rides:${total}">${rides.map((r,i)=>`<button type="button" data-tc="step" data-tc-step="${i}" class="is-${step>i?'past':step===i?'now':'future'}" style="--line:${h(r.color)}" aria-label="${h(`${i+1}번째 ${r.name} · ${r.from}에서 ${r.to}`)}"><i></i><span class="tc-track-mark">${marks(r)}</span><span class="tc-track-name">${h(r.short)}</span></button>`).join('')}</div>${live}${open?bodyHtml(card):''}`;
 }
 function html(leg,index,{walkUrl=null}={}){
  const id=[leg.dayNumber||state.day,leg.variant||state.variant,index].join('-'),built=model(leg);
  if(!built.rides.length){
   const text=minutes(leg.durationMinutes||1,false),label=`${stationLabel(leg.from)}에서 ${stationLabel(leg.to)}까지 걸어서 ${text}`;
   cards.set(id,{id,leg,index,rides:[]});
   return `<div class="tc-walk" data-transit-card="${h(id)}" data-transit-leg="${index}"><button type="button" data-tc="map" aria-label="${h(label)} · 지도에서 보기">${icon('walk')}<span>걸어서 <b>${h(text)}</b></span><small>${h(leg.distanceLabel||distanceText(leg.distanceM))}</small></button>${walkUrl?`<a href="${h(walkUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${h(label)} 길찾기">길찾기</a>`:''}</div>`;
  }
  const saved=loadSteps()[id],card={id,leg,index,...built,step:Number.isInteger(saved)?Math.min(saved,built.rides.length):-1,open:!!view.get(id)?.open,panel:null};
  if(built.rides.length===1&&card.step<0)card.step=0;
  cards.set(id,card);
  return `${choiceHtml(leg)}<section class="tc-card${built.rides.length===1?' is-one':''}" data-transit-card="${h(id)}" data-transit-leg="${index}" aria-label="${h(place(leg.to))}까지 가는 길">${inner(card)}</section>`;
 }
 function paint(card,element,focus){
  view.set(card.id,{open:card.open});
  element.innerHTML=inner(card);
  for(const details of element.querySelectorAll('.tc-panel .departure-timetable'))details.open=true;
  if(card.panel!=null)RailDepartures.mountInline(document.querySelector('#stopList'));
  (focus&&element.querySelector(focus))?.focus({preventScroll:true});
 }
 function openMap(card){
  if(state.view==='overview')navigateScreen({day:card.leg.dayNumber,variant:card.leg.variant,view:'daily'});
  selectLeg(card.index,{showGoogle:true});
 }
 function click(event){
  const pick=event.target.closest?.('[data-leg-choice]');if(pick){choose(pick);return;}
  const button=event.target.closest?.('[data-tc]'),element=button?.closest('[data-transit-card]'),card=element&&cards.get(element.dataset.transitCard);if(!card)return;
  const action=button.dataset.tc,step=Number(button.dataset.tcStep);
  if(action==='map'){openMap(card);return;}
  if(action==='toggle'){card.open=!card.open;paint(card,element,'[data-tc=toggle]');return;}
  if(action==='panel'){card.panel=card.panel===step?null:step;paint(card,element,'[data-tc=panel]');return;}
  card.step=card.rides.length===1&&step<0?0:step;card.open=true;card.panel=null;saveStep(card.id,card.step);
  paint(card,element,'.tc-next,.tc-again,.tc-start');
  const now=element.querySelector('.is-now .tc-now,.tc-end');
  if(now&&(now.getBoundingClientRect().top<80||now.getBoundingClientRect().bottom>innerHeight-80))now.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
 }
 // Search results jump to a movement: open its card in the reading list.
 function reveal(index){
  const element=document.querySelector(`#stopList [data-transit-leg="${Number(index)}"]`),card=element&&cards.get(element.dataset.transitCard);if(!card)return null;
  if(card.rides.length&&!card.open){card.open=true;paint(card,element);}
  return element;
 }
 document.addEventListener('click',click);
 return {html,reveal,model,stopCount,statusUrl,applyChoices};
})();
