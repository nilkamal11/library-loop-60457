/** Read the same published 60-day result a family sees. No upload credentials required. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { structuredSources } from '../lib/source-catalog.ts';
import { librarySources } from '../collector/sources.mjs';

const home = path.dirname(fileURLToPath(import.meta.url));
const logs = path.join(home, '..', 'collector', 'runs', 'scheduled');
const history = path.join(logs, 'coverage');
const central = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Chicago' });
const roster = [
  ...structuredSources.map(s => ({id:s.id, name:s.name, kind:s.sourceKind, method:'Feed', url:s.endpoint})),
  ...librarySources.filter(s=>s.enabled).map(s => ({id:s.id, name:s.name, kind:'Library', method:'Browser', url:s.url}))
];
const plus = (day,n)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10);
const valid = date=>/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && plus(date,0)===date;
function requireValue(value, message) { if(!value) throw new Error(message); }
function write(file, body) {
  const tmp = file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,body);
  fs.renameSync(tmp,file);
}
export function summarize(data, date) {
  const w=data.window, s=data.sourceStatus, events=data.events;
  requireValue(valid(date) && w?.start===date && w.days===60 && w.end===plus(date,59),'Wrong calendar window');
  requireValue(central.format(new Date(data.updatedAt))===date && data.structuredSnapshot?.start===date &&
    data.structuredSnapshot.end===w.end && data.health!=='stale' && data.health!=='unavailable','Calendar or feed dates are stale');
  requireValue(Array.isArray(events) && events.length>0,'No saved listings');
  const names=new Set(roster.map(r=>r.name));
  const failed=new Set(s.failedSources), retained=new Set(s.retainedSources);
  requireValue(names.size===roster.length && new Set(roster.map(r=>r.id)).size===roster.length &&
    s.attempted===roster.length && s.connected+s.failed===s.attempted &&
    [s.connected,s.failed,s.empty].every(n=>Number.isInteger(n)&&n>=0) && s.empty<=s.connected &&
    failed.size===s.failed && retained.size===(s.retained??0) && [...failed,...retained].every(n=>names.has(n)),
    'Roster or source totals disagree with the published response');
  const sources=roster.map(r=>({...r, failed:failed.has(r.name), retained:retained.has(r.name), saved:0, counts:{}}));
  const keys=new Set();
  for(const event of events) {
    const day=event.dateKey, key=JSON.stringify([event.id,event.startLocal]);
    requireValue(valid(day) && day>=w.start && day<=w.end && event.startLocal?.startsWith(day+'T') &&
      Number.isFinite(event.distance) && event.distance>=0 && event.distance<=15 &&
      typeof event.id==='string' && event.title?.trim() && !keys.has(key),'Invalid or duplicate session at row '+(keys.size+1));
    keys.add(key);
    const id=event.id.replace(/^collector-/,'');
    const matched=sources.filter(r=>id.startsWith(r.id+'-'));
    requireValue(matched.length===1 && event.sourceKind===matched[0].kind,'Unmatched or ambiguous source at row '+keys.size);
    const row=matched[0];
    row.saved++;
    row.counts[day]=(row.counts[day]||0)+1;
  }
  return {date, end:w.end, savedAt:data.updatedAt, total:events.length, responded:s.connected, empty:s.empty, failed:s.failed, sources};
}
export function compare(current, previous) {
  const earlier=new Map((previous?.sources||[]).map(x=>[x.id,x]));
  const start=current.date,end=previous?.end;
  const overlap=Boolean(end && end>=start && previous.date<start);
  const sum=row=>Object.entries(row.counts).reduce((n,[d,v])=>n+(d>=start && d<=end?v:0),0);
  let before=0,after=0;
  const rows=current.sources.map(({counts,...r})=>{
    const old=earlier.get(r.id);
    const change=!old?'':(old.failed===r.failed?'':r.failed?'New failure':'Recovered');
    const then=overlap && old?sum(old):null;
    const now=then==null?null:sum({counts});
    if(then!=null){before+=then;after+=now;}
    const drop=then!=null && then>=5 && now<=then/2;
    return {...r,change,then,now,drop};
  });
  return {previous:previous?.date??null,start,end:overlap?end:null,before,after,rows};
}
export function render(summary,prior){
  const {total, responded, empty, failed}=summary;
  const {start, end, rows, previous}=compare(summary,prior);
  const commonDays=end?1+(Date.parse(end)-Date.parse(start))/86400000:0;
  const model={total, responded, empty, failed, rows, commonDays, compared:Boolean(previous)};
  const html=fs.readFileSync(path.join(home,'report-template.html'),'utf8');
  return html.replace('/*DATA*/null',()=>JSON.stringify(model).replaceAll('<','\\u003c'));
}
async function main(){
  const [date=central.format(new Date()),option,file]=process.argv.slice(2);
  requireValue(valid(date),'Specify a valid Chicago date');
  fs.mkdirSync(history,{recursive:true});
  let data;
  if(option==='--import'){
    data=JSON.parse(fs.readFileSync(file,'utf8'));
    // A saved capture may have been opened much later than its original run.
    requireValue(data.structuredSnapshot?.updatedAt===data.updatedAt && data.structuredSnapshot?.start===date,'Mismatched historical capture');
    if(data.health==='stale') data.health='historical';
  } else {
    requireValue(!option && date===central.format(new Date()),'Expected the current Chicago date');
    const origin=process.env.LIBRARY_LOOP_ORIGIN;
    requireValue(origin && new URL(origin).protocol==='https:', 'Set LIBRARY_LOOP_ORIGIN to the deployed HTTPS origin');
    const response=await fetch(new URL('/api/calendar?start='+date+'&days=60',origin),
      {signal:AbortSignal.timeout(45000),redirect:'error',cache:'no-store'});
    requireValue(response.ok,'Calendar request returned '+response.status);
    data=await response.json();
  }
  const summary=summarize(data,date);
  const filename=path.join(history,date+'.json');
  if(option==='--import'){
    requireValue(!fs.existsSync(filename),'This day already has a report');
    write(filename,JSON.stringify(summary));
    console.log('Imported dated baseline',date,summary.total);
    return;
  }
  const earlier=fs.readdirSync(history).filter(n=>n.endsWith('.json') && valid(n.slice(0,-5)) && n.slice(0,-5)<date).sort().at(-1);
  const prior=earlier?JSON.parse(fs.readFileSync(path.join(history,earlier),'utf8')):null;
  const delta=compare(summary,prior);
  const report=render(summary,prior);
  write(filename,JSON.stringify(summary));
  write(path.join(logs,'source-report.html'),report);
  console.log('Checked '+summary.total+' sessions. '+summary.responded+' sources responded, '+summary.failed+' unavailable.');
  if(delta.end)console.log('Same dates '+delta.start+' to '+delta.end+' on shared sources: '+delta.before+' -> '+delta.after+'.');
  for(const r of delta.rows.filter(x=>x.change||x.drop)){
    console.log(r.name+' | '+[r.change,r.drop?'At least 50% fewer saved listings ('+r.then+' to '+r.now+')':''].filter(Boolean).join(' | '));
  }
}
if(process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  main().catch(e=>{ console.error('Coverage check failed: '+e.message); process.exitCode=1; });
}
