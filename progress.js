const paint=(...args)=>require('./views').paint(...args);
'use strict';
const names={score:'Category improvement',core:'Loan difficulty · application',expanded:'Loan difficulty · expanded',external:'Loan difficulty · external scores',card:'Card default · full',card_ratio:'Card default · ratios'};
const bands=['Poor','Standard','Good'];
const idx=m=>Number(m.slice(0,4))*12+Number(m.slice(5))-1;
const month=n=>String(Math.floor(n/12))+'-'+String(n%12+1).padStart(2,'0');
const nowMonth=()=>{const d=new Date();return month(12*d.getFullYear()+d.getMonth())};
const short=m=>new Date(m+'-01T12:00:00').toLocaleDateString('en-GB',{month:'short',year:'2-digit'});
const date=t=>new Date(t).toLocaleString('en-GB',{year:'2-digit',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const pct=n=>(n*100).toFixed(2)+'%';
const pp=n=>(n>=0?'+':'')+n.toFixed(2)+' pp';
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const tile=(label,value,sub)=>'<div class="progressTile">'+label+'<b>'+value+'</b><span>'+sub+'</span></div>';
function example(){
 const end=idx(nowMonth()),history=[[0,11,432],[0,7,410],[1,4,378],[1,0,354],[1,1,343],[1,-1,301]];
 const months=history.map(([band,delay,useTenths],i)=>({month:month(end-5+i),band,delay,useTenths}));
 const rows=[];
 const shapes=[[13,16,9,12,11,15],[14,11,12,9,10,8],[12,13,11,10,10,9],[22,14,12,13,12,11],[26,22,25,23,21,19],[28,24,25,20,23,22]];
 Object.keys(names).forEach((model,m)=>months.forEach(({month},i)=>rows.push({model,at:Date.parse(month+'-01T09:00:00'),original:shapes[m][i]/100,candidate:(shapes[m][i]+[1.1,-1,1.6,-.9,.6,-1.4][i])/100})));
 return {months,rows}
}
function summarise(data){
 const rows=[...data].sort((a,b)=>idx(a.month)-idx(b.month));
 if(!rows.length)return null;
 const first=rows[0],last=rows.at(-1);
 return {first,last,ontime:rows.filter(x=>x.delay<=0).length,gaps:idx(last.month)-idx(first.month)+1-rows.length,change:(last.useTenths-first.useTenths)/10,move:last.band-first.band}
}
function trends(rows,model){
 return rows.filter(x=>x.model===model).sort((a,b)=>a.at-b.at)
}
function plot(data,group){
 const category=group==='band',use=group==='use',risk=group==='risk';
 const x0=category?88:54,W=570-x0,len=data.length,span=risk?len-1:idx(data.at(-1).month)-idx(data[0].month);
 const x=i=>span?x0+W*(risk?i:idx(data[i].month)-idx(data[0].month))/span:x0+W/2;
 const top=category?2:use?100:Math.min(100,Math.max(10,10*Math.ceil(Math.max(...data.flatMap(r=>[r.original,r.candidate]))*10)));
 const y=v=>164-140*v/top;
 let svg='<svg class="progressPlot" viewBox="0 0 610 205" role="img" aria-label="'+(category?'Self-reported category':use?'Reported utilisation':'Original and candidate probabilities in save order')+'">';
 for(const v of [0,top/2,top])svg+='<path d="M'+x0+' '+y(v)+'H570" stroke="#d6e4e2"/><text x="'+(x0-11)+'" y="'+(y(v)+5)+'" text-anchor="end">'+(category?bands[v]:v+'%')+'</text>';
 if(!risk){
  const value=r=>category?r.band:r.useTenths/10;
  for(let i=1;i<len;i++){
   if(idx(data[i].month)-idx(data[i-1].month)===1)svg+='<path d="M'+x(i-1)+' 164V'+y(value(data[i-1]))+'L'+x(i)+' '+y(value(data[i]))+'V164Z" fill="#def5ed"/>'
  }
 }
 const lines=category?['band']:use?['useTenths']:['original','candidate'];
 lines.forEach((k,j)=>{
  const color=j?'#8051bc':'#00786a';
  const val=i=>data[i][k]*(risk?100:use ? 0.1 : 1);
  data.forEach((r,i)=>{
   const gap=i&&!risk&&idx(r.month)-idx(data[i-1].month)>1;
   if(i&&!gap)svg+='<path fill="none" stroke="'+color+'" stroke-width="3" '+(j?'stroke-dasharray="7 5"':'')+' d="M'+x(i-1)+' '+y(val(i-1))+' L'+x(i)+' '+y(val(i))+'"/>';
   svg+='<circle r="5" fill="'+color+'" stroke="white" stroke-width="1.6" cx="'+x(i)+'" cy="'+y(val(i))+'"><title>'+(risk?date(r.at)+' · '+k+' '+pct(r[k]):r.month+' · '+(category?bands[r.band]:r.useTenths/10+'%'))+'</title></circle>'
  })
 });
 let prev=-100;
 data.forEach((r,i)=>{
  if(i===0||i===len-1||(x(i)-prev>=85&&x(len-1)-x(i)>=85)){
   if(i>0&&x(i)-prev<55)return;
   svg+='<text x="'+x(i)+'" y="194" text-anchor="middle">'+(risk?'#'+(i+1):short(r.month))+'</text>';prev=x(i)
  }
 });
 return svg+'</svg>'
}
function download(file,rows){
 const a=document.createElement('a');a.download=file;
 a.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
async function dashboard(api,root,current,tell){
 const $=id=>document.getElementById(id);
 let months=[],rows=[],sample=false,model='score',period=6,metric='band',first=true,revision=0;
 const mock=example();
 async function load(){
  const token=++revision;
  paint(root,'<article>Loading your progress…</article>');
  const [m,r]=await Promise.allSettled([api.observations(),api.predictions()]);
  if(!current()||token!==revision)return;
  const failed=m.status==='rejected'||r.status==='rejected';
  if(failed){
   months=[];rows=[];
   paint(root,'<article role="alert"><h2>History unavailable</h2><p>Some records could not be loaded. Editing and exports are paused until both histories are available.</p><button id="retry" class="primary">Retry</button></article>');
   $('retry').onclick=load;
   return
  }
  months=m.value;rows=r.value;
  if(first){
   sample=api.demo&&!rows.length&&!months.length;
   if(rows.length)model=rows[0].model;
   first=false
  }
  refreshDashboard()
 }
 function refreshDashboard(){
  if(!current())return;
  const cutoff=period?idx(nowMonth())-period+1:0;
  const selected=(sample?mock.months:months).filter(x=>idx(x.month)>=cutoff&&idx(x.month)<=idx(nowMonth())).sort((a,b)=>idx(a.month)-idx(b.month));
  const recent=(sample?mock.rows:rows).filter(x=>{const d=new Date(x.at);return d.getFullYear()*12+d.getMonth()>=cutoff});
  const filtered=trends(recent,model);
  const stats=summarise(selected),count=selected.length;
  paint(root,'<div class="between section dashHead"><div><small>PERSONAL DASHBOARD</small><h1>My progress</h1></div><div class="actions"><select id="period" aria-label="Time window"><option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option><option value="0">All loaded records</option></select><button id="toggle">'+(sample?'My records':'See example')+'</button></div></div>'+
  (sample?'<div class="sample"><b>Fictional example</b> These entries and estimates stay separate from your records.</div>':api.demo?'<div class="sample">Offline session · Export before reloading. Records are held in memory only.</div>':'<p class="muted">Private account · Most recent 36 check-ins and 50 saved predictions. Filters apply to these records.</p>')+
  '<div class="actions section noPrint dashActions"><button class="primary" id="add">'+(sample?'+ Start my check-in':'+ Add monthly check-in')+'</button>'+((count||filtered.length)?'<button id="exportPdf">Create PDF report</button>':'')+'<a class="link" href="#score">Estimate category change →</a></div><div id="editor"></div>'+
  (stats?overview(stats,count):'<article class="empty"><small>MONTHLY CHECK-INS</small><h2>No check-ins in this period</h2><p>Add a category, payment delay and utilisation for a month. Predictions will never be counted as reported changes.</p></article>')+
  (stats?'<div class="trackGrid"><article class="monthly"><div class="between"><small>SELF-REPORTED HISTORY</small><select id="metric" aria-label="Chart metric"><option value="band">Category</option><option value="use">Utilisation</option></select></div><h2>'+(metric==='band'?'Credit category':'Credit utilisation')+'</h2>'+plot(selected,metric)+'<p class="muted">'+(stats.gaps?stats.gaps+(stats.gaps===1?' missing month.':' missing months.')+' Gaps are left open.':'One point per reported month. No numerical CIBIL scores are inferred.')+'</p></article>'+insights(stats,count)+'</div>':'')+
  '<article class="riskPanel"><div class="between"><small>MODEL ESTIMATES</small><select id="modelFilter" aria-label="Model variant">'+Object.entries(names).map(([k,n])=>'<option value="'+k+'">'+n+' ('+recent.filter(r=>r.model===k).length+')</option>').join('')+'</select></div>'+riskView(filtered)+'</article>'+
  (stats?'<article><div class="between"><h2>Monthly records</h2><button id="exportMonths">Export CSV</button></div>'+table(['Month','Category','Days late','Use',''],selected.slice().reverse().map((r,i)=>[r.month,bands[r.band],r.delay,r.useTenths/10+'%',sample?'':'<button class="edit" data-month="'+r.month+'">Edit</button> <button class="delMonth" data-month="'+r.month+'">Delete</button>']))+'</article>':'')+
  '<p class="muted">Reports reflect your entries and selected examples. Changes in model estimates can result from different inputs. These records do not establish a change in creditworthiness.</p>');
  const {inspect}=require('./interaction');
  inspect(root.querySelector('.monthly svg'),selected,r=>short(r.month)+' · '+bands[r.band]+' · '+r.useTenths/10+'% used','month');
  inspect(root.querySelector('.riskPanel svg'),filtered,(r,i)=>'Save '+(i+1)+' · Original '+pct(r.original)+' · Candidate '+pct(r.candidate),'estimate');
  const refresh=id=>{const y=$(id).getBoundingClientRect().top;refreshDashboard();$(id).focus({preventScroll:true});scrollBy(0,$(id).getBoundingClientRect().top-y)};
  $('period').value=period;$('period').onchange=e=>{period=+e.target.value;refresh('period')};
  $('toggle').onclick=()=>{sample=!sample;refresh('toggle')};
  $('modelFilter').value=model;$('modelFilter').onchange=e=>{model=e.target.value;refresh('modelFilter')};
  $('add').onclick=()=>{if(sample){sample=false;refreshDashboard()}edit()};
  if($('exportPdf')){
   $('exportPdf').onclick=()=>{
    paint($('editor'),'<article class="section"><form id="pdfForm"><small>PDF REPORT</small><h2>'+(sample?'Fictional example':'My records')+'</h2><p>'+names[model]+' · '+(period?'Last '+period+' months':'All loaded records')+'</p><p>Monthly check-ins: '+count+' · Saved estimates: '+filtered.length+'</p><label>Optional report name (English letters, numbers, spaces and basic punctuation)<input type="text" id="alias" autocomplete="off" maxlength="36" placeholder="Student 01"></label><p class="muted">Generated on this device. The name appears only in the PDF. Email and account identifiers are excluded. Keep your copy private.</p><div class="actions"><button class="primary" id="getPDF">Download PDF</button><button type="button" id="dismiss">Cancel</button></div></form></article>');
    $('dismiss').onclick=()=>{paint($('editor'),null);$('exportPdf').focus()};$('alias').focus({preventScroll:true});
    $('editor').scrollIntoView({block:'center'});
    $('pdfForm').onsubmit=async e=>{
     e.preventDefault();
     const b=$('getPDF'),alias=$('alias').value.trim();
     if(!/^[A-Za-z0-9 .,'_-]{0,36}$/.test(alias))return tell('Use English letters, digits, spaces, dots, commas, apostrophes, underscores or hyphens.',true);
     b.disabled=true;
     try{
      const bytes=await require('./report').makeReport({months:selected,rows:filtered,stats,bands,title:names[model],alias,period,sample,offline:api.demo,metric});
      if(!current()||!b.isConnected)return;
      const a=document.createElement('a');
      a.download=(sample?'Example_':'')+'Credit_progress_'+model+'_'+nowMonth()+'.pdf';
      const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
      paint($('editor'),null);tell('PDF generated. Check your downloads.')
     }catch{if(current())tell('Could not create the report. Retry with a shorter period.',true)}
     finally{b.disabled=false}
    }
   }
  }
  if($('metric')){
   $('metric').value=metric;$('metric').onchange=e=>{metric=e.target.value;refresh('metric')};
   $('exportMonths').onclick=()=>download((sample?'Example_':'')+'Monthly_records.csv',[['Month','Category','Signed days late','Utilisation percent'],...selected.map(r=>[r.month,bands[r.band],r.delay,r.useTenths/10])])
  }
  if($('exportPred'))$('exportPred').onclick=()=>download((sample?'Example_':'')+'Predictions_'+model+'.csv',[['Saved UTC','Model','Original probability','Candidate probability'],...filtered.map(r=>[new Date(r.at).toISOString(),r.model,r.original,r.candidate])]);
  root.querySelectorAll('.edit').forEach(b=>b.onclick=()=>edit(months.find(r=>r.month===b.dataset.month)));
  root.querySelectorAll('.delMonth').forEach(b=>b.onclick=()=>remove('months',b.dataset.month,b));
  root.querySelectorAll('.delPred').forEach(b=>b.onclick=()=>remove('results',filtered[+b.dataset.i].id,b))
 }
 function overview({first,last,ontime,change,move},n){
  return '<div class="progressTiles">'+tile('Latest category',bands[last.band],short(last.month))+tile('Category movement',n<2?'—':move===0?'Unchanged':(move>0?'Up ':'Down ')+Math.abs(move),n<2?'Add another month':'Since '+short(first.month))+tile('On time or early',ontime+' / '+n,'Reported months')+tile('Latest utilisation',last.useTenths/10+'%',n<2?'One entry':pp(change)+' since first entry')+'</div>'
 }
 function insights({first,last,ontime,change},n){
  return '<article class="insights"><small>PAYMENT &amp; USAGE</small><h2>What changed?</h2><p>'+(last.delay>0?'The latest payment was '+last.delay+(last.delay===1?' day':' days')+' late. Review the next due date.':last.delay<0?'The latest payment was '+(-last.delay)+(last.delay===-1?' day':' days')+' early.':'The latest payment was on time.')+'</p><div class="meter"><i style="width:'+100*ontime/n+'%"></i></div><p class="muted">'+pct(ontime/n)+' of reported months were on time or early.</p><hr><p>'+(n<2?'Add another month to compare usage.':'Utilisation '+(change===0?'stayed at '+last.useTenths/10+'%.':(change>0?'rose':'fell')+' from '+first.useTenths/10+'% to '+last.useTenths/10+'%.'))+'</p><a class="link" href="#scenarios">Explore separate scenarios →</a></article>'
 }
 function riskView(r){
  if(!r.length)return '<h2>No matching predictions</h2><p>Select a different model or save a result from the <a class="link" href="#'+(model==='score'?'score':model.startsWith('card')?'card':'core')+'">prediction tool</a>.</p>';
  const n=r.length,a=r[0],b=r.at(-1);
  const row=(key,label)=>'<div class="tile"><span class="swatch '+key+'"></span>'+label+' · latest<b>'+pct(b[key])+'</b>'+(n===1?'One save':pp(100*(b[key]-a[key]))+' since first save')+'</div>';
  return '<h2>'+names[model]+'</h2><div class="trackGrid"><div>'+plot(r,'risk')+'<p class="muted">Save order, oldest first. Spacing represents saves, not elapsed time.</p></div><div class="deltas">'+row('original','Original')+row('candidate','Candidate')+'</div></div><p>Each point uses the same model variant. Separate saves may describe different applicants or scenarios.</p><details id="savedList"><summary>View '+n+' saved '+(n===1?'estimate':'estimates')+'</summary><p><button id="exportPred">Export CSV</button></p>'+table(['Saved','Original','Candidate',''],r.map((z,i)=>[date(z.at),pct(z.original),pct(z.candidate),sample?'':'<button class="delPred" data-i="'+i+'">Delete</button>']).reverse())+'</details>'
 }
 function failedWrite(error,b){
  if(!current()||!b.isConnected)return;
  b.disabled=false;
  let warn=$('writeWarning');
  if(!warn){
   warn=document.createElement('div');warn.id='writeWarning';warn.className='notice warning';warn.setAttribute('role','alert');
   (b.closest('table')?.parentElement||b.parentElement).after(warn)
  }
  warn.textContent=error.conflict?'This month changed in another tab. Reload records before editing again. ':'Change unconfirmed. Check your connection and reload records to verify. ';
  const retry=document.createElement('button');retry.type='button';retry.id='reloadHistory';retry.textContent='Reload records';retry.onclick=load;
  warn.append(retry);warn.scrollIntoView({block:'center'})
 }
 async function remove(kind,id,b){
  if(!confirm('Delete this '+(kind==='months'?'check-in':'prediction summary')+'? This cannot be undone.'))return;
  b.disabled=true;try{await api.remove(kind,id,months.find(r=>r.month===id));if(current())await load()}catch(e){failedWrite(e,b)}
 }
 function edit(record){
  const m=record?.month||nowMonth();
  paint($('editor'),'<article class="section"><form id="checkin"><small>REPORTED MONTH</small><h2>'+(record?'Edit check-in':'Add a check-in')+'</h2><div class="two"><label>Month<input id="month" type="month" required min="2000-01" max="'+nowMonth()+'" value="'+m+'" '+(record?'disabled':'')+'></label><label>Reported category<select id="bandLog" required><option value="">Select category</option>'+bands.map((b,i)=>'<option value="'+i+'">'+b+'</option>').join('')+'</select></label><label>Days late (negative if early)<input id="delayLog" required type="number" min="-31" max="365"></label><label>Utilisation (%)<input id="useLog" required type="number" min="0" max="100" step="0.1"></label></div><p class="muted">One entry per month. Use fictional values. '+(api.demo?'Entries disappear on refresh.':'Saving sends these fields and the update time to your private Firestore profile.')+'</p><div class="actions"><button class="primary" id="commit">Save check-in</button><button type="button" id="cancel">Cancel</button></div></form></article>');
  if(record){$('bandLog').value=record.band;$('delayLog').value=record.delay;$('useLog').value=record.useTenths/10}
  $('cancel').onclick=()=>{paint($('editor'),null);$('add').focus()};$(record?'bandLog':'month').focus({preventScroll:true});
  $('editor').scrollIntoView({block:'center'});
  $('checkin').onsubmit=async e=>{
   e.preventDefault();
   const month=$('month').value,band=+$('bandLog').value,delay=+$('delayLog').value,useTenths=Math.round(+$('useLog').value*10);
   if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)||month>nowMonth())return tell('Choose a valid month up to the current month.',true);
   if(!record&&months.some(x=>x.month===month))return tell('This month already exists. Edit the saved entry instead.',true);
   if(!record&&months.length>=36&&month<months.at(-1).month)return tell('Only the latest 36 months are displayed. Choose a newer month.',true);
   const b=$('commit');b.disabled=true;
   try{await api.record({month,band,delay,useTenths},record);if(current()){period=0;await load();if(current())tell('Monthly check-in saved.')}}catch(e){failedWrite(e,b)}
  }
 }
 await load()
}
module.exports={dashboard,summarise,trends,example}
