# A-ERP — Setup Instructions

## Prerequisites

| Tool | Version | Required For | Download |
|---|---|---|---|
| Any modern browser | Chrome 90+ / Firefox 88+ / Edge 90+ | Frontend | — |
| Python 3 | Any version | Static file server (optional) | https://python.org |
| Node.js | v18 or later | Backend API server | https://nodejs.org |
| npm | Bundled with Node.js | Backend dependency install | — |
| MongoDB Atlas account | Free | Database (optional) | https://cloud.mongodb.com |

---

## Part 1 — Frontend Only (No Installation)

This is all you need to generate and view timetables. The backend is only needed if you want to save timetables to the cloud.

### Step 1 — Open the Application

**Option A — Direct file open (simplest)**
```
Double-click src/index.html
```
Open it in Chrome, Firefox, or Edge. Works immediately with no setup.

**Option B — Python static server (recommended)**
```bash
cd src
python3 -m http.server 5500
```
Then open: http://localhost:5500

**Option C — VS Code Live Server**
1. Install the "Live Server" extension in VS Code
2. Right-click `src/index.html` in the file explorer
3. Click "Open with Live Server"

---

### Step 2 — Login as Administrator

On the login page, click the **Administrator** card.

- Email: `admin@alliance.edu.in`
- Password: `admin123`

Or use the second admin account:
- Email: `dean@alliance.edu.in`
- Password: `dean123`

---

### Step 3 — Upload Datasets

Go to **Upload Dataset** in the left sidebar. Upload the four CSV files in this order:

| Card | File to Upload |
|---|---|
| Courses | `Even_Sem_Course_Allotment__2_.csv` |
| Faculty | `Faculty_Dataset__1___1_.csv` |
| Rooms | `room_inventory.csv` |
| Holidays (optional) | `holidays_2026.csv` |

After each upload, a preview table appears showing the parsed data. Verify the record count shown matches expectations:
- Courses: 795 records
- Faculty: 187 records
- Rooms: 150 records
- Holidays: 21 records

> **Important:** Each upload replaces any previously uploaded data for that category. You can re-upload at any time.

---

### Step 4 — Generate Timetables

1. Go to **Generate** in the sidebar
2. The readiness panel shows green checkmarks for all uploaded datasets
3. Click **Run Hybrid Optimization — Generate N Section Timetables**
4. A progress bar shows which section is being scheduled and which phase is active:
   - Phase 1: Genetic Algorithm — initial population
   - Phase 2: PSO — swarm diversity injection
   - Phase 3: Simulated Annealing — final convergence
5. Generation completes in 10–30 seconds for the full Alliance University dataset

---

### Step 5 — View Results

After generation:

**Admin → View Timetables**
- Select Department → Semester → Section → Click View
- Each cell shows: Subject (short + full name), Faculty Name, Room Number, Theory/Lab badge

**Admin → Faculty Workload**
- Filter by department
- Shows: Faculty ID, Name, Designation, Department, Email, Max/Week, Assigned sessions, Load bar

**Admin → Room Utilization**
- Filter by room type
- Shows: Room number, type, capacity, sessions used, remaining slots, utilization %

**Admin → Export CSV**
- Click Export CSV in the Generate page after generation
- Downloads `alliance_timetables_2026.csv` with all section timetables

---

### Step 6 — Faculty Login

1. Logout from admin
2. Click **Faculty** on the login page
3. Email: any `Mail` value from the Faculty CSV (e.g. `plakshmi101@alliance.edu.in`)
4. Password: `faculty123`

Faculty see their own weekly schedule with all sessions from the generated timetable.

---

### Step 7 — Student Login

Student credentials are auto-generated from the Course CSV. After uploading the course dataset:

1. Click **Show Demo Credentials** in the login modal
2. Use any of the listed student email addresses
3. Password: `student123`

Example: `stu.aeronautics2a@student.edu.in` / `student123`

---

## Part 2 — Backend Setup (MongoDB Atlas Persistence)

This section is optional. Skip it if you don't need cloud timetable storage.

---

### Step 1 — Create MongoDB Atlas Account

1. Go to https://cloud.mongodb.com
2. Sign up for a free account (no credit card required)
3. Create a new project (e.g. "AERP")

---

### Step 2 — Create a Free Cluster

1. Click **Build a Database**
2. Choose **M0 Free Tier** (512 MB, always free)
3. Select any cloud provider and region
4. Name the cluster (e.g. "aerp-cluster")
5. Click **Create Cluster** — takes 1–3 minutes

---

### Step 3 — Create a Database User

1. In the left sidebar, go to **Database Access**
2. Click **Add New Database User**
3. Authentication method: **Password**
4. Username: `aerp_user` (or any name)
5. Password: Generate a strong password — **copy it now**
6. Database user privileges: **Read and Write to any database**
7. Click **Add User**

---

### Step 4 — Allow Your IP Address

1. In the left sidebar, go to **Network Access**
2. Click **Add IP Address**
3. For development: click **Allow Access from Anywhere** (`0.0.0.0/0`)
4. For production: enter your specific server IP
5. Click **Confirm**

---

### Step 5 — Get the Connection String

1. Go back to **Database** in the sidebar
2. Click **Connect** on your cluster
3. Click **Drivers**
4. Select driver: **Node.js**, version: **5.5 or later**
5. Copy the connection string — it looks like:
   ```
   mongodb+srv://aerp_user:<password>@cluster0.xxxxx.mongodb.net/
   ```

---

### Step 6 — Configure Environment Variables

```bash
cd server
cp .env.example .env
```

Open `server/.env` in a text editor and fill in your values:

```env
# Replace <password> with your actual Atlas password
MONGODB_URI=mongodb+srv://aerp_user:YOUR_PASSWORD_HERE@cluster0.xxxxx.mongodb.net/aerp_db?retryWrites=true&w=majority

# Database name (will be created automatically on first save)
DB_NAME=aerp_db

# Collection names
COLLECTION_TIMETABLES=timetables

# Port for the API server
PORT=3001

# Environment
NODE_ENV=development

# Frontend origin (must match where you serve src/index.html)
ALLOWED_ORIGIN=http://localhost:5500

# Secret for protected endpoints (set to any random string)
API_SECRET=change_this_to_a_random_secret
```

> **Security:** Never commit `server/.env` to git. It is already listed in `server/.gitignore`.

---

### Step 7 — Install Node.js Dependencies

```bash
cd server
npm install
```

This installs: `express`, `mongodb`, `dotenv`, `cors`, and `nodemon`.

---

### Step 8 — Start the API Server

```bash
# Production mode
npm start

# Development mode (auto-reloads on file changes)
npm run dev
```

Expected output:
```
[DB] Connected to MongoDB Atlas — database: "aerp_db"
[Server] A-ERP v3 API running on http://localhost:3001
[Server] Health: http://localhost:3001/api/health
[Server] ENV: development
```

---

### Step 9 — Verify the Connection

Open in your browser: http://localhost:3001/api/health

Expected response:
```json
{
  "status": "ok",
  "database": "aerp_db",
  "atlas": "connected",
  "time": "2026-03-14T10:00:00.000Z"
}
```

---

### Step 10 — Connect Frontend to Backend

In `src/app.js`, find this line near the top of the `saveTimetableToAtlas` function:

```javascript
const API_SECRET = ''; // set this to match server/.env API_SECRET if you use one
```

Update it to match the `API_SECRET` value you set in `server/.env`:

```javascript
const API_SECRET = 'change_this_to_a_random_secret';
```

Now every time a timetable is generated, it is automatically saved to MongoDB Atlas. A confirmation message appears below the Export CSV button.

---

## Troubleshooting

| Problem | Solution |
|---|---|
| Faculty CSV shows 0 records | The Faculty CSV has 2 metadata rows before the real header on row 3. The parser handles this automatically — check the file is the correct `Faculty_Dataset` file |
| Holiday dates not showing on calendar | Dates must be `DD-MM-YYYY` format — the parser converts them automatically |
| "Timetable not generated yet" in student view | Admin must run the optimizer first before students can see their timetable |
| Backend fails to start | Check `server/.env` — ensure `MONGODB_URI` has no `<placeholder>` text remaining |
| CORS error in browser console | Ensure `ALLOWED_ORIGIN` in `server/.env` matches exactly where the frontend is served |
| "No data rows found" error on upload | Verify the CSV file is not corrupted and contains at least one data row below the header |
| Generation takes very long (> 2 min) | Normal for 70+ sections on slow hardware. Do not close the browser tab during generation |

---

## File Location Reference

```
src/index.html        → Open this in your browser (frontend entry point)
src/app.js            → Edit API_SECRET here after backend setup
server/.env           → Edit this with your MongoDB Atlas credentials
server/.env.example   → Template — copy to .env and fill in values
```
