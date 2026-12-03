import { EventDateOverride, GregorianDate } from 'khmer-calendar-engine';
import { createEventRule, engine, holidayDisplayNote, holidayNames, holidayNote, holidaySourceIds, holidayStatus, parseArrivalClock, year, type Catalog, type Event, type Names, type PublicHolidayNote } from './model.ts';

export type CancelledHolidayAudit = { id: string; en: string; km: string; note?: string; displayNote?: PublicHolidayNote; sourceIds: string[] };
export type PreviewRow = {
  date: string; id: string; eventId?: string; en: string; km: string; kind: string; basis: string;
  sourceIds: string[]; cancelled?: boolean; note?: string; displayNote?: PublicHolidayNote; cancelledHoliday?: CancelledHolidayAudit;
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
export function arrivalForDates(data: Pick<Catalog, 'newYearArrivals'>, selectedYear: number, eventId: string, dates: readonly string[]): (Names & { date: string; sourceIds: string[] }) | undefined {
  if (eventId !== 'khmer_new_year_1' || !dates.length) return;
  const record = data.newYearArrivals?.find(a => a.year === selectedYear);
  if (record?.status === 'evidenced' && record.role === 'traditional_arrival') {
    const clock = parseArrivalClock(record.localTime);
    if (clock) {
      if (!dates.includes(record.localDate)) return;
      const hour24 = Math.floor(clock.minuteOfDay / 60), minute = clock.minuteOfDay % 60;
      return {
        date: record.localDate,
        en: formatNewYearArrivalTime(hour24, minute, clock.second, true, false),
        km: formatNewYearArrivalTime(hour24, minute, clock.second, true, true),
        sourceIds: record.sourceIds,
      };
    }
  }
  const celebration = engine.newYear(selectedYear);
  if (!dates.includes(celebration.start.iso)) return;
  const estimate = celebration.arrivalEstimate;
  return {
    date: celebration.start.iso,
    en: formatNewYearArrivalTime(estimate.hour, estimate.minute, null, false, false),
    km: formatNewYearArrivalTime(estimate.hour, estimate.minute, null, false, true),
    sourceIds: [],
  };
}
export function resolveDisplayNames(rawNames: Names, anniversaryBase: number | undefined, selectedYear: number, arrival?: Names): Names {
  let result = rawNames;
  if (anniversaryBase !== undefined && (result.en.includes('{anniversary}') || result.km.includes('{anniversary}'))) {
    const anniversary = selectedYear - anniversaryBase;
    result = {
      en: result.en.replaceAll('{anniversary}', `${anniversary}${ordinalSuffix(anniversary)}`),
      km: result.km.replaceAll('{anniversary}', khmerNumber(anniversary)),
    };
  }
  if (arrival) {
    result = {
      en: result.en ? `${result.en} ${arrival.en}` : arrival.en,
      km: result.km ? `${result.km} ${arrival.km}` : arrival.km,
    };
  }
  return result;
}
export function evaluateEventOccurrenceDates(data: Pick<Catalog, 'overrides'>, event: Event, selectedYear: number): Map<string, { basis: 'Calculated' | 'Corrected' | 'Recorded'; sourceIds: string[] }> {
  const dates = new Map<string, { basis: 'Calculated' | 'Corrected' | 'Recorded'; sourceIds: string[] }>();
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
      for (const value of engine.evaluateRule(anchor, rule, replacement)) {
        if (value.date.year !== selectedYear) continue;
        if (event.kind === 'historical' && event.originalDate && value.date.iso < event.originalDate) continue;
        const corrected = value.basis === 'source_override';
        if (corrected || !dates.has(value.date.iso)) dates.set(value.date.iso, { basis: corrected ? 'Corrected' : 'Calculated', sourceIds: corrected ? [value.sourceId!] : event.sourceIds });
      }
    }
  }
  return dates;
}
export function preview(data: Catalog, selectedYear: number): { rows: PreviewRow[]; eventRows: PreviewRow[]; issues: string[] } {
  year(selectedYear, 'preview year');
  const rows: PreviewRow[] = [], issues: string[] = [];
  function presentation(names: Names, base: number | undefined, id: string, date: string, sourceIds: string[]) {
    const arrival = arrivalForDates(data, selectedYear, id, [date]);
    return {
      ...resolveDisplayNames(names, base, selectedYear, arrival),
      sourceIds: arrival ? [...new Set([...sourceIds, ...arrival.sourceIds])] : sourceIds,
    };
  }
  const recorded = data.eventCalendars?.find(c => c.year === selectedYear);
  if (recorded) for (const event of recorded.events) rows.push({
    date: event.date, id: event.id, eventId: event.eventId, ...event.names,
    kind: event.kind, basis: 'Recorded', sourceIds: event.sourceIds,
  });
  for (const event of data.events) {
    if (recorded?.coverage === 'complete' && event.rule) continue;
    let dates = new Map<string, { basis: 'Calculated' | 'Corrected' | 'Recorded'; sourceIds: string[] }>();
    try {
      dates = evaluateEventOccurrenceDates(data, event, selectedYear);
    } catch (error) {
      issues.push(`${event.id}, year ${selectedYear}: ${String(error)}`);
    }
    for (const [date, detail] of dates) {
      if (rows.some(row => row.date === date && (row.id === event.id || row.eventId === event.id))) continue;
      const sources = event.id === 'khmer_new_year_1' && detail.basis === 'Corrected'
        ? [...new Set([...event.sourceIds, ...detail.sourceIds])] : detail.sourceIds;
      rows.push({ date, id: event.id, eventId: event.id, kind: event.kind, basis: detail.basis,
        ...presentation(event.names, event.anniversaryBase, event.id, date, sources) });
    }
  }
  // Keep the cultural occurrences for the Events filter. A linked holiday may have other dates.
  const eventRows = rows.slice();
  for (const calendar of data.holidayCalendars.filter(c => c.year === selectedYear)) for (const h of calendar.holidays) {
    const status = holidayStatus(h);
    const resolvedSourceIds = holidaySourceIds(h, calendar);
    const displayNote = holidayDisplayNote(h, data);
    const notes = { note: holidayNote(h, data), ...(displayNote && { displayNote }) };
    const base = data.events.find(e => e.id === (h.eventId ?? h.id))?.anniversaryBase;
    const rawNames = holidayNames(h, data);
    for (const date of h.dates) {
      const archived = recorded?.events.some(e => e.id === h.id && e.date === date);
      const display = archived ? { ...resolveDisplayNames(rawNames, base, selectedYear), sourceIds: resolvedSourceIds }
        : presentation(rawNames, base, h.eventId ?? h.id, date, resolvedSourceIds);
      const existing = rows.find(row => row.date === date && row.id === h.id)
        ?? (h.eventId === undefined ? undefined : rows.find(row => row.date === date && row.eventId === h.eventId));
      if (status === 'cancelled') {
        if (existing) {
          existing.cancelledHoliday = { id: h.id, en: display.en, km: display.km, sourceIds: resolvedSourceIds, ...notes };
        } else {
          rows.push({ date, id: h.id, eventId: h.eventId, ...display, kind: 'official', basis: 'Cancelled holiday', cancelled: true, ...notes });
        }
        continue;
      }
      const details = {
        en: display.en || existing?.en || '',
        km: display.km || existing?.km || '',
        kind: status === 'draft' ? 'draft' : 'official',
        basis: status === 'draft' ? 'Awaiting review' : 'Official holiday',
        sourceIds: display.sourceIds,
        ...notes,
      };
      if (existing) Object.assign(existing, details, { sourceIds: [...new Set([...existing.sourceIds, ...display.sourceIds])] });
      else rows.push({ date, id: h.id, eventId: h.eventId, ...details });
    }
  }
  rows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0);
  return { rows, eventRows, issues };
}
