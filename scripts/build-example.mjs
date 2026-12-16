import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {render} from './audit-calendar.mjs';
import {current,previous,compressed,diff} from './check-sample.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const write=(name,s)=>writeFileSync(new URL('../'+name,import.meta.url),s);
const report=render(current,previous);
write('docs/Source_report.html',report);

const directory=['# Library Loop source directory','',
  'The calendar checks 85 feeds and 17 public library websites. Click a name to inspect the original page or feed. Some feeds return structured data and need query parameters. Counts reflect the [saved example](../README.md), including listings retained from earlier checks.','',
  '[How collection works](SOURCES_AND_TECH.md) · [Changes by source](../workflow/output/source_changes.csv) · [Open the interactive report](https://nilkamal11.github.io/library-loop-60457/example/#sources)',''];
for(const [type,name] of Object.entries({'Library':'Libraries','Park district':'Park districts','Recreation':'Recreation and arts','Forest preserve':'Nature and preserves','Family guide':'Family guides'})){
  const group=diff.rows.filter(s=>s.kind===type).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  directory.push('## '+name+' ('+group.length+')','','| Source | Method | Status | Saved listings |','|---|---|---|---:|');
  for(const source of group){
    const status=[source.failed?'Unavailable':'Responded',source.retained?'partial or retained':''].filter(Boolean).join(' · ');
    directory.push('| ['+source.name+']('+source.url+') | '+source.method+' | '+status+' | '+source.saved+' |');
  }
  directory.push('');
}
write('docs/SOURCES.md',directory.join('\n'));

// Embed the same React calendar, its stylesheet and compressed public records.
// The download needs no server, runtime keys, network access or local database.
const bundle=await build({
  absWorkingDir:root, bundle:true, platform:'browser', format:'iife', minify:true, write:false,
  jsx:'automatic',legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'},
  stdin:{loader:'jsx',resolveDir:root,contents:[
    "import {createRoot} from 'react-dom/client';",
    "import Calendar from './app/calendar-explorer.tsx';",
    "async function unpack(id){const raw=atob(document.getElementById(id).textContent);const bytes=Uint8Array.from(raw,x=>x.charCodeAt(0));return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}",
    "async function load(){const data=JSON.parse(await unpack('payload'));data.sourceStatus=data.status;data.requestedWindow=data.window;data.structuredSnapshot=data.window;",
    "const list=document.getElementById('events'),report=document.getElementById('sources');",
    "createRoot(list).render(<Calendar initialData={data} mode={data.published?'published':'example'}/>);",
    "document.querySelector('iframe').srcdoc=await unpack('audit');",
    "function select(){const show=location.hash==='#sources';list.hidden=show;report.hidden=!show;window.scrollTo(0,0)}",
    "window.addEventListener('hashchange',select);select()}",
    "load().catch(()=>document.getElementById('events').textContent='This browser couldn’t open the calendar. Try a recent version of Chrome, Edge, Firefox or Safari.');"
  ].join('\n')}
});
const asset=name=>readFileSync(new URL('../'+name,import.meta.url)).toString('base64');
const license=read('node_modules/react/LICENSE');
const typeLicenses=['newsreader','public-sans'].map(face=>read('public/fonts/'+face+'-LICENSE.txt')).join('\n');
const page=['<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="library-loop-calendar" content="1">',
  '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Library Loop | Saved calendar</title>',
  '<link rel="icon" href="data:image/svg+xml;base64,'+asset('public/favicon.svg')+'">',
  '<style>',read('app/globals.css').replaceAll(/\/fonts\/([\w-]+\.woff2)/g, (_,file)=>'data:font/woff2;base64,'+asset('public/fonts/'+file)),
  '[hidden]{display:none!important}#sources>a{display:block;background:#155548;color:white;padding:12px max(18px,calc((100% - 1120px)/2));font-weight:550}#sources iframe{display:block;width:100%;border:0;height:calc(100dvh - 50px)}</style></head><body>',
  '<div id="events">Loading events…</div>',
  '<div id="sources" hidden><a href="#events">Back to the calendar</a><iframe title="Source report" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe></div>',
  '<script type="application/octet-stream" id="payload">'+compressed.toString('base64')+'</script>',
  '<script type="application/octet-stream" id="audit">'+gzipSync(report,{level:9}).toString('base64')+'</script>',
  '<!-- React, React DOM and Scheduler\n'+license+'\n'+typeLicenses+'-->',
  '<script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></body></html>'];
write('index.html',page.join('\n'));
console.log('Rebuilt index.html, docs/SOURCES.md and docs/Source_report.html.');
