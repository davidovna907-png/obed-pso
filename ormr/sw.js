const prefix="ormr:pages:";
const cacheName=prefix+"56de8b98ddbdef0e";
const scope=self.registration.scope;
const assets=["index.html","home.html","enter.html","phone.html","open.html","journal-v10.js","journal-v10.css","manifest.webmanifest","runner-180.png","runner-192.png","runner-512.png"];
const urls=assets.map(path=>new URL(path,scope).href);
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(urls.map(url=>new Request(url,{cache:"reload"})));
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const old of await caches.keys())if(old.startsWith(prefix)&&old!==cacheName)await caches.delete(old);
  await self.clients.claim();
})()));
self.addEventListener("message",event=>{
  if(event.data==="journal-offline-probe-v9")event.ports[0]?.postMessage("journal-offline-ready-v9");else if(event.data==="journal-offline-probe-v8")event.ports[0]?.postMessage("journal-offline-ready-v8");else if(event.data==="journal-offline-probe-v7")event.ports[0]?.postMessage("journal-offline-ready-v7");
});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  url.hash="";url.search="";
  const path=url.href===scope?urls[0]:url.href;
  if(!urls.includes(path))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    if(event.request.mode==="navigate"&&self.navigator.onLine!==false){
      try{
        const latest=await fetch(event.request,{cache:"no-store"});
        if(latest.ok)return latest;
      }catch{}
    }
    return await cache.match(path)||fetch(event.request);
  })());
});
