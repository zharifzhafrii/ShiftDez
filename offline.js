'use strict';
// Use a fresh HTTPS server clock at sync and a monotonic floor while open.
// A browser cannot attest elapsed time across a fully offline restart.
const lease2943=(()=>{
 let floor=0,tick=0;
 const key='shiftdez.clock.'+location.pathname.replace(/index[.]html$/,'');
 async function anchor(){
  let issue='network';
  for(const path of ['./sw.js','./index.html']){
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),3500);
   try{
    const res=await fetch(path+'?sync='+Date.now()+'-'+Math.random().toString(36).slice(2),{method:'GET',cache:'no-store',signal:ctl.signal,mode:'same-origin'});
    if(!res.ok)continue;
    const date=Date.parse(res.headers.get('Date')),age=Number(res.headers.get('Age')||0);
    if(!Number.isFinite(date))continue;
    const wall=Date.now();
    const stamp=Math.abs(date-wall)<=120000?date:date+age*1000;
    if(!Number.isFinite(stamp)||age<0||Math.abs(wall-stamp)>120000){issue='clock';continue}
    try{localStorage.setItem(key,String(stamp))}catch{issue='storage';break}
    floor=stamp;tick=performance.now();return stamp;
   }catch{}finally{clearTimeout(timer)}
  }
  throw Error(issue);
 }
 function now(){
  try{
   const wall=Date.now(),mono=performance.now(),saved=Number(localStorage.getItem(key));
   if(!Number.isFinite(saved)||saved<=0)return Infinity;
   const next=Math.max(saved,floor?floor+Math.max(0,mono-tick):0,wall);
   if(next-wall>120000)return Infinity;
   floor=next;tick=mono;
   if(next-saved>=1000)localStorage.setItem(key,String(Math.floor(next)));
   return next;
  }catch{return Infinity}
 }
 return {anchor,now};
})();
const shelf=(()=>{
 const lifetime=7*86400000;
 let opening;
 function open(){
  if(!opening)opening=new Promise((resolve,reject)=>{
   const req=indexedDB.open('ShiftDez-'+location.pathname.replace(/index\.html$/,''),1);
   req.onupgradeneeded=()=>req.result.createObjectStore('local');
   req.onerror=()=>{opening=null;reject(req.error)};
   req.onsuccess=()=>{
    const db=req.result;
    db.onclose=()=>{opening=null};
    db.onversionchange=()=>{opening=null;db.close()};
    resolve(db);
   };
  });
  return opening;
 }
 async function run(fn,mode='readonly'){
  const base=await open();
  return new Promise((resolve,reject)=>{
   let tx;
   try{tx=base.transaction('local',mode)}catch(e){opening=null;reject(e);return}
   const store=tx.objectStore('local');
   const request=fn(store);
   tx.oncomplete=()=>resolve(request?.result);
   tx.onabort=()=>reject(tx.error);
  });
 }
 const clear=()=>run(s=>s.clear(),'readwrite');
 const valid=(x,id,now=lease2943.now())=>!!id&&x?.lease===2943&&x.id===id&&Number.isFinite(x.time)&&now>=x.time&&now-x.time<lifetime;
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
  if(x.format!==28)return null
  const key=await raw('key28');
  if(!key||id!==deviceUser())return null;
  if(k==='roster')return JSON.parse(new TextDecoder().decode(await unpack(key,x,aad(id,k))));
  const pages=[];
  for(const [i,v] of x.items.entries())pages.push(new Blob([await unpack(key,v,aad(id,[k,i,v.type]))],{type:v.type}));
  return pages;
 }
 async function save(snapshot){
  const id=snapshot.id;
  const old=await get('roster').catch(e=>{if(['OperationError','DataError'].includes(e.name))return null;throw e});
  const keep=valid(old,id);
  const key=(keep&&await raw('key28'))||await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const saved=await pack(key,new TextEncoder().encode(JSON.stringify(snapshot)),aad(id,'roster'));
  if(closing||deviceUser()!==id||!state.role)throw Error('Session changed');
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
function stamp281(time){
 const date=new Date(time),timeZone='Asia/Kuala_Lumpur';
 return date.toLocaleDateString('en-GB',{timeZone,day:'numeric',month:'short',year:'numeric'})+', '+date.toLocaleTimeString('en-US',{timeZone,hour:'numeric',minute:'2-digit'}).replace(/\s+/g,' ');
}
function offlineNote(screen){
 if(!offline)return '';
 const icon='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l20 20M2 8a16 16 0 0 1 4-2.4M10 4.2A16 16 0 0 1 22 8M5 12a11 11 0 0 1 5-2.2M16 10.4q1.7.6 3 1.6M8.5 16a6 6 0 0 1 6-0.6"/><circle cx="12" cy="19.5" r="1.3" fill="currentColor" stroke="none"/></svg>';
 const sync=screen==='Settings'?'':'<small>Last synced: '+esc(stamp281(lastSync))+'</small>';
 return '<div class="offlineNote" role="status">'+icon+'<span>Offline Mode</span>'+sync+'</div>';
}
function latestOnly(){
 const active=new Map();
 for(const month of new Set(state.versions.map(v=>v.month))){
  for(const team of teams)for(const v of latest(month,team)?.sources||[])active.set(v.id,v);
 }
 return [...active.values()].map(({id,month,team,full_team,rows,created_at,edited29,original_path})=>({id,month,team,full_team,rows,created_at,edited29,original_path}));
}
function enforceExpiry(){
 clearTimeout(expiryTimer);
 if(!lastSync||closing)return;
 const remaining=lastSync+shelf.lifetime-lease2943.now();
 if(remaining<=0||remaining>shelf.lifetime||deviceUser()!==state.session?.user?.id){
  if(deviceUser()!==state.session?.user?.id){location.reload();return}
  stopOffline('expired');return;
 }
 expiryTimer=setTimeout(enforceExpiry,Math.min(60000,remaining+10));
}
let failure281='',readJob281;
function stopOffline(reason){
 clearTimeout(expiryTimer);
 document.querySelector('.photoView')?.close();
 resetAdmin();
 state.versions=[];state.role=null;state.profile=null;
 lastSync=0;offline=true;savedOffline=false;
 if(reason==='expired')shelf.clear().catch(()=>{});
 const message={
  expired:'Offline access expired or time could not be verified. Reconnect with automatic date and time enabled.',
  session:'Open ShiftDez online on this device and sign in before using it offline.',
  missing:'No saved roster found. Reconnect and select Refresh Roster in Settings.',
  read:'Your saved roster could not be read. Try again or reconnect to refresh it.'
 }[reason];
 welcome('<section class="offline281"><h1>Roster unavailable</h1><p>'+message+'</p>'+button('retry','Try again','primary')+'</section>');
 app.querySelector('main').classList.add('offlineScreen281');
 bind('retry',()=>navigator.onLine?location.reload():openOffline());
}
async function verified281(id,stamp){
 const data=await shelf.get('roster');
 if(!shelf.valid(data,id)||data.time!==stamp||!data.versions?.length)throw Error('Readback failed');
}
async function cacheLatest(){
 const id=state.session?.user?.id;
 if(!id||closing||deviceUser()!==id)return;
 offline=false;
 let stamp;
 try{stamp=await lease2943.anchor()}catch(e){
  if(closing||offline||deviceUser()!==id||!state.role)return;
  savedOffline=false;
  failure281=e.message==='storage'?'Offline storage unavailable.':e.message==='clock'?'Offline copy pending · Verify device time.':'Offline copy pending · Retry online.';
  return;
 }
 if(closing||offline||deviceUser()!==id||!state.role)return;
 const versions=latestOnly();
 if(!versions.length){savedOffline=false;failure281='No published roster to save.';await shelf.clear().catch(()=>{});return}
 for(let i=0;i<2;i++){
  try{
   await shelf.save({lease:2943,time:stamp,id,versions,names293,items294,stale294,dates29:calendars29,dateIssue29});
   if(closing||offline||!state.role||deviceUser()!==id)return;
   await verified281(id,stamp);
   if(closing||offline||!state.role||deviceUser()!==id)return;
   lastSync=stamp;enforceExpiry();savedOffline=true;failure281='';return;
  }catch(e){
   failure281=e.name==='QuotaExceededError'?'Device storage full. Free space and refresh.':'Offline save unavailable ('+e.name+'). Refresh while online.';
   if(!i)await new Promise(r=>setTimeout(r,400));
   if(closing||offline||!state.role||deviceUser()!==id)return;
  }
 }
 savedOffline=false;notify(failure281);
}
function openOffline(){
 if(!readJob281)readJob281=restore281().finally(()=>{readJob281=null});
 return readJob281;
}
async function restore281(){
 if(closing)return;
 const id=deviceUser();
 if(!id)return stopOffline('session');
 let x,reason='missing';
 for(const delay of [0,300,850]){
  if(delay)await new Promise(r=>setTimeout(r,delay));
  if(closing||deviceUser()!==id)return;
  try{x=await shelf.get('roster');if(x)break}catch{reason='read'}
 }
 if(closing||deviceUser()!==id)return;
 if(!x||x.id!==id||!x.versions?.length)return stopOffline(reason);
 if(!shelf.valid(x,id))return stopOffline('expired');
 resetAdmin();
 state.session={user:{id}};state.role='user';state.admin=false;state.versions=x.versions;items294=x.items294||{};owner294=id;stale294=!!x.stale294;names293=x.names293||{};ready293=false;
 useDates29(x.dates29,id);dateIssue29=!!x.dateIssue29;
 state.profile=readProfile();state.team=teams.includes(state.profile?.team)?state.profile.team:teams[0];
 offline=true;savedOffline=true;lastSync=x.time;enforceExpiry();if(!lastSync)return;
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
  if(pages?.length&&shelf.valid(cache,id)&&allowedPreview(id,v))return pages;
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
 window.addEventListener('online',()=>{if(!db||!state.role)location.reload();else sync()});
 window.addEventListener('storage',e=>{if(e.key===authKey&&state.session&&deviceUser()!==state.session.user.id)location.reload()});
 window.addEventListener('pagehide',()=>{if(lastSync)lease2943.now()});
 window.addEventListener('pageshow',()=>{if(lastSync)enforceExpiry()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&lastSync)enforceExpiry()});
}

let onlineSync2943=0;
function offlineReadiness(){
 const panel=byId('offlineReady');
 if(!panel)return;
 if(!savedOffline){
  const status=failure281||'Offline copy unavailable.';
  panel.textContent=onlineSync2943&&!offline?'Updated: '+stamp281(onlineSync2943)+' · '+status:status;
  return;
 }
 const stamp=stamp281(lastSync);
 panel.textContent='Last synced: '+stamp;
 const controller=navigator.serviceWorker?.controller;
 if(!controller||!window.caches){
  panel.textContent+=' · Reopen online to finish offline setup.';return;
 }
 caches.keys().then(async names=>{
  if(!names.includes('shiftdez-shell-2.9.4.3b'))return false;
  await verified281(deviceUser(),lastSync);const cache=await caches.open('shiftdez-shell-2.9.4.3b');
  const files=['./supabase-2.120.1.js','./','./index.html','./app.js','./offline.js','./splash.js','./style.css','./config.js'];
  return (await Promise.all(files.map(path=>cache.match(path)))).every(Boolean);
 }).then(ready=>{
  panel.textContent=ready&&offline?'Last synced: '+stamp:(ready?'Offline ready':'Finish updating and reopen online')+' · Last synced: '+stamp;
 }).catch(()=>{panel.textContent+=' · Offline setup not verified.'});
}
