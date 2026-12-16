'use client';

import { useMemo, useState } from 'react';
import { addDays, chicagoTodayKey, formatDuration, formatEventDateTime, formatEventTime, makeDateStrip, type LiveEvent, type SourceKind } from '@/lib/live-event';
import { CALENDAR_HORIZON_DAYS, CALENDAR_RANGE_OPTIONS } from '@/lib/calendar-config';
import type { CalendarPayload } from '@/lib/calendar-read-model';
import SiteHeader from '@/app/site-header';

const PAGE_SIZE = 24;
const SOURCE_KINDS: SourceKind[] = ['Library', 'Park district', 'Recreation', 'Forest preserve', 'Family guide'];
const sourceLabels = {
  Library: 'Libraries', 'Park district': 'Park districts', Recreation: 'Recreation',
  'Forest preserve': 'Nature & preserves', 'Family guide': 'Family guides',
};

function Arrow({ back = false }: { back?: boolean }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={back ? 'M12 4L6 10l6 6' : 'M8 4l6 6-6 6'}/>
  </svg>;
}

function formatSavedAt(value: string) {
  if (!value) return 'unknown';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZone: 'America/Chicago', timeZoneName: 'short',
  }).format(new Date(value));
}

function formatMonth(key: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${key}-01T12:00:00Z`));
}

function searchable(event: LiveEvent) {
  return [event.title, event.source, event.sourceKind, event.venue, event.ages, event.category, event.description].join(' ').toLowerCase();
}

export default function CalendarExplorer({ initialData, mode = 'server' }: { initialData: CalendarPayload; mode?: 'server' | 'example' | 'published' }) {
  const standalone = mode !== 'server';
  const example = mode === 'example';
  const familyExample = mode === 'example' && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('outing') === 'family';
  const [data, setData] = useState(initialData);
  const [query, setQuery] = useState('');
  const [date, setDate] = useState(familyExample ? addDays(initialData.requestedWindow.start, 15) : 'all');
  const [month, setMonth] = useState('all');
  const [rangeDays, setRangeDays] = useState(Math.min(CALENDAR_HORIZON_DAYS, data.requestedWindow.days));
  const [radius, setRadius] = useState(familyExample ? '5' : '15');
  const [category, setCategory] = useState('all');
  const [sourceKind, setSourceKind] = useState<SourceKind | 'all'>('all');
  const [showTeens, setShowTeens] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [calendarMonth, setCalendarMonth] = useState(familyExample ? date.slice(0, 7) : '');
  const [weekend, setWeekend] = useState(false);
  const [panel, setPanel] = useState<'dates' | 'filters' | null>(null);
  const [expanded, setExpanded] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [retryError, setRetryError] = useState('');
  const dates = useMemo(() => makeDateStrip(data.requestedWindow.start, data.requestedWindow.days), [data.requestedWindow]);
  const months = useMemo(() => [...new Set(dates.map((item) => item.key.slice(0, 7)))], [dates]);
  const visibleEndExclusive = useMemo(() => addDays(data.requestedWindow.start, rangeDays), [data.requestedWindow.start, rangeDays]);
  const categories = useMemo(() => [...new Set([
    ...data.events.map((event) => event.category),
    ...(category === 'all' ? [] : [category]),
  ])].sort(), [category, data.events]);
  const filteredByOtherFilters = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.events.filter((event) =>
      event.dateKey >= data.requestedWindow.start
      && event.distance <= Number(radius)
      && (showTeens || !event.teenOnly)
      && (category === 'all' || event.category === category)
      && (!needle || searchable(event).includes(needle)));
  }, [category, data.events, data.requestedWindow.start, query, radius, showTeens]);

  const organizerCounts = useMemo(() => {
    const counts = new Map<SourceKind, number>(SOURCE_KINDS.map((kind) => [kind, 0]));
    for (const event of filteredByOtherFilters) counts.set(event.sourceKind, (counts.get(event.sourceKind) ?? 0) + 1);
    return counts;
  }, [filteredByOtherFilters]);

  const filteredAcrossHorizon = useMemo(() => sourceKind === 'all'
    ? filteredByOtherFilters
    : filteredByOtherFilters.filter((event) => event.sourceKind === sourceKind),
  [filteredByOtherFilters, sourceKind]);

  const filteredWithoutDate = useMemo(() =>
    filteredAcrossHorizon.filter((event) => event.dateKey < visibleEndExclusive),
  [filteredAcrossHorizon, visibleEndExclusive]);

  const countsByRange = useMemo(() => new Map(CALENDAR_RANGE_OPTIONS.map((days) => [
    days,
    filteredAcrossHorizon.filter((event) => event.dateKey < addDays(data.requestedWindow.start, days)).length,
  ])), [data.requestedWindow.start, filteredAcrossHorizon]);

  const countsByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of filteredAcrossHorizon) counts.set(event.dateKey, (counts.get(event.dateKey) ?? 0) + 1);
    return counts;
  }, [filteredAcrossHorizon]);

  const countsByMonth = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of filteredAcrossHorizon) {
      const key = event.dateKey.slice(0, 7);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [filteredAcrossHorizon]);

  const first = data.requestedWindow.start;
  const weekday = new Date(first + 'T12:00:00Z').getUTCDay();
  const saturday = addDays(first, weekday === 0 ? -1 : 6 - weekday);
  const sunday = addDays(saturday, 1);
  const filteredEvents = useMemo(() =>
    filteredWithoutDate.filter((event) =>
      (!weekend || (event.dateKey >= saturday && event.dateKey <= sunday))
      && (month === 'all' || event.dateKey.startsWith(month))
      && (date === 'all' || event.dateKey === date)),
  [date, filteredWithoutDate, month, weekend, saturday, sunday]);

  const clearFilters = () => {
    setQuery('');
    setWeekend(false);
    setCalendarMonth('');
    setExpanded('');
    setPanel(null);
    setDate('all');
    setMonth('all');
    setRangeDays(CALENDAR_HORIZON_DAYS);
    setRadius('15');
    setCategory('all');
    setSourceKind('all');
    setShowTeens(false);
    setLimit(PAGE_SIZE);
  };

  const retry = async () => {
    setRefreshing(true);
    setRetryError('');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    try {
      const retryStart = chicagoTodayKey();
      const response = await fetch(`/api/calendar?start=${retryStart}&days=${data.requestedWindow.days}`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Calendar request failed');
      setData(await response.json() as CalendarPayload);
      if (retryStart !== data.requestedWindow.start) {
        setCalendarMonth('');
        setWeekend(false);
        setDate('all');
        setMonth('all');
        setLimit(PAGE_SIZE);
      }
    } catch {
      setRetryError('The retry did not finish. The saved page data remains available.');
    } finally {
      window.clearTimeout(timeout);
      setRefreshing(false);
    }
  };


  const selectedMonth = months.includes(calendarMonth) ? calendarMonth : months[0] ?? first.slice(0, 7);
  const monthIndex = months.indexOf(selectedMonth);
  const offset = new Date(selectedMonth + '-01T12:00:00Z').getUTCDay();
  const daysInMonth = new Date(Date.UTC(Number(selectedMonth.slice(0, 4)), Number(selectedMonth.slice(5)), 0)).getUTCDate();
  const dateInfo = new Map(dates.map(d => [d.key, d]));
  const visible = filteredEvents.slice(0, limit);
  const count = filteredEvents.length;
  const grouped = new Map<string, typeof visible>();
  for (const item of visible) {
    if (!grouped.has(item.dateKey)) grouped.set(item.dateKey, []);
    grouped.get(item.dateKey)!.push(item);
  }
  const filterCount = Number(radius !== '15') + Number(category !== 'all') + Number(sourceKind !== 'all') + Number(showTeens);
  const activeDay = date !== 'all' ? dateInfo.get(date)?.shortLabel : month !== 'all' ? formatMonth(month) : null;
  const pickDate = (day = 'all', newMonth = 'all', thisWeekend = false) => {
    setRangeDays(data.requestedWindow.days);
    setDate(day);
    setMonth(newMonth);
    setWeekend(thisWeekend);
    setExpanded('');
    setLimit(PAGE_SIZE);
    setPanel(null);
  };
  function pickRange(days: number) {
    pickDate();
    setRangeDays(days);
    setCalendarMonth('');
  }
  const hasSelection = date !== 'all' || month !== 'all' || weekend;
  const daily = data.requestedWindow.days;
  const from = dateInfo.get(first)?.shortLabel;
  const to = dateInfo.get(addDays(first, rangeDays - 1))?.shortLabel;
  const dateLabel = activeDay || (weekend ? 'This weekend' : from + ' – ' + to);
  return (
    <>
      <SiteHeader active="events" example={standalone} />
      <main id="main-content" className="calendar">
        <h1 className="sr">Family events near 60457</h1>
        <div className="mobile-panel">
          <button type="button" onClick={() => setPanel(panel === 'dates' ? null : 'dates')} aria-expanded={panel === 'dates'} aria-controls="dates">
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/></svg>
            {dateLabel}
          </button>
          <button type="button" onClick={() => setPanel(panel === 'filters' ? null : 'filters')} aria-expanded={panel === 'filters'} aria-controls="filters">
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>
            Filters{filterCount > 0 && ' (' + filterCount + ')'}
          </button>
        </div>
        <aside aria-label="Choose events" data-open={panel}>
          <section className="date-picker" id="dates" aria-label="Calendar">
            <div className="month-nav">
              <h2 aria-live="polite">{formatMonth(selectedMonth)}</h2>
              <button type="button" disabled={monthIndex <= 0} aria-label="Previous month" onClick={() => setCalendarMonth(months[monthIndex - 1])}><Arrow back /></button>
              <button type="button" disabled={monthIndex >= months.length - 1} aria-label="Next month" onClick={() => setCalendarMonth(months[monthIndex + 1])}><Arrow /></button>
            </div>
            <div className="days">
              {['Su','Mo','Tu','We','Th','Fr','Sa'].map(name => <span key={name} aria-hidden="true">{name}</span>)}
              {Array.from({length:daysInMonth}, (_,i) => {
                const key = selectedMonth + '-' + String(i + 1).padStart(2, '0');
                const n = countsByDate.get(key) ?? 0;
                const available = dateInfo.has(key);
                const chosen = date === key || (weekend && key >= saturday && key <= sunday) || key.startsWith(month) || (!hasSelection && rangeDays < daily && key >= first && key < visibleEndExclusive);
                return <button type="button" key={key} style={i ? undefined : {gridColumnStart:offset+1}}
                  disabled={!available} className={n ? 'has-events' : ''} aria-pressed={chosen}
                  aria-label={(dateInfo.get(key)?.label || key) + ', ' + n + (n === 1 ? ' event' : ' events')}
                  title={available ? n + (n === 1 ? ' event' : ' events') : undefined}
                  onClick={() => pickDate(date === key ? 'all' : key)}>{i+1}</button>;
              })}
            </div>
            <div className="month-links">
              <button type="button" className="link" onClick={() => pickDate('all',selectedMonth)}>All of {formatMonth(selectedMonth).split(' ')[0]} ({countsByMonth.get(selectedMonth) ?? 0})</button>
              {hasSelection && <button type="button" className="link" onClick={() => pickRange(daily)}>All dates</button>}
            </div>
          </section>
          <section id="filters" className="filters" aria-label="Filter events">
            <div className="filter-head"><h2>Filters</h2><button type="button" className="link" onClick={clearFilters}>Clear all</button></div>
            <label>Distance from 60457
              <select value={radius} onChange={e => {setRadius(e.target.value); setLimit(PAGE_SIZE);}}>
                {['5','10','15'].map(m => <option key={m} value={m}>Within {m} miles</option>)}
              </select>
            </label>
            <label>Activity
              <select value={category} onChange={e => {setCategory(e.target.value); setLimit(PAGE_SIZE);}}>
                <option value="all">All activities</option>
                {categories.map(item => <option value={item} key={item}>{item}</option>)}
              </select>
            </label>
            <label>Organizer
              <select value={sourceKind} onChange={e => {setSourceKind(e.target.value as SourceKind | 'all'); setLimit(PAGE_SIZE);}}>
                <option value="all">All organizers ({filteredByOtherFilters.length})</option>
                {SOURCE_KINDS.map(kind => <option value={kind} key={kind}>{sourceLabels[kind]} ({organizerCounts.get(kind) ?? 0})</option>)}
              </select>
            </label>
            <label className="teens"><input type="checkbox" checked={showTeens} onChange={e => {setShowTeens(e.target.checked); setLimit(PAGE_SIZE);}} />Include teen-only events</label>
            <button type="button" className="apply" onClick={() => setPanel(null)}>Show {count.toLocaleString('en-US')} {count === 1 ? 'event' : 'events'}</button>
          </section>
        </aside>
        <div className="agenda">
          <label className="search">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
            <input type="search" aria-label="Search events" value={query} placeholder="Search events, libraries or towns" onChange={e => {setQuery(e.target.value); setLimit(PAGE_SIZE);}}/>
          </label>
          <div className="results-bar">
            <div className="ranges" role="group" aria-label="Date range">
              <button type="button" aria-pressed={weekend} onClick={() => {pickDate('all','all',!weekend);setCalendarMonth((weekday === 0 ? first : saturday).slice(0,7));}}>This weekend</button>
              {CALENDAR_RANGE_OPTIONS.map(days => <button type="button" key={days} aria-pressed={rangeDays === days && !hasSelection} onClick={() => pickRange(days)} title={(countsByRange.get(days) ?? 0) + ' events'}>{days} days</button>)}
            </div>
            <span className="total" role="status">{count.toLocaleString('en-US')} {count === 1 ? 'event' : 'events'}{activeDay && ' · ' + activeDay}</span>
          </div>
          {example && <p className="snapshot">Saved calendar for {from} – {dateInfo.get(addDays(first,daily-1))?.shortLabel}</p>}
          {!standalone && (data.health !== 'current' || retryError) && <div className="snapshot">
            {retryError || data.message} <button type="button" className="link" onClick={retry} disabled={refreshing}>{refreshing ? 'Checking…' : 'Try again'}</button>
          </div>}
          {Array.from(grouped, ([day, items]) => (
            <section key={day} className="day-group" aria-labelledby={'day-' + day}>
              <h2 id={'day-' + day}>{dateInfo.get(day)?.label}</h2>
              {items.map(event => {
                const key = event.id + event.startLocal;
                const time = formatEventTime(event);
                const duration = formatDuration(event);
                const source = event.source.split(' · via ')[0];
                const open = expanded === key;
                const info = 'event-' + visible.indexOf(event);
                return <article className="listing" key={key}>
                  <div className="line">
                    <time dateTime={event.allDay ? day : event.startLocal}>{time.time} {time.period && <span>{time.period}</span>}</time>
                    <div className="what">
                      <h3><button type="button" aria-controls={info} aria-expanded={open} onClick={() => setExpanded(open ? '' : key)}>{event.title}</button></h3>
                      <p>{source} <span>· {event.distance.toFixed(1)} mi</span></p>
                      {event.scheduleNotice && <strong className="notice">Schedule change</strong>}
                    </div>
                    <div className="who">
                      <span>{event.ages === 'Family / all ages' || event.ages === 'Ages 0–99' ? 'All ages' : event.ages}</span>
                      <span className={event.registrationStatus.includes('closed') ? 'notice' : ''}>{event.registrationStatus}</span>
                    </div>
                    <span className="expand" aria-hidden="true"><Arrow /></span>
                  </div>
                  <div id={info} className="details" hidden={!open}>
                    {open && <>
                      {event.scheduleNotice && <p className="notice">{event.scheduleNotice}</p>}
                      {event.description && <p>{event.description}</p>}
                      <dl>
                        <div><dt>When</dt><dd>{formatEventDateTime(event)}{!event.allDay && duration !== 'Time listed' && ' · ' + duration}</dd></div>
                        <div><dt>Where</dt><dd>{event.venue || source}{event.address && <><br/>{event.address}</>}</dd></div>
                        <div><dt>Activity</dt><dd>{event.category} · {event.sourceKind}</dd></div>
                        <div><dt>Source</dt><dd>{event.source}</dd></div>
                      </dl>
                      <a href={event.registrationUrl || event.url} target="_blank" rel="noopener noreferrer">Open event page <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 16 16 4M5 4h11v11"/></svg></a>
                    </>}
                  </div>
                </article>;
              })}
            </section>
          ))}
          {!count && <div className="empty"><h2>No events found</h2><p>Try another day or a larger search area.</p><button type="button" className="link" onClick={clearFilters}>Clear all filters</button></div>}
          {limit < count && <button className="more" type="button" onClick={() => setLimit(n => n + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, count-limit)} more events</button>}
        </div>
      </main>
      <footer>
        <span>{example ? 'Saved' : 'Updated'} {formatSavedAt(data.updatedAt)} · {data.sourceStatus.connected} of {data.sourceStatus.attempted} sources responded</span>
        <a href={standalone ? '#sources' : '/sources'}>Source report</a>
      </footer>
    </>
  );
}
