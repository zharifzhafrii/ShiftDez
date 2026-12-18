'use strict';
const app = document.getElementById('app');
const cfg = window.SHIFTDEZ_CONFIG;
const db = window.supabase?.createClient(cfg.url,cfg.key);
const teams = ['Reporters','TV Editorial','Digital Editorial'];
const codes = {X:'Off Day',AL:'Annual Leave',MC:'Medical Leave',CL:'Compassionate Leave',PH:'Public Holiday',RPH:'Replacement Public Holiday',M:'Evening Shift · 3 PM–12 AM',AC:'TV3 · BP 0930, B130',A:'TV3 · BP 0930 (Friday)',DBU:'TV3 · RP 1730, BU8',BUF:'Buletin Utama · Foreign Segment',R1:'TV9 · 7 PM',R2:'TV9 · 7 PM',BD:'Buletin Didik · 7 PM',NL:'Nightline · 12 AM',P:'Parliament',TR:'Training',HRT:'HR Training',PRN:'Election Coverage',KJH:'Karnival Jom Heboh',MM:'Mentor Mentee',BOD:'Book of the Day',MR:'Mockrun',STB:'Standby Reader',JR:'Jom Ronda',K9:'Khas TV9'};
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
function notify(message){const t=document.getElementById('toast');t.textContent=message;t.style.display='block';clearTimeout(notificationTimer);notificationTimer=setTimeout(()=>t.style.display='none',4500)}
function report(error){notify(error?.message||String(error))}
function byId(id){return document.getElementById(id)}
function button(id,label,cls=''){return '<button id="'+id+'" class="'+cls+'">'+esc(label)+'</button>'}
function bind(id,handler){const node=byId(id);if(node)node.addEventListener('click',async e=>{try{await handler(e)}catch(error){report(error)}})}
function status(code){
 if(code===undefined||code===null)return {label:'No roster',detail:'No published schedule',type:'unknown'};
 const v=String(code).trim().toUpperCase();
 if(!v)return {label:'On Duty',detail:'Regular Duty',type:'duty'};
 if(v==='X')return {label:'Off Day',detail:codes.X,type:'off'};
 if(['AL','MC','CL','PH','RPH'].includes(v))return {label:codes[v],detail:v,type:'leave'};
 return {label:'On Duty',detail:codes[v]||v.split('/').map(c=>codes[c]||c).join(' / '),type:'special'};
}
function badge(s){return '<span class="badge '+s.type+'">'+esc(s.label)+'</span>'}
function shell(title,inner){return '<main><header class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong><span class="spacer"></span><small>'+esc(displayName()||'')+'</small></header>'+title+inner+'</main><nav class="nav">'+['Home','Roster','Team','Settings'].map((n,i)=>'<button data-tab="'+n+'" class="'+(state.tab===n?'active':'')+'"><span>'+['⌂','▦','◎','⚙'][i]+'</span>'+n+'</button>').join('')+'</nav>'}
function loginView(){
 app.innerHTML='<main class="login"><div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div><h1>Welcome</h1><p class="muted">Your shift, one tap away.</p><div class="card"><form id="login"><label for="email">Email</label><input id="email" type="email" required autocomplete="email"><label for="password">Password</label><input id="password" type="password" required autocomplete="current-password"><br><br><button class="primary">Sign in</button></form><p class="note" style="margin-top:16px">Contact your ShiftDez administrator for access.</p></div><p class="footer">Developed by MZZAD</p></main>';
 byId('login').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;try{const {error}=await db.auth.signInWithPassword({email:byId('email').value,password:byId('password').value});if(error)throw error;await initialize()}catch(error){report(error)}finally{btn.disabled=false}};
}

const brand='<div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div>';
const admin=()=>['admin','super_admin'].includes(state.role);
const keyName=name=>String(name||'').trim().replace(/\s+/g,' ').toUpperCase();
const normal=name=>keyName(name).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
const displayName=()=>state.profile?.alias||normal(state.profile?.name);
const profileKey=()=> 'shiftly.profile.'+state.session.user.id;
function validName(name){
 const n=keyName(name);
 return /^[\p{L}][\p{L} .’'@()-]+$/u.test(n) && !codes[n] &&
 !/^(REPORTERS?|EDITORS?|MULTIMEDIA JOURNALIST|BUSINESS|PUTRAJAYA|DIDIK|TRAINEES?|PAID|DIGITAL|OTHER|NO|NAME|NAMES|BOD|TV EDITORIAL|DIGITAL EDITORIAL|CHRISTMAS|PUBLIC HOLIDAY|OFF DAY|ANNUAL LEAVE|MEDICAL LEAVE|DESK MALAM|TRAINING)$|TOTAL ON DUTY|PREPARED BY|APPROVED BY|EXECUTIVE EDITOR|ASSISTANT EDITOR/.test(n);
}
function latest(month,team){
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
function duty(profile,date){
 const roster=profile&&latest(monthKey(date),profile.team);
 const row=roster?.rows.find(r=>keyName(r.name)===keyName(profile.name));
 return status(row?.days?.[Number(date.slice(-2))-1]);
}
async function result(request){
 const {data,error}=await request;
 if(error)throw error;
 return data;
}
function welcome(content){
 app.innerHTML=`<main class="login">${brand}${content}<p class="footer">Developed by MZZAD</p></main>`;
}
function access(){
 welcome(`<h1>Access code</h1><form id="gate"><input class="pin" aria-label="Six-digit code" type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required placeholder="••••••"><button class="primary">Verify code</button></form>${button('loginAdmin','Admin sign in','plain')}`);
 bind('loginAdmin',()=>{
   loginView();
   byId('login').insertAdjacentHTML('afterend',button('backCode','Use access code','plain'));
   bind('backCode',access);
 });
 byId('gate').onsubmit=async event=>{
   event.preventDefault();
   const form=event.target;
   form.querySelector('button').disabled=true;
   try{
     if(!state.session?.user.is_anonymous){
       state.session=(await result(db.auth.signInAnonymously())).session;
     }
     const response=await result(db.rpc('shiftdez_code',{pin:form.querySelector('input').value,rotate:false}));
     if(response!=='ok')throw Error(response);
     await initialize();
   }catch(error){report(error)}
   finally{form.querySelector('button').disabled=false}
 };
}
async function refresh(){
 state.role=await result(db.rpc('shiftly_role'));
 if(!state.role){
   state.versions=[]; state.profile=null; state.admin=false;
   access();
   return false;
 }
 const data=[];
 for(let start=0;;start+=100){
   const page=await result(db.from('rosters').select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+99));
   data.push(...page);
   if(page.length<100)break;
 }
 state.versions=data;
 return true;
}
async function initialize(){
 if(!db)throw Error('Check your connection and reload.');
 state.session=(await result(db.auth.getSession())).session;
 if(!state.session)return access();
 if(!await refresh())return;
 state.profile=JSON.parse(localStorage.getItem(profileKey())||'null');
 if(state.profile&&!teams.includes(state.profile.team))state.profile.team=state.profile.team==='Editors'?'TV Editorial':'Reporters';
 if(!state.profile&&!admin())return profileView();
 render();
}
async function logout(){
 await db.auth.signOut({scope:'local'});
 location.reload();
}
function profileView(){
 welcome('<h1>Choose Your Team</h1>'+teams.map((team,i)=>button('pick'+i,team+'   ›','list-button')).join('')+button('cancel','Back','plain'));
 teams.forEach((team,i)=>bind('pick'+i,()=>chooseName(team)));
 bind('cancel',()=>state.profile||admin()?render():logout());
}
function chooseName(team){
 const names=new Set();
 const months=[...new Set(state.versions.map(v=>v.month))].sort().reverse();
 for(const month of months){
   const roster=latest(month,team);
   if(roster)roster.rows.forEach(row=>names.add(keyName(row.name)));
 }
 const list=[...names].sort();
 welcome(`<h1>Choose Your Name</h1><p>${team}</p><input type="search" id="search" placeholder="Search name"><div class="choices">${list.map((n,i)=>button('person'+i,normal(n),'list-button')).join('')||'No roster yet. Ask your admin to publish it.'}</div>${button('back','Change team','plain')}`);
 bind('back',profileView);
 byId('search').oninput=e=>list.forEach((n,i)=>byId('person'+i).hidden=!n.includes(keyName(e.target.value)));
 list.forEach((name,i)=>bind('person'+i,()=>{
   welcome(`<h1>Confirm Profile</h1><div class="card"><h2>${esc(normal(name))}</h2>${team}</div>${button('change','Change selection','plain')}${button('continue','Continue','primary')}`);
   bind('change',()=>chooseName(team));
   bind('continue',()=>{
     state.profile={name,team};
     state.team=team;
     localStorage.setItem(profileKey(),JSON.stringify(state.profile));
     state.tab='Home';render();
   });
 }));
}
function teamSummary(date){
 let total=0, complete=true;
 const lines=teams.map((team,index)=>{
   const v=latest(monthKey(date),team);
   const people=v?.rows.map(r=>status(r.days[Number(date.slice(-2))-1]));
   const count=people?.filter(s=>s.label==='On Duty').length;
   const ready=people?.length&&!people.some(s=>s.type==='unknown');
   if(ready)total+=count;
   else complete=false;
   return `<button class="list-button" id="show${index}"><span>${team}</span><b>${ready?count:"No roster"} ›</b></button>`;
 });
 return `<div class="card"><h2>On duty · ${fmt(date,{day:'numeric',month:'short'})}</h2>${lines.join('')}<div class="row">Total <strong>${complete?total:'Incomplete'}</strong></div></div>`;
}
function originals(v){
 return v?.sources.filter(r=>r.original_path).map(r=>`<button class="list-button" data-original="${esc(r.id)}">View Original Roster ${v.sources.length>1?'· '+esc(r.team):''} ↗</button>`).join('')||'';
}
function home(){
 const today=malaysiaToday(), tomorrow=shiftDate(today,1);
 const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Kuala_Lumpur'}).format(new Date()));
 const greeting=hour<12?'morning':hour<18?'afternoon':'evening';
 const s=duty(state.profile,today),t=duty(state.profile,tomorrow);
 const short=date=>fmt(date,{day:'numeric',month:'short'});
 let next='—';
 for(let i=1;i<=62;i++){
   const day=shiftDate(today,i);
   const kind=duty(state.profile,day).type;
   if(kind==='unknown')break;
   if(kind==='off'){next=short(day);break}
 }
 return `<p class="muted">${fmt(today)}</p><h1>Good ${greeting}${displayName()?', '+esc(displayName()):''}.</h1>
 ${state.profile?`<section class="hero card"><small>Today</small><strong>${esc(s.label)}</strong>${esc(s.detail)}</section>
 <div class="stats"><div class="card"><small>Tomorrow · ${short(tomorrow)}</small><strong>${esc(t.label==='On Duty'?t.detail:t.label)}</strong></div>
 <div class="card"><small>Next off day</small><strong>${next}</strong></div></div>`:button('choose','Choose your profile','primary')}
 <h2>Today’s Team</h2>${teamSummary(today)}`;
}

function monthGrid(){
 const month=monthKey(state.date),offset=(parseDate(month).getDay()+6)%7;
 let cells=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<div class="weekday">'+d+'</div>').join('')+'<span></span>'.repeat(offset);
 for(let n=1;n<=daysIn(month);n++){const day=dayDate(month,n),s=duty(state.profile,day);cells+='<button class="day '+(day===state.date?'selected':'')+'" data-date="'+day+'" aria-label="'+esc(fmt(day)+' '+s.label)+'">'+n+'<span class="dot '+s.type+'"></span></button>'}
 const s=duty(state.profile,state.date);
 return '<h1>My Roster</h1><div class="card"><div class="controls">'+button('prevMonth','‹')+'<strong>'+fmt(month,{month:'long',year:'numeric'})+'</strong>'+button('nextMonth','›')+'</div><div class="calendar">'+cells+'</div></div><div class="card"><small>'+fmt(state.date)+'</small><div class="row"><strong>'+esc(s.detail)+'</strong>'+badge(s)+'</div></div>';
}

function roster(){
 const v=latest(monthKey(state.date),state.profile?.team);
 return monthGrid()+`<div class="legend"><span>Duty</span><span>Assignment</span><span>Off</span><span>Leave</span><span>No roster</span></div>`+originals(v);
}
function teamView(){
 const v=latest(monthKey(state.date),state.team);
 const people=v?.rows.map(row=>{
   const s=status(row.days[Number(state.date.slice(-2))-1]);
   return `<div class="row" data-person="${esc(normal(row.name).toLowerCase())}" data-duty="${s.label==='On Duty'}"><div><strong>${esc(normal(row.name))}</strong><br><small>${esc(s.detail)}</small></div>${badge(s)}</div>`;
 }).join('');
 return `<h1>Who’s On Duty</h1>
 <div class="controls">${button('prevDay','‹')}<input id="teamDate" type="date" value="${state.date}">${button('nextDay','›')}</div>
 ${teamSummary(state.date)}
 <h2>${state.team}</h2><input type="search" id="teamSearch" placeholder="Search name">
 <label><input type="checkbox" id="only"> On duty only</label>
 <div class="card">${people||'No roster'}</div>${originals(v)}`;
}
function settings(){
 const archive=admin()?state.versions.map(v=>`<details><summary>${esc(v.team)} · ${esc(v.month.slice(0,7))} · ${esc(new Date(v.created_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'}))}</summary>
 <small>Publisher ID · ${esc(v.created_by)}</small>${originals({sources:[v]})}
 <div class="scroll">${v.rows.map(row=>`<p>${esc(normal(row.name))} · ${esc(row.days.map((code,i)=>(i+1)+' '+(code||'Regular')).join(' | '))}</p>`).join('')}</div></details>`).join(''):'';
 return `<h1>Settings</h1><div class="card"><h2>Edit Profile</h2>
 ${state.profile?`<label for="display">Display Name</label><input maxlength="50" id="display" value="${esc(displayName())}">${button('saveName','Save','primary')}`:''}
 ${button('choose','Choose Your Team','list-button')}</div>
 ${button('appearance','Switch appearance','list-button')+button('share','Share app','list-button')+button('refresh','Refresh roster','list-button')}
 ${admin()?button('admin','Admin Access  ›','list-button')+'<h2>Roster Archive</h2>'+archive:''}
 ${button('signout','Sign out','plain')}<p class="footer">ShiftDez V2.0<br>Your shift, one tap away.<br>Developed by MZZAD</p>`;
}
function render(){
 if(state.admin&&admin())return adminView();
 const views={Home:home,Roster:roster,Team:teamView,Settings:settings};
 app.innerHTML=shell('',views[state.tab]());
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
   if(state.tab==='Home')state.date=malaysiaToday();
   state.tab=b.dataset.tab;render();
 });
 bind('choose',profileView);
 bind('saveName',()=>{
   state.profile.alias=byId('display').value.trim();
   localStorage.setItem(profileKey(),JSON.stringify(state.profile));render();notify('Profile saved on this device');
 });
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
 bind('refresh',async()=>{if(await refresh())render()});

 bind('prevMonth',()=>{state.date=shiftMonth(state.date,-1);render()});bind('nextMonth',()=>{state.date=shiftMonth(state.date,1);render()});bind('prevDay',()=>{state.date=shiftDate(state.date,-1);render()});bind('nextDay',()=>{state.date=shiftDate(state.date,1);render()});
 document.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{state.date=b.dataset.date;render()});
 if(byId('teamDate'))byId('teamDate').onchange=e=>{if(e.target.value){state.date=e.target.value;render()}};
 bind('appearance',()=>{document.body.classList.toggle('light');localStorage.setItem('shiftly.theme',document.body.classList.contains('light')?'light':'dark');render()});
 bind('share',async()=>{if(navigator.share)await navigator.share({title:'ShiftDez',url:location.href});else{await navigator.clipboard.writeText(location.href);notify('Link copied')}});
 bind('admin',()=>{state.admin=true;render()});bind('signout',logout);
 document.querySelectorAll('[data-original]').forEach(b=>b.onclick=async()=>{try{const version=state.versions.find(v=>v.id===b.dataset.original);const result=await db.storage.from('shiftly-originals').createSignedUrl(version.original_path,120);if(result.error)throw result.error;location.assign(result.data.signedUrl)}catch(error){report(error)}});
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
 for(const raw of matrix.slice(best.i+1)){
   const namePart=raw.slice(0,best.pos).map(x=>String(x??'').trim()).filter(x=>x&&!/^\d+$/.test(x));
   const name=namePart.join(' ').replace(/^\d+\s*/,"");
   if(/PREPARED BY|APPROVED BY|^\s*[A-Z]{1,5}\s*:/i.test(name))break;
   if(!validName(name))continue;
   if(!name||/TOTAL ON DUTY|PREPARED BY|APPROVED BY|^NO$|^NAME$/i.test(name))continue;
   if(/^(PUTRAJAYA|BUSINESS|DIDIK|TRAINEE|PAID)$/i.test(name))continue;
   rows.push({name,days:Array.from({length:count},(_,j)=>String(raw[best.pos+j]??'').trim())});
 }
 if(!rows.length)throw new Error('No staff rows detected. Add rows manually.');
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
   if(/^(PUTRAJAYA|BUSINESS|DIDIK|TRAINEE|PAID)$/i.test(name))continue;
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
async function extract(file,month){
 const count=daysIn(month+'-01');const name=file.name.toLowerCase();
 if(/\.(xlsx|xls|csv)$/.test(name)){
   if(!window.XLSX)await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
   const book=XLSX.read(await file.arrayBuffer(),{type:'array'});let lastError;
   for(const sheetName of book.SheetNames){
     const sheet=book.Sheets[sheetName];
     for(const merge of sheet['!merges']||[]){
       const {s,e}=merge;
       if(s.r!==e.r || e.c-s.c>31)continue;
       const value=sheet[XLSX.utils.encode_cell(s)];
       if(!value || !s.c || s.r<1)continue;
       for(let c=s.c+1;c<=e.c;c++)sheet[XLSX.utils.encode_cell({r:s.r,c})]=value;
     }
     try{return matrixRows(XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:false}),count)}
     catch(error){lastError=error}
   }
   throw lastError;
 }
 let image=file;
 if(name.endsWith('.pdf')){
   const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
   pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
   const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;const page=await pdf.getPage(1);const viewport=page.getViewport({scale:1});const data=await page.getTextContent();
   const words=data.items.flatMap(item=>{if(!item.str?.trim())return [];const t=item.transform;const size=Math.max(1,item.height||Math.abs(t[3]));const parts=item.str.trim().split(/\s+/);if(parts.length===1)return [{text:parts[0],x:t[4],y:viewport.height-t[5],w:item.width,h:size}];return [{text:item.str.trim(),x:t[4],y:viewport.height-t[5],w:item.width,h:size}]});
   if(words.length>15){try{return positionedRows(words,count)}catch(error){if(!error.message.startsWith('Day header'))throw error}}
   const canvas=document.createElement('canvas'),scale=3,view=page.getViewport({scale});canvas.width=view.width;canvas.height=view.height;await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;image=canvas;
 }
 if(!window.Tesseract)await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
 const worker=await Tesseract.createWorker('eng',1);
 try{const {data}=await worker.recognize(image);const words=(data.words||[]).map(w=>({text:w.text,x:w.bbox.x0,y:(w.bbox.y0+w.bbox.y1)/2,w:w.bbox.x1-w.bbox.x0,h:w.bbox.y1-w.bbox.y0}));return positionedRows(words,count)}finally{await worker.terminate()}
}
function adminView(){
 const count=daysIn(state.importMonth+'-01');
 let grid='<div class="scroll"><table class="grid"><thead><tr><th>Name</th>'+Array.from({length:count},(_,i)=>'<th>'+ (i+1)+'</th>').join('')+'<th>Remove</th></tr></thead><tbody>'+state.importRows.map((r,i)=>'<tr><td><input data-row="'+i+'" data-field="name" value="'+esc(r.name)+'"></td>'+Array.from({length:count},(_,j)=>'<td><input data-row="'+i+'" data-field="'+j+'" value="'+esc(r.days[j]??'')+'"></td>').join('')+'<td><button data-remove="'+i+'">×</button></td></tr>').join('')+'</tbody></table></div>';
 app.innerHTML='<main><div class="controls">'+button('back','‹ Back')+'<small>'+esc(state.role)+'</small></div><h1>Admin Access</h1><div class="card"><h2>Import roster</h2><label>Month</label><input id="month" type="month" value="'+state.importMonth+'"><label>Team</label><select id="importTeam">'+teams.map(t=>'<option '+(t===state.importTeam?'selected':'')+'>'+t+'</option>').join('')+'</select><label>Original file (PDF, Excel, JPEG, PNG)</label><input id="file" type="file" accept=".pdf,.xlsx,.xls,.csv,.jpeg,.jpg,.png"><p class="note" id="sourceName">'+esc(state.importFile?.name||'')+'</p><div class="controls">'+button('import','Read file')+button('existing','Load current')+'</div><p class="note">Remove ? markers after correcting the affected dates. Review every cell against the official schedule. Blank cells mean regular duty. Merged ranges, multiple units, and recognition errors require manual correction. PDF import reads the first page.</p>'+grid+'<div class="controls">'+button('add','+ Add row')+button('previewSource','Open source')+'</div><label><input type="checkbox" id="verified" style="width:auto" '+(confirmDraft?'checked':'')+'> I have checked all names, dates, codes and merged assignments against the original.</label>'+button('publish','Publish Roster','primary')+'</div>'+ (state.role==='super_admin'?'<div class="card"><h2>Manage admins</h2><p class="note">Create the account in Supabase Authentication first. Enter its email below to assign access.</p><label>Email</label><input id="memberEmail" type="email"><label>Role</label><select id="memberRole"><option value="admin">Admin</option><option value="remove">Remove access</option></select><br><br>'+button('grant','Save access','primary')+'</div>':'')+'<p class="footer">Developed by MZZAD</p></main>';
 installOwnerControls();
 bind('back',()=>{state.admin=false;render()});
 byId('month').onchange=e=>{if(e.target.value){if(state.importRows.length&&!confirm('Discard draft and switch month?')){adminView();return}state.importRows=[];state.importFile=null;state.importMonth=e.target.value;confirmDraft=false;adminView()}};
 byId('importTeam').onchange=e=>{if(state.importRows.length&&!confirm('Discard draft and switch team?')){adminView();return}state.importRows=[];state.importFile=null;state.importTeam=e.target.value;confirmDraft=false;adminView()};
 byId('file').onchange=e=>{
   const file=e.target.files[0];
   if(!file)return;
   if(state.importRows.length&&!confirm('Replace current draft?')){adminView();return}
   state.importFile=file;
   state.importRows=[];
   confirmDraft=false;
   adminView();
 };
 document.querySelectorAll('[data-field]').forEach(input=>input.oninput=()=>{let r=state.importRows[Number(input.dataset.row)],field=input.dataset.field;if(field==='name')r.name=input.value;else r.days[Number(field)]=input.value;confirmDraft=false;byId('verified').checked=false});
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{state.importRows.splice(Number(b.dataset.remove),1);confirmDraft=false;adminView()});
 byId('verified').onchange=e=>{confirmDraft=e.target.checked};
 bind('add',()=>{state.importRows.push({name:'',days:Array(count).fill('')});confirmDraft=false;adminView()});
 bind('existing',()=>{const v=latest(state.importMonth+'-01',state.importTeam);if(!v)throw new Error('No current roster');if(v.sources.length>1)throw Error('Upload a combined original for this team first.');state.importRows=JSON.parse(JSON.stringify(v.rows));state.importFile=null;confirmDraft=false;adminView()});
 bind('previewSource',()=>{if(!state.importFile)throw new Error('Choose an original file first');const url=URL.createObjectURL(state.importFile);window.open(url,'_blank');setTimeout(()=>URL.revokeObjectURL(url),60000)});
 bind('import',async()=>{if(!state.importFile)throw new Error('Choose a file first');const b=byId('import');b.disabled=true;b.textContent='Reading…';app.querySelector('main').inert=true;try{state.importRows=await extract(state.importFile,state.importMonth);confirmDraft=false;notify('Draft created. Resolve ? cells and check all dates.');adminView()}finally{app.querySelector('main').inert=false;b.disabled=false;b.textContent='Read file'}});
 bind('grant',async()=>{const email=byId('memberEmail').value.trim();if(!email||!email.includes('@'))throw new Error('Enter a valid email');const {error}=await db.rpc('set_shiftly_member',{target_email:email,target_role:byId('memberRole').value});if(error)throw error;notify('Access updated')});
 bind('publish',async()=>{if(state.importRows.some(row=>row.days.some(code=>String(code).includes("?"))))throw new Error("Resolve all ? cells against the original before publishing.");if(!state.importFile&&!latest(state.importMonth+'-01',state.importTeam)?.original_path)throw Error('Attach the original roster first.');if(!confirmDraft)throw new Error('Review and confirm the draft first');const rows=state.importRows.map(r=>({name:r.name.trim(),days:Array.from({length:count},(_,i)=>String(r.days[i]??'').trim())}));if(!rows.length||rows.some(r=>!validName(r.name))||new Set(rows.map(r=>r.name.toLowerCase())).size!==rows.length)throw new Error('Each row must have a unique staff name');if(!confirm('Publish '+rows.length+' names for '+state.importTeam+' ('+state.importMonth+')?'))return; app.querySelector('main').inert=true;const b=byId('publish');b.disabled=true;let path=null;try{
  if(state.importFile){const file=state.importFile;if(file.size>20*1024*1024)throw new Error('Original file exceeds 20 MB');path=state.session.user.id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const upload=await db.storage.from('shiftly-originals').upload(path,file);if(upload.error){path=null;throw upload.error}}
  const previous=latest(state.importMonth+'-01',state.importTeam);
  const result=await db.from('rosters').insert({month:state.importMonth+'-01',team:state.importTeam,full_team:true,rows,original_path:path||previous?.original_path||null,original_name:state.importFile?.name||previous?.original_name||null});
  if(result.error){if(path)await db.storage.from('shiftly-originals').remove([path]);throw result.error}
  confirmDraft=false;state.importRows=[];state.importFile=null;await refresh();notify('Roster published');adminView();
 }finally{app.querySelector('main').inert=false;b.disabled=false}});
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
 bind('rotate',async()=>{
   const pin=byId('newPin').value;
   if(!/^\d{6}$/.test(pin)||pin!==byId('repeatPin').value)throw Error('Enter the same six digits twice.');
   if(!confirm('All devices using the previous code must verify again. Continue?'))return;
   const message=await result(db.rpc('shiftdez_code',{pin,rotate:true}));
   if(message!=='ok')throw Error(message);
   byId('newPin').value=byId('repeatPin').value='';
   notify('Access code saved');
 });
}
let updating=false;
async function sync(){
 if(updating||state.admin||!state.role||!document.querySelector('nav')||document.hidden)return;
 updating=true;
 try{
   const previous=state.versions[0]?.id;
   const role=state.role;
   if(await refresh()&&!state.admin&&document.querySelector('nav')&&
      (role!==state.role||previous!==state.versions[0]?.id||state.tab==='Home'))render();
 }catch(error){notify('Unable to refresh. Check connection.')}
 finally{updating=false}
}
function start(){
 if(localStorage.getItem('shiftly.theme')==='light')document.body.classList.add('light');
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(report);
 document.addEventListener('visibilitychange',sync);
 setInterval(sync,120000);
 initialize().catch(error=>{
   welcome('<h2>Connection unavailable</h2><p>'+esc(error.message)+'</p>'+button('retry','Try again'));
   bind('retry',()=>location.reload());
 });
}
start();

