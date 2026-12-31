'use strict';
const app = document.getElementById('app');
const cfg = window.SHIFTDEZ_CONFIG;
const db = navigator.onLine===false?null:window.supabase?.createClient(cfg.url,cfg.key,{auth:{storageKey:authKey,detectSessionInUrl:false}});
const teams = ['TV Editorial','Reporters','Digital Editorial'];
const codes = {X:'Off Day',AL:'Annual Leave',MC:'Medical Leave',CL:'Compassionate Leave',PH:'Public Holiday',RPH:'Replacement Public Holiday',M:'Evening Shift · 3 PM–12 AM',AC:'TV3 · BP 0930, B130',A:'TV3 · BP 0930 (Friday)',DBU:'TV3 · RP 1730, BU8',BUF:'Buletin Utama · Foreign Segment',R1:'TV9 · 7 PM',R2:'TV9 · 7 PM',BD:'Buletin Didik · 7 PM',NL:'Nightline · 12 AM',P:'Parliament',TR:'Training',HRT:'HR Training',PRN:'Election Coverage',KJH:'Karnival Jom Heboh',MM:'Mentor Mentee',BOD:'Book of the day',MR:'Mockrun',STB:'Standby Reader',JR:'Jom Ronda',K9:'Khas TV9'};
const esc = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey = date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const parseDate = value=>new Date(value+'T12:00:00');
const fmt = (value,opts)=>parseDate(value).toLocaleDateString('en-MY',opts||{weekday:'long',day:'numeric',month:'long'});
const monthKey = value=>value.slice(0,7)+'-01';
const daysIn = month=>{const d=parseDate(month);return new Date(d.getFullYear(),d.getMonth()+1,0).getDate()};
const dayDate = (month,n)=>month.slice(0,8)+String(n).padStart(2,'0');
const shiftDate = (value,delta)=>{const d=parseDate(value);d.setDate(d.getDate()+delta);return dateKey(d)};
const shiftMonth = (value,delta)=>{const d=parseDate(monthKey(value));d.setMonth(d.getMonth()+delta);return dateKey(d)};
function malaysiaToday(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
const state = {session:null,role:null,versions:[],profile:null,tab:'Home',date:malaysiaToday(),team:'Reporters',query:'',admin:false,importRows:[],importFile:null,importMonth:malaysiaToday().slice(0,7),importTeam:'Reporters'};
let confirmDraft = false, notificationTimer;
function notify(message){const t=document.getElementById('toast');const nav=document.querySelector('#app .nav');t.style.bottom=nav?(nav.offsetHeight+14)+'px':'';t.textContent=message;t.style.display='block';clearTimeout(notificationTimer);notificationTimer=setTimeout(()=>t.style.display='none',4500)}
function friendly(e){
 const m=e?.message||String(e);
 if(/admin session|authenticator code|owner verification/i.test(m))return 'Verify again with a new ShiftDez code.';
 if(e?.status===429||/rate.limit|too many requests/i.test(m))return 'Too many sign-ins on this network. Keep the app installed and try again later.';
 if(/network|fetch|load failed|timeout|connection/i.test(m))return 'Connection interrupted. Reconnect and try again.';
 if(/policy|permission denied/i.test(m))return 'Access denied. Check your role with the Super Admin.';
 return m;
}
function report(error){notify(friendly(error))}
function byId(id){return document.getElementById(id)}
function button(id,label,cls=''){return '<button id="'+id+'" class="'+cls+'">'+esc(label)+'</button>'}
function bind(id,handler){const node=byId(id);if(node)node.addEventListener('click',async e=>{try{await handler(e)}catch(error){report(error)}})}
const readingCodes={Reporters:['A','AC','C','BU','BUF','DBU','R','R1','R2','BD','NL','MR-DBU'],'Digital Editorial':['R','AC','BUF','DBU']};
const teamCodes={
 Reporters:{...codes,A:'TV3 · BP 09:30',C:'TV3 · 13:30',BU:'TV3 · 20:00',R:'TV9 · 19:00',PS:'Photoshoot',K9:'Khas TV9','MR-DBU':'Mockrun · DBU'},
 'TV Editorial':{A:'07:00–16:00',B1:'12:00–21:00 · BU',B2:'12:00–21:00 · Assist B130',C:'15:00–00:00',LED1:'Lead editor · 11:00–21:00',LED2:'Assistant lead · 12:00–21:00'},
 'Digital Editorial':{D1:'07:00–16:00',D2:'15:00–00:00',D3:'12:00–21:00',E:'Editor of the day',R:'News reading',AC:'News reading',BUF:'News reading · BU/F',DBU:'News reading · D/BU',PC:'Podcast',DP:'Digital production',BCP:'Digital production',MJ:'Reporting'}
};
function status(code,team='Reporters'){
 const v=String(code??'').trim().toUpperCase().replace(/\s*\/\s*/g,'/').replace(/^LED +/,'LED');
 if(code==null)return {label:'No roster',detail:'No published schedule',type:'unknown'};
 if(['-','–','—'].includes(v))return {label:'No assignment',detail:'Not scheduled for this team',type:'inactive'};
 if(v==='MDT'&&team==='Reporters')return {label:'On Duty',detail:'Mandat',type:'duty'};
 if(v==='MOJO')return {label:'On Duty',detail:'MOJO',type:'duty'};
 if(v==='ML')return {label:'Marriage Leave',detail:'ML',type:'leave'};
 if(['OFF','OFF DAY','REST DAY'].includes(v))return status(v==='REST DAY'?'RD':'X',team);
 if(!v)return {label:'On Duty',detail:'Regular Duty',type:'duty'};
 if(['X','RD'].includes(v))return {label:'Off Day',detail:v==='RD'?'Rest Day':'Off Day',type:'off'};
 if(['AL','MC','CL','PH','RPH'].includes(v))return {label:codes[v],detail:v,type:['PH','RPH'].includes(v)?'ph291':'leave'};
 if(v==='BOD')return {label:'Off Day',detail:codes.BOD,type:'off'};
 if(team==='Reporters'&&v==='DIGITAL')return {label:'Digital',detail:'Assigned to Digital Editorial',type:'transfer'};
 const dict={TR:'Training',PRN:'Election coverage',KJH:'Karnival Jom Heboh','PRN SW':'PRN SW','PRN SWAK':'PRN SWAK',...teamCodes[team]};
 const parts=Object.hasOwn(dict,v)?[v]:v.split('/').map(x=>x.trim());
 if(parts.some(p=>!Object.hasOwn(dict,p)))return {label:'Check roster',detail:v+' · Verify original',type:'review'};
 return {label:'On Duty',detail:v+' · '+parts.map(p=>dict[p]).join(' / '),type:parts.some(p=>readingCodes[team]?.includes(p))?'special':'duty'};
}

function badge(s){return '<span class="badge '+s.type+'">'+esc(s.label)+'</span>'}
const navPaths282=[
  "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4M17 3v4M3 10h18M8 14h1m5 0h1M8 17h1",
  "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2a7 5 0 0 1 14 0v2M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6",
  "M10 2h4l.5 2.4 1.8.8 2.1-1.3 2.8 2.8-1.3 2.1.7 1.7 2.4.5v3l-2.4.5-.7 1.7 1.3 2.1-2.8 2.8-2.1-1.3-1.8.8L14 23h-4l-.5-2.4-1.8-.8-2.1 1.3-2.8-2.8 1.3-2.1-.7-1.7L1 14v-3l2.4-.5.7-1.7-1.3-2.1 2.8-2.8 2.1 1.3 1.8-.8ZM15.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z"
];
function renderTab(content){
 let panel=byId('tabContent');
 if(!panel){
  app.innerHTML='<main><header class="brand"><img width="39" height="39" src="icon-192.png" alt=""><strong>ShiftDez</strong><span class="spacer"></span><small id="profileLabel"></small></header><div id="tabContent"></div></main><nav class="nav" aria-label="Main">'+['Home','Roster','Team','Settings'].map((n,i)=>'<button type="button" data-tab="'+n+'"><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="'+navPaths282[i]+'"/></svg></span>'+n+'</button>').join('')+'</nav>';
  panel=byId('tabContent');
  for(const b of app.querySelectorAll('.nav [data-tab]')){
   b.onclick=()=>{
    const next=b.dataset.tab;
    if(next===state.tab)return;
    if(state.tab==='Home')state.date=malaysiaToday();
    state.tab=next;render();
    if(scrollRoot282().scrollTop)scrollRoot282().scrollTo(0,0);
   };
  }
 }
 const label=byId('profileLabel'),name=displayName()||'';
 if(label.textContent!==name)label.textContent=name;
 const active=state.tab==='Archive'?'Settings':state.tab;
 for(const b of app.querySelectorAll('.nav [data-tab]')){
  const on=active===b.dataset.tab;
  if(on===b.classList.contains('active'))continue;
  b.classList.toggle('active',on);
  if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 const reset=panel.dataset.screen!==state.tab||!['Roster','Team'].includes(state.tab);const top=panel.scrollTop;
 panel.dataset.screen=state.tab;
 panel.innerHTML=content;
 panel.scrollTop=reset?0:top;
 fitTabs281(panel);
}
let observer281;
function fitTabs281(panel){
 if(typeof ResizeObserver==='undefined')return;
 observer281?.disconnect();
 byId('pages281')?.remove();
 panel.classList.remove('tight281');
 panel.onscroll=null;
 if(!['Home','Settings'].includes(state.tab))return;
 const pages=document.createElement('div');
 pages.id='pages281';
 pages.innerHTML='<button>‹ Previous</button><small></small><button>Next ›</button>';
 pages.hidden=true;
 panel.after(pages);
 const [prev,label,next]=pages.children;
 const step=()=>Math.max(1,panel.clientHeight-64);
 const index=()=>Math.ceil(panel.scrollTop/step());
 function update(){
  const end=panel.scrollHeight-panel.clientHeight;
  prev.disabled=panel.scrollTop<1;
  next.disabled=panel.scrollTop>=end-1;
  label.textContent=(1+index())+' / '+(1+Math.ceil(end/step()));
 }
 function move(delta){
  panel.scrollTop=(index()+delta)*step();
  update();
 }
 prev.onclick=()=>move(-1);next.onclick=()=>move(1);
 panel.onscroll=update;
 function measure(){
  if(!panel.isConnected||!pages.isConnected)return;
  const y=panel.scrollTop;
  pages.hidden=true;
  panel.style.removeProperty('--room291');
  const legend=panel.querySelector('.legend');
  if(legend){
   legend.classList.remove('two291');
   if(legend.clientWidth<365||legend.scrollWidth>legend.clientWidth)legend.classList.add('two291');
  }
  panel.classList.remove('tight281');
  if(panel.scrollHeight>panel.clientHeight)panel.classList.add('tight281');
  if(panel.dataset.screen==='Home'){
   const last=panel.lastElementChild;
   if(last){
    const free=panel.getBoundingClientRect().bottom-last.getBoundingClientRect().bottom-14;
    panel.style.setProperty('--room291',Math.max(0,Math.min(16,Math.floor(free/3)))+'px');
    if(panel.scrollHeight>panel.clientHeight)panel.style.removeProperty('--room291');
   }
  }
  pages.hidden=!!panel.querySelector('#edit285[open],#installHelp:not([hidden])')||panel.scrollHeight<=panel.clientHeight;
  panel.scrollTop=y;
  update();
 }
 observer281=new ResizeObserver(measure);
 observer281.observe(panel.parentElement);
 for(const child of panel.children)observer281.observe(child);
 measure();
}
async function captcha28(){
 const key=window.SHIFTDEZ_TURNSTILE;
 if(!key)return {};
 if(!navigator.onLine)throw Error('Reconnect to verify sign-in.');
 const dialog=document.createElement('dialog');
 dialog.className='mfa27';
 dialog.innerHTML='<h2>Verify sign-in</h2><div class="challenge28"></div><button type="button" class="plain">Cancel</button>';
 document.body.append(dialog);
 let widget,timer;
 try{
  dialog.showModal();
  return await new Promise((resolve,reject)=>{
   const fail=()=>reject(Error('Verification incomplete. Please try again.'));
   dialog.oncancel=fail;
   dialog.querySelector('button').onclick=fail;
   timer=setTimeout(fail,90000);
   const render=()=>{
    if(!dialog.isConnected)return;
    try{widget=window.turnstile.render(dialog.querySelector('.challenge28'),{sitekey:key,size:'flexible',callback:captchaToken=>resolve({captchaToken}),'error-callback':fail,'expired-callback':fail})}catch{fail()}
   };
   if(window.turnstile)render();
   else loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit').then(render,fail);
  });
 }finally{
  clearTimeout(timer);
  try{if(widget!==undefined)window.turnstile.remove(widget)}finally{dialog.remove()}
 }
}

function loginView(){
 app.innerHTML='<main class="login"><div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div><h1>Welcome</h1><p class="muted">Know your shift. Own your day.</p><div class="card"><form id="login"><label for="email">Email</label><input id="email" type="email" required autocomplete="email"><label for="password">Password</label><input id="password" type="password" required autocomplete="current-password"><br><br><button class="primary">Sign in</button></form><p class="note" style="margin-top:16px">Contact your ShiftDez administrator for access.</p></div><p class="footer">Developed by MZZAD</p></main>';
 byId('login').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');if(Number(localStorage.getItem('sd27login'))>Date.now())return notify('Wait a minute before trying again.');
 btn.disabled=true;try{const {error}=await db.auth.signInWithPassword({email:byId('email').value,password:byId('password').value,options:await captcha28()});if(error)throw error;localStorage.removeItem('sd27login');localStorage.removeItem('sd27fail');await initialize()}catch(error){
 const count=Number(localStorage.getItem('sd27fail')||0)+1;localStorage.setItem('sd27fail',count);
 if(error.status===429||count>=5){localStorage.setItem('sd27login',Date.now()+60000);localStorage.removeItem('sd27fail');notify('Too many attempts. Try again later.')}
 else notify('Sign-in failed. Check credentials or your connection.');
 }finally{btn.disabled=false}};
}

const brand='<div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div>';
const admin=()=>!offline&&['admin','super_admin'].includes(state.role);
const keyName=name=>String(name||'').trim().replace(/\s+/g,' ').toUpperCase();
const normal=name=>keyName(name).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
let names293={},ready293=false;
const staffKey293=(t,n)=>t+'|'+keyName(n);
const full293=(t,n)=>staff294(t,n).alias||names293[key294(t,n)]||normal(n);
const units293=['General','Putrajaya','Business','Didik','Trainee','Paid'];
function unit293(name){
 const k=keyName(name);
 return (units293.find(u=>keyName(u)===k)||({'GENERAL DESK':'General',BIZNES:'Business',TRAINEES:'Trainee',OTHER:'',OTHERS:''})[k])??null;
}
function detail293(row,s,team){
 return team==='Reporters'&&s.label==='On Duty'&&!s.transferred&&unit294(row,team)?s.detail+' • '+unit294(row,team):s.detail;
}
const label294=t=>t==='Reporters'?'Multimedia Journalist':t;
let items294={},owner294='',stale294=false;
// Do not match on a person's display nickname. Only use an unambiguous roster alias.
function key294(t,n){
 const k=staffKey293(t,n);
 if(items294['staff|'+k]||names293[k])return k;
 const candidate=k.replace(/ [(]T[)]$/,' (TRAINEE)');
 if(items294['staff|'+candidate])return candidate;
 if(items294['staff|'+k+' (TRAINEE)'])return k+' (TRAINEE)';
 const keys=Object.keys(items294).filter(x=>x.startsWith('staff|'+t+'|')&&keyName(items294[x].short)===keyName(n)&&keyName(n));
 return keys.length===1?keys[0].slice(6):k;
}
function staff294(t,n){
 const key=key294(t,n),p=items294['staff|'+key]||{};
 if(t!=='Reporters')return p;
 if(/^YUSRINA( [(](T|TRAINEE)[)])?$/.test(keyName(n))&&!p.end)return {...p,end:'2027-01-22'};
 if(keyName(n)==='IZABELLE'&&!p.unit)return {...p,unit:'Business'};
 return p;
}
const between294=(d,a,b)=>(!a||d>=a)&&(!b||d<=b);
const active294=(p,d)=>p.active!=='no'&&between294(d,p.start,p.end);
const loan294=(p,d)=>p.loan&&between294(d,p.from,p.until)?p.loan:'';
function unit294(row,t){
 if(t!=='Reporters')return '';
 const p=staff294(t,row.name);
 if(p.unit)return p.unit;
 if(/\((T|TRAINEE)\)$/i.test(row.name.trim()))return 'Trainee';
 if(units293.includes(row.unit))return row.unit;
 for(const v of state.versions){
  if(v.team!==t)continue;
  const match=v.rows.find(r=>keyName(r.name)===keyName(row.name));
  if(units293.includes(match?.unit))return match.unit;
 }
 return '';
}
function code294(value,t,n){
 const s=status(value,t),p=staff294(t,n);
 const hybrid=p.hybrid==='yes'||((!p.hybrid||p.hybrid==='auto')&&t==='Digital Editorial'&&keyName(n)==='FAHMOS');
 return hybrid&&['duty','review','special'].includes(s.type)?{type:'duty',detail:'Hybrid',label:'On Duty'}:s;
}
function transfer294(row,t,d){
 const p=staff294(t,row.name),loan=loan294(p,d);
 if(loan)return {team:loan,name:p.target||row.name};
 if(t==='Reporters'&&!p.loan&&/^ZULFAK[H]?RI$/.test(keyName(row.name))){
  const matches=latest(monthKey(d),'Digital Editorial')?.rows.filter(r=>/^ZULFAK[H]?RI$/.test(keyName(r.name)))||[];
  if(matches.length===1)return {team:'Digital Editorial',name:matches[0].name};
 }
 if(t==='Reporters'&&keyName(row.days[+d.slice(-2)-1])==='DIGITAL')return {team:'Digital Editorial',name:row.name};
}
function staffDay(row,t,d){
 const p=staff294(t,row.name),i=+d.slice(-2)-1;
 if(!active294(p,d))return status('-');
 const to=transfer294(row,t,d);
 if(!to)return code294(row.days[i],t,row.name);
 const dest=latest(monthKey(d),to.team)?.rows.find(r=>key294(to.team,r.name)===key294(to.team,to.name));
 const actual=dest&&!active294(staff294(to.team,dest.name),d)?status('-'):code294(dest?.days[i],to.team,to.name);
 return {...actual,detail:label294(to.team)+' · '+actual.detail,transferred:true,destination:to.team};
}
// Share one filtered list between the Team page and both daily totals.
function people294(t,d){
 const rows=latest(monthKey(d),t)?.rows||[];
 const result=rows.filter(r=>active294(staff294(t,r.name),d)&&!transfer294(r,t,d));
 for(const source of teams){
  if(source===t)continue;
  for(const r of latest(monthKey(d),source)?.rows||[]){
   const dest=transfer294(r,source,d);
   if(dest?.team!==t||!active294(staff294(source,r.name),d)||rows.some(x=>key294(t,x.name)===key294(t,dest.name))||result.some(x=>keyName(x.name)===keyName(dest.name)))continue;
   result.push({name:dest.name,days:[]});
  }
 }
 return result;
}
function events294(d){
 return Object.entries(items294).filter(([k,e])=>k.startsWith('event|')&&(!d||e.date===d)).sort((a,b)=>(a[1].date+a[1].time).localeCompare(b[1].date+b[1].time));
}
function reminders294(d){
 return events294(d).map(([,e])=>'<aside class="event294"><strong>'+esc(e.title)+'</strong><small>'+esc([e.time,e.place].filter(Boolean).join(' · '))+'</small>'+esc(e.notes)+'</aside>').join('');
}
async function directory293(uid,snap){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),9000);
 const valid=()=>!closing&&!offline&&deviceUser()===uid;
 try{
  const data=await result(db.rpc('read294').abortSignal(ctl.signal));
  if(!data?.items||!data?.names)throw Error('Incomplete directory');
  if(valid()){items294=data.items;names293=data.names;ready293=true;owner294=uid;stale294=false}
 }catch{
  if(!valid())return;
  ready293=false;stale294=true;
  if(owner294!==uid){items294=snap?.items294||{};names293=snap?.names293||{};owner294=uid}
 }finally{clearTimeout(timer)}
}
async function write294(box,item,payload,extra={}){
 const uid=deviceUser();
 if(!ready293||uid!==owner294||!state.admin||security.locked||!adminOnline()||Date.now()>=security.until)throw Error('Refresh roster and unlock admin first');
 box.inert=true;
 try{
  await result(db.rpc('write294',{item,payload,prior:items294[item]??null,...extra}));
  if(deviceUser()!==uid||closing||offline)return;
  if(payload)items294[item]=payload;else delete items294[item];
  if(item.startsWith('staff|'))names293[item.slice(6)]=extra.new_name||null;
  await cacheLatest();
  if(box.isConnected&&state.admin&&!security.locked)notify('Saved');
 }finally{box.inert=false}
}
function eventAdmin294(box,valid){
 const section=document.createElement('section');section.className='card';box.prepend(section);
 if(!ready293){section.textContent='Events unavailable. Refresh roster.';return}
 function edit(id){
  const e=items294[id]||{};
  section.innerHTML='<h2>Events &amp; Reminders</h2><small>Visible to everyone. Does not change shifts or public holidays.</small>'+
   ['date','title','time','place','notes'].map(k=>'<label>'+({date:'Date',title:'Event title',time:'Time (optional)',place:'Location (optional)',notes:'Notes (optional)'})[k]+'<input id="ev'+k+'" type="'+(['date','time'].includes(k)?k:'text')+'" maxlength="'+(k==='notes'?500:180)+'"></label>').join('')+
   button('eventSave',id?'Update event':'Add event','primary')+(id?button('eventCancel','Cancel')+button('eventDelete','Delete event','danger'):'');
  const fields=['date','title','time','place','notes'];
  for(const k of fields)byId('ev'+k).value=e[k]||(k==='date'?malaysiaToday():'');
  bind('eventSave',async()=>{
   if(!valid())return;
   const data=Object.fromEntries(fields.map(k=>[k,byId('ev'+k).value.trim()]));
   if(!data.date||!data.title)throw Error('Enter a date and title');
   await write294(box,id||'event|'+crypto.randomUUID(),data);
   if(valid())edit();
  });
  bind('eventCancel',()=>edit());
  bind('eventDelete',async()=>{if(valid()&&confirm('Delete '+e.title+'?')){await write294(box,id,null);if(valid())edit()}});
  for(const [key,event] of events294()){
   const b=document.createElement('button');b.className='list-button';b.textContent=[event.date,event.time,event.title].filter(Boolean).join(' · ')+' ›';
   b.onclick=()=>{edit(key);section.scrollIntoView({block:'start'})};section.append(b);
  }
 }
 edit();
}
function staffAdmin293(box){
 if(!ready293){box.textContent='Directory unavailable. Refresh roster and try again.';return}
 box.innerHTML='<section class="card"><label>Home team<select id="team293"></select></label><label>Search<input type="search" id="find294"></label><label>Roster name<select id="short293"></select></label><div id="fields294"></div></section>';
 const team=byId('team293'),q=byId('find294'),names=byId('short293'),form=byId('fields294');
 for(const t of teams)team.add(new Option(label294(t),t));
 function paint(){
  const t=team.value,all=new Set(state.versions.filter(v=>v.team===t).flatMap(v=>v.rows.map(r=>keyName(r.name))));
  for(const k of Object.keys(items294))if(k.startsWith('staff|'+t+'|'))all.add(k.split('|')[2]);
  names.replaceChildren(new Option('Choose a name',''));
  for(const n of all)if(keyName(n+' '+full293(t,n)).includes(keyName(q.value)))names.add(new Option(normal(n),n));
  load();
 }
 function load(){
  form.replaceChildren();
  const t=team.value,n=names.value;if(!n)return;
  const key=key294(t,n),p=staff294(t,n),prior=names293[key]??null;
  const fields={short:'Alternate short name in roster',full:'Full name',alias:'Display name (optional)',unit:'Unit',active:'Active',start:'Service start',end:'Last service day',hybrid:'Hybrid',loan:'Temporary assignment',target:'Roster name in receiving team (if different)',from:'First day',until:'Last day (blank for open-ended)'};
  const choices={unit:['',...units293],active:['yes','no'],hybrid:['auto','yes','no'],loan:['',...teams.filter(x=>x!==t)]};
  for(const [k,label] of Object.entries(fields)){
   const l=document.createElement('label');l.textContent=label;
   const el=document.createElement(choices[k]?'select':'input');el.id='s294'+k;
   if(choices[k])for(const v of choices[k])el.add(new Option(label294(v)||(k==='unit'?'From roster':'None'),v));
   else{el.type=['start','end','from','until'].includes(k)?'date':'text';el.maxLength=k==='full'?150:180}
   el.value=k==='full'?prior||'':p[k]??choices[k]?.[0]??'';
   l.append(el);form.append(l);l.hidden=k==='unit'&&t!=='Reporters';
  }
  form.insertAdjacentHTML('beforeend','<small>Service dates are inclusive. Inactive hides all months. Hybrid Auto applies to Fahmos in Digital Editorial. Enter the receiving shift in that team’s roster.</small>'+button('save294','Save staff','primary'));
  bind('save294',async()=>{
   const data=Object.fromEntries(Object.keys(fields).map(k=>[k,byId('s294'+k).value.trim()]));
   const full=data.full;delete data.full;
   if(data.short&&(!validName(data.short)||[...names.options].some(o=>o.value&&keyName(o.value)===keyName(data.short)&&key294(t,o.value)!==key)))throw Error('Use a unique, valid short name');
   if(!data.loan){
    if(p.loan&&!confirm('Clear this assignment for all dates? To keep its history, cancel and enter a last day instead.'))return;
    data.from=data.until=data.target='';
   }
   if(data.loan&&!data.from)throw Error('Choose a first day');
   if(data.end&&data.start>data.end||data.until&&data.from>data.until)throw Error('Check date range');
   if(!confirm('Save '+normal(n)+' · '+label294(t)+'?'))return;
   await write294(box,'staff|'+key,data,{old_name:prior,new_name:full});
   if(form.isConnected)load();
  });
 }
 team.onchange=()=>{q.value='';paint()};q.oninput=paint;names.onchange=load;paint();
}

const displayName=()=>state.profile?.alias||(state.profile?.name?full293(state.profile.team,state.profile.name):'')||(state.role==='super_admin'?'Mas Zharif':'');
const profileKey=()=> 'shiftly.profile.'+state.session.user.id;
function validName(name){
 const n=keyName(name);
 return /^[\p{L}][\p{L} .’'@()-]+$/u.test(n) && !codes[n] &&
 !/^(REPORTERS?|EDITORS?|MULTIMEDIA JOURNALIST|DAY|DATE|TOTAL|BIZNES|TRAINEE|BUSINESS|PUTRAJAYA|DIDIK|TRAINEES?|PAID|DIGITAL|OTHER|NO|NAME|NAMES|BOD|TV EDITORIAL|DIGITAL EDITORIAL|CHRISTMAS|PUBLIC HOLIDAY|OFF DAY|ANNUAL LEAVE|MEDICAL LEAVE|DESK MALAM|TRAINING)$|TOTAL ON DUTY|PREPARED BY|APPROVED BY|EXECUTIVE EDITOR|ASSISTANT EDITOR/.test(n);
}
const snapshots294=new WeakMap();
function latest(month,team){
 const snapshot=state.versions;
 let map=snapshots294.get(snapshot);
 if(!map){map=new Map();snapshots294.set(snapshot,map)}
 const k=month+'|'+team;
 if(!map.has(k))map.set(k,resolveRoster294(month,team));
 return map.get(k);
}
function resolveRoster294(month,team){
 const versions=state.versions.filter(v=>v.month===month);
 const first=versions.find(v=>v.team===team || (team==='TV Editorial'&&v.team==='Editors'));
 const sources=first?[first]:[];
 if(team==='Reporters'&&!first?.full_team){
   for(const desk of ['Business','Putrajaya','Didik','Trainees','Other']){
     const old=versions.find(v=>v.team===desk);
     if(old)sources.push(old);
   }
 }
 if(!sources.length)return null;
 const staff=new Map();
 for(const source of sources){
   for(const row of source.rows){
     if(validName(row.name)&&!staff.has(keyName(row.name)))staff.set(keyName(row.name),row);
   }
 }
 return {...sources[0],rows:[...staff.values()],sources};
}
function monthLinkKey(profile,v){
 return 'sd.monthLink.'+JSON.stringify([state.session?.user?.id,profile.team,keyName(profile.name),v.month,v.id]);
}
function monthMatch(profile,v){
 if(!v||!profile)return null;
 const key=keyName(profile.name), exact=v.rows.find(r=>keyName(r.name)===key);
 if(exact)return exact;
 const clean=x=>keyName(x).normalize('NFC').replace(/[​﻿]/g,'');
 const target=clean(names293[key294(profile.team,profile.name)]||profile.name);
 const hits=v.rows.filter(r=>clean(r.name)===clean(key)||key294(profile.team,r.name)===key294(profile.team,key)||clean(names293[key294(profile.team,r.name)]||r.name)===target);
 const auto=hits.length===1?hits[0]:null;
 try{
 const pinned=localStorage.getItem(monthLinkKey(profile,v));
 return (pinned&&v.rows.find(r=>keyName(r.name)===pinned))||auto;
 }catch{return auto}
}
function duty(profile,date){
 if(profile?.team==='Management')return status([0,6].includes(parseDate(date).getDay())||events29(date).length?'X':'');
 const roster=profile&&latest(monthKey(date),profile.team);
 const row=monthMatch(profile,roster);
 if(!row&&profile){
  const p=staff294(profile.team,profile.name);
  if(!active294(p,date))return status('-');
  if(loan294(p,date))return staffDay({name:profile.name,days:[]},profile.team,date);
 }
 if(roster&&!row)return {...status(null),label:"Check profile",detail:"Check your name in Settings → Edit Profile"};
 return row?staffDay(row,profile.team,date):status(null);
}
async function result(request){
 let timer;
 const {data,error,status}=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Network timeout')),30000)})]).finally(()=>clearTimeout(timer));
 if(error){if(status===401||status===403)throw Object.assign(Error(error.message),{status});throw error}
 return data;
}
// Display preferences only. Roles and MFA come from the server.
function adminPreference281(raw){
 if(!profiles29.includes(raw?.team)||typeof raw.name!=='string'||!keyName(raw.name)||raw.name.length>180)return null;
 return {team:raw.team,name:keyName(raw.name),alias:typeof raw.alias==='string'?raw.alias.trim().slice(0,50):''};
}
function initialAdmin281(user){
 const saved=adminPreference281(user.user_metadata?.shiftdez_profile);
 if(saved)return saved;
 const local=adminPreference281(readProfile());
 if(local)return local;
 const label=state.role==='super_admin'?'Mas Zharif':user.user_metadata?.full_name;
 if(typeof label!=='string'||!keyName(label))return null;
 const matches=[];
 for(const team of teams){
  const rows=latest(monthKey(malaysiaToday()),team)?.rows||[];
  for(const row of rows)if(keyName(row.name)===keyName(label))matches.push({team,name:row.name,alias:label});
 }
 return matches.length===1?adminPreference281(matches[0]):null;
}
async function saveProfile281(){
 const user=state.session.user,profile=state.profile;
 localStorage.setItem(profileKey(),JSON.stringify(profile));
 if(!admin()||user.is_anonymous||!profile)return 'Profile saved on this device';
 try{
  if(deviceUser()!==user.id||closing)throw Error();
  const data=await result(db.auth.updateUser({data:{shiftdez_profile:adminPreference281(profile)}}));
  if(data.user.id!==user.id||!adminPreference281(data.user.user_metadata?.shiftdez_profile))throw Error();
  if(state.session?.user.id===user.id)state.session.user=data.user;
  return 'Profile saved to your account';
 }catch{return 'Saved on this device only. Reconnect and save again before signing out.'}
}
function readProfile(){try{return JSON.parse(localStorage.getItem(profileKey())||'null')}catch{return null}}
function welcome(content){
 app.innerHTML=`<main class="login ${content.includes('id="gate"')?'accessCenter':''}">${brand}${content}<p class="footer">Developed by MZZAD</p></main>`;
}
function access(){
 welcome(`<h1>Access code</h1><form id="gate"><input class="pin" aria-label="Six-digit code" type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required placeholder="••••••"><button class="primary">Continue</button></form>${button('loginAdmin','Admin Login','plain')}${privacyPanel()}`);
 bind('readNotice',()=>showNotice(access,true));
 bind('loginAdmin',()=>{
   loginView();
   byId('login').insertAdjacentHTML('afterend',button('backCode','Use access code','plain'));
   bind('backCode',access);
 });
 byId('gate').onsubmit=async event=>{
   event.preventDefault();
   const form=event.target;if(form.querySelector('button').disabled)return;
   form.querySelector('button').disabled=true;
   try{
     if(!/^[0-9]{6}$/.test(form.querySelector('input').value))throw Error('Enter a six-digit code.');
     if(!db)throw Error("Network unavailable");
     if(Date.now()<Number(sessionStorage.getItem('sd.pinWait294')))throw Error('Wait a moment before trying again.');
     if(!state.session?.user.is_anonymous){
       const prior=(await result(db.auth.getSession())).session;
       if(prior?.user?.is_anonymous)state.session=prior;
       else try{
       if(Number(localStorage.getItem('sd.cooldown'))>Date.now())throw Object.assign(Error('rate limit'),{status:429});
       state.session=(await result(db.auth.signInAnonymously({options:await captcha28()}))).session;}catch(e){usage2944.login=true;if(e.status===429)localStorage.setItem('sd.cooldown',Date.now()+60000);throw e}
     }
     const response=await result(db.rpc('shiftdez_code',{pin:form.querySelector('input').value,rotate:false}));
     if(response!=='ok')usage2944.login=true;
     if(response?.startsWith('Too many attempts.')||response?.startsWith('Temporarily unavailable'))return notify(response);if(response!=='ok'){
      sessionStorage.setItem('sd.pinWait294',String(Date.now()+1800));
      throw Error(response);
     }
     sessionStorage.removeItem('sd.pinWait294');
     await initialize();
   }catch(error){report(error)}
   finally{form.reset();form.querySelector('button').disabled=false}
 };
}
const usage2944={login:false,sync:false,busy:false,day:'',retry:0};
async function record2944(uid){
 const u=usage2944;
 try{
  const day=uid+'|'+malaysiaToday();
  if(u.busy||performance.now()<u.retry||(day===u.day&&!u.login&&!u.sync))return;
  const ua=navigator.userAgent||'';
  const os=/Android/i.test(ua)?'Android':/iPhone|iPod|iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'iOS':'Other';
  const login=u.login,sync=u.sync;
  u.busy=true;u.login=u.sync=false;
  try{
   await result(db.rpc('record_usage2944',{os_name:os,app_version:'2.9.4.4',login_error:login,sync_error:sync}));
   u.day=day;
  }catch{u.login||=login;u.sync||=sync;u.retry=performance.now()+300000}
  finally{u.busy=false}
 }catch{}
}
async function summary2944(box){
 box.textContent='Loading…';
 try{
  const x=await result(db.rpc('usage_summary2944'));
  if(!box.isConnected||security.locked||!state.admin||state.role!=='super_admin'||security.until<=Date.now())return;
  const card=(title,rows)=>'<section class="card"><h2>'+title+'</h2>'+Object.entries(rows).map(([k,n])=>'<p>'+esc(k)+' <strong style="float:right">'+Number(n)+'</strong></p>').join('')+'</section>';
  box.innerHTML=card('Synced accounts',{'Today':x.today,'7 days':x.week,'30 days':x.month})+
   card('Platform · 7 days',{iOS:0,Android:0,Other:0,...x.os})+card('Version · 7 days',x.versions||{})+
   card('Accounts reporting issues · 7 days',{'Sign-in':x.login,'Sync':x.sync})+
   '<p class="note">Malaysia time · From V2.9.4.4. Counts accounts, including anonymous sessions. Errors appear only after a successful sync in the same tab.</p>';
 }catch{if(box.isConnected)box.textContent='Analytics unavailable. Check the migration and your admin session.'}
}

let refreshing;
function refresh(force=false){
 if(!refreshing)refreshing=loadVersions(force).catch(e=>{usage2944.sync=true;if([401,403].includes(e.status)||e.code==="PGRST301")stopOffline("session");throw e}).finally(()=>refreshing=null);
 return refreshing;
}
async function loadVersions(force=false){
 const uid=state.session?.user?.id;
 if(!uid||closing||offline)return false;
 const actual=await result(db.rpc('shiftly_role'));
 if(closing||offline||deviceUser()!==uid)return false;
 state.role=actual;
 if(actual==='user'&&!state.session?.user.is_anonymous&&(state.session?.user.email||state.session?.user.is_anonymous===false)){
  const member=await result(db.from('members').select('role').eq('user_id',uid).maybeSingle());
  if(['admin','super_admin'].includes(member?.role))state.role=member.role;
 }
 if(state.admin&&!['admin','super_admin'].includes(actual))lockAdmin(false);
 if(!state.role){
 localStorage.removeItem('shiftly.profile.'+uid);
 previewRun++;pageJobs.clear();resetAdmin();clearTimeout(expiryTimer);lastSync=0;savedOffline=false;await shelf.clear().catch(()=>{});
 document.querySelector(".photoView")?.close();
 state.official=null; state.importRows=[];state.importFile=null;confirmDraft=false;   items294={};owner294='';stale294=false;names293={};ready293=false;state.versions=[]; state.profile=null; state.admin=false;
   access();
   return false;
 }
 const snap=await shelf.get('roster').catch(()=>null);
 const known=new Map((!force&&shelf.valid(snap,uid)?snap.versions:[]).map(v=>[v.id,v]));
 const meta=[];
 for(let start=0;;start+=500){
   const page=await result(db.from('rosters').select('id,month,team,full_team,created_at,original_path,edited29').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+499));
   meta.push(...page);if(page.length<500)break;
 }
 const consolidated=new Map();for(const v of meta)if(v.team==='Reporters'&&!consolidated.has(v.month))consolidated.set(v.month,v.full_team);const seen=new Set(),current=meta.filter(v=>{
  const key=v.month+'|'+(v.team==='Editors'?'TV Editorial':v.team);
  if(seen.has(key))return false;seen.add(key);return true;
 }).filter(v=>!['Business','Putrajaya','Didik','Trainees','Other'].includes(v.team)||!consolidated.get(v.month));
 const missing=current.filter(v=>!known.has(v.id)||docKey(known.get(v.id))!==docKey(v));
 for(let i=0;i<missing.length;i+=30){
  const rows=await result(db.from('rosters').select('id,rows').in('id',missing.slice(i,i+30).map(v=>v.id)));
  for(const row of rows)known.set(row.id,row);
 }
 if(closing||offline||deviceUser()!==uid)return false;
 if(!navigator.onLine){await openOffline();return false}
 const data=current.map(v=>({...v,rows:known.get(v.id)?.rows}));
 if(data.some(v=>!Array.isArray(v.rows)))throw Error('Roster changed during sync. Please refresh.');
 if(state.versions.some(v=>!data.some(d=>d.id===v.id)))document.querySelector('.photoView')?.close();
 await Promise.all([loadDates29(uid,shelf.valid(snap,uid)?snap:null),directory293(uid,shelf.valid(snap,uid)?snap:null)]);
 if(closing||offline||deviceUser()!==uid)return false;
 state.versions=data;onlineSync2943=Date.now();
 await cacheLatest();offlineReadiness();
 usage2944.sync||=!!(dateIssue29||stale294);if(!closing&&!offline&&deviceUser()===uid)void record2944(uid);
 return true;
}
async function initialize(){
 if(!navigator.onLine)return openOffline();
 if(!db)throw Error('Network connection unavailable. Reload to retry.');
 state.session=(await result(db.auth.getSession())).session;
 if(!state.session){await shelf.clear().catch(()=>{});return access()}
 if(!state.session.user.is_anonymous&&(state.session.user.email||state.session.user.is_anonymous===false)){
  const member=await result(db.from('members').select('role').eq('user_id',state.session.user.id).maybeSingle());
  if(['admin','super_admin'].includes(member?.role)){
   loginAgain27();
   try{await enterAdmin(true)}catch(e){report(e)}
   return;
  }
 }
 if(!await refresh())return;
 state.profile=readProfile();
 if(state.profile&&!profiles29.includes(state.profile.team))state.profile.team=state.profile.team==='Editors'?'TV Editorial':'Reporters';
 if(!state.profile&&!admin())return profileView();
 if(state.profile)state.team=teams.includes(state.profile.team)?state.profile.team:teams[0];
 render();
}
async function logout(){
 resetAdmin();
 closing=true;clearTimeout(expiryTimer);
 const id=state.session?.user?.id||deviceUser();
 if(id)localStorage.removeItem('shiftly.profile.'+id);
 document.querySelector('.photoView')?.close();
 items294={};owner294='';stale294=false;names293={};ready293=false;state.versions=[];state.profile=null;state.official=null;state.importFile=null;app.replaceChildren();
 const clear=shelf.clear().catch(()=>notify('Clear site data on shared devices.'));
 if(db&&navigator.onLine&&!offline)await Promise.race([db.auth.signOut({scope:'local'}).catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
 localStorage.removeItem(authKey);localStorage.removeItem(authKey+'-code-verifier');
 await clear;location.reload();
}
function profileView(){
 const icons=["<svg viewBox=\"0 0 24 24\"><rect x=\"2\" y=\"7\" width=\"20\" height=\"14\" rx=\"3\"/><path d=\"M8 7V5Q8 3 10 3H14Q16 3 16 5V7M2 12Q12 16 22 12M12 13V16\"/></svg>", "<svg viewBox=\"0 0 24 24\"><rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"3\"/><path d=\"M8 22H16M12 19V22M9 2L12 5 15 2\"/></svg>", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><g transform=\"rotate(22 12 12)\" stroke-width=\"1.55\"><path d=\"M8 8V5.6a4 4 0 0 1 8 0V8M9.8 16l.7 6h3l.7-6\"/><rect x=\"5.4\" y=\"8\" width=\"13.2\" height=\"8\" rx=\"1.4\"/><path stroke-width=\"1.15\" d=\"M7.7 10.3h3.4M9.4 10.3v3.5M12.6 10.3l1.8 3.5 1.8-3.5\"/></g></svg>", "<svg viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><ellipse cx=\"12\" cy=\"12\" rx=\"4.6\" ry=\"10\"/><path d=\"M2 12H22\"/></svg>"];
 welcome('<div class="select29"><h1>Choose Your Team</h1>'+profiles29.map((t,i)=>'<button class="pick29" id="pick'+i+'">'+icons[i]+esc(label294(t))+'<span>›</span></button>').join('')+'</div>'+button('cancel','Back','plain'));
 profiles29.forEach((t,i)=>bind('pick'+i,()=>chooseName(t)));
 bind('cancel',()=>state.profile||admin()?render():logout());
}
async function chooseProfile29(team,name,alias=''){
 if(!name.trim())return notify('Enter a display name');
 state.profile={name,team,alias};state.team=team==='Management'?teams[0]:team;
 const message=await saveProfile281();
 if(closing)return;
 state.tab='Home';state.date=malaysiaToday();render();if(admin())notify(message);
}
function chooseName(team){
 if(team==='Management'){
  welcome('<div class="select29"><small>Management</small><h1>Display Name</h1><input id="management29" maxlength="50" autocomplete="off" placeholder="Enter your name">'+button('proceed29','Continue','primary')+'</div>'+button('back','Back','plain'));
  bind('back',profileView);
  bind('proceed29',()=>{const n=byId('management29').value.trim();return chooseProfile29(team,n,n)});
  return;
 }
 const list=names285(team);
 welcome('<div class="select29 names29"><small>'+esc(label294(team))+'</small><h1>Choose Your Name</h1><input type="search" id="search" placeholder="Search name"><div class="choices" id="list29"></div></div>'+button('back','‹ Back','plain'));
 const back=byId('back');back.parentElement.prepend(back);scrollRoot282().scrollTop=0;
 bind('back',profileView);
 const search=byId('search'),box=byId('list29');
 function paint(){
  const q=keyName(search.value);box.replaceChildren();
  for(const n of list.filter(n=>n.includes(q)||keyName(full293(team,n)).includes(q))){
   const b=document.createElement('button');b.textContent=full293(team,n);
   b.onclick=()=>{b.disabled=true;chooseProfile29(team,n).catch(e=>{b.disabled=false;report(e)})};
   box.append(b);
  }
  if(!box.children.length)box.textContent=list.length?'No matching name':'No published roster yet.';
  box.scrollTop=0;
 }
 search.oninput=paint;paint();
}
function teamSummary(date){
 const seen=new Set(),duplicates=new Set();let complete=true;
 const lines=teams.map((team,index)=>{
 const roster=latest(monthKey(date),team);
 let count=0,review=0;
 if(!roster?.rows.length)complete=false;
 for(const row of people294(team,date)){
 const s=staffDay(row,team,date);
 if(['review','unknown'].includes(s.type)){review++;complete=false}
 if(s.label!=='On Duty'||s.transferred)continue;
 const id=keyName(names293[key294(team,row.name)]||key294(team,row.name).slice(team.length+1));if(!seen.has(id))count++;
 if(seen.has(id))duplicates.add(id);
 seen.add(id);
 }
 return '<button class="list-button" id="show'+index+'"><span>'+label294(team)+'</span><b>'+(!roster?.rows.length?'No roster':count+(review?'<small>'+review+' to check</small>':''))+' ›</b></button>';
 });
 return '<div class="card summary294">'+(state.tab==='Team'?'':'<h2>On duty · '+fmt(date,{day:'numeric',month:'short'})+'</h2>')+lines.join('')+'<div class="row">Total On Duty <strong>'+seen.size+'</strong></div>'+(!complete?'<small>Partial count · check missing rosters or codes.</small>':'')+(duplicates.size?'<p>Counted once · '+esc([...duplicates].map(normal).join(', '))+'</p>':'')+'</div>';
}
function originals(v){
 return v?.sources.filter(hasDoc).map(r=>`<button class="list-button" data-original="${esc(r.id)}">View Original Roster ${v.sources.length>1?'· '+esc(label294(r.team)):''}</button>`).join('')||'';
}
function home(){
 const today=malaysiaToday(), tomorrow=shiftDate(today,1);
 const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Kuala_Lumpur'}).format(new Date()));
 const greeting=hour<12?'morning':hour<18?'afternoon':'evening';
 const s=duty(state.profile,today),t=duty(state.profile,tomorrow);
 const short=date=>fmt(date,{day:'numeric',month:'short'});
 let next='—';
 for(let i=1;i<=(state.profile?.team==='Management'?370:62);i++){
   const day=shiftDate(today,i);
   const kind=duty(state.profile,day).type;
   if(['review','unknown'].includes(kind))break;
   if(kind==='off'){next=short(day);break}
 }
 return `<p class="muted">${fmt(today)}</p>${holiday29(today,true)}${reminders294(today)}<h1>Good ${greeting}${displayName()?', '+esc(displayName()):''}.</h1>
 ${state.profile?`<section class="hero card ${s.type==='ph291'?'heroPH291':''}"><small>Today</small><strong>${esc(s.label)}</strong>${s.detail===s.label?'':esc(s.detail)}</section>
 <div class="stats"><div class="card"><small>Tomorrow · ${short(tomorrow)}</small><strong>${esc((t.label==='On Duty'||t.detail===codes.BOD)?t.detail:t.label)}</strong></div>
 <div class="card"><small>Next off day</small><strong>${next}</strong></div></div>`:button('choose','Choose your profile','primary')}
 <h2>Today’s Team</h2>${teamSummary(today)}`;
}

function monthGrid(){
 let review=false;
 const month=monthKey(state.date),offset=(parseDate(month).getDay()+6)%7;
 let cells=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<div class="weekday">'+d+'</div>').join('')+'<span></span>'.repeat(offset);
 for(let n=1;n<=daysIn(month);n++){const day=dayDate(month,n),s=duty(state.profile,day);if(s.type==='review')review=true;cells+='<button class="day '+(day===state.date?'selected':'')+(events294(day).length?' eventDay294':'')+(events29(day).length?' holidayDay29':'')+'" data-date="'+day+'" aria-label="'+esc(fmt(day)+' '+s.label+' '+events294(day).map(([,e])=>e.title).join(' '))+'">'+n+'<span class="dot '+s.type+'"></span></button>'}
 const s=duty(state.profile,state.date);
 return '<h1>My Roster</h1><div class="card"><div class="controls">'+button('prevMonth','‹')+'<strong>'+fmt(month,{month:'long',year:'numeric'})+'</strong>'+button('nextMonth','›')+'</div><div class="calendar">'+cells+'</div></div><div class="card"><small>'+fmt(state.date)+'</small>'+holiday29(state.date)+reminders294(state.date)+'<div class="row"><strong>'+esc(s.detail)+'</strong>'+badge(s)+'</div></div>'+ '<div class="legend"><span>Duty</span><span>Reading</span><span>Off</span><span>Leave</span><span>Holiday</span><span class="eventKey294">Event</span>'+(review?'<span class="reviewKey">Check roster</span>':'')+'</div>';
}

function roster(){
 const v=latest(monthKey(state.date),state.profile?.team);
 if(!offline&&!navigator.connection?.saveData&&v?.sources.some(r=>/\.pdf$/i.test(r.original_path)))import('./pdf.min.mjs').catch(()=>{});
 const dest=duty(state.profile,state.date).destination;
 const doc=dest?latest(monthKey(state.date),dest):v;
 return monthGrid()+
 (state.profile?.team==='Management'?button('archive29','Roster Archive','list-button'):originals(doc));
}
function teamView(){
 const v=latest(monthKey(state.date),state.team);
 const people=people294(state.team,state.date).map(row=>{
   const raw=staffDay(row,state.team,state.date);const s=raw.transferred?{...raw,label:'Digital'}:raw;
   return `<div class="row" data-person="${esc((row.name+' '+full293(state.team,row.name)).toLowerCase())}" data-duty="${s.label==='On Duty'}"><div><strong>${esc(full293(state.team,row.name))}</strong><br><small>${esc(detail293(row,s,state.team))}</small></div>${badge(s)}</div>`;
 }).join('');
 return `<h1>Who’s On Duty</h1>
 <div class="controls">${button('prevDay','‹')}<input id="teamDate" type="date" value="${state.date}">${button('nextDay','›')}</div>
 ${holiday29(state.date)}${reminders294(state.date)}${teamSummary(state.date)}
 <h2>${label294(state.team)}</h2><input type="search" id="teamSearch" placeholder="Search name">
 <label class="tick27"><input type="checkbox" id="only"> Show on duty only</label>
 <div class="card people29">${people||'No roster'}</div>${originals(v)}`;
}
const noticeRevision='2026-12-31.4';
const noticeCopy={
 en:['Privacy & Usage Notice','About ShiftDez',
 "ShiftDez helps you check monthly rosters. It is independent of your organisation.",
 "AI assisted development. It does not monitor you or your device.",
 'Your privacy','ShiftDez does not',
 ['Access your camera or microphone.','Track your GPS location.','Access your contacts or private messages.','Automatically access your photo gallery or personal files.','Remotely control your device.','Display advertisements or use analytics trackers.','Collect personal information for commercial purposes.'],
 'Installing ShiftDez does not grant the developer or administrators remote control of your device.',
 'Data & confidentiality',
 "No email or registration is needed for team access. This device saves your profile and preferences. Admin accounts also save the selected team, roster name and display name.",
 "We process access details, rosters and original files. Providers may keep technical logs. We record admin actions and session details for security. Roster and recent previews stay available in this open session for up to 8 hours after sync. Reopen online. Access is checked on reconnection. Usage statistics include account ID, date, platform, version and error flags. Records older than 30 calendar days are cleared on the next report.",
 "Keep the code and rosters confidential. Share only with authorised colleagues.",
 'Security & responsibility',
 "The provider takes reasonable precautions, uses legitimate software and is committed to complying with applicable laws.",
 "To the extent permitted by law, the provider accepts no liability for losses, data breaches or interruptions due to cyberattacks or events beyond its reasonable control.",
 'Roster accuracy & updates',
 "Rosters are published monthly and revised for significant changes.",
 "MC, emergency leave (EL), shift swaps and other changes appear only when included in the official roster.",
 "Follow the latest official roster if details differ. Report errors to the Super Admin.",
 'Acknowledgement','I have read, understood and agree to the Privacy & Usage Notice.','Agree & Continue','Back'],
 ms:['Notis Privasi & Penggunaan','Mengenai ShiftDez',
 "ShiftDez ialah aplikasi bebas untuk menyemak jadual bulanan. Aplikasi ini bukan aplikasi rasmi organisasi.",
 "Kecerdasan buatan (AI) membantu pembangunan aplikasi tanpa memantau pengguna atau peranti.",
 'Privasi anda','ShiftDez tidak',
 ['Mengakses kamera atau mikrofon.','Menjejaki lokasi GPS.','Mengakses senarai kenalan atau mesej peribadi.','Mengakses galeri gambar atau fail peribadi secara automatik.','Mengawal peranti dari jarak jauh.','Memaparkan iklan atau menggunakan penjejak analitik.','Mengumpul maklumat peribadi bagi tujuan komersial.'],
 'Pemasangan ShiftDez tidak memberikan pembangun atau pentadbir aplikasi kuasa untuk mengawal peranti anda dari jarak jauh.',
 'Data & kerahsiaan',
 "Akses pasukan tidak memerlukan pendaftaran atau e-mel. Profil dan tetapan disimpan pada peranti anda. Bagi pentadbir, pasukan, nama dalam roster dan nama paparan turut disimpan dalam akaun.",
 "Sistem memproses maklumat akses, jadual dan fail asal. Penyedia perkhidmatan mungkin menyimpan log teknikal. Tindakan dan sesi pentadbir direkodkan untuk keselamatan. Jadual dan pratonton terkini boleh dilihat dalam sesi ini sehingga 8 jam selepas penyelarasan. Internet diperlukan untuk membuka semula aplikasi. Akses disemak apabila sambungan pulih. Statistik merangkumi ID akaun, tarikh, platform, versi dan penanda ralat. Rekod melebihi 30 hari kalendar dipadam apabila laporan seterusnya diterima.",
 "Rahsiakan kod akses dan jadual. Kongsi hanya dengan rakan yang dibenarkan.",
 'Keselamatan & tanggungjawab',
 "Penyedia perkhidmatan mengambil langkah keselamatan yang munasabah, menggunakan perisian yang sah dan komited untuk mematuhi undang-undang.",
 "Setakat yang dibenarkan undang-undang, penyedia perkhidmatan tidak bertanggungjawab atas kerugian, kebocoran data atau gangguan akibat serangan siber atau kejadian di luar kawalan munasabahnya.",
 'Ketepatan & kemas kini jadual',
 "Jadual dimuat naik setiap bulan dan dikemas kini jika ada perubahan besar.",
 "Cuti sakit (MC), cuti kecemasan (EL), pertukaran syif dan perubahan lain hanya dipaparkan jika tercatat dalam jadual rasmi.",
 "Jika ada percanggahan, rujuk jadual rasmi terkini. Laporkan kesilapan kepada Super Admin.",
 'Pengakuan pengguna','Saya telah membaca, memahami dan bersetuju dengan Notis Privasi & Penggunaan ini.','Setuju & Teruskan','Kembali']
};
const rights={
 ms:['Hak Harta Intelek','ShiftDez merupakan hasil cetusan idea, reka bentuk dan pembangunan secara bebas oleh Mas Zharif Zhafri Aziz Desa (MZZAD).','Hak cipta terpelihara bagi karya asal yang layak dilindungi, termasuk reka bentuk visual, identiti aplikasi dan kod sumber. Penggunaan, penyalinan, pengubahsuaian atau pengedaran tanpa kebenaran dilarang kecuali sebagaimana yang dibenarkan undang-undang.','Hak terhadap jadual dan dokumen asal kekal milik pemilik masing-masing.'],
 en:['Intellectual Property','ShiftDez was independently conceptualised, designed and developed by Mas Zharif Zhafri Aziz Desa (MZZAD).','Copyright is reserved in eligible original works, including visual design, app identity and source code. Unauthorised use, copying, modification or distribution is prohibited except as permitted by law.','Rights to original rosters and documents remain with their respective owners.']};
function privacyPanel(){return button('readNotice','Privacy & Usage Notice','accessNotice')}
function showNotice(done,review=false,lang=localStorage.getItem('sd.lang')==='ms'?'ms':'en'){
 const t=noticeCopy[lang];
 let number=0;
 const body=[...t.slice(1,19),...rights[lang],t[19]].map((line,i)=>[1,4,8,12,15,19,23].includes(i+1)?'<h2>'+(++number)+'. '+esc(line)+'</h2>':Array.isArray(line)?'<ul>'+line.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>':'<p>'+esc(line)+'</p>').join('');
 const back=button('noticeBack',t[22],'plain');
 app.innerHTML='<main class="notice" lang="'+lang+'"><div class="languages">'+(review?back:'')+['en','ms'].map(l=>'<button aria-pressed="'+(lang===l)+'" id="lang'+l+'">'+(l==='en'?'ENG':'BM')+'</button>').join('')+'</div>'+brand+'<p class="tag">Know your shift. Own your day.</p><h1>'+esc(t[0])+'</h1>'+body+(review?'<p>'+esc(t[20])+'</p>'+button('returnNotice',t[22],'primary'):'<label class="tick27"><input type="checkbox" id="ack">'+esc(t[20])+'</label><button disabled class="primary" id="agree">'+esc(t[21])+'</button>')+'<p class="footer">Developed by MZZAD</p></main>';
 scrollRoot282().scrollTo(0,0);
 for(const l of ['en','ms'])bind('lang'+l,()=>{if(lang!==l){localStorage.setItem('sd.lang',l);showNotice(done,review,l)}});
 const finish=()=>{scrollRoot282().scrollTo(0,0);done()};
 if(review){bind('noticeBack',finish);bind('returnNotice',finish);return}
 const ack=byId('ack'),agree=byId('agree');
 ack.onchange=()=>agree.disabled=!ack.checked;
 bind('agree',()=>{if(!ack.checked||agree.disabled)return;localStorage.setItem('sd.notice',noticeRevision);agree.disabled=true;finish()});
}
async function checkFile(blob,name,excel=false){
 const ext=String(name).split('.').pop().toLowerCase();
 const signatures=excel?{xlsx:[80,75,3,4],xls:[208,207,17,224,161,177,26,225]}:{pdf:[37,80,68,70,45],png:[137,80,78,71,13,10,26,10],jpg:[255,216,255],jpeg:[255,216,255]};
 if(!Object.hasOwn(signatures,ext)||!blob?.size||blob.size>20*1024*1024)throw Error('Select a supported file up to 20 MB.');
 const header=new Uint8Array(await blob.slice(0,8).arrayBuffer());
 if(!signatures[ext].every((v,i)=>header[i]===v))throw Error('The file content does not match its extension. Check the original.');
}
function archiveMarkup(){
 const months=[...new Set(state.versions.map(v=>v.month))].sort().reverse();
 const cards=months.map(month=>{
  const heading=esc(fmt(month,{month:'long',year:'numeric'}));
  const rows=teams.map(team=>{
   const roster=latest(month,team);
   const sources=roster?.sources||[];
   const files=sources.filter(hasDoc);
   const label=files.length?'Updated '+esc(new Date(Math.max(...sources.map(v=>Date.parse(v.created_at)))).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})):roster?'Original unavailable':'Not published';
   const body='<span>'+esc(label294(team))+'<small>'+label+'</small></span>';
   if(files.length>1)return '<details class="archiveRow"><summary>'+body+'</summary>'+originals({sources:files})+'</details>';
   return '<button class="archiveRow" '+(files.length?'data-original="'+esc(files[0].id)+'"':'disabled')+'>'+body+(files.length?'<b aria-hidden="true">›</b>':'')+'</button>';
  }).join('');
  return '<section class="card archiveMonth"><h2>'+heading+'</h2>'+rows+'</section>';
 }).join('');
 return button('archiveBack',state.fromRoster29?'‹ Roster':'‹ Settings','archiveBack')+'<h1>Roster Archive</h1>'+(cards||'<p>No rosters yet.</p>');
}
const symbols={
 profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 appearance:'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z',
 openArchive:'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
 refresh:'M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5',
 checkUpdate:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 share:'M12 15V3m-5 5 5-5 5 5M7 11H4v10h16V11h-3',
 readNotice:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12l3 3 5-6',
 admin:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2'};
function names285(team){
 const months=[...new Set(state.versions.map(v=>v.month))].sort().reverse();
 for(const month of months){
  const v=latest(month,team);
  if(v?.rows?.length)return [...new Set(v.rows.map(r=>keyName(r.name)).filter(Boolean))];
 }
 return [];
}
function edit285(){
 const box=byId('edit285');
 if(!box)return;
 const team=byId('team285'),search=byId('search285'),list=byId('names285'),alias=byId('display'),save=byId('saveName'),note=byId('selected285');
 let chosen='',names=[],busy=false;
 function show(){
  const q=keyName(search.value);
  list.replaceChildren();
  const hits=names.filter(n=>n.includes(q)||keyName(full293(team.value,n)).includes(q));
  for(const n of hits){
   const b=document.createElement('button');
   b.type='button';b.textContent=full293(team.value,n);
   b.onclick=()=>{
    chosen=n;search.value='';alias.value=normal(n);list.hidden=true;status();
   };
   list.append(b);
  }
  if(!hits.length)list.textContent=names.length?'No matching name':'No roster available';
  list.hidden=false;
 }
 function status(){
  const mgmt=team.value==='Management';
  search.hidden=byId('edit285').querySelector('label[for="search285"]').hidden=mgmt;
  if(mgmt){list.hidden=true;note.textContent='Weekdays · published holidays and weekends off';save.disabled=busy||!alias.value.trim();return}
  note.textContent=chosen?'Selected · '+normal(chosen):'Select a name to save';
  save.disabled=busy||!chosen;
 }
 function reset(){
  team.value=state.profile?.team||teams[0];
  if(!team.value)team.value=teams[0];
  names=names285(team.value);
  chosen=state.profile?.team===team.value?keyName(state.profile.name):'';
  alias.value=state.profile?displayName():'';
  list.hidden=true;search.value='';status();
 }
 reset();
 box.ontoggle=()=>{if(!box.open&&!busy){reset();byId('tabContent').scrollTop=0}};
 team.onchange=()=>{chosen='';alias.value='';search.value='';names=names285(team.value);status();if(team.value!=='Management')show()};
 alias.oninput=status;
 search.onfocus=search.onclick=show;
 search.oninput=()=>{chosen='';status();show()};
 bind('saveName',async()=>{
  if(team.value==='Management')chosen=alias.value.trim();
  if(!chosen||busy)return;
  busy=true;status();
  state.profile={team:team.value,name:chosen,alias:alias.value.trim()};
  state.team=team.value==='Management'?teams[0]:team.value;
  try{
   const message=await saveProfile281();
   if(!closing&&box.isConnected){render();notify(message)}
  }finally{busy=false;status()}
 });
}

function settings(){
 const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+symbols[id]+'"/></svg>';
 const row=(id,text,more=false)=>'<button class="srow" id="'+id+'">'+icon(id)+esc(text)+(more?'<span aria-hidden="true">›</span>':'')+'</button>';
 return `<div class="prefs"><h1>Settings</h1><section>
 <details id="edit285"><summary class="srow">${icon('profile')}Edit Profile<span aria-hidden="true">›</span></summary><div class="fields">
 <label for="display">Display Name</label><input maxlength="50" id="display">
 <label for="team285">Choose Your Team</label><select id="team285">${profiles29.map(t=>'<option value="'+esc(t)+'">'+esc(label294(t))+'</option>').join('')}</select>
 <label for="search285">Search name</label><input type="search" id="search285" autocomplete="off" placeholder="Search name">
 <div id="names285" hidden></div><small id="selected285" role="status"></small>
 ${button('saveName','Save','primary')}</div></details>
 ${row('appearance','Switch Appearance')}</section><section>
 ${row('openArchive','Roster Archive',true)}<button class="srow" id="refresh">${icon("refresh")}<div>Refresh Roster<small id="offlineReady" role="status"></small></div></button></section><section>
 ${row('checkUpdate','Check for Updates')}${row('share','Share App')}${row('readNotice','Privacy & Usage Notice',true)}</section>
 ${installPanel()}${admin()?'<section>'+row('admin','Admin Access',true)+'</section>':''}
 ${!standalone()&&!admin()?'<div class="installSpace286" aria-hidden="true"></div>':''}${button('signout','Sign Out','plain')}<p class="footer">ShiftDez V2.9.4.4<br>Know your shift. Own your day.<br>© 2026 MZZAD. All rights reserved.</p></div>`;
}
function render(){
 state.day29=malaysiaToday();
 if(state.admin&&admin())return adminView();
 const views={Home:home,Roster:roster,Team:teamView,Settings:settings,Archive:archiveMarkup};
 renderTab(offlineNote(state.tab)+(stale294?'<small>Staff and events could not sync. Refresh roster.</small>':'')+views[state.tab]());
 offlineReadiness();
 bind('installApp',async()=>{if(!installEvent){const help=byId('installHelp');help.hidden=!help.hidden;return}const ev=installEvent;installEvent=null;await ev.prompt()});
 bind('checkUpdate',async()=>{const reg=await navigator.serviceWorker?.getRegistration();if(!reg)return notify('Updates unavailable');await reg.update();if(reg.waiting)offerUpdate(reg.waiting);else notify(reg.installing?'Downloading update…':'No new version found')});
 bind('readNotice',()=>showNotice(render,true));
 edit285();
 teams.forEach((team,i)=>bind('show'+i,()=>{
   if(state.tab==='Home')state.date=malaysiaToday();
   state.team=team;state.tab='Team';render();
 }));
 if(byId('only')){
   function filter(){
     const q=byId('teamSearch').value.toLowerCase();
     document.querySelectorAll('[data-person]').forEach(row=>{
       row.hidden=!row.dataset.person.includes(q)||(byId('only').checked&&row.dataset.duty!=='true');
     });
   }
   byId('teamSearch').oninput=filter;
   byId('only').onchange=filter;
 }
 bind('refresh',async e=>{
  const btn=e.currentTarget;
  if(btn.disabled)return;
  if(!navigator.onLine){notify('Connect to sync your roster.');return}
  if(offline){location.reload();return}
  btn.disabled=true;btn.setAttribute('aria-busy','true');
  const panel=byId('offlineReady');if(panel)panel.textContent='Refreshing…';
  try{
   await refreshing;
   if(closing||offline||!state.role)return;
   if(await refresh(true)&&!closing&&!offline&&state.role){
    if(btn.isConnected)render();
    notify(savedOffline?'Roster refreshed.':'Roster updated online. '+failure281);
   }
  }catch(err){
   if(btn.isConnected&&panel)panel.textContent='Refresh failed. Try again.';
   report(err);
  }finally{
   btn.disabled=false;btn.removeAttribute('aria-busy');
   if(btn.isConnected&&panel?.textContent==='Refreshing…')offlineReadiness();
  }
 });

 bind('prevMonth',()=>{state.date=shiftMonth(state.date,-1);render()});bind('nextMonth',()=>{state.date=shiftMonth(state.date,1);render()});bind('prevDay',()=>{state.date=shiftDate(state.date,-1);render()});bind('nextDay',()=>{state.date=shiftDate(state.date,1);render()});
 document.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{state.date=b.dataset.date;render()});
 if(byId('teamDate'))byId('teamDate').onchange=e=>{if(e.target.value){state.date=e.target.value;render()}};
 bind('appearance',()=>{document.body.classList.toggle('light');applyTheme281();localStorage.setItem('shiftly.theme',document.body.classList.contains('light')?'light':'dark');render()});
 bind('share',async()=>{
  if(!navigator.share){await navigator.clipboard.writeText(location.href);notify('Link copied');return}
  try{await navigator.share({title:'ShiftDez',url:location.href})}
  catch(error){
   if(error?.name==='AbortError'||/^Abort due to cancellation of share[.]?$/i.test(String(error?.message??error).trim()))return;
   throw error;
  }
 });
 bind('admin',enterAdmin);bind('signout',logout);
 bind('archive29',()=>{state.fromRoster29=true;state.tab='Archive';render()});
 bind('openArchive',()=>{state.fromRoster29=false;state.tab='Archive';render();scrollRoot282().scrollTo(0,0)});
 bind('archiveBack',()=>{state.tab=state.fromRoster29?'Roster':'Settings';state.fromRoster29=false;render();scrollRoot282().scrollTo(0,0)});
 document.querySelectorAll("[data-original]").forEach(b=>b.onclick=()=>{const v=state.versions.find(r=>r.id===b.dataset.original);if(v)showRoster(v)});
}
function loadScript(url){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.onload=resolve;script.onerror=()=>reject(new Error('Could not load import engine. Check internet connection.'));document.head.append(script)})}
function matrixRows(matrix,count){
 let best=null;
 for(let i=0;i<matrix.length;i++){let pos=-1;for(let j=0;j<matrix[i].length;j++){if(String(matrix[i][j]).trim()==='1'&&String(matrix[i][j+1]).trim()==='2'&&String(matrix[i][j+2]).trim()==='3'){pos=j;break}}if(pos>=0){best={i,pos};break}}
 if(!best)throw new Error('Could not identify the numbered day header. Add rows manually or use a spreadsheet with days 1, 2, 3… in adjacent columns.');
 const headerDays = matrix[best.i].slice(best.pos,best.pos+count);
 if(headerDays.length !== count || headerDays.some((value,i)=>Number(value)!==i+1)
    || Number(matrix[best.i][best.pos+count])===count+1){
   throw new Error('Check month and day columns. Expected a complete sequence of '+count+' days.');
 }
 const rows=[];
 let unit=null,grouped=false;
 for(const raw of matrix.slice(best.i+1)){
   const namePart=raw.slice(0,best.pos).map(x=>String(x??'').trim()).filter(x=>x&&!/^\d+$/.test(x));
   const name=namePart.join(' ').replace(/^\d+\s*/,"");
   if(/PREPARED BY|APPROVED BY|^\s*[A-Z]{1,5}\s*:/i.test(name))break;
   if(state.importTeam==='Reporters'){
    const heading=unit293(name);
    if(heading!==null){unit=heading;grouped=true;continue}
   }
   if(!validName(name))continue;
   if(!name||/TOTAL ON DUTY|PREPARED BY|APPROVED BY|^NO$|^NAME$/i.test(name))continue;
   if(/^(PUTRAJAYA|DAY|DATE|TOTAL|BIZNES|TRAINEE|BUSINESS|DIDIK|TRAINEE|PAID)$/i.test(name))continue;
   rows.push({name,...(state.importTeam==='Reporters'?{unit}:{}),days:Array.from({length:count},(_,j)=>String(raw[best.pos+j]??'').trim())});
 }
 if(!rows.length)throw new Error('No staff rows detected. Add rows manually.');
 if(new Set(rows.map(r=>keyName(r.name))).size!==rows.length)throw Error('Duplicate roster name. Check the spreadsheet.');
 if(state.importTeam==='Reporters')for(const row of rows)row.unit=/\((T|TRAINEE)\)$/i.test(row.name)?'Trainee':row.unit??(grouped?'General':'');
 return rows;
}
// Convert positioned words into an approximate day grid. Always review and correct merged cells.
function positionedRows(words,count){
 const lines=[];
 for(const word of words.sort((a,b)=>a.y-b.y||a.x-b.x)){
   let line=lines.find(l=>Math.abs(l.y-word.y)<Math.max(2,word.h*.55));if(!line){line={y:word.y,words:[]};lines.push(line)}line.words.push(word);
 }
 const header=lines.find(l=>{const nums=l.words.map(w=>w.text.trim());return nums.includes('1')&&nums.includes('2')&&nums.includes('3')&&nums.includes(String(count))});
 if(!header)throw new Error('Day header could not be detected. Keep the source open and complete the review grid manually.');
 const centers = [];
 for(let day=1;day<=count;day++){
   const matches = header.words.filter(word=>word.text.trim()===String(day));
   if(matches.length!==1) throw new Error('Check the header for day '+day+'. Import paused.');
   const word = matches[0];
   const center = word.x+word.w/2;
   if(day>1 && center<=centers[day-2]) throw new Error('Day columns are out of order.');
   centers.push(center);
 }
 if(header.words.some(word=>word.text.trim()===String(count+1))) throw new Error('Check the selected month.');
 const first=centers[0], step=centers[1]-first;
 const edges = centers.slice(1).map((center,i)=>(centers[i]+center)/2);
 const right = centers[count-1]+(centers[count-1]-centers[count-2])/2;
 const out=[];
 for(const line of lines.filter(l=>l.y>header.y)){
   const left=line.words.filter(w=>w.x+w.w/2<first-step/2).sort((a,b)=>a.x-b.x);
   const name=left.map(w=>w.text).join(' ').replace(/^\s*\d+\s*/,'').trim();
   if(/PREPARED BY|APPROVED BY|^\s*[A-Z]{1,5}\s*:/i.test(name))break;
   if(!validName(name))continue;
   if(!name||/TOTAL ON DUTY|PREPARED BY|APPROVED BY|^NO$|^AC\s*:|^A\s*:|^DBU\s*:|^BUF\s*:|^R1\s*\/|^BD\s*:|^NL\s*:|^M\s*:|^PH\s*:/i.test(name))continue;
   if(/^(PUTRAJAYA|DAY|DATE|TOTAL|BIZNES|TRAINEE|BUSINESS|DIDIK|TRAINEE|PAID)$/i.test(name))continue;
   const cells=Array(count).fill('');
   for(const word of line.words){
     const x=word.x+word.w/2;
     if(x<first-step/2 || x>=right) continue;
     const edge=edges.findIndex(boundary=>x<boundary);
     const index=edge<0?count-1:edge;
     const start=index===0?first-step/2:edges[index-1];
     const end=edges[index]??right;
     if(Math.min(x-start,end-x)<(end-start)*0.09 || word.w>(end-start)*1.15 || cells[index]){
       cells[index]="? "+cells[index]+" "+word.text.trim();
       continue;
     }
     cells[index]=word.text.trim();
   }
   out.push({name,days:cells});
 }
 if(!out.length)throw new Error('No staff rows detected. Use the manual grid.');
 return out;
}
function workbook2943(file,dates=false){
 return new Promise((resolve,reject)=>{
  const worker=new Worker('./import2943.js');
  const finish=(book,error)=>{clearTimeout(timer);worker.terminate();if(error)reject(Error(error));else resolve(book)};
  const timer=setTimeout(()=>finish(null,'Import took too long. Export only the required cells.'),20000);
  worker.onmessage=e=>finish(e.data.book,e.data.error);
  worker.onerror=worker.onmessageerror=()=>finish(null,'Excel reader unavailable. Reopen ShiftDez online and retry.');
  worker.postMessage({file,dates});
 });
}
async function extract(file,month){
 await checkFile(file,file.name,true);
 const count=daysIn(month+'-01');const name=file.name.toLowerCase();
 if(/\.(xlsx|xls|csv)$/.test(name)){
   if(!window.XLSX)await loadScript('./xlsx.full.min.js');
   const book=await workbook2943(file);let lastError;
   for(const sheetName of book.SheetNames){
     const sheet=book.Sheets[sheetName];
     if(!sheet?.['!ref'])continue;
     const bounds=XLSX.utils.decode_range(sheet['!ref']);
     if(bounds.e.r>=5000||bounds.e.c>=256)throw Error('Sheet too large. Export the roster range only.');
     for(const merge of sheet['!merges']||[]){
       const {s,e}=merge;
       if(s.r!==e.r || e.c-s.c>31)continue;
       const value=sheet[XLSX.utils.encode_cell(s)];
       if(value&&s.c>0&&s.r>=1&&e.c>bounds.e.c)throw Error('Merged cells extend beyond the sheet. Check the source.');
       if(!value || !s.c || s.r<1)continue;
       for(let c=s.c+1;c<=e.c;c++){
         const other=sheet[XLSX.utils.encode_cell({r:s.r,c})];
         if(other?.v!=null&&String(other.v).trim()&&other.v!==value.v)throw Error('Conflicting merged shifts at '+XLSX.utils.encode_cell(s));
       }
       for(let c=s.c+1;c<=e.c;c++)sheet[XLSX.utils.encode_cell({r:s.r,c})]=value;
     }
     try{return matrixRows(XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:false}),count)}
     catch(error){lastError=error}
   }
   throw lastError;
 }
 throw Error('Use an Excel workbook.');
}
// The dashboard account and the ShiftDez app have separate MFA registrations.
const security={page:'menu',until:0,lastTouch:0,generation:0,locked:true};
const adminOnline=()=>!!db&&!closing&&!offline&&navigator.onLine;
async function control(op,target=null){
 if(!adminOnline())throw Error('Reconnect for admin access.');
 return result(db.rpc('sd27',{op,target}));
}
async function adminStatus(){
 try{return await control('status')}
 catch(e){
  if(e.code==='PGRST202'||e.code==='42883'){
   const role=await result(db.rpc('shiftly_role'));
   if(['admin','super_admin'].includes(role))return {role,setup:true};
  }
  throw e;
 }
}
function wipeDraft(){
 state.official=state.importFile=null;state.importRows=[];confirmDraft=false;
}
function resetAdmin(){
 security.generation++;security.page='menu';security.locked=true;security.until=0;
 document.querySelector('.mfa27')?.close();
 document.querySelector('.photoView')?.close();
 state.admin=false;wipeDraft();
}
function lockAdmin(remote=true,show=state.admin){
 resetAdmin();
 if(remote&&adminOnline())control('lock').catch(()=>notify('Locked locally. Server access expires after inactivity.'));
 if(show&&admin()){
  welcome('<h1>Admin Access Locked</h1><p>Verify your identity to continue.</p>'+button('reopen','Verify Identity','primary')+button('reader','Return to roster','plain')+button('endAdmin','Sign Out','plain'));
  bind('reopen',enterAdmin);bind('reader',()=>{state.tab='Home';render()});bind('endAdmin',logout);
 }
}
function watchAdmin(){
 let touching=false;
 const check=async()=>{
  if(security.locked||closing)return;
  if(!adminOnline()||Date.now()>=security.until){lockAdmin(true);return}
  if(touching||document.hidden||!state.admin)return;
  touching=true;
  const gen=security.generation;
  try{const x=await control('status');if(gen===security.generation&&(!x.open||x.role!==state.role))lockAdmin(false)}
  catch{if(gen===security.generation)lockAdmin(false)}
  finally{touching=false}
 };
 const activity=e=>{
  if(!e.isTrusted||!state.admin||security.locked)return;
  const now=Date.now();
  if(now>=security.until){lockAdmin();return}
  if(now-security.lastTouch<20000)return;
  const gen=security.generation;
  security.lastTouch=now;
  control('touch').then(x=>{
   if(gen!==security.generation)return;
   if(!x.open||x.role!==state.role)return lockAdmin(false);
   security.until=now+600000;
  }).catch(()=>{if(gen===security.generation)lockAdmin(false)});
 };
 for(const event of ['pointerdown','keydown','wheel','input','touchstart'])document.addEventListener(event,activity,{capture:true,passive:true});
 setInterval(check,30000);
 setInterval(()=>{if(!security.locked&&Date.now()>=security.until)lockAdmin()},1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 window.addEventListener('offline',()=>{if(state.admin||!security.locked||document.querySelector('.mfa27'))resetAdmin()});
}
async function authenticate27(title,mode='verify'){
 if(!adminOnline()||document.querySelector('.mfa27'))return false;
 const gen=security.generation;
 const list=await result(db.auth.mfa.listFactors());
 const factors=list.totp.filter(f=>f.status==='verified');
 const enroll=mode==='backup'||!factors.length;
 if(!factors.length&&mode==='sensitive')throw Error('Verify an authenticator first.');
 if(mode==='backup'&&factors.length>=2)throw Error('Two authenticators already set up.');
 if(gen!==security.generation||!adminOnline()||document.querySelector('.mfa27'))return false;
 const dlg=document.createElement('dialog');dlg.className='mfa27';
 dlg.innerHTML='<form><h2 id="verifyTitle"></h2><div class="setup27"></div><label for="otp27">Authenticator code</label><input id="otp27" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="000000"><p class="note" role="alert"></p><button type="submit" class="primary" disabled>Verify</button><button type="button" class="plain">Cancel</button></form>';
 dlg.setAttribute('aria-labelledby','verifyTitle');
 dlg.querySelector('h2').textContent=enroll?(mode==='backup'?'Add backup authenticator':'Set up ShiftDez MFA'):title;
 document.body.append(dlg);dlg.showModal();
 const form=dlg.querySelector('form'),area=form.querySelector('.setup27'),input=form.querySelector('input'),submit=form.querySelector('button'),err=form.querySelector('[role=alert]');
 let factor,passed=false,busy=false;
 const wait=new Promise(resolve=>{dlg.onclose=()=>{dlg.remove();resolve(passed&&gen===security.generation)}});
 dlg.oncancel=e=>{if(busy)e.preventDefault()};
 form.lastElementChild.onclick=()=>{if(!busy)dlg.close()};
 form.onsubmit=e=>e.preventDefault();
 try{
  if(enroll){
   area.textContent='Preparing secure setup…';
   factor=await result(db.auth.mfa.enroll({factorType:'totp',issuer:'ShiftDez',friendlyName:'ShiftDez '+Date.now()}));
   if(!dlg.open||gen!==security.generation)return false;
   area.innerHTML='<p class="note">Scan in your authenticator app or enter the setup key on this phone. Never share this screen.</p><img alt="Authenticator QR"><details><summary>Show setup key</summary><code></code></details>';
   const qr=factor.totp.qr_code;
   area.querySelector('img').src=qr.startsWith('data:image/')?qr:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(qr);
   area.querySelector('code').textContent=factor.totp.secret;
  }else{
   area.innerHTML='<p class="note">Use a new six-digit code from your ShiftDez authenticator. If you just verified, wait for the next code.</p>';
   if(factors.length>1){
    const pick=document.createElement('select');pick.setAttribute('aria-label','Authenticator');
    factors.forEach((f,i)=>pick.add(new Option(f.friendly_name||'Authenticator '+(i+1),f.id)));
    area.append(pick);
   }
  }
  submit.disabled=false;
  form.onsubmit=async e=>{
   e.preventDefault();
   if(busy||!adminOnline()||gen!==security.generation||!/^\d{6}$/.test(input.value))return;
   const code=input.value;input.value='';busy=submit.disabled=true;err.textContent='';
   try{
    const factorId=factor?.id||area.querySelector('select')?.value||factors[0].id;
    await result(db.auth.mfa.challengeAndVerify({factorId,code}));
    passed=true;dlg.close();
   }catch(e){
    err.textContent=e.status===429?'Too many attempts. Try again later.':'Verification failed. Check your connection and use a new code.';
    setTimeout(()=>{busy=submit.disabled=false},e.status===429?60000:2500);
   }
  };
  return await wait;
 }finally{
  if(dlg.open)dlg.close();
  if(!passed&&factor?.id)db.auth.mfa.unenroll({factorId:factor.id}).catch(()=>{});
 }
}
async function enterAdmin(fromLogin=false){
 if(!adminOnline())return notify('Go online to open Admin Access.');
 const generation=security.generation;
 const uid=state.session?.user?.id;
 const current=()=>generation===security.generation&&adminOnline()&&uid&&uid===deviceUser()&&state.session?.user?.id===uid;
 const info=await adminStatus();
 if(!current())return;
 if(fromLogin!==true&&!security.locked&&info?.open===true&&
    ['admin','super_admin'].includes(info.role)&&info.role===state.role&&Date.now()<security.until){
  const verified=await control('touch');
  if(!current())return;
  if(verified.open===true&&verified.role===state.role&&Date.now()<security.until){
   security.lastTouch=Date.now();security.until=security.lastTouch+600000;
   security.page='menu';state.admin=true;adminView();return;
  }
  resetAdmin();return notify('Session changed. Verify again.');
 }
 if(!info||!['admin','super_admin'].includes(info.role))throw Error('Admin access unavailable.');
 if(!await authenticate27('Verify Admin Access')){
  if(!document.querySelector('nav'))loginAgain27();
  return;
 }
 if(info.setup){
  welcome('<h1>Authenticator verified</h1><p>Step 1 complete. Install the v2.7 SQL in the project, then reopen ShiftDez. Admin tools stay locked until setup is complete.</p>'+button('prepBackup','Add Backup Authenticator','list-button')+button('restart27','Check setup','primary')+button('leave27','Sign Out','plain'));
  bind('prepBackup',async()=>{if(await authenticate27('Backup','backup'))notify('Backup verified')});bind('restart27',()=>location.reload());bind('leave27',logout);return;
 }
 if(!current())return;
 const x=await control('unlock');
 if(!current())return;
 if(!x.open||x.role!==info.role)throw Error('Admin verification required.');
 state.role=x.role;security.generation++;security.locked=false;security.until=Date.now()+600000;security.lastTouch=Date.now();security.page='menu';
 if(!await refresh()||security.locked||x.role!==state.role){resetAdmin();notify('Admin unavailable. Contact your Super Admin.');return}
 if(fromLogin!==true){state.admin=true;adminView();return}
 const user=state.session.user;
 let assigned=null;
 if(state.role==='admin'){
  try{assigned=adminPreference281(await result(db.rpc('my_profile281')))}
  catch{notify('Could not check your assigned roster. Verify your profile in Settings.')}
  if(closing||offline||security.locked||deviceUser()!==user.id)return;
 }
 const previous=initialAdmin281(user);
 state.profile=assigned||previous;
 if(assigned&&previous?.name===assigned.name&&previous.team===assigned.team)state.profile.alias=previous.alias;
 state.tab='Home';state.date=malaysiaToday();
 state.admin=false;wipeDraft();
 let warning='';
 if(state.profile){
  state.team=teams.includes(state.profile.team)?state.profile.team:teams[0];
  if(assigned||adminPreference281(user.user_metadata?.shiftdez_profile)){
   localStorage.setItem(profileKey(),JSON.stringify(state.profile));
  }else{
   const message=await saveProfile281();
   if(message.includes('only'))warning=message;
  }
 }
 if(closing||offline||deviceUser()!==user.id)return;
 render();if(warning)notify(warning);
}
function loginAgain27(){
 welcome('<h1>Admin Access</h1>'+button('again27','Verify Identity','primary')+button('leave27','Sign Out','plain'));
 bind('again27',()=>enterAdmin(true));bind('leave27',logout);
}
async function fresh27(title){
 if(!state.admin||security.locked||!adminOnline()||state.role!=='super_admin')return false;
 if(!await authenticate27(title,'sensitive'))return false;
 return state.admin&&!security.locked&&adminOnline()&&Date.now()<security.until;
}
async function showGuard28(box){
 const panel=document.createElement('section');
 panel.className='card';
 panel.textContent='Checking team access…';
 box.prepend(panel);
 const call=action=>result(db.rpc('guard28',{action}));
 try{
  const status=await call('status');
  if(!panel.isConnected||security.locked)return;
  const closed=status.closed===true;
  panel.innerHTML='<h2>'+(closed?'Emergency lockdown active':'Team access open')+'</h2><p class="note">Incorrect team codes this window · '+Number(status.failed)+'<br>Roster records · '+(Number(status.bytes)/1048576).toFixed(2)+' MB (excludes files)</p>'+
   (status.failed>=15?'<p role="alert">Repeated incorrect codes. Check Activity Log and Session Management. If the code was shared, change it under Team Access Code.</p>':'')+
   '<p class="note">Lockdown stops new roster requests for users and admins, and pauses publishing. Super Admin retains recovery access. Open offline sessions may retain data until reconnection or expiry. Older versions may retain copies longer.</p>'+
   (closed?'<p class="note">Change the Team Access Code before reopening if it was shared.</p>'+button('resume28','Restore Team Access','primary'):
    button('reset28','Require Team Code Again','list-button')+button('lock28','Emergency Lockdown','list-button'));
  for(const action of ['lock','resume','reset']){
   bind(action+'28',async()=>{
    const message={lock:'Pause team access and publishing now?',resume:'Restore team access and publishing?',reset:'Require all code users to enter the team code again at the next online check? The code will stay the same.'}[action];
    if(!confirm(message)||!await fresh27('Confirm security change')||!panel.isConnected)return;
    panel.inert=true;
    try{await call(action);adminView();notify('Team access updated')}
    finally{panel.inert=false}
   });
  }
 }catch{panel.textContent='Security status unavailable. Check your connection and v2.8 SQL installation.'}
}

function editGrid29(box,v){
 const changes=new Map(),history=[];
 const allowed=teams.includes(v.team)&&v.full_team&&latest(v.month,v.team)?.sources.length===1;
 box.innerHTML='<section class="card"><h2>'+esc(label294(v.team))+' · '+esc(v.month.slice(0,7))+'</h2>'+
 (hasDoc(v)?button('view29','View Original Roster'):'')+
 (allowed?'<h3>Edit Roster</h3><p class="note">Type directly in a cell. Blank = Regular Duty. Unknown codes show Check Roster. The original document stays unchanged.</p><div class="scroll edit29"><table class="grid"><thead><tr><th>Name</th>'+Array.from({length:daysIn(v.month)},(_,j)=>'<th>'+(j+1)+'</th>').join('')+'</tr></thead><tbody></tbody></table></div><p id="count29" class="note" aria-live="polite"></p><div class="controls">'+button('undo29','Undo')+button('save29','Save Changes','primary')+'</div>':'<p>Import a combined roster first.</p>')+
 button('cancelEdit29','Back to rosters','plain')+'</section>'+(allowed&&state.role==='super_admin'?button('withdraw29','Delete Roster','plain'):'');
 bind('view29',()=>showRoster(v));
 const back=()=>{if(!changes.size||confirm('Discard unsaved changes?'))adminView()};
 byId('adminBack').onclick=null;
 // Replace the menu handler only while this editor is open.
 const old=byId('adminBack');old.replaceWith(old.cloneNode(true));bind('adminBack',back);bind('cancelEdit29',back);
 if(!allowed)return;
 const body=box.querySelector('tbody'),save=byId('save29'),undo=byId('undo29'),del=byId('withdraw29');
 function sync(){
  const review=[...changes.values()].filter(([i,j,x])=>code294(x,v.team,v.rows[i].name).type==='review').length;
  byId('count29').textContent=changes.size+' changes · '+review+' to check'+(changes.size>500?' · Maximum 500 per save':'');
  save.disabled=!changes.size||changes.size>500;undo.disabled=!history.length;if(del)del.disabled=!!changes.size;
 }
 function set(cell,value){
  const {i,j,input}=cell,x=value.trim();
  cell.raw=value;
  if(x===v.rows[i].days[j])changes.delete(cell);else changes.set(cell,[i,j,x]);
  input.classList.toggle('changed',changes.has(cell));sync();
 }
 v.rows.forEach((r,i)=>{
  const tr=body.insertRow();tr.insertCell().textContent=r.name;
  r.days.forEach((value,j)=>{
   const input=document.createElement('input'),cell={i,j,input,raw:value};
   input.value=value;input.maxLength=48;input.autocomplete='off';input.spellcheck=false;
   input.setAttribute('aria-label',r.name+' · '+(j+1));tr.insertCell().append(input);
   input.onfocus=()=>input.select();
   input.oninput=()=>{if(history.at(-1)?.cell!==cell)history.push({cell,value:cell.raw});set(cell,input.value)};
  });
 });
 sync();
 bind('undo29',()=>{const {cell,value}=history.pop();cell.input.value=value;set(cell,value);cell.input.scrollIntoView({block:'nearest',inline:'nearest'})});
 async function commit(withdraw){
  const edits=[...changes.values()];
  if(!withdraw&&edits.some(([, ,x])=>/[?<>\x00-\x1f]/.test(x)))return notify('Check the codes. Remove ?, < or >.');
  if(!confirm((withdraw?'Remove this month and all its revisions from the app?':('Save '+edits.length+' changes?'))+' '+label294(v.team)+' · '+v.month.slice(0,7)))return;
  box.inert=true;
  try{
   if(withdraw&&!await fresh27('Confirm roster removal'))return;
   if(!box.isConnected||!state.admin||!adminOnline()||security.locked||Date.now()>=security.until)throw Error('Admin session locked');
   const {error}=await db.rpc('edit_roster29',{source_id:v.id,changes:edits,withdraw});
   if(error){notify(error.message.includes('Roster changed')?'Roster changed. Refresh and reopen.':'Unable to confirm. Refresh and check the roster.');return}
   changes.clear();
   if(box.isConnected)box.textContent='Refreshing…';
   try{await refreshing;await refresh()}catch{notify('Saved. Refresh roster to sync.');return}
   if(box.isConnected&&state.admin)adminView();
   notify(withdraw?'Roster removed':'Changes saved');
  }finally{box.inert=false}
 }
 bind('save29',()=>commit(false));bind('withdraw29',()=>commit(true));
}

function adminView(){
 if(!admin()||!state.admin||!adminOnline()||security.locked||Date.now()>=security.until){lockAdmin();return}
 const owner=state.role==='super_admin',page=security.page;
 if(['import','code','members'].includes(page))return adminForm();
 const actions=[['import','Import Roster'],['manage','Manage Rosters'],['dates29','Important Dates'],['security','Security Settings']];
 if(owner)actions.push(['usage2944','Usage Analytics'],['staff293','Staff Management'],['code','Team Access Code'],['members','Manage Admins'],['audit','Activity Log'],['sessions','Session Management']);
 const title=actions.find(a=>a[0]===page)?.[1]||'Admin Access';
 app.innerHTML='<main class="admin27"><div class="controls">'+button('adminBack','‹ Back')+'<small>'+(owner?'Super Admin':'Admin')+'</small></div><h1>'+title+'</h1><div id="tools27"></div>'+button('lock27','Lock Admin Access','plain')+'</main>';
 const box=byId('tools27');
 bind('adminBack',()=>{if(page==='menu'){state.admin=false;wipeDraft();state.tab='Settings';render()}else{security.page='menu';adminView()}});
 bind('lock27',()=>lockAdmin());
 if(page==='menu'){
  box.innerHTML='<p class="note">MFA verified · Locks after 10 minutes of inactivity</p>'+actions.map(([id,t])=>button('tool'+id,t+'  ›','list-button')).join('');
  for(const [id] of actions)bind('tool'+id,()=>{security.page=id;adminView()});
 }else if(owner&&page==='usage2944'){summary2944(box)
 }else if(owner&&page==='staff293'){staffAdmin293(box)
 }else if(page==='dates29'){datesAdmin29(box)
 }else if(page==='security'){
  box.innerHTML='<section class="card"><h2>Authenticator</h2><p class="note">Keep a second authenticator on a separate trusted device. Locking clears unpublished drafts.</p>'+button('backup27','Add Backup Authenticator','primary')+'</section>';
  if(owner)showGuard28(box);
  bind('backup27',async()=>{if(await authenticate27('Backup','backup'))notify('Backup verified')});
 }else if(page==='manage'){
  const items=latestOnly().sort((a,b)=>b.month.localeCompare(a.month));
  box.innerHTML=items.map((v,i)=>button('edit27'+i,label294(v.team)+' · '+v.month.slice(0,7)+'  ›','list-button')).join('')||'<p>No rosters yet.</p>';
  items.forEach((v,i)=>bind('edit27'+i,()=>editGrid29(box,v)));
 }else if(owner&&['audit','sessions'].includes(page)){
  box.textContent='Loading…';
  control(page).then(rows=>{
   if(!box.isConnected)return;
   box.textContent=rows.length?'':'No records yet.';
   for(const row of rows){
    const card=document.createElement('section');card.className='card';
    const time=new Date(row.event_at||row.touched||row.opened).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'});
    const name=document.createElement('strong');name.textContent=row.who||row.email;card.append(name);
    const note=document.createElement('p');note.className='note';
    note.textContent=page==='audit'?[row.action_name,row.detail,time+' MYT'].filter(Boolean).join(' · '):[row.mine?'This session':'Session '+row.sid.slice(0,8),row.touched?'Last active':'Locked',time+' MYT'].join(' · ');
    card.append(note);box.append(card);
    if(page==='sessions'&&!row.mine){
     const b=document.createElement('button');b.textContent='Block session';card.append(b);
     b.onclick=async()=>{try{if(await fresh27('Block this session?')){await control('revoke',row.sid);adminView()}}catch(e){report(e)}};
    }
   }
  }).catch(()=>box.textContent='Unable to load records. Verify access and try again.');
 }
}

function adminForm(){
 const count=daysIn(state.importMonth+'-01');
 const reporter293=state.importTeam==='Reporters';
 const cell293=(r,i)=>reporter293?'<td><select aria-label="Unit" style="min-width:115px" data-row="'+i+'" data-field="unit">'+['',...units293].map(u=>'<option value="'+u+'"'+(u===r.unit?' selected':'')+'>'+(u||'None')+'</option>').join('')+'</select></td>':'';
 let grid='<div class="scroll"><table class="grid"><thead><tr><th>Name</th>'+(reporter293?'<th>Unit</th>':'')+Array.from({length:count},(_,i)=>'<th>'+ (i+1)+'</th>').join('')+'<th>Remove</th></tr></thead><tbody>'+state.importRows.map((r,i)=>'<tr><td><input data-row="'+i+'" data-field="name" value="'+esc(r.name)+'"></td>'+cell293(r,i)+Array.from({length:count},(_,j)=>'<td><input data-row="'+i+'" data-field="'+j+'" value="'+esc(r.days[j]??'')+'"></td>').join('')+'<td><button data-remove="'+i+'">×</button></td></tr>').join('')+'</tbody></table></div>';
 app.innerHTML='<main><div class="controls">'+button('back','‹ Back')+'<small>'+esc(state.role)+'</small></div><h1>Admin Access</h1><div class="card"><h2>Import roster</h2><label for="month">Month</label><div class="month27"><span>'+esc(new Date(state.importMonth+'-01T12:00:00Z').toLocaleString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}))+'</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"/></svg><input id="month" type="month" value="'+state.importMonth+'"></div><label>Team</label><select id="importTeam">'+teams.map(t=>'<option value="'+t+'" '+(t===state.importTeam?'selected':'')+'>'+label294(t)+'</option>').join('')+'</select><label>System data (Excel)</label><input id="file" type="file" accept=".xlsx,.xls"><p class="note" id="sourceName">'+esc(state.importFile?.name||'')+'</p><label>Original roster (PDF, JPEG, PNG)</label><input type="file" id="official" accept=".pdf,.jpg,.jpeg,.png"><p class="note">'+esc(state.official?.name||'Select the official document for everyone to view.')+'</p><div class="controls">'+button('import','Read file')+button('existing','Load current')+'</div><p class="note">Remove ? markers after correcting the affected dates. Review every cell against the official schedule. Blank cells mean regular duty. Merged ranges, multiple units, and recognition errors require manual correction. Only the original document appears in the archive.</p>'+checks()+grid+'<div class="controls">'+button('add','+ Add row')+button('previewSource','Open original')+'</div><label class="tick27"><input type="checkbox" id="verified" style="width:auto" '+(confirmDraft?'checked':'')+'> I have verified all names, dates and duty codes against the original roster.</label>'+button('publish','Publish Roster','primary')+'</div>'+ (state.role==='super_admin'?'<div class="card"><h2>Manage admins</h2><p class="note">Create the account in Supabase Authentication first. Enter its email below to assign access.</p><label>Email</label><input id="memberEmail" type="email"><label>Role</label><select id="memberRole"><option value="admin">Admin</option><option value="remove">Remove access</option></select><br><br>'+button('grant','Save access','primary')+'</div>':'')+'<p class="footer">Developed by MZZAD</p></main>';
 installOwnerControls();
 const root=app.querySelector('main');root.classList.add('admin27');
 const panels=root.querySelectorAll(':scope > .card');
 panels.forEach((node,i)=>node.hidden=i!==['import','code','members'].indexOf(security.page));
 root.querySelector('small').textContent=state.role==='super_admin'?'Super Admin':'Admin';
 root.querySelector('h1').textContent=panels[0].hidden?(security.page==='members'?'Manage Admins':'Team Access Code'):'Import Roster';
 root.querySelectorAll(':scope > .card > h2').forEach(h=>h.remove());
 bind('back',()=>{security.page='menu';adminView()});
 byId('month').onchange=e=>{if(!/^\d{4}-(0[1-9]|1[012])$/.test(e.target.value)){adminView();return}if(e.target.value){if(state.importRows.length&&!confirm('Discard draft and switch month?')){adminView();return}state.importRows=[];state.official=null;state.importFile=null;state.importMonth=e.target.value;confirmDraft=false;adminView()}};
 byId('importTeam').onchange=e=>{if(state.importRows.length&&!confirm('Discard draft and switch team?')){adminView();return}state.importRows=[];state.official=null;state.importFile=null;state.importTeam=e.target.value;confirmDraft=false;adminView()};
 byId('official').onchange=e=>{state.official=e.target.files[0]||null;confirmDraft=false;adminView();if(state.official&&!/\.(pdf|jpeg|jpg|png)$/i.test(state.official.name)){state.official=null;adminView();notify('Choose PDF, JPEG or PNG.')}};
 byId('file').onchange=e=>{
   const file=e.target.files[0];
   if(!file)return;
   if(state.importRows.length&&!confirm('Replace current draft?')){adminView();return}
   if(state.importFile||state.importRows.length)state.official=null;state.importFile=file;
   state.importRows=[];
   confirmDraft=false;
   adminView();
 };
 document.querySelectorAll('[data-field]').forEach(input=>input.oninput=()=>{let r=state.importRows[Number(input.dataset.row)],field=input.dataset.field;if(field==='name')r.name=input.value;else if(field==='unit')r.unit=input.value;else r.days[Number(field)]=input.value;confirmDraft=false;byId('verified').checked=false});
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{state.importRows.splice(Number(b.dataset.remove),1);confirmDraft=false;adminView()});
 byId('verified').onchange=e=>{confirmDraft=e.target.checked};
 bind('add',()=>{state.importRows.push({name:'',days:Array(count).fill('')});confirmDraft=false;adminView()});
 bind('existing',()=>{const v=latest(state.importMonth+'-01',state.importTeam);if(!v)throw new Error('No current roster');if(v.sources.length>1)throw Error('Upload a combined original for this team first.');state.importRows=JSON.parse(JSON.stringify(v.rows));state.official=null;state.importFile=null;confirmDraft=false;adminView()});
 bind("previewSource",()=>{if(!state.official)throw Error("Choose an original file first");showRoster({team:state.importTeam,month:state.importMonth+"-01"},state.official)});
 bind('import',async()=>{if(!state.importFile)throw new Error('Choose a file first');const b=byId('import');b.disabled=true;b.textContent='Reading…';b.closest('.card').inert=true;try{validateFile(state.importFile,state.importMonth,state.importTeam);const rows=await extract(state.importFile,state.importMonth);if(!b.isConnected||security.locked)return;state.importRows=rows;confirmDraft=false;notify('Draft created. Resolve ? cells and check all dates.');adminView()}finally{if(b.closest('.card'))b.closest('.card').inert=false;b.disabled=false;b.textContent='Read file'}});
 const choices=[];
 if(security.page==='members'&&byId('memberRole')){
  const role=byId('memberRole');
  role.insertAdjacentHTML('afterend','<div id="assignFields"><label for="assignPerson">Roster profile</label><select id="assignPerson"><option value="">Choose name and team</option></select></div>');
  const select=byId('assignPerson');
  for(const team of teams){
   const month=Array.from(new Set(state.versions.map(v=>v.month))).sort().reverse().find(m=>latest(m,team));
   if(!month)continue;
   for(const row of latest(month,team).rows){
    select.add(new Option(normal(row.name)+' · '+label294(team),String(choices.length)));
    choices.push({team,name:keyName(row.name)});
   }
  }
  role.onchange=()=>{byId('assignFields').hidden=role.value==='remove'};
 }
 bind('grant',async()=>{if(offline||!navigator.onLine||await result(db.rpc('shiftly_role'))!=='super_admin')throw Error('Owner access required');const email=byId('memberEmail').value.trim();if(!email||!email.includes('@'))throw new Error('Enter a valid email');const role=byId('memberRole').value;
  const person=choices[byId('assignPerson').value];
  if(role==='admin'&&!person)return notify('Choose a roster profile first.');
  const title=role==='remove'?'Remove access for '+email:'Grant admin to '+email+' as '+normal(person.name)+' ('+label294(person.team)+')';
  if(!await fresh27(title+'?'))return;
  const {error}=role==='remove'?await db.rpc('set_shiftly_member',{target_email:email,target_role:role}):
   await db.rpc('assign281',{target_email:email,roster_team:person.team,roster_name:person.name});
  if(error)throw error;
  byId('memberEmail').value='';byId('assignPerson').value='';notify('Access updated');
 });
 bind('publish',async()=>{if(offline||!navigator.onLine||!['admin','super_admin'].includes(await result(db.rpc('shiftly_role'))))throw Error('Admin access required');if(state.importRows.some(row=>row.days.some(code=>String(code).includes("?"))))throw new Error("Resolve all ? cells against the original before publishing.");if(!state.official)throw Error('Attach the original roster first.');validateFile(state.official,state.importMonth,state.importTeam);await checkFile(state.official,state.official.name);if(state.importFile)validateFile(state.importFile,state.importMonth,state.importTeam);if(checks()&&!confirm('Unverified codes remain. Publish with partial counts and Check roster labels?'))return;if(!confirmDraft)throw new Error('Review and confirm the draft first');const rows=state.importRows.map(r=>({name:r.name.trim(),...(state.importTeam==='Reporters'&&units293.includes(r.unit)?{unit:r.unit}:{}),days:Array.from({length:count},(_,i)=>String(r.days[i]??'').trim())}));if(rows.length>500||new Blob([JSON.stringify(rows)]).size>950000)throw Error("Roster is too large.");if(!rows.length||rows.some(r=>!validName(r.name))||new Set(rows.map(r=>keyName(r.name))).size!==rows.length)throw new Error('Each row must have a unique staff name');if(!confirm('Publish '+rows.length+' names for '+label294(state.importTeam)+' ('+state.importMonth+')?'))return; const b=byId('publish');b.closest('.card').inert=true;b.disabled=true;let path=null;try{
  if(!await result(db.rpc('writable28')))throw Error('Publishing paused. Check Security Settings.');
  if(!state.admin||security.locked||Date.now()>=security.until||!b.isConnected)throw Error('Admin session locked');
  if(state.official){const file=state.official;if(file.size>20*1024*1024)throw new Error('Original file exceeds 20 MB');path=state.session.user.id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-120);const upload=await db.storage.from('shiftly-originals').upload(path,file,{contentType:({pdf:'application/pdf',jpeg:'image/jpeg',jpg:'image/jpeg',png:'image/png'})[path.split('.').pop().toLowerCase()],upsert:false});if(upload.error){path=null;throw upload.error}if(!b.isConnected||security.locked||!state.admin||Date.now()>=security.until)throw Error('Admin session locked');}
  const previous=latest(state.importMonth+'-01',state.importTeam);
  const inserted=await db.from('rosters').insert({month:state.importMonth+'-01',team:state.importTeam,full_team:true,rows,original_path:path||previous?.original_path||null,original_name:state.official?.name||previous?.original_name||null});
  if(inserted.error){if(path)await db.storage.from('shiftly-originals').remove([path]);throw inserted.error}
  confirmDraft=false;state.importRows=[];state.official=null;state.importFile=null;await refreshing;await refresh();notify('Roster published');if(state.admin)adminView();
 }finally{if(b.closest('.card'))b.closest('.card').inert=false;b.disabled=false}});
}

function installOwnerControls(){
 if(state.role!=='super_admin')return;
 byId('memberEmail').closest('.card').insertAdjacentHTML('beforebegin',`
 <section class="card"><h2>Team access code</h2>
 <label for="newPin">New six-digit code</label>
 <input type="password" inputmode="numeric" autocomplete="off" maxlength="6" id="newPin">
 <label for="repeatPin">Confirm code</label>
 <input type="password" inputmode="numeric" autocomplete="off" maxlength="6" id="repeatPin">
 ${button('rotate','Save access code','primary')}</section>`);
 bind('rotate',async()=>{if(offline||!navigator.onLine||await result(db.rpc('shiftly_role'))!=='super_admin')throw Error('Owner access required');
   const pin=byId('newPin').value;
   if(!/^\d{6}$/.test(pin)||pin!==byId('repeatPin').value)throw Error('Enter the same six digits twice.');
   if(!confirm('All devices using the previous code must verify again. Continue?'))return;
   if(!await fresh27('Change the team code?'))return;const message=await result(db.rpc('shiftdez_code',{pin,rotate:true}));
   if(message!=='ok')throw Error(message);
   byId('newPin').value=byId('repeatPin').value='';
   notify('Access code saved');
 });
}
let updating=false;
async function sync(){
 if(offline){
  if(!navigator.onLine||document.hidden||!state.role||closing||updating)return;
  if(!db)return location.reload();
  updating=true;
  const uid=deviceUser();
  try{
   const role=await result(db.rpc('shiftly_role'));
   if(closing||!offline||uid!==deviceUser())return;
   if(role===null){
    previewRun++;pageJobs.clear();stopOffline('session');
    localStorage.removeItem('shiftly.profile.'+uid);
    await shelf.clear();
   }
   location.reload();
  }catch(e){if([401,403].includes(e.status)||e.code==='PGRST301')stopOffline('session');else usage2944.sync=true}
  finally{updating=false}
  return;
 }
 if(updating||state.admin||!state.role||!document.querySelector('nav')||document.hidden)return;
 updating=true;
 try{
   const prevNames=JSON.stringify([names293,items294,stale294]),prevCalendar=dateStamp29,prevIssue=dateIssue29,prevDay=state.day29;
   const previous=state.versions.map(docKey).join(',');
   const role=state.role;
   if(await refresh()&&!state.admin&&document.querySelector('nav')&&
      (prevNames!==JSON.stringify([names293,items294,stale294])||prevCalendar!==dateStamp29||prevIssue!==dateIssue29||prevDay!==malaysiaToday()||role!==state.role||previous!==state.versions.map(docKey).join(',')||state.tab==='Home'))render();
 }catch(error){if(!navigator.onLine||/fetch|network|timeout|load failed/i.test(error.message))await openOffline();else notify('Unable to refresh. Check connection.')}
 finally{updating=false}
}
function applyTheme281(){
 if(document.getElementById('splash'))return;
 const light=document.body.classList.contains('light');
 document.documentElement.classList.toggle('light281',light);
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',light?'#f4f6f3':'#10141c');
}
function scrollRoot282(){
 return document.documentElement.dataset.turn ? app : document.scrollingElement || document.documentElement;
}
function point282(x,y,r){
 const t=document.documentElement.dataset.turn;
 return t==='left'?[r.bottom-y,x-r.left]:t==='right'?[y-r.top,r.right-x]:[x-r.left,y-r.top];
}
function portrait282(){
 const s=window.screen, o=s?.orientation;
 if(!s || !(navigator.maxTouchPoints || window.matchMedia?.('(pointer:coarse)').matches))return;
 function update(){
  const root=document.documentElement;
  const angle=window.orientation ?? o?.angle;
  const wide=window.innerWidth>window.innerHeight;
  const sideways=angle===90 || angle===-90 || angle===270;
  const phone=Math.min(s.width,s.height)<=600;
  const fallback=angle==null && !o?.type?.startsWith('portrait') && !document.activeElement?.matches('input,textarea,[contenteditable]');
  const next=phone && wide && (sideways || fallback || o?.type?.startsWith('landscape')) ?
    (angle===-90 || angle===270 || (angle==null && o?.type==='landscape-secondary')?'right':'left'):'';
  if((root.dataset.turn||'')===next)return;
  const y=scrollRoot282().scrollTop;
  if(next)root.dataset.turn=next;
  else delete root.dataset.turn;
  scrollRoot282().scrollTop=y;
 }
 for(const name of ['orientationchange','resize','pageshow'])window.addEventListener(name,update);
 o?.addEventListener?.('change',update);
 update();
}

function start(){
 portrait282();
 watchAdmin();
 if(window.top!==window.self){app.textContent='Open ShiftDez directly in your browser.';return}
 if(localStorage.getItem('shiftly.theme')==='light')document.body.classList.add('light');applyTheme281();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(monitorUpdates).catch(report);
 let resumeTimer;document.addEventListener('visibilitychange',()=>{clearTimeout(resumeTimer);if(!document.hidden)resumeTimer=setTimeout(sync,200+Math.random()*800)});
 const poll=()=>setTimeout(async()=>{try{await sync()}finally{poll()}},240000+Math.random()*120000);
 poll();
 if(localStorage.getItem('sd.notice')!==noticeRevision)return showNotice(beginSession);beginSession();
}
function beginSession(){
 attachOffline();
 initialize().catch(error=>{
   if(deviceUser()&&(!navigator.onLine||/fetch|network|connection|timeout|load failed/i.test(error.message)))return openOffline();
   welcome('<h2>Connection unavailable</h2><p>'+esc(friendly(error))+'</p>'+button('retry','Try again'));
   bind('retry',()=>location.reload());
 });
}
let installEvent=null;
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function installPanel(){
 return standalone()?'':button('installApp','Install ShiftDez','primary')+'<p id="installHelp" class="note" hidden>Android · Open in Chrome, tap ⋮, then Add to Home screen and Install or Create shortcut.<br><br>iPhone · Open in Safari, tap Share, then Add to Home Screen and Add.</p>';
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
window.addEventListener('appinstalled',()=>{installEvent=null;notify('ShiftDez installed');if(byId('installApp'))byId('installApp').hidden=true});
let pendingWorker;
function offerUpdate(w){
 if(!w||byId('updateNote'))return;
 pendingWorker=w;
 const bar=document.createElement('div');bar.id='updateNote';
 bar.innerHTML='New version available. Save your work first. '+button('updateNow','Update')+button('later','Later');
 document.body.append(bar);
 bind('later',()=>bar.remove());
 bind('updateNow',()=>{if(state.importRows.length&&!confirm('Discard the draft and update?'))return;
 navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
 w.postMessage('activate')});
}
function monitorUpdates(reg){
 if(reg.waiting)offerUpdate(reg.waiting);
 const watch=w=>w?.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)offerUpdate(w)});
 watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));
}
function validateFile(file,month,team){
 const name=file.name.toLowerCase();
 const m=name.match(/(jan|feb|mar|apr|may|mei|jun|jul|aug|ogo|sep|oct|okt|nov|dec|dis)[ _-]*((?:20)?\d\d)(?!\d)/);
 const numeric=name.match(/(20\d\d)[-_](0[1-9]|1[012])(?:\D|$)/);
 const ms='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
 const expected=m?(m[2].length===2?'20':'')+m[2]+'-'+String(ms.indexOf(({mei:'may',ogo:'aug',okt:'oct',dis:'dec'})[m[1]]||m[1])+1).padStart(2,'0'):numeric?numeric[1]+'-'+numeric[2]:null;
 if(expected&&expected!==month)throw Error('File month '+expected+' does not match '+month);
 const found=/^(multimedia[ _-]journalist|mj)[ _-]/.test(name)?'Reporters':teams.find(t=>name.startsWith(t.toLowerCase().replaceAll(' ','_')));
 if(found&&team!==found)throw Error('Select '+label294(found)+' for this file.');
}
function checks(){
 const issues=[];
 state.importRows.forEach(r=>r.days.forEach((v,i)=>{if(code294(v,state.importTeam,r.name).type==='review')issues.push(r.name+' · '+(i+1)+' · '+v)}));
 return issues.length?'<details class="card"><summary>Check original · '+issues.length+' cells</summary><p>Unverified codes are excluded from confirmed counts.</p>'+issues.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'';
}

// Management is a display preference. It never changes the authenticated role.
const profiles29=['Management',...teams];
const categories29=['Public Holiday','Special Holiday','Festive Holiday','Replacement Holiday'];
let calendars29={},dateStamp29='',calendarOwner29='',dateIssue29=false;
function useDates29(data,id){
 calendars29=data||{};calendarOwner29=id;
 dateStamp29=Object.keys(calendars29).sort().map(y=>calendars29[y].rev).join('/');
}
function events29(d){return calendars29[d.slice(0,4)]?.items?.filter(x=>x[0]===d)||[]}
async function loadDates29(uid,snap){
 const old=calendarOwner29===uid?calendars29:snap?.dates29||{};
 const known=Object.fromEntries(Object.entries(old).filter(([,v])=>Array.isArray(v.items)).map(([y,v])=>[y,v.rev]));
 let data,failed=false;
 try{
  const response=await result(db.rpc('holidays29',{known}));
  data=Object.fromEntries(Object.entries(response).map(([y,v])=>{
   const items=v.items??old[y]?.items;
   if(!Array.isArray(items))throw Error('Incomplete calendar');
   return [y,{rev:v.rev,items}];
  }));
 }catch{failed=true;data=old}
 if(closing||offline||deviceUser()!==uid||!state.role)return false;
 dateIssue29=failed;useDates29(data,uid);
 return !failed;
}
function holiday29(d,home=false){
 const rows=events29(d);
 const text=rows.map(x=>esc(x[1])).join(' · ');
 const msg=dateIssue29?'Holiday sync unavailable':state.profile?.team==='Management'&&!calendars29[d.slice(0,4)]?'Weekends only · holidays not published':'';
 return (text?'<div class="holiday29">'+(home?holidayIcon29(rows[0][1]):'')+'<span>'+text+'</span></div>':'')+(msg?'<small class="warn29">'+msg+'</small>':'');
}
function holidayIcon29(name){
 const n=name.toLowerCase();
 const path=/chinese|cina|lunar/.test(n)?'M8 2h8M12 2v3M7 5h10q8 6 0 12H7Q-1 11 7 5M10 5q-4 6 0 12M14 5q4 6 0 12M9 19h6M12 19v3':
 /new year|tahun baharu|tahun baru/.test(n)?'M12 21V11M12 3v4M4 11h4M16 11h4M5 4l4 4M19 4l-4 4M5 18l4-4M19 18l-4-4':
 /christmas|krismas/.test(n)?'M12 2L6 10h3l-5 8h16l-5-8h3ZM12 18v4':
 /haji|adha|korban/.test(n)?'M3 21h18M5 21v-9h14v9M5 12Q4 8 12 4Q20 8 19 12M12 4V2M10 21v-4a2 2 0 0 1 4 0v4':
 /raya|aidil|eid|hijrah|maulidur/.test(n)?'M20 17A10 10 0 0 1 8 3 10 10 0 1 0 20 17M17 4v6M14 7h6':
 /deepavali|diwali/.test(n)?'M3 13h18Q12 29 3 13M12 3q-6 8 0 8t0-8':
 /wesak|vesak/.test(n)?'M12 20Q3 12 12 3Q21 12 12 20M12 20Q3 20 2 9L7 12M12 20Q21 20 22 9L17 12':
 /malaysia|national|merdeka|kebangsaan/.test(n)?'M4 22V4Q9 1 13 4T21 4v10q-4 3-8 0t-9 0':
 /labour|pekerja/.test(n)?'M3 7h18v13H3ZM8 7V4h8v3M3 12h18M12 11v3':
 /thaipusam/.test(n)?'M12 22V4M12 3L9 9l3 4 3-4ZM4 8q-2 8 8 10q10-2 8-10':
 'M3 6H21V21H3ZM7 3v5M17 3v5M3 11h18M9 16l2 2 4-4';
 return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
}
function parseDates29(rows,date1904=false){
 const clean=v=>String(v??'').trim();
 if(rows.length<2||rows[0].map(clean).join('|')!=='Date|Holiday Name|Category')throw Error('Use Date, Holiday Name, Category in row 1.');
 let year,duplicates=0;const seen=new Map();
 rows.slice(1).forEach(([raw,title,cat],i)=>{
  if([raw,title,cat].every(v=>!clean(v)))return;
  let d='';
  if(typeof raw==='number'&&Number.isInteger(raw)){
   const z=XLSX.SSF.parse_date_code(raw,{date1904});
   if(z)d=z.y+'-'+String(z.m).padStart(2,'0')+'-'+String(z.d).padStart(2,'0');
  }else{
   const m=clean(raw).match(/^(\d{1,2})\/(\d{1,2})\/(20\d\d)$/);
   d=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):clean(raw);
  }
  const name=clean(title),category=categories29.find(c=>c.toLowerCase()===clean(cat).toLowerCase());
  if(!/^20\d\d-\d\d-\d\d$/.test(d)||dateKey(parseDate(d))!==d||typeof title!=='string'||!name||name.length>100||/[\x00-\x1f\x7f]/.test(name)||!category)
   throw Error('Check Excel row '+(i+2)+'. Use DD/MM/YYYY, a holiday name and a listed category.');
  if(year&&year!==d.slice(0,4))throw Error('Use a separate file for each year.');
  year=d.slice(0,4);
  const key=d+name.toLowerCase();
  if(seen.has(key)){
   if(seen.get(key)[2]!==category)throw Error('Conflicting categories at row '+(i+2));
   duplicates++;return;
  }
  seen.set(key,[d,name,category]);
 });
 if(!seen.size||seen.size>800)throw Error('Use 1–800 dates in one calendar year.');
 return {year,duplicates,items:[...seen.values()].sort((a,b)=>a[0].localeCompare(b[0]))};
}
async function readDates29(file){
 if(!file||!file.name.toLowerCase().endsWith('.xlsx')||file.size>1048576)throw Error('Choose an .xlsx file up to 1 MB.');
 if(!window.XLSX)await loadScript('./xlsx.full.min.js');
 const book=await workbook2943(file,true);
 if(book.SheetNames.length!==1)throw Error('Use one worksheet only.');
 const sheet=book.Sheets[book.SheetNames[0]],ref=sheet['!fullref']||sheet['!ref'];
 if(!ref)throw Error('Empty worksheet.');
 const range=XLSX.utils.decode_range(ref);
 if(range.s.r||range.s.c||range.e.c!==2||range.e.r>1000||sheet['!merges']?.length||Object.values(sheet).some(c=>c?.f))
  throw Error('Use A1:C1001 only, without formulas or merged cells.');
 return parseDates29(XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:'',blankrows:true}),!!book.Workbook?.WBProps?.date1904);
}
function manage291(box,valid){
 const importPanel=box.firstElementChild;
 const section=document.createElement('section');section.className='card dates291';
 box.prepend(section);
 section.innerHTML='<h2>Manage Important Dates</h2><label for="year291">Year</label><select id="year291"></select><div id="draft291"></div>';
 const year=byId('year291'),draft=byId('draft291');
 const now=Number(malaysiaToday().slice(0,4));
 for(let y=2000;y<=2099;y++)year.add(new Option(String(y),String(y),false,y===now));
 let current='',base=[],entries=[],rev=null,busy=false,editing=false;
 const dirty=()=>editing||JSON.stringify(entries)!==JSON.stringify(base);
 const discard=()=>!dirty()||confirm('Discard unsaved calendar changes?');
 byId('adminBack').addEventListener('click',e=>{if(busy||!discard())e.stopImmediatePropagation()},true);
 function lock(value){
  busy=value;year.disabled=value;draft.inert=value;
  importPanel.inert=value||dirty();importPanel.hidden=dirty();
 }
 async function open(){
  current=year.value;editing=false;base=[];entries=[];lock(true);
  draft.textContent='Loading dates…';
  try{
   const ok=await loadDates29(deviceUser());
   if(!valid())return;
   if(!ok){draft.innerHTML='<p>Calendar unavailable.</p>'+button('retry291','Try again');bind('retry291',open);return}
   const data=calendars29[current];base=data?.items||[];rev=data?.rev??null;entries=base.slice();list();
  }finally{lock(false)}
 }
 year.onchange=()=>{if(!discard()){year.value=current;return}open()};
 function list(){
  editing=false;lock(false);
  draft.innerHTML='<p class="note">'+entries.length+' dates · '+current+'</p>'+button('add291','+ Add Important Date','list-button')+
   '<div id="editor291"></div><div id="rows291"></div><div id="actions291"></div>';
  bind('add291',()=>form(-1));
  entries.forEach((r,i)=>{
   const b=document.createElement('button');b.className='list-button';
   if(!base.includes(r))b.classList.add('marked291');
   b.innerHTML='<small>'+esc(r[0].split('-').reverse().join('/'))+' · '+esc(r[2])+'</small><br>'+esc(r[1])+' ›';
   b.onclick=()=>form(i);byId('rows291').append(b);
  });
  if(dirty()){
   byId('actions291').innerHTML='<p class="marked291">Unsaved changes · '+base.filter(r=>!entries.includes(r)).length+' previous entries changed or removed</p>'+button('save291','Save Changes','primary')+button('reset291','Discard changes','plain');
   bind('reset291',()=>{if(discard()){entries=base.slice();list()}});
   bind('save291',save);
  }
 }
 function form(i){
  editing=true;lock(false);
  const [d,n,c]=entries[i]||['','','Public Holiday'],p=byId('editor291');
  for(const id of ['add291','actions291','rows291'])byId(id).hidden=true;
  p.innerHTML='<label for="d291">Date</label><input type="date" id="d291" min="'+current+'-01-01" max="'+current+'-12-31"><label for="n291">Holiday Name</label><input maxlength="100" id="n291"><label for="c291">Category</label><select id="c291">'+categories29.map(c=>'<option>'+esc(c)+'</option>').join('')+'</select><p role="alert" id="err291"></p>'+button('apply291','Apply to draft','primary')+button('cancel291','Cancel','plain')+(i>=0?button('del291','Delete date','danger291'):'');
  byId('d291').value=d;byId('n291').value=n;byId('c291').value=c;
  p.scrollIntoView({block:'nearest'});
  bind('cancel291',list);
  bind('del291',()=>{
   if(entries.length===1){byId('err291').textContent='Keep at least one date. Edit it or add another date first.';return}
   if(confirm('Remove '+n+' · '+d+' from the draft?')){entries.splice(i,1);list()}
  });
  bind('apply291',()=>{
   const row=['d291','n291','c291'].map(id=>byId(id).value.trim());
   const fail=t=>byId('err291').textContent=t;
   if(!row[0].startsWith(current+'-')||!row[1])return fail('Choose a date in '+current+' and enter a name.');
   if(i<0&&entries.length>=800)return fail('Maximum 800 dates.');
   if(entries.some((r,k)=>k!==i&&r[0]===row[0]&&r[1].toLowerCase()===row[1].toLowerCase()))return fail('Already listed for this date.');
   entries[i<0?entries.length:i]=base.find(r=>JSON.stringify(r)===JSON.stringify(row))||row;
   entries.sort((a,b)=>a[0].localeCompare(b[0]));list();
   byId('actions291').scrollIntoView({block:'nearest'});
  });
 }
 async function save(){
  if(!valid()||busy||editing||!dirty())return;
  const items=parseDates29([['Date','Holiday Name','Category'],...entries]).items;
  if(items.length!==entries.length||!confirm('Publish '+items.length+' dates for '+current+' to all teams?'))return;
  lock(true);
  try{
   const next=await result(db.rpc('publish_dates29',{target_year:Number(current),expected:rev,entries:items}));
   if(!valid())return;
   rev=next;base=items;entries=items.slice();
   useDates29({...calendars29,[current]:{rev,items}},deviceUser());
   byId('preview29').replaceChildren();list();lock(true);
   notify('Important Dates saved');
   try{await refreshing;if(valid())await refresh()}catch{notify('Saved. Refresh roster to sync.')}
  }catch(e){
   if(valid())byId('actions291').insertAdjacentHTML('afterbegin','<p role="alert">Save not confirmed. Reopen Important Dates to check the latest version before retrying.</p>');
  }finally{lock(false)}
 }
 open();return open;
}

function datesAdmin29(box){
 const gen=security.generation,uid=state.session.user.id;
 const valid=()=>box.isConnected&&state.admin&&admin()&&adminOnline()&&!security.locked&&security.generation===gen&&Date.now()<security.until&&deviceUser()===uid;
 box.innerHTML='<section class="card"><h2>Import Calendar</h2><p>One Excel file per year. Publishing replaces that year for all teams. Only Management schedules change.</p><small>Date · Holiday Name · Category<br>'+categories29.join(' / ')+'</small><input id="calendarFile29" type="file" accept=".xlsx">'+button('read29','Read File','primary')+'<div id="preview29"></div></section>';
 const file=byId('calendarFile29'),read=byId('read29'),out=byId('preview29');
 const reload291=manage291(box,valid);eventAdmin294(box,valid);
 file.onchange=()=>out.replaceChildren();
 bind('read29',async()=>{
  if(!valid())return;
  file.disabled=read.disabled=true;out.replaceChildren();
  try{
   const {year,items,duplicates}=await readDates29(file.files[0]);
   if(!valid())return;
   if(!await loadDates29(uid))throw Error('Calendar unavailable. Check connection and V2.9 SQL.');
   if(!valid())return;
   const before=calendars29[year],old=before?.items||[],expected=before?.rev||null;
   const key=r=>r[0]+r[1].toLowerCase(),prev=new Map(old.map(r=>[key(r),JSON.stringify(r)])),keys=new Set(items.map(key));
   const removed=old.filter(r=>!keys.has(key(r))),added=items.filter(r=>!prev.has(key(r))),changed=items.filter(r=>prev.has(key(r))&&prev.get(key(r))!==JSON.stringify(r));
   const line=r=>'<p>'+esc(r[0])+' · '+esc(r[1])+'<br><small>'+esc(r[2])+'</small></p>';
   out.innerHTML='<h2>Preview · '+year+'</h2><p>'+items.length+' holidays · '+added.length+' new · '+changed.length+' updated · '+removed.length+' removed · '+duplicates+' duplicates skipped</p>'+
   (removed.length?'<h3>Will be removed</h3>'+removed.map(line).join(''):'')+'<details><summary>Review all dates</summary>'+items.map(line).join('')+'</details>'+button('publish29','Publish '+year,'primary');
   const publish=byId('publish29');
   publish.disabled=!removed.length&&!added.length&&!changed.length;
   bind('publish29',async()=>{
    if(!valid()||publish.disabled||!confirm('Replace '+year+' with '+items.length+' holidays? '+removed.length+' will be removed.'))return;
    publish.disabled=file.disabled=read.disabled=true;box.firstElementChild.inert=true;
    try{
     const rev=await result(db.rpc('publish_dates29',{target_year:Number(year),expected,entries:items}));
     if(!valid())return;
     useDates29({...calendars29,[year]:{rev,items}},uid);
     out.textContent='Published '+year+'.';file.value='';byId('year291').value=year;await reload291();
     if(await refresh()&&valid())notify('Important Dates published');
    }finally{box.firstElementChild.inert=false;read.disabled=file.disabled=false}
   });
  }finally{read.disabled=file.disabled=false}
 });
}

window.addEventListener('sd-ready-theme',applyTheme281,{once:true});
start();


function hasDoc(v){return !!v.original_path&&/\.(pdf|jpeg|jpg|png)$/i.test(v.original_path)}

function setupDocZoom(box){
 box.innerHTML='<div class="docTools"><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Fit original to width">100%</button><button type="button" aria-label="Zoom in">+</button></div><div class="docPane" tabindex="0" role="region" aria-label="Original roster"><div class="docSheet"></div></div>';
 const pane=box.querySelector('.docPane'),sheet=pane.firstChild;
 const [minus,reset,plus]=box.querySelectorAll('button');
 let scale=1,pinch=null;
 function zoom(next,x=pane.clientWidth/2,y=pane.clientHeight/2){
  next=Math.max(1,Math.min(6,next));
  const ratio=next/scale,left=(pane.scrollLeft+x)*ratio-x,top=(pane.scrollTop+y)*ratio-y;
  sheet.style.width=next*100+'%';
  pane.scrollLeft=next===1?0:left;pane.scrollTop=next===1?0:top;
  scale=next;reset.textContent=Math.round(next*100)+'%';
  minus.disabled=next===1;plus.disabled=next===6;
 }
 minus.onclick=()=>zoom(scale/1.5);plus.onclick=()=>zoom(scale*1.5);reset.onclick=()=>zoom(1);
 zoom(1);
 const span=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 pane.addEventListener('touchstart',e=>{
  if(e.touches.length===2){e.preventDefault();pinch={start:Math.max(1,span(...e.touches)),scale}}
 },{passive:false});
 pane.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;
  e.preventDefault();
  const [a,b]=e.touches,r=pane.getBoundingClientRect();
  zoom(pinch.scale*span(a,b)/pinch.start,...point282((a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,r));
 },{passive:false});
 pane.ontouchend=pane.ontouchcancel=()=>{pinch=null};
 pane.addEventListener('wheel',e=>{
  if(!e.ctrlKey&&!e.metaKey)return;
  e.preventDefault();const r=pane.getBoundingClientRect();
  zoom(scale*Math.exp(-e.deltaY/300),...point282(e.clientX,e.clientY,r));
 },{passive:false});
 return sheet;
}
for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>e.preventDefault(),{passive:false});
document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
document.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)e.preventDefault()},{passive:false});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['+','=','-','0'].includes(e.key))e.preventDefault()});

async function showRoster(v,file){
 if(document.querySelector('.photoView'))return;
 const dialog=document.createElement('dialog');
 dialog.className='photoView';
 dialog.setAttribute('aria-label','Original roster');
 dialog.innerHTML='<header><span></span><button type="button" autofocus>Close</button></header><div class="stage" aria-live="polite">Loading original…</div>';
 const stage=dialog.querySelector('.stage');
 dialog.querySelector('span').textContent=label294(v.team)+' · '+new Date(v.month+'T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
 if(v.edited29)dialog.querySelector('span').append(document.createElement('br'), 'Schedule updated. Original document may differ.');
 const y=scrollRoot282().scrollTop;
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>{dialog.remove();scrollRoot282().scrollTo(0,y)};
 document.body.append(dialog);
 dialog.showModal();
 try{
 if(file)await paintRoster(stage,file,file.name);else await drawOriginal(stage,v);
 }catch{
 stage.textContent='Unable to load the original roster. ';
 const retry=document.createElement('button');retry.textContent='Try again';
 retry.onclick=()=>{dialog.addEventListener('close',()=>showRoster(v,file),{once:true});dialog.close()};
 stage.append(retry);
 }
}
async function paintRoster(box,data,path){
 await checkFile(data,path);
 const sheet=setupDocZoom(box);
 if(/\.pdf$/i.test(path)){
 const lib=await import('./pdf.min.mjs');
 lib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs';
 const pdf=await lib.getDocument({data:await data.arrayBuffer(),isEvalSupported:false,enableXfa:false,maxImageSize:32000000}).promise;
 try{if(pdf.numPages>30)throw Error("Select a PDF of up to 30 pages.");for(let i=1;i<=pdf.numPages&&box.isConnected;i++){
 const page=await pdf.getPage(i),base=page.getViewport({scale:1}),viewport=page.getViewport({scale:2200/Math.max(base.width,base.height)});
 const c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height;c.style.width='100%';c.setAttribute('aria-label','Original page '+i);sheet.append(c);
 await page.render({canvasContext:c.getContext('2d'),viewport}).promise;
 }}finally{await pdf.destroy()}
 }else{
 const img=new Image();img.alt='Original roster';img.style.width='100%';sheet.append(img);
 const url=URL.createObjectURL(data);try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
 }
}
// Keep form editing, paste, sharing and roster zoom independent of text selection.
function guardDisplayCopy281(event){
 const target=event.target;
 if(target?.isContentEditable||target?.matches?.('input,textarea,select,option'))return;
 event.preventDefault();
}
for(const type of ['selectstart','copy'])document.addEventListener(type,guardDisplayCopy281,true);
