'use strict';
const shelf=(()=>{
 const lifetime=7*86400000;
 let opening;
 function open(){
  if(!opening)opening=new Promise((resolve,reject)=>{
   const req=indexedDB.open('ShiftDez-'+location.pathname.replace(/index\.html$/,''),1);
   req.onupgradeneeded=()=>req.result.createObjectStore('local');
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>resolve(req.result);
  });
  return opening;
 }
 async function run(fn,mode='readonly'){
  const base=await open();
  return new Promise((resolve,reject)=>{
   const tx=base.transaction('local',mode),store=tx.objectStore('local');
   const request=fn(store);
   tx.oncomplete=()=>resolve(request?.result);
   tx.onabort=()=>reject(tx.error);
  });
 }
 const clear=()=>run(s=>s.clear(),'readwrite');
 const valid=(x,id,now=Date.now())=>!!id&&x?.id===id&&Number.isFinite(x.time)&&now>=x.time&&now-x.time<lifetime;
 const raw=k=>run(s=>s.get(k));
 const aad=(id,k)=>new TextEncoder().encode(JSON.stringify([location.pathname.replace(/index\.html$/,''),id,k]));
 const pack=async(key,data,additionalData)=>{
  const iv=crypto.getRandomValues(new Uint8Array(12));
  return {iv,body:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,data)};
 };
 const unpack=(key,x,additionalData)=>crypto.subtle.decrypt({name:'AES-GCM',iv:x.iv,additionalData},key,x.body);
 async function get(k){
  const id=deviceUser();
  if(!id)return null;
  const x=await raw(k);
  if(!x)return null;
  if(x.format!==28){await clear();return null}
  const key=await raw('key28');
  if(!key||id!==deviceUser())return null;
  if(k==='roster')return JSON.parse(new TextDecoder().decode(await unpack(key,x,aad(id,k))));
  const pages=[];
  for(const [i,v] of x.items.entries())pages.push(new Blob([await unpack(key,v,aad(id,[k,i,v.type]))],{type:v.type}));
  return pages;
 }
 async function save(snapshot){
  const id=snapshot.id;
  const old=await get('roster').catch(()=>null);
  const keep=valid(old,id);
  const key=(keep&&await raw('key28'))||await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const saved=await pack(key,new TextEncoder().encode(JSON.stringify(snapshot)),aad(id,'roster'));
  if(closing||deviceUser()!==id||!state.role)return;
  const keys=new Set(snapshot.versions.map(v=>v.id));
  await run(s=>{
   if(!keep)s.clear();
   else for(const v of old.versions)if(!keys.has(v.id))s.delete('doc:'+v.id);
   s.put(key,'key28');
   s.put({...saved,format:28},'roster');
  },'readwrite');
 }
 async function storePages(id,v,pages){
  const key=await raw('key28'),k='doc:'+v.id,items=[];
  if(!key)return;
  for(const [i,p] of pages.entries()){
   if(!allowedPreview(id,v))return;
   items.push({...await pack(key,await p.arrayBuffer(),aad(id,[k,i,p.type])),type:p.type});
  }
  const x=await get('roster');
  if(valid(x,id)&&allowedPreview(id,v)&&x.versions.some(row=>row.id===v.id&&row.original_path===v.original_path))
   await run(s=>s.put({format:28,items},k),'readwrite');
 }

 return {clear,valid,get,save,storePages,lifetime};
})();
let offline=false,lastSync=0,expiryTimer,closing=false,savedOffline=false;
const authKey='sb-'+new URL(window.SHIFTDEZ_CONFIG.url).hostname.split('.')[0]+'-auth-token';
function deviceUser(){
 try{return JSON.parse(localStorage.getItem(authKey))?.user?.id}catch{return null}
}
function offlineNote(){
 if(!offline)return '';
 const date=new Date(lastSync).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'});
 return '<div class="offlineNote" role="status">Offline Mode<small>Last synced · '+esc(date)+' MYT</small></div>';
}
function latestOnly(){
 const active=new Map();
 for(const month of new Set(state.versions.map(v=>v.month))){
  for(const team of teams)for(const v of latest(month,team)?.sources||[])active.set(v.id,v);
 }
 return [...active.values()].map(({id,month,team,full_team,rows,created_at,original_path})=>({id,month,team,full_team,rows,created_at,original_path}));
}
function enforceExpiry(){
 clearTimeout(expiryTimer);
 if(!lastSync||closing)return;
 const remaining=lastSync+shelf.lifetime-Date.now();
 if(remaining<=0||remaining>shelf.lifetime||deviceUser()!==state.session?.user?.id){
  if(deviceUser()!==state.session?.user?.id){location.reload();return}
  stopOffline();return;
 }
 expiryTimer=setTimeout(enforceExpiry,remaining+10);
}
function stopOffline(){
 clearTimeout(expiryTimer);
 document.querySelector('.photoView')?.close();
 state.versions=[];state.role=null;state.profile=null;state.admin=false;state.importRows=[];state.official=null;state.importFile=null;
 lastSync=0;offline=true;savedOffline=false;
 shelf.clear().catch(()=>{});
 welcome('<h2>Connect to continue</h2><p>Open ShiftDez online to verify access and sync your roster. Offline access lasts up to seven days.</p>'+button('retry','Try again','primary')+button('signout','Sign out','plain'));
 bind('retry',()=>location.reload());bind('signout',logout);
}
async function cacheLatest(){
 const id=state.session?.user?.id;
 if(!id||closing||deviceUser()!==id)return;
 offline=false;const stamp=Date.now();
 try{await shelf.save({time:stamp,id,versions:latestOnly()});if(closing)return;lastSync=stamp;enforceExpiry();savedOffline=true}
 catch{savedOffline=false;await shelf.clear().catch(()=>{});notify('Could not save schedules offline. Check device storage.')}
}
async function openOffline(){
 if(closing)return;
 const id=deviceUser();
 const x=await shelf.get('roster').catch(()=>null);
 if(closing||!shelf.valid(x,id)||deviceUser()!==id)return stopOffline();
 state.session={user:{id}};state.role='user';state.admin=false;state.versions=x.versions;
 state.profile=readProfile();
 offline=true;savedOffline=true;lastSync=x.time;enforceExpiry();
 render();
}
const pageJobs=new Map();
let previewRun=0;
function allowedPreview(id,v){
 return !closing&&state.role&&state.session?.user?.id===id&&deviceUser()===id&&state.versions.some(r=>r.id===v.id&&r.original_path===v.original_path);
}
async function preparePages(v,id){
 const cache=await shelf.get('roster').catch(()=>null);
 if(shelf.valid(cache,id)&&cache.versions.some(r=>r.id===v.id&&r.original_path===v.original_path)){
  const pages=await shelf.get('doc:'+v.id).catch(()=>null);
  if(pages?.length)return pages;
 }
 if(offline||!navigator.onLine||!allowedPreview(id,v))return null;
 const data=await result(db.storage.from('shiftly-originals').download(v.original_path));
 if(!allowedPreview(id,v))return null;
 await checkFile(data,v.original_path);
 let pages=[data];
 if(/\.pdf$/i.test(v.original_path)){
  const lib=await import('./pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs';
  const doc=await lib.getDocument({data:await data.arrayBuffer(),isEvalSupported:false,enableXfa:false,maxImageSize:32000000}).promise;
  pages=[];
  try{
   if(doc.numPages>30)throw Error('Select a PDF of up to 30 pages.');for(let n=1;n<=doc.numPages;n++){
    if(!allowedPreview(id,v))return null;
    const p=await doc.getPage(n),base=p.getViewport({scale:1}),viewport=p.getViewport({scale:2200/Math.max(base.width,base.height)});
    const c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height;
    await p.render({canvasContext:c.getContext('2d'),viewport}).promise;
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
    c.width=c.height=0;p.cleanup();if(!blob)throw Error('Preview unavailable');pages.push(blob);
   }
  }finally{await doc.destroy()}
 }
 if(savedOffline&&allowedPreview(id,v))await shelf.storePages(id,v,pages).catch(()=>notify('Preview available online only. Check storage.'));
 return pages;
}
function getPages(v,id){
 const key=id+':'+v.id;
 if(!pageJobs.has(key))pageJobs.set(key,preparePages(v,id).finally(()=>pageJobs.delete(key)));
 return pageJobs.get(key);
}
function queuePreviews(){
 const run=++previewRun,id=state.session?.user?.id;
 if(!savedOffline||!id||offline||closing)return;
 setTimeout(async()=>{
  const month=monthKey(malaysiaToday());
  const files=latestOnly().filter(v=>v.month===month&&hasDoc(v));
  files.sort((a,b)=>Number(b.team===state.profile?.team)-Number(a.team===state.profile?.team));
  for(const v of files){
   if(run!==previewRun||offline||document.hidden||!allowedPreview(id,v))return;
   try{await getPages(v,id)}catch{ /* retry on demand or next sync */ }
  }
 },600+Math.random()*3500);
}
async function drawOriginal(box,v){
 if(lastSync)enforceExpiry();
 const id=state.session?.user?.id;
 if(!id||!allowedPreview(id,v))return;
 const pages=await getPages(v,id);
 if(!box.isConnected||!allowedPreview(id,v))return;
 if(!pages?.length){box.textContent='Preview not saved yet. Reconnect to load the original.';return}
 const sheet=setupDocZoom(box);
 for(const page of pages){
  if(!box.isConnected||!allowedPreview(id,v))return;
  const img=new Image();img.alt='Original roster';img.style.width='100%';sheet.append(img);
  const url=URL.createObjectURL(page);try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
 }
}
function attachOffline(){
 navigator.serviceWorker?.addEventListener("controllerchange",offlineReadiness);
 window.addEventListener('offline',()=>{document.querySelector('.photoView')?.close();if(state.role&&!offline){if(state.admin){state.admin=false;notify('Offline. Admin tools paused.')}openOffline()}});
 window.addEventListener('online',()=>{if(offline||!db)location.reload();else sync()});
 window.addEventListener('storage',e=>{if(e.key===authKey&&state.session&&deviceUser()!==state.session.user.id)location.reload()});
 window.addEventListener('pageshow',()=>{if(lastSync)enforceExpiry()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&lastSync)enforceExpiry()});
}

function offlineReadiness(){
 const panel=byId('offlineReady');
 if(!panel)return;
 if(!savedOffline){panel.textContent='Offline copy unavailable. Connect and refresh your roster.';return}
 const stamp=new Date(lastSync).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'});
 panel.textContent='Last synced · '+stamp+' MYT';
 const controller=navigator.serviceWorker?.controller;
 if(!controller||!window.caches){
  panel.textContent+=' · Reopen online to finish offline setup.';return;
 }
 caches.keys().then(async names=>{
  if(!names.includes('shiftdez-shell-2.8'))return false;
  const cache=await caches.open('shiftdez-shell-2.8');
  const files=['./','./index.html','./app.js','./offline.js','./splash.js','./style.css','./config.js'];
  return (await Promise.all(files.map(path=>cache.match(path)))).every(Boolean);
 }).then(ready=>{
  panel.textContent=(ready?'Offline ready':'Finish updating and reopen online')+' · Last synced '+stamp+' MYT';
 }).catch(()=>{panel.textContent+=' · Offline setup not verified.'});
}
