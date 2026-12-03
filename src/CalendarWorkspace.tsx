import { useMemo, useState } from 'react';
import { holidayDisplayNote, holidayNames, holidayNote, holidayStatus, type Catalog, type Holiday, type PublicHolidayNote } from './model.ts';
import { arrivalForDates, preview, resolveDisplayNames } from './preview.ts';
import { PublicationPreview } from './YearTools.tsx';
import { FIRST_TEMPLATE_YEAR } from './generate-year.ts';

const byText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function CalendarWorkspace({ data, selectedYear, hidden, edit, generate, importData }: {
  data: Catalog; selectedYear: number; hidden: boolean;
  edit: (kind: 'holiday' | 'event', id?: string) => void; generate: () => void; importData: () => void;
}) {
  const [filter, setFilter] = useState('all'), [query, setQuery] = useState(''), [limit, setLimit] = useState(60);
  const [hasAnnouncement, setHasAnnouncement] = useState(false);
  const calendar = data.holidayCalendars.find(c => c.year === selectedYear);
  const eventCalendar = data.eventCalendars?.find(c => c.year === selectedYear);
  const calculated = useMemo(() => preview(data, selectedYear), [data, selectedYear]);
  const eventIds = useMemo(() => new Set(data.events.map(e => e.id)), [data.events]);
  function holidayNotes(h: Holiday, dates: string[]) {
    const display = holidayDisplayNote(h, data);
    return {
      notes: display ? [{ display, dates }] : [],
      note: !display && holidayStatus(h) === 'cancelled' ? holidayNote(h, data) : undefined,
    };
  }
  const records = [
    ...(calendar?.holidays ?? []).flatMap(h => {
      const dates = h.dates.filter(date => !eventCalendar?.events.some(e => e.id === h.id && e.date === date));
      if (!dates.length) return [];
      const status = holidayStatus(h);
      const base = data.events.find(e => e.id === (h.eventId ?? h.id))?.anniversaryBase;
      const names = resolveDisplayNames(holidayNames(h, data), base, selectedYear);
      const linkedEventId = h.eventId && eventIds.has(h.eventId) ? h.eventId : undefined;
      return [{ id: h.id, kind: 'holiday' as const, linkedEventId, names, dates, draft: status === 'draft', cancelled: status === 'cancelled', ...holidayNotes(h, dates), basis: status === 'draft' ? 'Awaiting review' : status === 'cancelled' ? 'Cancelled holiday' : 'Official holiday', editable: true }];
    }),
    ...(eventCalendar?.events ?? []).map(e => {
      const holiday = calendar?.holidays.find(h => h.id === e.id && h.dates.includes(e.date));
      const status = holiday ? holidayStatus(holiday) : undefined;
      const eventId = holiday?.eventId ?? e.eventId;
      const linkedEventId = eventId && eventIds.has(eventId) ? eventId : undefined;
      const names = holiday ? resolveDisplayNames(holidayNames(holiday, data), data.events.find(event => event.id === eventId)?.anniversaryBase, selectedYear) : e.names;
      return { id: e.id, kind: holiday ? 'holiday' as const : 'event' as const, linkedEventId, recorded: true, names, dates: [e.date], draft: status === 'draft', cancelled: status === 'cancelled', ...(holiday ? holidayNotes(holiday, [e.date]) : { notes: [], note: undefined }), basis: status ? status === 'draft' ? 'Awaiting review' : status === 'cancelled' ? 'Cancelled holiday' : 'Official holiday' : 'Recorded event', editable: !!holiday };
    }),
    ...data.events.filter(e => {
      if (eventCalendar?.coverage === 'complete' && e.rule) return false;
      const allForEvent = calculated.rows.filter(r => r.eventId === e.id);
      if (filter !== 'event' && allForEvent.length > 0 && allForEvent.every(r => r.kind === 'official' || r.kind === 'draft')) return false;
      return true;
    }).map(e => {
      const rows = filter === 'event'
        ? calculated.eventRows.filter(r => (r.eventId ?? r.id) === e.id).sort((a, b) => byText(a.date, b.date))
        : calculated.rows.filter(r => r.id === e.id && !['official', 'draft'].includes(r.kind));
      const names = resolveDisplayNames(e.names, e.anniversaryBase, selectedYear);
      const cancelledAudit = rows.find(r => r.cancelledHoliday)?.cancelledHoliday;
      const noteDates = new Map<PublicHolidayNote, string[]>();
      for (const row of rows) {
        const display = row.cancelledHoliday?.displayNote ?? row.displayNote;
        if (display) noteDates.set(display, [...(noteDates.get(display) ?? []), row.date]);
      }
      const baseBasis = rows.some(r => r.basis === 'Corrected') ? 'Adjusted event' : rows.some(r => r.basis === 'Official holiday') ? 'Official holiday' : rows.some(r => r.basis === 'Awaiting review') ? 'Awaiting review' : e.rule ? 'Calculated event' : 'Recorded event';
      return { id: e.id, kind: 'event' as const, linkedEventId: undefined, names, dates: rows.map(r => r.date), draft: false, cancelled: false, notes: Array.from(noteDates, ([display, dates]) => ({ display, dates })), note: undefined, basis: cancelledAudit ? `${baseBasis} · Leave cancelled` : baseBasis, editable: true };
    }),
  ].map(r => {
    const arrival = 'recorded' in r ? undefined : arrivalForDates(data, selectedYear, r.linkedEventId ?? r.id, r.dates);
    const names = arrival && r.dates.length === 1 ? resolveDisplayNames(r.names, undefined, selectedYear, arrival) : r.names;
    return { ...r, names, datedArrival: r.dates.length > 1 ? arrival : undefined };
  }).filter(r => (filter === 'all' || (filter === 'draft' ? r.draft : r.kind === filter)) && `${r.names.en} ${r.names.km} ${r.datedArrival?.en ?? ''} ${r.datedArrival?.km ?? ''} ${r.id} ${r.dates.join(' ')}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => byText(a.dates[0] ?? '9999', b.dates[0] ?? '9999') || byText(a.id, b.id));
  const commonBasis = records.length && records.every(r => r.basis === records[0].basis) ? records[0].basis : null;
  return <div hidden={hidden}>
    <div className="calendar-controls">
      <div className="row-actions"><button onClick={importData}>Import</button><button onClick={() => edit('event')}>+ Add event</button><button onClick={() => edit('holiday')}>+ Add holiday</button></div>
      <div className="calendar-filters"><input aria-label="Search calendar" value={query} onChange={e => { setQuery(e.target.value); setLimit(60); }} placeholder="Search names or dates…" /><select aria-label="Calendar filter" value={filter} onChange={e => { setFilter(e.target.value); setLimit(60); }}><option value="all">All records</option><option value="holiday">Official holidays</option><option value="event">Events</option><option value="draft">Awaiting review</option></select></div>
    </div>
    <div className={`calendar-workbench ${hasAnnouncement ? 'has-announcement' : ''}`}>
      <PublicationPreview onFileChange={setHasAnnouncement} />
      <div>
        {!calendar && <section className="generate-year"><div><strong>{selectedYear} public holidays</strong><p>{selectedYear >= FIRST_TEMPLATE_YEAR ? 'Start with calculated dates and check the announcement.' : 'Add the dates from the announcement.'}</p></div>{selectedYear >= FIRST_TEMPLATE_YEAR && <button className="primary" onClick={generate}>Generate year</button>}</section>}
        <section className="panel calendar-list">
          <div className="list-count">{records.length} {records.length === 1 ? 'record' : 'records'}{commonBasis && ` · ${commonBasis}`}</div>
          {calculated.issues.length > 0 && <div className="notice error" role="alert">{calculated.issues.join('\n')}</div>}
          {records.length ? <div className="record-list">{records.slice(0, limit).map(r => <article key={`${r.kind}/${r.id}/${r.dates[0] ?? ''}`} className={r.cancelled ? 'cancelled' : ''}>
            <div className="calendar-dates">{r.dates.length ? r.dates.map(date => <time key={date} dateTime={date}>{new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</time>) : <span>No dates<br />in {selectedYear}</span>}</div>
            <div className="calendar-name"><h3>{r.names.en || r.names.km}</h3>{r.names.en && r.names.km && <p lang="km">{r.names.km}</p>}
              {r.datedArrival && <p><time dateTime={r.datedArrival.date}>{r.datedArrival.date}</time> · {r.datedArrival.en} · <span lang="km">{r.datedArrival.km}</span></p>}
              {(!commonBasis || r.note) && <span className={`record-basis ${r.draft ? 'pending' : ''}`}>{!commonBasis ? (r.note ? `${r.basis} · ${r.note}` : r.basis) : r.note}</span>}
              {r.notes.map(({ display, dates }) => <div key={dates.join(',')} className="holiday-note">
                {dates.length < r.dates.length && <small>{dates.join(', ')}</small>}
                <p lang="en">{display.en}</p><p lang="km">{display.km}</p>
              </div>)}</div>
            <div className="row-actions">{r.linkedEventId && <button onClick={() => edit('event', r.linkedEventId)}>Edit event</button>}{r.editable ? <button onClick={() => edit(r.kind, r.id)}>Edit</button> : <span className="record-basis">Imported</span>}</div>
          </article>)}</div> : <div className="empty"><h3>{query || filter !== 'all' ? 'No matching records' : 'No records yet'}</h3><p>{query || filter !== 'all' ? 'Change the filter or search.' : 'Generate the holidays, import a list, or add an event.'}</p></div>}
          {records.length > limit && <div className="pagination"><button onClick={() => setLimit(limit + 60)}>Show more</button></div>}
        </section>
      </div>
    </div>
  </div>;
}
