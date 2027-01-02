'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../japan-2027');
// One unclosed parenthesis silently drops every rule after it.
test('every stylesheet has balanced braces and parentheses',()=>{
 const bad=[];
 for(const file of fs.readdirSync(root).filter(f=>f.endsWith('.css'))){
  const css=fs.readFileSync(path.join(root,file),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/'[^']*'|"[^"]*"/g,''),count=(s,c)=>s.split(c).length;
  if(count(css,'{')!==count(css,'}'))bad.push(file+': braces');
  for(const [,selector,body] of css.matchAll(/([^{};]*)\{([^{}]*)\}/g))if([selector,body].some(s=>count(s,'(')!==count(s,')')))bad.push(file+': '+selector.trim().slice(0,80));
 }
 assert.deepEqual(bad,[]);
});
