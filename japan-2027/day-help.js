'use strict';
// Trip-day help: last trains, a plan for running late, cards to show staff and what to do after losing a passport.
(function(root){
 const DAY=1440;
 const mins=t=>/^\d\d:\d\d$/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
 const night=t=>{const m=mins(t);return m===null?null:m<240?m+DAY:m;};
 const clock=m=>{const x=((Math.round(m)%DAY)+DAY)%DAY;return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');};
 const TRANSIT=['station','airport','bus'];
 function distance(a,b){const r=Math.PI/180,x=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2;return 12742000*Math.asin(Math.sqrt(x));}
 // Going straight past skipped places: never longer than the planned legs, otherwise a cautious walking or train estimate.
 function travel(day,legs,a,b){
  const stops=day.variants[0].stops,sum=legs.slice(a,b).reduce((n,l)=>n+(l.durationMinutes||0),0);
  if(b===a+1||[2,5].includes(day.n))return sum;
  const road=distance(stops[a],stops[b])*1.3,est=road<=1600?Math.ceil(road/70)+3:18+Math.ceil(road/1000/.42);
  return Math.min(sum,est);
 }
 // Things with a set time. A boat has a train alternative, so missing it is not a missed booking.
 function fixed(day,i){
  const s=day.variants[0].stops[i],last=i===day.variants[0].stops.length-1,end=night(s.end),start=night(s.start);
  const ride=(day.railOrders||[]).find(o=>s.kind==='station'&&o.departure?.time&&o.departure.time===s.end);
  if(ride)return {type:'train',at:mins(ride.departure.time)-5,until:mins(ride.departure.time),label:ride.service};
  const booking=s.diningBooking||s.visitBooking;
  if(booking&&booking.status==='confirmed'){const at=[booking.checkIn,booking.arrival?.slice(11,16)].map(mins).filter(Number.isFinite);if(at.length)return {type:'booking',at:Math.min(...at),begin:mins(booking.arrival?.slice(11,16))??Math.min(...at)};}
  if(s.kind==='event')return {type:'event',at:start};
  if(s.kind==='port'&&end!==null&&day.variants[0].stops[i+1]?.kind==='port')return {type:'boat',at:end-10,until:end};
  if(s.kind==='airport'&&last&&day.lastTrain?.airport)return {type:'airport',at:night(day.lastTrain.airport)};
  if(s.kind==='locker'||s.kind==='hotel'&&!last&&i>0)return {type:'must',at:null};
  return null;
 }
 function plan(day,legs,index,now){
  const stops=day.variants[0].stops,out=[],problems=[];let at=index,t=now,open=false;
  const planned=s=>{const a=night(s.start),b=night(s.end);return a!==null&&b!==null?Math.max(5,b-a):60;};
  const goals=[];for(let i=index+1;i<stops.length;i++){const f=fixed(day,i);if(f)goals.push({i,...f});}
  const lastIndex=stops.length-1;if(!goals.some(g=>g.i===lastIndex)&&lastIndex>index)goals.push({i:lastIndex,type:'home',at:day.lastTrain?.leaveBy?night(day.lastTrain.leaveBy):null});
  for(const goal of goals){
   if(goal.i<=at)continue;
   const options=[];for(let i=at+1;i<goal.i;i++)if(!TRANSIT.includes(stops[i].kind)&&stops[i].kind!=='port')options.push(i);
   const simulate=(keep,scale)=>{let here=at,time=t,total=0;const visits=[];for(const i of keep){time+=travel(day,legs,here,i);const open=night(stops[i].start);if(open!==null&&time<open)time=open;const full=planned(stops[i]),stay=Math.max(Math.min(10,full),Math.round(full*scale));visits.push({i,arrive:time,leave:time+stay,short:stay<full});time+=stay;total+=stay*(stops[i].kind==='food'?1.5:1);here=i;}
    // Home means leaving the last place before the last train; everything else means arriving on time.
    return {visits,time,arrive:time+travel(day,legs,here,goal.i),total};};
   const inTime=r=>goal.at===null||(goal.type==='home'?r.time:r.arrive)<=goal.at;
   let best=null;const count=Math.min(options.length,12),pool=options.slice(0,count);
   for(let mask=0;mask<1<<count;mask++){const keep=pool.filter((_,k)=>mask>>k&1);for(const scale of [1,.75,.5]){const r=simulate(keep,scale);if(!inTime(r))continue;if(!best||r.total>best.total||r.total===best.total&&r.visits.length>best.visits.length)best=r;if(!keep.length)break;}}
   const result=best||simulate([],1),kept=new Set(result.visits.map(v=>v.i));
   for(const i of options){const v=result.visits.find(v=>v.i===i);out.push(v?{kind:v.short?'short':'keep',name:stops[i].name,index:i,arrive:v.arrive,leave:v.leave}:{kind:'skip',name:stops[i].name,index:i});}
   const s=stops[goal.i],late=best||goal.type==='home'?0:Math.max(0,result.arrive-goal.at);
   if(goal.type==='boat'&&late){out.push({kind:'missed-boat',name:s.name,index:goal.i});t=result.time;at=kept.size?Math.max(...kept):at;continue;}
   const item={kind:late?'late':'fixed',type:goal.type,name:goal.label||s.name,index:goal.i,arrive:open?null:result.arrive,at:goal.at,late};out.push(item);if(goal.type==='event'&&!s.end)open=true; // no published end time
   if(late&&['booking','train','event','airport'].includes(goal.type))problems.push(item);
   at=goal.i;const begin=goal.begin??goal.at??result.arrive;
   t=goal.until?Math.max(goal.until,result.arrive):Math.max(result.arrive,begin)+(goal.type==='must'?10:planned(s));
  }
  return {items:out,problems};
 }
 const core={mins,night,clock,travel,fixed,plan};
 if(typeof module==='object'&&module.exports){module.exports=core;return;}
 const $=id=>document.getElementById(id),el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const link=(href,text)=>{const a=el('a',null,text);a.href=href;if(!href.startsWith('tel:')){a.target='_blank';a.rel='noopener noreferrer';}return a;};
 let current=null;
 function dialog(id,title){let d=$(id);if(!d){d=document.createElement('dialog');d.id=id;d.className='cc-dialog day-help-dialog';d.setAttribute('aria-labelledby',id+'Title');const head=el('header'),h=el('h2',null,title),x=el('button',null,'×');x.setAttribute('aria-label',title+' 닫기');h.id=id+'Title';x.type='button';x.onclick=()=>{d.close();RouteUI.release(d);};head.append(h,x);d.append(head,el('div','cc-dialog-body'));document.body.append(d);}const body=d.querySelector('.cc-dialog-body');body.replaceChildren();return {d,body};}
 const jst=()=>new Date(Date.now()+9*3600000).toISOString(),isToday=day=>jst().slice(0,10)==='2027-'+day.date.replace('/','-');
 function nowIndex(day){const m=night(jst().slice(11,16)),stops=day.variants[0].stops;let found=0;stops.forEach((s,i)=>{const a=night(s.start);if(a!==null&&a<=m)found=i;});return Math.min(found,stops.length-2);}
 function openLate(){
  const {day,legs}=current,{d,body}=dialog('lateDialog','늦었을 때'),stops=day.variants[0].stops,form=el('div','late-form');
  const where=el('select'),time=el('input'),out=el('div','late-result');out.setAttribute('role','status');time.type='time';time.required=true;
  stops.slice(0,-1).forEach((s,i)=>{const o=el('option',null,`${s.start||''} ${s.name}`.trim());o.value=i;where.append(o);});
  const today=isToday(day);where.value=String(today?nowIndex(day):0);
  const reset=()=>{const s=stops[Number(where.value)];time.value=today?jst().slice(11,16):clock((night(s.end)??night(s.start)??540)+30);};reset();
  const a=el('label',null,'지금 있는 곳'),b=el('label',null,'여기서 나가는 시각');a.append(where);b.append(time);form.append(a,b);body.append(form,out);
  const show=()=>{
   const now=night(time.value);if(now===null){out.replaceChildren(el('p',null,'시각을 넣어 주세요.'));return;}
   const r=plan(day,legs,Number(where.value),now),skip=r.items.filter(x=>x.kind==='skip'),children=[];
   children.push(el('p','late-summary'+(r.problems.length?' is-late':''),r.problems.length?`${r.problems.map(x=>`${x.name} ${x.late}분 늦어요`).join(' · ')}. 바로 연락하세요.`:skip.length?`${skip.length}곳을 건너뛰면 남은 예약에 다 맞아요.`:r.items.some(x=>x.kind==='short')?'건너뛸 곳 없이 조금씩 줄이면 돼요.':'그대로 가도 돼요.'));
   const list=el('ol','late-list');for(const x of r.items){const li=el('li','is-'+x.kind);
    li.append(el('b',null,{skip:'건너뛰기',keep:'그대로',short:'짧게',late:'늦음',fixed:{booking:'예약',train:'열차',event:'공연',airport:'공항',must:'들르기',home:'숙소'}[x.type],'missed-boat':'배 못 탐'}[x.kind]),el('span',null,x.name));
    const note=x.kind==='skip'?'':x.kind==='missed-boat'?'바샤미치역에서 전철로 요코하마역까지 가요.':x.kind==='fixed'||x.kind==='late'?x.arrive===null?'공연이 끝나면 막차 전에 출발해요.':`${clock(x.arrive)} 도착${x.at!==null&&x.type!=='home'?` · ${clock(x.at)}까지`:''}`:`${clock(x.arrive)}~${clock(x.leave)}`;if(note)li.append(el('small',null,note));list.append(li);}
   children.push(list);
   const next=r.items.find(x=>!['skip','missed-boat'].includes(x.kind));
   if(next){const s=stops[next.index];children.push(link(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=transit`,`${s.name}까지 길찾기 ↗`));}
   if(r.problems.length){const card=el('button','late-card','일본어로 "늦어요" 보여주기');card.type='button';card.onclick=()=>big(CARDS.find(c=>c[0]==='늦었을 때'));children.push(card);}
   children.push(el('p','day-help-note','건너뛰고 바로 가는 시간은 거리로 어림잡은 값이에요. 출발 전에 길찾기로 확인하세요.'));out.replaceChildren(...children);};
  where.onchange=()=>{reset();show();};time.oninput=show;show();RouteUI.showDialog(d);
 }
 const HOTEL='アパホテル&リゾート〈西新宿五丁目駅前タワー〉\n東京都渋谷区本町3-14-1';
 const CARDS=[
  ['택시로 숙소','こちらのホテルまでお願いします。\n'+HOTEL,'이 호텔까지 부탁드려요.'],
  ['예약했어요','予約しています。\n名前はパスポートをご確認ください。','예약했어요. 이름은 여권을 확인해 주세요.'],
  ['한 명이에요','一人です。入れますか。','한 명이에요. 들어갈 수 있나요?'],
  ['늦었을 때','予約の時間に遅れてしまいました。\nすみません。まだ大丈夫ですか。','예약 시간에 늦었어요. 죄송해요. 아직 괜찮나요?'],
  ['카드 되나요','クレジットカードは使えますか。','신용카드 되나요?'],
  ['PASMO 되나요','交通系ICカード（PASMO）は使えますか。','교통카드(PASMO) 되나요?'],
  ['계산할게요','お会計をお願いします。','계산 부탁드려요.'],
  ['짐 맡기기','荷物を預かってもらえますか。','짐을 맡아 주실 수 있나요?'],
  ['면세 되나요','免税できますか。','면세 되나요?'],
  ['포켓몬 카드','ポケモンカードのパックはありますか。\n一人いくつまで買えますか。','포켓몬 카드 팩 있나요? 한 명이 몇 개까지 살 수 있나요?'],
  ['배 뜨나요','17時10分のシーバスは運航しますか。\n横浜駅まで一枚お願いします。','17:10 시바스 운항하나요? 요코하마역까지 한 장 주세요.'],
  ['화장실','トイレはどこですか。','화장실 어디예요?'],
  ['일본어 못해요','日本語があまりできません。\nゆっくり話してください。','일본어를 잘 못해요. 천천히 말해 주세요.'],
  ['여권 분실','パスポートをなくしました。\n遺失届を出したいです。受理番号をください。','여권을 잃어버렸어요. 분실 신고를 하고 싶어요. 접수 번호를 주세요.'],
  ['몸이 아파요','体調が悪いです。病院に行きたいです。','몸이 아파요. 병원에 가고 싶어요.'],
  ['구급차','救急車を呼んでください。','구급차를 불러 주세요.']
 ];
 function big(card){const {d,body}=dialog('bigCardDialog','보여주기');const ja=el('p','big-card-ja',card[1]);ja.lang='ja';body.append(ja,el('p','big-card-ko',card[2]));RouteUI.showDialog(d);}
 function openCards(){
  const {d,body}=dialog('cardsDialog','일본어 카드'),stops=current.day.variants[0].stops,grid=el('div','card-grid');
  body.append(el('p','day-help-note','누르면 큰 글씨로 떠요. 그대로 화면을 보여주세요.'));
  for(const c of CARDS){const b=el('button',null,c[0]);b.type='button';b.append(el('small',null,c[2]));b.onclick=()=>big(c);grid.append(b);}body.append(grid,el('h3',null,'택시로 오늘 갈 곳'));
  const places=el('div','card-grid');for(const s of stops.filter((s,i)=>s.jp&&s.address&&/[ぁ-んァ-ヶ一-龠]/.test(s.address)&&s.kind!=='hotel'&&stops.findIndex(x=>x.name===s.name)===i)){const b=el('button',null,s.name);b.type='button';b.onclick=()=>big([s.name,`こちらまでお願いします。\n${s.jp}\n${s.address}`,s.name+'까지 부탁드려요.']);places.append(b);}
  if(places.children.length)body.append(places);else body.append(el('p','day-help-note','오늘은 주소가 등록된 곳이 없어요.'));RouteUI.showDialog(d);
 }
 function openHelp(){
  const {d,body}=dialog('helpDialog','긴급 연락·여권 분실'),row=(name,tel,note)=>{const li=el('li');li.append(el('b',null,name),link('tel:'+tel.replace(/[^+\d]/g,''),tel));if(note)li.append(el('small',null,note));return li;};
  const first=el('ul','help-list');first.append(row('경찰','110'),row('구급차·소방','119'),row('JNTO 여행자 상담','050-3816-2787','한국어 가능'));body.append(first,el('h3',null,'한국대사관'));
  const embassy=el('ul','help-list');embassy.append(row('영사과','03-3455-2601','평일 근무시간 · 여권 업무'),row('사건·사고 긴급','070-2153-5454','밤·휴일'),row('영사콜센터','+82-2-3210-0404','24시간'));body.append(embassy);
  const address=el('button','late-card','영사과 주소 일본어로 보여주기');address.type='button';address.onclick=()=>big(['영사과','こちらまでお願いします。\n駐日本国大韓民国大使館 領事部\n東京都港区南麻布1-7-32','한국대사관 영사과까지 부탁드려요.']);body.append(address,el('h3',null,'여권을 잃어버리면'));
  const steps=el('ol','help-steps');for(const t of ['가까운 파출소(交番)에 가서 분실 신고를 하고 접수증이나 접수 번호를 받아요.','영사과에 전화해서 필요한 서류와 갈 시각을 물어봐요. 여권 접수는 평일 09:00~16:00이고 주말·공휴일은 쉬어요.','접수증, 여권 사본, 신분증, 사진을 들고 영사과(미나미아자부 1-7-32)에서 긴급여권을 신청해요.','여행자보험에 분실 보상이 있으면 접수증과 영수증을 챙겨요.','1/14 카트는 여권 원본이 없으면 못 타고 환불도 안 돼요.'])steps.append(el('li',null,t));
  body.append(steps,link('https://overseas.mofa.go.kr/jp-ko/index.do','주일본 대한민국 대사관 ↗'),el('p','day-help-note','연락처 확인 2026.12.22. 바뀔 수 있으니 출국 전에 한 번 더 확인하세요.'));RouteUI.showDialog(d);
 }
 function render(day,legs){
  current={day,legs:legs||[]};const note=$('dayNote');if(!note)return;let box=$('dayHelp');if(!box){box=el('section','day-help');box.id='dayHelp';box.setAttribute('aria-label','막차와 도움');note.before(box);}
  box.replaceChildren();const last=day.lastTrain;
  if(last){const p=el('div','last-train');p.append(el('strong',null,last.airport?'공항 갈 때 늦어도':'막차'),el('b',null,last.airport?`${last.depart} ${last.station} 출발`:`${last.leaveBy}까지 나오기`),el('span',null,last.airport?`${last.route} · ${last.arrive} 도착`:`${last.station} ${last.depart} 출발 · ${last.route} · ${last.arrive} 도착`));if(last.note)p.append(el('small',null,last.note));if(last.taxi)p.append(el('small',null,`놓치면 택시 약 ${last.taxi.toLocaleString()}엔 (추정, 심야 할증 포함)`));box.append(p);}
  const bar=el('div','day-help-buttons');for(const [text,fn]of [[day.n<13?'늦었을 때':null,openLate],['일본어 카드',openCards],[day.rainPlan?'비 올 때':null,openRain],['긴급·여권 분실',openHelp]]){if(!text)continue;const b=el('button',null,text);b.type='button';b.onclick=()=>{b.focus({preventScroll:true});fn();};bar.append(b);}box.append(bar);
 }
 function openRain(){
  const plan=current.day.rainPlan;if(!plan)return;const {d,body}=dialog('rainDialog','비 올 때');
  body.append(el('p','day-help-note',plan.when+' 이렇게 바꿔요.'));
  for(const x of plan.items){const card=el('section','rain-item');card.append(el('small',null,x.skip+' 대신'),el('h3',null,x.go),el('p',null,x.text));const links=el('p','rain-links');if(x.map)links.append(link(x.map,'지도 ↗'));if(x.url)links.append(link(x.url,'공식 안내 ↗'));if(links.childNodes.length)card.append(links);body.append(card);}
  if(plan.note)body.append(el('p','day-help-note',plan.note));
  d.showModal();
 }
 const show=(kind,day,legs)=>{current={day,legs:legs||[]};({late:openLate,cards:openCards,help:openHelp,rain:openRain})[kind]();};
 window.DayHelp={render,show,dialog};
})(typeof window==='undefined'?globalThis:window);
