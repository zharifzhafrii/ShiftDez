'use strict';
// shiftdez-shell-2.9.4.4
// No roster or preview survives in persistent application storage.
(function removeLegacy(){
 const path=location.pathname.replace(/index[.]html$/,'');
 try{localStorage.removeItem('shiftdez.clock.'+path)}catch{}
 try{
  const name='ShiftDez-'+path;
  const req=indexedDB.open(name);
  req.onsuccess=()=>{
   const db=req.result;
   try{if(db.objectStoreNames.contains('local'))db.transaction('local','readwrite').objectStore('local').clear()}
   finally{db.close();indexedDB.deleteDatabase(name)}
  };
 }catch{}
})();
const shelf=(()=>{
 let snap=null,at=0;
 const docs=new Map(),limit=8*3600000;
 function remaining(){
  if(!snap)return 0;
  const elapsed=performance.now()-at,wall=Date.now()-snap.time;
  return elapsed>=0&&wall>=-120000?limit-Math.max(elapsed,wall):0;
 }
 const valid=(x,id)=>!!id&&!!x&&x===snap&&x.id===id&&remaining()>0;
 return {valid,remaining,
  async clear(){snap=null;docs.clear()},
  save(x){
   if(!valid(snap,x.id))docs.clear();
   snap=x;at=performance.now();
   for(const k of docs.keys())if(!x.versions.some(v=>docKey(v)===k))docs.delete(k);
  },
  async get(k){return k==='roster'?snap:docs.get(k)},
  async storePages(id,v,pages){
   if(!valid(snap,id))return;
   const size=a=>a.reduce((n,b)=>n+b.size,0);
   if(size(pages)>16777216)return;
   docs.set(docKey(v),pages);
   while(docs.size>3||size([...docs.values()].flat())>16777216)docs.delete(docs.keys().next().value);
  }
 };
})();
function docKey(v){return JSON.stringify([v.id,v.original_path,v.edited29])}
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
 if(!deviceUser()||deviceUser()!==state.session?.user?.id||!(shelf.remaining()>0)){
  stopOffline('expired');return;
 }
 expiryTimer=setTimeout(enforceExpiry,Math.min(60000,shelf.remaining()+10));
}
let failure281='';
function stopOffline(reason){
 clearTimeout(expiryTimer);
 document.querySelector('.photoView')?.close();
 resetAdmin();
 state.versions=[];state.role=null;state.profile=null;
 lastSync=0;offline=true;savedOffline=false;
 pageJobs.clear();items294={};names293={};owner294='';ready293=false;state.admin=false;shelf.clear().catch(()=>{});
 const message={
  expired:'Session expired. Reconnect and try again.',
  session:'Connect to the internet to start a new session.',
  missing:'No saved roster found. Reconnect and select Refresh Roster in Settings.',
  read:'Your saved roster could not be read. Try again or reconnect to refresh it.'
 }[reason];
 welcome('<section class="offline281"><h1>Roster unavailable</h1><p>'+message+'</p>'+button('retry','Try again','primary')+'</section>');
 app.querySelector('main').classList.add('offlineScreen281');
 bind('retry',()=>navigator.onLine?location.reload():openOffline());
}
async function cacheLatest(){
 const id=state.session?.user?.id;
 if(!id||closing||offline||deviceUser()!==id||!state.role)return;
 const time=Date.now();
 shelf.save({time,id,versions:latestOnly(),names293,items294,stale294,dates29:calendars29,dateIssue29});
 lastSync=time;savedOffline=true;enforceExpiry();
}
async function openOffline(){
 if(closing)return;
 const id=deviceUser(),x=await shelf.get('roster');
 if(!shelf.valid(x,id)||state.session?.user?.id!==id||!state.role)return stopOffline('session');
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
 return !closing&&state.role&&state.session?.user?.id===id&&deviceUser()===id&&state.versions.some(r=>docKey(r)===docKey(v));
}
async function preparePages(v,id){
 const cache=await shelf.get('roster').catch(()=>null);
 if(shelf.valid(cache,id)&&cache.versions.some(r=>docKey(r)===docKey(v))){
  const pages=await shelf.get(docKey(v)).catch(()=>null);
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
 const key=id+':'+docKey(v);
 if(!pageJobs.has(key))pageJobs.set(key,preparePages(v,id).finally(()=>pageJobs.delete(key)));
 return pageJobs.get(key);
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
 window.addEventListener('pagehide',()=>{if(lastSync)stopOffline('session')});
 window.addEventListener('pageshow',e=>{if(e.persisted)return location.reload();if(lastSync)enforceExpiry()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&lastSync)enforceExpiry()});
}

let onlineSync2943=0;
function offlineReadiness(){
 const panel=byId('offlineReady');
 if(panel)panel.textContent=lastSync?'Last synced: '+stamp281(lastSync)+' · Offline in this session only':'Connect to refresh';
}
