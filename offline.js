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
 const get=k=>run(s=>s.get(k));
 async function save(snapshot){
  const keys=new Set(snapshot.versions.map(v=>'doc:'+v.id));
  await run(s=>{
   const req=s.get('roster');
   req.onsuccess=()=>{
    const old=req.result;
    if(!valid(old,snapshot.id))s.clear();
    else for(const v of old.versions)if(!keys.has('doc:'+v.id))s.delete('doc:'+v.id);
    s.put(snapshot,'roster');
   };
  },'readwrite');
 }
 async function storePages(id,v,pages){
  await run(s=>{
   const req=s.get('roster');
   req.onsuccess=()=>{
    const x=req.result;
    if(valid(x,id)&&x.versions.some(row=>row.id===v.id&&row.original_path===v.original_path))s.put(pages,'doc:'+v.id);
   };
  },'readwrite');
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
 state.profile=JSON.parse(localStorage.getItem(profileKey())||'null');
 offline=true;savedOffline=true;lastSync=x.time;enforceExpiry();
 render();
}
async function drawOriginal(box,v){
 if(!offline&&savedOffline&&lastSync&&deviceUser()===state.session?.user?.id){
  enforceExpiry();
  if(!lastSync||closing)return;
  const preview=await shelf.get('doc:'+v.id).catch(()=>null);
  if(preview?.length&&box.isConnected&&!closing&&state.versions.some(r=>r.id===v.id)){
   const sheet=setupDocZoom(box);
   try{
    for(const page of preview){
     const img=new Image();img.alt='Original roster';img.style.width='100%';sheet.append(img);
     const url=URL.createObjectURL(page);try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
    }
    return;
   }catch{box.replaceChildren()}
  }
 }
 if(!box.isConnected||closing)return;
 if(offline){
  enforceExpiry();
  if(!lastSync||!state.versions.some(row=>row.id===v.id))return;
  const pages=await shelf.get('doc:'+v.id);
  if(!pages?.length){box.textContent='Open this original once online to save a preview for offline use.';return}
  const sheet=setupDocZoom(box);
  for(const page of pages){
   const img=new Image();img.alt='Original roster';img.style.width='100%';sheet.append(img);
   const url=URL.createObjectURL(page);try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
  }
  return;
 }
 const id=state.session.user.id;
 const {data,error}=await db.storage.from('shiftly-originals').download(v.original_path);
 if(error)throw error;
 if(!box.isConnected||closing)return;
 await paintRoster(box,data,v.original_path);
 if(!box.isConnected||closing||!savedOffline)return;
 try{
  const canvases=[...box.querySelectorAll('canvas')];
  const pages=canvases.length?await Promise.all(canvases.map(c=>new Promise(resolve=>c.toBlob(resolve,'image/png')))):[data];
  if(pages.some(p=>!p))throw Error();
  await shelf.storePages(id,v,pages);
 }catch{notify('Preview available online only. Check storage.')}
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
  if(!names.includes('shiftdez-shell-2.6'))return false;
  const cache=await caches.open('shiftdez-shell-2.6');
  const files=['./','./index.html','./app.js','./offline.js','./splash.js','./style.css','./config.js'];
  return (await Promise.all(files.map(path=>cache.match(path)))).every(Boolean);
 }).then(ready=>{
  panel.textContent=(ready?'Offline ready':'Finish updating and reopen online')+' · Last synced '+stamp+' MYT';
 }).catch(()=>{panel.textContent+=' · Offline setup not verified.'});
}
