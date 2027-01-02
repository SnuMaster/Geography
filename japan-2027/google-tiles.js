'use strict';
// Google 2D map tiles as an optional background. The key is typed by the user and
// stays in this browser only; tiles are never cached for offline use.
(function(root){
 const KEY='routebook-google-tiles-key',SESSION='routebook-google-tiles-session',API='https://tile.googleapis.com/';
 const read=k=>{try{return localStorage.getItem(k)||'';}catch(_){return '';}},write=(k,v)=>{try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch(_){}};
 let session=null,pending=null;
 try{session=JSON.parse(read(SESSION)||'null');}catch(_){}
 const now=()=>Date.now()/1000,hasKey=()=>!!read(KEY),ready=()=>!!(hasKey()&&session?.id&&session.expiry>now()+3600);
 function reset(){session=null;write(SESSION,'');}
 function reason(status,text=''){
  if(/API key not valid|API_KEY_INVALID/i.test(text))return '키가 올바르지 않아요. 다시 복사해서 넣어 주세요.';
  if(/referer|REFERRER/i.test(text))return '이 사이트가 키 허용 목록에 없어요. 웹사이트 제한에 이 주소를 넣어 주세요.';
  if(/SERVICE_DISABLED|has not been used|SERVICE_BLOCKED|are blocked/i.test(text))return 'Map Tiles API가 꺼져 있거나 이 키로 막혀 있어요.';
  if(/billing/i.test(text))return '구글 클라우드 결제 계정이 연결되지 않았어요.';
  return '구글 지도를 불러오지 못했어요 ('+status+').';
 }
 async function create(key){
  const sharp=(root.devicePixelRatio||1)>1;
  const response=await fetch(API+'v1/createSession?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mapType:'roadmap',language:'ko-KR',region:'JP',...(sharp?{scale:'scaleFactor2x',highDpi:true}:{})})});
  const text=await response.text();
  if(!response.ok)throw Error(reason(response.status,text));
  const data=JSON.parse(text);if(!data.session)throw Error(reason(response.status));
  return {id:data.session,expiry:Number(data.expiry)||now()+86400};
 }
 function ensure(){
  if(ready())return Promise.resolve();
  if(!hasKey())return Promise.reject(Error('구글 지도 키를 먼저 넣어 주세요.'));
  return pending||=create(read(KEY)).then(s=>{session=s;write(SESSION,JSON.stringify(s));}).finally(()=>{pending=null;});
 }
 async function setKey(value){
  const key=String(value||'').trim();
  if(!/^[\w-]{20,120}$/.test(key))throw Error('키 모양이 이상해요. 다시 복사해 주세요.');
  const s=await create(key);write(KEY,key);session=s;write(SESSION,JSON.stringify(s));
 }
 function clear(){write(KEY,'');reset();}
 const definition=()=>({url:API+'v1/2dtiles/{z}/{x}/{y}?session='+encodeURIComponent(session?.id||'')+'&key='+encodeURIComponent(read(KEY)),options:{maxNativeZoom:19,attribution:''}});
 // The wordmark and the data copyright are both required while Google tiles are visible.
 function attach(map){
  if(!root.L)return;
  const mark=L.control({position:'bottomleft'});let shown='',timer=null,on=false;
  mark.onAdd=()=>{const el=L.DomUtil.create('div','google-maps-mark');el.textContent='Google Maps';el.setAttribute('aria-label','Google Maps');return el;};
  async function credit(){
   if(!on||!ready())return;
   const b=map.getBounds(),lat=v=>Math.max(-89.9,Math.min(89.9,v)),lng=v=>Math.max(-179.9,Math.min(179.9,v));
   const q=new URLSearchParams({session:session.id,key:read(KEY),zoom:String(Math.round(map.getZoom())),north:lat(b.getNorth()),south:lat(b.getSouth()),east:lng(b.getEast()),west:lng(b.getWest())});
   try{const r=await fetch(API+'tile/v1/viewport?'+q);if(!r.ok)return;const text=String((await r.json()).copyright||'').replace(/[<>&]/g,'');if(!on||!text||text===shown)return;if(shown)map.attributionControl.removeAttribution(shown);shown=text;map.attributionControl.addAttribution(text);}catch(_){}
  }
  map.on('moveend',()=>{if(!on)return;clearTimeout(timer);timer=setTimeout(credit,700);});
  return value=>{on=value;if(on){mark.addTo(map);credit();}else{mark.remove();if(shown)map.attributionControl.removeAttribution(shown);shown='';}};
 }
 function initSettings({select,apply}){
  const box=document.getElementById('googleTilesSetup'),input=document.getElementById('googleTilesKey'),save=document.getElementById('googleTilesSave'),remove=document.getElementById('googleTilesRemove'),status=document.getElementById('googleTilesStatus');
  if(!box)return;
  const render=()=>{box.hidden=select.value!=='google';remove.hidden=!hasKey();input.placeholder=hasKey()?'저장된 키 사용 중':'API 키 붙여넣기';};
  select.addEventListener('change',()=>{status.textContent='';render();if(select.value==='google'&&!hasKey())status.textContent='키를 넣고 저장하면 구글 지도로 바뀌어요.';});
  save.addEventListener('click',async()=>{save.disabled=true;status.textContent='확인 중…';try{await setKey(input.value);input.value='';status.textContent='됐어요. 구글 지도로 바꿨어요.';apply();}catch(e){status.textContent=e.message==='Failed to fetch'?'인터넷 연결을 확인해 주세요.':e.message;}finally{save.disabled=false;render();}});
  remove.addEventListener('click',()=>{clear();status.textContent='이 기기에서 키를 지웠어요.';render();apply();});
  return render;
 }
 root.GoogleTiles={hasKey,ready,ensure,setKey,clear,reset,definition,attach,initSettings,reason};
})(typeof window==='undefined'?globalThis:window);
