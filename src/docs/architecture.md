# A-ERP — System Architecture

## Overview

A-ERP is a **single-page, upload-driven Academic ERP** system built for Alliance University. It runs entirely in the browser (no backend required for core scheduling) and optionally persists data to MongoDB Atlas via a Node.js REST API.

---

## Folder Structure

```
A-ERP /
├── src/
│   ├── index.html          # Complete SPA — all dashboards in one file
│   ├── styles.css          # All styling — sidebar, timetable, upload cards
│   ├── app.js              # Application logic + hybrid optimizer (GA+PSO+SA)
│   ├── data.js             # Dataset store + CSV parsers + column mappers
│   └── docs/
│       ├── architecture.md # This file
│       ├── api.md          # Backend REST API reference
│       └── optimizer.md    # Optimizer algorithm documentation
├── server/
│   ├── index.js            # Express REST API server
│   ├── db.js               # MongoDB Atlas connection module
│   ├── package.json        # Node.js dependencies
│   ├── .env                # Environment config (never commit)
│   └── .env.example        # Safe template
├── README.md               # Project overview and quick-start
├── requirements.txt        # Python equivalent / dependency list
└── setup_instructions.md   # Step-by-step setup guide
```

---

## Component Responsibilities

### `index.html`
- Defines three completely separate dashboards: **Student**, **Faculty**, **Admin**
- All dashboards rendered from a single HTML file — no page reloads
- Sidebar navigation, login modal, upload cards, timetable viewer, analytics panels
- Includes no `<script src>` for frameworks — pure HTML

### `styles.css`
- CSS custom properties (variables) for the entire color system
- Sidebar layout (`280px` fixed left, `calc(100% - 280px)` main content)
- Timetable cell styles: `.slot.theory`, `.slot.lab`, `.s-course`, `.s-info`, `.s-room`
- Upload card drag-and-drop zone, dataset preview tables
- Calendar grid, faculty workload bars, analytics cards

### `app.js`
Divided into logical sections:
1. **Constants** — `DAYS`, `SLOTS`, `LAB_PAIRS`, `LOAD_LIMITS`
2. **Auth** — `openLogin()`, `doLogin()`, `loginSuccess()`, `logout()`
3. **Tab switching** — `switchTab(dash, tab, el)`
4. **Optimizer** — `buildGroups()`, `buildSessions()`, `tryPlace()`, `scheduleGroup()`, `psoRefine()`, `saRefine()`, `runGeneration()`
5. **Renderers** — `renderTTTable()`, `renderFacOverview()`, `renderRooms()`, `renderInsights()`, `renderAdmCal()`
6. **Dashboard inits** — `initAdmin()`, `initFaculty()`, `initStudent()`
7. **Upload handler** — `processDSCard()`, `renderDatasetPreview()`
8. **Calendar** — `renderCal()`, `moveCal()`, `gotoToday()`
9. **Atlas persistence** — `saveTimetableToAtlas()`

### `data.js`
- `ERP_DATA` — live in-memory store (courses, faculty, rooms, holidays)
- `DS_STATUS` — upload status flags
- `DS_RAW` — raw parsed rows for preview tables
- `parseCSV()` — smart CSV parser: handles BOM, CRLF, quoted fields, metadata-row skipping
- `mapCourses()`, `mapFaculty()`, `mapRooms()`, `mapHolidays()` — exact column mappers for Alliance University datasets
- `convertDate()` — normalises DD-MM-YYYY to YYYY-MM-DD
- `loadDataset()` — replace-on-upload (never merges)

### `server/index.js`
- Express REST API: 6 endpoints for timetable CRUD + CSV export
- Protected write/delete endpoints via `x-api-secret` header

### `server/db.js`
- Singleton MongoDB Atlas client
- Lazy connect on first request
- Graceful shutdown on SIGINT/SIGTERM

---

## Data Flow

```
Admin uploads CSV
      │
      ▼
parseCSV() strips BOM, skips metadata rows, splits quoted fields
      │
      ▼
mapCourses() / mapFaculty() / mapRooms() / mapHolidays()
Maps exact column names from Alliance University datasets
      │
      ▼
loadDataset() stores into ERP_DATA (replaces, never merges)
      │
      ▼
runGeneration() — browser-side optimizer
  Phase 1: GA (4 parallel seeds per section, best chromosome kept)
  Phase 2: PSO (pair-swap refinement every 20 sections)
  Phase 3: SA  (Boltzmann cooling for final 60% of sections)
      │
      ▼
TT{} object — indexed by "dept|sem|sec"
Each entry: { grid: {"Day|slot": entry}, dept, sem, sec }
Each entry: { c, type, facId, coFacId, room, day, slot, slotLabel }
      │
      ┌──────────────────────────────┐
      │                              │
      ▼                              ▼
renderTTTable()              saveTimetableToAtlas()
Admin / Faculty / Student    POST /api/timetables/save
dashboards                   → MongoDB Atlas
```

---

## Authentication Model

| Role | Credential Source | Password |
|---|---|---|
| Admin | Hardcoded (2 accounts) | admin123 / dean123 |
| Faculty | Uploaded Faculty CSV (email column) | faculty123 |
| Student | Auto-generated from Course CSV (dept/sem/sec combos) | student123 |

Faculty login requires the Faculty CSV to be uploaded first.
Student credentials are auto-generated after the Course CSV upload.

---

## Optimizer Architecture

See `docs/optimizer.md` for full algorithm documentation.

**Key global state:**
- `FBSY` — faculty busy map: `"facId|day|slot" → true`
- `RBSY` — room busy map: `"roomId|day|slot" → true`
- `FLOAD` — faculty weekly session count: `"facId" → count`
- `FMAP` — faculty lookup: `"facId" → faculty object`
- `THEORY_ROOMS` / `LAB_ROOMS` — pre-filtered room pools

All three maps are shared across all section groups, guaranteeing cross-section conflict-freedom.

---

## Constraint Hierarchy

| Priority | Constraint | Enforced By |
|---|---|---|
| 1 (Hard) | No faculty double-booking | `FBSY` map check in `tryPlace()` |
| 1 (Hard) | No room double-booking | `RBSY` map check in `tryPlace()` |
| 1 (Hard) | Labs = 2 consecutive slots | `LAB_PAIRS` list, both slots placed atomically |
| 2 (Hard) | Faculty weekly load cap by designation | `FLOAD` vs `getLimit(designation)` |
| 3 (Soft) | Morning-bias (earlier slots preferred) | `fitness()` score, +2 per slot < index 4 |
| 3 (Soft) | Compactness (consecutive slots) | `fitness()` score, +5 per adjacent pair |
| 3 (Soft) | Fewer gaps | `fitness()` score, −3 per gap unit |
