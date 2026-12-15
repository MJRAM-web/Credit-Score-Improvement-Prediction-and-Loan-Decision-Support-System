const {summarise,trends,example}=require('../progress');
const assert=require('node:assert/strict');
const {months,rows}=example();
assert.equal(summarise([]),null);
const a=summarise(months);
assert.deepEqual([a.move,a.ontime,a.gaps,a.change],[1,2,0,-13.1]);
const b=summarise([{...months[0],month:'2026-02'},{...months[5],month:'2025-12'}]);
assert.deepEqual([b.move,b.ontime,b.gaps,b.change],[-1,1,1,13.1]);
for(const variant of ['score','core','expanded','external','card','card_ratio']){
 const data=trends([...rows].reverse(),variant)
 assert.equal(data.length,6);
 assert(data.every((r,i)=>r.model===variant&&(!i||data[i-1].at<r.at)));
}
console.log('Monthly calculations and six model filters passed.')
