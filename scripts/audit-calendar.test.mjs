import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compare, summarize,render} from './audit-calendar.mjs';
import {structuredSources} from '../lib/source-catalog.ts';
import {librarySources} from '../collector/sources.mjs';

const start='2030-01-01',end='2030-03-01',n=structuredSources.length+librarySources.filter(s=>s.enabled).length;
const sample=()=>({window:{start,end,days:60},structuredSnapshot:{start,end},updatedAt:start+'T12:00:00Z',
  health:'current',sourceStatus:{attempted:n,connected:n,failed:0,empty:n-1,failedSources:[]},
  events:[{title:'A',dateKey:start,id:structuredSources[0].id+'-a',startLocal:start+'T12:00:00',sourceKind:structuredSources[0].sourceKind,distance:3}]});
test('Every source has a row even if the calendar saved no matching events',()=>{
 const result=summarize(sample(),start);
 assert.equal(result.sources.length,n);assert.equal(result.sources.filter(s=>!s.saved).length,n-1);
});
test('Reject drift, malformed records, stale replies and duplicate sessions',()=>{
 for (const mutate of [x=>x.events.push(x.events[0]),x=>x.events[0].id='x',x=>x.events[0].distance=50,x=>x.health='stale',
    x=>x.sourceStatus.failed++,x=>x.window.end=start,x=>x.events[0].dateKey=end]) {
   const x=sample();mutate(x);assert.throws(()=>summarize(x,start));
 }
});
test('Same-day refresh cannot count a different date as today',()=>assert.throws(()=>summarize(sample(),'2030-01-02')));
test('Exclude days leaving and entering the window, detect a real drop and a recovery',()=>{
 const s=summarize(sample(),start);
 const earlier={date:'2029-12-01',end:'2030-01-29',sources:[{id:s.sources[0].id,counts:{'2029-12-30':16,[start]:6},failed:true}]};
 s.sources[0].counts[end]=61;
 const change=compare(s,earlier);
 assert.equal(change.before,6);assert.equal(change.after,1);
 assert.equal(change.rows[0].change,'Recovered');assert.ok(change.rows[0].drop);
 earlier.end='2029-12-31';assert.equal(compare(s,earlier).rows[0].then,null);
});
test('A failed source can still have retained sessions',()=>{
 const s=summarize(sample(),start), next=structuredClone(s);
 next.sources[0].failed=true;next.sources[0].retained=true;
 const change=compare(next,s).rows[0];assert.equal(change.change,'New failure');assert.equal(change.saved,1);
});
test('Report contains no dated history or executable markup from the source fields',()=>{
 const s=summarize(sample(),start);
 s.sources[0].name='</script><img src=x>';
 const html=render(s,null);
 assert(!html.includes(start));assert(!html.includes('</script><img'));assert(!html.includes('/*DATA*/null'));
});
