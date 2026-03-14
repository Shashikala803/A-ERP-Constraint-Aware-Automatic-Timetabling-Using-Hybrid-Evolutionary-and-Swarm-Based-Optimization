# A-ERP — Academic Enterprise Resource Planning

**Constraint-Aware Automatic Timetabling**
**Hybrid GA + PSO + Simulated Annealing Optimizer**

---

## What Is This?

A-ERP is a **fully browser-based Academic ERP system** that generates conflict-free weekly timetables for all departments, semesters, and sections from uploaded CSV datasets. No framework, no build tools, no installation required for the frontend — open `src/index.html` in any browser.

A lightweight **Node.js + MongoDB Atlas backend** is included for optional timetable persistence.

---

## Features

| Feature | Description |
|---|---|
| Upload-only data model | Upload CSVs to load data; each upload fully replaces the previous dataset for that category |
| Hybrid AI optimizer | GA + PSO + Simulated Annealing runs entirely in the browser |
| 100% conflict-free | No faculty double-booking, no room clashes, labs always in 2-hour consecutive blocks |
| Three role dashboards | Separate Student, Faculty, and Admin portals from one HTML file |
| Timetable viewer | Shows subject name, faculty name, room number, and Theory/Lab badge per slot |
| Faculty workload | Live workload table with load bar per faculty member by designation cap |
| Room utilization | Sessions used vs. remaining per room with utilization percentage |
| Academic calendar | Monthly calendar view with holidays from uploaded dataset |
| CSV export | One-click export of all generated timetables as CSV |
| MongoDB Atlas | Optional backend saves each generation to Atlas for history and retrieval |

---

## Project Structure

```
A-ERP v3/
├── src/
│   ├── index.html          # Single-page application — all dashboards
│   ├── styles.css          # Complete stylesheet
│   ├── app.js              # Application logic + hybrid optimizer
│   ├── data.js             # Dataset store + CSV parsers
│   └── docs/
│       ├── architecture.md # System architecture reference
│       ├── api.md          # REST API documentation
│       └── optimizer.md    # Optimizer algorithm documentation
├── server/
│   ├── index.js            # Express API server
│   ├── db.js               # MongoDB Atlas connection
│   ├── package.json
│   ├── .env                # Your credentials (never commit)
│   └── .env.example        # Safe template
├── README.md               # This file
├── requirements.txt        # Dependency reference
└── setup_instructions.md   # Full setup guide
```

---

## Quick Start (Frontend Only)

No installation needed. Open directly in your browser:

```bash
# Option 1 — Open directly
open src/index.html

# Option 2 — Python static server (recommended to avoid CORS issues)
cd src
python3 -m http.server 5500
# then open http://localhost:5500

# Option 3 — VS Code Live Server extension
# Right-click src/index.html → Open with Live Server
```

---

## Demo Credentials

| Role | Username | Password |
|---|---|---|
| Admin | admin@alliance.edu.in | admin123 |
| Admin | dean@alliance.edu.in | dean123 |
| Faculty | *(any email from uploaded Faculty CSV)* | faculty123 |
| Student | *(auto-generated after Course CSV upload)* | student123 |

Example student username: `stu.cse2a@student.edu.in`

---

## CSV Datasets

The system expects exactly these files. Upload them via **Admin → Upload Dataset**.

| Dataset | File | Required |
|---|---|---|
| Courses | `Even_Sem_Course_Allotment.csv` | Yes |
| Faculty | `Faculty_Dataset.csv` | Yes |
| Rooms | `room_inventory.csv` | Yes |
| Holidays | `holidays_2026.csv` | Optional |

### Column Reference

**Courses CSV**
```
School, Department, Program, Semester, Section,
Course Code, Course Name, Course Short Name, Course Type, Lab [Y/N],
Faculty ID, Co-Faculty ID
```

**Faculty CSV** *(real header is on row 3 — rows 1-2 are metadata)*
```
Faculty ID, Faculty Name, Designation, School, Department, Timings, Mail
```

**Rooms CSV**
```
Room_Number, Room_Type, Capacity
Room_Type values: Lecture Room | Laboratory | Seminar Hall | Auditorium
```

**Holidays CSV**
```
Date (DD-MM-YYYY), Day, Holiday
```

---

## How to Generate a Timetable

1. Login as **Administrator** (`admin@alliance.edu.in` / `admin123`)
2. Go to **Upload Dataset** in the sidebar
3. Upload all four CSV files (drag-and-drop or click to browse)
4. Go to **Generate** — the readiness panel shows upload status
5. Click **Run Hybrid Optimization**
6. Wait 10–30 seconds depending on number of sections
7. View results in **View Timetables**, **Faculty Workload**, **Room Utilization**

---

## Backend (Optional — MongoDB Atlas Persistence)

See `setup_instructions.md` for full instructions.

```bash
cd server
cp .env.example .env       # fill in your MongoDB Atlas URI
npm install
npm start
```

After setup, every timetable generation is automatically saved to Atlas.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (ES2022) |
| Optimizer | Custom GA + PSO + SA — zero dependencies |
| Backend | Node.js 18+, Express 4 |
| Database | MongoDB Atlas (M0 free tier compatible) |
| Deployment | Any static file server (frontend) + Node.js process (backend) |

---

## Documentation

- [`src/docs/architecture.md`](src/docs/architecture.md) — Full system architecture
- [`src/docs/api.md`](src/docs/api.md) — REST API endpoint reference
- [`src/docs/optimizer.md`](src/docs/optimizer.md) — Optimizer algorithm deep-dive
- [`setup_instructions.md`](setup_instructions.md) — Step-by-step setup guide

---

## License

Academic project — Alliance University, Even Semester 2026.
