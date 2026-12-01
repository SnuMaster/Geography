'use strict';
// Adapt to the available CSS viewport, not a phone name or physical-pixel guess.
(function(){
 const $=s=>document.querySelector(s),panels=new Map(),cards=new Map();
 // Start the new compact card folded, including devices with the old expanded default.
 const layoutKey='kiseki-layout-v2';
 try{const saved=JSON.parse(localStorage.getItem(layoutKey)||'{}');for(const key of ['cover','fold','desktop'])if(typeof saved[key]==='boolean')cards.set(key,saved[key]);}catch(_){}
 let previous='',focusSize=null,ready=false,scrollKey='';
 // Mobile innerWidth may temporarily include an old, overflowing detail sheet.
 // Use the same layout viewport queries as CSS so folding can resolve that overflow.
 const mode=()=>matchMedia('(max-width:699px)').matches?'cover':matchMedia('(max-width:1100px)').matches?'fold':'desktop';
 const editable=el=>el?.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,[contenteditable=true]');
 function sidebar(open){document.body.classList.toggle('cc-sidebar-closed',!open);$('#ccSidebarToggle')?.setAttribute('aria-expanded',String(open));}
 function card(expanded){document.body.classList.toggle('cc-card-collapsed',!expanded);const b=$('#foldCardToggle');if(b){b.setAttribute('aria-expanded',String(expanded));b.setAttribute('aria-label',expanded?'이동 정보 접기':'이동 정보 펼치기');b.textContent=expanded?'⌃':'⌄';}}
 function visual(){
  const v=window.visualViewport,el=document.activeElement,height=Math.max(1,v?.height||innerHeight),top=Math.max(0,v?.offsetTop||0),left=Math.max(0,v?.offsetLeft||0);
  const input=editable(el),sameWidth=focusSize&&Math.abs(innerWidth-focusSize.width)<80;
  const lost=Math.max(innerHeight-height-top,sameWidth?focusSize.height-innerHeight:0);
  const keyboard=!!input&&(v?.scale||1)<1.15&&(lost>110||height<420);
  document.body.dataset.keyboard=keyboard?'open':'closed';
  document.body.dataset.keyboardTarget=keyboard?(el.closest('#ccSidebar')?'itinerary':el.closest('.assistant-body')?'assistant-body':'composer'):'';
  const style=document.documentElement.style;style.setProperty('--viewport-height',height+'px');style.setProperty('--viewport-top',top+'px');style.setProperty('--viewport-left',left+'px');
  const key=keyboard?[el.id,height,top,innerWidth].join('|'):'';if(key!==scrollKey){scrollKey=key;if(key)requestAnimationFrame(()=>{if(document.activeElement!==el)return;const r=el.getBoundingClientRect();if(r.top<top+8||r.bottom>top+height-8)el.scrollIntoView({block:'nearest',inline:'nearest'});});}
 }
 function sync(){
  if(!ready)return;const current=mode();
  if(previous!==current){if(previous){panels.set(previous,!document.body.classList.contains('cc-sidebar-closed'));cards.set(previous,!document.body.classList.contains('cc-card-collapsed'));}document.body.dataset.viewport=current;sidebar(panels.has(current)?panels.get(current):current!=='cover');card(cards.has(current)?cards.get(current):false);$('.fold-card-bar').insertBefore($('#routeNavigationActions')||$('#routeNavigationStart'),$('#foldCardToggle'));previous=current;}
  visual();refreshCard();
 }
 function refreshCard(){if(!ready)return;const c=window.__routebook?.focusedContext(),i=window.__routebook?.focusedIndex(c),stop=c?.variant.stops[i],next=$('#foldNext');next.disabled=!stop||stop.kind==='home';next.dataset.uid=stop?.uid||'';$('#foldNextName').textContent=stop?TripPersonal.stopName(stop):'목적지를 선택하세요';$('#foldNext small').textContent='선택 목적지 · '+(stop?.time||'');$('#routeNavigationStart').setAttribute('aria-label','선택한 이동 구간 길 안내');$('#routeNavigationStart').title=$('#routeFocusTitle').textContent;}

 function init(){
  if(ready)return;ready=true;const target=$('#shellContextCard'),bar=document.createElement('div');bar.className='fold-card-bar';bar.innerHTML='<button id="foldNext" type="button"><small>다음 방문</small><strong id="foldNextName"></strong></button><button id="foldCardToggle" type="button" aria-controls="routeFocusPanel" aria-expanded="false" aria-label="이동 정보 펼치기">⌄</button>';target.prepend(bar);bar.insertBefore($('#routeNavigationActions')||$('#routeNavigationStart'),$('#foldCardToggle'));
  $('#foldNext').onclick=()=>{const api=window.__routebook,c=api.focusedContext(),i=api.focusedIndex(c),uid=c?.variant.stops[i]?.uid;if(!uid)return;api.setDay(c.day.n);api.setVariant(c.variant.id);api.selectStop(api.getStops().findIndex(s=>s.uid===uid),true);};$('#foldCardToggle').onclick=()=>{const expanded=$('#foldCardToggle').getAttribute('aria-expanded')!=='true';card(expanded);cards.set(mode(),expanded);try{localStorage.setItem(layoutKey,JSON.stringify(Object.fromEntries(cards)));}catch(_){}};
  // Request cancellation remains reachable while the keyboard hides voice controls.
  $('#assistantPanel header>div').prepend($('#assistantCancel'));
  const tile=$('#tileError'),settings=$('#settingsBtn');
  $('#mapSettings .dialog-header').after(tile);
  const tileStatus=()=>{const failed=!tile.classList.contains('hidden');settings.dataset.mapError=String(failed);settings.title=failed?'지도 설정 · 배경지도 연결 확인 필요':'지도 설정';settings.setAttribute('aria-label',settings.title);};
  new MutationObserver(tileStatus).observe(tile,{attributes:true,attributeFilter:['class']});tileStatus();
  document.addEventListener('focusin',e=>{if(editable(e.target)){if(!focusSize||document.body.dataset.keyboard!=='open'||Math.abs(innerWidth-focusSize.width)>=80)focusSize={width:innerWidth,height:innerHeight};visual();}});
  document.addEventListener('focusout',()=>requestAnimationFrame(()=>{if(!editable(document.activeElement))focusSize=null;visual();}));
  window.addEventListener('resize',sync,true);window.visualViewport?.addEventListener('resize',visual);window.visualViewport?.addEventListener('scroll',visual);
  window.addEventListener('routebook:route-focus',refreshCard);sync();
 }
 window.RouteViewport={init,sync,refreshCard,isDual:()=>mode()==='fold'};
})();
