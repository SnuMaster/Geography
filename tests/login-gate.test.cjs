'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../functions/_middleware.js'),'utf8');
const owner=crypto.createHash('sha256').update('kiseki-owner:tester').digest('hex');
const load=()=>import('data:text/javascript;base64,'+Buffer.from(source.replace(/const ENFORCE = \w+;/,'const ENFORCE = true;').replace(/const OWNER = '[0-9a-f]{64}'/,`const OWNER = '${owner}'`)+'\n//'+Math.random()).toString('base64'));
const HOST='https://codex-japan-ai-assistant.geography-3tt.pages.dev',good='a'.repeat(40)+'.'+'b'.repeat(43),other='c'.repeat(40)+'.'+'d'.repeat(43);
let down=false;
globalThis.fetch=async(url,init)=>{if(down)throw Error('down');const t=init.headers.Authorization.slice(7);return t===good?Response.json({authenticated:true,user:'tester'}):t===other?Response.json({authenticated:true,user:'stranger'}):Response.json({error:'x'},{status:401});};
const call=(m,p,{cookie,...init}={})=>m.onRequest({request:new Request(HOST+p,{...init,headers:{Accept:'text/html',...(cookie?{Cookie:'__Host-kiseki='+cookie}:{}),...init.headers}}),next:async()=>new Response('SECRET')});
const post=(m,token,origin=HOST)=>call(m,'/japan-2027/__gate',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token})});
test('visitors only get 404, whatever the path spelling',async()=>{const m=await load();
 for(const p of ['/japan-2027/','/japan-2027','/japan-2027/trip-update.json','/JAPAN-2027/data.json','/%6Aapan-2027/data.json','//japan-2027/data.json','/scripts/x.cjs','/tests/x.cjs','/japan-2027/manifest.webmanifest','/japan-2027/%zz'])
  {const r=await call(m,p),b=await r.text();assert.equal(r.status,404,p);assert.ok(!b.includes('SECRET'));assert.equal(r.headers.get('cache-control'),'no-store');}});
test('only the owner account opens the planner',async()=>{const m=await load();
 assert.equal((await call(m,'/japan-2027/',{cookie:other})).status,404);assert.equal((await call(m,'/japan-2027/',{cookie:'junk'})).status,404);
 assert.equal(await(await call(m,'/japan-2027/data.json',{cookie:good})).text(),'SECRET');});
test('the gate hands a cookie to the owner only',async()=>{const m=await load();
 const ok=await post(m,good);assert.equal(ok.status,200);assert.match(ok.headers.get('set-cookie'),/^__Host-kiseki=.*Secure; HttpOnly; SameSite=Lax$/);
 for(const [t,s] of [[other,403],['x',401]]){const r=await post(m,t);assert.equal(r.status,s);assert.equal(r.headers.get('set-cookie'),null);}
 assert.equal((await post(m,good,'https://evil.example')).status,403);
 assert.match((await call(m,'/japan-2027/__gate',{method:'DELETE',headers:{Origin:HOST}})).headers.get('set-cookie'),/Max-Age=0/);});
test('an unreachable login server is a 503, not a logout, and shows nothing',async()=>{const m=await load();down=true;try{const r=await call(m,'/japan-2027/',{cookie:good});assert.equal(r.status,503);assert.ok(!(await r.text()).includes('SECRET'));}finally{down=false;}
 assert.equal((await call(m,'/japan-2027/',{cookie:good})).status,200);});
test('the login page and the rest of the site stay reachable',async()=>{const m=await load();assert.equal((await call(m,'/japan-2027/login')).status,200);assert.equal(await(await call(m,'/')).text(),'SECRET');});
