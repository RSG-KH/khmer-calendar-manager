import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  changes, emptyCatalog, holidayDisplayNote, holidayNote, normalize, validateCatalog,
  type Catalog, type HolidayNote, type PublicHolidayNote,
} from '../src/model.ts';
import { exportContent } from '../src/workspace.ts';

const note: PublicHolidayNote = {
  km: 'ថ្ងៃឈប់សម្រាកត្រូវបានលើកពេល។',
  en: 'The leave was postponed.',
  question: { km: 'តើថ្ងៃឈប់សម្រាកត្រូវបានលើកទៅពេលណា?', en: 'When was the leave rescheduled?' },
};

function catalogWithNote(value: HolidayNote): Catalog {
  const names = { en: 'Holiday', km: 'ថ្ងៃឈប់សម្រាក' };
  return {
    ...emptyCatalog(),
    sources: [{ id: 'decree', kind: 'government', publisher: 'Government', title: 'Holiday decree', reference: 'Test decree' }],
    holidayNotes: { leave: value },
    holidayCalendars: [{
      year: 2020, coverage: 'partial', sourceIds: ['decree'],
      holidays: [
        { id: 'april', names, dates: ['2020-04-13'], status: 'cancelled', noteId: 'leave' },
        { id: 'august', names, dates: ['2020-08-17'], noteId: 'leave' },
      ],
    }],
  };
}

test('a public note resolves on both referenced holidays and exports once with its optional question', () => {
  const data = validateCatalog(catalogWithNote(note));
  for (const holiday of data.holidayCalendars[0].holidays) {
    assert.deepEqual(holidayDisplayNote(holiday, data), note);
    assert.equal(holidayNote(holiday, data), note.en);
  }
  const content = exportContent(data).content;
  assert.equal(content.split(note.en).length - 1, 1);
  const restored = validateCatalog(JSON.parse(content));
  assert.deepEqual(restored.holidayNotes, { leave: note });
  assert.equal(exportContent(restored).content, content);

  const revised = catalogWithNote({ km: note.km, en: note.en });
  assert.equal(holidayDisplayNote(revised.holidayCalendars[0].holidays[0], revised)?.question, undefined);
  assert.deepEqual(changes(data, revised), [{ section: 'Holiday note', id: 'leave', action: 'changed' }]);
  assert.deepEqual(validateCatalog(JSON.parse(exportContent(revised).content)).holidayNotes, revised.holidayNotes);
  revised.holidayCalendars[0].holidays = [];
  assert.equal(normalize(revised).holidayNotes, undefined);
});

test('editorial strings and inline cancellation notes remain valid without becoming public display notes', () => {
  const data = validateCatalog(catalogWithNote('Editorial note'));
  const [holiday] = data.holidayCalendars[0].holidays;
  assert.equal(holidayNote(holiday, data), 'Editorial note');
  assert.equal(holidayDisplayNote(holiday, data), undefined);
  assert.deepEqual(validateCatalog(JSON.parse(exportContent(data).content)).holidayNotes, { leave: 'Editorial note' });

  holiday.note = 'Local cancellation note';
  assert.throws(() => validateCatalog(data), /either note or noteId/);
  delete holiday.noteId;
  assert.equal(holidayNote(holiday, validateCatalog(data)), holiday.note);
  assert.equal(holidayDisplayNote(holiday, data), undefined);
  delete holiday.note;
  assert.throws(() => validateCatalog(data), /cancellation needs an explanation/);
  holiday.noteId = 'constructor';
  assert.throws(() => validateCatalog(data), /does not exist in holidayNotes/);
  assert.equal(holidayDisplayNote(holiday, data), undefined);
  assert.throws(() => validateCatalog({ ...catalogWithNote(note), schemaVersion: 3, eventCalendars: [] }), /holidayNotes requires schemaVersion 4/);
});

test('shared public notes require nonblank bounded text in both languages and reject unknown fields', () => {
  const data = catalogWithNote(note);
  const invalid: Array<[unknown, RegExp]> = [
    [' ', /holidayNotes\.leave: expected non-empty text/],
    [null, /holidayNotes\.leave: expected an object/],
    [[], /holidayNotes\.leave: expected an object/],
    [{ en: note.en }, /holidayNotes\.leave\.km/],
    [{ ...note, en: ' ' }, /holidayNotes\.leave\.en/],
    [{ ...note, km: 42 }, /holidayNotes\.leave\.km/],
    [{ ...note, en: 'x'.repeat(5001) }, /holidayNotes\.leave\.en.*5000/],
    [{ ...note, km: 'ក'.repeat(5001) }, /holidayNotes\.leave\.km.*5000/],
    [{ ...note, date: '2020-08-17' }, /unknown field “date”/],
    [{ ...note, question: 'When?' }, /holidayNotes\.leave\.question: expected an object/],
    [{ ...note, question: null }, /holidayNotes\.leave\.question: expected an object/],
    [{ ...note, question: { en: 'When?' } }, /holidayNotes\.leave\.question\.km/],
    [{ ...note, question: { km: 'ក', en: ' ' } }, /holidayNotes\.leave\.question\.en/],
    [{ ...note, question: { km: 'ក', en: 'x'.repeat(501) } }, /holidayNotes\.leave\.question\.en.*500/],
    [{ ...note, question: { km: 'ក'.repeat(501), en: 'When?' } }, /holidayNotes\.leave\.question\.km.*500/],
    [{ ...note, question: { ...note.question, id: 'question' } }, /unknown field “id”/],
  ];
  for (const [value, message] of invalid) {
    assert.throws(() => validateCatalog({ ...data, holidayNotes: { leave: value } }), message);
  }
  assert.doesNotThrow(() => validateCatalog(catalogWithNote({
    km: 'ក'.repeat(5000), en: 'x'.repeat(5000), question: { km: 'ក'.repeat(500), en: 'x'.repeat(500) },
  })));
});
