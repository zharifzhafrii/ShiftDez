const CACHE = 'shiftdez-shell-2.9.4.3b';
const SHELL = ['./import2943.js','./supabase-2.120.1.js','./','./index.html','./style.css','./offline.js','./app.js','./splash.js','./config.js','./manifest.json','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
// Validate all three changed assets before promoting the new offline shell.
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 const markers={'./import2943.js':'ShiftDez 2.9.4.3','./style.css':'ShiftDez 2.9.4.3b','./app.js':'ShiftDez V2.9.4.3b','./offline.js':CACHE};
 await Promise.all(SHELL.map(async path=>{
  const key=new URL(path,self.location.href);
  if(!markers[path])return cache.add(new Request(key,{cache:'reload'}));
  const url=new URL(key);url.searchParams.set('v','2.9.4.3b');
  const response=await fetch(url,{cache:'reload'});
  if(!response.ok||!(await response.clone().text()).includes(markers[path]))throw Error('Release incomplete: '+path);
  await cache.put(key,response);
 }));
})()));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key=>key.startsWith("shiftdez-shell-") && key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
const allowed=new Set(SHELL.map(p=>new URL(p,self.location.href).href));
self.addEventListener('fetch',event=>{
 const req=event.request;
 const url=new URL(req.url);if(req.mode==="navigate")url.search="";
 if(req.method!=='GET'||!allowed.has(url.href))return;
 event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.href)) || fetch(req)));
});
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())});
