import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { holidayDisplayNote, holidaySourceIds, holidayStatus } from '../src/model.ts';
import { preview } from '../src/preview.ts';
import { validateWorkspace } from '../src/workspace.ts';

type Summaries = { summary_km: string; summary_en: string };
const knowledgeFile = JSON.parse(await readFile('data/knowledge.json', 'utf8')) as {
  formatVersion: number;
  provenance: { note: string; catalogDataVersion: string };
  entries: Array<Summaries & { id: string; category: string }>;
  holidayEntries?: Array<Summaries & { year: number; holidayIds: string[] }>;
};
const knowledge = knowledgeFile.entries;
const workspace = validateWorkspace(JSON.parse(await readFile('data/workspace.json', 'utf8')));
const catalogIds = new Set(workspace.data.events.map(e => e.id));
const categories = new Set(['global_observance', 'national_history', 'cultural', 'royal', 'unesco', 'lunar_buddhist', 'milestone']);

function checkSummaries(entry: Summaries, id: string) {
  for (const field of ['summary_km', 'summary_en'] as const) {
    assert.ok(typeof entry[field] === 'string' && entry[field].trim().length > 0, `${id}: ${field} is empty`);
    assert.equal(/[\u2018\u2019]/.test(entry[field]), false, `${id}: ${field} must use ASCII straight apostrophe`);
  }
  // A pre-base or split vowel after another dependent vowel renders with a dotted circle (e.g. U+17B8 U+17BF).
  assert.doesNotMatch(entry.summary_km, /[\u17B6-\u17C5][\u17BE-\u17C5]/u, `${id}: adjacent Khmer dependent vowels`);
  assert.match(entry.summary_km, /\p{Script=Khmer}/u, `${id}: expected Khmer text`);
  assert.match(entry.summary_en, /[A-Za-z]/, `${id}: expected English text`);
}

test('knowledge carries formatVersion 2 and provenance', () => {
  assert.equal(knowledgeFile.formatVersion, 2);
  assert.equal(knowledgeFile.provenance.catalogDataVersion, workspace.data.dataVersion);
  assert.match(knowledgeFile.provenance.note, /Gemini 3\.8 Flash Extended.*GPT5\.6 Sol High.*2026-09-22/);
});

test('knowledge entries reference catalog events one-to-one', () => {
  assert.deepEqual(Object.keys(knowledgeFile).sort(), ['entries', 'formatVersion', 'holidayEntries', 'provenance']);
  assert.equal(knowledge.length, 142);
  assert.equal(knowledge.length, workspace.data.events.length, 'the knowledge file must cover every catalog event');
  assert.equal(new Set(knowledge.map(e => e.id)).size, knowledge.length, 'knowledge ids must be unique');
  for (const entry of knowledge) assert.ok(catalogIds.has(entry.id), `unknown knowledge id ${entry.id}`);
  for (const id of catalogIds) assert.ok(knowledge.some(e => e.id === id), `catalog event ${id} has no knowledge entry`);
});

test('knowledge entries are complete and well-formed', () => {
  for (const entry of knowledge) {
    assert.deepEqual(Object.keys(entry).sort(), ['category', 'id', 'summary_en', 'summary_km']);
    assert.ok(categories.has(entry.category), `${entry.id}: unknown category ${entry.category}`);
    checkSummaries(entry, entry.id);
  }
});

test('the Dongzhi summary explains the family tradition in both languages', () => {
  const solstice = knowledge.find(e => e.id === 'chinese_winter_solstice')!;
  assert.match(solstice.summary_km, /សែននំអ៊ី \(冬至\)/u);
  assert.match(solstice.summary_km, /សែនដូនតា/u);
  assert.match(solstice.summary_en, /Dongzhi Festival \(冬至\)/u);
  assert.match(solstice.summary_en, /honor their ancestors and share tangyuan/);
});

test('one bilingual Learn More article targets only the five independent August 2020 leave rows', () => {
  assert.equal(knowledgeFile.holidayEntries?.length, 1);
  const [article] = knowledgeFile.holidayEntries!;
  assert.deepEqual(Object.keys(article).sort(), ['holidayIds', 'summary_en', 'summary_km', 'year']);
  assert.equal(article.year, 2020);
  const calendar = workspace.data.holidayCalendars.find(c => c.year === article.year)!;
  const independent = calendar.holidays.filter(h => !h.eventId && holidayStatus(h) === 'active');
  const ids = [1, 2, 3, 4, 5].map(i => `2020_khmer_new_year_compensatory_${i}`);
  assert.deepEqual([...article.holidayIds].sort(), ids);
  assert.deepEqual(independent.map(h => h.id).sort(), ids);
  checkSummaries(article, 'August 2020 compensatory leave');
  assert.equal(article.summary_km, 'រាជរដ្ឋាភិបាលកម្ពុជាបានលើកពេលឈប់សម្រាកបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិនៅខែមេសា ឆ្នាំ២០២០ ហើយប្តូរមកឈប់សម្រាកសងនៅខែសីហា ឆ្នាំ២០២០ វិញ ក្នុងគោលបំណងចម្បងដើម្បី ទប់ស្កាត់ការឆ្លងរាលដាលនៃជំងឺកូវីដ-១៩ នៅដំណាក់កាលដំបូង ជាពិសេសពេលប្រជាពលរដ្ឋធ្វើដំណើរទៅស្រុកកំណើត។ ប្រជាពលរដ្ឋនៅតែអាចប្រារព្ធពិធីបុណ្យចូលឆ្នាំនៅផ្ទះបានធម្មតានៅក្នុងខែមេសា។');
  assert.equal(article.summary_en, 'The Cambodian government postponed the April 2020 Khmer New Year leave and granted compensatory days off in August. Its main aim was to limit the spread of COVID-19 early in the pandemic, especially when people travelled to their hometowns. People could still celebrate Khmer New Year at home as usual in April.');
  const note = workspace.data.holidayNotes?.khmer_new_year_leave_2020;
  assert.ok(note && typeof note === 'object');
  assert.notEqual(article.summary_en, note.en);
  assert.notEqual(article.summary_km, note.km);
});

test('one catalog note covers four cancelled April 2020 leave records and five independent August holidays', () => {
  const april = [
    ['2020-04-13', 'khmer_new_year_1', '2020_khmer_new_year_1'],
    ['2020-04-14', 'khmer_new_year_2', '2020_khmer_new_year_2_1'],
    ['2020-04-15', 'khmer_new_year_2', '2020_khmer_new_year_2_2'],
    ['2020-04-16', 'khmer_new_year_3', '2020_khmer_new_year_3']
  ];
  const augustIds = [1, 2, 3, 4, 5].map(i => `2020_khmer_new_year_compensatory_${i}`);
  const ids = [...april.map(([, , holidayId]) => holidayId), ...augustIds].sort();
  const noteId = 'khmer_new_year_leave_2020';
  const catalog = workspace.data;
  const note = catalog.holidayNotes?.[noteId];
  assert.ok(note && typeof note === 'object' && note.question);
  assert.deepEqual(Object.keys(note).sort(), ['en', 'km', 'question']);
  assert.deepEqual(Object.keys(note.question).sort(), ['en', 'km']);
  assert.equal(note.en, 'Khmer New Year fell on April 13–16 in 2020. To reduce the risk of COVID-19 spreading, Cambodia postponed the days off work under Sub-Decree No. 50 of April 8. Article 1 of Sub-Decree No. 101 of July 15 granted civil servants, employees and workers five days of compensatory leave from August 17 to 21.');
  assert.equal(note.km, 'ពិធីបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិខ្មែរ ឆ្នាំ២០២០ មានរយៈពេល ៤ ថ្ងៃ គឺចាប់ពីថ្ងៃទី១៣ ដល់ថ្ងៃទី១៦ ខែមេសា។ ដើម្បីកាត់បន្ថយហានិភ័យនៃការឆ្លងជំងឺកូវីដ-១៩ រាជរដ្ឋាភិបាលកម្ពុជាបានលើកពេលឈប់សម្រាកការងារ តាមអនុក្រឹត្យលេខ៥០ ចុះថ្ងៃទី៨ ខែមេសា។ មាត្រា១ នៃអនុក្រឹត្យលេខ១០១ ចុះថ្ងៃទី១៥ ខែកក្កដា បានអនុញ្ញាតឱ្យមន្ត្រីរាជការ និយោជិត និងកម្មករឈប់សម្រាកសងចំនួនប្រាំថ្ងៃ ចាប់ពីថ្ងៃទី១៧ ដល់ថ្ងៃទី២១ ខែសីហា។');
  assert.equal(note.question.en, 'Why did Cambodia postpone Khmer New Year leave for April 13–16, 2020, and grant compensatory leave on August 17–21?');
  assert.equal(note.question.km, 'ហេតុអ្វីបានជារាជរដ្ឋាភិបាលកម្ពុជាលើកពេលឈប់សម្រាកបុណ្យចូលឆ្នាំថ្មីពីថ្ងៃទី១៣ ដល់ថ្ងៃទី១៦ ខែមេសា ឆ្នាំ២០២០ ហើយកំណត់យកថ្ងៃទី១៧ ដល់ថ្ងៃទី២១ ខែសីហា ជាថ្ងៃឈប់សម្រាកសង ?');
  const linked = catalog.holidayCalendars.flatMap(calendar => calendar.holidays
    .filter(h => h.noteId === noteId).map(holiday => ({ calendar, holiday })));
  assert.deepEqual(linked.map(({ holiday }) => holiday.id).sort(), ids);
  assert.ok(linked.every(({ calendar, holiday }) => calendar.year === 2020 && holiday.note === undefined));
  for (const { holiday } of linked) assert.deepEqual(holidayDisplayNote(holiday, catalog), note);
  const ordinary = catalog.holidayCalendars.find(c => c.year === 2021)!.holidays.find(h => h.eventId === 'khmer_new_year_1')!;
  assert.equal(holidayDisplayNote(ordinary, catalog), undefined);

  const { rows } = preview(workspace.data, 2020);
  for (const [date, eventId, holidayId] of april) {
    const { calendar, holiday } = linked.find(({ holiday }) => holiday.id === holidayId)!;
    assert.equal(holidayStatus(holiday), 'cancelled');
    assert.equal(holiday.eventId, eventId);
    assert.deepEqual(holiday.dates, [date]);
    assert.deepEqual([...holidaySourceIds(holiday, calendar)].sort(), ['subdecree-101-ankr-bk-2020', 'subdecree-112-ankr-bk-2020']);
    const occurrences = rows.filter(r => r.date === date && r.eventId === eventId);
    assert.equal(occurrences.length, 1, date);
    const [occurrence] = occurrences;
    assert.equal(occurrence.kind, 'observance');
    assert.equal(occurrence.cancelledHoliday?.id, holidayId);
    const cultural = knowledge.find(e => e.id === eventId);
    assert.equal(cultural?.category, 'cultural');
    assert.ok(!cultural.summary_en.includes(note.en) && !cultural.summary_km.includes(note.km));
    assert.equal(occurrence.en.includes('8:48 PM (Official time)'), date === '2020-04-13');
    assert.equal(/៨:៤៨.*ម៉ោងផ្លូវការ/.test(occurrence.km), date === '2020-04-13');
  }
  for (const [i, id] of augustIds.entries()) {
    const linkedRow = linked.find(({ holiday }) => holiday.id === id)!;
    assert.equal(holidayStatus(linkedRow.holiday), 'active');
    assert.deepEqual(holidaySourceIds(linkedRow.holiday, linkedRow.calendar), ['subdecree-101-ankr-bk-2020']);
    const holiday = rows.find(r => r.date === `2020-08-${17 + i}` && r.id === id);
    assert.equal(holiday?.kind, 'official');
    assert.equal(holiday.eventId, undefined);
  }
});
