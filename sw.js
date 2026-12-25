const CACHE = 'shiftdez-shell-2.9.3-pilot2';
const SHELL = ['./supabase-2.120.1.js','./','./index.html','./style.css','./offline.js','./app.js','./splash.js','./config.js','./manifest.json','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(path=>new Request(path,{cache:"reload"}))))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key=>key.startsWith("shiftdez-shell-") && key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
const allowed=new Set(SHELL.map(p=>new URL(p,self.location.href).href));
self.addEventListener('fetch',event=>{
 const req=event.request;
 const url=new URL(req.url);if(req.mode==="navigate")url.search="";
 if(req.method!=='GET'||!allowed.has(url.href))return;
 event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.href)) || fetch(req)));
});
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())});
