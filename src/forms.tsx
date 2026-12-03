import { cloneElement, isValidElement, useId, useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { dateRange } from './imports.ts';
import { CHINESE_FESTIVAL_IDS, holidayDisplayNote, holidayStatus, type Catalog, type CatalogRule, type Event, type Holiday, type Override, type PublicHolidayNote, type Source } from './model.ts';
import { resolveDisplayNames } from './preview.ts';
import { SourceControl, type SaveSource } from './SourceControl.tsx';

export function Field({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  const id = useId();
  return <div className="field"><label id={`${id}-label`} htmlFor={id}>{label}</label>{isValidElement(children) ? cloneElement(children as ReactElement<Record<string, unknown>>, { id, 'aria-labelledby': `${id}-label`, 'aria-describedby': help ? `${id}-help` : undefined }) : children}{help && <small id={`${id}-help`}>{help}</small>}</div>;
}
const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const optional = (name: string, value: string) => value ? { [name]: value } : {};
export function parseDates(value: string): string[] {
  return value.split(/[\s,;]+/).filter(Boolean).flatMap(token => {
    if (token.includes('..')) { const parts = token.split('..'); if (parts.length !== 2) throw new Error('Use start..end for a date range'); return dateRange(parts[0], parts[1]); }
    return [token];
  });
}
function submit(handler: (form: FormData) => void, attempt: (fn: () => void) => void) {
  return (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); event.stopPropagation(); const data = new FormData(event.currentTarget); attempt(() => handler(data)); };
}
type Actions = { attempt: (fn: () => void) => void; cancel: () => void; remove?: () => void };
function FormActions({ edit, cancel, remove }: { edit?: boolean; cancel: () => void; remove?: () => void }) {
  return <div className="form-actions"><button className="primary" type="submit">{edit ? 'Update draft' : 'Add to draft'}</button><button type="button" onClick={cancel}>Cancel</button>{remove && <button type="button" className="text-danger remove-record" onClick={remove}>Remove record</button>}</div>;
}

export function SourceForm({ item, save, attempt, cancel, government = false }: Actions & { item?: Source; government?: boolean; save: (item: Source) => void }) {
  return <form className="editor" onSubmit={submit(f => save({ id: text(f, 'id'), title: text(f, 'title'), publisher: text(f, 'publisher'), kind: text(f, 'kind') as Source['kind'], ...optional('url', text(f, 'url')), ...optional('reference', text(f, 'reference')), ...optional('referenceKm', text(f, 'referenceKm')), ...optional('publishedOn', text(f, 'publishedOn')), ...optional('notes', text(f, 'notes')) }), attempt)}>
    <div className="section-heading"><h2>{item ? 'Edit reference' : 'Add reference'}</h2></div>
    <div className="form-grid">
      <Field label="Source ID" help="Stable lowercase ID; it stays the same when wording changes."><input name="id" required readOnly={!!item} defaultValue={item?.id} placeholder="government-holidays-2026" /></Field>
      <Field label="Source kind"><select name="kind" defaultValue={item?.kind ?? (government ? 'government' : 'other')}><option value="government">Government publication</option>{!government && <><option value="calendar">Calendar / almanac</option><option value="historical">Historical reference</option><option value="other">Other reference</option></>}</select></Field>
      <Field label="Publication title"><input name="title" required defaultValue={item?.title} /></Field>
      <Field label="Issuing authority / publisher"><input name="publisher" required defaultValue={item?.publisher} /></Field>
      <Field label="Public URL"><input name="url" type="url" defaultValue={item?.url} placeholder="https://…" /></Field>
      <Field label="Document reference" help="Instrument number, page, edition or other locator."><input name="reference" defaultValue={item?.reference} /></Field>
      <Field label="Khmer document reference" help="Optional official Khmer decree or instrument title."><input lang="km" name="referenceKm" defaultValue={item?.referenceKm} /></Field>
      <Field label="Publication date"><input name="publishedOn" type="date" defaultValue={item?.publishedOn} /></Field>
    </div>
    <Field label="Review notes"><textarea name="notes" rows={3} defaultValue={item?.notes} placeholder="What was checked, amendments, or unresolved details" /></Field>
    <FormActions edit={!!item} cancel={cancel} />
  </form>;
}

export function EventForm({ item, data, save, attempt, cancel, saveSource, remove, children }: Actions & { item?: Event; data: Catalog; saveSource: SaveSource; children?: ReactNode; save: (item: Event) => void }) {
  const [mode, setMode] = useState(item?.rule?.type ?? 'explicit');
  const [kind, setKind] = useState<Event['kind']>(item?.kind ?? 'observance');
  const [eventId, setEventId] = useState(item?.id ?? '');
  const [chineseId, setChineseId] = useState(item?.id && CHINESE_FESTIVAL_IDS.has(item.id) ? item.id : 'chinese_new_year_days');
  const rule = item?.rule as any;
  const initialFirstYear = String(rule?.fromYear ?? Math.max(1800, Number(item?.originalDate?.slice(0, 4) ?? 1800)));
  const [firstYear, setFirstYear] = useState(initialFirstYear);
  const [origMinYear, setOrigMinYear] = useState(Math.max(1800, Number(item?.originalDate?.slice(0, 4) ?? 1800)));
  const inheritingHolidays = item ? data.holidayCalendars.flatMap(c => c.holidays).filter(h => h.eventId === item.id && h.names === undefined).length : 0;
  return <form className="editor" onSubmit={submit(f => {
    const id = text(f, 'id');
    const descriptionEn = text(f, 'descriptionEn'), descriptionKm = text(f, 'descriptionKm');
    const event: Event = {
      id, kind, names: { en: text(f, 'en'), km: text(f, 'km') }, sourceIds: f.getAll('sourceIds').map(String),
      ...optional('originalDate', text(f, 'originalDate')),
      ...(data.schemaVersion < 4 && (descriptionEn || descriptionKm) ? { description: { en: descriptionEn, km: descriptionKm } } : {}),
    };
    if (mode === 'explicit') event.dates = parseDates(text(f, 'dates'));
    else {
      const rule: any = { type: mode, offset: Number(text(f, 'offset')), duration: Number(text(f, 'duration')), fromYear: Number(text(f, 'fromYear')), throughYear: Number(text(f, 'throughYear')) };
      if (['solar', 'solar_nth_weekday', 'khmer_lunar'].includes(mode)) { rule.month = Number(text(f, 'month')); rule.day = Number(text(f, 'day')); }
      if (mode === 'solar_nth_weekday') rule.occurrence = Number(text(f, 'occurrence'));
      if (mode === 'khmer_lunar') { rule.waxing = text(f, 'waxing') === 'true'; rule.monthPolicy = text(f, 'monthPolicy'); }
      if (mode === 'chinese_festival') {
        rule.monthPolicy = text(f, 'chineseMonthPolicy') || 'cn-reference-utc8';
      }
      if (data.schemaVersion < 4) rule.id = id;
      event.rule = rule as CatalogRule;
      const anniversaryBase = text(f, 'anniversaryBase');
      if (anniversaryBase) event.anniversaryBase = Number(anniversaryBase);
    }
    save(event);
  }, attempt)}>
    <div className="section-heading"><h2>{item ? 'Edit event' : 'Add an event'}</h2><p>Use an original date for a historical fact, and add recurrence only when an annual commemoration is intended.{inheritingHolidays > 0 ? ` Editing names affects ${inheritingHolidays} inheriting official holiday rows.` : ''}</p></div>
    <div className="form-grid">
      <Field label="Event ID"><input name="id" required readOnly={!!item || mode === 'chinese_festival'} value={eventId} onChange={e => setEventId(e.target.value)} placeholder="stable-event-id" /></Field>
      <Field label="Event kind"><select value={kind} onChange={e => setKind(e.target.value as Event['kind'])}><option value="observance">Observance</option><option value="traditional">Traditional festival</option><option value="historical">Historical event</option></select></Field>
      <Field label="English name"><input name="en" defaultValue={item?.names.en} /></Field>
      <Field label="Khmer name"><input lang="km" name="km" defaultValue={item?.names.km} /></Field>
      <Field label="Sources"><SourceControl data={data} saveSource={saveSource} multiple value={item?.sourceIds} /></Field>
      <Field label="Original historical date" help="Retained separately from annual commemorations."><input type="date" name="originalDate" required={kind === 'historical'} defaultValue={item?.originalDate} onChange={e => {
        if (kind !== 'historical') return;
        const nextMin = e.target.value ? Math.max(1800, Number(e.target.value.slice(0, 4))) : 1800;
        const currentFirst = Number(firstYear);
        if (!Number.isFinite(currentFirst) || currentFirst === origMinYear || currentFirst < nextMin) setFirstYear(String(nextMin));
        setOrigMinYear(nextMin);
      }} /></Field>
    </div>
    <Field label="Date method"><select value={mode} onChange={e => {
      const nextMode = e.target.value;
      setMode(nextMode);
      if (nextMode === 'chinese_festival' && !item) setEventId(chineseId);
    }}><option value="explicit">Explicit dates / one-time event</option><option value="solar">Annual Gregorian date</option><option value="khmer_lunar">Khmer lunar recurrence</option><option value="chinese_festival">Chinese traditional festival</option><option value="solar_nth_weekday">Nth weekday of a month</option><option value="new_year_first">Khmer New Year — first day</option><option value="new_year_middle">Khmer New Year — middle day(s)</option><option value="new_year_last">Khmer New Year — last day</option></select></Field>
    {mode === 'explicit' ? <Field label="Event dates" help="One date per line, or a range such as 2026-04-14..2026-04-16."><textarea name="dates" rows={3} required defaultValue={item?.dates?.join('\n') ?? item?.originalDate} placeholder="YYYY-MM-DD" /></Field> : <div className="rule-box">
      <h3>Recurrence parameters</h3>
      <div className="form-grid">
        {mode === 'khmer_lunar' ? <>
          <Field label="Lunar month"><select name="month" defaultValue={rule?.month ?? 7}>{['Migasir', 'Boss', 'Meak', 'Phalkun', 'Chet', 'Pisakh', 'Jestha', 'Asadh', 'Srapon', 'Phutrobot', 'Assoch', 'Kattik', 'First Asadh', 'Second Asadh'].map((m, i) => <option key={i} value={i}>{m}</option>)}</select></Field>
          <Field label="Lunar day"><input name="day" type="number" required min={1} max={15} defaultValue={rule?.day ?? 1} /></Field>
          <Field label="Phase"><select name="waxing" defaultValue={String(rule?.waxing ?? true)}><option value="true">Waxing — Keut</option><option value="false">Waning — Roach</option></select></Field>
          <Field label="Asadh policy"><select name="monthPolicy" defaultValue={rule?.monthPolicy ?? 'exact'}><option value="exact">Exact month</option><option value="ordinary_or_second_asadh">Ordinary or second Asadh</option></select></Field>
        </> : mode === 'chinese_festival' ? <>
          <Field label="Chinese festival"><select name="chineseFestivalId" disabled={!!item} value={chineseId} onChange={e => {
            setChineseId(e.target.value);
            if (!item) setEventId(e.target.value);
          }}><option value="chinese_new_year_days">Chinese New Year (3 Days)</option><option value="chinese_new_year_eve">Chinese New Year's Eve</option><option value="chinese_kitchen_god_festival">Kitchen God Festival (Xiaonian)</option><option value="chinese_spirit_parade">Spirit Parade / Lantern Festival</option><option value="chinese_zongzi_festival">Dragon Boat / Zongzi Festival (Duanwu)</option><option value="chinese_ghost_festival">Ghost Festival (Zhongyuan)</option><option value="chinese_mid_autumn_festival">Mid-Autumn Festival (Mooncake)</option><option value="chinese_qingming_festival">Qingming (Tomb Sweeping) Festival</option><option value="chinese_winter_solstice">Winter Solstice (Dongzhi)</option></select></Field>
          <Field label="Calculation profile"><select name="chineseMonthPolicy" defaultValue={rule?.monthPolicy ?? 'cn-reference-utc8'}><option value="cn-reference-utc8">CN Reference UTC+8 (Tong Shu standard, recommended)</option><option value="archive-v1">Archive V1 (Legacy 2000–2030 dataset match)</option></select></Field>
        </> : ['solar', 'solar_nth_weekday'].includes(mode) ? <>
          <Field label="Gregorian month"><input name="month" type="number" min={1} max={12} required defaultValue={rule?.month} /></Field>
          <Field label={mode === 'solar' ? 'Day of month' : 'Weekday (Monday 1 – Sunday 7)'}><input name="day" type="number" min={1} max={mode === 'solar' ? 31 : 7} required defaultValue={rule?.day} /></Field>
          {mode === 'solar_nth_weekday' && <Field label="Occurrence (1–5)"><input name="occurrence" type="number" min={1} max={5} required defaultValue={rule?.occurrence ?? 1} /></Field>}
        </> : null}
        <Field label="First anchor year"><input name="fromYear" type="number" min={1800} max={2200} required value={firstYear} onChange={e => setFirstYear(e.target.value)} /></Field>
        <Field label="Last anchor year"><input name="throughYear" type="number" min={1800} max={2200} required defaultValue={rule?.throughYear ?? 2200} /></Field>
        <Field label="Offset in days"><input name="offset" type="number" min={-366} max={366} required defaultValue={rule?.offset ?? 0} /></Field>
        <Field label="Duration in days"><input name="duration" type="number" min={1} max={366} required defaultValue={rule?.duration ?? 1} /></Field>
        <Field label="Anniversary base year" help="Optional. Use {anniversary} in the names."><input name="anniversaryBase" type="number" min={1} max={2200} defaultValue={item?.anniversaryBase} /></Field>
      </div>
    </div>}
    {data.schemaVersion < 4 && <div className="form-grid"><Field label="English description"><textarea name="descriptionEn" rows={3} defaultValue={item?.description?.en} /></Field><Field label="Khmer description"><textarea name="descriptionKm" lang="km" rows={3} defaultValue={item?.description?.km} /></Field></div>}
    {children}
    <FormActions edit={!!item} cancel={cancel} remove={remove} />
  </form>;
}

export function HolidayForm({ item, data, selectedYear, save, attempt, cancel, saveSource, remove }: Actions & { item?: Holiday; data: Catalog; selectedYear: number; saveSource: SaveSource; save: (item: Holiday, coverage: 'partial' | 'complete', sharedNote?: PublicHolidayNote) => void }) {
  const current = data.holidayCalendars.find(c => c.year === selectedYear);
  const initialStatus = item ? holidayStatus(item) : 'draft';
  const [status, setStatus] = useState(initialStatus);
  const [eventId, setEventId] = useState(item?.eventId ?? '');
  const [inheritNames, setInheritNames] = useState(Boolean(item && item.eventId && item.names === undefined));
  const [customEn, setCustomEn] = useState(item?.names?.en ?? '');
  const [customKm, setCustomKm] = useState(item?.names?.km ?? '');
  const [sourceIds, setSourceIds] = useState(item ? (item.sourceIds ?? current?.sourceIds ?? []) : []);
  const linkedEvent = eventId ? data.events.find(e => e.id === eventId) : undefined;
  const inheritedNote = item?.noteId && data.holidayNotes && Object.hasOwn(data.holidayNotes, item.noteId) ? data.holidayNotes[item.noteId] : undefined;
  const publicNotes = Object.entries(data.holidayNotes ?? {}).filter((entry): entry is [string, PublicHolidayNote] => typeof entry[1] === 'object');
  const [noteChoice, setNoteChoice] = useState(item && holidayDisplayNote(item, data) ? item.noteId! : '');
  const selectedNote = publicNotes.find(([id]) => id === noteChoice)?.[1];
  const linkedRows = selectedNote ? data.holidayCalendars.flatMap(c => c.holidays).filter(h => h.noteId === noteChoice).length : 0;
  const initialNoteText = item?.note ?? (typeof inheritedNote === 'string' ? inheritedNote : '');
  return <form className="editor" onSubmit={submit(f => {
    const enteredNote = text(f, 'note');
    let noteId = item?.noteId && typeof inheritedNote === 'string' && enteredNote === inheritedNote ? item.noteId : undefined;
    let sharedNote: PublicHolidayNote | undefined;
    if (noteChoice) {
      noteId = noteChoice === ':new' ? text(f, 'newNoteId') : noteChoice;
      if (noteChoice === ':new' && Object.hasOwn(data.holidayNotes ?? {}, noteId)) throw new Error('This note ID already exists. Select the existing shared note or use another ID.');
      const publicText = (name: string, previous?: string) => {
        const value = String(f.get(name) ?? '');
        return previous !== undefined && value === previous.replace(/\r\n?/g, '\n') ? previous : value.trim();
      };
      const en = publicText('noteEn', selectedNote?.en), km = publicText('noteKm', selectedNote?.km);
      const questionEn = publicText('questionEn', selectedNote?.question?.en), questionKm = publicText('questionKm', selectedNote?.question?.km);
      if (Boolean(questionEn) !== Boolean(questionKm)) throw new Error('Enter the Ask AI question in both languages, or leave both fields empty.');
      sharedNote = { en, km, ...(questionEn ? { question: { en: questionEn, km: questionKm } } : {}) };
    }
    const holiday: Holiday = {
      id: text(f, 'id'),
      ...(data.schemaVersion < 4 || !inheritNames || !eventId
        ? { names: inheritNames && linkedEvent ? { en: linkedEvent.names.en, km: linkedEvent.names.km } : { en: text(f, 'en'), km: text(f, 'km') } }
        : {}),
      dates: parseDates(text(f, 'dates')),
      status,
      sourceIds: f.getAll('sourceIds').map(String),
      ...optional('eventId', eventId),
      ...(noteId ? { noteId } : optional('note', enteredNote)),
    };
    save(holiday, text(f, 'coverage') as 'partial' | 'complete', sharedNote);
  }, attempt)}>
    <div className="section-heading"><h2>{item ? 'Edit holiday' : 'Add holiday'} · {selectedYear}</h2></div>
    {eventId && <label className="checkbox"><input type="checkbox" checked={inheritNames} onChange={e => {
      const checked = e.target.checked;
      if (!checked && linkedEvent && !customEn && !customKm) {
        setCustomEn(linkedEvent.names.en);
        setCustomKm(linkedEvent.names.km);
      }
      setInheritNames(checked);
    }} />Inherit title from linked event</label>}
    <div className="form-grid">
      <Field label="English name"><input name="en" disabled={Boolean(inheritNames && linkedEvent)} value={inheritNames && linkedEvent ? linkedEvent.names.en : customEn} onChange={e => setCustomEn(e.target.value)} /></Field>
      <Field label="Khmer name"><input name="km" lang="km" disabled={Boolean(inheritNames && linkedEvent)} value={inheritNames && linkedEvent ? linkedEvent.names.km : customKm} onChange={e => setCustomKm(e.target.value)} /></Field>
    </div>
    <Field label="Holiday dates" help={`All dates must be in ${selectedYear}. Use one date per line or start..end.`}><textarea name="dates" required rows={3} defaultValue={item?.dates.join('\n')} placeholder={`${selectedYear}-04-14..${selectedYear}-04-16`} /></Field>
    {!item && <Field label="Holiday ID" help="A stable ID for future updates."><input name="id" required placeholder="stable-holiday-id" /></Field>}
    <Field label="Status"><select value={status} onChange={e => setStatus(e.target.value as NonNullable<Holiday['status']>)}><option value="draft">Awaiting review</option><option value="active">Designated holiday</option><option value="cancelled">Cancelled by publication</option></select></Field>
    {status !== 'draft' && <Field label="Government sources"><SourceControl data={data} saveSource={saveSource} government multiple value={sourceIds} onValueChange={setSourceIds} /></Field>}
    <details className="disclosure" open={status === 'cancelled' || !!noteChoice ? true : undefined}><summary>Sources & other details</summary>
      {item && <Field label="Holiday ID"><input name="id" readOnly defaultValue={item.id} /></Field>}
      {status === 'draft' && <Field label="Government sources"><SourceControl data={data} saveSource={saveSource} government multiple value={sourceIds} required={false} onValueChange={setSourceIds} /></Field>}
      <div className="form-grid"><Field label="Yearly coverage"><select name="coverage" defaultValue={current?.coverage ?? 'partial'}><option value="partial">Partial list / amendment</option><option value="complete">Complete yearly list</option></select></Field><Field label="Linked event (optional)"><select name="eventId" value={eventId} onChange={e => {
        const nextEventId = e.target.value;
        if (!nextEventId) {
          if (linkedEvent) {
            const sourceNames = inheritNames ? linkedEvent.names : { en: customEn, km: customKm };
            const resolved = resolveDisplayNames(sourceNames, linkedEvent.anniversaryBase, selectedYear);
            setCustomEn(resolved.en);
            setCustomKm(resolved.km);
          }
          setInheritNames(false);
        } else if (!item && !customEn && !customKm) {
          setInheritNames(true);
        }
        setEventId(nextEventId);
      }}><option value="">Independent holiday record</option>{data.events.map(e => <option value={e.id} key={e.id}>{e.names.en || e.names.km}</option>)}</select></Field></div>
      {data.schemaVersion >= 4 && <Field label="Holiday note"><select value={noteChoice} onChange={e => setNoteChoice(e.target.value)}>
        <option value="">Editorial note</option>
        {publicNotes.map(([id]) => <option key={id} value={id}>{id}</option>)}
        <option value=":new">Create a shared bilingual note</option>
      </select></Field>}
      {noteChoice ? <div key={noteChoice}>
        {noteChoice === ':new' ? <Field label="Shared note ID"><input name="newNoteId" required /></Field>
          : <p className="muted">This note is linked to {linkedRows} holiday {linkedRows === 1 ? 'row' : 'rows'}. Edits apply to every linked row.</p>}
        <div className="form-grid">
          <Field label="English public note"><textarea name="noteEn" lang="en" rows={4} maxLength={5000} required defaultValue={selectedNote?.en} /></Field>
          <Field label="Khmer public note"><textarea name="noteKm" lang="km" rows={4} maxLength={5000} required defaultValue={selectedNote?.km} /></Field>
          <Field label="English Ask AI question (optional)"><textarea name="questionEn" lang="en" rows={2} maxLength={500} defaultValue={selectedNote?.question?.en} /></Field>
          <Field label="Khmer Ask AI question (optional)"><textarea name="questionKm" lang="km" rows={2} maxLength={500} defaultValue={selectedNote?.question?.km} /></Field>
        </div>
      </div> : <Field label="Amendment / cancellation note"><textarea name="note" rows={2} required={status === 'cancelled'} defaultValue={initialNoteText} /></Field>}
    </details>
    <FormActions edit={!!item} cancel={cancel} remove={remove} />
  </form>;
}

export function OverrideForm({ item, data, selectedYear, save, attempt, cancel, saveSource, eventId, remove }: Actions & { item?: Override; data: Catalog; selectedYear: number; eventId: string; saveSource: SaveSource; save: (item: Override) => void }) {
  return <form className="editor" onSubmit={submit(f => save({ eventId: text(f, 'eventId'), year: Number(text(f, 'year')), dates: parseDates(text(f, 'dates')), sourceId: text(f, 'sourceId'), reason: text(f, 'reason') }), attempt)}>
    <div className="section-heading"><h2>Change dates for one year</h2><p>{data.events.find(e => e.id === eventId)?.names.en || eventId}. Other years keep the usual calculation. Leave dates empty to cancel this year.</p></div>
    <input type="hidden" name="eventId" value={eventId} />
    <div className="form-grid">
      <Field label="Anchor year"><input name="year" type="number" required min={1800} max={2200} defaultValue={item?.year ?? selectedYear} /></Field>
      <Field label="Supporting source"><SourceControl data={data} saveSource={saveSource} name="sourceId" value={item ? [item.sourceId] : []} /></Field>
    </div>
    <Field label="Replacement dates" help="These replace the entire occurrence list for the anchor year."><textarea name="dates" rows={3} defaultValue={item?.dates.join('\n')} placeholder="Empty means cancelled" /></Field>
    <Field label="Reason"><textarea name="reason" required rows={3} defaultValue={item?.reason} /></Field>
    <FormActions edit={!!item} cancel={cancel} remove={remove} />
  </form>;
}
