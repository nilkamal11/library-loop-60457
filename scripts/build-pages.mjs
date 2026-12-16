import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { render, summarize } from './audit-calendar.mjs';
import { current, previous } from './check-sample.mjs';

const chicago = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' });
const output = new URL('../out/', import.meta.url);
const fields = [
  'id', 'title', 'startLocal', 'endLocal', 'dateKey', 'allDay', 'source', 'sourceKind',
  'venue', 'address', 'distance', 'ages', 'teenOnly', 'family', 'category', 'tone',
  'mark', 'description', 'registrationStatus', 'registrationUrl', 'url', 'scheduleNotice',
];

function publicUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Expected a public HTTPS URL');
  return url;
}

export function prepare(data, day, history = {}) {
  // Reuse the nightly checks. A bad response must never replace the working site.
  const check = summarize(data, day);
  if (check.responded === 0 || !['current', 'partial'].includes(data.health)) {
    throw new Error('No usable calendar update');
  }
  const events = data.events.map(event => {
    publicUrl(event.url);
    if (event.registrationUrl) publicUrl(event.registrationUrl);
    return Object.fromEntries(fields.map(key => [key, event[key]]));
  });
  const { connected, attempted, failed, retained, empty } = data.sourceStatus;
  const payload = {
    published: true, health: data.health, updatedAt: check.savedAt,
    window: { start: day, days: 60, end: check.end },
    status: { connected, attempted, failed, retained, empty }, events,
  };
  // A second publish today should still compare against an earlier collection.
  const prior = [history.current, history.prior, current, previous]
    .filter(row => row && row.date < day && row.end >= day)
    .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  return { check, prior, payload };
}

export function fill(template, id, text) {
  const start = '<script type="application/octet-stream" id="' + id + '">';
  const offset = template.indexOf(start);
  const end = template.indexOf('</script>', offset);
  if (offset < 0 || end < 0) throw new Error('Missing calendar section ' + id);
  const encoded = gzipSync(text, { level: 9 }).toString('base64');
  return template.slice(0, offset + start.length) + encoded + template.slice(end);
}

async function publish() {
  const day = chicago.format(new Date());
  const origin = publicUrl(process.env.LIBRARY_LOOP_ORIGIN);
  const url = new URL('/api/calendar?start=' + day + '&days=60', origin);
  const response = await fetch(url, { signal: AbortSignal.timeout(45000), redirect: 'error' });
  if (!response.ok) throw new Error('Calendar returned HTTP ' + response.status);
  const data = await response.json();
  let history = {};
  if (process.env.PAGES_URL) {
    try {
      const last = await fetch(new URL('checks.json', publicUrl(process.env.PAGES_URL)),
        { signal: AbortSignal.timeout(10000), redirect: 'error' });
      if (last.ok) history = await last.json();
    } catch {
      console.warn('Earlier source counts were unavailable. Checking the bundled baseline.');
    }
  }
  const { check, prior, payload } = prepare(data, day, history);
  const sample = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  if (!sample.includes('name="library-loop-calendar"')) throw new Error('Rebuild the standalone calendar first');
  const live = fill(fill(sample, 'payload', JSON.stringify(payload)), 'audit', render(check, prior))
    .replace('<title>Library Loop | Saved calendar</title>', '<title>Library Loop | Family events near 60457</title>');
  mkdirSync(new URL('example/', output), { recursive: true });
  writeFileSync(new URL('example/index.html', output), sample);
  writeFileSync(new URL('index.html', output), live);
  writeFileSync(new URL('checks.json', output), JSON.stringify({ current: check, prior }));
  console.log('Prepared ' + check.total + ' listings from ' + check.sources.length + ' sources for ' + day);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await publish();
