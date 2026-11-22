/* Offline local-only shell. NEVER cache customer media, authentication,
 * dynamic API responses or third-party FFmpeg WebAssembly downloads. */
const CACHE='golosovaya-free-shell-v13';
const ROOT=new URL('./',self.registration.scope);
const PATHS=['','index.html','logic.js','wasm.js','app.js','voice-transfer.js','order.html','order-client.js','order-request.mjs','icon.svg','manifest.webmanifest'];
const ALLOWED=new Set(PATHS.map(p=>new URL(p,ROOT).pathname));
self.addEventListener('install',event=>{
 event.waitUntil(
  caches.open(CACHE).then(cache=>cache.addAll(PATHS.map(p=>new URL(p,ROOT).href)))
   .then(()=>self.skipWaiting())
 );
});
self.addEventListener('activate',event=>{
 event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(k=>
   k.startsWith('golosovaya-free-shell-')&&k!==CACHE).map(k=>caches.delete(k))))
   .then(()=>self.clients.claim())
 );
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||!ALLOWED.has(url.pathname)||
    url.search||url.hash)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try{
   const response=await fetch(request);
   if(response.ok&&response.type==='basic')
    await cache.put(request,response.clone());
   return response;
  }catch{
   const stored=await cache.match(request);
   return stored||Response.error();
  }
 })());
});
