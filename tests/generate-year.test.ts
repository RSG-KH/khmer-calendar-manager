import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { confirmYear, generateYear } from '../src/generate-year.ts';
import { emptyCatalog, holidaySourceIds, holidayStatus, publicationIssues, validateCatalog } from '../src/model.ts';
import { preview } from '../src/preview.ts';
import { exportContent, validateWorkspace } from '../src/workspace.ts';
import { catalog, source } from './fixtures.ts';

test('2026 draft matches published LRC dates but remains unconfirmed', () => {
  // Independent yearly anchor: https://lrc.gov.kh/en/annual-holiday-calendar-2026/
  const data = generateYear(emptyCatalog(), 2026), calendar = data.holidayCalendars[0];
  const expected: Record<string, string[]> = {
    'new-year': ['01-01'], victory: ['01-07'], women: ['03-08'],
    'khmer-new-year': ['04-14', '04-15', '04-16'], labour: ['05-01'], visak: ['05-01'],
    ploughing: ['05-05'], 'king-birthday': ['05-14'], 'queen-birthday': ['06-18'],
    constitution: ['09-24'], pchum: ['10-10', '10-11', '10-12'], 'king-father': ['10-15'],
    coronation: ['10-29'], independence: ['11-09'], water: ['11-23', '11-24', '11-25'], peace: ['12-29'],
  };
  assert.deepEqual(Object.fromEntries(calendar.holidays.map(h => [h.id, h.dates])), Object.fromEntries(Object.entries(expected).map(([id, dates]) => [id, dates.map(d => `2026-${d}`)])));
  assert.ok(calendar.holidays.every(h => h.status === 'draft' && !(h.sourceIds?.length)));
  assert.equal(data.sources.length, 0);
  assert.ok(preview(data, 2026).rows.every(r => r.kind === 'draft' && r.basis === 'Awaiting review'));
  assert.throws(() => exportContent(data), /before exporting/);
  assert.throws(() => generateYear(data, 2026), /already has a list/);
});

test('new years recalculate moving holidays and drafts survive save validation', () => {
  const original = emptyCatalog(), a = generateYear(original, 2026), b = generateYear(a, 2027);
  assert.equal(original.holidayCalendars.length, 0);
  const date = (y: number, id: string) => b.holidayCalendars.find(c => c.year === y)!.holidays.find(h => h.id === id)!.dates[0].slice(5);
  assert.notEqual(date(2026, 'pchum'), date(2027, 'pchum'));
  assert.equal(date(2026, 'labour'), date(2027, 'labour'));
  assert.deepEqual(validateWorkspace({ revision: 0, history: [], data: b }).data, b);
  assert.throws(() => generateYear(emptyCatalog(), 2025), /2026 onward/);
  assert.throws(() => generateYear(emptyCatalog(), 2201), /2200/);
});

test('a cancelled occurrence leaves a linked annual template empty', () => {
  const data = catalog(), eventId = data.events[0].id;
  data.holidayCalendars.push({
    year: 2026, coverage: 'complete', sourceIds: [source.id],
    holidays: [{ id: '2026_lent', eventId, dates: ['2026-07-30'] }],
  });
  data.overrides.push({ eventId, year: 2027, dates: [], sourceId: source.id, reason: 'Synthetic cancellation' });
  validateCatalog(data);
  assert.deepEqual(preview(data, 2027).rows, []);
  const generated = generateYear(data, 2027).holidayCalendars.find(c => c.year === 2027)!;
  assert.deepEqual(generated.holidays, []);
});

test('review retains developer corrections, additions and removals; only government evidence can confirm', () => {
  const draft = generateYear(emptyCatalog(), 2027), calendar = draft.holidayCalendars[0];
  calendar.holidays.find(h => h.id === 'khmer-new-year')!.dates = ['2027-04-15'];
  calendar.holidays = calendar.holidays.filter(h => h.id !== 'water');
  calendar.holidays.push({ id: 'test-extra', names: { en: 'Synthetic extra holiday', km: 'សាកល្បង' }, dates: ['2027-07-01'], status: 'draft', sourceIds: [] });
  assert.throws(() => confirmYear(draft, 2027, source.id, 'complete'), /government publication/);
  draft.sources.push({ ...source, kind: 'calendar' });
  assert.throws(() => confirmYear(draft, 2027, source.id, 'complete'), /government publication/);
  draft.sources[0].kind = 'government';
  const confirmed = confirmYear(draft, 2027, source.id, 'complete');
  assert.ok(draft.holidayCalendars[0].holidays.every(h => h.status === 'draft'));
  assert.deepEqual(publicationIssues(confirmed), []);
  const exportedRoot = JSON.parse(exportContent(confirmed).content);
  const exported = exportedRoot.holidayCalendars[0];
  assert.equal(exportedRoot.schemaVersion, 4);
  assert.equal(exported.coverage, 'complete');
  assert.ok(exported.holidays.every((h: any) => h.status === undefined && h.sourceIds === undefined));
  assert.ok(exported.sourceIds.includes(source.id));
  assert.deepEqual(exported.holidays.find((h: any) => h.id === 'khmer-new-year').dates, ['2027-04-15']);
  assert.ok(exported.holidays.some((h: any) => h.id === 'test-extra'));
  assert.ok(!exported.holidays.some((h: any) => h.id === 'water'));
  confirmed.holidayCalendars[0].sourceIds = [];
  assert.throws(() => validateCatalog(confirmed), /at least one/);
});

test('confirming drafts preserves previously reviewed and cancelled records', () => {
  const data = generateYear(emptyCatalog(), 2027);
  data.sources.push(source, { ...source, id: 'test-amendment' });
  const c = data.holidayCalendars[0]; c.sourceIds = [source.id];
  c.holidays[0].status = 'cancelled'; c.holidays[0].sourceIds = [source.id]; c.holidays[0].note = 'Synthetic cancellation';
  c.holidays[1].status = 'active'; c.holidays[1].sourceIds = [source.id];
  const reviewed = confirmYear(data, 2027, 'test-amendment', 'partial').holidayCalendars[0];
  assert.equal(reviewed.holidays[0].status, 'cancelled');
  assert.deepEqual(holidaySourceIds(reviewed.holidays[0], reviewed), [source.id]);
  assert.equal(reviewed.holidays[1].status, undefined);
  assert.deepEqual(holidaySourceIds(reviewed.holidays[1], reviewed), [source.id]);
  assert.deepEqual(holidaySourceIds(reviewed.holidays[2], reviewed), ['test-amendment']);
  assert.equal(reviewed.coverage, 'partial');
  assert.deepEqual(reviewed.sourceIds, [source.id]);
});

test('generating 2028 from the v4 catalog links per-day holidays and keeps Pchum noteId and inherited names', async () => {
  const ws = validateWorkspace(JSON.parse(await readFile(new URL('../data/workspace.json', import.meta.url), 'utf8')));
  const generated = generateYear(ws.data, 2028);
  const y2028 = generated.holidayCalendars.find(c => c.year === 2028)!;
  assert.equal(y2028.holidays.length, 23); // 2028 has 4-day Khmer New Year (two middle days)
  assert.ok(y2028.holidays.every(h => holidayStatus(h) === 'draft' && Boolean(h.eventId) && h.names === undefined));
  assert.ok(y2028.holidays.some(h => h.id === '2028_khmer_new_year_2_1' && h.eventId === 'khmer_new_year_2'));
  assert.ok(y2028.holidays.some(h => h.id === '2028_khmer_new_year_2_2' && h.eventId === 'khmer_new_year_2'));
  assert.deepEqual(y2028.holidays.filter(h => h.noteId === 'pchum').map(h => h.eventId).sort(), ['ben_14', 'pchum_ben_festival', 'post_pchum_ben_festival']);
});

test('confirmYear retains inherited draft sources, generateYear skips static baseline links and supports restored v3 workspaces', async () => {
  const { readFile } = await import('node:fs/promises');
  const { emptyCatalog: baseCatalog, normalize: norm } = await import('../src/model.ts');
  // 1. Draft inheriting source A retains A when confirmed with B
  const inheritDraft = generateYear(baseCatalog(), 2027);
  inheritDraft.sources.push(source, { ...source, id: 'source-b' });
  const c = inheritDraft.holidayCalendars[0];
  c.sourceIds = [source.id];
  c.holidays[0].status = 'active';
  delete c.holidays[0].sourceIds;
  delete c.holidays[1].sourceIds; // draft inheriting source.id
  const confirmed = confirmYear(inheritDraft, 2027, 'source-b', 'complete').holidayCalendars[0];
  assert.deepEqual(confirmed.holidays[0].sourceIds, [source.id]);
  assert.equal(confirmed.holidays[1].sourceIds, undefined); // [source.id, 'source-b'] matches parent [source.id, 'source-b']

  // 2. Date-backed baseline holiday skips gracefully without breaking recurring event links
  const ws = validateWorkspace(JSON.parse(await readFile(new URL('../data/workspace.json', import.meta.url), 'utf8')));
  const withStatic = structuredClone(ws.data);
  withStatic.holidayCalendars.find(x => x.year === 2027)!.holidays.push({
    id: '2027_static_test', eventId: 'static_constitution_day', dates: ['2027-09-24'], status: 'active',
  });
  const gen2028 = generateYear(withStatic, 2028).holidayCalendars.find(x => x.year === 2028)!;
  assert.equal(gen2028.holidays.length, 23);
  assert.ok(gen2028.holidays.every(h => Boolean(h.eventId)));

  // 3. Restored v3 workspace generates linked drafts with explicit names
  const raw052 = JSON.parse(await readFile(new URL('../data/exports/khmer-calendar-data-0.5.2.json', import.meta.url), 'utf8'));
  const v3Gen = generateYear(raw052, 2028);
  assert.equal(v3Gen.schemaVersion, 3);
  const v3_2028 = v3Gen.holidayCalendars.find(x => x.year === 2028)!;
  assert.ok(v3_2028.holidays.every(h => Boolean(h.names?.en && h.names?.km)));
  assert.doesNotThrow(() => norm(validateCatalog(v3Gen)));

  // 4. Generator applies source-backed event overrides on draft dates (matching preview)
  const withOverride = structuredClone(ws.data);
  withOverride.overrides.push({
    eventId: 'new_year_day', year: 2028, dates: ['2028-01-02'],
    sourceId: 'subdecree-198-ankr-bk-2027', reason: 'Synthetic New Year override',
  });
  const override2028 = generateYear(withOverride, 2028).holidayCalendars.find(x => x.year === 2028)!;
  assert.deepEqual(override2028.holidays.find(h => h.eventId === 'new_year_day')!.dates, ['2028-01-02']);
});
