const {makeReport}=require('../report'),{summarise}=require('../progress'),assert=require('node:assert/strict'),{PDFDocument}=require('pdf-lib');
(async()=>{
 const months=Array.from({length:36},(_,i)=>({month:new Date(Date.UTC(2020,i,1)).toISOString().slice(0,7),band:i%3,useTenths:i?1000:0,delay:i?365:-31}));
 const rows=Array.from({length:50},(_,i)=>({at:Date.UTC(2020,1,i+1),original:i/49,candidate:1-i/49}));
 const args={alias:'W'.repeat(36),metric:'use',title:'Loan difficulty · external scores',bands:['Poor','Standard','Good']};
 for(const [m,n,count] of [[0,1,2],[1,0,2],[9,9,2],[10,9,3],[24,24,3],[36,50,6]]){
  const checkins=months.slice(0,m);
  const bytes=await makeReport({...args,months:checkins,rows:rows.slice(0,n),stats:summarise(checkins)});
  assert.equal((await PDFDocument.load(bytes)).getPageCount(),count);
 }
 await assert.rejects(makeReport({months:[],rows:[]}),/No records/);
 console.log('All 7 PDF boundary checks passed')
})().catch(e=>{console.error(e);process.exitCode=1})
