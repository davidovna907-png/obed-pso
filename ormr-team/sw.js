// Public files only. No API responses, credentials, query strings or photos.
const config={"release":"b98656485dc660","model":"3435ee2d6b0b55","files":{"runner-180.png":"3m2Tvf5KhLW//qcZvfepkcDDIi0yDZ5s9NY9AIGLzxw=","runner-192.png":"+pfiL8y4wAGa2NPeX2xaJvWug9Yd2bMVB8y8wG9aU4Q=","runner-512.png":"Z68uD4zEVZjFW6t7Z/3t6l8i2mWjYzTWMrMG0benY8g=","index.html":"I+n4lQgi1GlerjoPuMFpm3oHFjfLBG7s0Hg+AykcGeY=","manifest.webmanifest":"0HYVaDOAoKOcwgBtnMAyyWrklNN4Ksy7zv//4w/6BDg=","journal.js?v=b98656485dc660":"0BqWVWPGZ9l7GB6PsMMOdqmTH1Go3+37E02YuOWJP7M=","styles.css?v=b98656485dc660":"nM2/FYUK83O22T6IE5057alCuuT4OCoWR4u8yXmJYFw="},"photo":{"read/rus.traineddata.gz":"9R9e3JkiSf+bcKInsi8kLfpHsrG7x64Op0kIZAwQH2o=","read/tesseract-core-lstm.wasm.js":"d1o1328q4QDgJglEPmvVyvzQeYPdYXVFTKSkMqdzBoc=","read/tesseract.min.js":"EP/3hIQGd1nEMCigKnLXbQuQ6xcwK7I7WKnsVBC8kos=","read/worker.min.js":"OGRVmQQyOcDrbbCKZQSpLc3CkiAFNfPpM5zXfERDuEI="}};
const prefix='ormr:shared:v3:',main=prefix+config.release,photoPrefix='ormr:photo:',photo=photoPrefix+config.model;
const base=self.registration.scope,root=new URL(base);
const url=key=>new URL(key,base).href;
const shell=Object.keys(config.files),ocr=Object.keys(config.photo);
const clean=path=>path.split('?')[0];
async function present(cache,keys){
 const found=await Promise.all(keys.map(path=>cache.match(url(path))));
 return found.every(r=>r&&r.ok);
}
async function download(path,expected){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),45000);
 try{
  const response=await fetch(url(path),{cache:"reload",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal});
  if(!response.ok)throw Error('resource');
  const bytes=await response.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const digest=btoa(String.fromCharCode(...new Uint8Array(hash)));
  if(digest!==expected)throw Error('version');
  const type=clean(path).endsWith(".js")?'text/javascript; charset=utf-8':clean(path).endsWith(".css")?'text/css; charset=utf-8':
   path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.png')?'image/png':path.endsWith('.webmanifest')?'application/manifest+json':'application/octet-stream';
  return new Response(bytes,{headers:{'content-type':type,'X-Content-Type-Options':'nosniff','cache-control':'no-store','referrer-policy':'no-referrer'}});
 }finally{clearTimeout(timeout);}
}
async function resource(cache,key,src,hash){
 const prior=await cache.match(url(key));if(prior?.ok)return prior;
 const response=await download(src,hash);
 await cache.put(url(key),response.clone());return response;
}
async function prepareApp(){
 const cache=await caches.open(main);
 await Promise.all(shell.map(path=>resource(cache,path,path,config.files[path])));
 if(!await present(cache,shell))throw Error("install");
}
let loading;
function prepareModel(){
 if(loading)return loading;
 loading=(async()=>{
  const cache=await caches.open(photo);
  for(const path of ocr)await resource(cache,path,"../ocr/"+path.split("/").pop(),config.photo[path]);
  if(!await present(cache,ocr))throw Error('photo');
 })().finally(()=>{loading=null});
 return loading;
}
self.addEventListener("install",e=>e.waitUntil((async()=>{await prepareApp();await self.skipWaiting();})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==main||key.startsWith(photoPrefix)&&key!==photo)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener("message",e=>{
 const action=e.data?.action,port=e.ports?.[0];
 if(!port||!['check','repair','photo'].includes(action))return;
 e.waitUntil((async()=>{
  let core=false,model=false;
  try{
   if(action==='repair')await prepareApp();
   core=await present(await caches.open(main),shell);
   if(action==='photo')await prepareModel();
   model=await present(await caches.open(photo),ocr);
  }catch{}
  port.postMessage({release:config.release,core,model});
 })());
});
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
 const path=u.pathname.slice(root.pathname.length)||"index.html";
 const key=shell.find(p=>clean(p)===path);
 if(key){
  // The installed journal opens immediately even if the network claims to
  // be online but DNS/transport is down or a captive portal returns HTML.
  e.respondWith((async()=>{
   try{return await resource(await caches.open(main),key,key,config.files[key]);}
   catch{
    try{return await fetch(url(key),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});}
    catch{return new Response('Для первого запуска подключитесь к интернету и снова откройте журнал.',{status:503,headers:{'content-type':'text/plain; charset=utf-8'}});}
   }
  })());
 }else if(ocr.includes(path)){
  e.respondWith((async()=>{
   try{return await resource(await caches.open(photo),path,'../ocr/'+path.split('/').pop(),config.photo[path]);}
   catch{return new Response('',{status:503});}
  })());
 }
});
