(async () => {
const fallback = {
  bindMarkupLanguage: () => () => {},
  currentLanguage: () => 'en',
  setLanguage: () => {},
  loadLanguage: () => {},
  locale: () => 'en-GB',
  t: text => text
};
const language = await import('./language.mjs').catch(() => fallback);
const { bindMarkupLanguage, currentLanguage, loadLanguage, locale, setLanguage, t: tr } = language;

const localProfile = 'local-workspace';
loadLanguage(localProfile);
const updateStaticLanguage = bindMarkupLanguage(document.body);
const languagePickers = document.querySelectorAll('#localLanguage, #onboardLanguage');
for (const picker of languagePickers) {
  picker.disabled = language === fallback;
  picker.value = currentLanguage();
  picker.addEventListener('change', () => {
    setLanguage(picker.value, localProfile);
    for (const other of languagePickers) other.value = currentLanguage();
    updateStaticLanguage();
    updateNavigationLanguage();
    updateLiveDateSelector();
    updateCleanScheduleOptions(document.getElementById('cleanDay').value);
    Array.from(document.getElementById('reportMonth').options).forEach((option,index) => {
      option.textContent = new Date(2000,index,1).toLocaleString(locale(),{month:'long'});
    });
    applyFamilyName();
    buildThemeGallery();
    if (!FCC_IS_FIRST_LAUNCH) render();
    document.dispatchEvent(new Event('fcc-language-change'));
  });
}
updateStaticLanguage();

const $=id=>document.getElementById(id),KEY='fccProDataV7_6_QA';
const LEGACY_DATA_KEY='fccProDataV7';
const FCC_SCHEMA_VERSION=1;
// Onboarding key must exist before any startup migration checks use it.
const FCC_ONBOARD_KEY='fccOnboardingV681';const demo={tasks:[{t:'Book dentist',d:'2026-09-12',p:'High'},{t:'Buy school supplies',d:'2026-09-04',p:'Normal'},{t:'Call plumber',d:'',p:'Normal'}],events:[{t:'School pickup',d:'2026-09-01',time:'15:30'},{t:'Football',d:'2026-09-02',time:'17:00'},{t:'Grocery run',d:'2026-09-03',time:'18:00'},{t:'Family movie night',d:'2026-09-05',time:'20:00'}],care:[{t:'Air-con service',d:'2026-09-18',s:'To do'},{t:'Water filter',d:'2026-10-10',s:'To do'}],tx:[{d:'Salary 1',a:2200,type:'Income'},{d:'Salary 2',a:2600,type:'Income'},{d:'Freelance',a:350,type:'Income'},{d:'Supermarket',a:126.4,type:'Expense'},{d:'Petrol',a:60,type:'Expense'},{d:'School supplies',a:48.9,type:'Expense'},{d:'Takeaway',a:32.5,type:'Expense'},{d:'Internet',a:42,type:'Expense'},{d:'Streaming',a:12.99,type:'Expense'},{d:'Mortgage / Rent',a:1450,type:'Expense'},{d:'Groceries & household',a:760,type:'Expense'},{d:'Utilities & insurance',a:610,type:'Expense'},{d:'School & activities',a:430,type:'Expense'},{d:'Transport & car',a:360.71,type:'Expense'},{d:'Family & personal',a:263,type:'Expense'}],bills:[{n:'Water supply',a:54.6,d:'2026-09-09',paid:false},{n:'Tutoring',a:80,d:'2026-09-30',paid:false},{n:'Electricity',a:120,d:'2026-09-20',paid:false},{n:'Internet',a:42,d:'2026-09-05',paid:true}],meals:{Mon:'Chicken wraps + salad',Tue:'Pasta night',Wed:'Homemade pizza',Thu:'Rice bowls',Fri:'Taco night'}};const FCC_EMPTY_DATA=()=>({tasks:[],events:[],care:[],tx:[],bills:[],meals:{},grocery:[],cleaning:[],inventory:[],goals:[],budgets:{Groceries:0,Utilities:0,Transport:0,'School & Kids':0,Home:0,'Family & Personal':0,Other:0}});
function fccNewId(kind){
  const value=(globalThis.crypto&&typeof globalThis.crypto.randomUUID==='function')?globalThis.crypto.randomUUID():`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  return `${kind}_${value}`;
}
function fccParseStored(raw){if(raw===null)return null;try{const value=JSON.parse(raw);return value&&typeof value==='object'&&!Array.isArray(value)?value:null}catch(e){return null}}
function fccWithId(value,kind){const item=value&&typeof value==='object'&&!Array.isArray(value)?{...value}:{value};if(!item.id)item.id=fccNewId(kind);return item}
function normalizeFCCData(source){
  const input=source&&typeof source==='object'&&!Array.isArray(source)?source:{};
  const out={...FCC_EMPTY_DATA(),...input,_schemaVersion:FCC_SCHEMA_VERSION};
  ['tasks','events','cleaning','inventory','goals','bills','tx','grocery'].forEach(name=>{out[name]=(Array.isArray(input[name])?input[name]:[]).map(item=>fccWithId(item,name))});
  out.care=(Array.isArray(input.care)?input.care:[]).map(item=>{const value=fccWithId(item,'care');value.history=(Array.isArray(value.history)?value.history:[]).map(entry=>fccWithId(entry,'careHistory'));return value});
  out.budgets=input.budgets&&typeof input.budgets==='object'&&!Array.isArray(input.budgets)?{...FCC_EMPTY_DATA().budgets,...input.budgets}:FCC_EMPTY_DATA().budgets;
  out.meals=input.meals&&typeof input.meals==='object'&&!Array.isArray(input.meals)?{...input.meals}:{};
  Object.keys(out.meals).forEach(day=>{const value=out.meals[day];if(typeof value==='string')out.meals[day]={Dinner:{id:fccNewId('meal'),meal:value,notes:''}};else if(value&&value.meal)out.meals[day]={Dinner:{id:value.id||fccNewId('meal'),meal:value.meal,notes:value.notes||''}};else if(value&&typeof value==='object')Object.keys(value).forEach(type=>{if(value[type]&&typeof value[type]==='object'&&!value[type].id)value[type]={...value[type],id:fccNewId('meal')}})});
  return out;
}
function fccLoadLocalData(){
  const currentRaw=localStorage.getItem(KEY),legacyRaw=localStorage.getItem(LEGACY_DATA_KEY);
  let source=fccParseStored(currentRaw),sourceKey=KEY;
  if(!source){source=fccParseStored(legacyRaw);sourceKey=source?LEGACY_DATA_KEY:KEY}
  if(currentRaw!==null&&!fccParseStored(currentRaw)){try{localStorage.setItem(`${KEY}_unreadable_${Date.now()}`,currentRaw)}catch(e){console.error('Could not preserve unreadable local data',e)}}
  const normalized=normalizeFCCData(source||FCC_EMPTY_DATA());
  try{if(sourceKey!==KEY||JSON.stringify(source)!==JSON.stringify(normalized))localStorage.setItem(KEY,JSON.stringify(normalized))}catch(e){console.error('Local data normalization could not be saved',e)}
  return normalized;
}
let data=fccLoadLocalData();
const FCC_CATEGORY_MAP={
'Supermarket':'Groceries','Groceries & household':'Groceries',
'Internet':'Utilities','Utilities & insurance':'Utilities',
'Petrol':'Transport','Transport & car':'Transport',
'School supplies':'School & Kids','School & activities':'School & Kids',
'Mortgage / Rent':'Home',
'Takeaway':'Family & Personal','Streaming':'Family & Personal','Family & personal':'Family & Personal'
};
if(Array.isArray(data.tx)){
  let migrated=false;
  data.tx.forEach(x=>{
    if(x.type==='Expense'&&!x.category){
      x.category=FCC_CATEGORY_MAP[x.d]||'Other';
      migrated=true;
    }
  });
  if(migrated)localStorage.setItem(KEY,JSON.stringify(data));
}

// Historical production demo seed flags are intentionally no longer read or written.
// Existing keys and seeded records are left untouched; normalization never recreates demo data.

data.tx=Array.isArray(data.tx)?data.tx:[];data.bills=Array.isArray(data.bills)?data.bills:[];data.goals=(data.goals||[]).map(g=>({...g,deadline:g.deadline||''}));data.cleaning=data.cleaning||[];data.inventory=data.inventory||[];data.care=(data.care||[]).map(x=>({...x,provider:x.provider||'',cost:Number(x.cost||0),history:Array.isArray(x.history)?x.history:[]}));data.tasks=(data.tasks||[]).map(x=>({...x,done:!!x.done,notes:x.notes||''}));data.events=(data.events||[]).map(x=>({...x,notes:x.notes||''}));function save(){persistAndRender()}
const pages=[['dashboard','⌂ Dashboard'],['calendar','▣ Calendar'],['tasks','✓ Tasks'],['home','⌂ Home Care'],['finance','€ Finance'],['meals','🍴 Meals'],['settings','⚙ Settings']];pages.forEach((p,i)=>{let b=document.createElement('button');b.textContent=p[1].slice(0,p[1].indexOf(' ')+1)+tr(p[1].slice(p[1].indexOf(' ')+1));b.className=i?'':'active';b.onclick=()=>{document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));$(p[0]).classList.add('active');document.querySelectorAll('nav button').forEach(x=>x.classList.remove('active'));b.classList.add('active')};$('nav').appendChild(b)});
const THEMES=[['spring','🌸','Spring'],['summer','☀️','Summer'],['autumn','🍂','Autumn'],['winter','❄️','Winter'],['valentine','💘','Valentine’s'],['easter','🐣','Easter'],['halloween','🎃','Halloween'],['christmas','🎄','Christmas']];let themeMode=localStorage.getItem('fccThemeMode')||'auto',currentTheme=localStorage.getItem('fccSeasonTheme')||'spring';function autoTheme(){let d=new Date(),m=d.getMonth()+1,day=d.getDate();if(m===2&&day>=7&&day<=16)return'valentine';if((m===3&&day>=20)||m===4)return'easter';if(m===10&&day>=20)return'halloween';if(m===12&&day>=1&&day<=31)return'christmas';if([3,4,5].includes(m))return'spring';if([6,7,8].includes(m))return'summer';if([9,10,11].includes(m))return'autumn';return'winter'}function applyTheme(t){THEMES.forEach(x=>document.body.classList.remove('season-'+x[0],'special-'+x[0]));document.body.classList.add((['spring','summer','autumn','winter'].includes(t)?'season-':'special-')+t);currentTheme=t;localStorage.setItem('fccSeasonTheme',t);document.querySelectorAll('.theme-choice').forEach(x=>x.classList.toggle('active',x.dataset.theme===t));let meta=THEMES.find(x=>x[0]===t);if($('themeNote'))$('themeNote').innerHTML='<b> '+meta[1]+' '+tr(meta[2])+' '+tr('theme')+'</b> · '+tr('Your family data stays exactly the same — only the atmosphere changes.')}function setThemeMode(v){themeMode=v;localStorage.setItem('fccThemeMode',v);if(v==='auto')applyAutoTheme()}function applyAutoTheme(){themeMode='auto';localStorage.setItem('fccThemeMode','auto');if($('themeMode'))$('themeMode').value='auto';applyTheme(autoTheme())}function applySelectedTheme(){if(themeMode==='auto'){applyTheme(autoTheme());}else{localStorage.setItem('fccThemeMode','manual');localStorage.setItem('fccSeasonTheme',currentTheme);if($('themeMode'))$('themeMode').value='manual';applyTheme(currentTheme);}}function chooseTheme(t){themeMode='manual';localStorage.setItem('fccThemeMode','manual');if($('themeMode'))$('themeMode').value='manual';applyTheme(t)}function buildThemeGallery(){if(!$('themeGallery'))return;$('themeGallery').innerHTML=THEMES.map(x=>`<button class="theme-choice" data-theme="${x[0]}" onclick="chooseTheme('${x[0]}')"><span>${x[1]}</span>${tr(x[2])}</button>`).join('');$('themeMode').value=themeMode;applyTheme(themeMode==='auto'?autoTheme():currentTheme)}function toggleTheme(){let i=THEMES.findIndex(x=>x[0]===currentTheme);chooseTheme(THEMES[(i+1)%THEMES.length][0])}setTimeout(buildThemeGallery,0);
function symbol(c){return {USD:'$',EUR:'€',GBP:'£',CAD:'C$',AUD:'A$',CHF:'CHF ',JPY:'¥',INR:'₹',NZD:'NZ$',SGD:'S$'}[c]||c+' '}function money(v){return symbol($('currency').value)+Number(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}function fmt(d){if(!d||typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return tr('No due date');let x=new Date(d+'T12:00:00');if(Number.isNaN(x.getTime()))return tr('No due date');if($('datefmt').value==='iso')return d;if($('datefmt').value==='eu')return String(x.getDate()).padStart(2,'0')+'/'+String(x.getMonth()+1).padStart(2,'0')+'/'+x.getFullYear();return String(x.getMonth()+1).padStart(2,'0')+'/'+String(x.getDate()).padStart(2,'0')+'/'+x.getFullYear()}

function parseDisplayDate(v){
  v=String(v||'').trim(); if(!v)return'';
  if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
  let m;
  if($('datefmt').value==='eu'){
    m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/); if(!m)return'';
    return `${m[3]}-${String(+m[2]).padStart(2,'0')}-${String(+m[1]).padStart(2,'0')}`;
  }
  if($('datefmt').value==='us'){
    m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/); if(!m)return'';
    return `${m[3]}-${String(+m[1]).padStart(2,'0')}-${String(+m[2]).padStart(2,'0')}`;
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';
}
function displayDateFromISO(v){ if(!v)return''; return fmt(v)===tr('No due date')?'':fmt(v); }
function readDate(id){ const el=$(id); if(!el)return ''; return el.type==='date'?el.value:parseDisplayDate(el.value); }
function writeDate(id,iso){ const el=$(id); if(el)el.value=(el.type==='date'?(iso||''):displayDateFromISO(iso)); }
function updateDateFieldPlaceholders(){
  const p=$('datefmt').value==='eu'?'DD/MM/YYYY':$('datefmt').value==='us'?'MM/DD/YYYY':'YYYY-MM-DD';
  document.querySelectorAll('[data-fcc-date="1"]').forEach(el=>{if(el.type!=='date')el.placeholder=p;});
}

$('currency').value=localStorage.getItem('fccCurrency')||'EUR';$('datefmt').value=localStorage.getItem('fccDateFmt')||'eu';
function updateLiveDateSelector(){
  const sel=$('datefmt'); if(!sel)return;
  const today=localISODate(); const x=new Date(today+'T12:00:00');
  const labels={
    us:x.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}),
    eu:String(x.getDate()).padStart(2,'0')+'-'+x.toLocaleString(locale(),{month:'short'})+'-'+x.getFullYear(),
    iso:today
  };
  Array.from(sel.options).forEach(o=>o.textContent=labels[o.value]);
}
updateLiveDateSelector();
function syncDashboardControls(){
 const today=localISODate();
 const savedCur=localStorage.getItem('fccCurrency')||($('currency')?$('currency').value:'EUR')||'EUR';
 const savedFmt=localStorage.getItem('fccDateFmt')||($('datefmt')?$('datefmt').value:'eu')||'eu';
 if($('currency')) $('currency').value=savedCur; if($('datefmt')) $('datefmt').value=savedFmt;
 if($('dashboardCurrency')) $('dashboardCurrency').textContent=savedCur;
 if($('dashboardDate')) $('dashboardDate').textContent=fmt(today);
 const lang=$('datefmt').value==='eu'?'en-GB':$('datefmt').value==='us'?'en-US':'sv-SE';
 document.querySelectorAll('input[type="date"]').forEach(el=>el.setAttribute('lang',lang));
}
$('currency').onchange=()=>{localStorage.setItem('fccCurrency',$('currency').value);syncDashboardControls();render()};
$('datefmt').onchange=()=>{localStorage.setItem('fccDateFmt',$('datefmt').value);updateLiveDateSelector();syncDashboardControls();render()};
setInterval(updateLiveDateSelector,60000);
function del(arr,i){data[arr].splice(i,1);save()}
function addTask(){let t=$('newTask').value.trim();if(!t)return;data.tasks.push({t,d:readDate('taskDue'),p:$('taskPriority').value,notes:$('taskNotes').value.trim(),done:false});$('newTask').value='';$('taskDue').value='';$('taskNotes').value='';save()}
function toggleTask(i){data.tasks[i].done=!data.tasks[i].done;save()}
function normalizeTaskDate(v){v=String(v||'').trim();if(!v)return '';v=v.replace(/[\/.]/g,'-');let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(!m)return null;let y=+m[1],mo=+m[2],d=+m[3],dt=new Date(y,mo-1,d);if(dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d)return null;return `${m[1]}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`}function editTask(i){let x=data.tasks[i],t=prompt(tr("Task:"),x.t);if(t===null)return;t=t.trim();if(!t)return;let raw=prompt(tr("Due date (YYYY-MM-DD or YYYY/MM/DD):"),x.d||'');if(raw===null)return;let d=normalizeTaskDate(raw);if(d===null){alert(tr("Please enter a valid date, e.g. 2026-09-02 or 2026/09/02."));return}let n=prompt(tr("Notes:"),x.notes||'');if(n===null)return;x.t=t;x.d=d;x.notes=n.trim();save()}
function addEvent(){let t=$('eventTitle').value.trim();if(!t)return;data.events.push({t,d:readDate('eventDate'),time:$('eventTime').value,notes:$('eventNotes').value.trim()});$('eventTitle').value='';$('eventDate').value='';$('eventTime').value='';$('eventNotes').value='';save()}
function editEvent(i){let x=data.events[i],t=prompt(tr("Event:"),x.t);if(t===null)return;t=t.trim();if(!t)return;let d=prompt(tr("Date (YYYY-MM-DD):"),x.d||'');if(d===null)return;let tm=prompt(tr("Time (HH:MM):"),x.time||'');if(tm===null)return;let n=prompt(tr("Notes:"),x.notes||'');if(n===null)return;x.t=t;x.d=d.trim();x.time=tm.trim();x.notes=n.trim();save()}
let careEditIndex=null,cleanEditIndex=null,invEditIndex=null;
// Home Care schedule helpers — intentionally self-contained so a Home Care render
// can never abort because of a missing helper.
function cleanScheduleFromOld(x){
  if(!x)return '';
  return String(x.schedule||x.day||x.when||'').trim();
}
function updateCleanScheduleOptions(selected){
  const freq=$('cleanFreq'), field=$('cleanDay'); if(!freq||!field)return;
  const f=freq.value||'Daily';
  let opts=[];
  if(f==='Daily') opts=[['Every day','Every day']];
  else if(f==='Weekly') opts=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(v=>[v,v]);
  else if(f==='Monthly') opts=Array.from({length:31},(_,i)=>[String(i+1),`${tr('Day of each month')} ${i+1}`]);
  else opts=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(v=>[v,v]);
  field.innerHTML=opts.map(([v,l])=>`<option value="${v}">${tr(l)}</option>`).join('');
  const wanted=String(selected||'');
  if(wanted && opts.some(([v])=>v===wanted)) field.value=wanted;
  else if(opts.length) field.value=opts[0][0];
}

function addMonthsISO(d,n){if(!d)return'';let x=new Date(d+'T12:00:00'),day=x.getDate();x.setDate(1);x.setMonth(x.getMonth()+n);let last=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();x.setDate(Math.min(day,last));return localISODate(x)}
function nextCareDate(last,f){if(!last)return'';return f==='Monthly'?addMonthsISO(last,1):f==='Every 3 months'?addMonthsISO(last,3):f==='Every 6 months'?addMonthsISO(last,6):f==='Yearly'?addMonthsISO(last,12):''}
function fccCommit(){ data=normalizeFCCData(data);localStorage.setItem(KEY,JSON.stringify(data)); }
function renderHomeListsSafe(){
  if($('cleanRows')) $('cleanRows').innerHTML=data.cleaning.length?data.cleaning.map((x,i)=>`<div class="row"><span><b>${x.t}</b><div class="home-meta">${tr(x.f||'')}${cleanScheduleFromOld(x)?' · '+cleanScheduleFromOld(x):''}${x.person?' · '+x.person:''}</div>${x.notes?`<small>${x.notes}</small>`:''}</span><span class="home-actions"><button class="ghost" onclick="completeCleaning(${i})">${x.done?'↩ Reopen':'✓ Done'}</button><button class="ghost" onclick="editCleaning(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('cleaning',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No cleaning tasks yet")}</div>`;
  if($('careRows')) $('careRows').innerHTML=data.care.length?data.care.map((x,i)=>`<div class="row"><span><b>${x.t}</b><div class="home-meta">${tr(x.freq||'One-off')}${x.d?' · '+tr('Next:')+' '+fmt(x.d):''}${x.last?' · '+tr('Last serviced:')+' '+fmt(x.last):''}</div>${x.provider?`<small>${tr('Provider:')} ${x.provider}</small><br>`:''}${Number(x.cost||0)?`<small>${tr('Cost:')} ${money(x.cost)}</small><br>`:''}${x.notes?`<small>${x.notes}</small>`:''}</span><span class="home-actions"><select class="ghost" onchange="setCareStatus(${i},this.value)"><option${x.s==='To do'?' selected':''}>${tr("To do")}</option><option${x.s==='Booked'?' selected':''}>${tr("Booked")}</option><option${x.s==='Done'?' selected':''}>${tr("Done")}</option></select><button class="ghost" onclick="editCare(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('care',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No maintenance items yet")}</div>`;
  if($('invRows')) $('invRows').innerHTML=data.inventory.length?data.inventory.map((x,i)=>`<div class="row"><span><b>${x.n}</b><div class="home-meta">${x.purchase?tr('Purchased:')+' '+fmt(x.purchase):''}${x.warranty?' · '+tr('Warranty:')+' '+fmt(x.warranty):''}</div>${x.model?`<small>${x.model}</small>`:''}${x.notes?`<br><small>${x.notes}</small>`:''}</span><span class="home-actions"><button class="ghost" onclick="editInventory(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('inventory',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No inventory items yet")}</div>`;
}
function saveCare(){
 let t=$('careTitle').value.trim();if(!t){alert(tr("Please add a maintenance item."));return}
 let last=readDate('careLast'),f=$('careFreq').value,d=readDate('careDue')||nextCareDate(last,f);
 let old=careEditIndex===null?null:data.care[careEditIndex];
 let item={id:(old&&old.id)||fccNewId('care'),t,d,s:$('careStatus').value,notes:$('careNotes').value.trim(),freq:f,last,provider:$('careProvider').value.trim(),cost:parseFloat(String($('careCost').value||'0').replace(',','.'))||0,history:(old&&Array.isArray(old.history))?old.history:[]};
 if(careEditIndex===null)data.care.push(item);else{data.care[careEditIndex]=item;careEditIndex=null}
 fccCommit(); renderHomeListsSafe();
 ['careTitle','careDue','careLast','careProvider','careCost','careNotes'].forEach(id=>$(id).value='');$('careStatus').value='To do';$('careFreq').value='One-off';$('careAddBtn').textContent=tr("Add maintenance");
 try{render()}catch(e){console.error(e)} renderHomeListsSafe();
}
function setCareStatus(i,s){let x=data.care[i];if(!x)return;x.s=s;if(s==='Done'){x.last=localISODate();if(!Array.isArray(x.history))x.history=[];x.history.push({date:x.last,cost:Number(x.cost||0),provider:x.provider||'',notes:x.notes||''});let nd=nextCareDate(x.last,x.freq||'One-off');if(nd){x.d=nd;x.s='To do'}}fccCommit();try{render()}catch(e){}renderHomeListsSafe()}
function editCare(i){let x=data.care[i];careEditIndex=i;$('careTitle').value=x.t||'';writeDate('careDue',x.d||'');$('careStatus').value=x.s||'To do';$('careFreq').value=x.freq||'One-off';writeDate('careLast',x.last||'');$('careProvider').value=x.provider||'';$('careCost').value=x.cost||'';$('careNotes').value=x.notes||'';$('careAddBtn').textContent=tr("Save changes");$('careTitle').scrollIntoView({behavior:'smooth',block:'center'})}
function saveCleaning(){let t=$('cleanTitle').value.trim();if(!t){alert(tr("Please add a cleaning task."));return}if(!$('cleanDay').value){alert(tr("Please choose a day / schedule."));return}let old=cleanEditIndex===null?null:data.cleaning[cleanEditIndex];let item={id:(old&&old.id)||fccNewId('cleaning'),t,f:$('cleanFreq').value,schedule:$('cleanDay').value,person:$('cleanPerson').value.trim(),notes:$('cleanNotes').value.trim(),done:false,last:old?.last||''};if(cleanEditIndex===null)data.cleaning.push(item);else{data.cleaning[cleanEditIndex]=item;cleanEditIndex=null}fccCommit();renderHomeListsSafe();['cleanTitle','cleanPerson','cleanNotes'].forEach(id=>$(id).value='');$('cleanFreq').value='Daily';updateCleanScheduleOptions();$('cleanBtn').textContent=tr("Add");try{render()}catch(e){}renderHomeListsSafe()}
function completeCleaning(i){let x=data.cleaning[i];if(!x)return;x.done=!Boolean(x.done);x.last=x.done?localISODate():'';fccCommit();renderHomeListsSafe();try{render()}catch(e){}renderHomeListsSafe()}
function editCleaning(i){let x=data.cleaning[i];cleanEditIndex=i;$('cleanTitle').value=x.t||'';$('cleanFreq').value=x.f||'Weekly';updateCleanScheduleOptions(cleanScheduleFromOld(x));$('cleanPerson').value=x.person||'';$('cleanNotes').value=x.notes||'';$('cleanBtn').textContent=tr("Save changes");$('cleanTitle').scrollIntoView({behavior:'smooth',block:'center'})}
function saveInventory(){let n=$('invName').value.trim();if(!n){alert(tr("Please add an item / appliance."));return}let old=invEditIndex===null?null:data.inventory[invEditIndex];let item={id:(old&&old.id)||fccNewId('inventory'),n,purchase:readDate('invPurchase'),warranty:readDate('invWarranty'),model:$('invModel').value.trim(),notes:$('invNotes').value.trim()};if(invEditIndex===null)data.inventory.push(item);else{data.inventory[invEditIndex]=item;invEditIndex=null}fccCommit();renderHomeListsSafe();['invName','invPurchase','invWarranty','invModel','invNotes'].forEach(id=>$(id).value='');$('invBtn').textContent=tr("Add");try{render()}catch(e){}renderHomeListsSafe()}
function editInventory(i){let x=data.inventory[i];invEditIndex=i;$('invName').value=x.n||'';writeDate('invPurchase',x.purchase||'');writeDate('invWarranty',x.warranty||'');$('invModel').value=x.model||'';$('invNotes').value=x.notes||'';$('invBtn').textContent=tr("Save changes");$('invName').scrollIntoView({behavior:'smooth',block:'center'})}

let txEditIndex=null,billEditIndex=null;
function addTx(){
  const desc=$('txDesc').value.trim();const amount=parseFloat(String($('txAmount').value||'').replace(',','.'));const type=$('txType').value;const category=$('txCategory').value;
  if(!desc){alert(tr("Please add a description."));$('txDesc').focus();return;}if(!Number.isFinite(amount)||amount<=0){alert(tr("Please enter a valid amount greater than 0."));$('txAmount').focus();return;}
  if(!Array.isArray(data.tx))data.tx=[];let entryDate=txEditIndex===null?autoTransactionDate():(data.tx[txEditIndex].date||autoTransactionDate());let old=txEditIndex===null?null:data.tx[txEditIndex];let obj={id:(old&&old.id)||fccNewId('tx'),d:desc,a:amount,type,category,date:entryDate};
  if(txEditIndex===null)data.tx.push(obj);else{data.tx[txEditIndex]=obj;txEditIndex=null;$('txAddBtn').textContent=tr("Add")}
  if($('financeMonth'))$('financeMonth').value=entryDate.slice(0,7); fccCommit(); $('txDesc').value='';$('txAmount').value=''; try{render()}catch(e){console.error(e)} renderImmediateLists()
}
function editTx(i){let x=data.tx[i];txEditIndex=i;$('txDesc').value=x.d||'';$('txAmount').value=x.a||'';$('txType').value=x.type||'Expense';$('txCategory').value=x.category||'Other';$('txAddBtn').textContent=tr("Save changes");$('txDesc').focus()}
function addBill(){let n=$('billName').value.trim(),a=parseFloat($('billAmount').value),d=readDate('billDue');if(!n||!Number.isFinite(a)||a<=0)return;let old=billEditIndex===null?null:data.bills[billEditIndex];let obj={id:(old&&old.id)||fccNewId('bills'),n,a,d,paid:old?!!old.paid:false};if(billEditIndex===null)data.bills.push(obj);else{data.bills[billEditIndex]=obj;billEditIndex=null;$('billAddBtn').textContent=tr("Add")}$('billName').value='';$('billAmount').value='';$('billDue').value='';save()}
function toggleBill(i){
  const b=data.bills[i]; if(!b)return;
  b.paid=!b.paid;
  if(!b.id)b.id='bill_'+Date.now()+'_'+i;
  if(!Array.isArray(data.tx))data.tx=[];
  if(b.paid){
    if(!data.tx.some(t=>t.billId===b.id))data.tx.push({d:b.n,a:Number(b.a||0),type:'Expense',category:'Bills & Utilities',date:autoTransactionDate(),billId:b.id,autoBill:true});
  }else{
    data.tx=data.tx.filter(t=>!(t.autoBill&&t.billId===b.id));
  }
  save();
}
function editBill(i){let x=data.bills[i];billEditIndex=i;$('billName').value=x.n||'';$('billAmount').value=x.a||'';writeDate('billDue',x.d||'');$('billAddBtn').textContent=tr("Save changes");$('billName').focus()}
function deleteBill(i){if(confirm(tr("Delete this bill?"))){data.bills.splice(i,1);billEditIndex=null;save()}}
let editingMealKey=null;
function normalizeMeals(){if(!data.meals)data.meals={};Object.keys(data.meals).forEach(day=>{let v=data.meals[day];if(typeof v==='string')data.meals[day]={Dinner:{meal:v,notes:''}};else if(v&&v.meal)data.meals[day]={Dinner:{meal:v.meal,notes:v.notes||''}}});data.grocery=data.grocery||[]}
function mealObj(day,type){normalizeMeals();return data.meals[day]&&data.meals[day][type]||null}
function addMeal(){normalizeMeals();let day=$('mealDay').value,type=$('mealType').value,n=$('mealName').value.trim(),notes=$('mealNotes').value.trim();if(!n){alert(tr("Please add a meal."));return}let existingId='';if(editingMealKey){let [od,ot]=editingMealKey.split('|');if(data.meals[od]){existingId=(data.meals[od][ot]||{}).id||'';delete data.meals[od][ot];if(!Object.keys(data.meals[od]).length)delete data.meals[od]}}data.meals[day]=data.meals[day]||{};data.meals[day][type]={id:existingId||fccNewId('meal'),meal:n,notes};editingMealKey=null;$('mealName').value='';$('mealNotes').value='';$('mealSaveBtn').textContent=tr("Save");$('mealDay').disabled=false;$('mealType').disabled=false;save()}
function editMeal(day,type){let v=mealObj(day,type);if(!v)return;editingMealKey=day+'|'+type;$('mealDay').value=day;$('mealType').value=type;$('mealDay').disabled=true;$('mealType').disabled=true;$('mealName').value=v.meal||'';$('mealNotes').value=v.notes||'';$('mealSaveBtn').textContent=tr("Save changes");$('mealName').focus()}
function deleteMeal(day,type){normalizeMeals();if(!data.meals[day]||!data.meals[day][type])return;if(confirm(tr('Delete')+' '+tr(day)+' '+tr(type)+'?')){delete data.meals[day][type];if(!Object.keys(data.meals[day]).length)delete data.meals[day];save()}}
let editingGrocery=-1;
function addGrocery(){normalizeMeals();let item=$('groceryItem').value.trim(),qty=$('groceryQty').value.trim(),cat=$('groceryCat').value;if(!item){alert(tr("Please add an item."));return}let old=editingGrocery>=0?data.grocery[editingGrocery]:null;let obj={id:(old&&old.id)||fccNewId('grocery'),item,qty,cat,bought:false};if(editingGrocery>=0){obj.bought=!!data.grocery[editingGrocery].bought;data.grocery[editingGrocery]=obj;editingGrocery=-1;$('grocerySaveBtn').textContent=tr("Add item")}else data.grocery.push(obj);$('groceryItem').value='';$('groceryQty').value='';save()}
function toggleGrocery(i){data.grocery[i].bought=!data.grocery[i].bought;save()}
function editGrocery(i){let g=data.grocery[i];editingGrocery=i;$('groceryItem').value=g.item;$('groceryQty').value=g.qty||'';$('groceryCat').value=g.cat||'Other';$('grocerySaveBtn').textContent=tr("Save changes");$('groceryItem').focus()}
function deleteGrocery(i){if(confirm(tr("Delete")+' '+data.grocery[i].item+'?')){data.grocery.splice(i,1);editingGrocery=-1;save()}}
function clearBought(){normalizeMeals();if(data.grocery.some(g=>g.bought)&&confirm(tr("Clear all bought items?"))){data.grocery=data.grocery.filter(g=>!g.bought);save()}}

let activeFinPanel='transactions';

function syncFinancePeriod(mk){
  if(!mk) return;
  if($('billMonth')) $('billMonth').value=mk;
  if($('reportYear')) $('reportYear').value=mk.slice(0,4);
  if($('reportMonth')) $('reportMonth').value=mk.slice(5,7);
  render();
}

function monthKeyFromFinance(){
  return ($('financeMonth')&&$('financeMonth').value)
    ? $('financeMonth').value
    : localISODate().slice(0,7);
}

function autoTransactionDate(){
  const mk=monthKeyFromFinance();
  const parts=mk.split('-');
  const y=Number(parts[0]), m=Number(parts[1]);
  const now=new Date();
  let day=now.getDate();
  const lastDay=new Date(y,m,0).getDate();
  day=Math.min(day,lastDay);
  return `${parts[0]}-${parts[1]}-${String(day).padStart(2,'0')}`;
}

function setFinanceTopKpis(txList,billList){
  const inc=txList.filter(x=>x.type==='Income').reduce((s,x)=>s+Number(x.a||0),0);
  const exp=txList.filter(x=>x.type==='Expense').reduce((s,x)=>s+Number(x.a||0),0);
  const bal=inc-exp;
  const due=(billList||[]).filter(x=>!x.paid).reduce((s,x)=>s+Number(x.a||0),0);
  $('incomeKpi').textContent=money(inc);
  $('expenseKpi').textContent=money(exp);
  $('billsKpi').textContent=money(due);
  $('finBalance').textContent=money(bal);
}

function syncBillMonth(v){
  if($('financeMonth')) $('financeMonth').value=v;
  render();
}
function showFin(id,btn){
activeFinPanel=id;
if(id==='bills' && $('billMonth')) $('billMonth').value=($('financeMonth')&&$('financeMonth').value)||localISODate().slice(0,7);
document.querySelectorAll('.finpanel').forEach(x=>x.classList.remove('active'));
$('fin-'+id).classList.add('active');
document.querySelectorAll('#financeTabs button').forEach(x=>x.classList.remove('active'));
btn.classList.add('active');
if(id==='reports') renderReports(); else render();
}
function setBudget(){let c=$('budgetCat').value,a=parseFloat(String($('budgetAmount').value||'').replace(',','.'));if(!Number.isFinite(a)||a<0){alert(tr("Please enter a valid budget amount."));return}data.budgets[c]=a;$('budgetAmount').value='';save()}
let goalEditIndex=null;
function addGoal(){let n=$('goalName').value.trim(),t=parseFloat($('goalTarget').value),sv=parseFloat($('goalSaved').value||0),deadline=readDate('goalDeadline');if(!n||!Number.isFinite(t)||t<=0){alert(tr("Add a goal name and valid target."));return}let old=goalEditIndex===null?null:data.goals[goalEditIndex];let obj={id:(old&&old.id)||fccNewId('goals'),n,target:t,saved:Number.isFinite(sv)?Math.max(0,sv):0,deadline};if(goalEditIndex===null)data.goals.push(obj);else{data.goals[goalEditIndex]=obj;goalEditIndex=null;$('goalAddBtn').textContent=tr("Add Goal")}$('goalName').value='';$('goalTarget').value='';$('goalSaved').value='';$('goalDeadline').value='';save()}
function editGoal(i){let g=data.goals[i];goalEditIndex=i;$('goalName').value=g.n||'';$('goalTarget').value=g.target||'';$('goalSaved').value=g.saved||'';writeDate('goalDeadline',g.deadline||'');$('goalAddBtn').textContent=tr("Save changes");$('goalName').focus()}
function addToGoal(i){let raw=prompt(tr("Amount to add to")+' '+data.goals[i].n+':');if(raw===null)return;let a=parseFloat(String(raw).replace(',','.'));if(!Number.isFinite(a)||a<=0){alert(tr("Please enter a valid amount greater than 0."));return}data.goals[i].saved=Number(data.goals[i].saved||0)+a;save()}
function delGoal(i){if(confirm(tr("Delete this savings goal?"))){data.goals.splice(i,1);save()}}

let reportMode='monthly';
function localISODate(d=new Date()){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`}
function txDate(x){return x.date||x.dt||localISODate()}
function initReportControls(){
 const now=new Date(), years=new Set([now.getFullYear(),2026]);
 data.tx.forEach(x=>{let y=Number(txDate(x).slice(0,4));if(y)years.add(y)});data.bills.forEach(x=>{let y=Number((x.d||'').slice(0,4));if(y)years.add(y)});
 $('reportYear').innerHTML=[...years].sort((a,b)=>b-a).map(y=>`<option value="${y}">${y}</option>`).join('');
 $('reportYear').value=years.has(now.getFullYear())?String(now.getFullYear()):[...years].sort((a,b)=>b-a)[0];
 $('reportMonth').innerHTML=Array.from({length:12},(_,i)=>`<option value="${String(i+1).padStart(2,'0')}">${new Date(2000,i,1).toLocaleString(locale(),{month:'long'})}</option>`).join('');
 $('reportMonth').value=String(now.getMonth()+1).padStart(2,'0');
}
function setReportMode(mode){
reportMode=mode;
$('monthlyReport').style.display=mode==='monthly'?'block':'none';
$('annualReport').style.display=mode==='annual'?'block':'none';
$('reportMonth').style.display=mode==='monthly'?'block':'none';
$('monthlyReportBtn').classList.toggle('active',mode==='monthly');
$('annualReportBtn').classList.toggle('active',mode==='annual');
renderReports();
}
function reportCategory(x){
  const aliases={
    'Supermarket':'Groceries','Groceries & household':'Groceries',
    'Internet':'Utilities','Utilities & insurance':'Utilities',
    'Petrol':'Transport','Transport & car':'Transport',
    'School supplies':'School & Kids','School & activities':'School & Kids',
    'Mortgage / Rent':'Home','Takeaway':'Family & Personal',
    'Streaming':'Family & Personal','Family & personal':'Family & Personal'
  };
  let c=x.category||x.c||aliases[x.d]||'Other';
  c=aliases[c]||c;
  return c;
}
function donutData(entries,donutId,legendId){let total=entries.reduce((s,x)=>s+x[1],0),colors=['#738b72','#d7ad62','#cf7c68','#829ca3','#9a7d82','#8d8166','#a7b79b','#c9a87c'],angle=0,stops=[];entries.forEach((x,i)=>{let a=total?x[1]/total*360:0;stops.push(`${colors[i%colors.length]} ${angle}deg ${angle+a}deg`);angle+=a});$(donutId).style.background=entries.length?`conic-gradient(${stops.join(',')})`:'rgba(103,120,104,.12)';$(legendId).innerHTML=entries.slice(0,8).map(x=>`<div class="mini-stat"><span>● ${x[0]}</span><b>${money(x[1])}</b></div>`).join('')||`<div class="empty">${tr("No expenses for this period")}</div>`}
function syncReportPeriod(){
  if(!$('reportYear')||!$('reportMonth')) return;
  const mk=`${$('reportYear').value}-${$('reportMonth').value}`;
  if($('financeMonth')) $('financeMonth').value=mk;
  if($('billMonth')) $('billMonth').value=mk;
  render();
}
function renderReports(){if(!$('reportYear'))return;let y=+$('reportYear').value,m=$('reportMonth').value,monthKey=`${y}-${m}`,monthTx=data.tx.filter(x=>txDate(x).startsWith(monthKey)),yearTx=data.tx.filter(x=>txDate(x).startsWith(String(y)));
 let calc=arr=>{let inc=arr.filter(x=>x.type==='Income').reduce((s,x)=>s+Number(x.a||0),0),exp=arr.filter(x=>x.type==='Expense').reduce((s,x)=>s+Number(x.a||0),0);return{inc,exp,bal:inc-exp,rate:inc?Math.max(0,(inc-exp)/inc*100):0}};
 let mc=calc(monthTx),yc=calc(yearTx),monthCats={},yearCats={};
 let monthBills=data.bills.filter(x=>(x.d||'').startsWith(monthKey));
 let yearBills=data.bills.filter(x=>(x.d||'').startsWith(String(y)));
 if(activeFinPanel==='reports'){
   setFinanceTopKpis(reportMode==='annual'?yearTx:monthTx,reportMode==='annual'?yearBills:monthBills);
 }monthTx.filter(x=>x.type==='Expense').forEach(x=>monthCats[reportCategory(x)]=(monthCats[reportCategory(x)]||0)+Number(x.a||0));yearTx.filter(x=>x.type==='Expense').forEach(x=>yearCats[reportCategory(x)]=(yearCats[reportCategory(x)]||0)+Number(x.a||0));
 donutData(Object.entries(monthCats).sort((a,b)=>b[1]-a[1]),'expenseDonut','expenseLegend');
 $('monthlyIncomeKpi').textContent=money(mc.inc);
 $('monthlyExpenseKpi').textContent=money(mc.exp);
 $('monthlyBalanceKpi').textContent=money(mc.bal);
 $('monthlyRateKpi').textContent=mc.rate.toFixed(1)+'%';
 $('reportSummary').innerHTML=`<div class="mini-stat"><span>${tr('Total Income')}</span><b>${money(mc.inc)}</b></div><div class="mini-stat"><span>${tr('Total Expenses')}</span><b>${money(mc.exp)}</b></div><div class="mini-stat"><span>${tr('Balance')}</span><b>${money(mc.bal)}</b></div><div class="mini-stat"><span>${tr('Savings Rate')}</span><b>${mc.rate.toFixed(1)}%</b></div>`;
 $('annualIncome').textContent=money(yc.inc);$('annualExpenses').textContent=money(yc.exp);$('annualBalance').textContent=money(yc.bal);$('annualRate').textContent=yc.rate.toFixed(1)+'%';donutData(Object.entries(yearCats).sort((a,b)=>b[1]-a[1]),'annualDonut','annualLegend');
 let months=Array.from({length:12},(_,i)=>{let key=`${y}-${String(i+1).padStart(2,'0')}`,c=calc(data.tx.filter(x=>txDate(x).startsWith(key)));return{n:new Date(2000,i,1).toLocaleString(locale(),{month:'short'}),...c}}),max=Math.max(1,...months.map(x=>Math.max(x.inc,x.exp)));$('annualBars').innerHTML=months.map(x=>`<div class="annual-month annual-month-clear"><b>${x.n}</b><div class="annual-pair"><div class="annual-line"><span>${tr("Income")}</span><div class="annual-track"><i style="width:${x.inc/max*100}%"></i></div><strong>${money(x.inc)}</strong></div><div class="annual-line"><span>${tr("Expenses")}</span><div class="annual-track"><i style="width:${x.exp/max*100}%"></i></div><strong>${money(x.exp)}</strong></div><div class="annual-balance">Balance: <b>${money(x.bal)}</b></div></div></div>`).join('');
 let spending=months.map((x,i)=>({i,v:x.exp})),nonzero=spending.filter(x=>x.v>0),high=nonzero.length?nonzero.reduce((a,b)=>a.v>b.v?a:b):null,low=nonzero.length?nonzero.reduce((a,b)=>a.v<b.v?a:b):null,top=Object.entries(yearCats).sort((a,b)=>b[1]-a[1])[0],avg=yc.exp/12,best=months.map((x,i)=>({i,v:x.bal})).reduce((a,b)=>a.v>b.v?a:b);$('annualInsights').innerHTML=`<div class="insight"><small>${tr("Highest spending month")}</small><b>${high?months[high.i].n+' · '+money(high.v):'—'}</b></div><div class="insight"><small>${tr("Lowest spending month")}</small><b>${low?months[low.i].n+' · '+money(low.v):'—'}</b></div><div class="insight"><small>${tr("Top expense category")}</small><b>${top?top[0]+' · '+money(top[1]):'—'}</b></div><div class="insight"><small>${tr("Average monthly expenses")}</small><b>${money(avg)}</b></div><div class="insight"><small>${tr("Best savings month")}</small><b>${months[best.i].n+' · '+money(best.v)}</b></div>`;
 let paid=data.bills.filter(x=>(x.d||'').startsWith(String(y))&&x.paid),unpaid=data.bills.filter(x=>(x.d||'').startsWith(String(y))&&!x.paid),goalSaved=data.goals.reduce((s,g)=>s+Number(g.saved||0),0),goalTargets=data.goals.reduce((s,g)=>s+Number(g.target||0),0);$('annualExtra').innerHTML=`<div class="mini-stat"><span>${tr("Bills Paid (Year)")}</span><b>${paid.length}</b></div><div class="mini-stat"><span>${tr("Bills Due / Unpaid (Year)")}</span><b>${unpaid.length}</b></div><div class="mini-stat"><span>${tr("Savings Goals")}</span><b>${money(goalSaved)} / ${money(goalTargets)}</b></div><div class="mini-stat"><span>${tr("Goal Progress")}</span><b>${goalTargets?(goalSaved/goalTargets*100).toFixed(1):'0.0'}%</b></div>`;
}

function renderImmediateLists(){
  try{
    if($('taskList')) $('taskList').innerHTML=data.tasks.length?data.tasks.map((x,i)=>`<div class="row"><span><b>${x.done?'✓ ':''}${x.t}</b><br><span class="badge">${tr(x.p)} · ${fmt(x.d)}</span>${x.notes?`<br><small>${x.notes}</small>`:''}</span><span><button class="ghost" onclick="toggleTask(${i})">${tr(x.done?'Reopen':'Done')}</button> <button class="ghost" onclick="editTask(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="del('tasks',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("All clear ✓")}</div>`;
    if($('calendarRows')) $('calendarRows').innerHTML=data.events.length?data.events.map((x,i)=>`<div class="row"><span><b>${x.t}</b><br><small>${fmt(x.d)} ${x.time||''}</small>${x.notes?`<br><small>${x.notes}</small>`:''}</span><span><button class="ghost" onclick="editEvent(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="del('events',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No events yet")}</div>`;
    if($('cleanRows')) $('cleanRows').innerHTML=data.cleaning.length?data.cleaning.map((x,i)=>`<div class="row"><span><b>${x.t}</b><div class="home-meta">${tr(x.f||'')}${cleanScheduleFromOld(x)?' · '+cleanScheduleFromOld(x):''}${x.person?' · '+x.person:''}</div>${x.notes?`<small>${x.notes}</small>`:''}</span><span class="home-actions"><button class="ghost" onclick="completeCleaning(${i})">${x.done?'↩ Reopen':'✓ Done'}</button><button class="ghost" onclick="editCleaning(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('cleaning',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No cleaning tasks yet")}</div>`;
    if($('careRows')) $('careRows').innerHTML=data.care.length?data.care.map((x,i)=>`<div class="row"><span><b>${x.t}</b><div class="home-meta">${tr(x.freq||'One-off')}${x.d?' · '+tr('Next:')+' '+fmt(x.d):''}${x.last?' · '+tr('Last serviced:')+' '+fmt(x.last):''}</div>${x.provider?`<small>${tr('Provider:')} ${x.provider}</small><br>`:''}${Number(x.cost||0)?`<small>${tr('Cost:')} ${money(x.cost)}</small><br>`:''}${x.notes?`<small>${x.notes}</small>`:''}</span><span class="home-actions"><select class="ghost" onchange="setCareStatus(${i},this.value)"><option${x.s==='To do'?' selected':''}>${tr("To do")}</option><option${x.s==='Booked'?' selected':''}>${tr("Booked")}</option><option${x.s==='Done'?' selected':''}>${tr("Done")}</option></select><button class="ghost" onclick="editCare(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('care',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No maintenance items yet")}</div>`;
    if($('invRows')) $('invRows').innerHTML=data.inventory.length?data.inventory.map((x,i)=>`<div class="row"><span><b>${x.n}</b><div class="home-meta">${x.purchase?tr('Purchased:')+' '+fmt(x.purchase):''}${x.warranty?' · '+tr('Warranty:')+' '+fmt(x.warranty):''}</div>${x.model?`<small>${x.model}</small>`:''}${x.notes?`<br><small>${x.notes}</small>`:''}</span><span class="home-actions"><button class="ghost" onclick="editInventory(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('inventory',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No inventory items yet")}</div>`;

    const fm=($('financeMonth')&&$('financeMonth').value)||localISODate().slice(0,7);
    if($('txRows')){let a=data.tx.map((x,i)=>({x,i})).filter(o=>txDate(o.x).startsWith(fm));$('txRows').innerHTML=a.length?a.map(({x,i})=>`<div class="row"><span>${x.d}<br><small>${fmt(txDate(x))}</small><br><span class="badge">${tr(x.type)}${x.category?' · '+tr(x.category):''}</span></span><span><b class="${x.type==='Expense'?'tx-expense-amount':'tx-income-amount'}">${x.type==='Expense'?'-':'+'}${money(x.a)}</b><br><button class="ghost" onclick="editTx(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="del('tx',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No income or expenses for this month")}</div>`;}
    const bm=($('billMonth')&&$('billMonth').value)||fm;
    if($('billRows')){let a=data.bills.map((x,i)=>({x,i})).filter(o=>(o.x.d||'').startsWith(bm));$('billRows').innerHTML=a.length?a.map(({x,i})=>`<div class="row"><span>${x.n}<br><small>${fmt(x.d)}</small></span><span><b>${money(x.a)}</b><br><button class="ghost" onclick="toggleBill(${i})">${tr(x.paid?'Paid ✓':'Mark paid')}</button> <button class="ghost" onclick="editBill(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="deleteBill(${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No bills for this month")}</div>`;}
  }catch(e){console.error('Immediate list render failed',e)}
}
function persistAndRender(){
  data=normalizeFCCData(data);
  localStorage.setItem(KEY,JSON.stringify(data));
  try{syncDashboardControls();updateDateFieldPlaceholders()}catch(e){console.error('Header sync failed',e)}
  try{render()}catch(e){console.error('Full render failed',e)}
  renderImmediateLists();
}

function render(){syncDashboardControls();updateDateFieldPlaceholders();
let fm=$('financeMonth')&&$('financeMonth').value?$('financeMonth').value:(($('datePick')&&$('datePick').value)?$('datePick').value.slice(0,7):localISODate().slice(0,7));
if($('financeMonth')&&!$('financeMonth').value)$('financeMonth').value=fm;
let financeTx=data.tx.filter(x=>txDate(x).startsWith(fm));
let income=financeTx.filter(x=>x.type==='Income').reduce((s,x)=>s+Number(x.a||0),0),exp=financeTx.filter(x=>x.type==='Expense').reduce((s,x)=>s+Number(x.a||0),0),due=data.bills.filter(x=>(x.d||'').startsWith(fm)&&!x.paid).reduce((s,x)=>s+Number(x.a||0),0),bal=income-exp,rate=income?Math.max(0,(bal/income*100)):0;$('taskCount').textContent=data.tasks.filter(x=>!x.done).length;$('billTotal').textContent=money(due);$('balance').textContent=money(bal);$('savingRate').textContent=rate.toFixed(1)+'%';
if(activeFinPanel!=='reports'){
  let fmBills=data.bills.filter(x=>(x.d||'').startsWith(fm));
  setFinanceTopKpis(financeTx,fmBills);
}
$('taskList').innerHTML=data.tasks.length?data.tasks.map((x,i)=>`<div class="row" style="opacity:${x.done?.55:1}"><span><b>${x.done?'✓ ':''}${x.t}</b><br><span class="badge">${tr(x.p)} · ${fmt(x.d)}</span>${x.notes?`<br><small>${x.notes}</small>`:''}</span><span><button class="ghost" onclick="toggleTask(${i})">${tr(x.done?'Reopen':'Done')}</button> <button class="ghost" onclick="editTask(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="del('tasks',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("All clear ✓")}</div>`;
let ev=[...data.events].sort((a,b)=>((a.d||'')+(a.time||'')).localeCompare((b.d||'')+(b.time||'')));$('calendarRows').innerHTML=ev.length?ev.map(x=>{let i=data.events.indexOf(x);return `<div class="row"><span><b>${x.t}</b><br><small>${fmt(x.d)} ${x.time||''}</small>${x.notes?`<br><small>${x.notes}</small>`:''}</span><span><button class="ghost" onclick="editEvent(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="del('events',${i})">${tr("Delete")}</button></span></div>`}).join(''):`<div class="empty">${tr("No events yet")}</div>`;let today=localISODate(),end=new Date(today+'T12:00:00');end.setDate(end.getDate()+6);let endISO=localISODate(end),upcoming=ev.filter(x=>x.d&&x.d>=today&&x.d<=endISO);$('week').innerHTML=upcoming.slice(0,5).map(x=>`<div class="row"><span>${x.t}</span><span class="pill">${fmt(x.d)} ${x.time||''}</span></div>`).join('')||`<div class="empty">${tr("No events in the next 7 days")}</div>`;
let hcToday=localISODate(),hcTodayD=new Date(hcToday+'T12:00:00'),hcIn30=new Date(hcTodayD);hcIn30.setDate(hcIn30.getDate()+30);let hcIn30s=localISODate(hcIn30);
let activeCare=data.care.filter(x=>x.s!=='Done'),activeClean=data.cleaning.filter(x=>!x.done);let dueDates=activeCare.map(x=>x.d).filter(Boolean);$('homeOverdue').textContent=dueDates.filter(d=>d<hcToday).length;$('homeDueSoon').textContent=dueDates.filter(d=>d>=hcToday&&d<=hcIn30s).length;$('homeCompleted').textContent=[...data.care.filter(x=>x.last&&x.last.slice(0,7)===hcToday.slice(0,7)),...data.cleaning.filter(x=>x.last&&x.last.slice(0,7)===hcToday.slice(0,7))].length;$('homeWarranty').textContent=data.inventory.filter(x=>x.warranty&&x.warranty>=hcToday&&x.warranty<=hcIn30s).length;
$('cleanRows').innerHTML=data.cleaning.length?data.cleaning.map((x,i)=>`<div class="row" style="opacity:${x.done?.55:1}"><span><b>${x.done?'✓ ':''}${x.t}</b><div class="home-meta">${tr(x.f)}${cleanScheduleFromOld(x)?' · '+cleanScheduleFromOld(x):''}${x.person?' · '+x.person:''}</div>${x.notes?`<small>${x.notes}</small>`:''}</span><span class="home-actions"><button class="ghost" onclick="completeCleaning(${i})">${x.done?'↩ Reopen':'✓ Done'}</button><button class="ghost" onclick="editCleaning(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('cleaning',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No cleaning tasks yet")}</div>`;
let careSorted=[...data.care].sort((a,b)=>{if((a.s==='Done')!==(b.s==='Done'))return a.s==='Done'?1:-1;return(a.d||'9999').localeCompare(b.d||'9999')});$('careRows').innerHTML=careSorted.length?careSorted.map(x=>{let i=data.care.indexOf(x),hist=Array.isArray(x.history)?x.history:[];return`<div class="row" style="opacity:${x.s==='Done'?.55:1}"><span><b>${x.s==='Done'?'✓ ':''}${x.t}</b><div class="home-meta">${tr(x.freq||'One-off')}${x.d?' · '+tr('Next:')+' '+fmt(x.d):''}${x.last?' · '+tr('Last serviced:')+' '+fmt(x.last):''}</div>${x.provider?`<small>${tr('Provider:')} ${x.provider}</small><br>`:''}${Number(x.cost||0)?`<small>${tr('Cost:')} ${money(x.cost)}</small><br>`:''}${x.notes?`<small>${x.notes}</small>`:''}${hist.length?`<details><summary>Service history (${hist.length})</summary>${hist.slice().reverse().map(h=>`<small>${fmt(h.date)}${h.provider?' · '+h.provider:''}${Number(h.cost||0)?' · '+money(h.cost):''}</small><br>`).join('')}</details>`:''}</span><span class="home-actions"><select class="ghost" onchange="setCareStatus(${i},this.value)"><option${x.s==='To do'?' selected':''}>${tr("To do")}</option><option${x.s==='Booked'?' selected':''}>${tr("Booked")}</option><option${x.s==='Done'?' selected':''}>${tr("Done")}</option></select><button class="ghost" onclick="editCare(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('care',${i})">${tr("Delete")}</button></span></div>`}).join(''):`<div class="empty">${tr("No maintenance items yet")}</div>`;
$('invRows').innerHTML=data.inventory.length?data.inventory.map((x,i)=>`<div class="row"><span><b>${x.n}</b><div class="home-meta">${x.purchase?tr('Purchased:')+' '+fmt(x.purchase):''}${x.warranty?' · '+tr('Warranty:')+' '+fmt(x.warranty):''}</div>${x.model?`<small>${x.model}</small>`:''}${x.notes?`<br><small>${x.notes}</small>`:''}</span><span class="home-actions"><button class="ghost" onclick="editInventory(${i})">${tr("Edit")}</button><button class="ghost danger" onclick="del('inventory',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No inventory items yet")}</div>`;
let priorityTasks=data.tasks.filter(x=>!x.done).sort((a,b)=>(a.p==='High'?0:1)-(b.p==='High'?0:1)).slice(0,2);let homeReminders=[...activeCare.map(x=>({t:x.t,d:x.d,icon:'🔧'})),...data.inventory.filter(x=>x.warranty&&x.warranty>=hcToday&&x.warranty<=hcIn30s).map(x=>({t:x.n+' '+tr('warranty'),d:x.warranty,icon:'📦'}))].filter(x=>x.d).sort((a,b)=>a.d.localeCompare(b.d)).slice(0,3);$('reminders').innerHTML=[...priorityTasks.map(x=>`<div class="row"><span>✓ ${x.t}</span><span class="pill">${tr(x.p)}${x.d?' · '+fmt(x.d):''}</span></div>`),...data.bills.filter(x=>!x.paid).slice(0,1).map(x=>`<div class="row"><span>💧 ${x.n}</span><span class="pill">${fmt(x.d)}</span></div>`),...homeReminders.map(x=>`<div class="row"><span>${x.icon} ${x.t}</span><span class="pill">${fmt(x.d)}</span></div>`)].join('');
let visibleTx=data.tx.map((x,i)=>({x,i})).filter(o=>txDate(o.x).startsWith(fm));
$('txRows').innerHTML=visibleTx.length?visibleTx.map(({x,i})=>`<div class="row"><span>${x.d}<br><small>${fmt(txDate(x))}</small><br><span class="badge">${tr(x.type)}${x.category?' · '+tr(x.category):''}</span></span><span><b class="${x.type==='Expense'?'tx-expense-amount':'tx-income-amount'}">${x.type==='Expense'?'-':'+'}${money(x.a)}</b><br><button class="ghost" onclick="editTx(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="del('tx',${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No income or expenses for this month")}</div>`;
let bm=($('billMonth')&&$('billMonth').value)||fm;if($('billMonth')&&!$('billMonth').value)$('billMonth').value=bm;
let visibleBills=data.bills.map((x,i)=>({x,i})).filter(o=>(o.x.d||'').startsWith(bm));
$('billRows').innerHTML=visibleBills.length?visibleBills.map(({x,i})=>`<div class="row"><span>${x.n}<br><small>${fmt(x.d)}</small></span><span><b>${money(x.a)}</b><br><button class="ghost" onclick="toggleBill(${i})">${tr(x.paid?'Paid ✓':'Mark paid')}</button> <button class="ghost" onclick="editBill(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="deleteBill(${i})">${tr("Delete")}</button></span></div>`).join(''):`<div class="empty">${tr("No bills for this month")}</div>`;
if(activeFinPanel==='bills') setFinanceTopKpis(financeTx,visibleBills.map(o=>o.x));
let days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],types=['Breakfast','Lunch','Dinner','Snack'];normalizeMeals();$('mealRows').innerHTML=days.map(d=>{let slots=types.map(t=>{let v=mealObj(d,t);return `<div class="meal-slot"><div class="meal-kind">${tr(t)}</div>${v?`<div class="meal-content"><div class="meal-name">${v.meal}</div>${v.notes?`<small class="meal-notes">${v.notes}</small>`:''}</div><div class="meal-actions"><button class="ghost" onclick="editMeal('${d}','${t}')">${tr("Edit")}</button><button class="ghost danger" onclick="deleteMeal('${d}','${t}')">${tr("Delete")}</button></div>`:`<div class="meal-empty">—</div>`}</div>`}).join('');return `<div class="meal-day" style="margin:18px 0 6px"><h3 style="margin:0">${tr(d)}</h3>${slots}</div>`}).join('');let todayMealDay=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date().getDay()],todayMeals=types.map(t=>({t,v:mealObj(todayMealDay,t)})).filter(o=>o.v);$('mealPreview').innerHTML=todayMeals.map(o=>`<div class="row"><b>${tr(o.t)}</b><span>${o.v.meal}</span></div>`).join('')||`<div class="empty">${tr("No meals planned for today")}</div>`;$('groceryRows').innerHTML=data.grocery.map((g,i)=>`<div class="row" style="opacity:${g.bought?.55:1}"><span><button class="ghost" onclick="toggleGrocery(${i})">${g.bought?'✓':'○'}</button> <b style="${g.bought?'text-decoration:line-through':''}">${g.item}</b><br><small>${tr(g.cat)}${g.qty?' · '+g.qty:''}</small></span><span><button class="ghost" onclick="editGrocery(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="deleteGrocery(${i})">${tr("Delete")}</button></span></div>`).join('')||`<div class="empty">${tr("Your grocery list is empty")}</div>`;let cats=Object.keys(data.budgets);let spent={};
const normalizeBudgetCategory=x=>{
  let c=x.category||FCC_CATEGORY_MAP[x.d]||'Other';
  const aliases={'Transport & car':'Transport','Family & personal':'Family & Personal','School & activities':'School & Kids','Groceries & household':'Groceries','Utilities & insurance':'Utilities','Bills & Utilities':'Utilities'};
  c=aliases[c]||c;
  return cats.includes(c)?c:'Other';
};
financeTx.filter(x=>x.type==='Expense').forEach(x=>{let c=normalizeBudgetCategory(x);spent[c]=(spent[c]||0)+Number(x.a||0)});$('budget').innerHTML=cats.slice(0,4).map(c=>{let lim=Number(data.budgets[c]||0),v=spent[c]||0,p=lim?Math.min(100,v/lim*100):(v>0?100:0),label=lim?p.toFixed(0)+'%':(v>0?'Over':'Not set');return `<div class="row"><span>${c}</span><b>${tr(label)}</b></div><div class="bar"><i style="width:${p}%"></i></div>`}).join('');$('budgetRows').innerHTML=cats.map(c=>{let lim=Number(data.budgets[c]||0),v=spent[c]||0,diff=lim-v,p=lim?Math.min(100,v/lim*100):0,status=!lim?'Not set':v>lim?'Over budget':p>=80?'Watch':'On track',remaining=!lim?'Set a budget':diff>=0?`${money(diff)} left`:`${money(Math.abs(diff))} over`;return `<div class="row"><span><b>${c}</b><br><small>${money(v)} spent of ${money(lim)}</small><div class="progress"><i style="width:${p}%"></i></div></span><span><span class="pill">${tr(status)}</span><br><small>${tr(remaining)}</small></span></div>`}).join('');$('goalRows').innerHTML=data.goals.length?data.goals.map((g,i)=>{let saved=Number(g.saved||0),target=Number(g.target||0),p=target?Math.min(100,saved/target*100):0,left=Math.max(0,target-saved),done=saved>=target;return `<div class="goal"><strong>${g.n}</strong><div class="mini-stat"><span>${tr("Saved")}</span><b>${money(saved)}</b></div><div class="mini-stat"><span>${tr("Target")}</span><b>${money(target)}</b></div>${g.deadline?`<div class="mini-stat"><span>${tr("Target date")}</span><b>${fmt(g.deadline)}</b></div>`:''}<div class="mini-stat"><span>${tr(done?'Status':'Still needed')}</span><b>${done?tr('Goal reached ✓'):money(left)}</b></div><div class="progress"><i style="width:${p}%"></i></div><div class="row"><span class="pill">${p.toFixed(0)}%</span><span><button class="ghost" onclick="addToGoal(${i})">${tr("+ Add savings")}</button> <button class="ghost" onclick="editGoal(${i})">${tr("Edit")}</button> <button class="ghost danger" onclick="delGoal(${i})">${tr("Delete")}</button></span></div></div>`}).join(''):`<div class="empty">${tr("No savings goals yet")}</div>`;let entries=Object.entries(spent).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]),total=entries.reduce((s,x)=>s+x[1],0),colors=['#738b72','#d7ad62','#cf7c68','#829ca3','#9a7d82','#8d8166','#a7b79b','#c9a87c'],angle=0,stops=[];entries.forEach((x,i)=>{let a=total?x[1]/total*360:0;stops.push(`${colors[i%colors.length]} ${angle}deg ${angle+a}deg`);angle+=a});$('expenseDonut').style.background=entries.length?`conic-gradient(${stops.join(',')})`:'rgba(103,120,104,.12)';$('expenseLegend').innerHTML=entries.slice(0,7).map((x,i)=>`<div class="mini-stat"><span>● ${x[0]}</span><b>${money(x[1])}</b></div>`).join('')||`<div class="empty">${tr("Add expenses to see your breakdown")}</div>`;let budgetTotal=cats.reduce((s,c)=>s+Number(data.budgets[c]||0),0),budgetLeft=budgetTotal-exp,goalSaved=data.goals.reduce((s,g)=>s+Number(g.saved||0),0),goalTargets=data.goals.reduce((s,g)=>s+Number(g.target||0),0);renderReports()}
function applyFamilyName(){
  const name=(localStorage.getItem('fccFamilyName')||'').trim()||tr('Our Home');
  const brand=document.querySelector('.brand');
  if(brand){const small=brand.querySelector('small');brand.childNodes[0].nodeValue=name+' ♥';if(small)brand.appendChild(small)}
  const homeName=$('homeName'); if(homeName)homeName.textContent=name;
  const tag=$('tag'); if(tag)tag.textContent=tr("Our Home ♥ Our Plan ♥ Our Happy Life");
  if($('familyName'))$('familyName').value=(localStorage.getItem('fccFamilyName')||'');
}
function settingsFlash(msg){const el=$('backupStatus');if(!el)return;el.style.display='block';el.className='settings-saved';el.textContent=msg;clearTimeout(window._fccSettingsTimer);window._fccSettingsTimer=setTimeout(()=>{el.style.display='none'},3500)}
function saveFamilySettings(){localStorage.setItem('fccFamilyName',($('familyName').value||'').trim());applyFamilyName();settingsFlash(tr("✓ Family settings saved"))}
function syncSettingsControls(){
 if($('settingsCurrency'))$('settingsCurrency').value=$('currency').value;
 if($('settingsDateFmt'))$('settingsDateFmt').value=$('datefmt').value;
 applyFamilyName();
}
setTimeout(()=>{
 syncSettingsControls();
 if($('settingsCurrency'))$('settingsCurrency').onchange=()=>{$('currency').value=$('settingsCurrency').value;localStorage.setItem('fccCurrency',$('currency').value);render();settingsFlash(tr("✓ Currency saved"))};
 if($('settingsDateFmt'))$('settingsDateFmt').onchange=()=>{$('datefmt').value=$('settingsDateFmt').value;localStorage.setItem('fccDateFmt',$('datefmt').value);updateLiveDateSelector();updateDateFieldPlaceholders();render();settingsFlash(tr("✓ Date format saved"))};
},0);
const _fccCurrencyChange=$('currency').onchange;
$('currency').onchange=()=>{if(_fccCurrencyChange)_fccCurrencyChange();syncSettingsControls()};
const _fccDateChange=$('datefmt').onchange;
$('datefmt').onchange=()=>{if(_fccDateChange)_fccDateChange();syncSettingsControls()};
function fccBackupSettings(){return {
 familyName:localStorage.getItem('fccFamilyName')||'',userName:localStorage.getItem('fccUserName')||'',
 currency:localStorage.getItem('fccCurrency')||'EUR',dateFormat:localStorage.getItem('fccDateFmt')||'eu',
 themeMode:localStorage.getItem('fccThemeMode')||'auto',seasonTheme:localStorage.getItem('fccSeasonTheme')||''
}}
function fccRestoreBackupSettings(settings){
 if(!settings||typeof settings!=='object')return;
 const keys={familyName:'fccFamilyName',userName:'fccUserName',currency:'fccCurrency',dateFormat:'fccDateFmt',themeMode:'fccThemeMode',seasonTheme:'fccSeasonTheme'};
 Object.keys(keys).forEach(name=>{if(typeof settings[name]==='string')localStorage.setItem(keys[name],settings[name])});
}
function importDataFile(input){
 const file=input.files&&input.files[0]; if(!file)return;
 const reader=new FileReader(); reader.onload=()=>{try{
   const parsed=JSON.parse(reader.result);
   if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Invalid backup');
   const isEnvelope=parsed.format==='family-command-center-backup'&&parsed.data&&typeof parsed.data==='object'&&!Array.isArray(parsed.data);
   if(isEnvelope&&Number(parsed.schemaVersion||0)>FCC_SCHEMA_VERSION)throw new Error('This backup was created by a newer app version');
   const importedData=isEnvelope?parsed.data:parsed;
   const required=['tasks','events','care','tx','bills'];
   if(!required.every(k=>Array.isArray(importedData[k])))throw new Error('This is not a Family Command Center backup');
   if(!confirm(tr("Import this backup? Current app data will be replaced."))){input.value='';return}
   data=normalizeFCCData(importedData);localStorage.setItem(KEY,JSON.stringify(data));
   if(isEnvelope)fccRestoreBackupSettings(parsed.settings);
   themeMode=localStorage.getItem('fccThemeMode')||'auto';currentTheme=localStorage.getItem('fccSeasonTheme')||'spring';
   $('currency').value=localStorage.getItem('fccCurrency')||'EUR';$('datefmt').value=localStorage.getItem('fccDateFmt')||'eu';
   applyFamilyName();buildThemeGallery();syncSettingsControls();render();settingsFlash(tr("✓ Backup imported successfully"));input.value='';
 }catch(e){console.error('Backup import failed',e);alert(tr("Could not import this backup. Please choose a valid Family Command Center backup file."));input.value=''}};reader.readAsText(file);
}

function freshFCCData(){return {tasks:[],events:[],care:[],tx:[],bills:[],meals:{},grocery:[],cleaning:[],inventory:[],goals:[],budgets:{Groceries:0,Utilities:0,Transport:0,'School & Kids':0,Home:0,'Family & Personal':0,Other:0}}}
function finishOnboarding(sample){
 const home=($('obHome').value||'').trim();
 const user=($('obUser').value||'').trim();
 if(!home){alert(tr("Please enter your Family / Home name."));$('obHome').focus();return}
 if(!user){alert(tr("Please enter your name."));$('obUser').focus();return}
 const cur=$('obCurrency').value||'EUR',fmt=$('obDate').value||'eu',th=$('obTheme').value||'auto';
 try{
   localStorage.setItem('fccFamilyName',home);
   localStorage.setItem('fccUserName',user);
   localStorage.setItem('fccCurrency',cur);
   localStorage.setItem('fccDateFmt',fmt);
   if(sample){
     data=structuredClone(demo);
     data.budgets={Groceries:900,Utilities:700,Transport:450,'School & Kids':500,Home:1600,'Family & Personal':400,Other:250};
     data.goals=[{n:'Emergency Fund',target:5000,saved:1800,deadline:''},{n:'Family Holiday',target:2500,saved:650,deadline:''}];
   }else{
     // The user explicitly chose a new Command Center: begin with a clean data set.
     // Merely opening/reopening the file never clears anything.
     data=freshFCCData();
   }
   data=normalizeFCCData(data);localStorage.setItem(KEY,JSON.stringify(data));
   if(th==='auto'){
     localStorage.setItem('fccThemeMode','auto');
     localStorage.removeItem('fccSeasonTheme');
   }else{
     localStorage.setItem('fccThemeMode','manual');
     localStorage.setItem('fccSeasonTheme',th);
   }
   // Set this LAST: only a fully saved setup may unlock the app.
   localStorage.setItem(FCC_ONBOARD_KEY,'1');
   // Reload into the normal boot path instead of trying to manually unwind the onboarding UI.
   window.location.reload();
 }catch(err){
   console.error('Onboarding save failed',err);
   alert(tr("Could not start your Command Center. Please try again."));
 }
}
function initFirstLaunch(){
 const complete=localStorage.getItem(FCC_ONBOARD_KEY)==='1';
 if(complete){
   document.body.classList.remove('fcc-booting','fcc-first-launch');
   $('onboarding').classList.remove('show');
   $('onboarding').style.display='none';
   return false;
 }
 // A new build/version gets its own onboarding gate. Old profile data is NOT used to skip it.
 // Nothing is deleted merely by opening the file. Data changes only after the user presses Start/Preview.
 $('currency').value=localStorage.getItem('fccCurrency')||'EUR'; $('datefmt').value=localStorage.getItem('fccDateFmt')||'eu';
 $('obCurrency').value=$('currency').value; $('obDate').value=$('datefmt').value; $('obTheme').value='auto';
 $('obHome').value=''; $('obUser').value='';
 document.body.classList.add('fcc-first-launch');
 document.body.classList.remove('fcc-booting');
 $('onboarding').classList.add('show');
 $('onboarding').style.display='flex';
 const app=document.querySelector('.app'); if(app)app.style.display='none';
 return true;
}

const FCC_IS_FIRST_LAUNCH=initFirstLaunch();
if(!FCC_IS_FIRST_LAUNCH) applyFamilyName();
initReportControls();if($('financeMonth')){const mk=$('financeMonth').value||localISODate().slice(0,7);$('financeMonth').value=mk;if($('billMonth'))$('billMonth').value=mk;if($('reportYear'))$('reportYear').value=mk.slice(0,4);if($('reportMonth'))$('reportMonth').value=mk.slice(5,7);}function exportData(){
 let payload='';
 try{
  data=normalizeFCCData(data);
  const backup={format:'family-command-center-backup',schemaVersion:FCC_SCHEMA_VERSION,appVersion:(document.querySelector('meta[name="theme-version"]')||{}).content||'',exportedAt:new Date().toISOString(),sourceKey:KEY,settings:fccBackupSettings(),data};
  payload=JSON.stringify(backup,null,2);
  localStorage.setItem(KEY,JSON.stringify(data));
  // Android/Samsung file pickers commonly hide .json files. Store the JSON
  // envelope as a plain-text .txt backup so it remains visible everywhere.
  const blob=new Blob([payload],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download='family-command-center-backup-'+localISODate()+'.txt';
  a.style.display='none';
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{try{URL.revokeObjectURL(url)}catch(e){};try{a.remove()}catch(e){}},1500);
  settingsFlash(tr("✓ Backup export started — check your Downloads"));
 }catch(e){
  console.error('Backup export failed',e);
  try{
   const fallback='data:text/plain;charset=utf-8,'+encodeURIComponent(payload);
   const a=document.createElement('a');a.href=fallback;a.download='family-command-center-backup-'+localISODate()+'.txt';document.body.appendChild(a);a.click();a.remove();
   settingsFlash(tr("✓ Backup export started — check your Downloads"));
  }catch(err){alert(tr("Could not export the backup in this browser."));}
 }
}function resetDemo(){if(confirm(tr("Load sample data? Current app data will be replaced."))){data=structuredClone(demo);data.budgets={Groceries:900,Utilities:700,Transport:450,'School & Kids':500,Home:1600,'Family & Personal':400,Other:250};data.goals=[{n:'Emergency Fund',target:5000,saved:1800},{n:'Family Holiday',target:2500,saved:650}];save();settingsFlash(tr("✓ Sample data loaded"))}}updateCleanScheduleOptions();


function enableNativeDatePickers(){
 document.querySelectorAll('input[type="date"]').forEach(el=>{
   const open=()=>{try{if(typeof el.showPicker==='function')el.showPicker()}catch(e){}};
   el.addEventListener('click',open);
 });
}

function setupKeyboardFlow(){
 const forms=[
  [['txDesc','txAmount','txType','txCategory'],'txAddBtn'],
  [['billName','billAmount','billDue'],'billAddBtn'],
  [['goalName','goalTarget','goalSaved','goalDeadline'],'goalAddBtn'],
  [['careTitle','careLast','careStatus','careFreq','careDue','careProvider','careCost','careNotes'],'careAddBtn']
 ];
 forms.forEach(([ids,btnId])=>ids.forEach((id,idx)=>{let el=$(id);if(!el)return;el.setAttribute('enterkeyhint',idx===ids.length-1?'go':'next');el.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();if(idx<ids.length-1){let nx=$(ids[idx+1]);if(nx)nx.focus()}else{let b=$(btnId);if(b)b.click()}})}));
 ['obHome','obUser'].forEach((id,idx)=>{let el=$(id);if(el)el.setAttribute('enterkeyhint','next')});
}
setTimeout(()=>{setupKeyboardFlow();enableNativeDatePickers();syncDashboardControls()},0);
window.addEventListener('pageshow',()=>{syncDashboardControls();enableNativeDatePickers();});
if(!FCC_IS_FIRST_LAUNCH){render();}else{syncDashboardControls();}

Object.assign(window, { addBill, addEvent, addGoal, addGrocery, addMeal, addTask, addToGoal, addTx, chooseTheme, clearBought, completeCleaning, del, delGoal, deleteBill, deleteGrocery, deleteMeal, editBill, editCare, editCleaning, editEvent, editGoal, editGrocery, editInventory, editMeal, editTask, editTx, exportData, finishOnboarding, importDataFile, resetDemo, saveCare, saveCleaning, saveFamilySettings, saveInventory, setBudget, setCareStatus, setReportMode, setThemeMode, showFin, syncBillMonth, syncFinancePeriod, syncReportPeriod, toggleBill, toggleGrocery, toggleTask, updateCleanScheduleOptions });
function updateNavigationLanguage() {
  const buttons = document.querySelectorAll('#nav button');
  pages.forEach(([,label],i) => {
    const split = label.indexOf(' ') + 1;
    if (buttons[i]) buttons[i].textContent = label.slice(0,split)+tr(label.slice(split));
  });
}
updateNavigationLanguage();
window.fccLocalTranslate = tr;
document.dispatchEvent(new Event('fcc-language-change'));
})();
