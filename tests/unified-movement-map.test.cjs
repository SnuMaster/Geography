'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),G=require('../japan-2027/location-core');
const bundle=require('../japan-2027/trip-update.json'),all=Object.values(bundle.routes.days).flat();
function context(){
 const layers=[],symbols=[],selected=[],ctx={MODE:{rail:{color:'#477b95'},metro:{color:'#477b95'},walk:{color:'#78b995'},bus:{color:'#477b95'},taxi:{color:'#b9a7e8'},flight:{color:'#c97a4c'},ferry:{color:'#73cdd2'}},esc:String,icon:x=>x,stationLabel:x=>x,distanceText:m=>String(m),fareText:()=>'',window:{TripPersonal:{displayParts:l=>l.parts}},state:{night:false,view:'daily'},routeLayer:{},routeVisuals:[],DetailView:{options:()=>({})},overviewLegHtml:(leg,part)=>({leg,part}),setFocusedLeg:i=>selected.push(i),focusedLegs:new Map(),map:{getContainer:()=>({})},L:{latLng:p=>({point:p,distanceTo:q=>G.distance(p,q.point)}),polyline:(coords,options)=>{const node={attrs:{},setAttribute(k,v){this.attrs[k]=v;}},l={coords,options:{...options},events:{},addTo(){return this;},getElement(){return node;},bindPopup(fn){this.popup=fn;return this;},on(n,fn){this.events[n]=fn;return this;},setStyle(s){Object.assign(this.options,s);return this;}};layers.push(l);return l;}}};
 ctx.routeVisual=(layer,leg,index=leg.legIndex,mode)=>{ctx.routeVisuals.push({layer,day:leg.dayNumber,variant:leg.variant,index,modes:mode?[mode]:leg.parts.map(p=>p.mode)});return layer;};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../japan-2027/rail-ui.js'),'utf8'),ctx);vm.runInContext(fs.readFileSync(require.resolve('../japan-2027/rail-departure-profiles.js'),'utf8'),ctx);
 Object.assign(ctx,{addRailMapSymbol:(p,l)=>symbols.push({p,l}),showRailHover:(e,l,p)=>ctx.hover={l,p},positionRailHover(){},hideRailHover(){ctx.hover=null;}});
 return {ctx,layers,symbols,selected};
}
test('all active movements retain their geometry, fare, timetable and transfer details',()=>{
 const {ctx}=context();assert(all.length>70);
 for(const leg of all){const before=JSON.stringify(leg),plan=ctx.movementMapPlan(leg),old=ctx.railMapDrawParts(leg).filter(p=>p.coords?.some(([lat,lng])=>lat!==p.coords[0][0]||lng!==p.coords[0][1]));
  assert.equal(JSON.stringify(plan.parts.map(p=>p.coords)),JSON.stringify(old.map(p=>p.coords)),leg.legId);
  assert.equal(JSON.stringify(leg),before);assert.match(plan.color,/^#[0-9a-f]{3,6}$/i);
  assert.equal(plan.hover.from,leg.from);assert.equal(plan.hover.to,leg.to);assert.equal(plan.hover.distanceM,leg.distanceM);
 }
});
test('every daily and overview movement has one complete hit target and all strokes highlight and reset together',()=>{
 for(const overview of [false,true])for(const leg of all){
  const {ctx,layers,selected}=context(),snapshot=JSON.stringify(leg),plan=ctx.movementMapPlan(leg);ctx.state.view=overview?'overview':'daily';
  ctx.drawMapMovement(leg,{overview,symbols:false});
  const hits=ctx.routeVisuals.filter(v=>v.role==='movement-hit'),lines=ctx.routeVisuals.filter(v=>v.role==='movement-line');
  assert.equal(hits.length,plan.parts.length?1:0,leg.legId);if(!hits.length)continue;
  assert.equal(lines.length,plan.parts.length);assert.deepEqual(lines.map(v=>v.layer.options.color),Array.from(plan.parts,p=>ctx.routeLineStyles(p).line.color));
  const hit=hits[0].layer;assert.equal(JSON.stringify(hit.coords),JSON.stringify(plan.parts.map(p=>p.coords)),'no fabricated bridge or omitted track');
  assert(lines.every(v=>v.layer.options.interactive===false));assert.equal(hit.options.interactive,true);
  const before=lines.map(v=>({...v.layer.options}));hit.events.mouseover({});assert(lines.every(v=>v.layer.options.weight===7&&v.layer.options.opacity===1));
  assert.equal(ctx.hover.p.from,leg.from);assert.equal(ctx.hover.p.to,leg.to);hit.events.mouseout();lines.forEach((v,i)=>assert.deepEqual(v.layer.options,before[i]));
  const popup=hit.popup();assert.equal(popup.leg,leg);assert.equal(popup.part,null,'popup includes every real boarding, not only the hovered line');
  if(!overview){hit.events.click();assert.deepEqual(selected,[leg.legIndex]);}
  assert.equal(JSON.stringify(leg),snapshot);
 }
});
test('the Haneda journey from Nishishinjuku uses Oedo and the Monorail',()=>{
 const {ctx}=context(),leg=require('./fixtures/haneda-monorail-leg.json'),plan=ctx.movementMapPlan(leg);
 assert(plan.parts.some(p=>p.lineId==='TokyoMonorail.HanedaAirport'));assert.equal(plan.boardings,2);
 assert.equal(leg.parts.filter(p=>p.mode==='walk'&&p.from==='다이몬'&&p.durationMinutes>0).length,1);
 const html=ctx.railHoverHtml(leg,plan.hover);assert.match(html,/환승 1회/);assert.doesNotMatch(html,/직통 열차 · 환승 없이 계속 탑승/);
 const nikko=bundle.data.days.find(day=>day.date==='01/09'),[tobu,,hotelReturn]=bundle.routes.days[nikko.n+'-main'].slice(-3);
 assert.equal(ctx.movementMapPlan(tobu).boardings,3,'direct Spacia X and two local boardings before dinner');
 assert.equal(ctx.movementMapPlan(hotelReturn).boardings,2,'Oedo Line with the Tochomae change after dinner');
});
test('walking, rail and schematic segments keep their own colors and dash patterns',()=>{
 const {ctx}=context(),leg=structuredClone(require('./fixtures/haneda-monorail-leg.json')),p=leg.parts.find(p=>p.mode==='rail');p.geometryAccuracy='schematic';
 const plan=ctx.movementMapPlan(leg);ctx.drawMapMovement(leg,{symbols:false});
 for(const [i,part]of plan.parts.entries()){
  const visual=ctx.routeVisuals.filter(v=>v.role==='movement-line')[i],style=ctx.routeLineStyles(part).line;
  assert.equal(visual.layer.options.color,style.color);
  assert.equal(visual.layer.options.dashArray,style.dashArray);
 }
 assert.ok(new Set(plan.parts.map(p=>ctx.routeLineStyles(p).line.color)).size>1);
});
test('every map and symbol entry point opens the whole movement',()=>{
 const app=fs.readFileSync(require.resolve('../japan-2027/app.js'),'utf8'),ui=fs.readFileSync(require.resolve('../japan-2027/rail-ui.js'),'utf8');
 assert.match(app,/legLines.push\(\.\.\.drawMapMovement\(detailed/);assert.match(app,/for\(const leg of legs\)drawMapMovement\(leg,\{overview:true/);
 assert.match(ui,/overviewLegHtml\(entry.leg,null\)/);
});
