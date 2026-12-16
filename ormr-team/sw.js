const prefix='ormr:shared:v3:',version=prefix+'1e0c77055ba71d',base=self.registration.scope;
const assets=['index.html','journal.js?v=1e0c77055ba71d','styles.css?v=1e0c77055ba71d','runner-180.png','runner-192.png','runner-512.png','manifest.webmanifest'].map(a=>new URL(a,base).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(version);await c.addAll(assets.map(x=>new Request(x,{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(base))return;
 const url=new URL(e.request.url);url.hash='';
 const target=url.href===base?assets[0]:url.href;
 if(!assets.includes(target))return;
 e.respondWith((async()=>{const c=await caches.open(version);
 if(target===assets[0]){const ac=new AbortController(),t=setTimeout(()=>ac.abort(),3500);try{const r=await fetch(e.request,{cache:'no-store',signal:ac.signal});if(r.ok)return r;}catch{}finally{clearTimeout(t);}}
 return await c.match(target)||fetch(e.request);
 })());
});