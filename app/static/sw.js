const CACHE="feasibleweek-v11";
const SHELL=["/","/static/styles.css","/static/app.js","/static/theme.js","/static/i18n.js","/static/manifest.webmanifest","/static/icon.svg","/static/icon-192.png","/static/icon-512.png","/static/icon-maskable-512.png","/static/demo-fallback.json"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=="GET")return; // never cache solve/parse
  if(url.pathname==="/demo"||url.pathname==="/health"){
    e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return r;}).catch(()=>caches.match(e.request)));
    return;
  }
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r;}).catch(()=>caches.match(e.request).then(hit=>hit||caches.match("/"))));
});
