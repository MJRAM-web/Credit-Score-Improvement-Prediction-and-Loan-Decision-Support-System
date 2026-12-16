const names={score:'Category improvement',core:'Loan difficulty · application',expanded:'Loan difficulty · expanded',external:'Loan difficulty · external scores',card:'Card default · full',card_ratio:'Card default · ratios'};
const bands=['Poor','Standard','Good'];
const idx=m=>Number(m.slice(0,4))*12+Number(m.slice(5))-1;
const month=n=>String(Math.floor(n/12))+'-'+String(n%12+1).padStart(2,'0');
const nowMonth=()=>{const d=new Date();return month(12*d.getFullYear()+d.getMonth())};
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
module.exports={names,bands,idx,nowMonth,example,summarise,trends};
