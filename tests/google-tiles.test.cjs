const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../japan-2027/google-tiles.js'),'utf8');
const KEY='x'.repeat(39);
function load(reply){const store=new Map(),calls=[];const c={localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},fetch:async(url,o)=>{calls.push([url,o]);return reply();},URLSearchParams,encodeURIComponent,Date,JSON,Promise,Error,Number,String};c.window=c;vm.createContext(c);vm.runInContext(src,c);return {G:c.GoogleTiles,store,calls};}
const ok=()=>({ok:true,status:200,text:async()=>JSON.stringify({session:'S1',expiry:String(Date.now()/1000+1e6)})});
test('Google tiles ask for Korean labels in Japan and stay off without a key',async()=>{
 const {G,calls}=load(ok);assert.equal(G.ready(),false);await assert.rejects(G.ensure());assert.equal(calls.length,0);
 await G.setKey(' '+KEY+' ');assert.equal(G.ready(),true);const body=JSON.parse(calls[0][1].body);assert.equal(body.language,'ko-KR');assert.equal(body.region,'JP');
 assert.match(G.definition().url,/2dtiles\/\{z\}\/\{x\}\/\{y\}\?session=S1&key=x{39}$/);await G.ensure();assert.equal(calls.length,1);
 G.clear();assert.equal(G.ready(),false);
});
test('a rejected Google key is not saved and gets a plain reason',async()=>{
 const {G,store}=load(()=>({ok:false,status:400,text:async()=>'{"error":{"message":"API key not valid."}}'}));
 await assert.rejects(G.setKey(KEY),/올바르지/);assert.equal(store.size,0);await assert.rejects(G.setKey('짧음'),/모양/);
});
test('no Google key is committed to the planner',()=>{const dir=path.join(__dirname,'../japan-2027');for(const f of fs.readdirSync(dir).filter(f=>/\.(js|html|css|json)$/.test(f)))assert.doesNotMatch(fs.readFileSync(path.join(dir,f),'utf8'),/AIza[\w-]{35}/,f);});
