import { EventDateOverride, GregorianDate } from 'khmer-calendar-engine';
import { createEventRule, engine, holidayNames, holidayNote, holidaySourceIds, holidayStatus, parseArrivalClock, year, type Catalog, type Event, type Names } from './model.ts';

export type CancelledHolidayAudit = { id: string; en: string; km: string; note?: string; sourceIds: string[] };
export type PreviewRow = {
  date: string; id: string; eventId?: string; en: string; km: string; kind: string; basis: string;
  sourceIds: string[]; cancelled?: boolean; note?: string; cancelledHoliday?: CancelledHolidayAudit;
};
const khmerDigits = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
export function khmerNumber(value: number): string { return String(value).replace(/\d/g, digit => khmerDigits[Number(digit)]); }
export function ordinalSuffix(value: number): string {
  const hundred = value % 100, ten = value % 10;
  if (hundred >= 11 && hundred <= 13) return 'th';
  return ten === 1 ? 'st' : ten === 2 ? 'nd' : ten === 3 ? 'rd' : 'th';
}
function khmerPeriod(hour24: number, minute: number): string {
  if (hour24 < 3) return 'រំលងអធ្រាត្រ';
  if (hour24 < 12) return 'ព្រឹក';
  if (hour24 === 12 && minute === 0) return 'ថ្ងៃត្រង់';
  if (hour24 < 15) return 'រសៀល';
  if (hour24 < 20) return 'ល្ងាច';
  return 'យប់';
}
function formatNewYearArrivalTime(hour24: number, minute: number, second: number | null, isOfficial: boolean, isKhmer: boolean): string {
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  if (isKhmer) {
    const period = khmerPeriod(hour24, minute);
    const status = isOfficial ? '(ម៉ោងផ្លូវការ)' : '(ម៉ោងប៉ាន់ស្មាន)';
    const digits = second !== null
      ? `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`
      : `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    return `ម៉ោង ${digits.replace(/\d/g, d => khmerDigits[Number(d)])} ${period} ${status}`;
  }
  const amPm = hour24 < 12 ? 'AM' : 'PM';
  const status = isOfficial ? '(Official time)' : '(Estimated time)';
  const timeStr = second !== null
    ? `${hour12}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')} ${amPm}`
    : `${hour12}:${String(minute).padStart(2, '0')} ${amPm}`;
  return `${timeStr} ${status}`;
}
export function arrivalDisplayForYear(data: Pick<Catalog, 'newYearArrivals'>, selectedYear: number): { en: string; km: string; sourceIds: string[] } {
  const record = data.newYearArrivals?.find(a => a.year === selectedYear && a.status === 'evidenced');
  if (record && record.status === 'evidenced') {
    const clock = parseArrivalClock(record.localTime);
    if (clock) {
      const hour24 = Math.floor(clock.minuteOfDay / 60), minute = clock.minuteOfDay % 60;
      return {
        en: formatNewYearArrivalTime(hour24, minute, clock.second, true, false),
        km: formatNewYearArrivalTime(hour24, minute, clock.second, true, true),
        sourceIds: record.sourceIds,
      };
    }
  }
  const estimate = engine.newYear(selectedYear).arrivalEstimate;
  return {
    en: formatNewYearArrivalTime(estimate.hour, estimate.minute, null, false, false),
    km: formatNewYearArrivalTime(estimate.hour, estimate.minute, null, false, true),
    sourceIds: [],
  };
}
export function resolveDisplayNames(rawNames: Names, anniversaryBase: number | undefined, selectedYear: number, eventId?: string, data?: Pick<Catalog, 'newYearArrivals'>): Names {
  let result = rawNames;
  if (anniversaryBase !== undefined && (result.en.includes('{anniversary}') || result.km.includes('{anniversary}'))) {
    const anniversary = selectedYear - anniversaryBase;
    result = {
      en: result.en.replaceAll('{anniversary}', `${anniversary}${ordinalSuffix(anniversary)}`),
      km: result.km.replaceAll('{anniversary}', khmerNumber(anniversary)),
    };
  }
  if (eventId === 'khmer_new_year_1' && data) {
    const arrival = arrivalDisplayForYear(data, selectedYear);
    result = {
      en: result.en ? `${result.en} ${arrival.en}` : arrival.en,
      km: result.km ? `${result.km} ${arrival.km}` : arrival.km,
    };
  }
  return result;
}
export function eventNames(event: Event, selectedYear: number, data?: Pick<Catalog, 'newYearArrivals'>): Names {
  return resolveDisplayNames(event.names, event.anniversaryBase, selectedYear, event.id, data);
}
export function preview(data: Catalog, selectedYear: number): { rows: PreviewRow[]; issues: string[] } {
  year(selectedYear, 'preview year');
  const rows: PreviewRow[] = [], issues: string[] = [];
  const recorded = data.eventCalendars?.find(c => c.year === selectedYear);
  if (recorded) for (const event of recorded.events) rows.push({
    date: event.date, id: event.id, eventId: event.eventId, ...event.names,
    kind: event.kind, basis: 'Recorded', sourceIds: event.sourceIds,
  });
  for (const event of data.events) {
    if (recorded?.coverage === 'complete' && event.rule) continue;
    const dates = new Map<string, { basis: string; sourceIds: string[] }>();
    if (event.dates) for (const date of event.dates) if (Number(date.slice(0, 4)) === selectedYear) dates.set(date, { basis: 'Recorded', sourceIds: event.sourceIds });
    if (event.rule) {
      const rule = createEventRule(event.id, event.rule);
      const anchors = new Set<number>();
      // Maximum offset + duration can cross two Gregorian year boundaries.
      for (let y = Math.max(engine.minYear, selectedYear - 2); y <= Math.min(engine.maxYear, selectedYear + 2); y++) anchors.add(y);
      const overrides = data.overrides.filter(o => o.eventId === event.id);
      for (const o of overrides) if (o.dates.some(d => Number(d.slice(0, 4)) === selectedYear)) anchors.add(o.year);
      for (const anchor of anchors) {
        const o = overrides.find(o => o.year === anchor);
        const replacement = o ? new EventDateOverride(event.id, anchor, o.dates.map(iso => {
          const [y, m, d] = iso.split('-').map(Number); return new GregorianDate(y, m, d);
        }), o.sourceId, o.reason) : undefined;
        try {
          for (const value of engine.evaluateRule(anchor, rule, replacement)) {
            if (value.date.year !== selectedYear) continue;
            if (event.kind === 'historical' && event.originalDate && value.date.iso < event.originalDate) continue;
            const corrected = value.basis === 'source_override';
            if (corrected || !dates.has(value.date.iso)) dates.set(value.date.iso, { basis: corrected ? 'Corrected' : 'Calculated', sourceIds: corrected ? [value.sourceId!] : event.sourceIds });
          }
        } catch (error) { issues.push(`${event.id}, anchor ${anchor}: ${String(error)}`); }
      }
    }
    const names = eventNames(event, selectedYear, data);
    const arrivalSources = event.id === 'khmer_new_year_1' ? arrivalDisplayForYear(data, selectedYear).sourceIds : [];
    for (const [date, detail] of dates) {
      if (rows.some(row => row.date === date && (row.id === event.id || row.eventId === event.id))) continue;
      rows.push({ date, id: event.id, eventId: event.id, ...names, kind: event.kind, ...detail, sourceIds: [...new Set([...detail.sourceIds, ...arrivalSources])] });
    }
  }
  for (const calendar of data.holidayCalendars.filter(c => c.year === selectedYear)) for (const h of calendar.holidays) {
    const status = holidayStatus(h);
    const resolvedSourceIds = holidaySourceIds(h, calendar);
    const resolvedNote = holidayNote(h, data);
    const base = data.events.find(e => e.id === (h.eventId ?? h.id))?.anniversaryBase;
    const names = resolveDisplayNames(holidayNames(h, data), base, selectedYear, h.eventId ?? h.id, data);
    for (const date of h.dates) {
      const existing = rows.find(row => row.date === date && (row.id === h.id || (h.eventId !== undefined && row.eventId === h.eventId)));
      if (status === 'cancelled') {
        if (existing) {
          existing.cancelledHoliday = { id: h.id, en: names.en, km: names.km, note: resolvedNote, sourceIds: resolvedSourceIds };
        } else {
          rows.push({ date, id: h.id, eventId: h.eventId, ...names, kind: 'official', basis: 'Cancelled holiday', sourceIds: resolvedSourceIds, cancelled: true, note: resolvedNote });
        }
        continue;
      }
      const details = {
        en: names.en || existing?.en || '',
        km: names.km || existing?.km || '',
        kind: status === 'draft' ? 'draft' : 'official',
        basis: status === 'draft' ? 'Awaiting review' : 'Official holiday',
        sourceIds: resolvedSourceIds,
        note: resolvedNote,
      };
      if (existing) Object.assign(existing, details, { sourceIds: [...new Set([...existing.sourceIds, ...resolvedSourceIds])] });
      else rows.push({ date, id: h.id, eventId: h.eventId, ...details });
    }
  }
  rows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0);
  return { rows, issues };
}
