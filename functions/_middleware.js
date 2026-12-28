// Server-side login gate for the private travel planner (this branch only).
// The planner account is checked against the existing account Worker; nothing
// from the itinerary is sent until that check succeeds.
const ENFORCE = false;
const API = 'https://japan-2027-assistant.yonghun0915.workers.dev';
const SITE = 'https://codex-japan-ai-assistant.geography-3tt.pages.dev';
const COOKIE = '__Host-kiseki';
const GATE = '/japan-2027/__gate';
const LOGIN_PATH = '/japan-2027/login';
// SHA-256 of the one account that may open the planner. Registration on the
// account Worker is open, so being signed in is not enough by itself.
const OWNER = '58a5c30108e09c4fd8632d7152a38e0db4551515202e008da451700a788ddba3';
const PRIVATE = /^\/(?:japan-2027|scripts|tests|tools|assistant-worker|supabase|functions)(?:\/|$)/i;
const TTL = 5 * 60 * 1000;
const checked = new Map();

const hex = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(n => n.toString(16).padStart(2, '0')).join('');

export function isPrivate(pathname) {
  let path = pathname;
  try { path = decodeURIComponent(pathname); } catch { return true; }
  path = path.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  return PRIVATE.test(path);
}

export function cookieToken(header) {
  for (const part of (header || '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === COOKIE) return part.slice(at + 1).trim();
  }
  return '';
}

// Resolves to 'ok', 'denied' (bad session), 'other' (another account) or 'down'.
async function verify(token) {
  if (!/^[A-Za-z0-9_-]{10,3000}\.[A-Za-z0-9_-]{20,200}$/.test(token)) return 'denied';
  let response;
  try {
    response = await fetch(API + '/me', { headers: { Origin: SITE, Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
  } catch { return 'down'; }
  if (response.status === 401) return 'denied';
  if (!response.ok) return 'down';
  try {
    const data = await response.json();
    if (data.authenticated !== true || typeof data.user !== 'string') return 'denied';
    return await hex('kiseki-owner:' + data.user) === OWNER ? 'ok' : 'other';
  } catch { return 'down'; }
}

export function sessionState(token, now = Date.now()) {
  if (!token) return Promise.resolve('denied');
  const hit = checked.get(token);
  if (hit && hit.until > now) return hit.state;
  if (checked.size > 200) checked.clear();
  const entry = { until: now + TTL, state: verify(token) };
  checked.set(token, entry);
  // Only a confirmed login is worth remembering.
  entry.state.then(state => { if (state !== 'ok' && checked.get(token) === entry) checked.delete(token); });
  return entry.state;
}

const headers = extra => ({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow', ...extra });
const setCookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
const reply = (status, data, extra) => new Response(JSON.stringify(data), { status, headers: headers({ 'Content-Type': 'application/json; charset=utf-8', ...extra }) });

async function gate(request, url) {
  if (request.method === 'DELETE' || request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin) return reply(403, { state: 'denied' });
  }
  if (request.method === 'DELETE') {
    checked.delete(cookieToken(request.headers.get('Cookie')));
    return reply(200, { state: 'out' }, { 'Set-Cookie': setCookie('', 0) });
  }
  if (request.method !== 'POST') return reply(405, { state: 'denied' });
  let token = '';
  try { token = String((await request.json()).token || ''); } catch {}
  const state = await sessionState(token);
  if (state === 'ok') return reply(200, { state }, { 'Set-Cookie': setCookie(token, 34560000) });
  return reply(state === 'down' ? 503 : state === 'other' ? 403 : 401, { state });
}

export const LOGIN = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#10202e"><title>로그인 · KISEKI</title>
<style>
*{box-sizing:border-box}html{background:#faf8f2;color:#10202e;font:16px/1.6 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
body{min-height:100vh;min-height:100dvh;margin:0;display:grid;place-items:center;padding:24px}
main{width:100%;max-width:360px}
h1{margin:0 0 20px;font-size:1.5rem;line-height:1.35}p{margin:0 0 24px;color:#4d5a66}
label{display:block;margin:0 0 16px;font-weight:600}
input{display:block;width:100%;height:48px;margin-top:6px;padding:0 14px;border:1px solid #8b949c;border-radius:8px;background:#fff;color:inherit;font:inherit}
button{width:100%;height:48px;border:0;border-radius:8px;background:#10202e;color:#fff;font:inherit;font-weight:700;cursor:pointer}
button:disabled{opacity:.6;cursor:default}:focus-visible{outline:3px solid #b3402e;outline-offset:2px}
#status{min-height:1.6em;margin:16px 0 0;color:#a02f20}
</style></head><body><main>
<h1>로그인</h1>
<form id="form"><label>아이디<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" required></label>
<label>비밀번호<input name="password" type="password" autocomplete="current-password" minlength="4" maxlength="128" required></label>
<button>로그인</button></form><p id="status" role="status"></p>
<noscript><p>자바스크립트를 켜 주세요.</p></noscript></main>
<script>
(function(){
 var API=${JSON.stringify(API)},STORE='routebook-login-v1',form=document.getElementById('form'),status=document.getElementById('status'),button=form.querySelector('button');
 var words={denied:'로그인이 풀렸어요. 다시 로그인해 주세요.',other:'이 계정으로는 볼 수 없어요.',down:'로그인 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'};
 function say(text){status.textContent=text;}
 function busy(on){button.disabled=on;}
 async function enter(token){
  var r=await fetch(${JSON.stringify(GATE)},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:token})}),data=await r.json();
  if(data.state==='ok'){location.replace('/japan-2027/');return true;}
  say(words[data.state]||words.down);return data.state;
 }
 form.onsubmit=async function(e){
  e.preventDefault();busy(true);say('로그인 중…');
  try{
   var r=await fetch(API+'/account/login',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:form.username.value.trim(),password:form.password.value})}),data=await r.json();
   if(!r.ok){say(data.error||'아이디와 비밀번호를 확인해 주세요.');busy(false);form.password.value='';return;}
   try{localStorage.setItem(STORE,JSON.stringify({version:1,apiBase:API,token:data.token,user:data.user}));}catch(_){}
   if(await enter(data.token)!==true)busy(false);
  }catch(_){say(words.down);busy(false);}
 };
 // A device that is already signed in does not have to type anything again.
 var saved=null;try{saved=JSON.parse(localStorage.getItem(STORE)||'null');}catch(_){}
 if(saved&&saved.apiBase===API&&typeof saved.token==='string'){
  busy(true);say('저장된 로그인을 확인하는 중…');
  enter(saved.token).then(function(ok){if(ok!==true)busy(false);},function(){say(words.down);busy(false);});
 }
})();
</script></body></html>`;

// Visitors get an ordinary "not found". The script only matters on a device that
// already holds the planner login: it renews the cookie and reloads once.
const NOT_FOUND = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>404</title>
<style>html{background:#fff;color:#222;font:16px/1.6 system-ui,sans-serif}body{min-height:90vh;margin:0;display:grid;place-content:center;text-align:center}h1{margin:0;font-size:2.5rem}p{margin:4px 0 0}</style>
</head><body><h1>404</h1><p>페이지를 찾을 수 없어요.</p>
<script>(function(){try{var s=JSON.parse(localStorage.getItem('routebook-login-v1')||'null');if(!s||!s.token||Date.now()-Number(sessionStorage.getItem('gate-at')||0)<30000)return;sessionStorage.setItem('gate-at',String(Date.now()));fetch(${JSON.stringify(GATE)},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:s.token})}).then(function(r){if(r.ok)location.reload();});}catch(_){}})();</script>
</body></html>`;

const page = (request, status, html, connect) => new Response(request.method === 'HEAD' ? null : html, { status, headers: headers({
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src ${connect}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
}) });

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.pathname === GATE) return gate(request, url);
  if (url.pathname === LOGIN_PATH) return page(request, 200, LOGIN, `'self' ${API}`);
  if (!ENFORCE || !isPrivate(url.pathname)) return next();
  const state = await sessionState(cookieToken(request.headers.get('Cookie')));
  if (state === 'ok') return next();
  // The login server being unreachable is not a logout: the service worker
  // answers a 503 from the copy saved on the owner's own device.
  return page(request, state === 'down' ? 503 : 404, NOT_FOUND, "'self'");
}
