# Changelog

All notable changes to Khmer Calendar Manager and its canonical event data catalog are documented in this file.

## 0.6.3 — 2026-12-22

The Khmer and English Winter Solstice Festival summaries now explain Dongzhi (冬至), how families in Cambodia honor their ancestors, and why the round shape of tangyuan symbolizes family reunion and harmony. Workspace revision **42** retains the same dates, event titles and recurrence rules. The calculation engine remains at 0.6.0.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| [Catalog](data/exports/khmer-calendar-data-0.6.3.json) | 135,353 | `45ebe551369465bca7c853ba3c796d6975aa2ee8bf2c800c03e92d53518bf5fa` |
| [Knowledge companion](data/knowledge.json) | 117,682 | `75832cc5478960c19364bc2e43f6a525837d163d64be3a138ddb7bbbe6507dfc` |

## 0.6.2 — 2026-12-22

Manager 0.6.2 pairs workspace revision **41** with the corrected Khmer spelling of `បាញ់ចានឿក` in the Winter Solstice Festival summary. The catalog retains all event dates, titles and rules from revision 40. The calculation engine remains at 0.6.0.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| [Catalog](data/exports/khmer-calendar-data-0.6.2.json) | 135,353 | `7065a5890109cc34012cfc117e2975bd2b39dcacb38791500c81a421d5801106` |
| [Knowledge companion](https://github.com/RSG-KH/khmer-calendar-manager/blob/9b02c361f23142bee45667535fa8511b12a39941/data/knowledge.json) | 117,041 | `2c46f23c518db648d9134353d2f131ebff65ba9fc99d2adae7c3e248b5876057` |

## 0.6.1 — Verified locally 2026-12-04

Manager v0.6.1 uses Khmer Calendar Engine v0.6.0. The Schema v4 catalog is the canonical export of workspace revision **40**. It stores a bilingual leave note shared by nine 2020 dates. The format v2 knowledge companion contains 142 event summaries and one bilingual offline article shared by the five August 2020 compensatory holidays.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| [Catalog](data/exports/khmer-calendar-data-0.6.1.json) | 135,353 | `60fb4e956dc5d574daae4271205b355de523607e12a27b22224c726efee550ee` |
| [Knowledge companion](https://github.com/RSG-KH/khmer-calendar-manager/blob/ee43436de7a5cd76ffb93709bfa5eb49ac44c2d1/data/knowledge.json) | 117,041 | `e18a22b51312835790e3a6f628f1b6bfc2afd85bd8bb767f9749cdc664d1bbe3` |

On 2026-12-22, we corrected the spelling of `បាញ់ចានឿក` in the Khmer Winter Solstice Festival summary. The extra vowel sign caused a dotted circle to appear. The catalog and workspace revision are unchanged.

### Content & Historical Decree Corrections

- **Official Holiday Amendments (11 holiday-status changes, holiday-row level provenance):**
  - Added signed stand-alone sub-decrees as `government` sources with `reference` and `referenceKm`: **No. 19 ANKr.BK** (14 Feb 2018), **No. 101 ANKr.BK** (15 Jul 2020, citing No. 50 ANKr.BK of 8 Apr 2020), and **No. 01 ANKr.BK** (01 Jan 2024, signed by PM Hun Manet).
  - **2018:** Added `2018-05-20` National Day of Remembrance (`2018_national_day_of_remembrance`).
  - **2020:** Marked `2020-04-13..16` Khmer New Year leave rows as `status: "cancelled"` (keeping April 13 `20:48` Official time and all 4 calculated cultural observances intact, citing both No. 112 and No. 101) and added five independent compensatory holiday rows on `2020-08-17..21` (`Khmer New Year Compensatory Holiday` / `ថ្ងៃ​ឈប់​សម្រាក​សង សម្រាប់​ពិធី​បុណ្យ​ចូល​ឆ្នាំ​ថ្មី ប្រពៃណី​ជាតិ`, unlinked so Moha Sangkran clocks never attach to August dates).
  - Moved the maintainer's approved bilingual paragraph into `holidayNotes.khmer_new_year_leave_2020`. The four cancelled April leave rows and five independent August holidays reference it through `noteId`. For clients, the paragraph supplies the source display on all nine dates. Each April observance keeps its cultural Learn More summary and ordinary Ask AI query. The five August holidays have their own titles and use the note's question about the April postponement and August compensatory leave.
  - **2024:** Added `2024-12-29` Peace Day in Cambodia (`2024_peace_day_cambodia`), and corrected `subdecree-230-ankr-bk-2024`'s signed date from `18 August 2023` to **`07 August 2023`** against the signed scan (`2024-02.jpg`).
  - The catalog contains 290 holiday records, including 286 active records on 281 distinct dates and four cancelled records.
- **2025/2026 Unpinning, UNESCO Consistency & Khmer Text Fixes:**
  - Removed explicit `names` pins on `2025_khmer_new_year_2`, `2026_khmer_new_year_2` (eliminating `វារ:` colon typo and hyphen mismatch), and `2025/2026_king_coronation_day` by adopting the signed decree wording (`របស់ `) directly on `king_coronation_day` without stray zero-width spaces.
  - Standardized all `khmer_new_year_1..3` titles on en-dash (`–`), fixed `ទិវា​ចូល​ឆ្នាំ​សកល` spelling on `new_year_day`, aligned `static_m_13...` spacing, specified UNESCO's Urgent Safeguarding List (`ដែល​ត្រូវការ​ការពារ​ជាបន្ទាន់`) in Chapei Dang Veng & Lkhon Khol Wat Svay Andet Khmer titles, and updated all 12 UNESCO Intangible Cultural Heritage + 2 Tuol Sleng Memory of the World events so every UNESCO entry includes `"UNESCO"` (EN), `"របស់​អង្គការ​យូណេស្កូ"` (KM), and clean spacing before `ត្រូវ​បាន` (including fixing `static_tug_of_war...` and `traditional_khmer_wedding_unesco`).
- **World Day Against Child Labour & July 11 Population Day Split (`142` 1:1 entries):**
  - Updated Child Labour milestone to `2002-06-12` (`originalDate: "2002-06-12"`), dropped `"Happy"`, started the annual observance in `2003` with a plain unnumbered title (avoiding elapsed `24th` vs Cambodia's inclusive `25th` conflict), set `ilo-world-day-against-child-labour-2002` `publishedOn` to `"2002-06-05"`, and distinguished the June 11 Geneva launch from the June 12 first worldwide observance in `knowledge.json`.
  - Split July 11 into **`world_population_day`** (`1990–2025`, per UN 1990 first observance) and **`national_population_day`** (`2026+`, **`ទិវា​ជាតិ​ប្រជាជន និង​ទិវា​ប្រជាជន​ពិភព​លោក`**, removing `1989` and doubled `\u200B\u200B`), split the primary evidence cleanly between `akp-national-population-day-2026` (`2026-05-22` designation dispatch) and `cambodia-national-population-day-2026` (`2026-07-11` MPWT combined title announcement) without an unarchived sub-decree date, and added matching entries in `data/knowledge.json`.
  - Removed the publication date from the UN World Population Day background webpage citation. December 21, 1990 was the adoption date of General Assembly resolution 45/216. [UN Yearbook](https://digitallibrary.un.org/record/422572/files/626080-EN.pdf#page=552)
  - Updated `khmer_new_year_2` and `khmer_new_year_3` Learn More summaries to describe middle and final festival days across both 3-day and 4-day celebrations, and surfaced cancelled-holiday audit notes even when filtered to a single status in `CalendarWorkspace`.
- **Apostrophe Standardization (`'` / ASCII U+0027) & Manager Fixes:**
  - Replaced all curly single quotes (`’` / `U+2019`) with ASCII straight apostrophes (`'`) across `data/workspace.json` (`sources`, `overrides`), all `16` affected UNESCO summaries in `data/knowledge.json`, `src/generate-year.ts`, and `tools/seed-arrivals.ts`.
  - Enforced LF (`eol=lf`) in `.gitattributes` across `data/**/*.json` so checked-out exports match `buildExport()` byte-for-byte on Windows.
  - Partial imports and year confirmation preserve annual citations and apply amendment sources to the affected rows. Editors can approve a single holiday in a generated year or legacy v3 catalog. Adding or editing a reference during year confirmation preserves the selected coverage.
  - Preview and year generation apply date overrides consistently. A linked template whose occurrences are all cancelled generates an empty holiday list. The Sangkran clock and its supporting references appear on the arrival date, including when an override supplies several occurrences.
  - The Events filter and Edit event action open definitions linked to official holiday rows. Unlinking a holiday preserves its displayed title in both languages and expands any anniversary for the selected year.
  - Browser restore preserves the catalog schema, workspace revision and export history for Schema v2–v4 backups. Restoring a `0.5.2` backup reproduces its original manifest and exact catalog bytes. Full-catalog import converts recognized numbered Khmer decree references to `referenceKm`.
  - Validation requires arrival clocks to be strings and shared holiday notes to name existing dictionary entries.

---

## 0.6.0 — Schema v4 checkpoint verified 2026-12-03

### Schema v4 & Knowledge v2

- **Schema v4 normalization & size reduction (`231,415 B` → `125,399 B`, `−45.8%`)**
  - Removed redundant inner `event.rule.id` and stripped default rule parameters (`offset`, `duration`, `fromYear`, `throughYear`, `khmer_lunar` `monthPolicy: "exact"`) while keeping explicit `chinese_festival` profiles (`"cn-reference-utc8"`).
  - Retired `eventCalendars` and `Event.description` from Schema v4 workspaces and exports, with an explicit refusal boundary when legacy v1–v3 catalogs carry non-empty `eventCalendars` or non-blank descriptions.
  - Added sparse `Holiday` inheritance (`names`, `status`, `sourceIds`), explicit title pinning in `HolidayForm`, and deduplicated the 36 Pchum Ben audit notes into `holidayNotes.pchum` (`noteId: "pchum"`).
  - Converted 279 matching/anniversary holiday name pairs to inherit from `events[]`, leaving only the 4 variant 2025/2026 wording rows pinned until `0.6.1`.
  - Moved the 12 Khmer sub-decree citations from `Source.notes` into dedicated `Source.referenceKm`, omitted derived arrival clock fields (`minuteOfDay`, `second`, `precision`) and default `+07:00` offset for `Asia/Phnom_Penh`, and rejected blank optional text fields.
  - Upgraded `data/knowledge.json` to **`formatVersion: 2`** (`name_km`/`name_en` removed across all 141 entries).
- Exported **Data v0.6.0** from **Workspace Revision 31** as `data/exports/khmer-calendar-data-0.6.0.json` with zero runtime output change from `0.5.2`.

---

## 0.5.2 — 2026-12-03

### Catalog & Knowledge

- **Expanded UNESCO heritage & membership records (24 events, 12 new sources)**
  - Added 12 primary UNESCO, MOWCAP, and member-state references covering Royal Ballet of Cambodia (`00060`), Sbek Thom (`00108`), Tugging rituals and games (`01080`), Lkhon Khol Wat Svay Andet (`01374`), Krama (`02115`), Angkor (`668`), Temple of Preah Vihear (`1224`), Sambor Prei Kuk (`1532`), Koh Ker (`1667`), Cambodian Memorial Sites (`1748`), Tuol Sleng Genocide Museum Archives (Memory of the World), and Cambodia's 1951 UNESCO membership.
  - Linked each source to both its recurring observance/national history entry and its fixed milestone entry in `data/workspace.json`.
  - Updated bilingual Khmer and English “Learn More” summaries in `data/knowledge.json` across all 24 entries with verified dates, file/property IDs, decision numbers, World Heritage criteria, and official Cambodian MCFA/UNESCO Khmer terminology.
- Exported **Data v0.5.2** from **Workspace Revision 29** as `data/exports/khmer-calendar-data-0.5.2.json`.

### Verification

- Verified `data/workspace.json`, `data/knowledge.json`, and the `0.5.2` export bundle with `npm test`, `npm run build`, and browser/Pages checks.

---

## 0.5.1 — 2026-12-03

### Engine & Dependencies

- Refreshed `package-lock.json`, including Rollup 4.63.5 → 4.69.3.

### Catalog & Knowledge

- **Traditional Khmer wedding**
  - Added the UNESCO inscription milestone on 2 December 2026 and the annual observance beginning on 2 December 2027.
  - Added Khmer and English “Learn More” entries for both events.
- **Royal Ballet and Sbek Thom**
  - Corrected the calendar titles for the 2003 and 2005 UNESCO proclamations. Both traditions entered the Representative List on 4 November 2008.
- **Chapei Dang Veng and Kun Lbokator**
  - Documented UNESCO's 29 November 2016 Chapei announcement and the Cambodian ministry's 30 November date, which the calendar uses for the anniversary.
  - Updated the Kun Lbokator entries with UNESCO's account tracing the martial art to the first century.
- Exported **Data v0.5.1** from **Workspace Revision 28** as `data/exports/khmer-calendar-data-0.5.1.json`.

### Verification

- Verified that all 141 catalog events have matching bilingual knowledge entries and that the December 2 preview shows both the wedding and tugging observances in 2026 and 2027.

---

## 0.5.0 — 2026-09-26

### Engine & Dependencies
- **Adopt `khmer-calendar-engine` v0.6.0**:
  - Adds Western natal astrology ("Big 3" + Angles: Sun, Moon, Ascendant, Midheaven) continuous-time celestial coordinates via standalone `WesternZodiacCalculator` (1800–2200).
  - Implementation based on Jean Meeus algorithms (*Astronomical Algorithms*, 2nd ed.) and Espenak & Meeus piecewise Delta-T polynomials.
  - High-precision Ascendant computation with singularity detection (`CALCULATED`, `POLAR_NON_RISING`, `COINCIDENT_PLANES`, `DEGENERATE_POLE`).
  - Bilingual zodiac signs (`WesternZodiacSign`: Aries/មេស .. Pisces/មីន) with symbols, elements, and modalities.
  - Ergonomic options-object and positional wrappers: `calculateHoroscope` and `calculateHoroscopeUtc`.
- Package pinned to engine release `v0.6.0` commit [`2a416d6`](https://github.com/RSG-KH/khmer-calendar-engine/commit/2a416d63167465a5cfdbc1c1292e0caf566441f4) with verified SHA-256 (`137cc96f...`).

### Catalog & Knowledge
- Bump catalog and manager to **Data v0.5.0** / **Workspace Revision 27**.
- Canonical catalog export: generated `data/exports/khmer-calendar-data-0.5.0.json` stamped with `engineVersion: "0.6.0"`.
- Synchronized `data/knowledge.json` and documentation to Data v0.5.0.

### Verification
- Added `tests/western-horoscope.test.ts` verifying Big 3 + Angles calculation, bilingual sign names, and UTC synchronization against engine 0.6.0.
- Hardened server test against ephemeral port collision with fetch-restricted ports on Windows.

---

## 0.4.5 — 2026-09-25

### Engine & Dependencies
- **Adopt `khmer-calendar-engine` v0.5.1**:
  - Expose traditional Moha Sangkran arrival estimate (`arrivalEstimate` on 24-minute lattice).
  - Add Chinese Ganzhi (sexagenary) day and hour pillars over proleptic Gregorian 1..9999.
  - Astrological solar calendar, sectional solar terms, and Four Pillars (BaZi) with 23:00 Zi-hour boundary synchronization.
  - Isolated festival registry and hardened validation.
- Add `.npmrc` (`allow-remote=all`) and update `tools/update-engine.mjs` to ensure seamless release tarball installation under npm 12+.

### Catalog & Knowledge
- **Event Knowledge Companion**:
  - Added `data/knowledge.json` carrying 139 researched bilingual entries (Khmer and English), exactly matching each event in the catalog.
  - Added `tests/knowledge.test.ts` to enforce 1-to-1 lockstep between catalog events and knowledge entries.
- Canonical catalog export: generated `data/exports/khmer-calendar-data-0.4.5.json`.

### Documentation
- Extracted version history out of `README.md` into this dedicated `CHANGELOG.md`.

---

## 0.4.4 — 2026-09-22

### Catalog & Rules
- **Traditional Pchum Ben structure, per-day titles and calculated Post day**:
  - The Kan Ben series runs 1–15 រោច: Ben 14 (១៤ រោច) is its own day, `pchum_ben_festival` is the single 15 រោច climax, and Post Pchum Ben Festival (ក្រោយពិធីបុណ្យភ្ជុំបិណ្ឌ, `khmer_lunar` day 15, offset +1) is calculated so sub-decree-less years (1800–2015, 2028–2200) list the travel-bonus day.
  - The three government leave days carry deliberate per-day titles: Ben 14, Pchum Ben Festival, and Post Pchum Ben Festival, each noting that the official Anukret lists all three as ពិធីបុណ្យភ្ជុំបិណ្ឌ.
  - Total catalog events: 139.

---

## 0.4.3 — 2026-09-21

### Catalog & Rules
- **Traditional Pchum Ben structure**:
  - The Kan Ben series now runs 1–15 រោច as printed: Ben 14 (១៤ រោច) is its own day, `pchum_ben_festival` is the single 15 រោច climax (previously a 3-day block from 14 រោច), and each official calendar links its first Pchum holiday day to `ben_14`.
  - The government's three-day leave remains in the holiday layer. 138 events.

---

## 0.4.2 — 2026-09-21

### Holiday Calendars
- **Holiday English anniversary counts**:
  - The 68 official holiday entries (2016–2027) linked to `anniversaryBase` events now carry ` · {anniversary}` in English too, aligned with their Khmer side (58 placeholder entries + 10 baked 2025–2026 counts).
  - The preview substitutes holiday placeholders via the linked event's base, so no raw `{anniversary}` tokens appear in any preview row.

---

## 0.4.1 — 2026-09-21

### Catalog Events
- **English anniversary counts**:
  - All 34 `anniversaryBase` events now carry the `{anniversary}` placeholder in both names (e.g. `Victory Over Genocide Day · {anniversary}` / `ទិវាជ័យជម្នះលើរបបប្រល័យពូជសាសន៍ ខួបលើកទី{anniversary}`).
  - Consumers substitute `year - anniversaryBase` themselves: Khmer renders Khmer numerals (ខួបលើកទី៤៧), English renders an ordinal (` · 47th`) — the manager preview matches this.

---

## 0.4.0 — 2026-09-19

### Schema & Data
- **Moha Sangkran arrival-time evidence (Schema v3)**:
  - Added the `newYearArrivals` evidence section seeded from the arrival-time research package: 22 arrival sources (`arrival-s02`…`arrival-s29`) and 19 per-year evidenced records (1997, 2009, 2010–2026 unbroken) anchored by National Television of Cambodia (TVK) broadcasts, AKP government releases, and contemporary sources.
  - Resolves historical disputes (2020 at 13 Apr 20:48; 2024 at 13 Apr 22:17:24) and corrects 2015 to 14:01 per primary announcements.
  - Validation rejects evidenced arrivals whose date disagrees with the engine's validated festival start.
- **Streamlined catalog**:
  - Extracted 349 unlinked legacy occurrences into 24 first-class date-backed events (9 Chinese traditional festivals across 31 years and 15 UNESCO/historical milestones), allowing `eventCalendars` to be retired (`[]`).
  - Drops uncompressed export payload by 90% down to ~108 KB (~15 KB gzipped).
- **Historical commemorations**:
  - Removed legacy 2000 cutoff; anniversary rules start at `anniversaryBase + 1`.
  - Researched 23 observances with primary-source citations for true first-observance start years.

---

## 0.3.3 — 2026-09-18

### Holiday Calendars
- Added document symbols and signatories in English and Khmer for all 12 confirmed Royal Government Sub-Decrees (2016–2027).

---

## 0.3.2 — 2026-09-18

### Holiday Calendars
- Added official public holidays for 2016–2019 from Royal Government Sub-Decrees, establishing 12 consecutive years (2016–2027) of verified government public holidays.

---

## 0.3.1 — 2026-09-18

### Commemorations & Observances
- Extended historical commemorations before the legacy 2000 cutoff.
- Applied event-origin research for 20+ observances with verified first-observance years.

---

## 0.3.0 — 2026-09-18

### Engine & Recurrence
- Adopted `khmer-calendar-engine` v0.2.0.
- Migrated Chinese traditional festivals to dynamic lunisolar recurrence rules (`cn-reference-utc8`).

---

## 0.2.0 — 2026-09-17

### Migration & Schema v2
- Introduced Schema v2 with year-level recorded-event calendars (`eventCalendars`).
- Converted 3,246 legacy Android occurrences across 2000–2030, adopting 100 recurrence definitions.
- Added King Sihamoni birthday overrides (2005–2019) and confirmed 2025–2026 public holidays.

---

## 0.1.0 — 2026-09-16

### Initial Release
- Developer web app for maintaining events, historical facts, translations, source-backed corrections, and government yearly holiday calendars.
- Supports both local Node.js server and static GitHub Pages browser deployment with IndexedDB storage.
