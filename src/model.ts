import { GregorianDate, KhmerCalendarEngine, createRule, type RecurrenceRule, type RuleInput } from 'khmer-calendar-engine';

export const engine = new KhmerCalendarEngine();
export const ENGINE_VERSION = engine.version;
export type Names = { en: string; km: string };
export type PublicHolidayNote = Names & { question?: Names };
export type HolidayNote = string | PublicHolidayNote;
export type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
export type RuleSpec = WithoutId<RuleInput>;
export type CatalogRule = RuleSpec & { id?: string };
export function createEventRule(eventId: string, rule: CatalogRule): RecurrenceRule {
  return createRule({ ...rule, id: eventId } as RuleInput);
}
export const CHINESE_FESTIVAL_IDS = new Set([
  'chinese_new_year_days',
  'chinese_new_year_eve',
  'chinese_kitchen_god_festival',
  'chinese_spirit_parade',
  'chinese_zongzi_festival',
  'chinese_ghost_festival',
  'chinese_mid_autumn_festival',
  'chinese_qingming_festival',
  'chinese_winter_solstice',
]);
export function parseArrivalClock(localTime: unknown): { minuteOfDay: number; second: number | null; precision: 'minute' | 'second' } | null {
  if (typeof localTime !== 'string') return null;
  const parts = localTime.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
  if (!parts) return null;
  const second = parts[3] !== undefined ? Number(parts[3]) : null;
  return { minuteOfDay: Number(parts[1]) * 60 + Number(parts[2]), second, precision: second === null ? 'minute' : 'second' };
}
export function isDefaultArrivalOffset(r: Pick<NewYearArrival, 'interpretedZone' | 'interpretedOffset'>): boolean {
  return r.interpretedZone === 'Asia/Phnom_Penh' && (r.interpretedOffset ?? '+07:00') === '+07:00';
}
export type Source = {
  id: string; title: string; publisher: string;
  kind: 'government' | 'calendar' | 'historical' | 'other';
  url?: string; reference?: string; referenceKm?: string; publishedOn?: string; notes?: string;
};
export type Event = {
  id: string; kind: 'traditional' | 'historical' | 'observance'; names: Names;
  sourceIds: string[]; description?: Names; originalDate?: string;
  dates?: string[]; rule?: CatalogRule; anniversaryBase?: number;
};
export type EventOccurrence = {
  id: string; date: string; kind: 'traditional' | 'historical' | 'observance'; names: Names;
  sourceIds: string[]; eventId?: string;
};
export type EventCalendar = {
  year: number; coverage: 'complete' | 'partial'; sourceIds: string[]; events: EventOccurrence[];
};
export type Holiday = {
  id: string; names?: Names; dates: string[]; status?: 'draft' | 'active' | 'cancelled';
  sourceIds?: string[]; eventId?: string; note?: string; noteId?: string;
};
export type HolidayCalendar = {
  year: number; coverage: 'complete' | 'partial'; sourceIds: string[]; holidays: Holiday[];
};
export type Override = { eventId: string; year: number; dates: string[]; sourceId: string; reason: string };
/** Source-tagged Moha Sangkran arrival observation. Evidence grade and dispute state are
 *  research metadata; the engine's arrivalEstimate is the prediction, never this record. */
export type NewYearArrivalClaim = {
  localDate: string; localTime: string; precision?: 'minute' | 'second';
  role?: 'traditional_arrival' | 'ceremony'; sourceIds: string[];
};
export type NewYearArrival = {
  year: number; status: 'evidenced' | 'disputed'; grade?: string; sourceIds: string[];
  zoneStated: boolean; interpretedZone: string; interpretedOffset?: string; zoneBasis?: string;
  retrieved: string; sourceConflictNote?: string; disputeReason?: string; claims?: NewYearArrivalClaim[];
} & ({
  status: 'evidenced'; localDate: string; localTime: string; minuteOfDay?: number;
  second?: number | null; precision?: 'minute' | 'second'; role: 'traditional_arrival' | 'ceremony'; grade: string;
} | { status: 'disputed'; disputeReason: string; claims: NewYearArrivalClaim[] });
export type Catalog = {
  schemaVersion: 2 | 3 | 4; dataVersion: string; sources: Source[]; events: Event[];
  eventCalendars?: EventCalendar[]; holidayCalendars: HolidayCalendar[];
  holidayNotes?: Record<string, HolidayNote>; overrides: Override[];
  /** Required at schemaVersion 3 and 4; absent in version 2 catalogs. */
  newYearArrivals?: NewYearArrival[];
};
export type Change = { section: string; id: string; action: 'added' | 'changed' | 'removed' };
export type HistoryEntry = { revision: number; at: string; note: string; changes: Change[] };
export type Workspace = { revision: number; data: Catalog; history: HistoryEntry[] };
export type Snapshot = { workspace: Workspace; etag: string; engineVersion: string };

export function holidayStatus(h: Holiday): 'draft' | 'active' | 'cancelled' { return h.status ?? 'active'; }
export function holidaySourceIds(h: Holiday, calendar: HolidayCalendar): string[] { return h.sourceIds ?? calendar.sourceIds; }
export function holidayNames(h: Holiday, catalog: Pick<Catalog, 'events'>): Names {
  return h.names ?? (h.eventId ? catalog.events.find(e => e.id === h.eventId)?.names : undefined) ?? { en: '', km: '' };
}
function resolveHolidayNote(h: Holiday, catalog: Pick<Catalog, 'holidayNotes'>): HolidayNote | undefined {
  if (h.note !== undefined) return h.note;
  return h.noteId && catalog.holidayNotes && Object.hasOwn(catalog.holidayNotes, h.noteId)
    ? catalog.holidayNotes[h.noteId]
    : undefined;
}
export function holidayNote(h: Holiday, catalog: Pick<Catalog, 'holidayNotes'>): string | undefined {
  const note = resolveHolidayNote(h, catalog);
  return typeof note === 'string' ? note : note?.en;
}
export function holidayDisplayNote(h: Holiday, catalog: Pick<Catalog, 'holidayNotes'>): PublicHolidayNote | undefined {
  const note = resolveHolidayNote(h, catalog);
  return typeof note === 'object' ? note : undefined;
}
export function arrivalClockFields(record: NewYearArrival) {
  if (record.status !== 'evidenced') return null;
  return parseArrivalClock(record.localTime);
}

export function emptyCatalog(): Catalog {
  return { schemaVersion: 4, dataVersion: '0.1.0', sources: [], events: [], holidayCalendars: [], overrides: [], newYearArrivals: [] };
}

export class ValidationError extends Error {}
function fail(path: string, message: string): never { throw new ValidationError(`${path}: ${message}`); }
export function object(value: unknown, path: string, fields: string[]): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'expected an object');
  for (const key of Object.keys(value)) if (!fields.includes(key)) fail(path, `unknown field “${key}”`);
  return value as Record<string, any>;
}
function text(value: unknown, path: string, max = 500, optional = false): asserts value is string {
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) fail(path, `expected ${optional ? 'text' : 'non-empty text'} (maximum ${max} characters)`);
}
export function id(value: unknown, path: string): asserts value is string {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(value)) fail(path, 'use 1–80 lowercase letters, numbers, dots, underscores or hyphens');
}
export function year(value: unknown, path: string): asserts value is number {
  if (!Number.isInteger(value) || Number(value) < engine.minYear || Number(value) > engine.maxYear) fail(path, `expected a year from ${engine.minYear} to ${engine.maxYear}`);
}
export function isoDate(value: unknown, path = 'date'): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(path, 'use YYYY-MM-DD');
  const [y, m, d] = value.split('-').map(Number);
  try { return new GregorianDate(y, m, d).iso; } catch { return fail(path, 'not a real Gregorian date'); }
}
export function names(value: unknown, path: string): void {
  const v = object(value, path, ['en', 'km']);
  text(v.en, `${path}.en`, 500, true); text(v.km, `${path}.km`, 500, true);
  if (!v.en.trim() && !v.km.trim()) fail(path, 'enter an English or Khmer name');
}
function array(value: unknown, path: string): asserts value is unknown[] {
  if (!Array.isArray(value) || value.length > 50000) fail(path, 'expected an array with at most 50,000 entries');
}
function unique(values: unknown[], path: string): void {
  if (new Set(values).size !== values.length) fail(path, 'duplicate entries');
}
function optionalText(v: Record<string, any>, field: string, path: string, max = 5000): void {
  if (v[field] !== undefined) text(v[field], `${path}.${field}`, max, false);
}
function validateSharedHolidayNote(value: unknown, path: string): void {
  if (typeof value === 'string') {
    text(value, path, 5000);
    return;
  }
  const note = object(value, path, ['en', 'km', 'question']);
  text(note.en, `${path}.en`, 5000);
  text(note.km, `${path}.km`, 5000);
  if (note.question !== undefined) {
    const question = object(note.question, `${path}.question`, ['en', 'km']);
    text(question.en, `${path}.question.en`, 500);
    text(question.km, `${path}.question.km`, 500);
  }
}
function dates(value: unknown, path: string, allowEmpty = false, expectedYear?: number): void {
  array(value, path); if (!allowEmpty && !value.length) fail(path, 'at least one date is required');
  value.forEach((date, i) => {
    const iso = isoDate(date, `${path}[${i}]`);
    if (expectedYear !== undefined && Number(iso.slice(0, 4)) !== expectedYear) fail(path, `all dates must be in ${expectedYear}`);
  });
  unique(value, path);
}
export function validateSource(input: unknown, path = 'source', schemaVersion = 4): Source {
  const fields = ['id', 'title', 'publisher', 'kind', 'url', 'reference', 'publishedOn', 'notes', ...(schemaVersion >= 4 ? ['referenceKm'] : [])];
  const v = object(input, path, fields);
  id(v.id, `${path}.id`); text(v.title, `${path}.title`); text(v.publisher, `${path}.publisher`);
  if (!['government', 'calendar', 'historical', 'other'].includes(v.kind)) fail(path, 'unknown source kind');
  for (const field of ['reference', 'referenceKm', 'notes', 'url']) optionalText(v, field, path);
  if (v.url) {
    let url: URL;
    try { url = new URL(v.url); } catch { return fail(`${path}.url`, 'invalid URL'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) fail(`${path}.url`, 'use a public HTTP(S) URL without credentials');
  }
  if (!v.url && !v.reference?.trim() && !v.referenceKm?.trim()) fail(path, 'provide a URL or a document reference');
  if (v.publishedOn !== undefined) isoDate(v.publishedOn, `${path}.publishedOn`);
  return v as Source;
}

export function validateCatalog(input: unknown): Catalog {
  const raw = object(input, 'catalog', ['schemaVersion', 'dataVersion', 'sources', 'events', 'eventCalendars', 'holidayCalendars', 'holidayNotes', 'overrides', 'newYearArrivals']);
  if (![1, 2, 3, 4].includes(raw.schemaVersion)) fail('schemaVersion', 'only versions 1, 2, 3 and 4 are supported');
  if (raw.schemaVersion >= 3 && raw.newYearArrivals === undefined) fail('newYearArrivals', `schemaVersion ${raw.schemaVersion} requires the arrival section; use an empty array when unused`);
  if (raw.schemaVersion < 3 && raw.newYearArrivals !== undefined) fail('newYearArrivals', 'the arrival section requires schemaVersion 3 or 4');
  if (raw.schemaVersion === 4 && raw.eventCalendars !== undefined) {
    array(raw.eventCalendars, 'eventCalendars');
    if (raw.eventCalendars.length > 0) fail('eventCalendars', 'recorded event calendars were retired in schemaVersion 4');
  }
  if (raw.schemaVersion < 4 && raw.holidayNotes !== undefined) fail('holidayNotes', 'holidayNotes requires schemaVersion 4');
  const v = raw.schemaVersion === 1 ? { ...raw, schemaVersion: 2, eventCalendars: raw.eventCalendars ?? [] } : raw;
  if (typeof v.dataVersion !== 'string' || !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/.test(v.dataVersion)) fail('dataVersion', 'use a version such as 0.1.0 or 2026.1.0');
  for (const key of ['sources', 'events', 'holidayCalendars', 'overrides']) array(v[key], key);
  if (v.schemaVersion < 4) array(v.eventCalendars, 'eventCalendars');
  if (v.holidayNotes !== undefined) {
    if (!v.holidayNotes || typeof v.holidayNotes !== 'object' || Array.isArray(v.holidayNotes)) fail('holidayNotes', 'expected an object mapping note IDs to shared notes');
    for (const [noteId, body] of Object.entries(v.holidayNotes)) {
      id(noteId, `holidayNotes.${noteId}`);
      validateSharedHolidayNote(body, `holidayNotes.${noteId}`);
    }
  }
  v.sources.forEach((source: unknown, i: number) => validateSource(source, `sources[${i}]`, v.schemaVersion));
  unique(v.sources.map((s: Source) => s.id), 'sources');
  const sources = new Map<string, Source>(v.sources.map((s: Source) => [s.id, s]));
  const eventIds = new Set<string>(v.events.map((e: Event) => e?.id));
  function sourceIds(value: unknown, path: string, government = false, allowEmpty = false) {
    array(value, path); if (!value.length && !allowEmpty) fail(path, 'at least one source is required'); unique(value, path);
    for (const sourceId of value) {
      id(sourceId, path);
      const source = sources.get(sourceId);
      if (!source) fail(path, `source “${sourceId}” does not exist`);
      if (government && source.kind !== 'government') fail(path, `“${sourceId}” is not a government publication`);
    }
  }
  v.events.forEach((input: unknown, i: number) => {
    const p = `events[${i}]`, e = object(input, p, ['id', 'kind', 'names', 'sourceIds', 'description', 'originalDate', 'dates', 'rule', 'anniversaryBase']);
    id(e.id, `${p}.id`); names(e.names, `${p}.names`); sourceIds(e.sourceIds, `${p}.sourceIds`);
    if (!['traditional', 'historical', 'observance'].includes(e.kind)) fail(p, 'unknown event kind');
    if (e.description !== undefined) {
      const d = object(e.description, `${p}.description`, ['en', 'km']);
      text(d.en, `${p}.description.en`, 5000, true); text(d.km, `${p}.description.km`, 5000, true);
      if (v.schemaVersion >= 4 && (d.en.trim() || d.km.trim())) fail(`${p}.description`, 'event descriptions were retired in schemaVersion 4');
    }
    if (e.originalDate !== undefined) isoDate(e.originalDate, `${p}.originalDate`);
    if (e.kind === 'historical' && !e.originalDate) fail(p, 'a historical event needs its original date');
    if ((e.rule !== undefined) === (e.dates !== undefined)) fail(p, 'choose explicit dates or a recurrence rule');
    const hasAnniversary = e.names.en.includes('{anniversary}') || e.names.km.includes('{anniversary}');
    if (hasAnniversary && e.anniversaryBase === undefined) fail(`${p}.names`, 'events with {anniversary} require anniversaryBase');
    if (e.anniversaryBase !== undefined) {
      if (!e.rule || !Number.isInteger(e.anniversaryBase) || e.anniversaryBase < 1 || e.anniversaryBase > engine.maxYear) fail(`${p}.anniversaryBase`, 'use a valid base year on a recurring event');
      if (!hasAnniversary) fail(`${p}.anniversaryBase`, 'the event name must contain {anniversary}');
    }
    if (e.dates !== undefined) {
      dates(e.dates, `${p}.dates`);
      if (e.kind === 'historical' && e.dates.some((d: string) => d < e.originalDate)) fail(p, 'an appearance cannot precede the original historical date');
    }
    if (e.rule !== undefined) {
      if (!e.rule || typeof e.rule !== 'object' || Array.isArray(e.rule)) fail(`${p}.rule`, 'Expected a rule object');
      if (v.schemaVersion >= 4) {
        if (e.rule.id !== undefined) fail(`${p}.rule`, 'rule ID is omitted in schemaVersion 4; the event ID is used');
      } else if (e.rule.id !== e.id) {
        fail(p, 'rule ID must match event ID');
      }
      object(e.rule, `${p}.rule`, ['type', 'month', 'day', 'waxing', 'occurrence', 'offset', 'duration', 'fromYear', 'throughYear', 'monthPolicy', ...(v.schemaVersion < 4 ? ['id'] : [])]);
      const required = e.rule.type === 'khmer_lunar' ? ['month', 'day', 'waxing'] : e.rule.type === 'solar_nth_weekday' ? ['month', 'day', 'occurrence'] : e.rule.type === 'solar' ? ['month', 'day'] : [];
      for (const field of required) if (e.rule[field] === undefined) fail(`${p}.rule`, `missing ${field}`);
      if (e.rule.type === 'chinese_festival') {
        if (!CHINESE_FESTIVAL_IDS.has(e.id)) fail(p, 'chinese_festival rules must use one of the 9 supported festival IDs');
        if (!['cn-reference-utc8', 'archive-v1'].includes(e.rule.monthPolicy)) fail(`${p}.rule.monthPolicy`, 'chinese_festival rules require monthPolicy to be cn-reference-utc8 or archive-v1');
      } else if (e.rule.type === 'khmer_lunar') {
        if (e.rule.monthPolicy !== undefined && !['exact', 'ordinary_or_second_asadh'].includes(e.rule.monthPolicy)) fail(`${p}.rule.monthPolicy`, 'khmer_lunar monthPolicy must be exact or ordinary_or_second_asadh');
        if (e.rule.monthPolicy === 'ordinary_or_second_asadh' && e.rule.month !== 7) fail(`${p}.rule.monthPolicy`, 'ordinary_or_second_asadh applies only to month 7 (Asadh)');
      } else if (e.rule.monthPolicy !== undefined) {
        fail(`${p}.rule.monthPolicy`, `monthPolicy is not supported on ${e.rule.type} rules`);
      }
      try { createEventRule(e.id, e.rule); } catch (error) { fail(`${p}.rule`, String(error)); }
      const fromYear = e.rule.fromYear ?? engine.minYear, throughYear = e.rule.throughYear ?? engine.maxYear;
      if (fromYear > throughYear) fail(`${p}.rule`, 'fromYear cannot exceed throughYear');
      if (e.kind === 'historical' && fromYear < Math.max(engine.minYear, Number(e.originalDate.slice(0, 4)))) fail(`${p}.rule`, 'the first anchor year cannot precede the historical event');
      if (e.anniversaryBase !== undefined && fromYear <= e.anniversaryBase && !(e.kind === 'historical' && e.originalDate && Number(e.originalDate.slice(0, 4)) === e.anniversaryBase && fromYear === e.anniversaryBase)) {
        fail(`${p}.rule`, 'the first anniversary year must be after anniversaryBase');
      }
    }
  });
  unique(v.events.map((e: Event) => e.id), 'events');
  const eventsMap = new Map<string, Event>(v.events.map((e: Event) => [e.id, e]));
  (v.eventCalendars ?? []).forEach((input: unknown, i: number) => {
    const p = `eventCalendars[${i}]`, c = object(input, p, ['year', 'coverage', 'sourceIds', 'events']);
    year(c.year, `${p}.year`);
    if (!['complete', 'partial'].includes(c.coverage)) fail(p, 'coverage must be complete or partial');
    sourceIds(c.sourceIds, `${p}.sourceIds`); array(c.events, `${p}.events`);
    c.events.forEach((input: unknown, j: number) => {
      const ep = `${p}.events[${j}]`, e = object(input, ep, ['id', 'date', 'kind', 'names', 'sourceIds', 'eventId']);
      id(e.id, `${ep}.id`); names(e.names, `${ep}.names`); sourceIds(e.sourceIds, `${ep}.sourceIds`);
      if (!['traditional', 'historical', 'observance'].includes(e.kind)) fail(ep, 'unknown event kind');
      const date = isoDate(e.date, `${ep}.date`);
      if (Number(date.slice(0, 4)) !== c.year) fail(`${ep}.date`, `must be in ${c.year}`);
      if (e.eventId !== undefined) { id(e.eventId, `${ep}.eventId`); if (!eventIds.has(e.eventId)) fail(ep, `linked event “${e.eventId}” does not exist`); }
    });
    unique(c.events.map((e: unknown) => (e as EventOccurrence).id), `${p}.events`);
  });
  unique((v.eventCalendars ?? []).map((c: EventCalendar) => c.year), 'eventCalendars');
  unique((v.eventCalendars ?? []).flatMap((c: EventCalendar) => c.events.map(e => e.id)), 'event occurrence IDs');
  v.holidayCalendars.forEach((input: unknown, i: number) => {
    const p = `holidayCalendars[${i}]`, c = object(input, p, ['year', 'coverage', 'sourceIds', 'holidays']);
    year(c.year, `${p}.year`);
    if (!['complete', 'partial'].includes(c.coverage)) fail(p, 'coverage must be complete or partial');
    array(c.holidays, `${p}.holidays`);
    const allowEmptyParentSources = c.holidays.every(h => {
      const row = h as Holiday | null;
      const st = row && typeof row === 'object' ? (row.status ?? (v.schemaVersion >= 4 ? 'active' : undefined)) : undefined;
      return !row || typeof row !== 'object' || st === 'draft' || (Array.isArray(row.sourceIds) && row.sourceIds.length > 0);
    });
    sourceIds(c.sourceIds, `${p}.sourceIds`, true, allowEmptyParentSources);
    const holidayFields = ['id', 'names', 'dates', 'status', 'sourceIds', 'eventId', 'note', ...(v.schemaVersion >= 4 ? ['noteId'] : [])];
    c.holidays.forEach((input: unknown, j: number) => {
      const hp = `${p}.holidays[${j}]`, h = object(input, hp, holidayFields);
      id(h.id, `${hp}.id`); dates(h.dates, `${hp}.dates`, false, c.year);
      if (h.eventId !== undefined) { id(h.eventId, `${hp}.eventId`); if (!eventsMap.has(h.eventId)) fail(hp, `linked event “${h.eventId}” does not exist`); }
      const status = v.schemaVersion >= 4 ? (h.status ?? 'active') : h.status;
      if (!['draft', 'active', 'cancelled'].includes(status)) fail(hp, 'status must be draft, active or cancelled');
      if (v.schemaVersion >= 4) {
        if (h.names !== undefined) names(h.names, `${hp}.names`);
        else if (h.eventId === undefined) fail(hp, 'names are required when eventId is omitted');
        if (h.sourceIds !== undefined) sourceIds(h.sourceIds, `${hp}.sourceIds`, true, status === 'draft');
        else if (status !== 'draft' && !c.sourceIds.length) fail(hp, 'at least one government source is required');
      } else {
        names(h.names, `${hp}.names`);
        sourceIds(h.sourceIds, `${hp}.sourceIds`, true, status === 'draft');
      }
      if (h.names && (h.names.en.includes('{anniversary}') || h.names.km.includes('{anniversary}'))) {
        if (!h.eventId || eventsMap.get(h.eventId)?.anniversaryBase === undefined) fail(`${hp}.names`, 'holiday name uses {anniversary} without an anniversaryBase on the linked event');
      }
      optionalText(h, 'note', hp);
      const notesMap = v.holidayNotes;
      if (h.noteId !== undefined) {
        id(h.noteId, `${hp}.noteId`);
        if (!notesMap || !Object.hasOwn(notesMap, h.noteId)) fail(hp, `holiday note “${h.noteId}” does not exist in holidayNotes`);
      }
      if (h.note !== undefined && h.noteId !== undefined) fail(hp, 'set either note or noteId, not both');
      if (status === 'cancelled' && h.note === undefined && h.noteId === undefined) fail(hp, 'a cancellation needs an explanation');
    });
    unique(c.holidays.map(h => (h as Holiday).id), `${p}.holidays`);
  });
  unique(v.holidayCalendars.map((c: HolidayCalendar) => c.year), 'holidayCalendars');
  v.overrides.forEach((input: unknown, i: number) => {
    const p = `overrides[${i}]`, o = object(input, p, ['eventId', 'year', 'dates', 'sourceId', 'reason']);
    year(o.year, `${p}.year`); dates(o.dates, `${p}.dates`, true);
    for (const date of o.dates) year(Number(date.slice(0, 4)), `${p}.dates`);
    sourceIds([o.sourceId], `${p}.sourceId`); text(o.reason, `${p}.reason`, 5000);
    const event = eventsMap.get(o.eventId);
    if (!event?.rule) fail(p, 'a correction must refer to a recurring event');
    const fromYear = event.rule.fromYear ?? engine.minYear, throughYear = event.rule.throughYear ?? engine.maxYear;
    if (o.year < fromYear || o.year > throughYear) fail(p, `override year ${o.year} lies outside the rule range ${fromYear}–${throughYear}`);
    if (event.kind === 'historical' && o.dates.some((d: string) => d < event.originalDate!)) fail(p, 'a correction cannot precede the original historical date');
  });
  unique(v.overrides.map((o: Override) => `${o.eventId}/${o.year}`), 'overrides');
  if (v.newYearArrivals !== undefined) {
    array(v.newYearArrivals, 'newYearArrivals');
    const clockFields = ['localDate', 'localTime', 'minuteOfDay', 'second', 'precision', 'role', 'grade'];
    const requiredEvidenced = v.schemaVersion >= 4 ? ['localDate', 'localTime', 'role', 'grade'] : clockFields;
    v.newYearArrivals.forEach((input: unknown, i: number) => {
      const p = `newYearArrivals[${i}]`, r = object(input, p,
        [...clockFields, 'year', 'status', 'sourceIds', 'zoneStated', 'interpretedZone', 'interpretedOffset', 'zoneBasis', 'retrieved', 'sourceConflictNote', 'disputeReason', 'claims']);
      year(r.year, `${p}.year`);
      if (r.status === 'evidenced') {
        for (const field of requiredEvidenced) if (r[field] === undefined) fail(p, `${field} is required when the arrival status is evidenced`);
      } else if (r.status === 'disputed') {
        for (const field of ['disputeReason', 'claims']) if (r[field] === undefined) fail(p, `${field} is required when the arrival status is disputed`);
        for (const field of clockFields) if (r[field] !== undefined) fail(p, `${field} belongs to evidenced arrivals; a disputed year carries its claims`);
      } else fail(p, 'status must be evidenced or disputed');
      if (typeof r.zoneStated !== 'boolean') fail(`${p}.zoneStated`, 'record whether the source itself states a time zone');
      text(r.interpretedZone, `${p}.interpretedZone`, 60);
      if (r.interpretedOffset !== undefined) {
        text(r.interpretedOffset, `${p}.interpretedOffset`, 10);
        if (!/^[+-]\d{2}:\d{2}$/.test(r.interpretedOffset)) fail(`${p}.interpretedOffset`, 'use a UTC offset such as +07:00');
      }
      optionalText(r, 'zoneBasis', p, 500); optionalText(r, 'sourceConflictNote', p, 1000);
      isoDate(r.retrieved, `${p}.retrieved`);
      sourceIds(r.sourceIds, `${p}.sourceIds`);
      if (r.status === 'evidenced') {
        if (r.claims !== undefined) fail(p, 'claims belong to disputed arrivals');
        if (!['traditional_arrival', 'ceremony'].includes(r.role)) fail(`${p}.role`, 'role must be traditional_arrival or ceremony');
        text(r.grade, `${p}.grade`, 20);
        const date = isoDate(r.localDate, `${p}.localDate`);
        if (Number(date.slice(0, 4)) !== r.year) fail(`${p}.localDate`, `must be in ${r.year}`);
        // The dataset records publications; it must never override validated festival dates.
        if (date !== engine.newYear(r.year).start.iso) fail(p, 'an evidenced arrival date must equal the engine festival start; record the disagreement as disputed');
        const clock = parseArrivalClock(r.localTime);
        if (!clock) fail(`${p}.localTime`, 'use HH:MM, or HH:MM:SS at second precision');
        if (r.precision !== undefined) {
          if (!['minute', 'second'].includes(r.precision)) fail(`${p}.precision`, 'precision must be minute or second');
          if (r.precision !== clock.precision) fail(`${p}.localTime`, 'use HH:MM, or HH:MM:SS at second precision');
        }
        if (r.minuteOfDay !== undefined) {
          if (!Number.isInteger(r.minuteOfDay) || r.minuteOfDay < 0 || r.minuteOfDay > 1439) fail(`${p}.minuteOfDay`, 'use a minute of day from 0 to 1439');
          if (r.minuteOfDay !== clock.minuteOfDay) fail(`${p}.localTime`, 'the clock must match minuteOfDay');
        }
        if (r.second !== undefined) {
          if (r.second !== null && !(Number.isInteger(r.second) && r.second >= 0 && r.second <= 59)) fail(`${p}.second`, 'use null, or 0–59 at second precision');
          if (clock.precision === 'minute' && r.second !== null) fail(`${p}.second`, 'minute precision records no seconds; use null');
          if (clock.precision === 'second' && !Number.isInteger(r.second)) fail(`${p}.second`, 'second precision requires the second value');
          if (r.second !== clock.second) fail(`${p}.second`, 'second value must match localTime');
        }
      }
      if (r.claims !== undefined) {
        array(r.claims, `${p}.claims`);
        if (!r.claims.length) fail(`${p}.claims`, 'a disputed arrival needs at least one claim');
        r.claims.forEach((input: unknown, j: number) => {
          const cp = `${p}.claims[${j}]`, c = object(input, cp, ['localDate', 'localTime', 'precision', 'role', 'sourceIds']);
          const date = isoDate(c.localDate, `${cp}.localDate`);
          if (Number(date.slice(0, 4)) !== r.year) fail(`${cp}.localDate`, `must be in ${r.year}`);
          if (v.schemaVersion < 4 && c.precision === undefined) fail(`${cp}.precision`, 'precision is required in schemaVersion 3');
          const clock = parseArrivalClock(c.localTime);
          if (!clock) fail(`${cp}.localTime`, 'use HH:MM, or HH:MM:SS at second precision');
          if (c.precision !== undefined) {
            if (!['minute', 'second'].includes(c.precision)) fail(`${cp}.precision`, 'precision must be minute or second');
            if (c.precision !== clock.precision) fail(`${cp}.localTime`, 'use HH:MM, or HH:MM:SS at second precision');
          }
          if (c.role !== undefined && !['traditional_arrival', 'ceremony'].includes(c.role)) fail(`${cp}.role`, 'role must be traditional_arrival or ceremony');
          sourceIds(c.sourceIds, `${cp}.sourceIds`);
        });
      }
      if (r.disputeReason !== undefined) text(r.disputeReason, `${p}.disputeReason`, 1000);
    });
    unique(v.newYearArrivals.map((r: any) => r.year), 'newYearArrivals');
  }
  return structuredClone(v) as Catalog;
}

export function publicationIssues(data: Catalog): string[] {
  const issues: string[] = [];
  for (const c of data.holidayCalendars) {
    const allRowsReady = c.holidays.length > 0 && c.holidays.every(h => holidayStatus(h) !== 'draft' && holidaySourceIds(h, c).length > 0);
    if (!c.sourceIds.length && !allRowsReady) issues.push(`Add the reviewed government publication for ${c.year} before exporting.`);
  }
  for (const e of data.events) if (!e.names.en.trim() || !e.names.km.trim()) issues.push(`Complete both names for event “${e.id}”.`);
  for (const c of data.eventCalendars ?? []) for (const e of c.events) if (!e.names.en.trim() || !e.names.km.trim()) issues.push(`Complete both names for recorded event “${e.id}”.`);
  for (const c of data.holidayCalendars) for (const h of c.holidays) {
    const status = holidayStatus(h), names = holidayNames(h, data), sourceIds = holidaySourceIds(h, c);
    if (status === 'draft') issues.push(`Review ${c.year} holiday “${h.id}” against the publication before exporting.`);
    else if (!sourceIds.length) issues.push(`Add the reviewed government publication for ${c.year} holiday “${h.id}” before exporting.`);
    if (!names.en.trim() || !names.km.trim()) issues.push(`Complete both names for ${c.year} holiday “${h.id}”.`);
  }
  if (!data.events.length && !data.holidayCalendars.length) issues.push('Add events or an official calendar before exporting.');
  return issues;
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).filter(k => (value as any)[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical((value as any)[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
const byCodeUnit = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
export function normalize(data: Catalog): Catalog {
  const c = structuredClone(data);
  const byId = (a: { id: string }, b: { id: string }) => byCodeUnit(a.id, b.id);
  c.sources.sort(byId); c.events.sort(byId); c.eventCalendars?.sort((a, b) => a.year - b.year); c.holidayCalendars.sort((a, b) => a.year - b.year);
  c.events.forEach(e => {
    e.sourceIds.sort(); e.dates?.sort();
    if (c.schemaVersion >= 4) {
      delete e.description;
      if (e.rule) {
        delete e.rule.id;
        if (e.rule.offset === 0) delete e.rule.offset;
        if (e.rule.duration === 1) delete e.rule.duration;
        if (e.rule.fromYear === engine.minYear) delete e.rule.fromYear;
        if (e.rule.throughYear === engine.maxYear) delete e.rule.throughYear;
        if (e.rule.type === 'khmer_lunar' && e.rule.monthPolicy === 'exact') delete e.rule.monthPolicy;
      }
    }
  });
  c.eventCalendars?.forEach(y => { y.sourceIds.sort(); y.events.sort((a, b) => byCodeUnit(a.date, b.date) || byCodeUnit(a.id, b.id)); y.events.forEach(e => e.sourceIds.sort()); });
  const usedNoteIds = new Set<string>();
  c.holidayCalendars.forEach(y => {
    y.sourceIds.sort(); y.holidays.sort(byId);
    y.holidays.forEach(h => {
      h.dates.sort();
      h.sourceIds?.sort();
      if (h.noteId) usedNoteIds.add(h.noteId);
      if (c.schemaVersion >= 4) {
        if ((h.status ?? 'active') === 'active') delete h.status;
        if (h.sourceIds !== undefined && canonical(h.sourceIds) === canonical(y.sourceIds)) delete h.sourceIds;
      }
    });
  });
  if (c.schemaVersion >= 4) {
    delete c.eventCalendars;
    if (c.holidayNotes) {
      for (const noteId of Object.keys(c.holidayNotes)) {
        if (!usedNoteIds.has(noteId)) delete c.holidayNotes[noteId];
      }
      if (!Object.keys(c.holidayNotes).length) delete c.holidayNotes;
    }
  }
  c.overrides.sort((a, b) => byCodeUnit(a.eventId, b.eventId) || a.year - b.year);
  c.overrides.forEach(o => o.dates.sort());
  if (c.newYearArrivals) {
    c.newYearArrivals.sort((a, b) => a.year - b.year);
    c.newYearArrivals.forEach(r => {
      r.sourceIds.sort();
      r.claims?.forEach(claim => {
        claim.sourceIds.sort();
        if (c.schemaVersion >= 4) delete claim.precision;
      });
      if (c.schemaVersion >= 4) {
        if (r.status === 'evidenced') { delete r.minuteOfDay; delete r.second; delete r.precision; }
        if (isDefaultArrivalOffset(r)) delete r.interpretedOffset;
      }
    });
  }
  return c;
}
export function upgradeCatalogToV4(input: unknown): Catalog {
  const catalog = validateCatalog(input);
  if (catalog.schemaVersion === 4) return normalize(catalog);
  if (catalog.eventCalendars?.length) {
    fail('eventCalendars', `cannot upgrade schemaVersion ${catalog.schemaVersion} catalog with ${catalog.eventCalendars.length} recorded event calendars; recorded occurrences would be lost`);
  }
  const withDescription = catalog.events.find(e => e.description && (e.description.en.trim() || e.description.km.trim()));
  if (withDescription) {
    fail('events', `cannot upgrade schemaVersion ${catalog.schemaVersion} catalog while event “${withDescription.id}” carries a non-empty description`);
  }
  const eventsById = new Map(catalog.events.map(e => [e.id, e]));
  const next = structuredClone(catalog) as Catalog;
  next.schemaVersion = 4;
  next.newYearArrivals = next.newYearArrivals ?? [];
  delete next.eventCalendars;
  for (const s of next.sources) {
    if (s.kind === 'government' && s.referenceKm === undefined && s.notes) {
      const match = s.notes.match(/^(?:📜\s*)?(អនុក្រឹត្យលេខ\s*[០-៩0-9]+\s*អនក្រ\.បក[^\n]*)(?:\n+([\s\S]*))?$/);
      if (match) {
        s.referenceKm = `📜 ${match[1].trim()}`;
        const rest = match[2]?.trim();
        if (rest) s.notes = rest; else delete s.notes;
      }
    }
  }
  for (const e of next.events) {
    delete e.description;
    if (e.rule) delete e.rule.id;
  }
  for (const cal of next.holidayCalendars) for (const h of cal.holidays) {
    const linked = h.eventId ? eventsById.get(h.eventId) : undefined;
    if (linked && h.names && canonical(h.names) === canonical(linked.names)) delete h.names;
  }
  return normalize(validateCatalog(next));
}
export function changes(before: Catalog, after: Catalog): Change[] {
  const result: Change[] = [];
  if (before.schemaVersion !== after.schemaVersion) result.push({ section: 'Schema', id: `v${after.schemaVersion}`, action: 'changed' });
  if (before.dataVersion !== after.dataVersion) result.push({ section: 'Version', id: after.dataVersion, action: 'changed' });
  function compare(section: string, a: any[], b: any[], key: (v: any) => string) {
    const left = new Map(a.map(v => [key(v), v])), right = new Map(b.map(v => [key(v), v]));
    for (const [id, value] of right) {
      if (!left.has(id)) result.push({ section, id, action: 'added' });
      else if (canonical(left.get(id)) !== canonical(value)) result.push({ section, id, action: 'changed' });
    }
    for (const id of left.keys()) if (!right.has(id)) result.push({ section, id, action: 'removed' });
  }
  const a = normalize(before), b = normalize(after);
  compare('Source', a.sources, b.sources, v => v.id); compare('Event', a.events, b.events, v => v.id);
  compare('Event calendar', (a.eventCalendars ?? []).map(v => ({ ...v, events: undefined })), (b.eventCalendars ?? []).map(v => ({ ...v, events: undefined })), v => String(v.year));
  compare('Recorded event', (a.eventCalendars ?? []).flatMap(c => c.events.map(e => ({ ...e, year: c.year }))), (b.eventCalendars ?? []).flatMap(c => c.events.map(e => ({ ...e, year: c.year }))), v => `${v.year}/${v.id}`);
  compare('Calendar', a.holidayCalendars.map(v => ({ ...v, holidays: undefined })), b.holidayCalendars.map(v => ({ ...v, holidays: undefined })), v => String(v.year));
  compare('Holiday', a.holidayCalendars.flatMap(c => c.holidays.map(h => ({ ...h, year: c.year }))), b.holidayCalendars.flatMap(c => c.holidays.map(h => ({ ...h, year: c.year }))), v => `${v.year}/${v.id}`);
  compare('Holiday note', Object.entries(a.holidayNotes ?? {}).map(([id, note]) => ({ id, note })), Object.entries(b.holidayNotes ?? {}).map(([id, note]) => ({ id, note })), v => v.id);
  compare('Correction', a.overrides, b.overrides, v => `${v.eventId}/${v.year}`);
  compare('New Year arrival', a.newYearArrivals ?? [], b.newYearArrivals ?? [], v => String(v.year));
  return result;
}
