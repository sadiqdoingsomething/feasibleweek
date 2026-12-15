const CACHE="feasibleweek-v20";
const SHELL=["/","/static/styles.css","/static/app.js","/static/theme.js","/static/i18n.js","/static/manifest.webmanifest","/static/icon.svg","/static/icon-192.png","/static/icon-512.png","/static/icon-maskable-512.png","/static/demo-fallback.json"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=="GET")return; // never cache solve/parse
  // Health + API are network-only: a stale cached /health must never
  // report a dead server as alive (or vice versa).
  if(url.pathname==="/health"||url.pathname==="/solve"||url.pathname==="/parse-notice"||url.pathname==="/methodology")return;
  if(url.pathname==="/demo"){
    e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return r;}).catch(()=>caches.match(e.request)));
    return;
  }
  // Navigations: network-first with no-store so a new deploy is never
  // masked by a stale cached shell; cache is the offline fallback.
  if(e.request.mode==="navigate"){
    e.respondWith(fetch(e.request,{cache:"no-store"}).then(r=>{const copy=r.clone();caches.open(CACHE).then(c=>c.put("/",copy));return r;}).catch(()=>caches.match("/")));
    return;
  }
  // Static assets: cache-first (versioned cache name busts on deploy),
  // so repeat loads do not re-download the shell.
  e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return r;})));
});
