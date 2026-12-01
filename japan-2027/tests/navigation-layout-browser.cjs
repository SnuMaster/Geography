'use strict';
// Mock only sensor callbacks: no real location permission or coordinates are requested.
const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),f=path.resolve(root,'.'+url.pathname);if(!f.startsWith(root+path.sep)||/\/(?:\.|assistant-worker|node_modules)/.test(url.pathname))return res.writeHead(403).end();const file=url.pathname.endsWith('/')?path.join(f,'index.html'):f;fs.readFile(file,(e,b)=>{if(e)return res.writeHead(404).end();res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(b);});});
const geometry=async p=>p.locator('#navigationCard').evaluate(el=>{const a=el.getBoundingClientRect(),m=document.querySelector('.map-panel').getBoundingClientRect(),s=document.querySelector('#ccSidebar').getBoundingClientRect(),side=getComputedStyle(document.querySelector('#ccSidebar')).visibility!=='hidden'&&s.width>0;return {card:{x:a.x,y:a.y,right:a.right,bottom:a.bottom},map:{x:m.x,y:m.y,right:m.right,bottom:m.bottom},inside:a.x>=m.x-1&&a.y>=m.y-1&&a.right<=m.right+1&&a.bottom<=m.bottom+1,sidebarOverlap:side&&Math.min(a.right,s.right)-Math.max(a.left,s.left)>1&&Math.min(a.bottom,s.bottom)-Math.max(a.top,s.top)>1};});
const clickable=async(p,id)=>{await p.locator(id).scrollIntoViewIfNeeded();return p.locator(id).evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {width:r.width,height:r.height,x:r.x,y:r.y,hit:el===hit||el.contains(hit),blocker:hit?.id||hit?.className,card:document.querySelector('#navigationCard').getBoundingClientRect().toJSON()};});};
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const engine=process.env.ASSISTANT_BROWSER==='webkit'?webkit:chromium,browser=await engine.launch({headless:true,channel:engine===chromium&&process.env.CI?'chrome':undefined});try{for(const [width,height]of [[1440,900],[1280,800],[816,616],[616,816],[390,844],[657,416]].filter(v=>!process.env.NAV_QA_WIDTH||v[0]===Number(process.env.NAV_QA_WIDTH))){
 const c=await browser.newContext({viewport:{width,height},serviceWorkers:'block'}),p=await c.newPage(),errors=[],paid=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/workers\.dev|api\.openai\.com|\/(?:chat|analyze)$/.test(r.url()))paid.push(r.url());});await c.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition(success,error){window.__denyNavigationLocation=()=>error({code:1});return 1;},clearWatch(){},getCurrentPosition(){throw Error('Unexpected real sensor request');}}}));
 await p.goto(`http://127.0.0.1:${server.address().port}/japan-2027/?day=1&variant=main`);await p.waitForSelector('#kisekiSelectedRoute');await p.waitForSelector('#mapLoading',{state:'detached'});await p.locator('#routeNavigationStart').click();await p.locator('#navigationCard').waitFor();let g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,`${engine.name()} ${width}: navigation under sidebar or outside map ${JSON.stringify(g)}`);
 for(const id of ['#navigationPause','#navigationStop']){const b=await clickable(p,id);assert.ok(b.hit&&b.width>=43.9&&b.height>=43.9,`${width} ${id}: ${JSON.stringify(b)}`);}await p.locator('#navigationPause').click();assert.equal(await p.locator('#navigationPause').textContent(),'재개');await p.locator('#navigationPause').click();assert.equal(await p.locator('#navigationPause').textContent(),'일시정지');
 await p.evaluate(()=>__denyNavigationLocation());await p.locator('#navigationRetry').waitFor();assert.ok((await clickable(p,'#navigationRetry')).hit);g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));await p.locator('#navigationMore>summary').click();g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));const stopTarget=await clickable(p,'#navigationStop');if(!stopTarget.hit)await p.screenshot({path:`qa-navigation-blocked-${engine.name()}-${width}.png`});assert.ok(stopTarget.hit,JSON.stringify(stopTarget));await p.locator('#navigationMore>summary').click();
 if(width>=700){await p.locator('#ccSidebarToggle').click();g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));await p.locator('#ccSidebarToggle').click();g=await geometry(p);assert.ok(g.inside&&!g.sidebarOverlap,JSON.stringify(g));}
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:`qa-navigation-layout-${engine.name()}-${width}.png`});await p.locator('#navigationStop').click();assert.equal(await p.locator('#navigationCard').isVisible(),false);assert.equal(await p.locator('#routeNavigationStart').isVisible(),true);
 if(width===390||width===1440){
  await p.evaluate(()=>{__routebook.setDay(12);__routebook.focusLeg(2);});
  await p.locator('#routeNavigationStart').click();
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

  await p.evaluate(()=>{__routebook.setDay(7);__routebook.focusLeg(1);});
  assert.equal(await p.locator('#routeNavigationStart').textContent(),'전철 경로');
  await p.locator('#routeNavigationStart').click();
  await p.locator('#navigationTransit').waitFor();
  assert.equal(await p.evaluate(()=>RouteLocation.isActive()),false,'opening the whole route must not request GPS');
  const steps=await p.locator('#transitSteps').textContent();
  assert.match(steps,/도보.*오에도선.*쓰키시마.*환승.*유라쿠초선.*환승.*유리카모메선.*도보.*도요스 시장/s);
  for(const number of ['E29','E16','Y21','U14'])assert.ok(steps.includes(number),number);
  const wholeRoute=await p.evaluate(()=>{
   const {map}=__routebook,rect=map.getContainer().getBoundingClientRect(),sheet=document.querySelector('#navigationCard').getBoundingClientRect();
   const points=__routebook.getLeg(1).parts.flatMap(part=>part.coords).map(coord=>map.latLngToContainerPoint(coord));
   return points.every(({x,y})=>x>0&&y>0&&x<rect.width&&y<rect.height&&
     (x+rect.left<sheet.left||x+rect.left>sheet.right||y+rect.top<sheet.top));
  });
  assert.equal(wholeRoute,true,'the fit must keep the route above or beside the sheet');
  assert.ok(await p.locator('.transit-station-connector').count()>0);
  assert.equal(new URL(await p.locator('#transitGoogleMaps').getAttribute('href')).searchParams.get('travelmode'),'transit');
  await c.setOffline(true);
  await p.locator('#transitGoogleMaps').waitFor({state:'hidden'});
  assert.equal(await p.locator('#navigationTransit').isVisible(),true);
  await c.setOffline(false);
  await p.locator('#transitGoogleMaps').waitFor();
  await p.locator('#transitTrack').click();
  await p.locator('#transitStatus').waitFor();
  await p.evaluate(()=>__denyNavigationLocation());
  await p.waitForFunction(()=>document.querySelector('#navigationCard').dataset.state==='permission');
  assert.equal(await p.locator('#navigationTransit').isVisible(),true);
  await p.locator('#transitFit').click();
  await p.locator('#transitDay').click();
  await p.locator('#navigationCard').waitFor({state:'hidden'});
  assert.equal(await p.locator('body').evaluate(body=>body.classList.contains('route-all')),true);
  assert.equal(await p.locator('.transit-station-connector').count(),0);
 }
 if(width===390){
  await c.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{configurable:true,value:navigator.userAgent+' KisekiWalkingNavigation/1'}));
  await p.reload();
  await p.waitForSelector('#mapLoading',{state:'detached'});
  await p.waitForFunction(()=>Boolean(window.__routebook?.state.data.days.length));
  await p.evaluate(()=>{__routebook.setDay(10);__routebook.focusLeg(8);});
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
  await p.evaluate(()=>__routebook.focusLeg(6));
  await native.waitFor({state:'hidden'});
  assert.equal(await native.getAttribute('href'),null);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(paid,[]);await c.close();console.log(`${engine.name()} ${width}x${height}: pending/denied GPS, sidebar open/closed, expanded instructions, pause/resume, stop, containment and button hit targets passed`);
 }}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
