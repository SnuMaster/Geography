'use strict';
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{if(new URL(req.url,'http://localhost').pathname==='/japan-2027/index.html'){res.writeHead(308,{Location:'/japan-2027/'}).end();return;}const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}const target=fs.existsSync(file)&&fs.statSync(file).isDirectory()?path.join(file,'index.html'):file;fs.readFile(target,(e,b)=>{if(e){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','Cache-Control':'no-store'});res.end(b);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:1000}}),errors=[];
  await page.addInitScript(()=>{if(!localStorage.getItem('routebook-reservations-v1'))localStorage.setItem('routebook-reservations-v1',JSON.stringify({'flight-tokyo':{complete:true,ticket:{flight:'TW251'}},'flight-return-tokyo':{complete:true},'fuji-excursion':{complete:true,memo:'열차표 메모'},'nikko-pass-all-area':{complete:true}}));});
  page.on('pageerror',e=>errors.push(e.message));
  const sampleNumbers=[['fugetsu','DEMO-DINNER-1'],['fuji-excursion:outbound','DEMO-RAIL-1'],['fuji-excursion:return','DEMO-RAIL-2']];
  const importCode=Buffer.from(JSON.stringify(sampleNumbers)).toString('base64url');
  await page.goto('http://127.0.0.1:'+server.address().port+'/japan-2027/?day=1&variant=main#booking-numbers');
  await page.waitForFunction(()=>window.__routebook,null,{timeout:15000}).catch(async err=>{throw Error((await page.locator('#mapLoading').textContent().catch(()=>''))+' '+errors.join(' / '),{cause:err});});
  await page.waitForFunction(()=>window.__routebook.state.routeData.days['13-main'][0].parts[0].flightTrack?.flightNumber==='MM809');
  for(const [day,total,paid] of [[3,'0원 + 1,417 JP¥',[]],[5,'76,590원 + 356 JP¥',['38,295원','38,295원']],[8,'47,100원 + 3,978 JP¥',['23,200원 + 1,393 JP¥','23,900원 + 1,393 JP¥']]]){
   await page.evaluate(n=>__routebook.setDay(n),day);
   assert.equal(await page.locator('.day-glance strong').textContent(),total);
   assert.equal(await page.locator('.daily-rail-total strong').textContent(),total);
   assert.deepEqual((await page.locator('.daily-rail-fares li>b').allTextContents()).filter(value=>value.includes('원')),paid);
  }
  await page.evaluate(()=>__routebook.setDay(1));
  const saveNumbers=page.locator('#saveBookingNumberImport');
  await saveNumbers.waitFor();
  assert.equal(await page.evaluate(()=>CommandCenter.bookingNumber('fugetsu')),undefined);
  const numberInput=page.locator('#bookingNumberInput');
  await numberInput.fill('invalid-code');
  await saveNumbers.click();
  await page.locator('#bookingNumberStatus').filter({hasText:'가져오기 코드를 확인해 주세요.'}).waitFor();
  await numberInput.fill(importCode);
  await saveNumbers.click();
  const mealNumber=page.locator('#bookingDiningTable [data-booking-number="fugetsu"]');
  assert.equal(await mealNumber.locator('b').innerText(),'DEMO-DINNER-1');
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await mealNumber.click();
  await page.locator('#bookingNumberStatus').filter({hasText:'예약번호를 복사했어요.'}).waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'DEMO-DINNER-1');
  await page.locator('[data-booking-filter="all"]').click();
  assert.deepEqual(await page.locator('[data-booking-item="fuji-excursion"] .booking-number b').allTextContents(),['DEMO-RAIL-1','DEMO-RAIL-2']);
  assert.equal(await page.locator('#booking-ticket-fuji-excursion-outbound').isChecked(),false);
  const railFilter=page.locator('[data-booking-filter="rail"]'),statusFilter=page.locator('#bookingStatusFilter');
  await railFilter.click();
  assert.deepEqual(await page.locator('[data-booking-group]').evaluateAll(groups=>groups.map(group=>group.dataset.bookingGroup)),['rail']);
  const trains=page.locator('[data-booking-item="fuji-excursion"] .booking-train-list li');
  assert.equal(await trains.count(),2);
  assert.deepEqual(await trains.locator('time').allTextContents(),['09:30','11:28','17:41','19:48']);
  assert.deepEqual(await trains.locator('b').allTextContents(),['38,295원','38,295원']);
  const outbound=page.locator('#booking-ticket-fuji-excursion-outbound'),inbound=page.locator('#booking-ticket-fuji-excursion-return');
  const fujiCard=page.locator('#booking-item-fuji-excursion');
  await outbound.check();
  assert.equal(await inbound.isChecked(),false);
  assert.equal(await fujiCard.locator('.booking-kind').innerText(),'발권 1/2 확인');
  await inbound.check();
  assert.equal(await fujiCard.locator('.booking-kind').innerText(),'발권 확인 완료');
  await page.evaluate(()=>{
   __routebook.state.data.days.find(day=>day.date==='01/12').railOrders[0].departure.time='09:31';
   window.dispatchEvent(new Event('routebook:state'));
  });
  assert.equal(await outbound.isChecked(),false);
  assert.equal(await inbound.isChecked(),true);
  assert.deepEqual(await fujiCard.locator('.booking-number b').allTextContents(),['DEMO-RAIL-2']);
  assert.equal(await page.evaluate(()=>CommandCenter.storeBookingNumbers([['fuji-excursion:outbound','DEMO-RAIL-1']])),true);
  assert.equal(await page.evaluate(()=>CommandCenter.bookingNumber('fuji-excursion:outbound')),undefined);
  await fujiCard.getByRole('button',{name:'기존 예약번호 확인'}).click();
  assert.equal(await page.locator('#ccBookingNumber').inputValue(),'DEMO-RAIL-1');
  assert.match(await page.locator('#ccBookingSchedule').innerText(),/09:31.*기존 예약번호/);
  await page.evaluate(()=>{
   __routebook.state.data.days.find(day=>day.date==='01/12').railOrders[0].departure.time='09:30';
  });
  await page.locator('#ccSaveBooking').click();
  assert.match(await page.locator('#ccBookingSchedule').innerText(),/승차 일정이 바뀌었어요/);
  await page.locator('[data-cc-close="ccRecordsDialog"]').click();
  await page.locator('#bookingChecklistBtn').click();
  assert.equal(await outbound.isChecked(),true);
  await outbound.uncheck();
  await inbound.uncheck();
  await statusFilter.selectOption('done');
  assert.equal(await page.locator('[data-booking-item]').count(),0);
  await statusFilter.selectOption('pending');
  assert.equal(await page.locator('[data-booking-item]').count(),4);
  await page.evaluate(()=>{
   const storage=AccountRecords.storage,key='routebook-reservations-v1';
   const previous=storage.getItem(key);
   const prior=JSON.parse(previous);
   const trips=__routebook.state.data.days.find(day=>day.date==='01/15').railOrders;
   prior['nikko-express']={complete:true,orderSelection:JSON.stringify(trips.map(({date,service,departure,arrival,seat})=>[date,service,departure.time,arrival.time,seat]))};
   storage.setItem(key,JSON.stringify(prior));ReservationUI.reloadRecords();
   if(!ReservationUI.getAssistantBookings().find(item=>item.key==='nikko-express').confirmed)throw Error('Legacy round-trip completion was lost');
   storage.setItem(key,previous);ReservationUI.reloadRecords();
  });
  const ticketPhoto=page.locator('[data-reservation-photos="booking:fuji-excursion"]');
  await ticketPhoto.click();
  await page.locator('#reservationPhotoTitle').filter({hasText:'후지회유 왕복 지정석'}).waitFor();
  await page.locator('#reservationPhotoFile').setInputFiles({name:'rail-test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFMAAAAAASUVORK5CYII=','base64')});
  await page.locator('#reservationPhotoItems button').filter({hasText:'rail-test.png'}).waitFor();
  await page.locator('#reservationPhotoClose').click();
  await ticketPhoto.click();
  await page.locator('#reservationPhotoItems button').filter({hasText:'rail-test.png'}).waitFor();
  await page.locator('#reservationPhotoClose').click();
  await statusFilter.selectOption('all');
  await page.locator('[data-booking-filter="all"]').click();
  await page.locator('#closeBookingChecklist').click();
  assert.equal(await page.locator('#shellMore,#noticeBtn,#ccFilters').count(),0);
  const settings=page.locator('#shellTools #settingsBtn'),offlineSave=page.locator('#shellTools #offlinePackBtn');
  for(const button of [settings,offlineSave]){
   assert.equal(await button.evaluate(el=>{
    const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return r.width>=44&&r.height>=44&&r.right<=innerWidth&&el.contains(hit);
   }),true);
  }
  await settings.click();
  assert.equal(await page.locator('#mapSettings').isVisible(),true);
  await page.keyboard.press('Escape');
  assert.equal(await settings.evaluate(el=>el===document.activeElement),true);
  await offlineSave.click();
  assert.equal(await page.locator('#offlinePackDialog').isVisible(),true);
  await page.locator('#offlinePackClose').click();
  assert.equal(await offlineSave.locator('svg').count(),1);
  const sidebar=page.locator('#ccSidebarToggle');
  const sidebarWasClosed=await sidebar.getAttribute('aria-expanded')==='false';
  if(sidebarWasClosed)await sidebar.click();
  assert.equal(await page.locator('#daySearch,#cityFilters,#shellTabMemo,#ccCalendar').count(),0);
  assert.deepEqual(await page.locator('.shell-side-tabs [role="tab"]').allTextContents(),['원본 일정','주요 정보']);
  const originalTab=page.locator('#shellTabToday'),infoTab=page.locator('#shellTabInfo');
  await originalTab.press('ArrowRight');
  assert.equal(await infoTab.getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('#shellInfo').isVisible(),true);
  await infoTab.press('ArrowRight');
  assert.equal(await originalTab.getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('#shellDateDock [data-day]').count(),13);
  const airportDescription=page.locator('#stopList .stop-card').filter({hasText:'대구국제공항'}).first().locator('.stop-desc');
  const airportLayout=()=>airportDescription.evaluate(el=>{
   const style=getComputedStyle(el);
   const range=document.createRange();
   range.selectNodeContents(el);
   return {clamp:style.webkitLineClamp,lines:range.getClientRects().length,scrollHeight:el.scrollHeight,height:el.clientHeight};
  });
  async function assertAirportTextFits(){
   const {clamp,lines,scrollHeight,height}=await airportLayout();
   assert.equal(clamp,'none');
   assert.ok(lines>=2&&scrollHeight<=height+1,`Airport description at ${page.viewportSize().width}px has ${lines} lines and ${height}px for ${scrollHeight}px of text`);
  }
  await assertAirportTextFits();
  if(width===1440){
   const fullSize=page.viewportSize();
   await page.setViewportSize({width:816,height:620});
   await page.waitForSelector('body[data-viewport="fold"]');
   await assertAirportTextFits();
   await page.locator('#ccDaySelect').selectOption('3');
   const rail=page.locator('#stopList [data-itinerary-train-leg="1"]');
   const wrapCount=nodes=>nodes.map(node=>{
    const range=document.createRange();
    range.selectNodeContents(node);
    return range.getClientRects().length;
   });
   const names=rail.locator('.itinerary-train-name');
   assert.deepEqual(await names.allTextContents(),['도에이 오에도선','→ JR 주오선 쾌속']);
   assert.deepEqual(await names.evaluateAll(wrapCount),[1,1]);
   const closedWidth=(await rail.boundingBox()).width;
   await rail.locator('.itinerary-train-summary').click();
   assert.ok((await rail.boundingBox()).width>closedWidth,'Open rail board uses the timetable width');
   const board=rail.locator('.compact-station').first(),values=board.locator('.compact-metrics b');
   assert.equal(await board.locator('.compact-line > strong').textContent(),'도에이 오에도선');
   assert.ok((await board.locator('.compact-line > strong').evaluateAll(wrapCount))[0]<=2);
   assert.deepEqual(await values.allTextContents(),['1.5 km','178 JP¥']);
   assert.deepEqual(await values.evaluateAll(wrapCount),[1,1]);
   assert.equal(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   await page.setViewportSize(fullSize);
   await page.waitForSelector('body[data-viewport="desktop"]');
  }
  await page.locator('#ccDaySelect').selectOption('1');
  const dailyRows=page.locator('#stopList :is([data-itinerary-stop],[data-expense-leg])');
  const expectedRows=await page.evaluate(()=>2*__routebook.getStops().length-1);
  assert.equal(await dailyRows.count(),expectedRows);
  assert.equal(await dailyRows.locator(':scope > .itinerary-expense input:visible').count(),expectedRows);
  const firstDayRail='[data-expense-leg="4"] > .itinerary-expense';
  assert.equal(await page.locator(firstDayRail).getAttribute('data-currency'),'JPY');
  assert.equal(await page.locator('[data-expense-leg="1"] > .itinerary-expense').getAttribute('data-currency'),'KRW');
  assert.equal(await page.locator('[data-expense-leg="3"] > .itinerary-expense').getAttribute('data-currency'),'KRW');
  const hotelCost=page.locator('#stop-4 > .itinerary-expense');
  await hotelCost.locator('input').fill('980');
  await hotelCost.locator('[type=submit]').click();
  assert.match(await hotelCost.locator('.itinerary-expense-saved').innerText(),/980 JP¥/);
  await page.locator('#shellBudget').click();
  await page.locator('#expenseDailyBody [data-edit-expense]').click();
  assert.equal(await page.locator('#expenseStayRange').isVisible(),false);
  await page.locator('#expenseAmount').fill('0');
  await page.locator('#kisekiRecordExpense').click();
  assert.deepEqual(await page.evaluate(()=>TravelAssistant.getPersonal().expenses.map(e=>[e.day,e.category,e.amount,e.allocation])),[[1,'숙박비',0,undefined]]);
  await page.locator('#expenseClose').click();
  await page.locator('#ccDaySelect').selectOption('7');
  const timetable=page.locator('#stopList');
  const dinner=timetable.locator('.stop-card').filter({hasText:'츠루하시 후게츠 오다이바점'});
  assert.equal(await dinner.locator('.place-map').isVisible(),true);
  assert.equal(await dinner.locator('[data-reservation-photos]').isVisible(),true);
  assert.equal(await dinner.locator('details').count(),0);
  const firstTime=timetable.locator('.stop-time').first(),firstPlace=timetable.locator('.stop-name').first();
  const [timeBox,placeBox]=await Promise.all([firstTime.boundingBox(),firstPlace.boundingBox()]);
  assert.ok(timeBox.x<placeBox.x&&Math.abs(timeBox.y-placeBox.y)<2,'Time and place share a timetable row');
  const cruiseNumber='[aria-label="역 번호 U08"]';
  const cruiseTrain=timetable.locator('[data-itinerary-train-leg]').filter({has:page.locator(cruiseNumber)});
  const cruiseStation=cruiseTrain.locator(cruiseNumber);
  assert.equal(await cruiseStation.isVisible(),false);
  await cruiseTrain.locator('summary.itinerary-train-summary').click();
  assert.equal(await cruiseStation.isVisible(),true);
  assert.equal(await cruiseTrain.getByText('자료 정보',{exact:true}).count(),0);
  assert.doesNotMatch(await cruiseTrain.innerText(),/공개 시간표 참고|여행일 미검증|지연 미반영/);
  assert.ok(await cruiseTrain.locator('.departure-timetable > summary').count());
  assert.equal(await cruiseTrain.getByRole('link',{name:/Google 지도 대중교통/}).isVisible(),true);
  assert.equal(await page.locator('#itineraryScroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await cruiseTrain.locator('summary.itinerary-train-summary').click();
  assert.equal(await cruiseStation.isVisible(),false);
  const overviewButton=page.locator('#overviewView');
  await overviewButton.evaluate(button=>button.click());
  const routeLines=page.locator('#map [data-route-day]');
  const allLines=await routeLines.count();
  assert.ok(allLines>100);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__routebook?.state.view==='overview'&&document.querySelector('#kisekiSelectedRoute'));
  assert.equal(await overviewButton.getAttribute('aria-pressed'),'true');
  assert.equal(await routeLines.count(),allLines);
  if(await sidebar.getAttribute('aria-expanded')==='false')await sidebar.click();
  const overview=page.locator('#overviewTimetable');
  const dates=overview.locator('[data-overview-timetable-day]');
  assert.equal(await dates.count(),13);
  const overviewTimes=await dates.evaluateAll(groups=>groups.map(group=>[...group.querySelectorAll('.overview-timetable-stop .stop-time')].map(time=>time.textContent)));
  const plannedTimes=await page.evaluate(()=>__routebook.state.data.days.map(day=>MapPlan.variant(day,__routebook.state.selectedVariantByDay).stops.map(stop=>stop.time)));
  assert.deepEqual(overviewTimes,plannedTimes);
  assert.equal(await dates.first().locator('summary').first().isVisible(),true);
  const firstDay=dates.first();
  await firstDay.locator(':scope>summary').click();
  const overviewRailCost=firstDay.locator(firstDayRail);
  await overviewRailCost.locator('input').fill('400');
  await overviewRailCost.locator('[type=submit]').click();
  assert.match(await overviewRailCost.locator('.itinerary-expense-saved').innerText(),/400 JP¥/);
  assert.match(await firstDay.locator('[data-itinerary-stop="4"] .itinerary-expense-saved').innerText(),/0 JP¥/);
  assert.equal(await firstDay.evaluate(el=>el.open),true);
  assert.equal(await page.evaluate(()=>__routebook.state.day),7);
  const emptyDay=dates.nth(1),odaibaDay=dates.nth(6),returnDay=dates.last();
  await emptyDay.locator(':scope>summary').click();
  assert.equal(await emptyDay.getByText('이날은 비워뒀어요.').isVisible(),true);
  assert.equal(await emptyDay.locator('.itinerary-expense').count(),0);
  await returnDay.locator(':scope>summary').click();
  assert.match(await returnDay.locator('.overview-timetable-stop').first().textContent(),/00:00~01:55/);
  const returnWalkCost=returnDay.locator('[data-expense-leg="3"] > .itinerary-expense');
  await returnWalkCost.waitFor();
  assert.equal(await returnWalkCost.getAttribute('data-currency'),'JPY');
  await odaibaDay.locator(':scope>summary').click();
  const [overviewTimeBox,overviewPlaceBox]=await Promise.all(['.stop-time','.stop-name'].map(selector=>odaibaDay.locator(selector).first().boundingBox()));
  assert.ok(overviewTimeBox.x<overviewPlaceBox.x&&Math.abs(overviewTimeBox.y-overviewPlaceBox.y)<2,'Overview time and place share a timetable row');
  const overviewTrain=odaibaDay.locator('[data-itinerary-train-leg]').filter({has:page.locator(cruiseNumber)});
  await overviewTrain.locator('.itinerary-train-summary').click();
  assert.equal(await overviewTrain.getByRole('link',{name:/Google 지도 대중교통/}).isVisible(),true);
  await page.evaluate(()=>__routebook.map.setView([35.627,139.773],13,{animate:false}));
  await page.waitForSelector('#mapTitle [data-overview-day="7"]');
  assert.equal(await overviewTrain.locator('[aria-label="역 번호 U08"]').isVisible(),true);
  assert.equal(await page.locator('#itineraryScroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await odaibaDay.getByRole('button',{name:'이 날짜 전체 일정 열기'}).click();
  await page.waitForFunction(()=>__routebook.state.view==='daily'&&__routebook.state.day===7);
  await page.locator('#ccDaySelect').selectOption('1');
  const dailyRailCost=page.locator(firstDayRail);
  assert.match(await dailyRailCost.locator('.itinerary-expense-saved').textContent(),/400 JP¥/);
  await dailyRailCost.locator('[data-expense-edit]').click();
  await dailyRailCost.locator('input').fill('500');
  await dailyRailCost.locator('[type=submit]').click();
  assert.deepEqual(await page.evaluate(()=>TravelAssistant.getPersonal().expenses.filter(e=>e.itinerary?.type==='leg').map(e=>[e.day,e.amount,e.currency])),[[1,500,'JPY']]);
  if(sidebarWasClosed)await sidebar.click();
  const geo=await page.evaluate(()=>{
   const [a,b]=__routebook.getLeg(2).parts[0].coords;
   return [a,a.map((x,i)=>x+(b[i]-x)/3)].map(([latitude,longitude])=>({latitude,longitude,accuracy:8}));
  });
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation(geo[0]);
  await page.locator('#locationBtn').click();
  await page.waitForFunction(p=>RouteLocation.getFix()?.lat===p.latitude,geo[0]);
  await page.context().setGeolocation(geo[1]);
  await page.waitForFunction(p=>Object.values(__routebook.map._layers).some(layer=>{
   if(!layer.getElement?.()?.classList.contains('gps-location-marker'))return false;
   const dot=layer.getLatLng();
   return dot.lat===p.latitude&&dot.lng===p.longitude;
  }),geo[1]);
  await page.locator('#locationSettings summary').click();
  await page.locator('#locationStop').click();
  assert.equal(await page.locator('.gps-location-marker').count(),0);
  await page.locator('#bookingChecklistBtn').evaluate(el=>el.click());
  const bookingCheck=await page.evaluate(()=>{
   const item=document.querySelector('[data-booking-item="fuji-excursion"]'),date=item?.querySelector('.booking-date')?.textContent||'';
   if(!date.includes('1/12'))throw Error('Wrong visible Fuji date '+date);
   const next=[...document.querySelectorAll('#bookingNextActions [data-booking-review]')].map(el=>el.dataset.bookingReview);
   if(next.slice(0,4).join(',')!=='matsumotoro,fuji-excursion,nikko-express,shibuya-sky')throw Error('Dated booking actions out of order: '+next);
   if(next.length!==16||['flight-tw251-20270108','flight-mm809-20270120','airport-bus-back-0650','travel-insurance','japan-travel-sim'].some(key=>!next.includes(key)))throw Error('Incomplete booking missing from next actions: '+next);
   if(document.querySelectorAll('[data-booking-item="fuji-excursion"]').length!==1)throw Error('Fuji booking is duplicated');
   const show=document.querySelector('[data-booking-item="shelter-start-here-again"]');
   if(!show?.textContent.includes('18:00 입장 · 18:30 공연')||!/3,840(?:엔|\s*JP¥) 결제 완료/.test(show.textContent)||!show.querySelector('a[href="https://livepocket.jp/mytickets"]')||!show.querySelector('[data-booking-complete]').checked)throw Error('Missing paid SHELTER concert ticket');
   const originalNow=Date.now;
   try{Date.now=()=>Date.parse('2026-12-12T10:01:00+09:00');ReservationUI.renderChecklist();
    if(!document.querySelector('[data-booking-item="fuji-excursion"] .booking-kind').textContent.includes('발권 확인 필요'))throw Error('Opening did not promote the Fuji request to ticket check');
    if(!document.querySelector('[data-booking-item="nikko-express"] .booking-kind').textContent.includes('공식 판매 대기 중'))throw Error('Nikko status changed before opening');
   }finally{Date.now=originalNow;ReservationUI.renderChecklist();}

   const fuji=document.querySelector('[data-booking-item="fuji-excursion"]'),railGroup=fuji.closest('.booking-group'),nikko=railGroup.querySelector('[data-booking-item="nikko-express"]');
   if(railGroup.dataset.bookingGroup!=='rail'||!document.querySelector('[data-booking-group="food"] [data-booking-item="luvfish"]'))throw Error('Rail and dining must be in their own groups in the combined view');
   if(!fuji.querySelector('a[href*="eki-net.com"]')||!nikko.querySelector('a[href="https://tobu-japantrip-tickets.com/"]'))throw Error('Missing direct railway booking links');
   if(!fuji.textContent.includes('12/12 10:00')||!nikko?.textContent.includes('12/15 09:00'))throw Error('Missing rail sale openings');
   if(!fuji.textContent.includes('공식 판매 대기 중')||!nikko.textContent.includes('공식 판매 대기 중')||!fuji.textContent.includes('결제 화면 합계 76,590원')||(fuji.textContent.match(/38,295원/g)||[]).length!==2||!nikko.textContent.includes('47,100원'))throw Error('Pending rail orders are missing');
   if(fuji.querySelector('input').checked||nikko.querySelector('input').checked)throw Error('Pending rail ticket was marked confirmed');
   if(fuji.querySelector('[data-booking-memo]').value!=='열차표 메모')throw Error('Existing railway booking memo disappeared');
   const pass=document.querySelector('[data-booking-item="nikko-maas-chuzenji-kegon"]');
   if(!pass||!/4,350(?:엔|\s+JP¥)/.test(pass.textContent)||!pass.textContent.includes('기타센주')||pass.querySelector('[data-booking-complete]').checked)throw Error('Wrong optional Nikko MaaS purchase card');
   if(document.querySelector('[data-booking-item="nikko-pass-all-area"]'))throw Error('Old All Area pass remained in the checklist');
   pass.querySelector('[data-booking-complete]').click();
   const changed=ReservationUI.getAssistantBookings();
   if(!changed.find(x=>x.key==='nikko-maas-chuzenji-kegon').confirmed||changed.find(x=>x.key==='nikko-express').confirmed)throw Error('Nikko MaaS completion changed the train reservation');
   document.querySelector('[data-booking-item="nikko-maas-chuzenji-kegon"] [data-booking-complete]').click();
   const insurance=document.querySelector('[data-booking-item="travel-insurance"]');
   const sim=document.querySelector('[data-booking-item="japan-travel-sim"]');
   const nex=document.querySelector('[data-booking-item="narita-express-outbound"]');
   if(!insurance?.textContent.includes('1/8~1/20')||!sim?.textContent.includes('유심·eSIM')||!nex?.textContent.includes('나리타 T2 지하 1층'))throw Error('Missing travel preparation checklist items');
   if(!nex.textContent.includes('신주쿠 도착 5번 승강장'))throw Error('Missing N’EX booking platform');
   if([insurance,sim,nex].some(el=>el.querySelector('[data-booking-complete]').checked))throw Error('Travel preparation was marked complete');
   insurance.querySelector('[data-booking-complete]').click();
   const prep=ReservationUI.getAssistantBookings();
   if(!prep.find(x=>x.key==='travel-insurance').confirmed||prep.find(x=>x.key==='japan-travel-sim').confirmed)throw Error('Travel insurance completion was not independent');
   document.querySelector('[data-booking-item="travel-insurance"] [data-booking-complete]').click();
   document.querySelector('[data-booking-jump="narita-express-outbound"]').click();
   const trainCard=document.querySelector('[data-leg="3"].search-highlight')?.closest('[data-itinerary-train-leg]');
   if(!trainCard?.getAttribute('aria-label')?.includes('나리타 익스프레스'))throw Error('N’EX booking jump failed');
   document.getElementById('bookingChecklistBtn').click();
   const onSite=document.querySelector('#bookingOnSite');
   onSite.querySelector('summary').click();
   if(!onSite.open||!onSite.textContent.includes('TOURIST PASMO')||onSite.textContent.includes('로프웨이')||onSite.querySelector('input'))throw Error('Wrong on-site purchase guide');
   const dining=document.querySelector('#bookingWalkInDining');
   dining.querySelector('summary').click();
   if(!dining.open||!dining.textContent.includes('왕푸징')||dining.textContent.includes('무기토로')||dining.querySelector('input'))throw Error('Wrong walk-in dining guide');
   const bebuya=document.querySelector('[data-booking-item="bebuya-shibuya"]');
   if(!bebuya?.textContent.includes('1/17 · 18:45 · 3인 · 타베로그')||!bebuya.querySelector('a[href*="tabelog.com"]')||!bebuya.querySelector('[data-booking-jump]')||!bebuya.querySelector('[data-booking-complete]').checked)throw Error('Wrong BEBU-YA booking');
   if(document.querySelector('[data-booking-item="benoit-aoyama"]'))throw Error('The incorrect restaurant remained in the checklist');
   bebuya.querySelector('[data-booking-complete]').click();
   if(ReservationUI.getAssistantBookings().find(x=>x.key==='bebuya-shibuya')?.confirmed)throw Error('BEBU-YA checklist override did not save');
   document.querySelector('[data-booking-item="bebuya-shibuya"] [data-booking-complete]').click();
   document.getElementById('booking-ticket-fuji-excursion-outbound').click();
   if(ReservationUI.getAssistantBookings().find(x=>x.key==='fuji-excursion')?.confirmed)throw Error('One ticket incorrectly completed the round trip');
   document.getElementById('booking-ticket-fuji-excursion-return').click();
   if(!document.querySelector('#bookingOnSite').open)throw Error('On-site guide closed after checking a booking');
   if(!document.querySelector('#bookingWalkInDining').open)throw Error('Dining guide closed after checking a booking');
   if(!ReservationUI.getAssistantBookings().find(x=>x.key==='fuji-excursion')?.confirmed)throw Error('New booking completion did not save');
   document.getElementById('booking-ticket-fuji-excursion-outbound').click();
   document.getElementById('booking-ticket-fuji-excursion-return').click();
   let jump=null;const fn=e=>jump=e.detail;window.addEventListener('routebook:booking-jump',fn);
   document.querySelector('[data-booking-jump="fuji-excursion"]').click();window.removeEventListener('routebook:booking-jump',fn);
   return jump;
  });assert.equal(bookingCheck?.day,5);assert.equal(bookingCheck?.stop,'가와구치코역');
  await page.waitForFunction(()=>window.__routebook.state.day===5);
  await page.locator('#bookingChecklistBtn').evaluate(el=>el.click());
  const result=await page.evaluate(()=>{const r=window.__routebook,b=r.state;
   if(b.data.version!=='20261206-kiseki-shimokitazawa-vintage-1')throw Error('Old snapshot loaded');
   const bookings=ReservationUI.getAssistantBookings(),by=Object.fromEntries(bookings.map(x=>[x.key,x]));
   if(by['fuji-excursion']?.day!==5||by['nikko-express']?.day!==8)throw Error('Wrong booking dates');
   if(by['fuji-excursion'].status!=='공식 판매 대기 중'||by['nikko-express'].status!=='공식 판매 대기 중')throw Error('Wrong rail request status');
   if(bookings.some(x=>/hakone|ishikawa/.test(x.key)))throw Error('Retired booking remains');
   const sushi=document.querySelector('[data-booking-item="sushiden"]'),okkon=document.querySelector('[data-booking-item="okkon"]');
   if(!sushi?.querySelector('.booking-date')?.textContent.includes('1/16 · 18:00')||document.querySelector('[data-booking-item="ibuki"]'))throw Error('Wrong Ginza dinner reservation');
   if(!okkon?.textContent.includes('1/18 · 18:30')||!okkon.querySelector('a[href*="ikyu.com"]'))throw Error('Missing Yokohama dinner reservation');
   if(by['kabukiza-tsuchigumo']||document.querySelector('[data-booking-item="kabukiza-tsuchigumo"]'))throw Error('Removed Kabuki booking still shown');
   for(const key of ['luvfish','ikinoya','fugetsu','sushiden','bebuya-shibuya','okkon']){
    if(!by[key]?.confirmed||!document.querySelector('[data-booking-complete="'+key+'"]').checked)throw Error('Confirmed dining reservation missing: '+key);
   }
   if(by.kurofunetei?.confirmed||by.kurofunetei?.status!=='예약 요청 · 승인 대기'||by.kurofunetei?.time!=='2027-01-13T11:30')throw Error('Dining request state is wrong');
   document.querySelector('[data-booking-filter="food"]').click();
   const checkDiningCount=expected=>{
    const label=[...document.querySelectorAll('.dining-status-summary dt')].find(dt=>dt.textContent==='예약 확인 필요');
    if(label?.nextElementSibling?.textContent!==expected+'곳')throw Error('Unconfirmed dining reservations were omitted');
   };
   checkDiningCount(1);
   const now=Date.now;
   try{Date.now=()=>Date.parse('2026-12-11T12:00:00+09:00');ReservationUI.renderChecklist();checkDiningCount(2);}
   finally{Date.now=now;ReservationUI.renderChecklist();}
   const diningTable=document.getElementById('bookingDiningTable'),cancellations=document.getElementById('bookingDiningCancellation');
   const jan13Lunches=[...diningTable.tBodies[0].rows].filter(row=>row.cells[0].textContent==='01/13'&&row.cells[1].textContent==='점심');
   if(jan13Lunches.length!==1||jan13Lunches[0].cells[2].textContent!=='쿠로후네테이')throw Error('Jan 13 should only show Kurofunetei for lunch');
   const jan13Evening=[...diningTable.tBodies[0].rows].filter(row=>row.cells[0].textContent==='01/13'&&['저녁','술 한잔'].includes(row.cells[1].textContent));
   if(jan13Evening.length!==2||!jan13Evening[0].cells[2].textContent.includes('규카츠 아오나')||!jan13Evening[1].cells[2].textContent.includes('카무덴'))throw Error('Jan 13 dinner and pub visit are wrong');
   const lastDinner=[...diningTable.querySelectorAll('tbody tr')].find(row=>row.cells[0].textContent==='01/19'&&row.cells[1].textContent==='저녁');
   if(lastDinner?.cells[2].textContent!=='Bistrot À bientôt'||!lastDinner.cells[4].textContent.includes('예약 확인 전')||!cancellations.textContent.includes('1/13 13:00 이전'))throw Error('Missing dining overview or cancellation terms');
   if(diningTable.querySelectorAll('[data-dining-state="confirmed"]').length!==6)throw Error('Dining overview did not count the confirmed bookings');
   const ginzaLunch=[...diningTable.tBodies[0].rows].find(row=>row.cells[2].textContent.includes('오코메토 오카즈'));
   if(!ginzaLunch||!ginzaLunch.cells[3].textContent.includes('치킨 난반')||ginzaLunch.cells[4].textContent!=='현장 방문'||diningTable.textContent.includes('긴자 카시와'))throw Error('Old Ginza lunch remained on the active dining plan');
   const arrivalDinner=[...diningTable.tBodies[0].rows].find(row=>row.cells[0].textContent==='01/08'&&row.cells[1].textContent==='저녁');
   if(!arrivalDinner?.cells[2].textContent.includes('오모이데 요코초')||arrivalDinner.cells[4].textContent!=='현장 방문')throw Error('Missing arrival-day walk-in dinner');
   if(arrivalDinner.previousElementSibling?.cells[1].textContent!=='점심')throw Error('Arrival-day meals out of order');
   const previous=document.querySelector('[data-booking-item="ginzakashiwa"]');
   if(by.ginzakashiwa.confirmed||by.ginzakashiwa.status!=='기존 예약 · 취소 확인'||!previous.textContent.includes('1/13까지 권장')||!previous.textContent.includes('샐러드 + 차완무시'))throw Error('Previous Ginza reservation still needs a cancellation follow-up');
   const cancellation=()=>document.querySelector('[data-booking-item="ginzakashiwa"]');
   cancellation().querySelector('[data-booking-complete]').click();
   if(cancellation().querySelector('.booking-kind').textContent!=='취소 확인 완료'||!cancellation().querySelector('.booking-content>p').textContent.includes('취소를 확인했어요'))throw Error('Cancellation status and instructions contradict each other');
   cancellation().querySelector('[data-booking-complete]').click();
   const oldPhoto=previous.querySelector('[data-reservation-photos]');
   if(!oldPhoto||!ReservationUI.photoOwners(oldPhoto.dataset.reservationPhotos).includes('booking:ginzakashiwa'))throw Error('Previous reservation photos were disconnected');
   const confirmedDetails=[
    ['fugetsu','츠루하시 후게츠 오다이바점',['금연 테이블석','당일 현장 결제','최대 2시간 이용']],
    ['sushiden','긴자 스시 덴',['【上】 덴 오마카세 코스','카운터석']],
    ['okkon','웃콘',['흑모와규 스키야키 정식 (저녁 한정)','테이블석']]
   ];
   for(const [key,name,expected] of confirmedDetails){
    const row=[...diningTable.tBodies[0].rows].find(row=>row.cells[2].textContent===name);
    const card=document.querySelector(`[data-booking-details="${key}"] .booking-details`);
    if(!expected.every(text=>row?.cells[4].textContent.includes(text)&&card?.textContent.includes(text)))throw Error('Missing confirmation details: '+key);
   }
   document.querySelector('[data-booking-filter="all"]').click();
   const skytree=document.querySelector('[data-booking-item="skytree"]');
   if(skytree||document.querySelector('[data-booking-item="zutomayo"]'))throw Error('Wrong Jan 18 bookings');
   for(const [key,expected] of [['flight-tw251-20270108','TW251'],['flight-mm809-20270120','MM809'],['airport-bus-back-0650','06:50']]){
    const text=document.querySelector('[data-booking-item="'+key+'"]')?.textContent||'';
    if(!text.includes(expected))throw Error('New booking missing '+key);
   }
   const bus=document.querySelector('[data-booking-item="airport-bus-back-0650"]');
   if(!bus.textContent.includes('07:20편 또는 08:00편'))throw Error('Missing airport bus backups in reservations');
   document.querySelector('[data-booking-jump="bebuya-shibuya"]').click();
   const dinner=r.getStops().findIndex(s=>s.planKey==='bebuya');
   if(r.state.day!==10||dinner<0||r.state.selected!==dinner)throw Error('BEBU-YA booking jump failed');
   if(!r.map.getContainer().querySelector('.leaflet-marker-icon[title*="BEBU-YA"]'))throw Error('Missing BEBU-YA map pin');
   document.getElementById('bookingChecklistBtn').click();
   const oldFlight=document.querySelector('[data-booking-item="flight-tw251-20270108"]');
   if(oldFlight.querySelector('input').checked||oldFlight.querySelector('.booking-ticket-fields'))throw Error('Old booking checkout migrated to the new flight');
   document.querySelector('[data-booking-jump="flight-mm809-20270120"]').click();
   if(r.state.day!==13||!document.querySelector('[data-leg="1"].search-highlight')?.textContent.includes('MM809'))throw Error('Return flight booking jump failed');
   r.setDay(1);
   if(r.getStops()[0]?.name!=='대구국제공항'||r.getLeg(1).parts[0].mode!=='flight')throw Error('Private origin remains in the public itinerary');
   r.selectLeg(1);
   if(!r.map._popup?.getElement()?.textContent.includes('1/8 11:10'))throw Error('Outbound flight schedule missing');
   if(!r.map._popup.getElement().querySelector('.airline-trinity')||!document.querySelector('#stopList [data-leg="1"] .airline-trinity'))throw Error('Missing Trinity logo');
   r.map.closePopup();
   r.selectLeg(3);
   const nexOrder=r.map._popup?.getElement()?.querySelector('[data-rail-order]')?.textContent||'';
   if(!/나리타 익스프레스 32호.*15:18.*16:41.*출발 승강장 1번.*도착 승강장 5번/s.test(nexOrder))throw Error('Wrong N’EX map reservation');
   r.map.closePopup();
   const pasmo=r.getStops().findIndex(s=>s.visitLabel==='TOURIST PASMO 구매');
   const pasmoPin=r.map.getContainer().querySelector('.leaflet-marker-icon[title*="TOURIST PASMO"]');
   if(pasmo<0||!pasmoPin)throw Error('Missing Tourist PASMO station pin');
   document.querySelector('#stopList [data-stop="'+pasmo+'"]').click();
   const pasmoPopup=r.map._popup?.getElement(),floorMap=pasmoPopup?.querySelector('a[href$="img_map_narita_2-3sta.webp"]');
   if(!pasmoPopup?.textContent.includes('SKYLINER & KEISEI INFORMATION CENTER')||!floorMap?.textContent.includes('B1 판매 위치 지도'))throw Error('Missing PASMO counter or floor map');
   r.map.closePopup();
   r.setDay(6);
   const uenoDay=document.querySelector('#stopList')?.textContent||'',museumPin=name=>r.map.getContainer().querySelector(`.leaflet-marker-icon[title*="${name}"]`);
   if(!/10:40.*아메요코.*11:30.*쿠로후네테이.*13:00.*아키하바라 라디오회관.*친구 선물/s.test(uenoDay)||/도쿄국립박물관|에도도쿄박물관|시장과 점심/.test(uenoDay))throw Error('Wrong Ueno and Akihabara schedule');
   if(museumPin('도쿄국립박물관 본관')||museumPin('에도도쿄박물관'))throw Error('Obsolete museum map marker');
   const lunchRide=r.getLeg(3).parts.find(p=>p.mode==='rail');
   if(lunchRide?.lineId!=='JR-East.Yamanote'||lunchRide.fromCode!=='JY04'||lunchRide.toCode!=='JY03')throw Error('Wrong direct train from Ueno lunch');
   if(!/18:40.*19:30.*포켓몬센터 메가 도쿄.*20:05.*비어 펍 카무덴/s.test(uenoDay)||!museumPin('비어 펍 카무덴'))throw Error('Ikebukuro evening is missing from the itinerary or map');
   r.setDay(10);
   if(!/13:15.*오모테산도 힐스.*14:00.*펜더 플래그십 도쿄.*14:50.*캣스트리트.*18:45.*BEBU-YA/s.test(document.querySelector('#stopList').textContent)||!museumPin('펜더 플래그십 도쿄'))throw Error('Fender visit is missing from the itinerary or map');
   r.setDay(12);
   const lastDay=document.querySelector('#stopList')?.textContent||'';
   if(!/아트레 우에노.*11:25.*시타마치 뮤지엄.*12:15.*노보리테이.*시부야 스트림.*14:40.*시부야 스카이.*17:30.*Bistrot À bientôt.*19:35.*신주쿠 미나미루미.*20:15.*도쿄도청 북쪽 전망대.*21:50부터 호텔 프런트.*22:15.*23:20.*하네다.*23:25/s.test(lastDay)||/SOMPO 미술관|보관함/.test(lastDay))throw Error('Wrong last city day or airport timing');
   if(!r.map.getContainer().querySelector('.leaflet-marker-icon[title*="시타마치 뮤지엄"]'))throw Error('Missing Shitamachi Museum map marker');
   if(!r.map.getContainer().querySelector('.leaflet-marker-icon[title*="도쿄도청 북쪽 전망대"]'))throw Error('Missing government observatory map marker');
   if(r.map.getContainer().querySelector('.leaflet-marker-icon[title*="SOMPO"]')||r.getLeg(8)?.summary!=='도보')throw Error('SOMPO remains or direct walk is missing');
   const airportLeg=r.getStops().length-1;
   if(r.getStops().at(-1).uid!=='t27-12-hanedaT3'||r.getLeg(airportLeg)?.toUid!=='t27-12-hanedaT3'||r.getLeg(airportLeg+1))throw Error('January 19 did not end at Haneda');
   document.querySelector('#nextDay').click();
   if(r.state.day!==13||r.getStops()[0].time!=='00:00~01:55'||document.querySelector('#ccDaySelect').value!=='13'||!document.querySelector('.trip-summary').textContent.includes('13 DAYS'))throw Error('January 20 is missing from the day navigation');
   if(!document.querySelector('#stopList [data-leg="1"] .airline-peach')||!r.map.getContainer().querySelector('.airline-map-symbol .airline-peach'))throw Error('Missing Peach logo on itinerary or map');
   if(!document.querySelector('#stopList [data-leg="2"] .operator-kyungbuk-express'))throw Error('Missing Kyungbuk Express logo on the itinerary');
   r.selectLeg(1);
   if(!r.map._popup?.getElement()?.textContent.includes('1/20 01:55'))throw Error('Overnight flight date missing');
   if(!r.map._popup?.getElement()?.querySelector('.flight-track-source a')?.href.endsWith('/data/playback/42b68444'))throw Error('MM809 flight reference missing');
   if(!r.map._popup.getElement().querySelector('.airline-popup-logo.airline-peach'))throw Error('Missing Peach logo in flight details');
   r.selectLeg(2);
   if(!r.map.getContainer().querySelector('.bus-company-symbol .operator-kyungbuk-express'))throw Error('Missing Kyungbuk Express logo on the map');
   if(!r.map._popup?.getElement()?.querySelector('.bus-popup-logo.operator-kyungbuk-express'))throw Error('Missing Kyungbuk Express logo in bus details');
   const busPopup=r.map._popup?.getElement()?.textContent||'';
   if(!busPopup.includes('06:50')||!busPopup.includes('10:56')||!busPopup.includes('10B-3')||!busPopup.includes('동대구터미널 1층 하차장'))throw Error('Wrong return bus timetable or stops');
   if(!busPopup.includes('07:20편 또는 08:00편'))throw Error('Missing airport bus map backups');
   const busPicker=r.map._popup.getElement().querySelector('[data-connection-choice]');
   busPicker.value='08:00';busPicker.dispatchEvent(new Event('change',{bubbles:true}));
   const busImpact=document.querySelector('#stopList [data-connection-impact]').textContent;
   if(!busImpact.includes('08:00 동대구 직통')||!busImpact.includes('발권 화면')||!busImpact.includes('10:56')||!busImpact.includes('버스 도착·짐 수령 후')||busImpact.includes('11:10'))throw Error('Return backup did not distinguish the relative taxi time');
   const taxiCard=document.querySelector('#stopList [data-stop="3"]');
   if(!taxiCard?.querySelector('.stop-time')?.textContent.includes('버스 도착·짐 수령 후')||!taxiCard?.textContent.includes('도보 약 10분'))throw Error('Missing relative taxi pickup and walk on the itinerary');
   const station=r.getStops().at(-1),walk=b.routeData.days['13-main'].at(-1);
   if(station.name!=='동대구역 택시 승강장'||station.dayOffset!==0||walk.parts[0].mode!=='walk')throw Error('Private destination remains in the public itinerary');
   for(const [day,name,place] of [[7,'건담 베이스 도쿄','7층'],[8,'레스토랑 닛코','유바 소바'],[4,'히비야 마츠모토로 본점','카츠카레']]){
    r.setDay(day);
    const index=r.getStops().findIndex(stop=>stop.name===name);
    const card=document.querySelector('#stopList [data-stop="'+index+'"]');
    if(!card||!card.textContent.includes(place))throw Error('Missing revised destination '+name);
    card.click();
    const detail=r.map._popup?.getElement()||document.querySelector('#detailSheet[open]');
    if(!detail?.textContent.includes(name))throw Error('Missing map details for '+name);
    r.map.closePopup();
   }
   r.setDay(4);
   const holiday=document.querySelector('.day-public-holiday')?.textContent||'';
   if(!holiday.includes('성년의 날')||!holiday.includes('공휴일 열차 시간표'))throw Error('Missing holiday in the itinerary');
   if(by['flight-mm809-20270120']?.day!==13||by['hotel-dome'])throw Error('Wrong lodging or return booking');
   const out=[];
   for(const d of b.data.days){r.setDay(d.n);r.setVariant('main');const ss=r.getStops();
    if(ss.length!==d.variants[0].stops.length)throw Error('Missing day stops '+d.n);
    if(d.n>2&&d.n<13&&!document.querySelector('.day-breakfast')?.textContent.includes('08:00'))throw Error('Missing morning plan');
    if(document.querySelectorAll('#stopList .stop-card').length!==ss.length)throw Error('Missing rendered cards '+d.n);
    const expenseRows=[...document.querySelectorAll('#stopList :is([data-itinerary-stop],[data-expense-leg])')];
    if(expenseRows.some(row=>row.querySelectorAll(':scope > .itinerary-expense input').length!==1))throw Error('Missing or duplicated cost input on day '+d.n);
    if(document.querySelector('#stopList .stop-card details'))throw Error('An itinerary stop still has an expandable detail panel '+d.n);
    const panel=document.querySelector('#itineraryScroll');if(panel.scrollWidth>panel.clientWidth+2)throw Error('Sidebar overflow '+d.n);
    const legs=b.routeData.days[d.n+'-main'];
    const isTrain=leg=>leg.parts.some(part=>['rail','metro'].includes(part.mode));
    const trainCards=[...document.querySelectorAll('#stopList [data-itinerary-train-leg]')];
    if(trainCards.length!==legs.filter(isTrain).length)throw Error('Wrong train card count on day '+d.n);
    const assertSigns=(scope,label)=>{
     const endpoints=[...scope.querySelectorAll('.departure-station-name')];
     if(!endpoints.length||endpoints.length%2)throw Error('Incomplete station pair '+label);
     for(const endpoint of endpoints){
      const sign=endpoint.querySelector('.departure-endpoint-code');
      if(!sign||!sign.getBoundingClientRect().width||!/^역 번호 [A-Z]{1,3}\d{2}/.test(sign.getAttribute('aria-label')))throw Error('Missing visible station number '+label+' '+endpoint.textContent);
     }
    };
    for(const card of trainCards){card.open=true;assertSigns(card,d.n+' timetable');card.open=false;}
    for(const [i,leg] of legs.entries()){
     r.selectLeg(i+1);
     if(isTrain(leg))assertSigns(r.map._popup.getElement(),leg.legId+' map');
    }
    for(const [i,l]of legs.entries())if(l.busRoute){r.selectLeg(i+1);const box=r.map._popup?.getElement()?.querySelector('.bus-boarding-info');if(!box||!box.textContent.includes(l.busRoute.boarding.name)||!box.textContent.includes(l.busRoute.alighting.name))throw Error('Missing bus boarding details '+l.legId);if(l.busTimetable&&!box.querySelector('.bus-timetable')?.textContent.includes(l.busTimetable.trips[0][0]))throw Error('Missing official bus schedule '+l.legId);r.map.closePopup();}
    const photo={4:'day-10',7:'odaiba',8:'nikko',10:'day-6',11:'yokohama'}[d.n];
    if(photo&&!document.querySelector('#kisekiHeroPhoto').src.endsWith('/'+photo+'.jpg'))throw Error('Wrong itinerary photo '+d.n);
    if(d.n===5&&!ss.some(s=>s.planKey==='mentsudan'))throw Error('Missing Shinjuku dinner');
    if(d.n===3){
     if(!/14:00.*고토쿠지.*14:35.*세타가야선 고양이 전차.*15:30.*빈티지 JAM.*15:49.*트레팩스타일.*16:20.*BONUS TRACK/s.test(document.querySelector('#stopList').textContent))throw Error('Wrong Gotokuji or Shimokitazawa shopping itinerary');
     for(const shop of ['빈티지 JAM','트레팩스타일']){
      if(!r.map.getContainer().querySelector(`.leaflet-marker-icon[title*="${shop}"]`))throw Error('Missing shop pin '+shop);
     }
    }
    if(d.n===4&&!/12:45.*Luv.Fish\?.*14:05.*JR 도쿄역 종이 스탬프.*교코도리/s.test(document.querySelector('#stopList').textContent))throw Error('Missing Tokyo Station stamp after lunch');
    if(d.n===5&&(ss.some(s=>s.planKey==='ropeway')||!document.querySelector('#dayNote')?.textContent.includes('15:50 레드라인 → 가와구치코역 16:09')))throw Error('Wrong Kawaguchiko return itinerary');
    if(d.n===7&&!/12:20.*도요스 8층 바다 전망 족욕 정원.*13:00.*이키노야.*16:00.*오다이바 덱스 해변 전망 데크.*17:25.*오다이바 레인보우브리지 야경.*18:00.*츠루하시 후게츠/s.test(document.querySelector('#stopList').textContent))throw Error('Missing Toyosu and Odaiba waterfront stops');
    if(d.n===8){
     const itinerary=document.querySelector('#stopList').textContent;
     if(!/08:35.*13:10.*레스토랑 닛코.*13:55.*게곤폭포.*14:28.*츠밋코.*15:00.*주젠지호 동쪽 호숫가/s.test(itinerary)||itinerary.includes('수타소바 카츠라'))throw Error('Wrong Nikko lunch and lakeshore itinerary');
     const choices=[...document.querySelectorAll('#stopList .connection-backup')].map(box=>box.textContent);
     if(!choices.some(text=>text.includes('기본 12:15 → 13:00 · 대체 12:45 → 13:30')&&text.includes('신쿄와 도쇼구'))||!choices.some(text=>text.includes('기본 15:50 → 16:26 · 대체 16:30 → 17:06')))throw Error('Missing Nikko bus choices in the itinerary');
    }
    if(d.n===1){
     const firstDay=document.querySelector('#stopList').textContent;
     if(!/18:55.*오모이데 요코초.*19:50.*빅카메라 신주쿠 동쪽 출구 앞점.*20:20.*아인즈앤토르페 신주쿠 동쪽 출구점.*20:50.*돈키호테 신주쿠 동남쪽 출구점.*21:55/s.test(firstDay)||/포켓몬센터|시부야 본점/.test(firstDay))throw Error('Wrong first-day Shinjuku shopping schedule');
     if(!document.querySelector('#stop-8 [data-shopping-memo-open]'))throw Error('Missing shopping memo at the new Don Quijote');
     for(const [i,code] of [[5,'E01'],[9,'E27'],[9,'E29']]){
      if(!document.querySelector('#stopList [data-itinerary-train-leg="'+i+'"] [aria-label^="역 번호 '+code+'"]'))throw Error('Missing first-day train sign '+code+' in leg '+i);
     }
    }
    if(d.n===9&&(!/이토야.*14:25.*MUJI 긴자.*16:00.*아트 아쿠아리움.*17:10.*마쓰모토키요시.*선택.*18:00.*긴자 스시 덴/s.test(document.querySelector('#stopList').textContent)||ss.some(s=>s.planKey==='kabukizaTsuchigumo')))throw Error('Wrong Ginza shopping, museum or dinner order');
    if(d.n===10){
     if(!/캣스트리트.*15:00.*휴먼메이드 도쿄 본점.*15:55.*하라카도 잡지 도서관 COVER.*16:45.*시부야 PARCO 6층 · 포켓몬센터.*친구에게 줄 포켓몬 선물.*18:45.*BEBU-YA/s.test(document.querySelector('#stopList').textContent))throw Error('Wrong afternoon shopping schedule before BEBU-YA');
     if(!r.map.getContainer().querySelector('.leaflet-marker-icon[title*="휴먼메이드 도쿄 본점"]'))throw Error('Missing Human Made Tokyo map marker');
     if(!r.map.getContainer().querySelector('.leaflet-marker-icon[title*="포켓몬센터"]'))throw Error('Missing Pokémon Center map marker');
    }
    out.push({day:d.n,stops:ss.length,legs:legs.length});
   }
   r.setDay(11);
   const yokohama=document.querySelector('#stopList')?.textContent||'';
   if(!/산톤 2호점.*왕푸징.*에도세이.*오산바시.*15:00.*조노하나 항구 전망 산책로.*나베고야 전골 축제.*17:15.*시바스.*17:50.*베이쿼터.*18:30.*웃콘/s.test(yokohama)||/기샤미치|스케이트|선샤인 수족관|아사쿠사/.test(yokohama))throw Error('Wrong Jan 18 route');
   const ferryIndex=b.routeData.days['11-main'].findIndex(leg=>leg.parts.some(part=>part.mode==='ferry'));
   const ferryBackup=document.querySelector('#stopList .connection-backup a');
   if(!ferryBackup?.textContent.includes('대체 전철 Google 지도')||new URL(ferryBackup.href).searchParams.get('travelmode')!=='transit')throw Error('Missing Sea Bass rail fallback');
   r.selectLeg(ferryIndex+1);
   const seaBassPopup=r.map._popup?.getElement();
   if(!seaBassPopup?.querySelector('.travel-clock')?.textContent.includes('17:15')||!seaBassPopup.textContent.includes('1,300엔')||!seaBassPopup.querySelector('.connection-backup a'))throw Error('Missing Sea Bass sailing details in map popup');
   r.selectLeg(ferryIndex+2);
   const indoorWalk=r.map._popup?.getElement()?.querySelector('a[href*="travelmode=walking"]');
   if(!indoorWalk||!indoorWalk.closest('.leaflet-popup-content').textContent.includes('웃콘'))throw Error('Indoor walk from the ferry pier opened the wrong travel mode');
   const transit=document.querySelector('#stopList a[href*="travelmode=transit"]');
   const link=new URL(transit.href);
   if(link.hostname!=='www.google.com'||!link.searchParams.get('origin')||!link.searchParams.get('destination'))throw Error('Missing Google Maps transit handoff');
   r.setDay(7);
   const cruise=document.querySelector('#stopList [data-itinerary-train-leg] [aria-label="역 번호 U08"]');
   if(!cruise?.closest('.departure-station-name')?.textContent.includes('도쿄국제크루즈터미널'))throw Error('Missing Cruise Terminal station sign');
   r.setDay(2);
   if(r.getStops().length||document.querySelector('#stopList .stop-card')||!document.querySelector('#stopList')?.textContent.includes('비워뒀어요')||document.querySelector('#routeDetails').hasChildNodes()||!document.querySelector('#playBtn').disabled)throw Error('Day 2 is not empty');
   for(const [day,leg,name,when] of [[5,2,'후지회유 11호','09:30'],[5,7,'후지회유 48호','17:41'],[8,1,'스페이시아 X 5호','10:12'],[8,7,'스페이시아 X 12호','17:44']]){
    r.setDay(day);r.selectLeg(leg);
    const order=r.map._popup?.getElement()?.querySelector('[data-rail-order]')?.textContent||'';
    if(!order.includes(name)||!order.includes(when))throw Error('Missing requested train in map details: '+name);
   }
   const el=r.map._popup?.getElement();if(!el?.querySelector('.operator-spacia-x')||el.querySelector('.operator-revaty'))throw Error('Wrong return train logo');
   return out;
  });
  assert.equal(result.length,13);assert.deepEqual(errors,[]);
  await page.waitForFunction(()=>[...document.querySelectorAll('.operator-spacia-x')].some(img=>img.complete&&img.naturalWidth>0));
  await page.screenshot({path:'qa-trip-review-'+width+'.png',fullPage:false});
  await page.evaluate(()=>{window.__routebook.map.closePopup();document.getElementById('shellBudget').click();});
  await page.locator('#expenseAllTab').click();
  assert.equal(await page.locator('#expenseOverviewBody [data-expense-actual]').textContent(),'512,457원 + 35,764 JP¥');
  const costs=(await page.locator('#expenseOverviewBody').innerText()).replace(/\s*JP¥/g,'엔');
  for(const value of ['35,764엔','512,457원','28,230엔','3,840엔','359,000원','29,767원','38,295원','23,900원','23,200원','3,194엔','발권 전 참고 경비','5,485엔']){
   assert(costs.includes(value),'Missing trip cost '+value);
  }
  assert.doesNotMatch(costs,/43,561엔|39,016원|26,320원|45,200원/);
  await page.locator('#expenseClose').click();
  await page.evaluate(async()=>{
   window.__routebook.setDay(8);
   const previous=await TravelStore.snapshot();
   previous.data.days[7].photoDay=7;
   await TravelStore.saveSnapshot(previous.data,previous.routes,'previous-itinerary-photo');
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#kisekiHeroPhoto')?.src.endsWith('/nikko.jpg'));
  assert.deepEqual(await page.evaluate(()=>TravelAssistant.getPersonal().expenses.map(e=>[e.day,e.itinerary?.type,e.amount])),[[1,'stop',0],[1,'leg',500]]);
  assert.deepEqual(await page.evaluate(keys=>keys.map(key=>CommandCenter.bookingNumber(key)),sampleNumbers.map(([key])=>key)),sampleNumbers.map(([,number])=>number));
  const context=page.context();
  const externalStreet=[];
  await context.route(/overpass/,route=>{externalStreet.push(route.request().url());return route.abort();});
  await page.locator('#offlinePackBtn').evaluate(el=>el.click());
  await page.locator('#offlinePackSize').filter({hasText:/전체 \d+개 자료/}).waitFor();
  await page.locator('#offlinePackStart').click();
  await page.waitForFunction(()=>OfflinePack.record()?.complete,null,{timeout:45000}).catch(async error=>{throw Error(await page.locator('#offlinePackStatus').textContent(),{cause:error});});
  const stale=await page.evaluate(async()=>{
   const old=await fetch('assets/offline-streets/manifest.json').then(r=>r.json());
   const trip=window.__routebook.state,day=trip.data.days[1];
   const cache=await caches.open('trip-street-data-v1');
   await cache.put(new URL('offline-streets/day-2.json',document.baseURI),new Response(JSON.stringify({version:1,day:2,points:old.days['2'].points,elements:[{type:'way'}],savedAt:Date.now()})));
   return OfflineRoads.get(day,trip.routeData);
  });
  assert.equal(stale,null);
  await page.locator('#offlineStreetSize').filter({hasText:/MB/}).waitFor();
  await page.locator('#offlineStreetStart').click();
  await page.locator('#offlineStreetStatus').filter({hasText:/13\/13일 저장 완료/}).waitFor({timeout:45000}).catch(async error=>{throw Error(await page.locator('#offlineStreetStatus').textContent(),{cause:error});});
  assert.deepEqual(externalStreet,[]);
  const redirects=await page.evaluate(async()=>{
   const shell=await caches.open('routebook-shell-'+OfflinePack.REVISION);
   const rootUrl=new URL('./',document.baseURI),indexUrl=new URL('index.html',document.baseURI);
   const values=await Promise.all([shell.match(rootUrl),shell.match(indexUrl)]);
   await shell.delete(rootUrl);
   return values.map(response=>response?.redirected);
  });
  assert.deepEqual(redirects,[false,true]);
  await context.setOffline(true);
  const response=await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(response.fromServiceWorker(),true);
  await page.waitForFunction(()=>window.__routebook?.state.data.days.length===13);
  assert.equal(await page.evaluate(()=>OfflinePack.verifyStored()),true);
  await page.waitForFunction(()=>document.querySelector('#map').classList.contains('offline-world-active'));
  assert.equal(await page.evaluate(()=>__routebook.map.getMinZoom()),0);
  const locationButton=page.locator('#locationBtn');
  const gpsDot=page.locator('.gps-location-marker');
  await context.setGeolocation({latitude:40.75,longitude:-73.98,accuracy:8});
  await locationButton.click();
  await gpsDot.waitFor();
  assert.equal(await page.evaluate(()=>RouteLocation.getFix()?.lat),40.75,'browser geolocation works on the saved map');
  await page.locator('#locationClose').click();
  await page.evaluate(()=>{
   const {port1,port2}=new MessageChannel();
   window.offlineGpsCommands=[];
   port1.onmessage=event=>window.offlineGpsCommands.push(event.data);
   window.offlineGps=port1;
   window.postMessage('kiseki-device-gps-v1',location.origin,[port2]);
  });
  await page.waitForFunction(()=>offlineGpsCommands.includes('start:1'));
  await page.evaluate(()=>offlineGps.postMessage(JSON.stringify({id:1,timestamp:Date.now(),coords:{latitude:40.7502,longitude:-73.98,accuracy:8}})));
  await page.waitForFunction(()=>Object.values(__routebook.map._layers).some(layer=>
   layer.getElement?.()?.classList.contains('gps-location-marker')&&layer.getLatLng().lat===40.7502));
  assert.equal(await page.locator('#locationCard').isVisible(),false);
  await locationButton.click();
  await page.locator('#locationSettings summary').click();
  await page.locator('#locationStop').click();
  await page.waitForFunction(()=>offlineGpsCommands.includes('stop'));
  assert.equal(await gpsDot.count(),0,'stopping location also releases Android GPS');
  await page.evaluate(()=>__routebook.map.setView([40.75,-73.98],6,{animate:false}));
  await page.locator('.offline-city-label').filter({hasText:'뉴욕'}).waitFor();
  assert.ok(await page.evaluate(()=>[...__routebook.map.getPane('offlineBase').querySelectorAll('path')].some(path=>path.getAttribute('d').length>30)));
  const stored=await page.evaluate(async()=>{
   const r=window.__routebook,trip=r.state;
   const maps=await Promise.all(trip.data.days.map(d=>OfflineRoads.get(d,trip.routeData)));
   r.setDay(8);
   r.map.setView([36.74,139.5],15);
   return maps.filter(m=>m?.elements.some(e=>e.tags?.highway)).length;
  });
  assert.equal(stored,13);
  await page.waitForFunction(()=>document.querySelector('#map').classList.contains('offline-map-active')&&window.__routebook.map.getPane('offlineRoads')?.querySelector('canvas'));
  await page.waitForFunction(()=>{const img=document.querySelector('#kisekiHeroPhoto');return img?.src.endsWith('/nikko.jpg')&&img.naturalWidth>0;});
  await page.evaluate(()=>{
   const r=window.__routebook,get=OfflineRoads.get;
   window.overviewRoadLoads=[];
   OfflineRoads.get=(day,routes)=>{overviewRoadLoads.push(day.n);return get(day,routes);};
   r.showOverview();r.map.setView([35.4512,139.6445],15,{animate:false});
  });
  await page.waitForFunction(()=>__routebook.focusedContext()?.day.n===11&&overviewRoadLoads.at(-1)===11&&
   Object.values(__routebook.map._layers).some(layer=>layer instanceof L.Polyline&&layer.options.pane==='offlineRoads'));
  assert.equal(await page.evaluate(()=>__routebook.state.day),8,'offline roads follow the overview region without changing the itinerary date');
  await page.evaluate(()=>__routebook.map.setView([40.75,-73.98],15,{animate:false}));
  await page.waitForFunction(()=>!__routebook.focusedContext()&&!Object.values(__routebook.map._layers).some(layer=>layer instanceof L.Polyline&&layer.options.pane==='offlineRoads'));
  console.log(JSON.stringify({width,days:result,offlineMaps:stored}));await page.close();
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e.stack);server.close();process.exitCode=1;});
