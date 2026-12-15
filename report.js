const {PDFDocument,StandardFonts,rgb}=require('pdf-lib');
const [ink,green,mint,pale,grey,white,purple]=['103539','006e5c','d6f4e8','f0f7f6','486468','ffffff','7246a9'].map(h=>rgb(...h.match(/../g).map(x=>parseInt(x,16)/255)));
const pct=x=>(100*x).toFixed(2)+'%', pp=x=>(x>0?'+':'')+x.toFixed(2)+' pp';
const time=t=>new Date(t).toISOString().slice(0,16).replace('T',' ');
const days=d=>d===0?'On time':Math.abs(d)+(Math.abs(d)===1?' day':' days')+(d<0?' early':' late');
const idx=m=>+m.slice(0,4)*12+Number(m.slice(5));
async function makeReport({months,rows,stats,bands,title,alias,period,sample,offline,metric}){
 if(!months.length&&!rows.length)throw Error('No records');
 const doc=await PDFDocument.create(),reg=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),serif=await doc.embedFont(StandardFonts.TimesRoman);
 doc.setTitle('Credit progress | '+(sample?'Fictional example':'Personal report'));
 doc.setAuthor('Credit Lab');
 const stamp=time(Date.now())+' UTC',source=sample?'FICTIONAL EXAMPLE':offline?'OFFLINE SESSION':'ACCOUNT RECORDS';
 let p;
 function txt(s,x,y,size=11,font=reg,color=ink,max=515){
  s=String(s);size=Math.min(size,max*size/(font.widthOfTextAtSize(s,size)||1));
  p.drawText(s,{x,y:842-y,size,font,color})
 }
 function box(x,y,width,height,color){p.drawRectangle({x,y:842-y-height,width,height,color})}
 function line(a,b,c,d,color,thickness=1,dashArray){p.drawLine({start:{x:a,y:842-b},end:{x:c,y:842-d},thickness,color,dashArray})}
 function page(){
  p=doc.addPage([595,842]);box(0,0,595,58,ink);box(34,22,12,12,mint);
  txt('Credit Lab',54,35,15,bold,white);txt(source,201,34,10,bold,mint);txt(stamp,420,34,10,reg,white);
  line(34,785,561,785,grey,.6);txt('Credit Score Improvement Prediction and Loan Decision Support System',34,806,9,bold);
  txt('Academic demonstration only. No official CIBIL score or lending decision.',34,821,9,reg,grey)
 }
 function chart(data,keys,top,y,monthly){
  const n=data.length,step=i=>monthly?idx(data[i].month)-idx(data[0].month):i;
  const x=i=>n>1?114+425*step(i)/step(n-1):325,Y=v=>y+78-78*v/top;
  const band=keys[0]==='band';
  for(const v of [0,top/2,top]){
   txt(band?bands[v]:v+'%',48,Y(v)+3,10,reg,grey);line(114,Y(v),539,Y(v),rgb(.75,.83,.82),.6)
  }
  keys.forEach((k,j)=>{
   const color=j?purple:green,val=i=>Y(data[i][k]*(monthly?(band?1:0.1):100));
   data.forEach((r,i)=>{
    if(i&&step(i)-step(i-1)===1)line(x(i-1),val(i-1),x(i),val(i),color,1.8,j?[5,3]:undefined);
    p.drawCircle({x:x(i),y:842-val(i),size:j?2.2:3.5,color})
   })
  });
  const label=i=>monthly?data[i].month:'Save '+(i+1);
  txt(label(0),x(0)-17,y+96,9,reg,grey);
  if(n>1)txt(label(n-1),520,y+96,9,reg,grey)
 }
 page();txt('Credit progress',34,102,34,serif);
 txt(alias||'Personal report',315,98,15,bold,green,241);
 txt((period?'Last '+period+' calendar months':'All loaded records')+'   /   Monthly check-ins: '+months.length+'   /   Saved estimates: '+rows.length,35,126,11,reg,grey);
 box(34,146,527,238,pale);
 txt('01    MONTHLY CHECK-INS',47,168,10,bold,green);
 if(stats){
  const {first,last,move,change,ontime,gaps}=stats,cat=metric==='band';
  txt(cat?'Credit category':'Credit utilisation',47,196,22,serif);
  txt('Self-reported   /   '+first.month+' to '+last.month,342,193,10,reg,grey);
  chart(months,[cat?'band':'useTenths'],cat?2:100,216,true);
  txt('Latest: '+bands[last.band]+'   /   '+last.useTenths/10+'% used   /   '+days(last.delay)+'   /   '+ontime+' of '+months.length+' on time or early',47,338,11,bold,ink,497);
  txt(months.length===1?'Add a second month to compare category and utilisation.':'First to last: '+(move===0?'category unchanged':(move>0?'up ':'down ')+Math.abs(move)+' category step'+(Math.abs(move)>1?'s':''))+'   /   utilisation '+pp(change)+'.',47,357);
  txt(gaps?'Missing months between entries: '+gaps+'. The chart leaves gaps open.':'Each point represents one reported month.',47,374,10,reg,grey)
 }else txt('No monthly check-ins in this period',47,210,20,serif);
 txt('02    MODEL ESTIMATES',34,416,10,bold,green);txt(title,34,445,22,serif);
 if(rows.length){
  const a=rows[0],b=rows.at(-1);
  chart(rows,['original','candidate'],Math.max(10,10*Math.ceil(Math.max(...rows.flatMap(r=>[r.original,r.candidate]))*10)),471,false);
  ['original','candidate'].forEach((k,j)=>{
   const x=35+j*266,c=j?purple:green;
   line(x,596,x+23,596,c,2,j?[4,2]:undefined);
   txt((j?'Candidate':'Original')+'   '+pct(b[k]),x+31,600,13,bold,c);
   txt(rows.length===1?'One saved estimate':pp(100*(b[k]-a[k]))+' since first save',x+31,617,10,reg,grey)
  });
  txt('Spacing follows save order. Different saves may represent different applicants or scenarios.',35,643,10,reg,grey)
 }else txt('No saved estimates for this model in the selected period.',35,482);
 box(34,663,527,105,mint);txt('Reading this report',47,686,13,bold);
 txt('“pp” means percentage points. Monthly check-ins are self-reported.',47,707,10.5);
 txt('Model estimates depend on the inputs. They cannot confirm a change in creditworthiness.',47,725,10.5);
 txt(sample?'All values are fictional. Use My records to generate a report from your own entries.':'Only loaded records are included. Keep the downloaded PDF private.',47,746,10.5,bold);
 const compact=months.length&&rows.length&&months.length+rows.length<=18;
 function ledger(data,heading,info,labels,cols,values){
  for(let start=0;start<data.length;start+=24){
   const shift=compact&&data===rows?145+23*months.length:0;
   if(!shift)page();
   txt(heading,34,102+shift,25,serif);txt(info,34,128+shift,11,reg,grey);
   box(34,150+shift,527,27,green);
   labels.forEach((s,i)=>txt(s,cols[i],168+shift,10,bold,white));
   data.slice(start,start+24).forEach((r,i)=>{
    const y=177+shift+23*i;
    if(!(i%2))box(34,y,527,23,pale);
    values(r,start+i).forEach((v,j)=>txt(v,cols[j],y+16,10.5))
   });
   txt('Records '+(start+1)+'–'+Math.min(data.length,start+24)+' of '+data.length+'   /   Oldest first',34,198+shift+23*Math.min(24,data.length-start),10,bold,green)
  }
 }
 ledger(months,'Monthly records','Category order: Poor, Standard, Good. Missing months are excluded.',['Month','Category','Payment timing','Utilisation'],[46,158,285,450],r=>[r.month,bands[r.band],days(r.delay),r.useTenths/10+'%']);
 ledger(rows,'Saved estimates',title+'   /   Candidate minus original in percentage points',['Save','Saved (UTC)','Original','Candidate','Difference'],[46,105,268,365,465],(r,i)=>[i+1,time(r.at),pct(r.original),pct(r.candidate),pp(100*(r.candidate-r.original))]);
 const pages=doc.getPages();pages.forEach((pg,i)=>{p=pg;txt((i+1)+' / '+pages.length,520,810,11,bold,green)});
 return doc.save()
}
module.exports={makeReport}

