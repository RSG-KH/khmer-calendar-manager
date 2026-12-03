# Data format — version 4

The manager owns the catalog schema. Recurrence configurations use the engine's public rule contract. Unknown fields, duplicate IDs/dates, invalid dates and missing source references are rejected.

## Canonical catalog

`data/workspace.json` contains `{ revision, data, history }`. `data` is the catalog accepted by a full JSON import and emitted by an export:

```json
{
  "schemaVersion": 4,
  "dataVersion": "0.6.1",
  "sources": [],
  "events": [],
  "holidayCalendars": [],
  "holidayNotes": {},
  "overrides": [],
  "newYearArrivals": []
}
```

Schema version 4 streamlines the catalog while preserving every fact losslessly:
- Omits `rule.id` (the outer `event.id` identifies every rule) and engine defaults (`offset: 0`, `duration: 1`, `fromYear: 1800`, `throughYear: 2200`, `monthPolicy: "exact"` on lunar rules). `chinese_festival` rules keep `monthPolicy` explicit (`"cn-reference-utc8"` or `"archive-v1"`).
- Retires `eventCalendars` and `Event.description` from Schema v4 workspaces and exports (legacy v1–v3 catalogs with empty `eventCalendars` and blank descriptions upgrade cleanly to v4; non-empty `eventCalendars` or non-blank descriptions remain valid in legacy v2/v3 mode but are refused rather than silently dropped on v4 upgrade).
- Supports sparse `Holiday` entries (`names`, `status`, and `sourceIds` default to linked event names, `"active"`, and parent `HolidayCalendar.sourceIds` respectively), shared `holidayNotes` keyed by `noteId`, and `Source.referenceKm` for Khmer decree citations.
- Omits arrival fields derivable from `localTime` (`minuteOfDay`, `second`, `precision`) and default `interpretedOffset` (`"+07:00"` for `"Asia/Phnom_Penh"`).

IDs use lowercase letters, digits, hyphens, underscores or dots, start with a letter/digit, and are at most 80 characters. Dates use `YYYY-MM-DD`. Official calendar years and calculation previews support 1800–2200; original historical dates and explicit records can use Gregorian years 1–9999.

| Record | Fields |
| --- | --- |
| Source | `id`, `title`, `publisher`, `kind`; optional `url`, `reference`, `referenceKm`, `publishedOn`, `notes` (non-empty when present) |
| Event | `id`, `kind`, `names`, `sourceIds`; either `dates` or `rule`; optional `originalDate`, `anniversaryBase` (`description` retired at v4) |
| Recorded-event calendar (v2/v3 only) | `year`, `coverage`, `sourceIds`, `events` |
| Recorded occurrence (v2/v3 only) | `id`, `date`, `kind`, `names`, `sourceIds`; optional `eventId` linking a recurrence definition |
| Yearly calendar | `year`, `coverage`, `sourceIds`, `holidays` |
| Holiday | `id`, `dates`; optional `eventId`, `names` (required when `eventId` omitted; explicit = pinned title), `status` (defaults `"active"`), `sourceIds` (defaults to parent `calendar.sourceIds`), `note` or `noteId` |
| Correction | `eventId`, `year`, `dates`, `sourceId`, `reason` |
| New Year arrival (v3/v4) | `year`, `status`, `sourceIds`, `zoneStated`, `interpretedZone`, `retrieved`; optional `interpretedOffset` (omitted when `"+07:00"` on `"Asia/Phnom_Penh"`), `zoneBasis`, `sourceConflictNote` |
| New Year arrival, evidenced | adds `localDate`, `localTime`, `role`, `grade` (`minuteOfDay`, `second`, `precision` required in v3; derived from `localTime` in v4) |
| New Year arrival, disputed | adds `disputeReason`, `claims`; claim fields are `localDate`, `localTime`, `sourceIds`, optional `role` (`precision` required in v3; derived from `localTime` in v4) |

Names and descriptions are objects with `en` and `km` strings. Draft names require at least one language; exports require both names. Description text is optional. Source kinds are `government`, `calendar`, `historical` or `other`; a source needs a URL or document reference. URLs are HTTP(S); source records are not fetched or automatically authenticated.

Event kinds are `traditional`, `historical` or `observance`. Historical events require `originalDate`. An event has either a non-empty array of explicit dates, or an engine rule identified by the event's outer `id` (schema version 4 omits `id` inside `rule`; schema versions 1–3 carry `rule.id === event.id`). Annual commemorations must not start before the original historical event; preview dates before the original date are excluded, including earlier days in its first year.

`anniversaryBase` is available only on a recurring event whose English or Khmer name contains `{anniversary}`; by convention **both** names carry it (English as a ` · {anniversary}` suffix, Khmer as a ` ខួបលើកទី{anniversary}` suffix). Official holiday entries linked to such an event via `eventId` follow the same English convention; their Khmer side carries the placeholder or, for years captured from printed sub-decrees (2025–2026), the baked count. Preview and consumer output replace the placeholder with `year - anniversaryBase`, using Khmer numerals in the Khmer name and an English ordinal (1st/2nd/3rd/…/11th–13th/21st/…) in the English name, e.g. `Victory Over Genocide Day · 47th` for base 1979 in 2026. By convention the rule's `fromYear` is `anniversaryBase + 1` (the first ខួប), while a companion date-backed milestone event carries the original historical date so the base year never renders an awkward "0th" anniversary.

Rules support `solar`, `solar_nth_weekday`, `khmer_lunar`, `chinese_festival`, `new_year_first`, `new_year_middle` and `new_year_last`. Gregorian/lunar rules must explicitly supply month/day, lunar rules also supply `waxing`, and weekday rules supply `occurrence`. Chinese festival rules require rule `id` to match one of the 9 traditional festival identifiers, with `monthPolicy` set to `"cn-reference-utc8"` (Tong Shu reference standard) or `"archive-v1"`. Engine options include effective anchor years, offset and duration. Lunar month 7 with `monthPolicy: "ordinary_or_second_asadh"` covers ordinary and leap-month years. Calculations are delegated to the installed engine package.

A correction replaces one recurring event's complete occurrence list for an **anchor year**. Empty `dates` cancels that year's calculated occurrences. A source and reason are mandatory. This changes the event occurrence only; any government holiday designation is maintained separately.

## Recorded event calendars and streamlined events

Schema version 2 supports recorded event calendars (`eventCalendars`) to preserve dated source observations separately from reusable recurrence definitions. Every occurrence has a stable ID, one date, bilingual names and source provenance; `eventId` links it to a rule when a reviewed mapping exists.

- A `complete` recorded calendar is the event result for that year. Rule calculations are suppressed, matching the Android archive-precedence behavior.
- A `partial` recorded calendar supplements calculations. A linked occurrence on the same date replaces the calculated row instead of duplicating it.
- Official holiday calendars remain a separate evidence layer. A holiday matching a recorded occurrence or linked rule/date enriches the preview rather than creating a duplicate occurrence.

### Streamlined dynamic and date-backed events
For lightweight runtime consumption in downstream applications (Android and PWA), the canonical catalog in `data/workspace.json` streamlines this model:
- All 9 traditional Chinese festivals (Chinese New Year, Lantern/Spirit Parade, Qingming, Zongzi, Ghost Festival, Mid-Autumn, Winter Solstice, etc.) are computed dynamically across 1900–2100 via `chinese_festival` recurrence rules (`monthPolicy: "cn-reference-utc8"`). Three explicit `overrides` document historical published archive parity for Qingming (2009, 2029) and Zongzi (2013).
- Remaining non-rule events (27 UNESCO/historical milestones, including the 10 pre-2000 origin dates such as Victory Day 1979-01-07 and Independence 1953-11-09, plus the 1984 Day of Hatred) are modeled directly as first-class `Event` records in `events` with explicit `dates: ["YYYY-MM-DD", ...]`.
- Schema v4 omits `eventCalendars`. The verified exports are 125,399 bytes for the `0.6.0` schema checkpoint and 135,353 bytes for `0.6.1` at workspace revision 40.
- Legacy schema-v1, v2, and v3 catalogs remain validated cleanly on read; upgrades to v4 require empty `eventCalendars` and blank/absent `Event.description`.

### Standardized official holiday calendars
The 2016–2027 holiday calendars contain 290 daily records. Of these, 286 active records cover 281 distinct dates. Four cancelled records document the April 2020 leave postponement.
- **Single-Day Scope**: Each entry covers one off-day date (`dates: ["YYYY-MM-DD"]`).
- **Explicit `eventId` where linked**: Holidays corresponding to a recurring observance link via `eventId` (e.g. `khmer_new_year_1`, `pchum_ben_festival`, `water_festival`, `new_year_day`), while purely compensatory designations without an annual recurrence rule (the 5 August 17–21, 2020 makeup days) omit `eventId` and keep explicit bilingual `names` so Moha Sangkran arrival clocks never attach to compensatory dates.
- **Day-Specific Names & Clean Inheritance**: Multi-day holidays carry their traditional day-specific titles (e.g. Khmer New Year Days 1–3: *Moha Sankranta*, *Veareak Vanabat*, *Veareak Laeung Sak*). The three Pchum Ben leave days follow the same convention (*Ben 14*, *Pchum Ben Festival*, and *Post Pchum Ben Festival*) with their shared note stored once under `holidayNotes.pchum` (`noteId: "pchum"`). Holidays matching their linked event omit `names` (only the five unlinked 2020 compensatory leave rows retain explicit `names`, while `king_coronation_day` itself uses the signed decree `របស់ ` wording).
- **Clean Citations**: Government sub-decree sources store English references in `reference` and Khmer decree titles in `referenceKm`, prefixed with `📜 ` and citing the signatory Prime Minister (PM Hun Sen on 2016–2024 annual decrees, 2018 No. 19, and 2020 No. 101; PM Hun Manet on 2024 No. 01 and 2025–2027 annual decrees), leaving `notes` strictly for editorial/research notes. Mid-year stand-alone decree amendments are cited at holiday-row `sourceIds` level rather than on the parent year's annual calendar.

#### Verified Royal Government Sub-Decrees (2016–2027)

| Year | Sub-Decree No. | Signed Date | Khmer Heading / Lunar Alignment | Signatory | Off-Days |
|:---:|:---|:---:|:---|:---|:---:|
| **2016** | No. 137 ANKr.BK | 2015-10-01 | ៤ រោច ខែ ភទ្របទ ឆ្នាំមមែ សប្តស័ក ព.ស.២៥៥៩ | PM Hun Sen | 28 |
| **2017** | No. 223 ANKr.BK | 2016-10-27 | ១១ រោច ខែ អស្សុជ ឆ្នាំវក អដ្ឋស័ក ព.ស.២៥៦០ | PM Hun Sen | 27 |
| **2018** | No. 202 ANKr.BK + No. 19 ANKr.BK | 2017-11-28 / 2018-02-14 | ១០ កើត ខែ មិគសិរ ឆ្នាំរកា / ១៤ រោច ខែ មាឃ ឆ្នាំរកា ព.ស.២៥៦១ | PM Hun Sen | 28 *(27 + May 20)* |
| **2019** | No. 126 ANKr.BK | 2018-10-04 | ១០ រោច ខែ ភទ្របទ ឆ្នាំច សំរឹទ្ធិស័ក ព.ស.២៥៦២ | PM Hun Sen | 28 |
| **2020** | No. 112 ANKr.BK + No. 101 ANKr.BK | 2019-08-02 / 2020-07-15 | ២ កើត ខែ ស្រាពណ៍ ឆ្នាំកុរ / ១០ រោច ខែ អាសាឍ ឆ្នាំជូត ព.ស.២៥៦៤ | PM Hun Sen | 23 active *(22 − 4 Apr cancelled + 5 Aug)* |
| **2021** | No. 131 ANKr.BK | 2020-08-26 | ៨ កើត ខែ ភទ្របទ ឆ្នាំជូត ទោស័ក ព.ស.២៥៦៤ | PM Hun Sen | 21 |
| **2022** | No. 145 ANKr.BK | 2021-08-19 | ១១ កើត ខែ ស្រាពណ៍ ឆ្នាំឆ្លូវ ត្រីស័ក ព.ស.២៥៦៥ | PM Hun Sen | 21 |
| **2023** | No. 166 ANKr.BK | 2022-08-12 | ១៥ កើត ខែ ស្រាពណ៍ ឆ្នាំខាល ចត្វាស័ក ព.ស.២៥៦៦ | PM Hun Sen | 21 |
| **2024** | No. 230 ANKr.BK + No. 01 ANKr.BK | 2023-08-07 / 2024-01-01 | ៦ រោច ខែ ទុតិយាសាឍ ឆ្នាំថោះ / ៥ រោច ខែ មិគសិរ ឆ្នាំថោះ ព.ស.២៥៦៧ | PM Hun Sen / PM Hun Manet | 23 *(22 + Dec 29)* |
| **2025** | No. 204 ANKr.BK | 2024-08-29 | ១០ រោច ខែ ស្រាពណ៍ ឆ្នាំរោង ឆស័ក ព.ស.២៥៦៨ | PM Hun Manet | 22 |
| **2026** | No. 167 ANKr.BK | 2025-09-05 | ១៣ កើត ខែ ភទ្របទ ឆ្នាំម្សាញ់ សប្តស័ក ព.ស.២៥៦៩ | PM Hun Manet | 22 |
| **2027** | No. 198 ANKr.BK | 2026-09-16 | ៥ កើត ខែ ភទ្របទ ឆ្នាំមមែ អដ្ឋស័ក ព.ស.២៥៧០ | PM Hun Manet | 22 |

An official holiday requires government sources, dates within its calendar year, and `status: "active"` or `"cancelled"`. A cancelled holiday retains its dates and requires an explanatory `note`. Linking an `eventId` is optional and does not turn calculated dates into official leave.

## Shared holiday notes

Each holiday row can reference a catalog entry in `holidayNotes` through `noteId`. A string value, such as `holidayNotes.pchum`, holds an editorial note. A bilingual object holds display text in `km` and `en` and may include a `question` with both languages. The nine April and August 2020 leave rows use this shape.

```json
{
  "holidayNotes": {
    "khmer_new_year_leave_2020": {
      "km": "…",
      "en": "…",
      "question": { "km": "…?", "en": "…?" }
    }
  }
}
```

For a client adopting revision 40, display the selected-language paragraph once in the event detail's source area. This paragraph is the complete source display for these nine dates. The holiday rows retain their formal government `sourceIds` and the source records retain their bilingual references.

| Dates | Holiday record and evidence | Learn More and Ask AI |
| --- | --- | --- |
| April 13–16, 2020 | Four cancelled leave rows cite No. 112 and No. 101. Match the cultural occurrence by both `eventId` and date. April 14 and 15 are two distinct leave rows for the same middle-day event. | Use the cultural entry and usual query for each festival day. April 13 keeps its official arrival time of 20:48. |
| August 17–21, 2020 | Five active independent holidays cite No. 101. Each has its own title and date and omits `eventId`. | Show the holiday title and the shared bilingual offline article in Learn More. For Ask AI, use the selected-language `question` from the shared note. |

The April 7 government briefing explained the COVID-19 travel risk behind the postponement of leave for Khmer New Year, observed April 13–16. Article 1 of Sub-Decree No. 101, signed July 15, granted compensatory leave on August 17–21. The decree cites Sub-Decree No. 50 of April 8. [Office of the Council of Ministers briefing](https://pressocm.gov.kh/en/archives/65553) · [Signed Sub-Decree No. 101, Khmer text](https://data.opendevelopmentmekong.net/dataset/e862e89d-77ba-4524-9106-f335d2f250da/resource/881e3985-2dd1-4703-8e04-1fc6a034fbe6/download/subdecreeno101.pdf)

## Event knowledge companion (`formatVersion: 2`)

`data/knowledge.json` supplies Khmer and English Learn More text for the 142 catalog events. Each entry is keyed by event `id`. An optional `holidayEntries` array holds offline summaries for independent holidays. Each article supplies `year`, `holidayIds`, `summary_km` and `summary_en`. Match an active, unlinked row by its calendar year, ID and occurrence date. The five August 2020 rows share one article. Companions that omit `holidayEntries` contain event summaries only. Titles, holiday notes and government citations come from the catalog.

```json
{
  "formatVersion": 2,
  "provenance": {
    "note": "Knowledge checked and written by Gemini 3.8 Flash Extended and GPT5.6 Sol High on 2026-09-22.",
    "catalogDataVersion": "0.6.1"
  },
  "entries": [
    {
      "id": "victory_over_genocide",
      "category": "national_history",
      "summary_km": "…",
      "summary_en": "…"
    }
  ]
}
```

- `provenance.note` credits the research and records the verification date. `provenance.catalogDataVersion` identifies the catalog version used to check the entries.
- Each event entry has one `category` drawn from `global_observance`, `national_history`, `cultural`, `royal`, `unesco`, `lunar_buddhist` or `milestone`.

## New Year arrival evidence (Schemas v3 and v4)

`newYearArrivals` carries the **Moha Sangkran arrival clocks as published evidence** — the engine's `arrivalEstimate` is the prediction, never this record. The dataset integrates the 18 September 2026 research package (`research-khmer-new-year-time`) with the National Television of Cambodia (TVK, ទូរទស្សន៍ជាតិកម្ពុជា) broadcast archive across 19 evidenced years (1997, 2009, 2010–2026 unbroken), reproducible via `node tools/seed-arrivals.ts`.

- A Schema v4 **evidenced** record stores the published local date and clock as `localDate` and `localTime`. The clock preserves the source precision, including seconds such as `22:17:24` for 2024. The record retains the research `grade`, observation `role`, `sourceIds`, and time zone context. Schema v3 also stored derived clock fields. The evidenced date must match the engine’s festival start for that year. Conflicting dates belong in a disputed record.
- A **disputed** record carries no single clock: it preserves each published `claims` form (including second-precision and `ceremony` entries) plus a `disputeReason`. While early research quarantined 2020 and 2024, both have been resolved with direct official television broadcast evidence:
  - **2020**: Confirmed as **13 April 2020 at 20:48** by TVK official announcement, resolving a diaspora printed calendar typo that printed 14 April with an invalid weekday and corroborating the engine's 13 April festival start.
  - **2024**: Confirmed as **13 April 2024 at 22:17:24** by TVK official broadcast, resolving the dispute between the 22:24 traditional lattice calculation and 22:17 ceremony schedule.
  - **2015**: Corrected to **14:01** per the primary Khmer broadcast announcement (superseding the secondary 14:02 transcription).
- Consumers display the evidenced record where available (12 of the 19 years match the engine's traditional 24-minute lattice calculation to the exact minute: 1997, 2010, 2016–2023, 2025, 2026), and fall back to the engine's `arrivalEstimate` clearly labelled `(Estimated time)` / `(ម៉ោងប៉ាន់ស្មាន)` for years with no evidenced record. Disputed years carry structured `claims` for research review and must be skipped safely when resolving official arrival times.

Manager uses an evidenced `traditional_arrival` clock on its recorded date. For a missing, disputed or ceremony-only observation, it uses the engine estimate on the festival start date. A date override can move or add occurrences independently of the arrival. Archived event titles keep the clock wording supplied by their source.

Arrival records are evidence, not holidays: they never enter `holidayCalendars`, carry no leave implications, and clock times must not be embedded in event or holiday names — client applications (Android, PWA) format the arrival time directly in the Moha Sangkran title/header, pairing the 12-hour clock with native period descriptors (`ព្រឹក`, `រសៀល`, `ល្ងាច`, `យប់`, `រំលងអធ្រាត្រ`, `ថ្ងៃត្រង់`) and the suffix `(ម៉ោងផ្លូវការ)` / `(Official time)` for evidenced records or `(ម៉ោងប៉ាន់ស្មាន)` / `(Estimated time)` for estimated predictions.

## Generate and review a year

**Generate year** evaluates the manager's modern holiday patterns through the shared engine and creates a yearly list with `coverage: "partial"`. Each entry starts with `status: "draft"` and empty `sourceIds`. This draft-only status is accepted in saved workspaces and catalog backups, but **blocks app export**. A calendar may leave its annual source list empty when each reviewed row carries its own government citation. An empty calendar needs a government source for export.

Developers edit the generated dates, remove unwanted suggestions and add new records while comparing the government's PDF or photo. The preview file is temporary; its URL or document reference belongs in a source record. **Confirm reviewed year** attaches the selected government source to the remaining draft entries and marks them active. Already reviewed and cancelled entries retain their status and sources. Adding or editing a reference keeps the selected coverage and clears the acknowledgment so the reviewer can confirm the updated reference.

The starter in `src/generate-year.ts` contains 16 holiday patterns based on the [LRC 2026 calendar](https://lrc.gov.kh/en/annual-holiday-calendar-2026/) and is offered for years 2026–2200. When a usable linked template yields zero dates after applying overrides, the generated list stays empty. These are proposed recurring patterns, not future government designations. All calendar arithmetic stays in the engine. Historical official lists remain available through manual entry or import. A year with existing records cannot be regenerated, protecting corrections and removals.

Exported app bundles contain only active/cancelled official records with government sources, never draft holiday entries.

## Yearly JSON import

Use this shape for a publication or amendment. **The example below is illustrative, not an actual government record.** Replace the authority, locator and holiday data with reviewed material.

```json
{
  "schemaVersion": 1,
  "type": "official-holidays",
  "year": 2026,
  "coverage": "partial",
  "source": {
    "id": "example-publication",
    "kind": "government",
    "title": "Replace with publication title",
    "publisher": "Replace with issuing authority",
    "reference": "Replace with instrument number and page"
  },
  "holidays": [
    {
      "id": "example-holiday",
      "names": { "en": "Example only", "km": "សាកល្បង" },
      "dates": ["2026-07-01"],
      "status": "active"
    }
  ]
}
```

Import entries inherit the publication's source ID. Optional holiday fields are `eventId` and `note`. Status defaults to `active` when omitted.

- **Partial:** add or replace the listed IDs; preserve other holiday records. A partial amendment to a complete list preserves the list's complete coverage.
- **Complete:** replace the year's entire holiday list. Omitted IDs appear as removals in the review.
- Changed existing IDs and removals require explicit acceptance in the import review. The import enters the draft first; saving is a separate step.
- Source metadata conflicts appear in the same before/after review.
- A full catalog import replaces the catalog after the same review. Import the catalog itself, not the `{ revision, data, history }` workspace wrapper. The local server restores that wrapper on disk; the hosted page provides workspace restoration under **Review & save → Workspace backups**.

### Browser workspace backups

**Download workspace** produces `{ format: "khmer-calendar-manager", schemaVersion: 1, workspace: { revision, data, history }, exports: [...] }`. The `exports` array preserves previous export manifests so restoring a workspace cannot silently reuse an exported version for different data or an engine version. Restoration validates the entire backup and requires review before replacing the saved workspace; the current workspace becomes a previous-revision backup. For v2–v4 workspace backups, restoration preserves the catalog schema, data version and revision. To migrate a compatible older catalog, use the full catalog import, assign a new data version and save the change. Conflicting export records are rejected. These backups are developer working files, separate from the event-data bundles consumed by the apps.

## Yearly CSV import

Required columns: `id,en,km,start`. Optional columns: `end,status,eventId,note`. Column order may vary. The UI supplies the year, government source and partial/complete coverage.

```csv
id,en,km,start,end,status,eventId,note
example-holiday,Example only,សាកល្បង,2026-07-01,2026-07-02,active,,Illustrative data
```

`end` is inclusive and defaults to `start`. A range must stay within one year. Quoted commas, escaped quotes, multiline cells and UTF-8 BOM are supported. Repeated IDs in one file are rejected; use a JSON date array for a non-contiguous holiday date set. Cancellation rows require a note. Downloadable UI templates contain no official data.

## Export contract

The data file is the normalized catalog above. Arrays are ordered by stable IDs/year, date and source-ID arrays are sorted, object keys are ordered, and the file ends in one LF newline. History and backups are omitted. The file contains rule definitions and necessary explicit records; recurring date occurrences are calculated by the consumer's engine.

The catalog manifest records `schemaVersion`, `dataVersion`, `engineVersion`, `file`, `sha256` and `bytes`. Its checksum covers the exact UTF-8 bytes of the exported catalog, including the final LF. Before adopting a catalog, verify its checksum and that the consumer supports its schema and engine versions. For Learn More and Ask AI, also distribute `data/knowledge.json` and verify its own checksum. Its `provenance.catalogDataVersion` identifies the matching catalog. [Verified v0.6.1 files and checksums](../CHANGELOG.md)

Dates in a cancelled holiday record are retained for audit/display; consumers must exclude cancelled records when determining active public holidays. `coverage: "partial"` means missing dates are unknown, not confirmed non-holidays. Import and export never infer substitute leave from weekends.
