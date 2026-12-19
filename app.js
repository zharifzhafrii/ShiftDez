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
function notify(message){const t=document.getElementById('toast');t.textContent=message;t.style.display='block';clearTimeout(notificationTimer);notificationTimer=setTimeout(()=>t.style.display='none',4500)}
function report(error){notify(error?.message||String(error))}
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
 const v=String(code??'').trim().toUpperCase().replace(/^LED +/,'LED');
 if(code==null)return {label:'No roster',detail:'No published schedule',type:'unknown'};
 if(['-','–','—'].includes(v))return {label:'No assignment',detail:'Not scheduled for this team',type:'inactive'};
 if(!v)return {label:'On Duty',detail:'Regular Duty',type:'duty'};
 if(['X','RD'].includes(v))return {label:'Off Day',detail:v==='RD'?'Rest Day':'Off Day',type:'off'};
 if(['AL','MC','CL','PH','RPH'].includes(v))return {label:codes[v],detail:v,type:'leave'};
 if(v==='BOD')return {label:'Off Day',detail:codes.BOD,type:'off'};
 if(team==='Reporters'&&v==='DIGITAL')return {label:'Digital',detail:'Assigned to Digital Editorial',type:'transfer'};
 const dict={TR:'Training',PRN:'Election coverage',KJH:'Karnival Jom Heboh','PRN SW':'PRN SW','PRN SWAK':'PRN SWAK',...teamCodes[team]};
 const parts=Object.hasOwn(dict,v)?[v]:v.split('/').map(x=>x.trim());
 if(parts.some(p=>!Object.hasOwn(dict,p)))return {label:'Check roster',detail:v+' · Verify original',type:'review'};
 return {label:'On Duty',detail:v+' · '+parts.map(p=>dict[p]).join(' / '),type:parts.some(p=>readingCodes[team]?.includes(p))?'special':'duty'};
}
function staffDay(row,team,date){
 const index=Number(date.slice(-2))-1;
 const s=status(row.days[index],team);
 if(s.type!=='transfer')return s;
 const dest=latest(monthKey(date),'Digital Editorial')?.rows.find(r=>keyName(r.name)===keyName(row.name));
 const actual=status(dest?.days[index],'Digital Editorial');
 return {...actual,detail:'Digital Editorial · '+actual.detail,transferred:true};
}
function badge(s){return '<span class="badge '+s.type+'">'+esc(s.label)+'</span>'}
function shell(title,inner){return '<main><header class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong><span class="spacer"></span><small>'+esc(displayName()||'')+'</small></header>'+title+inner+'</main><nav class="nav">'+['Home','Roster','Team','Settings'].map((n,i)=>'<button data-tab="'+n+'" class="'+((state.tab===n||(state.tab==='Archive'&&n==='Settings'))?'active':'')+'"><span>'+['⌂','▦','◎','⚙'][i]+'</span>'+n+'</button>').join('')+'</nav>'}
function loginView(){
 app.innerHTML='<main class="login"><div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div><h1>Welcome</h1><p class="muted">Know your shift. Own your day.</p><div class="card"><form id="login"><label for="email">Email</label><input id="email" type="email" required autocomplete="email"><label for="password">Password</label><input id="password" type="password" required autocomplete="current-password"><br><br><button class="primary">Sign in</button></form><p class="note" style="margin-top:16px">Contact your ShiftDez administrator for access.</p></div><p class="footer">Developed by MZZAD</p></main>';
 byId('login').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;try{const {error}=await db.auth.signInWithPassword({email:byId('email').value,password:byId('password').value});if(error)throw error;await initialize()}catch(error){report(error)}finally{btn.disabled=false}};
}

const brand='<div class="brand"><img src="icon-192.png" alt=""><strong>ShiftDez</strong></div>';
const admin=()=>!offline&&['admin','super_admin'].includes(state.role);
const keyName=name=>String(name||'').trim().replace(/\s+/g,' ').toUpperCase();
const normal=name=>keyName(name).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
const displayName=()=>state.profile?.alias||normal(state.profile?.name);
const profileKey=()=> 'shiftly.profile.'+state.session.user.id;
function validName(name){
 const n=keyName(name);
 return /^[\p{L}][\p{L} .’'@()-]+$/u.test(n) && !codes[n] &&
 !/^(REPORTERS?|EDITORS?|MULTIMEDIA JOURNALIST|DAY|DATE|TOTAL|BIZNES|TRAINEE|BUSINESS|PUTRAJAYA|DIDIK|TRAINEES?|PAID|DIGITAL|OTHER|NO|NAME|NAMES|BOD|TV EDITORIAL|DIGITAL EDITORIAL|CHRISTMAS|PUBLIC HOLIDAY|OFF DAY|ANNUAL LEAVE|MEDICAL LEAVE|DESK MALAM|TRAINING)$|TOTAL ON DUTY|PREPARED BY|APPROVED BY|EXECUTIVE EDITOR|ASSISTANT EDITOR/.test(n);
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
 return row?staffDay(row,profile.team,date):status(null);
}
async function result(request){
 const {data,error}=await request;
 if(error)throw error;
 return data;
}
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
   finally{form.reset();form.querySelector('button').disabled=false}
 };
}
async function refresh(){
 state.role=await result(db.rpc('shiftly_role'));
 if(!state.role){
 clearTimeout(expiryTimer);lastSync=0;savedOffline=false;await shelf.clear().catch(()=>{});
 document.querySelector(".photoView")?.close();
 state.official=null; state.importRows=[];state.importFile=null;confirmDraft=false;   state.versions=[]; state.profile=null; state.admin=false;
   access();
   return false;
 }
 const data=[];
 for(let start=0;;start+=100){
   const page=await result(db.from('rosters').select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+99));
   data.push(...page);
   if(page.length<100)break;
 }
 if(closing||offline)return false;if(!navigator.onLine){await openOffline();return false}
 state.versions=data;
 await cacheLatest();
 return true;
}
async function initialize(){
 if(!navigator.onLine)return openOffline();
 if(!db)throw Error('Check your connection and reload.');
 state.session=(await result(db.auth.getSession())).session;
 if(!state.session){await shelf.clear().catch(()=>{});return access()}
 if(!await refresh())return;
 state.profile=JSON.parse(localStorage.getItem(profileKey())||'null');
 if(state.profile&&!teams.includes(state.profile.team))state.profile.team=state.profile.team==='Editors'?'TV Editorial':'Reporters';
 if(!state.profile&&!admin())return profileView();
 render();
}
async function logout(){
 closing=true;clearTimeout(expiryTimer);
 const id=state.session?.user?.id||deviceUser();
 if(id)localStorage.removeItem('shiftly.profile.'+id);
 document.querySelector('.photoView')?.close();
 state.versions=[];state.profile=null;state.official=null;state.importFile=null;app.replaceChildren();
 const clear=shelf.clear().catch(()=>notify('Clear site data on shared devices.'));
 if(db&&navigator.onLine&&!offline)await Promise.race([db.auth.signOut({scope:'local'}).catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
 localStorage.removeItem(authKey);localStorage.removeItem(authKey+'-code-verifier');
 await clear;location.reload();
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
   if(roster){roster.rows.forEach(row=>names.add(keyName(row.name)));break;}
 }
 const list=[...names];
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
 const seen=new Set(),duplicates=new Set();let complete=true;
 const lines=teams.map((team,index)=>{
 const roster=latest(monthKey(date),team);
 let count=0,review=0;
 if(!roster?.rows.length)complete=false;
 for(const row of roster?.rows||[]){
 const s=staffDay(row,team,date);
 if(['review','unknown'].includes(s.type)){review++;complete=false}
 if(s.label!=='On Duty'||s.transferred)continue;
 count++;const id=keyName(row.name);
 if(seen.has(id))duplicates.add(id);
 seen.add(id);
 }
 return '<button class="list-button" id="show'+index+'"><span>'+team+'</span><b>'+(!roster?.rows.length?'No roster':count+(review?' + '+review+' to check':''))+' ›</b></button>';
 });
 return '<div class="card"><h2>On duty · '+fmt(date,{day:'numeric',month:'short'})+'</h2>'+lines.join('')+'<div class="row">Total On Duty <strong>'+seen.size+'</strong></div>'+(!complete?'<small>Partial count · check missing rosters or codes.</small>':'')+(duplicates.size?'<p>Counted once · '+esc([...duplicates].map(normal).join(', '))+'</p>':'')+'</div>';
}
function originals(v){
 return v?.sources.filter(hasDoc).map(r=>`<button class="list-button" data-original="${esc(r.id)}">View Original Roster ${v.sources.length>1?'· '+esc(r.team):''}</button>`).join('')||'';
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
   if(['review','unknown'].includes(kind))break;
   if(kind==='off'){next=short(day);break}
 }
 return `<p class="muted">${fmt(today)}</p><h1>Good ${greeting}${displayName()?', '+esc(displayName()):''}.</h1>
 ${state.profile?`<section class="hero card"><small>Today</small><strong>${esc(s.label)}</strong>${esc(s.detail)}</section>
 <div class="stats"><div class="card"><small>Tomorrow · ${short(tomorrow)}</small><strong>${esc((t.label==='On Duty'||t.detail===codes.BOD)?t.detail:t.label)}</strong></div>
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
 if(!offline&&!navigator.connection?.saveData&&v?.sources.some(r=>/\.pdf$/i.test(r.original_path)))import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs').catch(()=>{});
 const extra=duty(state.profile,state.date).transferred?originals(latest(monthKey(state.date),'Digital Editorial')).replace('View Original Roster','View Digital Original'):'';return monthGrid()+extra+`<div class="legend"><span>Duty</span><span>Reading</span><span>Off</span><span>Leave</span><span>Check roster</span></div>`+originals(v);
}
function teamView(){
 const v=latest(monthKey(state.date),state.team);
 const people=v?.rows.map(row=>{
   const raw=staffDay(row,state.team,state.date);const s=raw.transferred?{...raw,label:'Digital'}:raw;
   return `<div class="row" data-person="${esc(normal(row.name).toLowerCase())}" data-duty="${s.label==='On Duty'}"><div><strong>${esc(normal(row.name))}</strong><br><small>${esc(s.detail)}</small></div>${badge(s)}</div>`;
 }).join('');
 return `<h1>Who’s On Duty</h1>
 <div class="controls">${button('prevDay','‹')}<input id="teamDate" type="date" value="${state.date}">${button('nextDay','›')}</div>
 ${teamSummary(state.date)}
 <h2>${state.team}</h2><input type="search" id="teamSearch" placeholder="Search name">
 <label><input type="checkbox" id="only"> On duty only</label>
 <div class="card">${people||'No roster'}</div>${originals(v)}`;
}
const noticeRevision='2026-12-20.1';
const noticeCopy={
 en:['Privacy & Usage Notice','About ShiftDez',
 'ShiftDez is an independent monthly roster viewer created, designed and developed by Mas Zharif Zhafri Aziz Desa (MZZAD). It is not an official organisation app.',
 'Artificial intelligence (AI) was used to assist in the development of ShiftDez. It is not used to monitor users or their devices.',
 'Your privacy','ShiftDez does not',
 ['Access your camera or microphone.','Track your GPS location.','Access your contacts or private messages.','Automatically access your photo gallery or personal files.','Remotely control your device.','Display advertisements or use analytics trackers.','Collect personal information for commercial purposes.'],
 'Installing ShiftDez does not grant the developer or administrators remote control of your device.',
 'Data & confidentiality',
 'Regular users are not required to register or provide an email address. Your selected profile and preferences are stored locally on your device.',
 'We process access details, rosters and original files. Service providers may retain technical logs. Schedules and opened previews are available offline for up to seven days after sync. Access changes apply on reconnection. Sign out to clear local copies.',
 'ShiftDez is intended for authorised users only. Users must keep their access codes confidential and must not share roster information with unauthorised individuals.',
 'Security & responsibility',
 'The service provider is committed to responsible development, compliance with applicable laws and the use of legitimate software components. ShiftDez does not knowingly incorporate malicious or unauthorised software.',
 'While reasonable security measures are taken, absolute security cannot be guaranteed. To the extent permitted by law, the service provider shall not be liable for losses, data breaches or service disruptions resulting from cyberattacks or circumstances beyond its reasonable control.',
 'Roster accuracy & updates',
 'Rosters are uploaded monthly and updated when significant changes are made to the official schedule.',
 'ShiftDez does not provide real-time updates. Medical leave (MC), emergency leave (EL), shift swaps or other changes not reflected in the official roster will not appear in the application.',
 'In the event of any discrepancy, the latest official roster issued by management shall take precedence. Any errors or application-related issues may be reported to the Super Admin.',
 'Acknowledgement','I have read, understood and agree to the Privacy & Usage Notice.','Agree & Continue','Back'],
 ms:['Notis Privasi & Penggunaan','Mengenai ShiftDez',
 'ShiftDez merupakan hasil cetusan idea, reka bentuk dan pembangunan secara bebas oleh Mas Zharif Zhafri Aziz Desa (MZZAD). Aplikasi semakan jadual bulanan ini bukan aplikasi rasmi organisasi.',
 'Teknologi kecerdasan buatan (AI) digunakan bagi membantu pembangunan ShiftDez dan tidak digunakan untuk memantau pengguna atau peranti mereka.',
 'Privasi anda','ShiftDez tidak',
 ['Mengakses kamera atau mikrofon.','Menjejaki lokasi GPS.','Mengakses senarai kenalan atau mesej peribadi.','Mengakses galeri gambar atau fail peribadi secara automatik.','Mengawal peranti dari jarak jauh.','Memaparkan iklan atau menggunakan penjejak analitik.','Mengumpul maklumat peribadi bagi tujuan komersial.'],
 'Pemasangan ShiftDez tidak memberikan pembangun atau pentadbir aplikasi kuasa untuk mengawal peranti anda dari jarak jauh.',
 'Data & kerahsiaan',
 'Pengguna biasa tidak perlu mendaftar atau memberikan alamat e-mel. Profil pilihan dan tetapan pengguna disimpan secara tempatan pada peranti masing-masing.',
 'Sistem memproses maklumat akses, jadual dan fail asal. Penyedia perkhidmatan mungkin menyimpan log teknikal. Jadual dan pratonton yang dibuka boleh dilihat di luar talian sehingga tujuh hari selepas penyelarasan. Perubahan akses berkuat kuasa apabila kembali dalam talian. Log keluar untuk memadam salinan setempat.',
 'ShiftDez dikhususkan untuk pengguna yang dibenarkan sahaja. Pengguna bertanggungjawab menjaga kerahsiaan kod akses dan tidak berkongsi maklumat jadual dengan pihak yang tidak dibenarkan.',
 'Keselamatan & tanggungjawab',
 'Penyedia perkhidmatan komited terhadap pembangunan aplikasi secara bertanggungjawab, pematuhan undang-undang yang berkuat kuasa serta penggunaan komponen perisian daripada sumber yang sah. ShiftDez tidak menggunakan perisian berniat jahat atau tidak dibenarkan secara sengaja.',
 'Walaupun langkah keselamatan sewajarnya diambil, keselamatan mutlak tidak dapat dijamin. Setakat yang dibenarkan undang-undang, penyedia perkhidmatan tidak bertanggungjawab terhadap kerugian, kebocoran data atau gangguan perkhidmatan akibat serangan siber atau keadaan di luar kawalan munasabahnya.',
 'Ketepatan & kemas kini jadual',
 'Jadual dimuat naik secara bulanan dan dikemas kini sekiranya terdapat perubahan besar pada jadual rasmi.',
 'ShiftDez tidak menyediakan kemas kini secara masa nyata. Cuti sakit (MC), cuti kecemasan (EL), pertukaran syif atau perubahan lain yang tidak dinyatakan dalam jadual rasmi tidak akan dipaparkan dalam aplikasi.',
 'Sekiranya terdapat percanggahan, jadual rasmi terkini yang dikeluarkan oleh pihak pengurusan hendaklah dijadikan rujukan utama. Sebarang kesilapan atau masalah berkaitan aplikasi boleh dimaklumkan kepada Super Admin.',
 'Pengakuan pengguna','Saya telah membaca, memahami dan bersetuju dengan Notis Privasi & Penggunaan ini.','Setuju & Teruskan','Kembali']
};
function privacyPanel(){return button('readNotice','Privacy & Usage Notice  ›','list-button')}
function showNotice(done,review=false,lang=localStorage.getItem('sd.lang')==='ms'?'ms':'en'){
 const t=noticeCopy[lang];
 let number=0;
 const body=t.slice(1,20).map((line,i)=>[1,4,8,12,15,19].includes(i+1)?'<h2>'+(++number)+'. '+esc(line)+'</h2>':Array.isArray(line)?'<ul>'+line.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>':'<p>'+esc(line)+'</p>').join('');
 const back=button('noticeBack',t[22],'plain');
 app.innerHTML='<main class="notice" lang="'+lang+'"><div class="languages">'+(review?back:'')+['en','ms'].map(l=>'<button aria-pressed="'+(lang===l)+'" id="lang'+l+'">'+(l==='en'?'ENG':'BM')+'</button>').join('')+'</div>'+brand+'<p class="tag">Know your shift. Own your day.</p><h1>'+esc(t[0])+'</h1>'+body+(review?'<p>'+esc(t[20])+'</p>'+button('returnNotice',t[22],'primary'):'<label><input type="checkbox" id="ack">'+esc(t[20])+'</label><button disabled class="primary" id="agree">'+esc(t[21])+'</button>')+'<p class="footer">Developed by MZZAD</p></main>';
 window.scrollTo(0,0);
 for(const l of ['en','ms'])bind('lang'+l,()=>{if(lang!==l){localStorage.setItem('sd.lang',l);showNotice(done,review,l)}});
 const finish=()=>{window.scrollTo(0,0);done()};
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
   const body='<span>'+esc(team)+'<small>'+label+'</small></span>';
   if(files.length>1)return '<details class="archiveRow"><summary>'+body+'</summary>'+originals({sources:files})+'</details>';
   return '<button class="archiveRow" '+(files.length?'data-original="'+esc(files[0].id)+'"':'disabled')+'>'+body+(files.length?'<b aria-hidden="true">›</b>':'')+'</button>';
  }).join('');
  return '<section class="card archiveMonth"><h2>'+heading+'</h2>'+rows+'</section>';
 }).join('');
 return button('archiveBack','‹ Settings','archiveBack')+'<h1>Roster Archive</h1>'+(cards||'<p>No rosters yet.</p>');
}
function settings(){
 const row=(id,label)=>button(id,label,'list-button');
 return `<h1>Settings</h1>
 <details class="edit26"><summary>Edit Profile</summary>
 ${state.profile?`<label for="display">Display Name</label><input maxlength="50" id="display" value="${esc(displayName())}">`:''}
 ${row('choose','Choose Your Team')}
 ${state.profile?button('saveName','Save','primary'):''}</details>
 ${row('appearance','Switch Appearance')}
 ${row('checkUpdate','Check for updates')}
 ${privacyPanel()}${row('share','Share App')}${row('refresh','Refresh Roster')}
 <p class="note" id="offlineReady" role="status"></p>
 ${row('openArchive','Roster Archive  ›')}
 ${admin()?row('admin','Admin Access  ›'):''}${installPanel()}
 ${button('signout','Sign out','plain')}<p class="footer">ShiftDez v2.6<br>Know your shift. Own your day.<br>Developed by MZZAD</p>`;
}
function render(){
 if(state.admin&&admin())return adminView();
 const views={Home:home,Roster:roster,Team:teamView,Settings:settings,Archive:archiveMarkup};
 app.innerHTML=shell('',offlineNote()+views[state.tab]());
 offlineReadiness();
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
   if(state.tab==='Home')state.date=malaysiaToday();
   state.tab=b.dataset.tab;render();
 });
 bind('installApp',async()=>{if(!installEvent){byId('installHelp').hidden=false;return}const ev=installEvent;installEvent=null;await ev.prompt()});
 bind('checkUpdate',async()=>{const reg=await navigator.serviceWorker?.getRegistration();if(!reg)return notify('Updates unavailable');await reg.update();if(reg.waiting)offerUpdate(reg.waiting);else notify(reg.installing?'Downloading update…':'No new version found')});
 bind('readNotice',()=>showNotice(render,true));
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
 bind('refresh',async()=>{if(offline){if(navigator.onLine)location.reload();else notify('Connect to sync your roster.');return}if(await refresh())render()});

 bind('prevMonth',()=>{state.date=shiftMonth(state.date,-1);render()});bind('nextMonth',()=>{state.date=shiftMonth(state.date,1);render()});bind('prevDay',()=>{state.date=shiftDate(state.date,-1);render()});bind('nextDay',()=>{state.date=shiftDate(state.date,1);render()});
 document.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{state.date=b.dataset.date;render()});
 if(byId('teamDate'))byId('teamDate').onchange=e=>{if(e.target.value){state.date=e.target.value;render()}};
 bind('appearance',()=>{document.body.classList.toggle('light');localStorage.setItem('shiftly.theme',document.body.classList.contains('light')?'light':'dark');render()});
 bind('share',async()=>{if(navigator.share)await navigator.share({title:'ShiftDez',url:location.href});else{await navigator.clipboard.writeText(location.href);notify('Link copied')}});
 bind('admin',()=>{state.admin=true;render()});bind('signout',logout);
 bind('openArchive',()=>{state.tab='Archive';render();window.scrollTo(0,0)});
 bind('archiveBack',()=>{state.tab='Settings';render();window.scrollTo(0,0)});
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
 for(const raw of matrix.slice(best.i+1)){
   const namePart=raw.slice(0,best.pos).map(x=>String(x??'').trim()).filter(x=>x&&!/^\d+$/.test(x));
   const name=namePart.join(' ').replace(/^\d+\s*/,"");
   if(/PREPARED BY|APPROVED BY|^\s*[A-Z]{1,5}\s*:/i.test(name))break;
   if(!validName(name))continue;
   if(!name||/TOTAL ON DUTY|PREPARED BY|APPROVED BY|^NO$|^NAME$/i.test(name))continue;
   if(/^(PUTRAJAYA|DAY|DATE|TOTAL|BIZNES|TRAINEE|BUSINESS|DIDIK|TRAINEE|PAID)$/i.test(name))continue;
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
async function extract(file,month){
 await checkFile(file,file.name,true);
 const count=daysIn(month+'-01');const name=file.name.toLowerCase();
 if(/\.(xlsx|xls|csv)$/.test(name)){
   if(!window.XLSX)await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
   const book=XLSX.read(await file.arrayBuffer(),{type:'array',cellHTML:false,cellFormula:false,bookVBA:false});let lastError;
   for(const sheetName of book.SheetNames){
     const sheet=book.Sheets[sheetName];
     if(!sheet?.['!ref'])continue;
     const bounds=XLSX.utils.decode_range(sheet['!ref']);
     if(bounds.e.r>=5000||bounds.e.c>=256)throw Error('Sheet too large. Export the roster range only.');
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
 throw Error('Use an Excel workbook.');
}
function adminView(){
 const count=daysIn(state.importMonth+'-01');
 let grid='<div class="scroll"><table class="grid"><thead><tr><th>Name</th>'+Array.from({length:count},(_,i)=>'<th>'+ (i+1)+'</th>').join('')+'<th>Remove</th></tr></thead><tbody>'+state.importRows.map((r,i)=>'<tr><td><input data-row="'+i+'" data-field="name" value="'+esc(r.name)+'"></td>'+Array.from({length:count},(_,j)=>'<td><input data-row="'+i+'" data-field="'+j+'" value="'+esc(r.days[j]??'')+'"></td>').join('')+'<td><button data-remove="'+i+'">×</button></td></tr>').join('')+'</tbody></table></div>';
 app.innerHTML='<main><div class="controls">'+button('back','‹ Back')+'<small>'+esc(state.role)+'</small></div><h1>Admin Access</h1><div class="card"><h2>Import roster</h2><label>Month</label><input id="month" type="month" value="'+state.importMonth+'"><label>Team</label><select id="importTeam">'+teams.map(t=>'<option '+(t===state.importTeam?'selected':'')+'>'+t+'</option>').join('')+'</select><label>System data (Excel)</label><input id="file" type="file" accept=".xlsx,.xls"><p class="note" id="sourceName">'+esc(state.importFile?.name||'')+'</p><label>Original roster (PDF, JPEG, PNG)</label><input type="file" id="official" accept=".pdf,.jpg,.jpeg,.png"><p class="note">'+esc(state.official?.name||'Select the official document for everyone to view.')+'</p><div class="controls">'+button('import','Read file')+button('existing','Load current')+'</div><p class="note">Remove ? markers after correcting the affected dates. Review every cell against the official schedule. Blank cells mean regular duty. Merged ranges, multiple units, and recognition errors require manual correction. Only the original document appears in the archive.</p>'+checks()+grid+'<div class="controls">'+button('add','+ Add row')+button('previewSource','Open original')+'</div><label><input type="checkbox" id="verified" style="width:auto" '+(confirmDraft?'checked':'')+'> I have checked all names, dates, codes and merged assignments against the original.</label>'+button('publish','Publish Roster','primary')+'</div>'+ (state.role==='super_admin'?'<div class="card"><h2>Manage admins</h2><p class="note">Create the account in Supabase Authentication first. Enter its email below to assign access.</p><label>Email</label><input id="memberEmail" type="email"><label>Role</label><select id="memberRole"><option value="admin">Admin</option><option value="remove">Remove access</option></select><br><br>'+button('grant','Save access','primary')+'</div>':'')+'<p class="footer">Developed by MZZAD</p></main>';
 installOwnerControls();
 bind('back',()=>{state.admin=false;render()});
 byId('month').onchange=e=>{if(e.target.value){if(state.importRows.length&&!confirm('Discard draft and switch month?')){adminView();return}state.importRows=[];state.official=null;state.importFile=null;state.importMonth=e.target.value;confirmDraft=false;adminView()}};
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
 document.querySelectorAll('[data-field]').forEach(input=>input.oninput=()=>{let r=state.importRows[Number(input.dataset.row)],field=input.dataset.field;if(field==='name')r.name=input.value;else r.days[Number(field)]=input.value;confirmDraft=false;byId('verified').checked=false});
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{state.importRows.splice(Number(b.dataset.remove),1);confirmDraft=false;adminView()});
 byId('verified').onchange=e=>{confirmDraft=e.target.checked};
 bind('add',()=>{state.importRows.push({name:'',days:Array(count).fill('')});confirmDraft=false;adminView()});
 bind('existing',()=>{const v=latest(state.importMonth+'-01',state.importTeam);if(!v)throw new Error('No current roster');if(v.sources.length>1)throw Error('Upload a combined original for this team first.');state.importRows=JSON.parse(JSON.stringify(v.rows));state.official=null;state.importFile=null;confirmDraft=false;adminView()});
 bind("previewSource",()=>{if(!state.official)throw Error("Choose an original file first");showRoster({team:state.importTeam,month:state.importMonth+"-01"},state.official)});
 bind('import',async()=>{if(!state.importFile)throw new Error('Choose a file first');const b=byId('import');b.disabled=true;b.textContent='Reading…';app.querySelector('main').inert=true;try{validateFile(state.importFile,state.importMonth,state.importTeam);state.importRows=await extract(state.importFile,state.importMonth);confirmDraft=false;notify('Draft created. Resolve ? cells and check all dates.');adminView()}finally{app.querySelector('main').inert=false;b.disabled=false;b.textContent='Read file'}});
 bind('grant',async()=>{if(offline||!navigator.onLine||await result(db.rpc('shiftly_role'))!=='super_admin')throw Error('Owner access required');const email=byId('memberEmail').value.trim();if(!email||!email.includes('@'))throw new Error('Enter a valid email');const {error}=await db.rpc('set_shiftly_member',{target_email:email,target_role:byId('memberRole').value});if(error)throw error;notify('Access updated')});
 bind('publish',async()=>{if(offline||!navigator.onLine||!['admin','super_admin'].includes(await result(db.rpc('shiftly_role'))))throw Error('Admin access required');if(state.importRows.some(row=>row.days.some(code=>String(code).includes("?"))))throw new Error("Resolve all ? cells against the original before publishing.");if(!state.official)throw Error('Attach the original roster first.');validateFile(state.official,state.importMonth,state.importTeam);await checkFile(state.official,state.official.name);if(state.importFile)validateFile(state.importFile,state.importMonth,state.importTeam);if(checks()&&!confirm('Unverified codes remain. Publish with partial counts and Check roster labels?'))return;if(!confirmDraft)throw new Error('Review and confirm the draft first');const rows=state.importRows.map(r=>({name:r.name.trim(),days:Array.from({length:count},(_,i)=>String(r.days[i]??'').trim())}));if(!rows.length||rows.some(r=>!validName(r.name))||new Set(rows.map(r=>r.name.toLowerCase())).size!==rows.length)throw new Error('Each row must have a unique staff name');if(!confirm('Publish '+rows.length+' names for '+state.importTeam+' ('+state.importMonth+')?'))return; app.querySelector('main').inert=true;const b=byId('publish');b.disabled=true;let path=null;try{
  if(state.official){const file=state.official;if(file.size>20*1024*1024)throw new Error('Original file exceeds 20 MB');path=state.session.user.id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const upload=await db.storage.from('shiftly-originals').upload(path,file);if(upload.error){path=null;throw upload.error}}
  const previous=latest(state.importMonth+'-01',state.importTeam);
  const result=await db.from('rosters').insert({month:state.importMonth+'-01',team:state.importTeam,full_team:true,rows,original_path:path||previous?.original_path||null,original_name:state.official?.name||previous?.original_name||null});
  if(result.error){if(path)await db.storage.from('shiftly-originals').remove([path]);throw result.error}
  confirmDraft=false;state.importRows=[];state.official=null;state.importFile=null;await refresh();notify('Roster published');adminView();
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
 if(offline){if(navigator.onLine&&!document.hidden&&db&&state.role){try{await result(db.rpc('shiftly_role'));location.reload()}catch{}}return}
 if(updating||state.admin||!state.role||!document.querySelector('nav')||document.hidden)return;
 updating=true;
 try{
   const previous=state.versions[0]?.id;
   const role=state.role;
   if(await refresh()&&!state.admin&&document.querySelector('nav')&&
      (role!==state.role||previous!==state.versions[0]?.id||state.tab==='Home'))render();
 }catch(error){if(!navigator.onLine||/fetch|network|timeout|load failed/i.test(error.message))await openOffline();else notify('Unable to refresh. Check connection.')}
 finally{updating=false}
}
function start(){
 if(window.top!==window.self){app.textContent='Open ShiftDez directly in your browser.';return}
 if(localStorage.getItem('shiftly.theme')==='light')document.body.classList.add('light');
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(monitorUpdates).catch(report);
 document.addEventListener('visibilitychange',sync);
 setInterval(sync,120000);
 if(localStorage.getItem('sd.notice')!==noticeRevision)return showNotice(beginSession);beginSession();
}
function beginSession(){
 attachOffline();
 initialize().catch(error=>{
   if(deviceUser()&&(!navigator.onLine||/fetch|network|connection|timeout|load failed/i.test(error.message)))return openOffline();
   welcome('<h2>Connection unavailable</h2><p>'+esc(error.message)+'</p>'+button('retry','Try again'));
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
 const found=teams.find(t=>name.startsWith(t.toLowerCase().replaceAll(' ','_')));
 if(found&&team!==found)throw Error('Select '+found+' for this file.');
}
function checks(){
 const issues=[];
 state.importRows.forEach(r=>r.days.forEach((v,i)=>{if(status(v,state.importTeam).type==='review')issues.push(r.name+' · '+(i+1)+' · '+v)}));
 return issues.length?'<details class="card"><summary>Check original · '+issues.length+' cells</summary><p>Unverified codes are excluded from confirmed counts.</p>'+issues.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'';
}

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
  zoom(pinch.scale*span(a,b)/pinch.start,(a.clientX+b.clientX)/2-r.left,(a.clientY+b.clientY)/2-r.top);
 },{passive:false});
 pane.ontouchend=pane.ontouchcancel=()=>{pinch=null};
 pane.addEventListener('wheel',e=>{
  if(!e.ctrlKey&&!e.metaKey)return;
  e.preventDefault();const r=pane.getBoundingClientRect();
  zoom(scale*Math.exp(-e.deltaY/300),e.clientX-r.left,e.clientY-r.top);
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
 dialog.querySelector('span').textContent=v.team+' · '+new Date(v.month+'T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
 const y=window.scrollY;
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>{dialog.remove();window.scrollTo(0,y)};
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
 const lib=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
 lib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
 const pdf=await lib.getDocument({data:await data.arrayBuffer(),isEvalSupported:false,enableXfa:false,maxImageSize:32000000}).promise;
 try{for(let i=1;i<=pdf.numPages&&box.isConnected;i++){
 const page=await pdf.getPage(i),base=page.getViewport({scale:1}),viewport=page.getViewport({scale:2200/Math.max(base.width,base.height)});
 const c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height;c.style.width='100%';c.setAttribute('aria-label','Original page '+i);sheet.append(c);
 await page.render({canvasContext:c.getContext('2d'),viewport}).promise;
 }}finally{await pdf.destroy()}
 }else{
 const img=new Image();img.alt='Original roster';img.style.width='100%';sheet.append(img);
 const url=URL.createObjectURL(data);try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
 }
}