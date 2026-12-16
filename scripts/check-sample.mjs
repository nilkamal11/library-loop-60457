import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {compare, summarize} from './audit-calendar.mjs';

export const compressed = readFileSync(new URL('../workflow/input/calendar.json.gz', import.meta.url));
const saved=JSON.parse(gunzipSync(compressed));
const window=saved.window;
const current=summarize({...saved, sourceStatus:saved.status, structuredSnapshot:window}, window.start);
const addDays=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
const counts=readFileSync(new URL('../workflow/input/previous_counts.csv',import.meta.url),'utf8')
  .trim().split(/\r?\n/).slice(1).map(line=>line.split(','));
const days=Number(counts[0][2]);
assert(counts.every(row=>Number(row[2])===days));
assert(days>=1 && days<window.days);
assert.deepEqual(counts.map(r=>r[0]).sort(),current.sources.map(r=>r.id).sort());

// Only the overlap total for each source is needed. Store it under a shared
// comparison key, so no session details from the older run need to ship.
const end=addDays(window.start,days-1);
const previous={date:addDays(end,1-window.days),end,
  sources:counts.map(([id,failed,,n])=>({id,failed:failed==='TRUE',counts:{[end]:Number(n)}}))};
const diff=compare(current,previous);
assert.equal(current.sources.length,102);
assert.equal(current.total,2483);
assert.equal(current.responded,65);
assert.equal(current.failed,37);
assert.equal(diff.before,444);
assert.equal(diff.after,1677);
assert.equal(diff.rows.filter(row=>row.change==='New failure').length,2);
const family=saved.events.filter(e=>!e.teenOnly);
assert.equal(family.length,1928);
assert.equal(family.filter(e=>e.dateKey===addDays(window.start,15)&&e.distance<=5).length,5);
assert(saved.events.every(e=>new URL(e.url).protocol==='https:'));
console.log('Verified 102 sources, 2,483 sessions and the five-event family search.');
export {current,previous,diff};
