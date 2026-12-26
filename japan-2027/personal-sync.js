'use strict';
(function(){
 const KEYS=['routebook-command-v1','routebook-assistant-v1','routebook-reservations-v1','routebook-variants-v1','routebook-pass-v2'];let raw;try{raw=window.localStorage;}catch(_){}
 const get=k=>raw?.getItem(k)??null,set=(k,v)=>{if(!raw)throw Error('기기 저장을 사용할 수 없습니다.');raw.setItem(k,v);};
 const account=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9_-]{2,31}$/.test(value)?value:'guest';
 let user='guest';try{user=account(JSON.parse(get('routebook-login-v1')||'null')?.user);}catch(_){}
 const prefix=(k,u=user)=>u==='guest'?k:'routebook-account:'+u+':'+k;
 const storage={getItem(k){const value=get(prefix(k));return KEYS.includes(k)&&user!=='guest'&&value===null&&!get('routebook-records-owner-v1')?get(k):KEYS.includes(k)?value:get(k);},setItem(k,v){set(KEYS.includes(k)?prefix(k):k,String(v));if(KEYS.includes(k))window.dispatchEvent(new Event('routebook:record-write'));},removeItem(k){raw?.removeItem(KEYS.includes(k)?prefix(k):k);if(KEYS.includes(k))window.dispatchEvent(new Event('routebook:record-write'));}};
 const database=(u=user)=>u==='guest'?'routebook-private-files-v1':'routebook-private-files-account-'+u;
 async function db(u=user){return new Promise((resolve,reject)=>{const r=indexedDB.open(database(u),1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('첨부 저장소를 열 수 없습니다.'));});}
 async function files(u=user){const d=await db(u);try{return await new Promise((resolve,reject)=>{const r=d.transaction('files').objectStore('files').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('첨부 조회 실패'));});}finally{d.close();}}
 async function writeFiles(u,write){
  const d=await db(u);
  try{await new Promise((resolve,reject)=>{
   const tx=d.transaction('files','readwrite');
   tx.oncomplete=resolve;
   tx.onabort=()=>reject(tx.error||Error('첨부 저장을 중단했어요.'));
   const abort=error=>{reject(error);tx.abort();};
   try{write(tx.objectStore('files'),abort);}catch(error){abort(error);}
  });}finally{d.close();}
 }
 function putFiles(values,u=user){return writeFiles(u,store=>{for(const f of values)store.put(f);});}
 function replaceFiles(values,u=user,valid){return writeFiles(u,(store,abort)=>{
  const replace=()=>{store.clear();for(const f of values)store.put(f);};
  if(!valid)return replace();
  store.count().onsuccess=()=>{
   if(!valid())return abort(Object.assign(Error('동기화 중 기기 수정'),{status:409}));
   replace();
  };
 });}
 const attachmentLimit=2*1024*1024;
 const storedImageTypes=['image/jpeg','image/png','image/webp'];
 function imageType(file){
  if(file.type.startsWith('image/'))return file.type;
  if(file.type&&file.type!=='application/octet-stream')return '';
  const extension=file.name.match(/\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i)?.[1].toLowerCase();
  return extension?'image/'+(extension==='jpg'?'jpeg':extension):'';
 }
 async function prepareAttachment(file){
  if(!file.size)throw Error('빈 파일은 저장할 수 없어요.');
  if(file.type==='application/pdf'){
   if(file.size>attachmentLimit)throw Error('PDF는 2MB 이하로 첨부해 주세요.');
   return file;
  }
  const type=imageType(file);
  if(!type)throw Error('사진이나 PDF 파일을 선택해 주세요.');
  if(storedImageTypes.includes(file.type)&&file.size<=attachmentLimit)return file;

  const url=URL.createObjectURL(file.type===type?file:file.slice(0,file.size,type));
  try{
   const image=await new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>reject(Error('사진을 열지 못했어요. JPG나 PNG로 저장해서 다시 첨부해 주세요.'));
    img.src=url;
   });
   const {naturalWidth:width,naturalHeight:height}=image;
   // Limit pixel area so long reservation screenshots keep their text legible.
   const scale=Math.min(1,Math.sqrt(4500000/(width*height)),8192/Math.max(width,height));
   const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
   if(!context)throw Error('이 기기에서 사진 크기를 줄이지 못했어요.');
   for(const factor of [1,0.72,0.5]){
    canvas.width=Math.max(1,Math.floor(width*scale*factor));
    canvas.height=Math.max(1,Math.floor(height*scale*factor));
    context.fillStyle='#fff';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88));
    if(blob?.type==='image/jpeg'&&blob.size&&blob.size<=attachmentLimit){
     return new File([blob],file.name.replace(/\.[^.]+$/,'').slice(0,196)+'.jpg',{type:blob.type});
    }
   }
   throw Error('사진 크기를 줄이지 못했어요. 작은 사진으로 다시 첨부해 주세요.');
  }finally{URL.revokeObjectURL(url);}
 }
 function attachmentChanged(u){if(u===user){window.dispatchEvent(new Event('routebook:record-write'));window.dispatchEvent(new Event('routebook:attachments-change'));}}
 async function addAttachment(owner,file,u=user){
  const attachment=await prepareAttachment(file);
  const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('파일을 읽지 못했어요.'));r.readAsDataURL(attachment);});
  await writeFiles(u,(store,abort)=>{
   const all=store.getAll();
   all.onsuccess=()=>{
    if(u!==user)return abort(Error('계정이 변경되어 첨부를 중단했어요.'));
    if(all.result.length>=80||all.result.reduce((sum,f)=>sum+f.data.length,data.length)>60*1024*1024)return abort(Error('첨부 보관 한도를 초과했어요.'));
    writeGeneration++;
    store.add({id:crypto.randomUUID(),owner,name:attachment.name.slice(0,200),data});
   };
  });
  attachmentChanged(u);
 }
 async function removeAttachment(id,owners,u=user){
  await writeFiles(u,(store,abort)=>{
   const request=store.get(id);
   request.onsuccess=()=>{
    if(u!==user)return abort(Error('계정이 변경되어 삭제를 중단했어요.'));
    if(request.result&&owners.includes(request.result.owner)){
     writeGeneration++;
     store.delete(id);
    }
   };
  });
  attachmentChanged(u);
 }
 window.AccountRecords={storage,database,scope:()=>user,files,putFiles,addAttachment,removeAttachment,isImage:file=>!!imageType(file)};
 let api,ready=false,busy=false,again=false,epoch=0,timer,remote=null,state='기기에 저장됨',applying=false,writeGeneration=0;
 const metaKey=()=>prefix('routebook-sync-meta-v1'),meta=()=>{try{const m=JSON.parse(get(metaKey())||'{}');if(m.base)m.base=fingerprint(JSON.parse(m.base));return m;}catch(_){return {};}};
 function status(text){state=text;const p=document.querySelector('#personalSyncStatus');if(p)p.textContent=text;window.dispatchEvent(new Event('routebook:sync-status'));}
 function conflict(show){const el=document.querySelector('#personalSyncConflict');if(el)el.hidden=!show;}
 const snapshot=()=>Object.fromEntries(KEYS.map(k=>[k,storage.getItem(k)]).filter(([,v])=>v!==null));
 const fingerprint=value=>Array.isArray(value)?'['+value.map(fingerprint).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+fingerprint(value[k])).join(',')+'}':JSON.stringify(value);
 const hasRecords=payload=>{if(payload.files.length)return true;for(const k of KEYS.slice(0,3)){const raw=payload.storage[k];if(!raw)continue;const v=JSON.parse(raw);if(k==='routebook-reservations-v1'&&Object.keys(v).length)return true;if(k==='routebook-command-v1'&&(Object.keys(v.notes||{}).length||Object.keys(v.plans||{}).length||Object.keys(v.bookings||{}).length||v.reminders?.length))return true;if(k==='routebook-assistant-v1'&&(v.expenses?.length||v.removedPayments?.length||Object.keys(v.visits||{}).length||Object.keys(v.packing||{}).length||v.adjustments?.length||v.budget?.JPY||v.budget?.KRW))return true;}return false;};

 async function hash(text){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(n=>n.toString(16).padStart(2,'0')).join('');}
 async function capture(){const values=await files(),metadata=[];for(const f of values)metadata.push({id:f.id,owner:f.owner,name:f.name,bytes:f.data.length,hash:await hash(f.data)});return {payload:{storage:snapshot(),files:metadata},files:values};}
 const request=(path,body)=>TravelAssistant.recordsRequest(path,body);
 function reload(changed=false){if(changed){window.OriginalSidebar?.clearDrafts();window.ExpenseUI?.clearDrafts();}TravelAssistant.reloadPersonal();window.ReservationUI?.reloadRecords();window.CommandCenter?.reloadPersonal();api?.reloadPreferences?.();window.dispatchEvent(new Event('routebook:personal-change'));}
 async function migrate(u){
  if(u==='guest'||get('routebook-records-owner-v1'))return;
  const old=await files('guest');for(const k of KEYS){const value=get(k);if(value!==null&&get(prefix(k,u))===null)set(prefix(k,u),value);}
  await replaceFiles(old,u);await replaceFiles([],'guest');set('routebook-records-owner-v1',u);for(const k of KEYS)raw?.removeItem(k);
 }
 async function switchAccount(auth){const next=auth.authenticated?account(auth.user):'guest',changed=next!==user;const ticket=++epoch;remote=null;conflict(false);if(changed){user=next;reload(true);}try{await migrate(next);if(ticket!==epoch)return;if(next!=='guest')reload();}catch(_){status('기존 자료 연결 실패 · 기기 백업을 확인하세요.');return;}if(next==='guest'){status('기기에 저장됨 · 로그인하면 계정에 동기화');return;}await sync();}
 async function apply(payload,version,updatedAt,ticket){
  const generation=writeGeneration;
  const downloaded=[],held=new Map((await files()).map(f=>[f.id,f]));for(const f of payload.files){const own=held.get(f.id);if(own&&await hash(own.data)===f.hash){downloaded.push({id:f.id,owner:f.owner,name:f.name,data:own.data});continue;}const data=await request('/records/file?id='+encodeURIComponent(f.id));if(data.hash!==f.hash||await hash(data.data)!==f.hash)throw Error('첨부 무결성 확인 실패');downloaded.push({id:f.id,owner:f.owner,name:f.name,data:data.data});}
  if(ticket!==epoch)return;if(generation!==writeGeneration){const error=Error('동기화 중 기기 수정');error.status=409;throw error;}CommandCore.parseBackup({format:'routebook-personal-backup',version:1,storage:payload.storage,attachments:downloaded});const previous=snapshot(),oldFiles=await files();applying=true;
  let replaced=false;
  const u=user;
  try{await replaceFiles(downloaded,u,()=>ticket===epoch&&generation===writeGeneration);replaced=true;if(ticket!==epoch)return;for(const k of KEYS){if(Object.hasOwn(payload.storage,k))set(prefix(k),payload.storage[k]);else raw?.removeItem(prefix(k));}set(metaKey(),JSON.stringify({revision:version,base:fingerprint(payload),updatedAt}));reload();}
  catch(error){if(replaced&&ticket===epoch){await replaceFiles(oldFiles,u);for(const k of KEYS){if(Object.hasOwn(previous,k))set(prefix(k),previous[k]);else raw?.removeItem(prefix(k));}reload();}throw error;}finally{applying=false;}
 }
 async function push(local,version,ticket,stored=[]){
  // Photos already saved in the account are not sent again.
  const saved=new Map(stored.map(f=>[f.id,f.hash])),info=new Map(local.payload.files.map(f=>[f.id,f]));
  const send=async list=>{let n=0;for(const f of list){status('사진 올리는 중 · '+(++n)+'/'+list.length);await request('/records/file',{...info.get(f.id),data:f.data});if(ticket!==epoch)return;}};
  const put=()=>request('/records',{revision:version,payload:local.payload});
  await send(local.files.filter(f=>saved.get(f.id)!==info.get(f.id).hash));if(ticket!==epoch)return;
  let result;try{result=await put();}catch(error){if(error.status!==400||!saved.size)throw error;await send(local.files);if(ticket!==epoch)return;result=await put();}
  if(ticket!==epoch)return;set(metaKey(),JSON.stringify({revision:result.revision,base:fingerprint(local.payload),updatedAt:result.updatedAt}));}
 async function sync(choice,manual=false){
  if(!ready||user==='guest')return;if(!navigator.onLine){status('오프라인 · 기기에 저장됨 · 연결되면 동기화');return;}if(busy){again=true;if(manual)status('이미 동기화하고 있어요. 끝나면 한 번 더 확인할게요.');return;}busy=true;const ticket=epoch;status('계정 자료 동기화 중…');
  try{const local=await capture(),saved=meta(),server=await request('/records');if(ticket!==epoch)return;
   const own=fingerprint(local.payload),other=server.payload?fingerprint(server.payload):'',empty=!saved.revision&&!hasRecords(local.payload);
   if(choice==='server'&&server.payload){await apply(server.payload,server.revision,server.updatedAt,ticket);}
   else if(choice==='local'||!server.payload){await push(local,server.revision,ticket,server.payload?.files);}
   else if(own===other){set(metaKey(),JSON.stringify({revision:server.revision,base:own,updatedAt:server.updatedAt}));}
   else if(own===saved.base||empty){if(document.activeElement?.matches('textarea,input:not([type=checkbox]):not([type=radio])')&&!document.activeElement.closest('#accountDialog')){status('입력 중 · 입력을 마친 뒤 동기화합니다.');return;}await apply(server.payload,server.revision,server.updatedAt,ticket);}
   else if(server.revision===saved.revision){await push(local,server.revision,ticket,server.payload.files);}
   else{remote=server;conflict(true);status('두 기기의 수정이 충돌했어요. 아래에서 사용할 자료를 선택하세요.');return;}
   if(ticket!==epoch)return;conflict(false);remote=null;const latest=meta();status('계정 동기화 완료 · '+new Date(latest.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Tokyo'}));
  }catch(error){if(ticket===epoch){if(error.status===409){remote={};conflict(true);status('다른 기기의 변경과 충돌 · 기록은 기기에 보관 중');}else status((navigator.onLine?'동기화 실패 · 기기 기록 보관 중':'오프라인 · 기기에 저장됨')+' · 다시 시도할 수 있어요.');}}
  finally{busy=false;if(again){again=false;clearTimeout(timer);timer=setTimeout(()=>sync(),1500);}}
 }
 function dirty(){writeGeneration++;if(applying||!ready)return;status(user==='guest'?'기기에 저장됨 · 로그인하면 계정에 동기화':'기기에 저장됨 · 동기화 대기');clearTimeout(timer);timer=setTimeout(()=>sync(),1500);}
 function init(value){if(ready)return;api=value;ready=true;const body=document.querySelector('#ccRecordsDialog .cc-dialog-body');if(body){const section=document.createElement('section');section.className='personal-sync';section.innerHTML='<h3>계정 동기화</h3><p id="personalSyncStatus" role="status"></p><button type="button" id="personalSyncNow">지금 동기화</button><div id="personalSyncConflict" hidden><p>자동으로 덮어쓰지 않았어요. 기기 백업을 저장한 뒤 사용할 자료를 선택하세요.</p><button type="button" id="personalSyncServer">서버 자료 사용</button><button type="button" id="personalSyncLocal">이 기기 자료 사용</button></div><small>방문·경비·메모·예약·준비물·첨부를 계정에 저장합니다. GPS와 AI 채팅은 동기화하지 않습니다.</small>';body.prepend(section);document.querySelector('#personalSyncNow').onclick=()=>{if(user==='guest')window.RouteAccount?.open('login');else sync(undefined,true);};document.querySelector('#personalSyncServer').onclick=()=>sync('server');document.querySelector('#personalSyncLocal').onclick=()=>sync('local');}
  window.addEventListener('routebook:auth-change',e=>switchAccount(e.detail));window.addEventListener('routebook:record-write',dirty);window.addEventListener('online',()=>sync());window.addEventListener('storage',e=>{if(KEYS.some(k=>e.key===prefix(k))){reload();dirty();}});document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});setInterval(()=>{if(!document.hidden&&!remote)sync();},60000);switchAccount(TravelAssistant.getAuth());
 }
 window.PersonalSync={init,statusText:()=>state,sync};
})();
