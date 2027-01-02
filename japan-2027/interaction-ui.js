'use strict';
(function(){
 const stack=[],dialogHooks=new WeakSet(),$=s=>document.querySelector(s),mobile=()=>matchMedia('(max-width:1024px)').matches;
 const focusables=el=>[...el.querySelectorAll('button,a[href],input,select,textarea,[tabindex="0"]')].filter(n=>!n.disabled&&!n.hidden&&n.getClientRects().length);
 function userExplore(){window.dispatchEvent(new CustomEvent('routebook:user-explore',{detail:{source:'user'}}));}
 function release(el,{restore=true}={}){const index=stack.findIndex(e=>e.el===el);if(index<0)return;const entry=stack[index],wasTop=index===stack.length-1;stack.splice(index,1);document.body.classList.toggle('ui-overlay-open',stack.some(e=>e.modal));if(restore&&wasTop){let target=entry.opener?.isConnected?entry.opener:entry.fallback?.();target=target?.closest('details:not([open])')?.querySelector('summary')||target;if(target&&(!target.getClientRects().length||getComputedStyle(target).visibility==='hidden'))target=target.closest('details:not([open])')?.querySelector('summary')||entry.fallback?.();if(!target?.getClientRects().length)target=entry.fallback?.()||document.querySelector('#ccSidebarToggle');target?.focus({preventScroll:true});}}
 function ensureFocus(el){if(!el.contains(document.activeElement)){const target=focusables(el)[0]||el;target.focus({preventScroll:true});}}
 function open(el,{close,opener=document.activeElement,modal=true,fallback,focus=true}={}){if(stack.some(e=>e.el===el))return;if(el.tagName==='DIALOG'&&!dialogHooks.has(el)){dialogHooks.add(el);el.addEventListener('close',()=>{if(!el.open)release(el);});}stack.push({el,close,opener,modal,fallback});document.body.classList.toggle('ui-overlay-open',stack.some(e=>e.modal));el.tabIndex=-1;if(el.tagName==='DIALOG'&&!el.open){if(modal)el.showModal();else el.show();}else el.hidden=false;if(focus)ensureFocus(el);}
 function showDialog(el){userExplore();open(el,{close:()=>{el.close();release(el);}});}
 function top(){return stack.at(-1);}
 document.addEventListener('keydown',event=>{
  const entry=top();if(!entry)return;
  if(event.key==='Escape'){
   if(entry.el.id==='navigationTransit'&&!entry.el.contains(event.target))return;
   event.preventDefault();event.stopImmediatePropagation();entry.close?.();return;
  }
  if(event.key==='Tab'&&entry.modal){const list=focusables(entry.el),first=list[0],last=list.at(-1);if(!first){event.preventDefault();entry.el.focus();}else if(event.shiftKey&&(!entry.el.contains(document.activeElement)||document.activeElement===first)){event.preventDefault();last.focus();}else if(!event.shiftKey&&(!entry.el.contains(document.activeElement)||document.activeElement===last)){event.preventDefault();first.focus();}}
 },true);
 const resizeViewport=()=>document.documentElement.style.setProperty('--visual-height',(window.visualViewport?.height||window.innerHeight)+'px');
 window.visualViewport?.addEventListener('resize',resizeViewport);window.addEventListener('resize',resizeViewport);resizeViewport();
 window.RouteUI={open,release,ensureFocus,showDialog,userExplore,hasLayer:()=>stack.some(({el})=>el.id!=='itineraryPanel'&&(el.id!=='navigationTransit'||el.contains(document.activeElement))),isTop:el=>top()?.el===el,mobile};
 document.addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('dialog').forEach(el=>{el.addEventListener('close',()=>{if(!el.open)release(el);});el.addEventListener('cancel',event=>{event.preventDefault();if(top()?.el===el)top().close?.();});});});

 let map,active=null,sheet,body,footer,closing=false,sidebarDock=null,playbackState={active:false,running:false};
 const sidebarMode=()=>document.body.classList.contains('command-center')&&(matchMedia('(min-width:700px)').matches||document.body.classList.contains('transit-split'))&&!!$('#ccSidebar');
 const sheetMode=()=>mobile()||document.body.classList.contains('command-center');
 const sheetModal=()=>!sidebarMode()&&mobile()&&!window.RouteViewport?.isDual();
 function setSidebarOpen(open){document.body.classList.toggle('cc-sidebar-closed',!open);$('#ccSidebarToggle')?.setAttribute('aria-expanded',String(open));}
 function dockSidebar(){
  if(!sidebarMode()||sidebarDock)return;
  const side=$('#ccSidebar');sidebarDock={wasClosed:document.body.classList.contains('cc-sidebar-closed'),siblings:[...side.children].map(node=>({node,inert:node.inert}))};
  setSidebarOpen(true);for(const {node}of sidebarDock.siblings)node.inert=true;
  side.append(sheet);sheet.dataset.docked='sidebar';document.body.classList.add('detail-sidebar-open');requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
 }
 function undockSidebar(){
  if(!sidebarDock)return;const previous=sidebarDock;sidebarDock=null;
  for(const {node,inert}of previous.siblings)node.inert=inert;
  document.body.append(sheet);delete sheet.dataset.docked;document.body.classList.remove('detail-sidebar-open');
  if(sidebarMode())setSidebarOpen(!previous.wasClosed);window.dispatchEvent(new Event('resize'));
 }
 function options(className,extra={}){return {maxWidth:340,maxHeight:map?RouteUICore.popupMaxHeight(map.getContainer().clientHeight,innerHeight):300,className,autoPan:!sheetMode(),autoPanPaddingTopLeft:[12,20],autoPanPaddingBottomRight:[12,105],...extra};}
 function closeDetail(){if(!active)return;closing=true;map.closePopup(active.popup);closing=false;}
 function actions(popup){if(popup.getElement()?.querySelector('.compact-station'))return playbackState.active?`<button type="button" data-detail-play>${playbackState.running?'일시정지':'계속 재생'}</button>`:'';const index=popup.options.routeStopIndex??popup.options.routeLegIndex;return `<button type="button" data-detail-itinerary${!Number.isInteger(index)?' hidden':''}>일정에서 보기</button><button type="button" data-detail-map>지도에서 보기</button><button type="button" data-detail-play ${playbackState.active?'':'hidden'}>${playbackState.running?'일시정지':'계속 재생'}</button>`;}
 function fitPopup(popup){
  if(sheetMode()||!popup.getElement()?.isConnected)return;
  map.stop();const rect=popup.getElement().getBoundingClientRect(),bounds=map.getContainer().getBoundingClientRect();
  const dx=Math.max(0,rect.right-(bounds.right-12))+Math.min(0,rect.left-(bounds.left+12));
  const dy=Math.max(0,rect.bottom-(bounds.bottom-105))+Math.min(0,rect.top-(bounds.top+20));
  if(Math.abs(dx)>.5||Math.abs(dy)>.5)map.panBy([dx,dy],{animate:false});
 }
 function popupOpened(event){
  const popup=event.popup,element=popup.getElement();if(!element)return;
  const source=popup.options.interactionSource||'user';if(source==='user')userExplore();
  const originalUpdate=popup.update;active={popup,element,opener:document.activeElement,originalUpdate};popup.update=function(){const result=originalUpdate.call(this);fitPopup(this);return result;};map.getContainer().closest('.map-panel').classList.add('detail-open');
  element.querySelectorAll('.detail-actions').forEach(el=>el.remove());
  if(sheetMode()){
   dockSidebar();
   body.replaceChildren(element);element.classList.add('sheet-popup');footer.innerHTML=actions(popup);
   sheet.querySelector('[data-sheet-title]').textContent=element.querySelector('.compact-station')?'열차 정보':element.querySelector('.popup-title')?.textContent||element.querySelector('.departure-stations')?.textContent||'이동 상세';
   active.sheetModal=sheetModal();RouteUI.open(sheet,{opener:active.opener,modal:active.sheetModal,close:closeDetail,fallback:()=>$('#fitBtn')});body.scrollTop=0;
  }else{
   popup.options.maxHeight=RouteUICore.popupMaxHeight(map.getContainer().clientHeight,innerHeight);popup.update();
   const target=element.querySelector('.leaflet-popup-content');if(target){let content=popup.getContent();if(!content?.nodeType){content=document.createElement('div');while(target.firstChild)content.appendChild(target.firstChild);}content.insertAdjacentHTML('beforeend',`<div class="detail-actions">${actions(popup)}</div>`);popup.setContent(content);}
   active.toggle=()=>popup.update();element.addEventListener('toggle',active.toggle,true);
  }
 }
 function popupClosed(event){
  if(!active||active.popup!==event.popup)return;
  const wasSheet=sheet.open;active.popup.update=active.originalUpdate;if(active.toggle)active.element.removeEventListener('toggle',active.toggle,true);active=null;map.getContainer().closest('.map-panel').classList.remove('detail-open');
  if(wasSheet){sheet.close();undockSidebar();RouteUI.release(sheet);body.replaceChildren();}
 }
 function detailClick(event){const button=event.target.closest('[data-detail-map],[data-detail-itinerary],[data-detail-play]');if(!button||!active)return;if(button.hasAttribute('data-detail-play')){$('#playBtn').click();return;}const index=active.popup.options.routeStopIndex??active.popup.options.routeLegIndex;const itinerary=button.hasAttribute('data-detail-itinerary'),meta=active.popup.options,kind=meta.routeStopIndex!==undefined?'stop':'leg';closeDetail();window.dispatchEvent(new CustomEvent('routebook:detail-jump',{detail:{itinerary,index,kind,day:meta.routeDay,variant:meta.routeVariant}}));}
 function attach(value){map=value;sheet=document.createElement('dialog');sheet.id='detailSheet';sheet.setAttribute('aria-label','장소 및 이동 상세');sheet.innerHTML='<header class="detail-sheet-header"><strong data-sheet-title>이동 상세</strong><button type="button" data-sheet-close aria-label="상세 닫기">×</button></header><div class="detail-sheet-body"></div><footer class="detail-actions"></footer>';document.body.appendChild(sheet);body=sheet.querySelector('.detail-sheet-body');footer=sheet.querySelector('footer');sheet.querySelector('[data-sheet-close]').addEventListener('click',closeDetail);sheet.addEventListener('cancel',event=>{event.preventDefault();closeDetail();});sheet.addEventListener('close',()=>{if(sheet.open)return;RouteUI.release(sheet);if(active&&!closing)closeDetail();});
  map.on('popupopen',popupOpened);map.on('popupclose',popupClosed);document.addEventListener('click',detailClick);
  const refresh=()=>{if(!active||closing)return;if(sheetMode()!==sheet.open||(sheet.open&&(active.sheetModal!==sheetModal()||!!sidebarDock!==sidebarMode()))){const popup=active.popup,latlng=popup.getLatLng(),content=popup.getContent(),opts={...popup.options};closeDetail();L.popup(opts).setLatLng(latlng).setContent(content).openOn(map);return;}if(!sheetMode()){active.popup.options.maxHeight=RouteUICore.popupMaxHeight(map.getContainer().clientHeight,innerHeight);active.popup.update();}};
  window.addEventListener('resize',refresh);window.visualViewport?.addEventListener('resize',refresh);
  document.addEventListener('click',event=>{if(!sidebarDock||!event.target.closest('#ccSidebarToggle'))return;event.preventDefault();event.stopImmediatePropagation();closeDetail();setSidebarOpen(true);window.dispatchEvent(new Event('resize'));},true);
 }
 window.addEventListener('routebook:playback',event=>{playbackState=event.detail;document.querySelectorAll('[data-detail-play]').forEach(button=>{button.hidden=!event.detail.active;button.textContent=event.detail.running?'일시정지':'계속 재생';});});
 function refreshContent(content){
  if(!active)return;
  const popup=active.popup,element=active.element,id=document.activeElement?.id,contentBox=element.querySelector('.leaflet-popup-content'),scroll=contentBox?.scrollTop||0,sheetScroll=body.scrollTop;
  const opened=[...element.querySelectorAll('details')].map(n=>n.open),node=document.createElement('div');node.innerHTML=content;
  if(!sheetMode())node.insertAdjacentHTML('beforeend',`<div class="detail-actions">${actions(popup)}</div>`);
  popup.setContent(node);element.querySelectorAll('details').forEach((n,i)=>n.open=!!opened[i]);popup.update();
  element.querySelector('.leaflet-popup-content').scrollTop=scroll;body.scrollTop=sheetScroll;
  if(sheet.open)sheet.querySelector('[data-sheet-title]').textContent=element.querySelector('.popup-title')?.textContent||'장소 상세';
  if(id)document.getElementById(id)?.focus({preventScroll:true});
 }
 window.DetailView={attach,options,close:closeDetail,isOpen:()=>!!active,context:()=>active?{...active.popup.options}:null,refreshContent};
})();
