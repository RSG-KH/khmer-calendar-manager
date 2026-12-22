import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonical, changes, CHINESE_FESTIVAL_IDS, ENGINE_VERSION, holidayNames, normalize, publicationIssues, upgradeCatalogToV4, validateCatalog, type Catalog, type NewYearArrival } from '../src/model.ts';
import { dateRange, parseCsv, planImport } from '../src/imports.ts';
import { preview } from '../src/preview.ts';
import { buildExport } from '../server/store.ts';
import { catalog, holidayImport, source } from './fixtures.ts';

test('engine preview includes second Asadh without implying an official holiday', () => {
  const result = preview(catalog(), 2026);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.rows.map(r => [r.date, r.basis, r.kind]), [['2026-07-30', 'Calculated', 'traditional']]);
});
test('historical original dates stay separate from explicit annual commemorations', () => {
  const data = catalog();
  data.events.push({ id: 'test-history', kind: 'historical', names: { en: 'Test historical event', km: 'សាកល្បង' }, sourceIds: [source.id], originalDate: '1993-09-24', dates: ['1993-09-24'] });
  assert.equal(preview(validateCatalog(data), 2026).rows.some(r => r.id === 'test-history'), false);
  const event = data.events[1]; delete event.dates;
  event.rule = { type: 'solar', month: 9, day: 24, fromYear: 1993 };
  assert.equal(preview(validateCatalog(data), 2026).rows.find(r => r.id === event.id)?.date, '2026-09-24');
  assert.equal(event.originalDate, '1993-09-24');
  event.rule.fromYear = 1900;
  assert.throws(() => validateCatalog(data), /cannot precede/);
  event.rule.fromYear = 1993; event.rule.month = 1; event.rule.day = 1;
  assert.equal(preview(validateCatalog(data), 1993).rows.some(r => r.id === event.id), false);
  data.overrides.push({ eventId: event.id, year: 1993, dates: ['1993-01-01'], sourceId: source.id, reason: 'Invalid test correction' });
  assert.throws(() => validateCatalog(data), /cannot precede/);
});
test('partial imports preserve omitted records; complete imports expose removals', () => {
  const first = planImport(catalog(), holidayImport(), 'json');
  assert.equal(first.data.holidayCalendars[0].holidays.length, 1);
  const another = { id: 'another', names: { en: 'Another test', km: 'សាកល្បង' }, dates: ['2026-01-01'], status: 'active' };
  const partial = planImport(first.data, holidayImport([another]), 'json');
  assert.equal(partial.data.holidayCalendars[0].holidays.length, 2);
  assert.equal(partial.destructive, false);
  const complete = planImport(partial.data, holidayImport([another], 'complete'), 'json');
  assert.equal(complete.data.holidayCalendars[0].holidays.length, 1);
  assert.ok(complete.changes.some(c => c.id === '2026/test-holiday' && c.action === 'removed'));
  assert.equal(complete.destructive, true);
  assert.deepEqual(planImport(complete.data, holidayImport([another], 'complete'), 'json').changes, []);
});
test('changed stable IDs are conflicts; a cancelled designation retains its record', () => {
  const first = planImport(catalog(), holidayImport(), 'json').data;
  const incoming = JSON.parse(holidayImport()); incoming.holidays[0].dates = ['2026-07-31'];
  assert.ok(planImport(first, JSON.stringify(incoming), 'json').conflicts.some(c => c.id === '2026/test-holiday'));
  incoming.holidays[0].status = 'cancelled'; incoming.holidays[0].note = 'Test cancellation';
  const result = planImport(first, JSON.stringify(incoming), 'json');
  assert.equal(preview(result.data, 2026).rows.find(r => r.kind === 'official')?.basis, 'Cancelled holiday');
  incoming.holidays[0].note = '';
  assert.throws(() => planImport(first, JSON.stringify(incoming), 'json'), /non-empty text/);
  delete incoming.holidays[0].note;
  assert.throws(() => planImport(first, JSON.stringify(incoming), 'json'), /cancellation needs/);
});
test('CSV handles quoted commas, multiline text, escaped quotes and leap-day ranges', () => {
  const csv = '\uFEFFid,en,km,start,end,status,eventId,note\r\na,"Day, one",សាកល្បង,2024-02-28,2024-03-01,active,,"Line one\nLine ""two"""\r\n';
  const rows = parseCsv(csv);
  assert.equal(rows[0].en, 'Day, one'); assert.equal(rows[0].note, 'Line one\nLine "two"');
  const plan = planImport(catalog(), csv, 'csv', { source, year: 2024, coverage: 'partial' });
  assert.deepEqual(plan.data.holidayCalendars[0].holidays[0].dates, ['2024-02-28', '2024-02-29', '2024-03-01']);
  assert.throws(() => parseCsv('id,en,km,start\na,"bad,,2026-01-01'), /unclosed/);
  assert.throws(() => parseCsv('id,en,km,start,typo\na,x,y,2026-01-01,z'), /unknown column/);
  assert.throws(() => dateRange('2026-02-29'), /real Gregorian date/);
  assert.throws(() => dateRange('2026-12-31', '2027-01-01'), /within one year/);
});
test('invalid records and broken references are rejected before mutation', () => {
  const checks: ((d: any) => void)[] = [
    d => { d.events[0].rule.secondAsadh = true; },
    d => { delete d.events[0].rule.waxing; },
    d => { d.events[0].rule.day = 1.5; },
    d => { d.events[0].sourceIds = ['missing']; },
    d => { d.events.push(structuredClone(d.events[0])); },
    d => { d.sources[0].url = 'file:///private/file.pdf'; },
  ];
  for (const mutate of checks) { const data = catalog(); mutate(data); assert.throws(() => validateCatalog(data)); }
  const incoming = JSON.parse(holidayImport()); incoming.source.kind = 'calendar';
  assert.throws(() => planImport(catalog(), JSON.stringify(incoming), 'json'), /government source/);
  incoming.source.kind = 'government'; incoming.holidays[0].dates = ['2025-01-01'];
  assert.throws(() => planImport(catalog(), JSON.stringify(incoming), 'json'), /all dates must be in 2026/);
});
test('corrections and cancellations retain source provenance and anchor semantics', () => {
  const data = catalog();
  data.overrides.push({ eventId: 'test-lent', year: 2026, dates: ['2026-07-31'], sourceId: source.id, reason: 'Test correction' });
  assert.deepEqual(preview(validateCatalog(data), 2026).rows.map(r => [r.date, r.basis]), [['2026-07-31', 'Corrected']]);
  data.overrides[0].dates = [];
  assert.equal(preview(validateCatalog(data), 2026).rows.length, 0);
  data.overrides[0].year = 2012; data.overrides[0].dates = ['2026-07-29'];
  assert.equal(preview(validateCatalog(data), 2026).rows.filter(r => r.basis === 'Corrected').length, 1);
});
test('Sangkran clocks and evidence follow the arrival date across corrections and holiday overlays', () => {
  const data = catalog(), event = data.events[0];
  event.id = 'khmer_new_year_1';
  event.rule = { type: 'solar', month: 4, day: 14 };
  for (const id of ['arrival', 'correction', 'decree']) data.sources.push({ ...source, id });
  const official = '2026-04-14', shifted = '2026-08-17';
  data.newYearArrivals = [{ year: 2026, status: 'evidenced', role: 'traditional_arrival', grade: 'A',
    localDate: official, localTime: '15:37', zoneStated: false, interpretedZone: 'Asia/Phnom_Penh',
    retrieved: '2026-09-18', sourceIds: ['arrival'] }];
  data.overrides.push({ eventId: event.id, year: 2026, dates: [official, shifted], sourceId: 'correction', reason: 'Test additional day' });
  const rows = () => preview(validateCatalog(data), 2026).rows;
  const [first, second] = rows();
  assert.deepEqual([first.date, second.date], [official, shifted]);
  assert.match(first.en, /3:37 PM \(Official time\)/);
  assert.match(first.km, /ម៉ោងផ្លូវការ/);
  assert.deepEqual(first.sourceIds, [source.id, 'correction', 'arrival']);
  assert.deepEqual([second.en, second.km, second.sourceIds], [event.names.en, event.names.km, [source.id, 'correction']]);

  // A holiday may retain the arrival date after the cultural event moves away from it.
  data.overrides[0].dates = [shifted];
  data.holidayCalendars = [{ year: 2026, coverage: 'partial', sourceIds: ['decree'],
    holidays: [{ id: 'day-one-holiday', eventId: event.id, dates: [official, shifted] }] }];
  const [holiday, merged] = rows();
  assert.equal(holiday.en, first.en);
  assert.deepEqual(holiday.sourceIds, ['decree', 'arrival']);
  assert.deepEqual([merged.en, merged.sourceIds], [event.names.en, [source.id, 'correction', 'decree']]);
  data.holidayCalendars[0].holidays[0].status = 'cancelled';
  data.holidayCalendars[0].holidays[0].note = 'Leave cancelled';
  data.overrides[0].dates = [official, shifted];
  const [cancelled] = rows();
  assert.deepEqual(cancelled.sourceIds, first.sourceIds);
  assert.deepEqual(cancelled.cancelledHoliday?.sourceIds, ['decree']);

  // A ceremony is a different observation. Only use the engine estimate on the start date.
  const record = data.newYearArrivals[0];
  assert.equal(record.status, 'evidenced');
  record.role = 'ceremony';
  const [estimated, other] = rows();
  assert.match(estimated.en, /\(Estimated time\)/);
  assert.match(estimated.km, /ម៉ោងប៉ាន់ស្មាន/);
  assert.deepEqual(estimated.sourceIds, [source.id, 'correction']);
  assert.equal(other.en, event.names.en);
  assert.deepEqual(other.sourceIds, [source.id, 'correction']);
});
test('source-rendered Sangkran titles retain their original clocks in a recorded calendar', async () => {
  const { readFile } = await import('node:fs/promises');
  const data = validateCatalog(JSON.parse(await readFile(new URL('../data/migrations/android-archive-and-rules.json', import.meta.url), 'utf8')));
  const overlays: number[] = [];
  assert.equal(data.eventCalendars!.length, 31);
  for (const calendar of data.eventCalendars!) {
    const archived = calendar.events.find(e => e.eventId === 'khmer_new_year_1')!;
    const holiday = data.holidayCalendars.find(c => c.year === calendar.year)?.holidays.find(h => h.id === archived.id && h.dates.includes(archived.date));
    const row = preview(data, calendar.year).rows.find(r => r.id === archived.id && r.date === archived.date)!;
    assert.deepEqual([row.en, row.km], [archived.names.en, archived.names.km], String(calendar.year));
    assert.equal(row.basis, holiday ? 'Official holiday' : 'Recorded');
    assert.deepEqual(row.sourceIds, [...new Set([...archived.sourceIds, ...(holiday?.sourceIds ?? [])])]);
    if (holiday) {
      overlays.push(calendar.year);
      holiday.names = { en: 'Reviewed holiday title', km: archived.names.km };
      const edited = preview(data, calendar.year).rows.find(r => r.id === archived.id)!;
      assert.deepEqual([edited.en, edited.km], [holiday.names.en, holiday.names.km]);
    }
  }
  assert.deepEqual(overlays, [2025, 2026]);
});
test('offsets crossing two years appear in the target year without swallowed errors', () => {
  const data = catalog(); data.events[0].rule = { type: 'solar', month: 12, day: 31, offset: 366, duration: 366, fromYear: 2024, throughYear: 2024 };
  assert.ok(preview(validateCatalog(data), 2026).rows.some(r => r.date === '2026-12-31'));
  data.events[0].rule = { type: 'solar', month: 1, day: 1, offset: -1 };
  assert.ok(preview(data, 1800).issues.length > 0);
});
test('exports are deterministic; incomplete translations remain editable drafts', () => {
  const data = planImport(catalog(), holidayImport(), 'json').data;
  const first = buildExport(data), reordered = structuredClone(data);
  reordered.sources.reverse(); reordered.events.reverse();
  assert.equal(buildExport(reordered).content, first.content);
  assert.equal(JSON.parse(first.content).dataVersion, data.dataVersion);
  assert.equal(first.manifest.engineVersion, ENGINE_VERSION);
  assert.equal(first.manifest.sha256.length, 64);
  assert.deepEqual(changes(data, reordered), []);
  data.events[0].names.km = '';
  assert.doesNotThrow(() => validateCatalog(data));
  assert.ok(publicationIssues(data).length); assert.throws(() => buildExport(data), /Complete both names/);
  assert.equal(canonical({ z: undefined, a: 1 }), '{"a":1}');
});
test('schema-v1 catalogs upgrade without losing existing records', () => {
  const legacy: any = catalog(); legacy.schemaVersion = 1; delete legacy.eventCalendars; delete legacy.newYearArrivals;
  legacy.events[0].rule.id = legacy.events[0].id;
  const upgraded = validateCatalog(legacy);
  assert.equal(upgraded.schemaVersion, 2);
  assert.deepEqual(upgraded.eventCalendars, []);
  assert.equal(upgraded.events.length, legacy.events.length);
});
test('Schema v4 omits rule IDs while New Year arrival records enforce v3/v4 and engine alignment', () => {
  const base = catalog();
  const arrival: NewYearArrival = { year: 2026, localDate: '2026-04-14', localTime: '10:48', minuteOfDay: 648, second: null,
    precision: 'minute', role: 'traditional_arrival', grade: 'A', status: 'evidenced', sourceIds: [source.id],
    zoneStated: false, interpretedZone: 'Asia/Phnom_Penh', retrieved: '2026-09-18' };
  assert.equal(validateCatalog({ ...base, newYearArrivals: [arrival] }).newYearArrivals?.length, 1);
  const withInnerRuleId: any = structuredClone(base);
  withInnerRuleId.events[0].rule.id = 'test-lent';
  assert.throws(() => validateCatalog(withInnerRuleId), /omitted in schemaVersion 4/);
  const v3: any = structuredClone(base);
  v3.schemaVersion = 3; v3.eventCalendars = [];
  assert.throws(() => validateCatalog(v3), /rule ID must match event ID/);
  v3.events[0].rule.id = 'test-lent';
  assert.equal(validateCatalog(v3).schemaVersion, 3);
  const stripped: any = structuredClone(base); delete stripped.newYearArrivals;
  assert.throws(() => validateCatalog(stripped), /requires the arrival section/);
  const v2: any = structuredClone(base); v2.schemaVersion = 2; v2.eventCalendars = []; delete v2.newYearArrivals;
  v2.events[0].rule.id = v2.events[0].id;
  assert.equal(validateCatalog(v2).schemaVersion, 2);
  assert.throws(() => validateCatalog({ ...v2, newYearArrivals: [arrival] }), /requires schemaVersion 3/);
  const checks: ((a: any) => void)[] = [
    a => { a.localDate = '2026-04-13'; },                     // not the engine festival start
    a => { a.localTime = '10:49'; },                          // clock no longer matches minuteOfDay
    a => { a.minuteOfDay = 649; },                            // out of sync with the clock
    a => { a.second = 30; },                                  // second value at minute precision
    a => { a.sourceIds = ['missing']; },                      // unknown source
    a => { a.zoneStated = 'no'; },                            // not a boolean
    a => { a.retrieved = '18/09/2026'; },                     // not an ISO date
    a => { delete a.grade; },                                 // evidenced records carry a grade
    a => { a.claims = [{ localDate: '2026-04-14', localTime: '10:48', precision: 'minute', sourceIds: [source.id] }]; },
  ];
  for (const mutate of checks) { const a = structuredClone(arrival); mutate(a); assert.throws(() => validateCatalog({ ...base, newYearArrivals: [a] })); }
  const disputed: NewYearArrival = { year: 2024, status: 'disputed', sourceIds: [source.id], zoneStated: false,
    interpretedZone: 'Asia/Phnom_Penh', retrieved: '2026-09-18',
    disputeReason: '22:24 versus 22:17:24; no official almanac acquired',
    claims: [
      { localDate: '2024-04-13', localTime: '22:24', precision: 'minute', sourceIds: [source.id] },
      { localDate: '2024-04-13', localTime: '22:17:24', precision: 'second', sourceIds: [source.id] },
      { localDate: '2024-04-13', localTime: '22:17', precision: 'minute', role: 'ceremony', sourceIds: [source.id] },
    ] };
  assert.equal(validateCatalog({ ...base, newYearArrivals: [disputed] }).newYearArrivals?.[0].claims?.length, 3);
  for (const mutate of [
    (d: any) => { delete d.disputeReason; },
    (d: any) => { d.claims = []; },
    (d: any) => { d.localTime = '22:24'; },
    (d: any) => { d.claims[1].localTime = '22:17'; },
    (d: any) => { d.claims[0].localDate = '2023-04-13'; },
  ] as ((d: any) => void)[]) { const d = structuredClone(disputed); mutate(d); assert.throws(() => validateCatalog({ ...base, newYearArrivals: [d] })); }
  const twin = { year: 2026, status: 'disputed', sourceIds: [source.id], zoneStated: false,
    interpretedZone: 'Asia/Phnom_Penh', retrieved: '2026-09-18', disputeReason: 'duplicate year',
    claims: [{ localDate: '2026-04-14', localTime: '10:48', precision: 'minute', sourceIds: [source.id] }] };
  assert.throws(() => validateCatalog({ ...base, newYearArrivals: [structuredClone(arrival), twin] }), /duplicate/);
  const data = { ...base, newYearArrivals: [structuredClone(arrival), structuredClone(disputed)] };
  assert.deepEqual(normalize(validateCatalog(data)).newYearArrivals?.map(r => r.year), [2024, 2026]); // normalized by year
  assert.ok(changes(base, data).some(c => c.section === 'New Year arrival' && c.action === 'added'));
});

test('workspace catalog contains 12 verified official holiday years (2016–2027) and the current content corrections', async () => {
  const { readFile } = await import('node:fs/promises');
  const { holidayStatus } = await import('../src/model.ts');
  const ws = JSON.parse(await readFile(new URL('../data/workspace.json', import.meta.url), 'utf8'));
  const catalog = validateCatalog(ws.data);
  assert.equal(publicationIssues(catalog).length, 0);
  assert.equal(catalog.holidayCalendars.length, 12);
  const years = catalog.holidayCalendars.map(c => c.year);
  assert.deepEqual(years, [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027]);
  assert.ok(catalog.holidayCalendars.every(c => c.coverage === 'complete'));
  const totalHolidays = catalog.holidayCalendars.flatMap(c => c.holidays);
  const activeHolidays = totalHolidays.filter(h => holidayStatus(h) === 'active');
  const cancelledHolidays = totalHolidays.filter(h => holidayStatus(h) === 'cancelled');
  const activeDates = new Set(activeHolidays.flatMap(h => h.dates));
  assert.equal(totalHolidays.length, 290);
  assert.equal(activeHolidays.length, 286);
  assert.equal(cancelledHolidays.length, 4);
  assert.equal(activeDates.size, 281);
  assert.equal(catalog.dataVersion, '0.6.3');
  assert.equal(ws.revision, 42);
  const populationDaySource = catalog.sources.find(source => source.id === 'un-world-population-day');
  assert.ok(populationDaySource);
  assert.equal(populationDaySource.publishedOn, undefined, 'the resolution adoption date is not the publication date of the UN background webpage');
  assert.equal(catalog.eventCalendars, undefined);
  const pchum = catalog.holidayNotes?.pchum;
  assert.ok(typeof pchum === 'string' && pchum.includes('15'));
  assert.equal(totalHolidays.filter(h => h.noteId === 'pchum').length, 36);
  const pinnedNames = totalHolidays.filter(h => h.names !== undefined).map(h => h.id).sort();
  assert.deepEqual(pinnedNames, [
    '2020_khmer_new_year_compensatory_1',
    '2020_khmer_new_year_compensatory_2',
    '2020_khmer_new_year_compensatory_3',
    '2020_khmer_new_year_compensatory_4',
    '2020_khmer_new_year_compensatory_5',
  ]);
  const coronation = catalog.events.find(e => e.id === 'king_coronation_day')!;
  assert.ok(coronation.names.km.includes('សម្បត្តិ\u200bរបស់ ព្រះ\u200bករុណា'));
  assert.equal(catalog.sources.find(s => s.id === 'ilo-world-day-against-child-labour-2002')?.publishedOn, '2002-06-05');
  assert.equal(catalog.sources.find(s => s.id === 'akp-national-population-day-2026')?.publishedOn, '2026-05-22');
  assert.equal(catalog.sources.find(s => s.id === 'cambodia-national-population-day-2026')?.publishedOn, '2026-07-11');
  const subdecreeSources = catalog.sources.filter(s => s.id.startsWith('subdecree-'));
  assert.equal(subdecreeSources.length, 15);
  const hunManetSubdecrees = new Set(['subdecree-01-ankr-bk-2024', 'subdecree-204-ankr-bk-2025', 'subdecree-167-ankr-bk-2026', 'subdecree-198-ankr-bk-2027']);
  for (const s of subdecreeSources) {
    assert.ok(s.reference?.startsWith('📜 Anukret No. '), `reference starts with 📜 on ${s.id}`);
    assert.ok(s.referenceKm?.startsWith('📜 អនុក្រឹត្យលេខ '), `referenceKm starts with 📜 on ${s.id}`);
    if (s.id !== 'subdecree-101-ankr-bk-2020') {
      assert.equal(s.notes, undefined, `editorial notes empty on ${s.id}`);
    }
    if (hunManetSubdecrees.has(s.id)) {
      assert.ok(s.reference?.includes('signed by Prime Minister Hun Manet'), `English signatory for ${s.id}`);
      assert.ok(s.referenceKm?.includes('ចុះហត្ថលេខាដោយ សម្តេចមហាបវរធិបតី ហ៊ុន ម៉ាណែត នាយករដ្ឋមន្ត្រី'), `Khmer signatory for ${s.id}`);
    } else {
      assert.ok(s.reference?.includes('signed by Prime Minister Hun Sen'), `English signatory for ${s.id}`);
      assert.ok(s.referenceKm?.includes('ចុះហត្ថលេខាដោយ សម្តេចអគ្គមហាសេនាបតីតេជោ ហ៊ុន សែន នាយករដ្ឋមន្ត្រី'), `Khmer signatory for ${s.id}`);
    }
  }
  const s230 = catalog.sources.find(s => s.id === 'subdecree-230-ankr-bk-2024')!;
  assert.equal(s230.publishedOn, '2023-08-07');
  assert.ok(s230.reference?.includes('07 August 2023'));

  // 2018-05-20, 2020-04-13..16 cancellations + 2020-08-17..21 compensatory leave, 2024-12-29
  const p2018 = preview(catalog, 2018).rows;
  assert.equal(p2018.find(r => r.date === '2018-05-20' && r.eventId === 'national_day_of_remembrance')?.kind, 'official');
  assert.deepEqual(p2018.find(r => r.date === '2018-05-20' && r.eventId === 'national_day_of_remembrance')?.sourceIds.includes('subdecree-19-ankr-bk-2018'), true);

  const p2020 = preview(catalog, 2020).rows;
  const aprKny = p2020.filter(r => r.date.startsWith('2020-04-1') && r.id.startsWith('khmer_new_year'));
  assert.equal(aprKny.length, 4);
  assert.ok(aprKny.every(r => r.kind === 'observance' && r.basis === 'Calculated' && r.cancelledHoliday !== undefined));
  assert.equal(aprKny[0].en, 'Khmer New Year – Moha Sankranta 8:48 PM (Official time)');
  const augComp = p2020.filter(r => r.id.startsWith('2020_khmer_new_year_compensatory_'));
  assert.equal(augComp.length, 5);
  for (const row of augComp) assert.equal(row.km, 'ថ្ងៃ​ឈប់​សម្រាក​សង សម្រាប់​ពិធី​បុណ្យ​ចូល​ឆ្នាំ​ថ្មី ប្រពៃណី​ជាតិ', row.date);
  assert.ok(augComp.every(r => r.kind === 'official' && r.en === 'Khmer New Year Compensatory Holiday' && !r.en.includes('time)') && r.sourceIds.includes('subdecree-101-ankr-bk-2020')));

  const p2024 = preview(catalog, 2024).rows;
  const peace2024 = p2024.find(r => r.date === '2024-12-29' && r.eventId === 'peace_day_cambodia');
  assert.equal(peace2024?.kind, 'official');
  assert.ok(peace2024?.sourceIds.includes('subdecree-01-ankr-bk-2024'));

  // Child Labour 2002, Population Day split, 2025/2026 unpinned KNY2, UNESCO search & Khmer spacing
  assert.equal(preview(catalog, 2001).rows.some(r => r.id.includes('child_labour')), false);
  assert.equal(preview(catalog, 2002).rows.find(r => r.id === 'static_happy_world_day_against_child_labour')?.en, 'World Day Against Child Labour');
  assert.equal(preview(catalog, 2026).rows.find(r => r.id === 'world_day_against_child_labour')?.en, 'World Day Against Child Labour');
  assert.equal(preview(catalog, 1989).rows.some(r => r.id.includes('population_day')), false);
  const rows1990 = preview(catalog, 1990).rows;
  assert.ok(rows1990.some(r => r.date === '1990-07-11' && r.id === 'world_population_day'));
  assert.equal(rows1990.some(r => r.id === 'national_population_day'), false);
  const rows2025 = preview(catalog, 2025).rows;
  assert.ok(rows2025.some(r => r.date === '2025-07-11' && r.id === 'world_population_day'));
  assert.equal(rows2025.some(r => r.id === 'national_population_day'), false);
  const pop2026 = preview(catalog, 2026).rows.find(r => r.date === '2026-07-11' && r.id === 'national_population_day');
  assert.equal(pop2026?.km, 'ទិវា​ជាតិ​ប្រជាជន និង​ទិវា​ប្រជាជន​ពិភព​លោក');
  assert.equal(preview(catalog, 2026).rows.some(r => r.id === 'world_population_day'), false);
  assert.equal(preview(catalog, 2026).rows.find(r => r.date === '2026-04-15')?.km, 'ពិធី​បុណ្យ​ចូល​ឆ្នាំ​ថ្មី ប្រពៃណី​ជាតិ – វារៈ​វ័ន​បត');
  for (const ev of catalog.events.filter(e => e.id.includes('unesco') || e.id.includes('tug_of_war') || e.id.includes('chapei') || e.id.includes('lkhon_khol') || e.id.includes('kun_lbokator') || e.id.includes('krama') || e.id.includes('tuol_sleng'))) {
    if (ev.id === 'icj_preah_vihear_ownership' || ev.id === 'static_icj_preah_vihear_ownership') continue;
    const kmVisible = ev.names.km.replaceAll('\u200b', '');
    assert.ok(ev.names.en.includes('UNESCO'), `${ev.id} EN must include UNESCO`);
    assert.ok(kmVisible.includes('អង្គការយូណេស្កូ'), `${ev.id} KM must include អង្គការយូណេស្កូ`);
    assert.equal(/[^\s]ត្រូវបាន/.test(kmVisible), false, `${ev.id} KM missing space before ត្រូវបាន`);
    if (ev.id.includes('chapei') || ev.id.includes('lkhon_khol')) {
      assert.ok(kmVisible.includes('ដែលត្រូវការការពារជាបន្ទាន់'), `${ev.id} KM must specify Urgent Safeguarding`);
    }
  }
  const hasCurlySingleQuote = (value: unknown): boolean => typeof value === 'string'
    ? /[\u2018\u2019]/.test(value)
    : Array.isArray(value)
      ? value.some(hasCurlySingleQuote)
      : !!value && typeof value === 'object' && Object.values(value).some(hasCurlySingleQuote);
  assert.equal(hasCurlySingleQuote(catalog), false, 'workspace catalog data must use ASCII apostrophes (no curly single quotes)');
});

test('workspace carries the arrival-time evidence dataset with TVK broadcast archive', async () => {
  const { readFile } = await import('node:fs/promises');
  const { engine } = await import('../src/model.ts');
  const ws = JSON.parse(await readFile(new URL('../data/workspace.json', import.meta.url), 'utf8'));
  const catalog = validateCatalog(ws.data);
  assert.equal(catalog.schemaVersion, 4);
  assert.ok(!catalog.events.some(e => e.rule && 'id' in e.rule));
  const arrivals = catalog.newYearArrivals!;
  assert.equal(arrivals.length, 19);
  assert.deepEqual(arrivals.map(r => r.year),
    [1997, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  assert.ok(arrivals.every(r => r.status === 'evidenced'));
  assert.ok(arrivals.every(r => r.minuteOfDay === undefined && r.second === undefined && r.precision === undefined && r.interpretedOffset === undefined));
  // Evidence records never override the engine's validated festival dates.
  for (const record of arrivals) {
    assert.equal(record.localDate, engine.newYear(record.year).start.iso, String(record.year));
    assert.equal(record.localDate.slice(0, 4), String(record.year));
    assert.equal(record.grade, 'A');
  }
  const byYear = new Map(arrivals.map(r => [r.year, r]));
  assert.equal(byYear.get(2012)!.localTime, '19:11');       // upstream's Apr 14 is never reintroduced
  assert.equal(byYear.get(2015)!.localTime, '14:01');       // TVK Khmer text confirms 14:01 (not 14:02)
  assert.equal(byYear.get(2017)!.localTime, '03:12');       // TVK Khmer text confirms 03:12
  assert.equal(byYear.get(2020)!.localTime, '20:48');       // TVK Facebook announcement resolves 2020 on 13 April
  assert.equal(byYear.get(2021)!.localTime, '04:00');
  assert.equal(byYear.get(2023)!.localTime, '16:00');
  assert.equal(byYear.get(2024)!.localTime, '22:17:24');    // TVK official broadcast resolves 2024 with second precision
  assert.deepEqual(preview(catalog, 2024).rows.find(r => r.eventId === 'khmer_new_year_1')?.en, 'Khmer New Year – Moha Sankranta 10:17:24 PM (Official time)');
  assert.equal(preview(catalog, 2026).rows.find(r => r.eventId === 'khmer_new_year_1')?.en, 'Khmer New Year – Moha Sankranta 10:48 AM (Official time)');
  for (const year of [2025, 2026]) {
    const record = byYear.get(year)!;
    assert.ok(record.sourceIds.some(id => id.startsWith('arrival-s2')));
    assert.ok(record.sourceIds.some(id => id.startsWith('arrival-tvk-')));
  }
  // No event or holiday title embeds a clock time anywhere in the catalog.
  const titled = [...catalog.events.map(e => e.names), ...catalog.holidayCalendars.flatMap(c => c.holidays.map(h => holidayNames(h, catalog)))];
  assert.ok(!titled.some(names => /\d{1,2}:\d{2}/.test(names.en) || /\d{1,2}:\d{2}/.test(names.km) || /[០-៩]{2}:[០-៩]{2}/.test(names.km)));
  const day1Names = catalog.holidayCalendars.flatMap(c => c.holidays.filter(h => h.eventId === 'khmer_new_year_1').map(h => holidayNames(h, catalog).en));
  assert.equal(day1Names.length, 12);                              // every confirmed year 2016–2027
  assert.equal(new Set(day1Names).size, 1);                        // one canonical day-1 name, no clocks
  assert.equal(day1Names[0], 'Khmer New Year – Moha Sankranta');
});

test('Schema v4 normalize idempotency, strict validation rules, upgrade boundary, and preview cancellation preservation', () => {
  const base = catalog();
  base.sources[0].referenceKm = '📜 អនុក្រឹត្យសាកល្បង';
  base.sources[0].notes = 'Editorial check note';
  base.events[0].rule = { type: 'khmer_lunar', month: 7, day: 1, waxing: false, offset: 0, duration: 1, fromYear: 1800, throughYear: 2200, monthPolicy: 'exact' };
  base.holidayNotes = { pchum: 'Shared Pchum note' };
  base.holidayCalendars.push({
    year: 2026, coverage: 'complete', sourceIds: [source.id],
    holidays: [{ id: '2026_test_lent', eventId: 'test-lent', dates: ['2026-07-30'], status: 'active', sourceIds: [source.id], noteId: 'pchum' }],
  });
  const once = normalize(validateCatalog(base));
  assert.equal(canonical(once), canonical(normalize(once)), 'normalize() must be idempotent');
  assert.equal(once.eventCalendars, undefined);
  assert.equal((once.events[0].rule as any).offset, undefined);
  assert.equal((once.events[0].rule as any).duration, undefined);
  assert.equal((once.events[0].rule as any).fromYear, undefined);
  assert.equal((once.events[0].rule as any).throughYear, undefined);
  assert.equal((once.events[0].rule as any).monthPolicy, undefined);
  assert.equal(once.holidayCalendars[0].holidays[0].status, undefined);
  assert.equal(once.holidayCalendars[0].holidays[0].sourceIds, undefined);
  assert.equal(once.holidayCalendars[0].holidays[0].names, undefined);

  // Explicit pinned holiday title survives save/normalize even when identical to linked event
  once.holidayCalendars[0].holidays[0].names = { en: 'Test lunar event', km: 'សាកល្បង' };
  assert.deepEqual(normalize(validateCatalog(once)).holidayCalendars[0].holidays[0].names, { en: 'Test lunar event', km: 'សាកល្បង' });

  // Strict per-type monthPolicy and Chinese festival IDs
  const chineseId = [...CHINESE_FESTIVAL_IDS][0];
  const badChinese = catalog();
  badChinese.events[0].id = 'not_a_chinese_festival';
  badChinese.events[0].rule = { type: 'chinese_festival', monthPolicy: 'cn-reference-utc8' };
  assert.throws(() => validateCatalog(badChinese), /9 supported festival IDs/);
  badChinese.events[0].id = chineseId;
  (badChinese.events[0].rule as any).monthPolicy = 'exact';
  assert.throws(() => validateCatalog(badChinese), /cn-reference-utc8 or archive-v1/);

  const badLunar = catalog();
  (badLunar.events[0].rule as any).monthPolicy = 'archive-v1';
  assert.throws(() => validateCatalog(badLunar), /exact or ordinary_or_second_asadh/);
  (badLunar.events[0].rule as any).monthPolicy = 'ordinary_or_second_asadh';
  (badLunar.events[0].rule as any).month = 6;
  assert.throws(() => validateCatalog(badLunar), /month 7/);

  const badSolar = catalog();
  badSolar.events[0].rule = { type: 'solar', month: 1, day: 1, monthPolicy: 'exact' } as any;
  assert.throws(() => validateCatalog(badSolar), /not supported on solar/);

  // Reject blank optional text, non-empty Event.description, and overrides outside [fromYear, throughYear]
  const blankNotes = catalog();
  blankNotes.sources[0].notes = '   ';
  assert.throws(() => validateCatalog(blankNotes), /non-empty text/);
  const withDesc = catalog();
  withDesc.events[0].description = { en: 'Not allowed in v4', km: '' };
  assert.throws(() => validateCatalog(withDesc), /retired in schemaVersion 4/);
  const outOfRangeOverride = catalog();
  outOfRangeOverride.events[0].rule = { type: 'solar', month: 1, day: 1, fromYear: 2020, throughYear: 2025 };
  outOfRangeOverride.overrides.push({ eventId: 'test-lent', year: 2026, dates: ['2026-01-01'], sourceId: source.id, reason: 'Outside rule range' });
  assert.throws(() => validateCatalog(outOfRangeOverride), /outside the rule range/);

  // Anniversary checks on events & holidays
  const badAnniv = catalog();
  badAnniv.events[0].anniversaryBase = 2026;
  badAnniv.events[0].names = { en: 'Event · {anniversary}', km: 'សាកល្បង {anniversary}' };
  badAnniv.events[0].rule = { type: 'solar', month: 1, day: 1, fromYear: 2026 };
  assert.throws(() => validateCatalog(badAnniv), /after anniversaryBase/);
  badAnniv.events[0].rule = { type: 'solar', month: 1, day: 1, fromYear: 2027 };
  assert.doesNotThrow(() => validateCatalog(badAnniv));
  badAnniv.events[0].names = { en: 'Event {anniversary}', km: 'សាកល្បង' };
  delete badAnniv.events[0].anniversaryBase;
  assert.throws(() => validateCatalog(badAnniv), /require anniversaryBase/);

  // v3 -> v4 upgrade: allows empty eventCalendars, strips matching rule.id & holiday names, records schema change; refuses non-empty description
  const v3: any = catalog();
  v3.schemaVersion = 3;
  v3.eventCalendars = [];
  v3.events[0].rule.id = v3.events[0].id;
  v3.holidayCalendars = [{
    year: 2026, coverage: 'complete', sourceIds: [source.id],
    holidays: [{ id: 'h1', eventId: 'test-lent', names: structuredClone(v3.events[0].names), dates: ['2026-07-30'], status: 'active', sourceIds: [source.id] }],
  }];
  const upgraded = upgradeCatalogToV4(v3);
  assert.equal(upgraded.schemaVersion, 4);
  assert.equal(upgraded.eventCalendars, undefined);
  assert.equal(upgraded.holidayCalendars[0].holidays[0].names, undefined);
  assert.ok(changes(v3, upgraded).some(c => c.section === 'Schema' && c.id === 'v4'));
  v3.events[0].description = { en: 'Legacy description', km: '' };
  assert.throws(() => upgradeCatalogToV4(v3), /non-empty description/);

  // Cancelled holiday preserves underlying observance in preview
  const cancelCheck = catalog();
  cancelCheck.holidayCalendars.push({
    year: 2026, coverage: 'partial', sourceIds: [source.id],
    holidays: [{ id: '2026_test_lent', eventId: 'test-lent', dates: ['2026-07-30'], status: 'cancelled', sourceIds: [source.id], note: 'Leave cancelled' }],
  });
  const cancelledPreview = preview(validateCatalog(cancelCheck), 2026).rows.find(r => r.date === '2026-07-30');
  assert.equal(cancelledPreview?.kind, 'traditional');
  assert.equal(cancelledPreview?.basis, 'Calculated');
  assert.equal(cancelledPreview?.cancelledHoliday?.note, 'Leave cancelled');
});

test('release export bytes use LF and match buildExport checksum; v4 importer, partial amendment, single approval, clock and validator guards', async () => {
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  const ws = JSON.parse(await readFile(new URL('../data/workspace.json', import.meta.url), 'utf8'));
  const cat = validateCatalog(ws.data);

  const built = buildExport(cat);
  assert.equal(built.filename, 'khmer-calendar-data-0.6.3.json');
  const current = await readFile(new URL(`../data/exports/${built.filename}`, import.meta.url));
  assert.equal(current.includes('\r\n'), false, 'current export must use LF line endings');
  assert.deepEqual(current, Buffer.from(built.content, 'utf8'));
  assert.equal(current.length, built.manifest.bytes);
  assert.equal(createHash('sha256').update(current).digest('hex'), built.manifest.sha256);
  const raw062 = await readFile(new URL('../data/exports/khmer-calendar-data-0.6.2.json', import.meta.url));
  assert.equal(createHash('sha256').update(raw062).digest('hex'), '7065a5890109cc34012cfc117e2975bd2b39dcacb38791500c81a421d5801106');
  const raw061 = await readFile(new URL('../data/exports/khmer-calendar-data-0.6.1.json', import.meta.url));
  assert.equal(createHash('sha256').update(raw061).digest('hex'), '60fb4e956dc5d574daae4271205b355de523607e12a27b22224c726efee550ee');
  const raw060 = await readFile(new URL('../data/exports/khmer-calendar-data-0.6.0.json', import.meta.url));
  assert.equal(raw060.includes('\r\n'), false, '0.6.0 export must use LF line endings');
  assert.equal(createHash('sha256').update(raw060).digest('hex'), '4cce7f6de5aaa231ee8eb8edfdace3054f12de6ef2be9bd42e41dc80cee91bf6');

  // Repeating Peace Day 2024 partial amendment keeps annual parent untouched (0 changes)
  const s01 = cat.sources.find(s => s.id === 'subdecree-01-ankr-bk-2024')!;
  const peaceImport = JSON.stringify({
    schemaVersion: 1, type: 'official-holidays', year: 2024, coverage: 'partial', source: s01,
    holidays: [{ id: '2024_peace_day_cambodia', eventId: 'peace_day_cambodia', dates: ['2024-12-29'], status: 'active' }],
  });
  const peacePlan = planImport(cat, peaceImport, 'json');
  assert.deepEqual(peacePlan.changes, []);
  assert.deepEqual(peacePlan.data.holidayCalendars.find(c => c.year === 2024)!.sourceIds, ['subdecree-230-ankr-bk-2024']);

  // Importing frozen 0.5.2 v3 catalog preserves Khmer decree referenceKm and ordinary editorial notes
  const raw052 = await readFile(new URL('../data/exports/khmer-calendar-data-0.5.2.json', import.meta.url), 'utf8');
  const upgraded052 = planImport(cat, raw052, 'json').data;
  const u198 = upgraded052.sources.find(s => s.id === 'subdecree-198-ankr-bk-2027')!;
  assert.ok(u198.referenceKm?.startsWith('📜 អនុក្រឹត្យ'));
  assert.equal(u198.notes, undefined);
  assert.ok(upgraded052.sources.find(s => s.id === 'mcfa-intangible-cultural-heritage')?.notes?.includes('November 30, 2016'));

  // Non-numbered Khmer government editorial note stays in notes (never promoted to referenceKm)
  const v3NoteTest: any = catalog();
  v3NoteTest.schemaVersion = 3;
  v3NoteTest.eventCalendars = [];
  v3NoteTest.events[0].rule.id = v3NoteTest.events[0].id;
  v3NoteTest.sources[0].notes = 'អនុក្រឹត្យនេះមិនទាន់បានផ្ទៀងផ្ទាត់ទេ';
  const upgradedNote = upgradeCatalogToV4(v3NoteTest);
  assert.equal(upgradedNote.sources[0].referenceKm, undefined);
  assert.equal(upgradedNote.sources[0].notes, 'អនុក្រឹត្យនេះមិនទាន់បានផ្ទៀងផ្ទាត់ទេ');

  // Legacy 0.5.2 (v3) supports partial edits: generating 2028, approving 1 row, and 1-row partial import
  const { confirmYear, generateYear } = await import('../src/generate-year.ts');
  const v3Base = JSON.parse(raw052);
  const v3Gen2028 = generateYear(v3Base, 2028);
  const v3Cal2028 = v3Gen2028.holidayCalendars.find((c: any) => c.year === 2028)!;
  v3Cal2028.holidays[0].status = 'active';
  v3Cal2028.holidays[0].sourceIds = ['subdecree-198-ankr-bk-2027'];
  assert.doesNotThrow(() => validateCatalog(v3Gen2028));
  const v3PartialNew = planImport(v3Base, JSON.stringify({
    schemaVersion: 1, type: 'official-holidays', year: 2029, coverage: 'partial',
    source: v3Base.sources.find((s: any) => s.id === 'subdecree-198-ankr-bk-2027'),
    holidays: [{ id: '2029_new_year', names: { en: 'New Year', km: 'ចូលឆ្នាំសកល' }, dates: ['2029-01-01'], status: 'active' }],
  }), 'json');
  assert.equal(v3PartialNew.data.holidayCalendars.find(c => c.year === 2029)!.holidays.length, 1);

  // Confirming a single amended draft in a complete year as "partial" preserves annual provenance (0 changes on 2024 Peace Day)
  const draft2024 = structuredClone(cat);
  const p24 = draft2024.holidayCalendars.find(c => c.year === 2024)!.holidays.find(h => h.id === '2024_peace_day_cambodia')!;
  p24.status = 'draft';
  delete p24.sourceIds;
  const confirmedPartial2024 = confirmYear(draft2024, 2024, 'subdecree-01-ankr-bk-2024', 'partial');
  assert.deepEqual(changes(cat, confirmedPartial2024), []);
  assert.equal(confirmedPartial2024.holidayCalendars.find(c => c.year === 2024)!.coverage, 'complete');
  assert.deepEqual(confirmedPartial2024.holidayCalendars.find(c => c.year === 2024)!.sourceIds, ['subdecree-230-ankr-bk-2024']);

  // Approving a single active holiday in a generated mixed year passes validation without touching drafts
  const mixed = generateYear(cat, 2028);
  const y2028 = mixed.holidayCalendars.find(c => c.year === 2028)!;
  y2028.holidays[0].status = 'active';
  y2028.holidays[0].sourceIds = [s01.id];
  assert.doesNotThrow(() => validateCatalog(mixed));
  assert.equal(mixed.holidayCalendars.find(c => c.year === 2028)!.holidays.filter(h => (h.status ?? 'active') === 'draft').length, 22);

  // Shifted day-1 holiday never receives the Moha Sangkran arrival clock on the wrong date
  const shifted = structuredClone(cat);
  const h2026 = shifted.holidayCalendars.find(c => c.year === 2026)!.holidays.find(h => h.id === '2026_khmer_new_year_1')!;
  h2026.dates = ['2026-08-17'];
  const shiftedRows = preview(shifted, 2026).rows;
  assert.equal(shiftedRows.find(r => r.date === '2026-08-17' && r.id === '2026_khmer_new_year_1')?.en, 'Khmer New Year – Moha Sankranta');
  assert.equal(shiftedRows.find(r => r.date === '2026-04-14' && r.id === 'khmer_new_year_1')?.en, 'Khmer New Year – Moha Sankranta 10:48 AM (Official time)');

  // Reject array localTime coercion and prototype-key holidayNotes lookup
  const badClock: any = catalog();
  badClock.newYearArrivals = [{ year: 2026, status: 'evidenced', localDate: '2026-04-14', localTime: ['10:48'], role: 'traditional_arrival', grade: 'A', zoneStated: false, interpretedZone: 'Asia/Phnom_Penh', retrieved: '2026-09-18', sourceIds: [source.id] }];
  assert.throws(() => validateCatalog(badClock), /HH:MM/);
  const protoNote = catalog();
  protoNote.holidayCalendars.push({ year: 2026, coverage: 'partial', sourceIds: [source.id], holidays: [{ id: '2026_x', dates: ['2026-07-30'], names: { en: 'X', km: 'សាក' }, status: 'cancelled', noteId: 'constructor' }] });
  assert.throws(() => validateCatalog(protoNote), /holidayNotes/);
});
