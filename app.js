'use strict';
const app = document.getElementById('app');
const cfg = window.SHIFTDEZ_CONFIG;
const db = window.supabase?.createClient(cfg.url,cfg.key);
const teams = ['Reporters','Editors','Business','Putrajaya','Didik','Trainees','Other'];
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
const state = {session:null,role:null,versions:[],profile:null,tab:'Home',date:dateKey(new Date()),team:'Reporters',query:'',admin:false,importRows:[],importFile:null,importMonth:dateKey(new Date()).slice(0,7),importTeam:'Reporters'};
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
function latest(month,team){return state.versions.find(v=>v.month===month&&v.team===team)}
function allPeople(){const unique=new Map();state.versions.forEach(v=>v.rows.forEach(r=>unique.set(v.team+'|'+r.name,{name:r.name,team:v.team})));return [...unique.values()].sort((a,b)=>a.name.localeCompare(b.name))}
function duty(profile,date){if(!profile)return status();const v=latest(monthKey(date),profile.team);const row=v?.rows.find(r=>r.name===profile.name);return status(row?.days?.[Number(date.slice(-2))-1])}
function badge(s){return '<span class="badge '+s.type+'">'+esc(s.label)+'</span>'}
function shell(title,inner){return '<main><header class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong><span class="spacer"></span><small>'+esc(state.profile?.name||'')+'</small></header>'+title+inner+'</main><nav class="nav">'+['Home','Roster','Team','Settings'].map((n,i)=>'<button data-tab="'+n+'" class="'+(state.tab===n?'active':'')+'"><span>'+['⌂','▦','◎','⚙'][i]+'</span>'+n+'</button>').join('')+'</nav>'}
function loginView(){
 app.innerHTML='<main class="login"><div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div><h1>Welcome</h1><p class="muted">Your shift, one tap away.</p><div class="card"><form id="login"><label for="email">Email</label><input id="email" type="email" required autocomplete="email"><label for="password">Password</label><input id="password" type="password" required autocomplete="current-password"><br><br><button class="primary">Sign in</button></form><p class="note" style="margin-top:16px">Contact your ShiftDez administrator for access.</p></div><p class="footer">Developed by MZZAD</p></main>';
 byId('login').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;try{const {error}=await db.auth.signInWithPassword({email:byId('email').value,password:byId('password').value});if(error)throw error;await initialize()}catch(error){report(error)}finally{btn.disabled=false}};
}
async function initialize(){
 if(!db){app.innerHTML='<main><h1>ShiftDez</h1><p>Unable to load the connection library. Check your internet connection and refresh.</p></main>';return}
 const {data}=await db.auth.getSession();state.session=data.session;
 if(!state.session){loginView();return}
 const {data:member,error}=await db.from('members').select('role').eq('user_id',state.session.user.id).maybeSingle();
 if(error){app.innerHTML='<main><h1>Setup required</h1><p>'+esc(error.message)+'</p>'+button('signout','Sign out')+'</main>';bind('signout',logout);return}
 if(!member){app.innerHTML='<main><h1>Access pending</h1><p>Your account is awaiting approval by the ShiftDez owner.</p>'+button('signout','Sign out')+'</main>';bind('signout',logout);return}
 state.role=member.role;await refresh();
 try{state.profile=JSON.parse(localStorage.getItem('shiftly.profile.'+state.session.user.id)||'null')}catch{state.profile=null}
 if(!state.profile&&allPeople().length){profileView();return}
 render();
}
async function refresh(){
 const {data,error}=await db.from('rosters').select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(1000);
 if(error)throw error;state.versions=data||[];
}
async function logout(){await db.auth.signOut();state.session=null;state.role=null;state.versions=[];state.profile=null;state.admin=false;state.tab='Home';loginView()}
function profileView(){
 const people=allPeople().filter(p=>p.team===state.team&&p.name.toLowerCase().includes(state.query.toLowerCase()));
 app.innerHTML='<main><div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div><h1>Choose your profile</h1><p class="muted">Select your name to view your roster.</p><select id="chooseTeam">'+teams.map(t=>'<option '+(t===state.team?'selected':'')+'>'+t+'</option>').join('')+'</select><label for="chooseQuery">Search name</label><input id="chooseQuery" value="'+esc(state.query)+'" placeholder="Search name"><div id="people">'+people.map(p=>'<button class="list-button" data-profile="'+esc(p.name)+'">'+esc(p.name)+'</button>').join('')+'</div>'+button('skip','Back')+'<p class="footer">Developed by MZZAD</p></main>';
 byId('chooseTeam').onchange=e=>{state.team=e.target.value;profileView()};
 byId('chooseQuery').oninput=e=>{state.query=e.target.value;const needle=state.query.toLowerCase();document.querySelectorAll('[data-profile]').forEach(b=>b.hidden=!b.dataset.profile.toLowerCase().includes(needle));const container=byId('people');if(!container.children.length){container.innerHTML=allPeople().filter(p=>p.team===state.team).map(p=>'<button class="list-button" data-profile="'+esc(p.name)+'" '+(!p.name.toLowerCase().includes(needle)?'hidden':'')+'>'+esc(p.name)+'</button>').join('')}};
 byId('people').onclick=e=>{const name=e.target.closest('[data-profile]')?.dataset.profile;if(!name)return;state.profile={name,team:state.team};localStorage.setItem('shiftly.profile.'+state.session.user.id,JSON.stringify(state.profile));state.query='';state.tab='Home';render()};
 bind('skip',render);
}
function home(){
 const today=dateKey(new Date()),s=duty(state.profile,today),tomorrow=duty(state.profile,shiftDate(today,1));let next='—';
 for(let i=1;i<=62;i++){const date=shiftDate(today,i);if(duty(state.profile,date).type==='off'){next=fmt(date,{day:'numeric',month:'short'});break}}
 return '<p class="muted">'+fmt(today)+'</p><h1>'+ (state.profile?'Hello, '+esc(state.profile.name)+'.':'Welcome to ShiftDez.')+'</h1><div class="card hero"><small>Today</small><strong>'+esc(s.label.toUpperCase())+'</strong><p>'+esc(s.detail)+'</p></div><div class="stats"><div class="card"><small>Tomorrow</small><strong>'+esc(tomorrow.label)+'</strong></div><div class="card"><small>Next off day</small><strong>'+esc(next)+'</strong></div></div>'+(!state.profile?button('choose','Choose your profile','primary'):'')+'<h2 style="margin-top:24px">Today’s team</h2><div class="card"><div class="row">Reporters '+button('reporters','View ›')+'</div><div class="row">Editors '+button('editors','View ›')+'</div></div>';
}
function roster(){
 const month=monthKey(state.date),offset=(parseDate(month).getDay()+6)%7;
 let cells=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<div class="weekday">'+d+'</div>').join('')+'<span></span>'.repeat(offset);
 for(let n=1;n<=daysIn(month);n++){const day=dayDate(month,n),s=duty(state.profile,day);cells+='<button class="day '+(day===state.date?'selected':'')+'" data-date="'+day+'" aria-label="'+esc(fmt(day)+' '+s.label)+'">'+n+'<span class="dot '+s.type+'"></span></button>'}
 const s=duty(state.profile,state.date);
 return '<h1>My Roster</h1><div class="card"><div class="controls">'+button('prevMonth','‹')+'<strong>'+fmt(month,{month:'long',year:'numeric'})+'</strong>'+button('nextMonth','›')+'</div><div class="calendar">'+cells+'</div></div><div class="card"><small>'+fmt(state.date)+'</small><div class="row"><strong>'+esc(s.detail)+'</strong>'+badge(s)+'</div></div><p class="note">● Green: duty &nbsp; ● Amber: assignment &nbsp; ● Grey: off / no roster &nbsp; ● Purple: leave</p>';
}
function teamView(){
 const v=latest(monthKey(state.date),state.team);const rows=v?.rows||[];
 return '<h1>Who’s On Duty</h1><div class="controls">'+button('prevDay','‹')+'<input type="date" id="teamDate" value="'+state.date+'">'+button('nextDay','›')+'</div><select id="teamSelect">'+teams.map(t=>'<option '+(t===state.team?'selected':'')+'>'+t+'</option>').join('')+'</select><label for="teamSearch">Search name</label><input id="teamSearch" value="'+esc(state.query)+'" placeholder="Search name"><div class="card" id="teamRows">'+(rows.length?rows.map(r=>{const s=status(r.days[Number(state.date.slice(-2))-1]);return '<div class="row" data-person="'+esc(r.name.toLowerCase())+'" '+(!r.name.toLowerCase().includes(state.query.toLowerCase())?'hidden':'')+'><div><strong>'+esc(r.name)+'</strong><br><small>'+esc(s.detail)+'</small></div>'+badge(s)+'</div>'}).join(''):'<p class="muted">No roster published for this team and month.</p>')+'</div>';
}
function settings(){
 const v=state.versions.slice().sort((a,b)=>b.created_at.localeCompare(a.created_at));return '<h1>Settings</h1><div class="card"><div class="row"><div><strong>My profile</strong><br><small>'+esc(state.profile?.name||'Not selected')+'</small></div>'+button('choose','Change')+'</div><div class="row">Appearance '+button('appearance',document.body.classList.contains('light')?'Dark':'Light')+'</div><div class="row">Share app '+button('share','Share')+'</div><div class="row">Refresh roster '+button('refresh','Refresh')+'</div></div><h2>Roster archive</h2><div class="card">'+(v.length?v.map(r=>'<div class="row"><div><strong>'+esc(r.team)+' · '+fmt(r.month,{month:'short',year:'numeric'})+'</strong><br><small>'+esc(new Date(r.created_at).toLocaleString('en-MY'))+'</small></div>'+(r.original_path?'<button data-original="'+esc(r.id)+'">Original</button>':'')+'</div>').join(''):'<p class="muted">No published rosters yet.</p>')+'</div>'+(['admin','super_admin'].includes(state.role)?'<div class="card"><div class="row">Admin Access '+button('admin','Manage')+'</div></div>':'')+button('signout','Sign out')+'<p class="footer">ShiftDez V1.0<br>Your shift, one tap away.<br>Developed by MZZAD</p>';
}
function render(){
 if(state.admin){adminView();return}
 const views={Home:home,Roster:roster,Team:teamView,Settings:settings};app.innerHTML=shell('',views[state.tab]());document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;state.query='';render()});
 bind('choose',()=>{state.query='';profileView()});bind('reporters',()=>{state.team='Reporters';state.tab='Team';state.date=dateKey(new Date());render()});bind('editors',()=>{state.team='Editors';state.tab='Team';state.date=dateKey(new Date());render()});
 bind('prevMonth',()=>{state.date=shiftMonth(state.date,-1);render()});bind('nextMonth',()=>{state.date=shiftMonth(state.date,1);render()});bind('prevDay',()=>{state.date=shiftDate(state.date,-1);render()});bind('nextDay',()=>{state.date=shiftDate(state.date,1);render()});
 document.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{state.date=b.dataset.date;render()});
 if(byId('teamDate'))byId('teamDate').onchange=e=>{if(e.target.value){state.date=e.target.value;render()}};
 if(byId('teamSelect'))byId('teamSelect').onchange=e=>{state.team=e.target.value;render()};
 if(byId('teamSearch'))byId('teamSearch').oninput=e=>{state.query=e.target.value;document.querySelectorAll('[data-person]').forEach(r=>r.hidden=!r.dataset.person.includes(state.query.toLowerCase()))};
 bind('appearance',()=>{document.body.classList.toggle('light');localStorage.setItem('shiftly.theme',document.body.classList.contains('light')?'light':'dark');render()});
 bind('share',async()=>{if(navigator.share)await navigator.share({title:'ShiftDez',url:location.href});else{await navigator.clipboard.writeText(location.href);notify('Link copied')}});
 bind('refresh',async()=>{await refresh();render();notify('Roster refreshed')});
 bind('admin',()=>{state.admin=true;render()});bind('signout',logout);
 document.querySelectorAll('[data-original]').forEach(b=>b.onclick=async()=>{try{const version=state.versions.find(v=>v.id===b.dataset.original);const result=await db.storage.from('shiftly-originals').createSignedUrl(version.original_path,120);if(result.error)throw result.error;location.assign(result.data.signedUrl)}catch(error){report(error)}});
}
function loadScript(url){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.onload=resolve;script.onerror=()=>reject(new Error('Could not load import engine. Check internet connection.'));document.head.append(script)})}
function matrixRows(matrix,count){
 let best=null;
 for(let i=0;i<matrix.length;i++){let pos=-1;for(let j=0;j<matrix[i].length;j++){if(String(matrix[i][j]).trim()==='1'&&String(matrix[i][j+1]).trim()==='2'&&String(matrix[i][j+2]).trim()==='3'){pos=j;break}}if(pos>=0){best={i,pos};break}}
 if(!best)throw new Error('Could not identify the numbered day header. Add rows manually or use a spreadsheet with days 1, 2, 3… in adjacent columns.');
 const rows=[];
 for(const raw of matrix.slice(best.i+1)){
   const namePart=raw.slice(0,best.pos).map(x=>String(x??'').trim()).filter(x=>x&&!/^\d+$/.test(x));
   const name=namePart.join(' ');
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
 const centers=Array.from({length:count},(_,i)=>{const w=header.words.find(w=>w.text.trim()===String(i+1));return w?w.x+w.w/2:null});
 const first=centers[0],step=(centers[count-1]-first)/(count-1);
 if(!(step>0))throw new Error('Day column positions could not be resolved.');
 const out=[];
 for(const line of lines.filter(l=>l.y>header.y)){
   const left=line.words.filter(w=>w.x+w.w/2<first-step*.55).sort((a,b)=>a.x-b.x);
   const name=left.map(w=>w.text).join(' ').replace(/^\s*\d+\s*/,'').trim();
   if(!name||/TOTAL ON DUTY|PREPARED BY|APPROVED BY|^NO$|^AC\s*:|^A\s*:|^DBU\s*:|^BUF\s*:|^R1\s*\/|^BD\s*:|^NL\s*:|^M\s*:|^PH\s*:/i.test(name))continue;
   if(/^(PUTRAJAYA|BUSINESS|DIDIK|TRAINEE|PAID)$/i.test(name))continue;
   const cells=Array(count).fill('');
   for(const w of line.words){const p=w.x+w.w/2;const n=Math.round((p-first)/step);if(n>=0&&n<count&&Math.abs(p-(first+n*step))<=step*.56)cells[n]=(cells[n]+' '+w.text).trim()}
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
   for(const name of book.SheetNames){try{return matrixRows(XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw:false}),count)}catch(error){lastError=error}}
   throw lastError;
 }
 let image=file;
 if(name.endsWith('.pdf')){
   const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
   pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
   const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;const page=await pdf.getPage(1);const viewport=page.getViewport({scale:1});const data=await page.getTextContent();
   const words=data.items.flatMap(item=>{if(!item.str?.trim())return [];const t=item.transform;const size=Math.max(1,item.height||Math.abs(t[3]));const parts=item.str.trim().split(/\s+/);if(parts.length===1)return [{text:parts[0],x:t[4],y:viewport.height-t[5],w:item.width,h:size}];return [{text:item.str.trim(),x:t[4],y:viewport.height-t[5],w:item.width,h:size}]});
   if(words.length>15){try{return positionedRows(words,count)}catch{}}
   const canvas=document.createElement('canvas'),scale=3,view=page.getViewport({scale});canvas.width=view.width;canvas.height=view.height;await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;image=canvas;
 }
 if(!window.Tesseract)await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
 const worker=await Tesseract.createWorker('eng',1);
 try{const {data}=await worker.recognize(image);const words=(data.words||[]).map(w=>({text:w.text,x:w.bbox.x0,y:(w.bbox.y0+w.bbox.y1)/2,w:w.bbox.x1-w.bbox.x0,h:w.bbox.y1-w.bbox.y0}));return positionedRows(words,count)}finally{await worker.terminate()}
}
function adminView(){
 const count=daysIn(state.importMonth+'-01');
 let grid='<div class="scroll"><table class="grid"><thead><tr><th>Name</th>'+Array.from({length:count},(_,i)=>'<th>'+ (i+1)+'</th>').join('')+'<th>Remove</th></tr></thead><tbody>'+state.importRows.map((r,i)=>'<tr><td><input data-row="'+i+'" data-field="name" value="'+esc(r.name)+'"></td>'+Array.from({length:count},(_,j)=>'<td><input data-row="'+i+'" data-field="'+j+'" value="'+esc(r.days[j]??'')+'"></td>').join('')+'<td><button data-remove="'+i+'">×</button></td></tr>').join('')+'</tbody></table></div>';
 app.innerHTML='<main><div class="controls">'+button('back','‹ Back')+'<small>'+esc(state.role)+'</small></div><h1>Admin Access</h1><div class="card"><h2>Import roster</h2><label>Month</label><input id="month" type="month" value="'+state.importMonth+'"><label>Team</label><select id="importTeam">'+teams.map(t=>'<option '+(t===state.importTeam?'selected':'')+'>'+t+'</option>').join('')+'</select><label>Original file (PDF, Excel, JPEG, PNG)</label><input id="file" type="file" accept=".pdf,.xlsx,.xls,.csv,.jpeg,.jpg,.png"><p class="note" id="sourceName">'+esc(state.importFile?.name||'')+'</p><div class="controls">'+button('import','Read file')+button('existing','Load current')+'</div><p class="note">Review every cell against the official schedule. Blank cells mean regular duty. Merged ranges, multiple units, and recognition errors require manual correction. PDF import reads the first page.</p>'+grid+'<div class="controls">'+button('add','+ Add row')+button('previewSource','Open source')+'</div><label><input type="checkbox" id="verified" style="width:auto" '+(confirmDraft?'checked':'')+'> I have checked all names, dates, codes and merged assignments against the original.</label>'+button('publish','Publish Roster','primary')+'</div>'+ (state.role==='super_admin'?'<div class="card"><h2>Manage access</h2><p class="note">Create the account in Supabase Authentication first. Enter its email below to assign access.</p><label>Email</label><input id="memberEmail" type="email"><label>Role</label><select id="memberRole"><option value="user">User</option><option value="admin">Admin</option><option value="remove">Remove access</option></select><br><br>'+button('grant','Save access','primary')+'</div>':'')+'<p class="footer">Developed by MZZAD</p></main>';
 bind('back',()=>{state.admin=false;render()});
 byId('month').onchange=e=>{if(e.target.value){state.importMonth=e.target.value;confirmDraft=false;adminView()}};
 byId('importTeam').onchange=e=>{state.importTeam=e.target.value;confirmDraft=false;adminView()};
 byId('file').onchange=e=>{state.importFile=e.target.files[0]||null;byId('sourceName').textContent=state.importFile?.name||'';confirmDraft=false;byId('verified').checked=false};
 document.querySelectorAll('[data-field]').forEach(input=>input.oninput=()=>{let r=state.importRows[Number(input.dataset.row)],field=input.dataset.field;if(field==='name')r.name=input.value;else r.days[Number(field)]=input.value;confirmDraft=false;byId('verified').checked=false});
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{state.importRows.splice(Number(b.dataset.remove),1);confirmDraft=false;adminView()});
 byId('verified').onchange=e=>{confirmDraft=e.target.checked};
 bind('add',()=>{state.importRows.push({name:'',days:Array(count).fill('')});confirmDraft=false;adminView()});
 bind('existing',()=>{const v=latest(state.importMonth+'-01',state.importTeam);if(!v)throw new Error('No current roster');state.importRows=JSON.parse(JSON.stringify(v.rows));state.importFile=null;confirmDraft=false;adminView()});
 bind('previewSource',()=>{if(!state.importFile)throw new Error('Choose an original file first');const url=URL.createObjectURL(state.importFile);window.open(url,'_blank');setTimeout(()=>URL.revokeObjectURL(url),60000)});
 bind('import',async()=>{if(!state.importFile)throw new Error('Choose a file first');const b=byId('import');b.disabled=true;b.textContent='Reading…';try{state.importRows=await extract(state.importFile,state.importMonth);confirmDraft=false;notify('Draft created. Review every cell.');adminView()}finally{b.disabled=false;b.textContent='Read file'}});
 bind('grant',async()=>{const email=byId('memberEmail').value.trim();if(!email||!email.includes('@'))throw new Error('Enter a valid email');const {error}=await db.rpc('set_shiftly_member',{target_email:email,target_role:byId('memberRole').value});if(error)throw error;notify('Access updated')});
 bind('publish',async()=>{if(!confirmDraft)throw new Error('Review and confirm the draft first');const rows=state.importRows.map(r=>({name:r.name.trim(),days:Array.from({length:count},(_,i)=>String(r.days[i]??'').trim())}));if(!rows.length||rows.some(r=>!r.name)||new Set(rows.map(r=>r.name.toLowerCase())).size!==rows.length)throw new Error('Each row must have a unique staff name');if(!confirm('Publish this roster to your team?'))return;const b=byId('publish');b.disabled=true;let path=null;try{
  if(state.importFile){const file=state.importFile;if(file.size>20*1024*1024)throw new Error('Original file exceeds 20 MB');path=state.session.user.id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const upload=await db.storage.from('shiftly-originals').upload(path,file);if(upload.error){path=null;throw upload.error}}
  const previous=latest(state.importMonth+'-01',state.importTeam);
  const result=await db.from('rosters').insert({month:state.importMonth+'-01',team:state.importTeam,rows,original_path:path||previous?.original_path||null,original_name:state.importFile?.name||previous?.original_name||null});
  if(result.error){if(path)await db.storage.from('shiftly-originals').remove([path]);throw result.error}
  confirmDraft=false;state.importRows=[];state.importFile=null;await refresh();notify('Roster published');adminView();
 }finally{b.disabled=false}});
}
if(localStorage.getItem('shiftly.theme')==='light')document.body.classList.add('light');
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
initialize().catch(error=>{app.innerHTML='<main><h1>Connection unavailable</h1><p>'+esc(error.message)+'</p><button onclick="location.reload()">Try again</button></main>'});
