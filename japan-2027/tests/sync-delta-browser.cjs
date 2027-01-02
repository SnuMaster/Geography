'use strict';
const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'../..'),origin='https://records.test';
(async()=>{
 const m=await import('../../assistant-worker/worker.mjs'),spaces=new Map(),env={ALLOWED_ORIGINS:origin,SESSION_SECRET:'fixture-records-secret-at-least-32-chars',MODEL:'gpt-6-luna'};
 const engine=process.env.ASSISTANT_BROWSER==='webkit'?webkit:chromium,browser=await engine.launch({headless:true,channel:engine===chromium&&process.env.CI?'chrome':undefined});
 env.BUDGET={idFromName:x=>x,get:id=>{if(!spaces.has(id)){const memory=new Map();let queue=Promise.resolve();const tx={get:async k=>structuredClone(memory.get(k)),put:async(k,v)=>memory.set(k,structuredClone(v)),delete:async k=>memory.delete(k)};spaces.set(id,new m.BudgetGate({storage:{transaction:fn=>{const p=queue.then(()=>fn(tx));queue=p.catch(()=>{});return p;}}},env));}return {fetch:(url,init)=>spaces.get(id).fetch(new Request(url,init))};}};
 const errors=[],requests=[];
 async function device(width){
  const c=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  await c.route(origin+'/**',async r=>{const req=r.request(),u=new URL(req.url());
   if(/^\/(account|records|me|models|usage)(\/|$)/.test(u.pathname)){requests.push(u.pathname);const response=await m.default.fetch(new Request(req.url(),{method:req.method(),headers:{...req.headers(),origin},body:req.method()==='POST'?req.postData():undefined}),env);return r.fulfill({status:response.status,body:await response.text(),headers:Object.fromEntries(response.headers)});}
   if(u.pathname.endsWith('/assistant-config.js'))return r.fulfill({contentType:'text/javascript',body:`globalThis.TravelAssistantConfig={enabled:true,apiBase:'${origin}'};`});
   const target=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(!target.startsWith(root+path.sep)||u.pathname.includes('/assistant-worker/'))return r.fulfill({status:403});return r.fulfill({path:target});
  });
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/japan-2027/?day=11&variant=main');await p.waitForFunction(()=>window.CommandCenter&&window.__routebook?.state?.data&&document.querySelector('#personalSyncNow'));return {c,p};
 }
 try{
  const d1=await device(412),d2=await device(1280),a=d1.p,b=d2.p;
  const done=p=>p.waitForFunction(()=>PersonalSync.statusText().includes('동기화 완료'));
  const count=p=>p.evaluate(()=>TravelAssistant.getPersonal().expenses.length);
  const uploads=()=>requests.filter(x=>x==='/records/file').length;
  await a.evaluate(()=>TravelAssistant.account('register',{username:'alpha',password:'1234'}));await done(a);
  await a.evaluate(async()=>{const c=document.createElement('canvas');c.width=c.height=40;const x=c.getContext('2d');for(let i=0;i<5;i++){x.fillStyle='rgb('+i*40+',9,9)';x.fillRect(0,0,40,40);const blob=await new Promise(r=>c.toBlob(r,'image/png'));await AccountRecords.addAttachment('memo'+i,new File([blob],i+'.png',{type:'image/png'}));}});
  await a.waitForTimeout(2500);await done(a);
  let n=uploads();assert.ok(n>=5,'first upload '+n);
  await a.evaluate(()=>TravelAssistant.updatePersonal(p=>{p.expenses=[TravelAssistantCore.expense(11,'JPY',500,'식비','one')];}));
  await a.waitForTimeout(2500);await done(a);
  assert.equal(uploads(),n,'expense edit must not resend photos');
  await b.evaluate(()=>TravelAssistant.account('login',{username:'alpha',password:'1234'}));await b.waitForFunction(()=>TravelAssistant.getPersonal().expenses.length===1);await done(b);
  assert.equal((await b.evaluate(()=>AccountRecords.files())).length,5);
  n=uploads();
  await a.evaluate(()=>TravelAssistant.updatePersonal(p=>{p.expenses.push(TravelAssistantCore.expense(11,'JPY',700,'식비','two'));}));
  await a.waitForTimeout(2500);await done(a);
  await b.evaluate(()=>PersonalSync.sync());assert.equal(await count(b),2);
  assert.equal(uploads(),n,'pull must reuse photos already on the device');
  assert.equal((await b.evaluate(()=>AccountRecords.files())).length,5);
  await b.evaluate(async()=>{const f=await AccountRecords.files();await AccountRecords.removeAttachment(f[0].id,[f[0].owner]);});
  await b.waitForTimeout(2500);await done(b);await a.evaluate(()=>PersonalSync.sync());
  assert.equal((await a.evaluate(()=>AccountRecords.files())).length,4);assert.equal(await count(a),2);
  assert.equal(await a.evaluate(()=>{PersonalSync.sync();document.querySelector('#personalSyncNow').click();return PersonalSync.statusText();}),'이미 동기화하고 있어요. 끝나면 한 번 더 확인할게요.');
  await done(a);
  await a.evaluate(()=>TravelAssistant.updatePersonal(p=>{p.expenses.push(TravelAssistantCore.expense(11,'JPY',1,'식비','A'));}));
  await b.evaluate(()=>TravelAssistant.updatePersonal(p=>{p.expenses.push(TravelAssistantCore.expense(11,'JPY',2,'식비','B'));}));
  await a.waitForTimeout(3000);await b.waitForTimeout(3000);
  assert.ok(await a.evaluate(()=>PersonalSync.statusText().includes('충돌'))||await b.evaluate(()=>PersonalSync.statusText().includes('충돌')),'both-side edits must ask');
  assert.equal(await count(a),3);assert.equal(await count(b),3);
  assert.deepEqual(errors,[]);console.log('sync delta passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
