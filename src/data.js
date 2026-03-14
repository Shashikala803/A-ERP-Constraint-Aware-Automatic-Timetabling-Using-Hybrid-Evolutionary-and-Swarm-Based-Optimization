// ════════════════════════════════════════════════════════════════════
//  A-ERP — Dataset Store
//  ERP_DATA starts EMPTY. All data comes from admin CSV uploads.
//  No hardcoded demo data. User must upload all datasets.
// ════════════════════════════════════════════════════════════════════

const ERP_DATA = {
  courses: [],
  faculty: [],
  rooms: [],
  holidays: []
};

const DS_STATUS = {
  courses: false,
  faculty: false,
  rooms: false,
  holidays: false
};

// Raw rows saved for preview display
const DS_RAW = {
  courses: [],
  faculty: [],
  rooms: [],
  holidays: []
};

// ── CSV Parser ────────────────────────────────────────────────────────
// Handles quoted fields, CRLF, BOM, and skips metadata rows
function parseCSV(text) {
  text = text.replace(/^\uFEFF/, ''); // strip BOM
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  // Auto-detect the real header line (skip title/subtitle/metadata rows)
  // The header line has several commas and does NOT start with whitespace
  let headerIdx = -1;
  for (let i = 0; i < Math.min(lines.length, 8); i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const cols = splitCSVLine(trimmed);
    // Real header: 3+ columns, first cell doesn't look like a sentence
    if (cols.length >= 3 && !trimmed.startsWith(' ') && !trimmed.startsWith('\t') &&
      !/total/i.test(cols[0]) && !/alliance/i.test(cols[0])) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) headerIdx = 0;

  const headers = splitCSVLine(lines[headerIdx]).map(h => h.trim());

  const rows = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    // Skip department-separator rows that begin with whitespace or special chars
    if (/^[\s\t◆■●▪►]/.test(line)) continue;
    if (!line.includes(',')) continue;

    const cols = splitCSVLine(line);
    const firstCell = (cols[0] || '').trim();
    // Skip rows whose first cell is a section header (contains non-alphanumeric decorators)
    if (!firstCell || /^[◆■●▪►\s]/.test(firstCell)) continue;

    const row = {};
    headers.forEach((h, idx) => {
      row[h] = (cols[idx] || '').trim();
    });
    if (Object.values(row).some(v => v !== '')) rows.push(row);
  }
  return rows;
}

function splitCSVLine(line) {
  const cols = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQ = !inQ;
    } else if (ch === ',' && !inQ) {
      cols.push(cur.replace(/^"|"$/g, '').trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.replace(/^"|"$/g, '').trim());
  return cols;
}

// ── Column Mappers ────────────────────────────────────────────────────

// Even_Sem_Course_Allotment CSV columns:
// School | Department | Program | Semester | Section |
// Course Code | Course Name | Course Short Name | Course Type | Lab [Y/N] |
// Faculty ID | Co-Faculty ID
function mapCourses(rows) {
  return rows
    .filter(r => (r['Course Code'] || '').trim() !== '')
    .map((r, idx) => {
      const id = r['Course Code'] || `C${idx + 1}`;
      const name = r['Course Name'] || id;
      const short = r['Course Short Name'] ||
        name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 6);
      const dept = r['Department'] || 'General';
      const semRaw = r['Semester'] || '2';
      const sem = parseFloat(semRaw) || 2;
      const sec = r['Section'] || 'A';
      const facId = (r['Faculty ID'] || '').trim();
      const coFacId = (r['Co-Faculty ID'] || '').trim();
      const labRaw = r['Lab [Y/N]'] || 'N';
      const isLab = ['y', 'yes', 'true', '1'].includes(labRaw.toLowerCase().trim());
      const type = r['Course Type'] || 'Core';
      const school = r['School'] || '';
      const program = r['Program'] || '';
      const credits = isLab ? 2 : 3;
      return { id, name, short, dept, sem, sec, facId, coFacId, isLab, type, credits, school, program };
    });
}

// Faculty_Dataset CSV columns (rows 1-2 are metadata, row 3 is header):
// Faculty ID | Faculty Name | Designation | School | Department | Timings | Mail
// Department-separator rows like "  ◆  AERONAUTICS ..." are skipped by parseCSV
function mapFaculty(rows) {
  return rows
    .filter(r => {
      const id = (r['Faculty ID'] || '').trim();
      return id !== '' && id !== 'Faculty ID' && !id.includes('◆');
    })
    .map((r, idx) => {
      const id = (r['Faculty ID'] || `F${idx + 1}`).trim();
      const name = (r['Faculty Name'] || id).trim();
      const dept = (r['Department'] || 'General').trim();
      const desig = (r['Designation'] || 'Assistant Professor').trim();
      const email = (r['Mail'] || `${id.toLowerCase().replace(/[^a-z0-9]/g, '')}@alliance.edu.in`).trim();
      const timings = (r['Timings'] || '').trim();
      const shift = deriveShift(timings);
      return { id, name, department: dept, designation: desig, email, shift };
    });
}

function deriveShift(timings) {
  if (!timings) return 'morning';
  const lower = timings.toLowerCase();
  if (lower.includes('10') || lower.includes('afternoon') || lower.includes('evening')) return 'afternoon';
  return 'morning';
}

// room_inventory CSV columns: Room_Number | Room_Type | Capacity
// Room_Type values: Lecture Room, Laboratory, Seminar Hall, Auditorium
function mapRooms(rows) {
  return rows
    .filter(r => (r['Room_Number'] || '').trim() !== '')
    .map((r, idx) => {
      const id = (r['Room_Number'] || `R${idx + 1}`).trim();
      const rawType = (r['Room_Type'] || 'Lecture Room').trim();
      const isLab = rawType.toLowerCase() === 'laboratory' ||
        rawType.toLowerCase().includes('lab');
      const capacity = parseInt(r['Capacity'] || '60') || 60;
      return { id, rawType, isLab, capacity };
    });
}

// holidays_2026 CSV columns: Date (DD-MM-YYYY) | Day | Holiday
function mapHolidays(rows) {
  return rows
    .filter(r => (r['Date'] || '').trim() !== '')
    .map(r => {
      const rawDate = (r['Date'] || '').trim();
      const holName = (r['Holiday'] || r['name'] || 'Holiday').trim();
      const day = (r['Day'] || '').trim();
      const date = convertDate(rawDate);
      return { date, rawDate, name: holName, day };
    })
    .filter(h => h.date);
}

// Convert DD-MM-YYYY (or DD/MM/YYYY) → YYYY-MM-DD
function convertDate(raw) {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw; // already ISO
  const m1 = raw.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (m1) return `${m1[3]}-${m1[2].padStart(2, '0')}-${m1[1].padStart(2, '0')}`;
  const m2 = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m2) return `${m2[3]}-${m2[2].padStart(2, '0')}-${m2[1].padStart(2, '0')}`;
  return raw;
}

// ── Load Dataset ──────────────────────────────────────────────────────
// Always REPLACE — never merges with previous data
function loadDataset(type, rows) {
  switch (type) {
    case 'courses':
      ERP_DATA.courses = mapCourses(rows);
      DS_STATUS.courses = true;
      DS_RAW.courses = rows;
      if (typeof buildDynamicStudentAccounts === 'function') buildDynamicStudentAccounts();
      break;
    case 'faculty':
      ERP_DATA.faculty = mapFaculty(rows);
      DS_STATUS.faculty = true;
      DS_RAW.faculty = rows;
      break;
    case 'rooms':
      ERP_DATA.rooms = mapRooms(rows);
      DS_STATUS.rooms = true;
      DS_RAW.rooms = rows;
      break;
    case 'holidays':
      ERP_DATA.holidays = mapHolidays(rows);
      DS_STATUS.holidays = true;
      DS_RAW.holidays = rows;
      break;
  }
  if (typeof renderFacOverview === 'function') renderFacOverview();
  if (typeof renderRooms === 'function') renderRooms();
}

function datasetsReady() {
  return DS_STATUS.courses && DS_STATUS.faculty && DS_STATUS.rooms;
}

function datasetSummary() {
  return {
    courses: ERP_DATA.courses.length,
    faculty: ERP_DATA.faculty.length,
    rooms: ERP_DATA.rooms.length,
    holidays: ERP_DATA.holidays.length
  };
}
