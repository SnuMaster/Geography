'use strict';
// Mock only sensor callbacks: no real location permission or coordinates are requested.
const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),f=path.resolve(root,'.'+url.pathname);if(!f.startsWith(root+path.sep)||/\/(?:\.|assistant-worker|node_modules)/.test(url.pathname))return res.writeHead(403).end();const file=url.pathname.endsWith('/')?path.join(f,'index.html'):f;fs.readFile(file,(e,b)=>{if(e)return res.writeHead(404).end();res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(b);});});
const geometry=async p=>p.locator('#navigationCard').evaluate(el=>{const a=el.getBoundingClientRect(),m=document.querySelector('.map-panel').getBoundingClientRect(),s=document.querySelector('#ccSidebar').getBoundingClientRect(),side=getComputedStyle(document.querySelector('#ccSidebar')).visibility!=='hidden'&&s.width>0;return {card:{x:a.x,y:a.y,right:a.right,bottom:a.bottom},map:{x:m.x,y:m.y,right:m.right,bottom:m.bottom},inside:a.x>=m.x-1&&a.y>=m.y-1&&a.right<=m.right+1&&a.bottom<=m.bottom+1,sidebarOverlap:side&&Math.min(a.right,s.right)-Math.max(a.left,s.left)>1&&Math.min(a.bottom,s.bottom)-Math.max(a.top,s.top)>1};});
const clickable=async(p,id)=>{await p.locator(id).scrollIntoViewIfNeeded();return p.locator(id).evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {width:r.width,height:r.height,x:r.x,y:r.y,hit:el===hit||el.contains(hit),blocker:hit?.id||hit?.className,card:document.querySelector('#navigationCard').getBoundingClientRect().toJSON()};});};
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.ASSISTANT_BROWSER==='webkit'?webkit:chromium,browser=await engine.launch({headless:true,channel:engine===chromium&&process.env.CI?'chrome':undefined});try{for(const [width,height]of [[1440,900],[1280,800],[816,616],[616,816],[390,844],[657,416]].filter(v=>!process.env.NAV_QA_WIDTH||v[0]===Number(process.env.NAV_QA_WIDTH))){
 const c=await browser.newContext({viewport:{width,height},serviceWorkers:'block'}),p=await c.newPage(),errors=[],paid=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/workers\.dev|api\.openai\.com|\/(?:chat|analyze)$/.test(r.url()))paid.push(r.url());});await c.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
  watchPosition(success,error){
   window.__denyNavigationLocation=()=>error({code:1});
   window.__fixNavigationLocation=(latitude,longitude,accuracy)=>success({coords:{latitude,longitude,accuracy},timestamp:Date.now()});
   return 1;
  },clearWatch(){},getCurrentPosition(){throw Error('Unexpected real sensor request');}
 }}));
 await p.goto(`http://127.0.0.1:${server.address().port}/japan-2027/?day=12&variant=main`);await p.waitForSelector('#kisekiSelectedRoute');await p.waitForSelector('#mapLoading',{state:'detached'});await p.evaluate(()=>__routebook.focusLeg(2));
 const startSaved=async()=>{const toggle=p.locator('#foldCardToggle');if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();await p.locator('#routeLocalNavigation').click();};
 await startSaved();await p.locator('#navigationCard').waitFor();let g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,`${engine.name()} ${width}: navigation under sidebar or outside map ${JSON.stringify(g)}`);
 for(const id of ['#navigationPause','#navigationStop']){const b=await clickable(p,id);assert.ok(b.hit&&b.width>=43.9&&b.height>=43.9,`${width} ${id}: ${JSON.stringify(b)}`);}await p.locator('#navigationPause').click();assert.equal(await p.locator('#navigationPause').textContent(),'재개');await p.locator('#navigationPause').click();assert.equal(await p.locator('#navigationPause').textContent(),'일시정지');
 await p.evaluate(()=>__denyNavigationLocation());await p.locator('#navigationRetry').waitFor();assert.ok((await clickable(p,'#navigationRetry')).hit);g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));await p.locator('#navigationMore>summary').click();g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));const stopTarget=await clickable(p,'#navigationStop');if(!stopTarget.hit)await p.screenshot({path:`qa-navigation-blocked-${engine.name()}-${width}.png`});assert.ok(stopTarget.hit,JSON.stringify(stopTarget));await p.locator('#navigationMore>summary').click();
 if(width>=700){await p.locator('#ccSidebarToggle').click();g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));await p.locator('#ccSidebarToggle').click();g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));}
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:`qa-navigation-layout-${engine.name()}-${width}.png`});await p.locator('#navigationStop').click();assert.equal(await p.locator('#navigationCard').isVisible(),false);assert.equal(await p.locator('#routeNavigationStart').isVisible(),true);
 if(width===390||width===1440){
  await p.evaluate(()=>{__routebook.setDay(12);__routebook.focusLeg(2);});
  await startSaved();
  const maps=p.locator('#navigationMaps');
  await maps.waitFor();
  assert.ok((await clickable(p,'#navigationMaps')).hit,'the Google Maps link works while waiting for GPS');
  await p.locator('#navigationPause').click();
  await c.setOffline(true);
  await maps.waitFor({state:'hidden'});
  await c.setOffline(false);
  await maps.waitFor();
  await p.locator('#navigationPause').click();
  await p.evaluate(()=>__denyNavigationLocation());
  await p.locator('#navigationRetry').waitFor();
  assert.equal(await maps.isVisible(),true);
  const link=new URL(await maps.getAttribute('href'));
  const target=await p.evaluate(()=>{const stop=__routebook.focusedContext().variant.stops[2];return stop.lat+','+stop.lng;});
  assert.equal(link.origin,'https://www.google.com');
  assert.equal(link.pathname,'/maps/dir/');
  assert.deepEqual(Object.fromEntries(link.searchParams),{api:'1',destination:target,travelmode:'walking',dir_action:'navigate'});
  const hit=await clickable(p,'#navigationMaps');
  assert.ok(hit.hit&&hit.height>=44,JSON.stringify(hit));
  await c.route('https://www.google.com/maps/dir/**',route=>route.fulfill({body:'Directions requested'}));
  const [external]=await Promise.all([c.waitForEvent('page'),maps.click()]);
  await external.waitForURL(link.href);
  await external.close();
  await p.locator('#navigationStop').click();
 }

  await p.evaluate(()=>{
   __routebook.setDay(7);
   __routebook.focusLeg(1);
   const createMap=L.map;
   L.map=(container,options)=>{
    const instance=createMap(container,options);
    if(container==='transitMap')window.testTransitMap=instance;
    return instance;
   };
  });
  const mapState=()=>p.evaluate(()=>{
   const {map,state}=__routebook;
   const {x,y}=map.project(map.getCenter());
   return {x,y,view:[map.getZoom(),document.body.classList.contains('route-all'),state.view,state.day]};
  });
  const sameMapState=async expected=>{
   await p.waitForFunction(()=>__routebook.map.getSize().equals([
    __routebook.map.getContainer().clientWidth,__routebook.map.getContainer().clientHeight
   ]));
   const current=await mapState();
   assert.deepEqual(current.view,expected.view);
   assert.ok(Math.hypot(current.x-expected.x,current.y-expected.y)<2,JSON.stringify({current,expected}));
  };
  const original=await mapState();
  const routeButton=p.locator('#routeNavigationStart'),pane=p.locator('#navigationTransit'),notice=p.locator('#transitUnfoldNotice');
  await c.route(/^https:\/\/www\.google\.com\/maps\?/,route=>route.fulfill({contentType:'text/html',body:'Google Maps transit'}));
  assert.equal(await routeButton.textContent(),'Google 추천 경로');
  assert.equal(await routeButton.getAttribute('aria-expanded'),'false');
  const unfoldedWidth=Math.max(width,816);
  if(width<600){
   assert.equal(await routeButton.getAttribute('aria-haspopup'),'dialog');
   await routeButton.click();
   await notice.waitFor();
   assert.equal(await notice.locator('h2').textContent(),'화면을 펼쳐 주세요');
   assert.equal(await pane.isVisible(),false);
   assert.equal(await pane.locator('.leaflet-pane').count(),0);
   assert.equal(await p.evaluate(()=>RouteLocation.isActive()),false);
   await notice.getByRole('button',{name:'닫기'}).click();
   await notice.waitFor({state:'hidden'});
   await p.setViewportSize({width:unfoldedWidth,height});
   await p.waitForFunction(()=>document.querySelector('#routeNavigationStart').getAttribute('aria-controls')==='navigationTransit');
   assert.equal(await pane.isVisible(),false,'closing the notice cancels automatic opening');
   await p.setViewportSize({width,height});
   await p.waitForFunction(()=>document.querySelector('#routeNavigationStart').getAttribute('aria-controls')==='transitUnfoldNotice');
  }
  await routeButton.click();
  if(width<600){
   await notice.waitFor();
   await p.setViewportSize({width:unfoldedWidth,height});
  }
  await pane.waitFor();
  await notice.waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>RouteLocation.isActive()),false,'opening the whole route must not request GPS');
  assert.equal(await p.locator('#navigationCard').isVisible(),false);
  assert.equal(await routeButton.getAttribute('aria-expanded'),'true');
  assert.equal(await p.locator('dialog:modal').count(),0);
  const googleFrame=p.locator('#transitGoogleFrame'),googleButton=p.locator('#transitViewGoogle'),savedButton=p.locator('#transitViewSaved');
  await googleFrame.waitFor();
  assert.equal(await googleButton.getAttribute('aria-pressed'),'true');
  const embed=new URL(await googleFrame.getAttribute('src'));
  const endpoints=await p.evaluate(()=>__routebook.focusedContext().variant.stops.slice(0,2).map(s=>s.lat+','+s.lng));
  assert.equal(embed.origin,'https://www.google.com');
  assert.deepEqual(Object.fromEntries(embed.searchParams),{saddr:endpoints[0],daddr:endpoints[1],dirflg:'r',output:'embed',hl:'ko'});
  const googleLocation=p.locator('#transitGoogleLocation');
  assert.equal(await googleLocation.isVisible(),true);
  if(width===816){
   await googleLocation.click();
   await p.evaluate(()=>__denyNavigationLocation());
   await p.waitForFunction(()=>document.querySelector('#transitGoogleLocationStatus').textContent.includes('위치 권한'));
   assert.equal(await googleFrame.getAttribute('src'),embed.href);
   await googleLocation.click();
   await googleLocation.click();
   await p.evaluate(()=>__fixNavigationLocation(35.689,139.683,12));
   const liveUrl=new URL(embed);
   liveUrl.searchParams.set('saddr','35.689000,139.683000');
   assert.equal(await googleFrame.getAttribute('src'),liveUrl.href);
   assert.match(await p.locator('#transitGoogleLocationStatus').textContent(),/출발점으로 표시 중/);
   assert.equal(await p.locator('#map .gps-location-marker').count(),0,'right-side GPS stays off the left map');
   await p.evaluate(()=>__fixNavigationLocation(35.68901,139.68301,12));
   assert.equal(await googleFrame.getAttribute('src'),liveUrl.href,'GPS jitter must not reload Google Maps');
   await googleLocation.click();
   assert.equal(await googleFrame.getAttribute('src'),embed.href);
   assert.equal(await p.evaluate(()=>RouteLocation.isActive()),false);
  }
  if(width===1440){
   await p.evaluate(async()=>{
    await TravelStore.readJson('assets/maps/offline-world.json?v='+TravelStore.VERSION,{preferCache:true});
    const {day}=__routebook.focusedContext();
    await OfflineRoads.save(day,__routebook.state.routeData);
   });
   await c.setOffline(true);
   await googleFrame.waitFor({state:'hidden'});
   assert.equal(await savedButton.getAttribute('aria-pressed'),'true');
   await p.waitForFunction(()=>document.querySelector('#transitMap.offline-world-active .leaflet-offlineRoads-pane canvas'));
   assert.ok(await p.locator('#transitMap .transit-route-line').count());
   await c.setOffline(false);
   await googleFrame.waitFor();
  }
  await savedButton.click();
  await googleFrame.waitFor({state:'hidden'});
  const bounds=await pane.boundingBox(),appBounds=await p.locator('.app-layout').boundingBox();
  const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1.5,JSON.stringify({actual,expected}));
  near(bounds.x,appBounds.x+appBounds.width/2);
  near(bounds.width,appBounds.width/2);
  near(bounds.height,appBounds.height);
  near(bounds.y,appBounds.y);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const sidebarToggle=p.locator('#ccSidebarToggle');
  const sidebarWasOpen=await sidebarToggle.getAttribute('aria-expanded')==='true';
  if(!sidebarWasOpen)await sidebarToggle.click();
  assert.equal(await p.locator('#ccDaySelect').isVisible(),true);
  assert.ok((await clickable(p,'#ccDaySelect')).hit,'the itinerary half is interactive');
  if(!sidebarWasOpen)await sidebarToggle.click();
  const steps=await p.locator('#transitSteps').textContent();
  assert.match(steps,/도보.*오에도선.*쓰키시마.*환승.*유라쿠초선.*환승.*유리카모메선.*도보.*도요스 시장/s);
  for(const number of ['E29','E16','Y21','U14'])assert.ok(steps.includes(number),number);
  if(width===816){
   await p.setViewportSize({width:390,height});
   await notice.waitFor();
   assert.equal(await pane.isVisible(),false);
   await p.setViewportSize({width,height});
   await pane.waitFor();
   await notice.waitFor({state:'hidden'});
   assert.equal(await p.locator('#transitSteps').textContent(),steps);
  }
  await p.waitForFunction(()=>document.querySelector('#transitMap .transit-route-line')?.getAttribute('d'));
  const wholeRoute=await p.evaluate(()=>{
   const rect=document.querySelector('#transitMap').getBoundingClientRect();
   const paths=[...document.querySelectorAll('#transitMap .transit-route-line, #transitMap .transit-station-connector')];
   return paths.length===__routebook.getLeg(1).parts.filter(part=>part.coords.length>1).length&&paths.every(path=>{
    const r=path.getBoundingClientRect();
    return r.left>rect.left&&r.right<rect.right&&r.top>rect.top&&r.bottom<rect.bottom;
   });
  });
  assert.equal(wholeRoute,true,'the whole route must fit in the right-hand map');
  assert.equal(await p.locator('#map .transit-station-connector').count(),0);
  assert.ok(await p.locator('#transitMap .transit-station-connector').count()>0);
  await sameMapState(original);
  if(width===816){
   const rightView=()=>p.evaluate(()=>{
    const {x,y}=testTransitMap.project(testTransitMap.getCenter());
    return {x,y,zoom:testTransitMap.getZoom(),width:testTransitMap.getSize().x};
   });
   await p.evaluate(()=>testTransitMap.setView([35.69,139.71],16,{animate:false}));
   const before=await rightView();
   await p.setViewportSize({width:1090,height});
   await p.waitForFunction(width=>testTransitMap.getSize().x!==width,before.width);
   const after=await rightView();
   assert.equal(after.zoom,before.zoom);
   assert.ok(Math.hypot(after.x-before.x,after.y-before.y)<2,JSON.stringify({before,after}));
   await p.setViewportSize({width,height});
   await p.locator('#transitFit').click();
  }
  await p.locator('#ccSidebarToggle').focus();
  await p.keyboard.press('Escape');
  assert.equal(await pane.isVisible(),true);
  await p.locator('#transitClose').focus();
  await p.keyboard.press('Escape');
  await pane.waitFor({state:'hidden'});
  await sameMapState(original);
  assert.equal(await routeButton.evaluate(el=>document.activeElement===el),true);
  await routeButton.click();
  await pane.waitFor();
  await p.locator('#transitClose').click();
  await pane.waitFor({state:'hidden'});
  if(width===390||width===1440){
  if(width===1440){
   const googleEmbed=/^https:\/\/www\.google\.com\/maps\?/;
   await c.route(googleEmbed,route=>route.abort('connectionfailed'));
   await routeButton.click();
   await p.locator('#transitGoogleFallback').waitFor();
   assert.equal(await p.evaluate(()=>navigator.onLine),true);
   assert.equal(await googleFrame.isVisible(),false);
   assert.equal(await savedButton.getAttribute('aria-pressed'),'true');
   assert.ok(await p.locator('#transitMap .transit-route-line').count());
   await c.unroute(googleEmbed);
   await c.route(googleEmbed,route=>route.fulfill({contentType:'text/html',body:'Google Maps transit'}));
   await googleButton.click();
   await p.frameLocator('#transitGoogleFrame').getByText('Google Maps transit').waitFor();
   await p.locator('#transitClose').click();
  }
  await routeButton.click();
  await pane.waitFor();
  await savedButton.click();
  assert.equal(new URL(await p.locator('#transitGoogleMaps').getAttribute('href')).searchParams.get('travelmode'),'transit');
  await c.setOffline(true);
  await p.locator('#transitGoogleMaps').waitFor({state:'hidden'});
  assert.equal(await pane.isVisible(),true);
  assert.ok(await p.locator('#transitMap .transit-route-line').count()>0);
  await c.setOffline(false);
  await p.locator('#transitGoogleMaps').waitFor();
  const afterReconnect=await mapState();
  await p.locator('#transitTrack').click();
  await p.locator('#transitStatus').waitFor();
  await p.evaluate(()=>__denyNavigationLocation());
  await p.waitForFunction(()=>document.querySelector('#navigationTransit').dataset.state==='permission');
  assert.equal(await pane.isVisible(),true);
  await p.locator('#transitFit').click();
  await sameMapState(afterReconnect);
  await p.locator('#transitDay').click();
  await p.waitForFunction(()=>document.querySelectorAll('#transitMap .transit-day-line').length>1);
  assert.equal(await p.locator('#transitDay').getAttribute('aria-pressed'),'true');
  await sameMapState(afterReconnect);
  await p.locator('#transitFit').click();
  assert.equal(await p.locator('.transit-day-line').count(),0);
  await googleButton.click();
  await googleFrame.waitFor();
  if(width===1440){
   const mapBody=p.frameLocator('#transitGoogleFrame').locator('body');
   await mapBody.evaluate(body=>body.dataset.testIndependent='true');
   await p.locator('#transitClose').focus();
   await p.keyboard.press('Alt+Shift+ArrowRight');
   assert.equal(await p.evaluate(()=>__routebook.state.day),7);
   await p.locator('#ccSidebarToggle').focus();
   await p.keyboard.press('Alt+Shift+ArrowRight');
   assert.equal(await p.evaluate(()=>__routebook.state.day),8);
   await p.evaluate(()=>{__routebook.setDay(12);__routebook.focusLeg(2);});
   assert.equal(await pane.isVisible(),true);
   assert.equal(await mapBody.getAttribute('data-test-independent'),'true','left date change must not reload Google Maps');
   assert.match(await p.locator('#transitTitle').textContent(),/도요스 시장/);
   await googleLocation.click();
   await p.evaluate(()=>__fixNavigationLocation(35.689,139.683,12));
   await p.waitForFunction(()=>document.querySelector('#transitGoogleFrame').src.includes('35.689000'));
   const rightGpsUrl=await googleFrame.getAttribute('src');
   await startSaved();
   await p.locator('#navigationCard').waitFor();
   assert.equal(await pane.isVisible(),true,'left walking navigation must not close the right pane');
   await p.locator('#navigationStop').click();
   assert.equal(await googleFrame.getAttribute('src'),rightGpsUrl);
   assert.equal(await p.evaluate(()=>RouteLocation.isActive()),true,'right GPS keeps running when left walking stops');
   assert.equal(await p.locator('#map .gps-location-marker').count(),0);
   await googleLocation.click();
   assert.equal(await googleFrame.getAttribute('src'),embed.href);
   await p.evaluate(()=>{__routebook.setDay(4);__routebook.focusLeg(1);});
   assert.equal(await routeButton.getAttribute('aria-expanded'),'false');
   await routeButton.click();
   assert.match(await p.locator('#transitTitle').textContent(),/도쿄 캐릭터스트리트/);
  }
  await p.locator('#transitClose').click();
  await pane.waitFor({state:'hidden'});
 }
 if(width===390){
  await p.setViewportSize({width,height});
  await c.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{configurable:true,value:navigator.userAgent+' KisekiWalkingNavigation/1'}));
  await p.reload();
  await p.waitForSelector('#mapLoading',{state:'detached'});
  await p.waitForFunction(()=>Boolean(window.__routebook?.state.data.days.length));
  await p.evaluate(()=>{__routebook.setDay(10);__routebook.focusLeg(__routebook.getStops().findIndex(stop=>stop.planKey==='bebuya'));});
  const native=p.locator('#routeGoogleNavigation');
  await native.waitFor();
  assert.ok((await clickable(p,'#routeGoogleNavigation')).hit);
  const target=new URL(await native.getAttribute('href'),p.url());
  assert.equal(target.pathname,'/japan-2027/android-walking-navigation');
  assert.deepEqual(Object.fromEntries(target.searchParams),{
   lat:'35.66156369',lng:'139.6976769',name:'BEBU-YA 시부야점',reservation:'18:45'
  });
  assert.equal(await p.locator('#routeNavigationStart').isVisible(),false);
  await c.setOffline(true);
  await native.waitFor({state:'hidden'});
  await p.locator('#routeNavigationStart').waitFor();
  await c.setOffline(false);
  await native.waitFor();
  await p.evaluate(()=>{__routebook.setDay(7);__routebook.focusLeg(1);});
  await native.waitFor({state:'hidden'});
  assert.equal(await native.getAttribute('href'),null);
 }
 if(width===816){
  await p.evaluate(()=>{
   __routebook.setDay(6);
   const target=__routebook.getStops().findIndex(stop=>stop.planKey==='pokemonMegaTokyo');
   __routebook.focusLeg(target-1);
  });
  const foldCard=p.locator('#foldCardToggle');
  if(await foldCard.getAttribute('aria-expanded')==='false')await foldCard.click();
  const next=p.locator('#routeLegNext');
  await next.click();
  await pane.waitFor();
  const frame=p.locator('#transitGoogleFrame');
  await frame.waitFor();
  const expected=async mode=>p.evaluate(mode=>{
   const context=__routebook.focusedContext(),index=__routebook.focusedIndex(context);
   const [from,to]=context.variant.stops.slice(index-1,index+1);
   return {saddr:`${from.lat},${from.lng}`,daddr:`${to.lat},${to.lng}`,dirflg:mode,output:'embed',hl:'ko'};
  },mode);
  assert.match(await pane.locator('#transitTitle').textContent(),/포켓몬센터 메가 도쿄/);
  assert.deepEqual(Object.fromEntries(new URL(await frame.getAttribute('src')).searchParams),await expected('r'));
  assert.equal(await next.evaluate(el=>document.activeElement===el),true);
  await next.click();
  await frame.waitFor();
  assert.match(await pane.locator('#transitTitle').textContent(),/카무덴/);
  assert.deepEqual(Object.fromEntries(new URL(await frame.getAttribute('src')).searchParams),await expected('w'));
  assert.equal(await p.evaluate(()=>RouteLocation.isActive()),false);
  await pane.locator('#transitClose').click();
  await pane.waitFor({state:'hidden'});
  await c.setOffline(true);
  await p.locator('#routeLegPrevious').click();
  assert.equal(await pane.isVisible(),false);
  await c.setOffline(false);
 }
 if(width===390){
  const dinnerUid='t27-12-d9-main-sushiden';
  const restore=async saved=>{
   await p.evaluate(saved=>{sessionStorage.clear();localStorage.setItem('routebook-navigation-v1',JSON.stringify(saved));},saved);
   await p.goto(`http://127.0.0.1:${server.address().port}/japan-2027/?day=9&variant=main&resume=${saved.version}`);
   await p.waitForSelector('#mapLoading',{state:'detached'});
   return p.evaluate(()=>{const app=__routebook,index=app.focusedIndex();return app.getStops()[index]?.uid;});
  };
  assert.equal(await restore({version:2,day:9,variant:'main',destinationUid:dinnerUid}),dinnerUid);
  assert.notEqual(await restore({version:1,day:9,variant:'main',index:7}),'t27-12-d9-main-doverStreetMarketGinza');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(paid,[]);await c.close();console.log(`${engine.name()} ${width}x${height}: pending/denied GPS, sidebar open/closed, expanded instructions, pause/resume, stop, containment and button hit targets passed`);
 }}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
