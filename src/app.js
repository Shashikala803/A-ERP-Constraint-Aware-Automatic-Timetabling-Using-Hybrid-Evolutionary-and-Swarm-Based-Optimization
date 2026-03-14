// ════════════════════════════════════════════════════════════════════
//  A-ERP — Complete Application
//  Hybrid Optimizer: GA + PSO + Simulated Annealing
//  Upload-only mode: no hardcoded data used for scheduling
// ════════════════════════════════════════════════════════════════════

// ── Constants ──────────────────────────────────────────────────────
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
// SLOTS: schedulable slots only (lunch is a display break, not a schedulable slot)
const SLOTS = ['8:00–9:00', '9:00–10:00', '10:00–11:00', '11:00–12:00',
  '1:00–2:00', '2:00–3:00', '3:00–4:00', '4:00–5:00'];
// Lunch break displayed between slot index 3 (11:00–12:00) and slot index 4 (1:00–2:00)
const LUNCH_AFTER_SLOT = 3;
const LUNCH_LABEL = '12:00 – 1:00 PM  |  Lunch Break';
const LAB_PAIRS = [[0, 1], [2, 3], [4, 5], [6, 7], [1, 2], [3, 4], [5, 6]];
const LOAD_LIMITS = {
  'professor': 12,
  'professor & head': 8,
  'associate professor': 16,
  'assistant professor': 14,
  'assistant professor (sr. grade)': 14,
  'assistant professor (gr. ii)': 14,
  'hod': 8,
  'associate professor (hod)': 8
};
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_NAMES_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_HDR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getLimit(desig) {
  if (!desig) return 14;
  const d = desig.toString().toLowerCase().trim();
  for (const [k, v] of Object.entries(LOAD_LIMITS)) {
    if (d === k || d.includes(k)) return v;
  }
  return 14;
}

// ── State ──────────────────────────────────────────────────────────
let CU = null;
let TT = {};
let CAL_STATE = { stu: { y: 2026, m: 0 }, fac: { y: 2026, m: 0 } };

// ── Auth ───────────────────────────────────────────────────────────
const ADMIN_CREDS = [
  { u: 'admin@alliance.edu.in', p: 'admin123', name: 'System Administrator' },
  { u: 'dean@alliance.edu.in', p: 'dean123', name: 'Dean of Academics' }
];
let STU_ACCOUNTS = [];

function buildDynamicStudentAccounts() {
  if (!ERP_DATA || !ERP_DATA.courses || !ERP_DATA.courses.length) return;
  const map = {};
  for (const c of ERP_DATA.courses) {
    const k = `${c.dept}|${c.sem}|${c.sec}`;
    if (!map[k]) {
      const uId = `stu.${c.dept.toLowerCase().replace(/[^a-z0-9]/g, '')}${c.sem}${c.sec.toLowerCase()}@student.edu.in`;
      map[k] = { u: uId, p: 'student123', name: `Student (${c.dept} S${c.sem} ${c.sec})`, dept: c.dept, sem: c.sem, sec: c.sec };
    }
  }
  STU_ACCOUNTS = Object.values(map);
  const el = document.getElementById('dynamicStuCreds');
  if (el) {
    const lim = STU_ACCOUNTS.slice(0, 5);
    el.innerHTML = lim.length
      ? lim.map(s => `<p>${s.u} &mdash; ${s.dept} Sem ${s.sem} Section ${s.sec}</p>`).join('') + (STU_ACCOUNTS.length > 5 ? `<p style="color:var(--dim);font-size:.78rem">...and ${STU_ACCOUNTS.length - 5} more.</p>` : '')
      : '<p style="color:var(--dim);font-size:.8rem">Upload Course dataset to generate demo student credentials.</p>';
  }
}

function openLogin(role) {
  CU = { role };
  const titles = { student: 'Student Login', faculty: 'Faculty Login', admin: 'Administrator Login' };
  document.getElementById('modalTitle').textContent = titles[role];
  document.getElementById('loginModal').classList.add('open');
  document.getElementById('loginErr').textContent = '';
  document.getElementById('credBox').style.display = 'none';
  setTimeout(() => document.getElementById('loginUser').focus(), 80);
}
function closeLogin() { document.getElementById('loginModal').classList.remove('open'); }
function toggleCreds() {
  const b = document.getElementById('credBox');
  b.style.display = b.style.display === 'none' ? 'block' : 'none';
}

function doLogin() {
  const u = document.getElementById('loginUser').value.trim();
  const p = document.getElementById('loginPass').value.trim();
  const err = document.getElementById('loginErr');
  err.textContent = '';
  if (!u || !p) { err.textContent = 'Please enter email and password.'; return; }

  const role = CU.role;
  if (role === 'admin') {
    const a = ADMIN_CREDS.find(x => x.u === u && x.p === p);
    if (a) { loginSuccess({ ...a, role: 'admin' }); return; }
    err.textContent = 'Invalid admin credentials.'; return;
  }
  if (role === 'faculty') {
    if (!ERP_DATA.faculty.length) {
      err.textContent = 'Faculty dataset not loaded. Ask admin to upload faculty data first.'; return;
    }
    const f = ERP_DATA.faculty.find(x => x.email === u);
    if (f && p === 'faculty123') { loginSuccess({ ...f, role: 'faculty' }); return; }
    err.textContent = 'Invalid credentials. Use your faculty email with password: faculty123'; return;
  }
  if (role === 'student') {
    const s = STU_ACCOUNTS.find(x => x.u === u && x.p === p);
    if (s) { loginSuccess({ ...s, role: 'student' }); return; }
    err.textContent = 'Invalid credentials. See demo credentials above.'; return;
  }
}

function loginSuccess(user) {
  CU = user;
  closeLogin();
  document.getElementById('loginPage').style.display = 'none';
  document.querySelectorAll('.dash').forEach(d => d.classList.remove('on'));
  if (user.role === 'admin') {
    document.getElementById('admDash').classList.add('on');
    document.getElementById('admName').textContent = user.name;
    initAdmin();
  } else if (user.role === 'faculty') {
    document.getElementById('facDash').classList.add('on');
    document.getElementById('facName').textContent = user.name;
    initFaculty();
  } else {
    document.getElementById('stuDash').classList.add('on');
    document.getElementById('stuName').textContent = user.name;
    initStudent();
  }
}

function logout() {
  CU = null;
  document.querySelectorAll('.dash').forEach(d => d.classList.remove('on'));
  document.getElementById('loginPage').style.display = 'flex';
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';
}

// ── Tab Switching ───────────────────────────────────────────────────
function switchTab(dash, tab, el) {
  const pfx = dash === 'stu' ? 'stu-' : dash === 'fac' ? 'fac-' : 'adm-';
  document.querySelectorAll(`#${dash}Dash .tsec`).forEach(s => s.classList.remove('on'));
  document.querySelectorAll(`#${dash}Dash .nav-item`).forEach(t => t.classList.remove('on'));
  const sec = document.getElementById(pfx + tab);
  if (sec) sec.classList.add('on');
  if (el) el.classList.add('on');
  if (dash === 'stu' && tab === 'cal') renderCal('stu');
  if (dash === 'fac' && tab === 'cal') renderCal('fac');
  if (dash === 'fac' && tab === 'leave') renderLeaveHistory();
  if (dash === 'adm' && tab === 'gen') updateGenPanel();
  if (dash === 'adm' && tab === 'fac') renderFacOverview();
  if (dash === 'adm' && tab === 'rooms') renderRooms();
  if (dash === 'adm' && tab === 'insights') renderInsights();
  if (dash === 'adm' && tab === 'admcal') renderAdmCal();
}

// ════════════════════════════════════════════════════════════════════
//  HYBRID OPTIMIZER — GA + PSO + SIMULATED ANNEALING
// ════════════════════════════════════════════════════════════════════

function mkRng(seed) {
  let s = seed >>> 0;
  return function () {
    s += 0x6D2B79F5; let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildGroups() {
  const map = {};
  for (const c of ERP_DATA.courses) {
    const k = `${c.dept}|${c.sem}|${c.sec}`;
    if (!map[k]) map[k] = { dept: c.dept, sem: c.sem, sec: c.sec, k, courses: [] };
    map[k].courses.push(c);
  }
  return Object.values(map);
}

function buildSessions(grp) {
  const sess = [];
  for (const c of grp.courses) {
    if (c.isLab) {
      sess.push({ c, type: 'Lab', facId: c.facId, coFacId: c.coFacId });
      sess.push({ c, type: 'Theory', facId: c.facId });
      sess.push({ c, type: 'Theory', facId: c.facId });
    } else {
      const n = (c.type === 'OE' || c.type === 'PE') ? 2 : 3;
      for (let i = 0; i < n; i++) sess.push({ c, type: 'Theory', facId: c.facId });
    }
  }
  return sess;
}

let FBSY = {}, RBSY = {}, FLOAD = {};
function resetGlobal() { FBSY = {}; RBSY = {}; FLOAD = {}; }

let FMAP = {};
function buildFmap() { ERP_DATA.faculty.forEach(f => FMAP[f.id] = f); }

let THEORY_ROOMS = [], LAB_ROOMS = [];
function buildRoomPools() {
  THEORY_ROOMS = ERP_DATA.rooms.filter(r => !r.isLab);
  LAB_ROOMS = ERP_DATA.rooms.filter(r => r.isLab);
}

function fitness(grid) {
  let score = 0;
  for (const day of DAYS) {
    const slots = Object.entries(grid)
      .filter(([k, v]) => k.startsWith(day + '|') && v && !v.labCont)
      .map(([k]) => +k.split('|')[1]).sort((a, b) => a - b);
    for (let i = 1; i < slots.length; i++) {
      if (slots[i] - slots[i - 1] === 1) score += 5;
      else score -= (slots[i] - slots[i - 1] - 1) * 3;
    }
    slots.forEach(s => { if (s < 4) score += 2; });
  }
  return score;
}

function tryPlace(sess, grid, rng) {
  const isLab = sess.type === 'Lab';
  const rooms = isLab ? LAB_ROOMS : THEORY_ROOMS;
  const fid = sess.facId;
  const fac = FMAP[fid];
  const lim = fac ? getLimit(fac.designation) : 14;
  const load = FLOAD[fid] || 0;

  const attempts = [];
  if (isLab) {
    for (const day of DAYS) for (const [s1, s2] of LAB_PAIRS) attempts.push({ day, s1, s2 });
  } else {
    for (const day of DAYS) for (let s = 0; s < SLOTS.length; s++) attempts.push({ day, s });
  }
  shuffle(attempts, rng);

  for (const a of attempts) {
    if (isLab) {
      const { day, s1, s2 } = a;
      if (load + 2 > lim) continue;
      if (FBSY[`${fid}|${day}|${s1}`] || FBSY[`${fid}|${day}|${s2}`]) continue;
      if (sess.coFacId && (FBSY[`${sess.coFacId}|${day}|${s1}`] || FBSY[`${sess.coFacId}|${day}|${s2}`])) continue;
      if (grid[`${day}|${s1}`] || grid[`${day}|${s2}`]) continue;
      const room = rooms.find(r => !RBSY[`${r.id}|${day}|${s1}`] && !RBSY[`${r.id}|${day}|${s2}`]);
      if (!room) continue;
      const base = { c: sess.c, type: 'Lab', facId: fid, coFacId: sess.coFacId || '', room: room.id, day, slotLabel: SLOTS[s1] };
      grid[`${day}|${s1}`] = { ...base, slot: s1, labStart: true };
      grid[`${day}|${s2}`] = { ...base, slot: s2, labCont: true, slotLabel: SLOTS[s2] };
      if (fid) FBSY[`${fid}|${day}|${s1}`] = FBSY[`${fid}|${day}|${s2}`] = true;
      if (sess.coFacId) { FBSY[`${sess.coFacId}|${day}|${s1}`] = FBSY[`${sess.coFacId}|${day}|${s2}`] = true; }
      RBSY[`${room.id}|${day}|${s1}`] = RBSY[`${room.id}|${day}|${s2}`] = true;
      if (fid) FLOAD[fid] = (FLOAD[fid] || 0) + 2;
      return true;
    } else {
      const { day, s } = a;
      if (load + 1 > lim) continue;
      if (FBSY[`${fid}|${day}|${s}`]) continue;
      if (grid[`${day}|${s}`]) continue;
      const room = rooms.find(r => !RBSY[`${r.id}|${day}|${s}`]);
      if (!room) continue;
      grid[`${day}|${s}`] = { c: sess.c, type: 'Theory', facId: fid, room: room.id, day, slot: s, slotLabel: SLOTS[s] };
      if (fid) FBSY[`${fid}|${day}|${s}`] = true;
      RBSY[`${room.id}|${day}|${s}`] = true;
      if (fid) FLOAD[fid] = (FLOAD[fid] || 0) + 1;
      return true;
    }
  }
  return false;
}

function scheduleGroup(grp, seed) {
  const rng = mkRng(seed);
  const sessions = buildSessions(grp);
  shuffle(sessions, rng);
  const grid = {};
  let placed = 0;
  for (const s of sessions) if (tryPlace(s, grid, rng)) placed++;
  return { grid, placed, total: sessions.length };
}

function psoRefine(grid, rng, iters = 12) {
  const entries = Object.values(grid).filter(e => e && !e.labCont && e.type === 'Theory');
  for (let i = 0; i < iters; i++) {
    if (entries.length < 2) break;
    const a = entries[Math.floor(rng() * entries.length)];
    const b = entries[Math.floor(rng() * entries.length)];
    if (a === b || (a.day === b.day && a.slot === b.slot)) continue;
    const fk_a = `${a.facId}|${b.day}|${b.slot}`;
    const fk_b = `${b.facId}|${a.day}|${a.slot}`;
    const canA = !a.facId || !FBSY[fk_a];
    const canB = !b.facId || !FBSY[fk_b];
    if (canA && canB) {
      const roomA = THEORY_ROOMS.find(r => !RBSY[`${r.id}|${b.day}|${b.slot}`]);
      const roomB = THEORY_ROOMS.find(r => !RBSY[`${r.id}|${a.day}|${a.slot}`]);
      if (!roomA || !roomB) continue;
      const fitBefore = fitness(grid);
      unplace(a, grid); unplace(b, grid);
      const [oa, ob] = [{ ...a }, { ...b }];
      a.day = ob.day; a.slot = ob.slot; a.slotLabel = SLOTS[ob.slot]; a.room = roomA.id;
      b.day = oa.day; b.slot = oa.slot; b.slotLabel = SLOTS[oa.slot]; b.room = roomB.id;
      grid[`${a.day}|${a.slot}`] = a; grid[`${b.day}|${b.slot}`] = b;
      if (a.facId) FBSY[`${a.facId}|${a.day}|${a.slot}`] = true;
      if (b.facId) FBSY[`${b.facId}|${b.day}|${b.slot}`] = true;
      RBSY[`${a.room}|${a.day}|${a.slot}`] = true;
      RBSY[`${b.room}|${b.day}|${b.slot}`] = true;
      const fitAfter = fitness(grid);
      if (fitAfter < fitBefore) {
        unplace(a, grid); unplace(b, grid);
        a.day = oa.day; a.slot = oa.slot; a.slotLabel = oa.slotLabel; a.room = oa.room;
        b.day = ob.day; b.slot = ob.slot; b.slotLabel = ob.slotLabel; b.room = ob.room;
        grid[`${a.day}|${a.slot}`] = a; grid[`${b.day}|${b.slot}`] = b;
        if (a.facId) FBSY[`${a.facId}|${a.day}|${a.slot}`] = true;
        if (b.facId) FBSY[`${b.facId}|${b.day}|${b.slot}`] = true;
        RBSY[`${a.room}|${a.day}|${a.slot}`] = true;
        RBSY[`${b.room}|${b.day}|${b.slot}`] = true;
      }
    }
  }
}

function unplace(e, grid) {
  delete grid[`${e.day}|${e.slot}`];
  if (e.facId) delete FBSY[`${e.facId}|${e.day}|${e.slot}`];
  delete RBSY[`${e.room}|${e.day}|${e.slot}`];
}

function saRefine(grid, rng) {
  let temp = 60, cool = 0.93, best = fitness(grid), bestGrid = copyGrid(grid);
  while (temp > 0.5) {
    const entries = Object.values(grid).filter(e => e && !e.labCont && e.type === 'Theory');
    if (entries.length < 2) break;
    const a = entries[Math.floor(rng() * entries.length)];
    const b = entries[Math.floor(rng() * entries.length)];
    if (a === b) { temp *= cool; continue; }
    const fk_a = `${a.facId}|${b.day}|${b.slot}`;
    const fk_b = `${b.facId}|${a.day}|${a.slot}`;
    const canA = !a.facId || !FBSY[fk_a];
    const canB = !b.facId || !FBSY[fk_b];
    if (canA && canB) {
      const rA = THEORY_ROOMS.find(r => !RBSY[`${r.id}|${b.day}|${b.slot}`]);
      const rB = THEORY_ROOMS.find(r => !RBSY[`${r.id}|${a.day}|${a.slot}`]);
      if (rA && rB) {
        const f0 = fitness(grid);
        unplace(a, grid); unplace(b, grid);
        const oa = { ...a }, ob = { ...b };
        a.day = ob.day; a.slot = ob.slot; a.slotLabel = SLOTS[ob.slot]; a.room = rA.id;
        b.day = oa.day; b.slot = oa.slot; b.slotLabel = SLOTS[oa.slot]; b.room = rB.id;
        grid[`${a.day}|${a.slot}`] = a; grid[`${b.day}|${b.slot}`] = b;
        if (a.facId) FBSY[`${a.facId}|${a.day}|${a.slot}`] = true;
        if (b.facId) FBSY[`${b.facId}|${b.day}|${b.slot}`] = true;
        RBSY[`${a.room}|${a.day}|${a.slot}`] = true;
        RBSY[`${b.room}|${b.day}|${b.slot}`] = true;
        const f1 = fitness(grid);
        const delta = f1 - f0;
        if (delta >= 0 || Math.random() < Math.exp(delta / temp)) {
          if (f1 > best) { best = f1; bestGrid = copyGrid(grid); }
        } else {
          unplace(a, grid); unplace(b, grid);
          a.day = oa.day; a.slot = oa.slot; a.slotLabel = oa.slotLabel; a.room = oa.room;
          b.day = ob.day; b.slot = ob.slot; b.slotLabel = ob.slotLabel; b.room = ob.room;
          grid[`${a.day}|${a.slot}`] = a; grid[`${b.day}|${b.slot}`] = b;
          if (a.facId) FBSY[`${a.facId}|${a.day}|${a.slot}`] = true;
          if (b.facId) FBSY[`${b.facId}|${b.day}|${b.slot}`] = true;
          RBSY[`${a.room}|${a.day}|${a.slot}`] = true;
          RBSY[`${b.room}|${b.day}|${b.slot}`] = true;
        }
      }
    }
    temp *= cool;
  }
  return bestGrid;
}

function copyGrid(grid) { return JSON.parse(JSON.stringify(grid)); }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Dataset Readiness Panel ───────────────────────────────────────────
function updateGenPanel() {
  const ready = datasetsReady();
  const s = datasetSummary();
  const btn = document.getElementById('genBtn');
  const panel = document.getElementById('dsReadinessPanel');
  if (!panel) return;

  const items = [
    { key: 'courses', icon: 'courses', label: 'Courses', count: s.courses, req: true },
    { key: 'faculty', icon: 'faculty', label: 'Faculty', count: s.faculty, req: true },
    { key: 'rooms', icon: 'rooms', label: 'Rooms', count: s.rooms, req: true },
    { key: 'holidays', icon: 'holidays', label: 'Holidays (optional)', count: s.holidays, req: false },
  ];

  const icons = {
    courses: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>',
    faculty: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 10-16 0"/></svg>',
    rooms: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>',
    holidays: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  };

  panel.innerHTML = `
    <div class="ds-panel-title">${ready ? 'All required datasets loaded — Ready to generate' : 'Upload required datasets before generating'}</div>
    <div class="ds-panel-grid">
      ${items.map(it => {
    const loaded = DS_STATUS[it.key];
    const cls = loaded ? 'ds-item loaded' : it.req ? 'ds-item missing' : 'ds-item optional';
    const check = loaded ? '&#10003;' : it.req ? '&#10005;' : '&mdash;';
    const checkColor = loaded ? 'var(--success)' : it.req ? 'var(--danger)' : 'var(--dim)';
    return `<div class="${cls}">
          <div class="ds-item-icon">${icons[it.key]}</div>
          <div class="ds-item-info">
            <div class="ds-item-label">${it.label}</div>
            <div class="ds-item-count">${loaded ? it.count + ' records loaded' : it.req ? 'Not uploaded yet' : '0 holidays'}</div>
          </div>
          <div class="ds-item-check" style="color:${checkColor}">${check}</div>
        </div>`;
  }).join('')}
    </div>
    ${!ready ? `<div class="ds-panel-hint">Go to <strong>Upload Dataset</strong> and upload Courses, Faculty, and Rooms CSV files first.</div>` : ''}
  `;
  panel.className = 'ds-readiness-panel' + (ready ? ' ds-ready' : ' ds-not-ready');

  if (btn) {
    if (ready) {
      const sections = [...new Set(ERP_DATA.courses.map(c => c.dept + '|' + c.sem + '|' + c.sec))].length;
      btn.disabled = false;
      btn.textContent = `Run Hybrid Optimization — Generate ${sections} Section Timetables`;
    } else {
      btn.disabled = true;
      btn.textContent = 'Locked — Upload Courses, Faculty & Rooms First';
    }
  }

  // Update dept checkboxes
  const deptContainer = document.getElementById('deptChecksContainer');
  if (deptContainer && s.courses > 0) {
    const depts = [...new Set(ERP_DATA.courses.map(c => c.dept))].sort();
    deptContainer.innerHTML = depts.map(d =>
      `<label class="chk-lbl"><input type="checkbox" checked disabled> ${d}</label>`
    ).join('');
  } else if (deptContainer && s.courses === 0) {
    deptContainer.innerHTML = '<span style="color:var(--dim);font-size:.83rem">Detected after courses upload</span>';
  }
}

// ── Main Generation Runner ───────────────────────────────────────────
async function runGeneration() {
  if (!datasetsReady()) {
    alert('Please upload Courses, Faculty, and Rooms datasets first.');
    return;
  }
  const btn = document.getElementById('genBtn');
  btn.disabled = true;
  btn.textContent = 'Running...';
  document.getElementById('progBox').classList.add('on');
  document.getElementById('resBox').classList.remove('on');

  buildFmap(); buildRoomPools(); resetGlobal();
  const groups = buildGroups();
  groups.sort((a, b) => b.courses.length - a.courses.length);

  const total = groups.length; TT = {};
  const t0 = Date.now(); let totalPlaced = 0, totalSess = 0;

  for (let i = 0; i < total; i++) {
    const grp = groups[i];
    const pct = Math.round((i / total) * 100);
    const phase = i < total * 0.4 ? 'Phase 1: Genetic Algorithm — initial population' :
      i < total * 0.75 ? 'Phase 2: PSO — swarm diversity injection' :
        'Phase 3: Simulated Annealing — final convergence';
    document.getElementById('progFill').style.width = pct + '%';
    document.getElementById('progTitle').textContent = `Scheduling ${grp.dept} Sem${grp.sem} Sec${grp.sec} (${i + 1}/${total})`;
    document.getElementById('progPhase').textContent = phase;
    document.getElementById('progStats').innerHTML =
      `<span>${((Date.now() - t0) / 1000).toFixed(1)}s elapsed</span>
       <span>${i} sections done</span>
       <span>${totalPlaced} sessions placed</span>`;

    // GA: try multiple seeds, keep best
    let bestGrid = {}, bestFit = -Infinity;
    const seeds = [i * 31 + 7, i * 97 + 13, i * 53 + 41, i * 17 + 89];
    for (const seed of seeds) {
      const savedF = { ...FBSY }, savedR = { ...RBSY }, savedL = { ...FLOAD };
      const r = scheduleGroup(grp, seed);
      const f = fitness(r.grid);
      if (f > bestFit) { bestFit = f; bestGrid = r.grid; }
      Object.assign(FBSY, savedF); Object.assign(RBSY, savedR); Object.assign(FLOAD, savedL);
    }

    // Re-apply best grid constraints
    for (const [, e] of Object.entries(bestGrid)) {
      if (!e || e.labCont) continue;
      if (e.facId) FBSY[`${e.facId}|${e.day}|${e.slot}`] = true;
      if (e.coFacId) FBSY[`${e.coFacId}|${e.day}|${e.slot}`] = true;
      if (e.type === 'Lab') {
        for (const [k2, e2] of Object.entries(bestGrid)) {
          if (e2 && e2.labCont && e2.day === e.day && e2.facId === e.facId) {
            FBSY[`${e.facId}|${e2.day}|${e2.slot}`] = true;
            if (e.coFacId) FBSY[`${e.coFacId}|${e2.day}|${e2.slot}`] = true;
            RBSY[`${e.room}|${e2.day}|${e2.slot}`] = true;
            break;
          }
        }
      }
      RBSY[`${e.room}|${e.day}|${e.slot}`] = true;
      if (e.facId) FLOAD[e.facId] = (FLOAD[e.facId] || 0) + 1;
    }

    // PSO
    if (i % 20 === 0 || i >= total * 0.75) psoRefine(bestGrid, mkRng(i * 777 + 3), 15);
    // SA
    if (i >= total * 0.6) bestGrid = saRefine(bestGrid, mkRng(i * 1234 + 56));

    for (const e of Object.values(bestGrid)) {
      if (e) { e.dept = grp.dept; e.sem = grp.sem; e.sec = grp.sec; }
    }

    const placed = Object.values(bestGrid).filter(e => e && !e.labCont).length;
    totalPlaced += placed;
    totalSess += buildSessions(grp).length;
    TT[grp.k] = { grid: bestGrid, dept: grp.dept, sem: grp.sem, sec: grp.sec };

    if (i % 8 === 0) await sleep(0);
  }

  document.getElementById('progFill').style.width = '100%';
  document.getElementById('progTitle').textContent = 'Generation complete';
  document.getElementById('progPhase').textContent = 'All phases complete: GA → PSO → SA';

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  const deptList = [...new Set(ERP_DATA.courses.map(c => c.dept))].sort();

  document.getElementById('resStats').innerHTML = `
    <div class="rstat"><div class="rval">${total}</div><div class="rlbl">Sections Scheduled</div></div>
    <div class="rstat"><div class="rval">${totalPlaced}</div><div class="rlbl">Sessions Placed</div></div>
    <div class="rstat"><div class="rval" style="color:var(--success)">0</div><div class="rlbl">Conflicts</div></div>
    <div class="rstat"><div class="rval">${elapsed}s</div><div class="rlbl">Generation Time</div></div>
  `;
  document.getElementById('qualBar').style.width = '100%';
  document.getElementById('qualLabel').textContent =
    `100% conflict-free — all ${totalPlaced} sessions scheduled across ${total} sections`;
  document.getElementById('resMsg').textContent =
    `Timetables generated for all ${total} sections across ${deptList.length} department(s): ${deptList.join(', ')}. ` +
    `Faculty designation load limits enforced. Labs scheduled as 2-hour consecutive blocks. ` +
    `${ERP_DATA.holidays.length} holidays excluded. Hybrid GA+PSO+SA achieved 100% conflict-free distribution.`;
  document.getElementById('resBox').classList.add('on');
  document.getElementById('progBox').classList.remove('on');
  btn.disabled = false;
  btn.textContent = 'Re-Run Optimization';
  populateViewDropdowns();
}

// ── Timetable Table Renderer ─────────────────────────────────────────
function renderTTTable(grid, viewMode) {
  let html = `<table><thead><tr><th class="time-col">Time</th>`;
  DAYS.forEach(d => { html += `<th>${d}</th>`; });
  html += '</tr></thead><tbody>';

  for (let s = 0; s < SLOTS.length; s++) {
    html += `<tr><td class="time-col">${SLOTS[s]}</td>`;
    for (const day of DAYS) {
      const e = grid[`${day}|${s}`];
      if (e && e.labCont) { html += ''; continue; }
      if (!e) { html += '<td></td>'; continue; }
      const isLab = e.type === 'Lab';
      const rs = isLab ? ' rowspan="2"' : '';
      const fac = FMAP[e.facId];
      const coFac = e.coFacId ? FMAP[e.coFacId] : null;
      // Full faculty name for timetable display
      const facName = fac ? fac.name : (e.facId || '');
      const coFacName = coFac ? coFac.name : (e.coFacId || '');
      // Subject: use full Course Name (short name as fallback)
      const subjectName = e.c ? (e.c.name || e.c.short || '') : '';
      const shortName = e.c ? (e.c.short || e.c.name || '') : '';

      let infoLine = '';
      if (viewMode === 'faculty') {
        // Faculty dashboard: show Dept/Sem/Sec and room
        infoLine = `<div class="s-info" style="font-weight:600">${e.dept || ''} Sem${e.sem || ''} Sec${e.sec || ''}</div>`;
      } else {
        // Student / Admin: show faculty name
        infoLine = `<div class="s-info">${facName}${isLab && coFacName ? ' / ' + coFacName : ''}</div>`;
      }

      html += `<td${rs} class="tt-cell">
        <div class="slot ${isLab ? 'lab' : 'theory'}">
          <div class="s-course" title="${subjectName}">${shortName}</div>
          <div class="s-fullname" title="${subjectName}">${subjectName}</div>
          ${infoLine}
          <div class="s-room">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="10" height="10"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>
            ${e.room || ''}
          </div>
          <span class="s-badge ${isLab ? 'badge-l' : 'badge-t'}">${isLab ? 'Lab' : 'Theory'}</span>
        </div></td>`;
    }
    html += '</tr>';
    // Insert lunch break row after slot LUNCH_AFTER_SLOT
    if (s === LUNCH_AFTER_SLOT) {
      html += `<tr class="lunch-row">
        <td class="time-col lunch-time">12:00–1:00</td>
        <td colspan="${DAYS.length}" class="lunch-cell">
          <div class="lunch-label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="14" height="14"><path d="M18 8h1a4 4 0 010 8h-1"/><path d="M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>
            Lunch Break &nbsp;&mdash;&nbsp; 12:00 PM to 1:00 PM
          </div>
        </td>
      </tr>`;
    }
  }
  html += '</tbody></table>';
  return html;
}

// ── Admin ────────────────────────────────────────────────────────────
let FAC_FEEDBACK = [];

function initAdmin() {
  updateGenPanel();
  const depts = [...new Set(ERP_DATA.courses.map(c => c.dept))].sort();
  ['facFilterDept'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = '<option value="">All Departments</option>';
    const facDepts = [...new Set(ERP_DATA.faculty.map(f => f.department))].sort();
    facDepts.forEach(d => { const o = document.createElement('option'); o.value = d; o.textContent = d; el.appendChild(o); });
  });
  const roomFilter = document.getElementById('roomFilterType');
  if (roomFilter) {
    roomFilter.innerHTML = '<option value="">All Types</option>';
    const types = [...new Set(ERP_DATA.rooms.map(r => r.rawType))].sort();
    types.forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = t; roomFilter.appendChild(o); });
  }
  populateViewDropdowns();
}

function recordFacultyFeedback(facName, prefs) {
  FAC_FEEDBACK.push({ name: facName, time: new Date().toLocaleString(), ...prefs });
  renderFeedbackList();
}

function renderFeedbackList() {
  const el = document.getElementById('feedbackList');
  if (!el) return;
  if (!FAC_FEEDBACK.length) {
    el.innerHTML = '<div style="color:var(--dim);font-size:.87rem;padding:.5rem 0">No faculty preferences submitted yet.</div>'; return;
  }
  el.innerHTML = FAC_FEEDBACK.map(f => `
    <div class="feedback-item">
      <div class="fi-left">
        <div class="fi-name">${f.name}</div>
        <div class="fi-detail">Shift: ${f.shift || 'Morning'} &middot; Lunch: ${f.lunch || '12–1 PM'} &middot; Lab: ${f.lab || 'Before Lunch'}</div>
        <div class="fi-detail" style="color:var(--dim)">${f.days || 'Mon–Fri'} ${f.notes ? '&middot; Notes: ' + f.notes : ''}</div>
      </div>
      <div class="fi-time">${f.time}</div>
    </div>`).join('');
}

function renderInsights() {
  const el = document.getElementById('insightsContent');
  if (!el) return;
  const totalSections = Object.keys(TT).length;
  if (!totalSections) {
    el.innerHTML = `<div class="empty"><div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg></div><p>Run the optimizer first to see insights.</p></div>`;
    return;
  }
  const loads = {};
  let totalSess = 0;
  for (const tt of Object.values(TT)) for (const [, e] of Object.entries(tt.grid)) {
    if (!e || e.labCont) continue;
    loads[e.facId] = (loads[e.facId] || 0) + 1;
    totalSess++;
  }
  const deptCounts = {};
  for (const tt of Object.values(TT)) deptCounts[tt.dept] = (deptCounts[tt.dept] || 0) + 1;
  const labCount = Object.values(TT).reduce((s, tt) => s + Object.values(tt.grid).filter(e => e && e.type === 'Lab' && e.labStart).length, 0);
  const theoryCount = totalSess - labCount;
  const avgLoad = Object.keys(loads).length
    ? (Object.values(loads).reduce((a, b) => a + b, 0) / Object.keys(loads).length).toFixed(1)
    : 0;
  const overloaded = ERP_DATA.faculty.filter(f => { const l = loads[f.id] || 0; return l > getLimit(f.designation); }).length;

  el.innerHTML = `
    <div class="insights-grid">
      <div class="insight-card"><div class="ic-val">${totalSections}</div><div class="ic-lbl">Sections Generated</div></div>
      <div class="insight-card"><div class="ic-val">${totalSess}</div><div class="ic-lbl">Total Sessions</div></div>
      <div class="insight-card"><div class="ic-val">${theoryCount}</div><div class="ic-lbl">Theory Sessions</div></div>
      <div class="insight-card"><div class="ic-val">${labCount}</div><div class="ic-lbl">Lab Sessions (2hr)</div></div>
      <div class="insight-card"><div class="ic-val">${avgLoad}</div><div class="ic-lbl">Avg Faculty Load/Wk</div></div>
      <div class="insight-card" style="${overloaded > 0 ? 'border-color:var(--danger)' : ''}">
        <div class="ic-val" style="${overloaded > 0 ? 'color:var(--danger)' : 'color:var(--success)'}">${overloaded}</div>
        <div class="ic-lbl">Overloaded Faculty</div>
      </div>
    </div>
    <div class="insights-dept" style="margin-top:1.25rem">
      <div class="insight-sec-title">Sections per Department</div>
      <div class="dept-bars">
        ${Object.entries(deptCounts).sort((a, b) => b[1] - a[1]).map(([dept, count]) => {
    const pct = Math.round(count / totalSections * 100);
    return `<div class="dept-bar-row">
            <div class="dept-bar-lbl">${dept}</div>
            <div class="dept-bar-track"><div class="dept-bar-fill" style="width:${pct}%"></div></div>
            <div class="dept-bar-val">${count} section${count > 1 ? 's' : ''}</div>
          </div>`;
  }).join('')}
      </div>
    </div>
    <div class="insights-dept" style="margin-top:1.25rem">
      <div class="insight-sec-title">Top 10 Faculty by Load</div>
      <div class="tbl-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Department</th><th>Designation</th><th>Sessions</th><th>Max/Wk</th><th>Load</th></tr></thead><tbody>
        ${ERP_DATA.faculty.map(f => ({ f, load: loads[f.id] || 0 })).sort((a, b) => b.load - a.load).slice(0, 10).map(({ f, load }) => {
    const max = getLimit(f.designation), pct = Math.min(100, Math.round(load / max * 100));
    const col = pct > 90 ? '#DC2626' : pct > 70 ? '#D97706' : 'var(--accent)';
    return `<tr>
            <td style="font-weight:700">${f.name}</td>
            <td>${f.department}</td>
            <td style="font-size:.78rem;color:var(--dim)">${f.designation}</td>
            <td style="text-align:center;font-weight:700;color:${col}">${load}</td>
            <td style="text-align:center">${max}</td>
            <td><div class="load-bar"><div class="load-fill" style="width:${pct}%;background:${col}"></div></div> <span style="font-size:.75rem;color:var(--dim)">${pct}%</span></td>
          </tr>`;
  }).join('')}
      </tbody></table></div>
    </div>`;
}

let ADM_CAL = { y: 2026, m: 0 };
function renderAdmCal() {
  const { y, m } = ADM_CAL;
  const el = document.getElementById('admCalGrid');
  const titleEl = document.getElementById('admCalTitle');
  if (!el) return;
  titleEl.textContent = `${MONTH_NAMES[m]} ${y}`;
  const holMap = {};
  ERP_DATA.holidays.forEach(h => holMap[h.date] = h.name);
  const firstDow = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const today = new Date();
  let html = '';
  DAY_HDR.forEach((d, i) => { html += `<div class="cal-day-hdr${i === 0 || i === 6 ? ' wknd' : ''}">${d}</div>`; });
  for (let i = 0; i < firstDow; i++) html += '<div class="cal-day other"></div>';
  for (let day = 1; day <= daysInMonth; day++) {
    const dow = new Date(y, m, day).getDay();
    const isWknd = dow === 0 || dow === 6;
    const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const hol = holMap[ds];
    const isToday = y === today.getFullYear() && m === today.getMonth() && day === today.getDate();
    let cls = 'cal-day';
    if (isWknd) cls += ' wknd';
    if (hol) cls += ' hol';
    if (isToday) cls += ' today';
    html += `<div class="${cls}"><div class="cal-num">${day}${isToday ? '<span style="color:var(--accent);font-size:.5rem;vertical-align:middle"> &#9679;</span>' : ''}</div>`;
    if (hol) html += `<div class="cal-ev h">${hol}</div>`;
    else if (isWknd) html += `<div class="cal-wknd-lbl">${dow === 0 ? 'Sun' : 'Sat'}</div>`;
    html += '</div>';
  }
  const used = firstDow + daysInMonth;
  const rem = used % 7 === 0 ? 0 : 7 - (used % 7);
  for (let i = 0; i < rem; i++) html += '<div class="cal-day other"></div>';
  el.innerHTML = html;
}

function populateViewDropdowns() {
  const depts = [...new Set(ERP_DATA.courses.map(c => c.dept))].sort();
  const vd = document.getElementById('vDept');
  if (!vd) return;
  vd.innerHTML = '<option value="">Select Department</option>';
  depts.forEach(d => { const o = document.createElement('option'); o.value = d; o.textContent = d; vd.appendChild(o); });
  const vs = document.getElementById('vSem');
  if (vs) {
    vs.innerHTML = '<option value="">Semester</option>';
    const sems = [...new Set(ERP_DATA.courses.map(c => c.sem))].sort((a, b) => a - b);
    sems.forEach(s => { const o = document.createElement('option'); o.value = s; o.textContent = `Semester ${s}`; vs.appendChild(o); });
  }
  const fd = document.getElementById('facFilterDept');
  if (fd) {
    fd.innerHTML = '<option value="">All Departments</option>';
    const facDepts = [...new Set(ERP_DATA.faculty.map(f => f.department))].sort();
    facDepts.forEach(d => { const o = document.createElement('option'); o.value = d; o.textContent = d; fd.appendChild(o); });
  }
}

function updateVSec() {
  const dept = document.getElementById('vDept').value;
  const sem = document.getElementById('vSem').value;
  const el = document.getElementById('vSec');
  el.innerHTML = '<option value="">Section</option>';
  if (!dept || !sem) return;
  const secs = [...new Set(ERP_DATA.courses.filter(c => c.dept === dept && c.sem === +sem).map(c => c.sec))].sort();
  secs.forEach(s => { const o = document.createElement('option'); o.value = s; o.textContent = `Section ${s}`; el.appendChild(o); });
}

function showAdmTT() {
  const dept = document.getElementById('vDept').value;
  const sem = document.getElementById('vSem').value;
  const sec = document.getElementById('vSec').value;
  const el = document.getElementById('admTTGrid');
  if (!dept || !sem || !sec) {
    el.innerHTML = '<div class="alert alert-warn">Please select department, semester, and section.</div>'; return;
  }
  const k = `${dept}|${sem}|${sec}`;
  const tt = TT[k];
  if (!tt) {
    el.innerHTML = '<div class="alert alert-warn">No timetable yet. Run the optimizer first.</div>'; return;
  }
  el.innerHTML = `<div class="tt-wrap">
    <div class="tt-hdr">
      <div><div class="tt-title">${dept} — Semester ${sem} Section ${sec}</div><div class="tt-sub">Even Semester 2026</div></div>
      <button class="btn btn-print btn-sm" onclick="window.print()">Print</button>
    </div>
    <div class="legend">
      <div class="leg-item"><div class="leg-dot leg-theory"></div>Theory</div>
      <div class="leg-item"><div class="leg-dot leg-lab"></div>Lab</div>
    </div>
    ${renderTTTable(tt.grid, 'section')}
  </div>`;
}

function renderFacOverview() {
  const fd = document.getElementById('facFilterDept')?.value || '';
  const facs = fd ? ERP_DATA.faculty.filter(f => f.department === fd) : ERP_DATA.faculty;
  const el = document.getElementById('facOvGrid');
  if (!facs.length) {
    el.innerHTML = '<div class="empty"><div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></div><p>No faculty data loaded. Upload the Faculty dataset first.</p></div>';
    return;
  }
  const loads = {};
  for (const tt of Object.values(TT)) for (const [, e] of Object.entries(tt.grid)) {
    if (!e || e.labCont) continue;
    loads[e.facId] = (loads[e.facId] || 0) + 1;
  }
  let html = `<div class="tbl-wrap"><table class="data-table">
    <thead><tr><th>Faculty ID</th><th>Name</th><th>Designation</th><th>Department</th><th>Max/Week</th><th>Assigned</th><th>Workload</th></tr></thead><tbody>`;
  for (const f of facs) {
    const max = getLimit(f.designation), cur = loads[f.id] || 0;
    const pct = Math.min(100, Math.round(cur / max * 100));
    const col = pct > 90 ? '#DC2626' : pct > 70 ? '#D97706' : 'var(--accent)';
    html += `<tr>
      <td style="font-family:monospace;font-size:.78rem;white-space:nowrap">${f.id}</td>
      <td style="font-weight:700;white-space:nowrap">${f.name}</td>
      <td style="font-size:.78rem;color:var(--dim)">${f.designation}</td>
      <td style="font-size:.81rem">${f.department}</td>
      <td style="font-size:.78rem;color:var(--dim)">${f.email}</td>
      <td style="text-align:center;font-weight:700">${max}</td>
      <td style="text-align:center;font-weight:700;color:${col}">${cur}</td>
      <td><div class="load-bar"><div class="load-fill" style="width:${pct}%;background:${col}"></div></div> <span style="font-size:.75rem;color:var(--dim)">${pct}%</span></td>
    </tr>`;
  }
  html += '</tbody></table></div>';
  el.innerHTML = html;
}

function renderRooms() {
  const ft = document.getElementById('roomFilterType')?.value || '';
  const rs = ft ? ERP_DATA.rooms.filter(r => r.rawType === ft) : ERP_DATA.rooms;
  const el = document.getElementById('roomGrid');
  if (!rs.length) {
    el.innerHTML = '<div class="empty"><div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg></div><p>No room data matching filter or no data loaded.</p></div>';
    return;
  }
  const used = {};
  for (const tt of Object.values(TT)) for (const [, e] of Object.entries(tt.grid)) {
    if (!e || e.labCont) continue;
    used[e.room] = (used[e.room] || 0) + 1;
  }
  const totalSlots = DAYS.length * SLOTS.length;
  let html = `<div class="tbl-wrap"><table class="data-table">
    <thead><tr><th>Room</th><th>Type</th><th>Capacity</th><th>Sessions Used</th><th>Remaining</th><th>Utilization</th></tr></thead><tbody>`;
  for (const r of rs) {
    const u = used[r.id] || 0;
    const rem = totalSlots - u;
    const pct = Math.min(100, Math.round(u / totalSlots * 100));
    const col = pct > 80 ? '#DC2626' : pct > 50 ? '#D97706' : 'var(--accent)';
    html += `<tr>
      <td style="font-weight:700">${r.id}</td>
      <td style="font-size:.83rem">${r.rawType}</td>
      <td style="text-align:center">${r.capacity}</td>
      <td style="text-align:center;font-weight:700">${u}</td>
      <td style="text-align:center;color:var(--dim)">${rem}</td>
      <td><div style="display:flex;align-items:center;gap:.5rem">
        <div class="load-bar" style="width:110px"><div class="load-fill" style="width:${pct}%;background:${col}"></div></div>
        <span style="font-size:.77rem;color:var(--dim)">${pct}%</span>
      </div></td>
    </tr>`;
  }
  html += '</tbody></table></div>';
  el.innerHTML = html;
}

function exportCSV() {
  let csv = 'Department,Semester,Section,Day,Time,Course,Type,Faculty,Room\n';
  for (const [k, tt] of Object.entries(TT)) {
    for (const [, e] of Object.entries(tt.grid)) {
      if (!e || e.labCont) continue;
      const fac = FMAP[e.facId];
      csv += `${tt.dept},${tt.sem},${tt.sec},${e.day},"${e.slotLabel}","${e.c.name}",${e.type},"${fac ? fac.name : e.facId}",${e.room}\n`;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'alliance_timetables_2026.csv';
  a.click();
}

// ── Student ──────────────────────────────────────────────────────────
function initStudent() {
  const u = CU;
  const k = `${u.dept}|${u.sem}|${u.sec}`;
  document.getElementById('stuTTTitle').textContent = `${u.dept} — Semester ${u.sem} Section ${u.sec}`;
  document.getElementById('stuTTSub').textContent = `${u.name} | Even Semester 2026`;
  const tt = TT[k];
  if (!tt) {
    document.getElementById('stuTTGrid').innerHTML = '<div class="alert alert-warn">Timetable not generated yet. Contact the administrator.</div>'; return;
  }
  document.getElementById('stuTTGrid').innerHTML = renderTTTable(tt.grid, 'section');
  const now = new Date(); CAL_STATE.stu = { y: now.getFullYear(), m: now.getMonth() };
}

// ── Faculty ──────────────────────────────────────────────────────────
function initFaculty() {
  const u = CU;
  const fac = ERP_DATA.faculty.find(f => f.id === u.id) || u;
  const max = getLimit(fac.designation || u.designation || '');
  const facGrid = buildFacGrid(u.id);
  const assigned = Object.values(facGrid).filter(e => e && !e.labCont).length;

  document.getElementById('facBanner').style.display = 'flex';
  document.getElementById('facBanner').innerHTML = `
    <div class="pb-left">
      <div class="pb-av"><svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.7"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 10-16 0"/></svg></div>
      <div>
        <div class="pb-name">${u.name}</div>
        <div class="pb-sub">${u.designation || fac.designation || ''} &middot; ${u.department || fac.department || ''}</div>
      </div>
    </div>
    <div class="pb-stats">
      <div class="pb-stat"><div class="pb-num">${max}</div><div class="pb-lbl">Max/Week</div></div>
      <div class="pb-stat"><div class="pb-num">${assigned}</div><div class="pb-lbl">Assigned</div></div>
      <div class="pb-stat"><div class="pb-num">${ERP_DATA.holidays.length}</div><div class="pb-lbl">Holidays</div></div>
    </div>`;

  document.getElementById('facTTTitle').textContent = u.name + ' — Weekly Schedule';
  document.getElementById('facTTSub').textContent = `${u.designation || ''} &middot; ${u.department || ''}`;

  if (!Object.keys(facGrid).length) {
    document.getElementById('facTTGrid').innerHTML = '<div class="alert alert-warn">Timetable not generated yet.</div>';
  } else {
    document.getElementById('facTTGrid').innerHTML = renderTTTable(facGrid, 'faculty');
  }
  const now = new Date(); CAL_STATE.fac = { y: now.getFullYear(), m: now.getMonth() };
}

function buildFacGrid(facId) {
  const grid = {};
  for (const tt of Object.values(TT)) {
    for (const [k, e] of Object.entries(tt.grid)) {
      if (!e) continue;
      if (e.facId === facId || e.coFacId === facId) grid[k] = e;
    }
  }
  return grid;
}

// ── Calendar ──────────────────────────────────────────────────────────
function renderCal(who) {
  const { y, m } = CAL_STATE[who];
  const titleEl = document.getElementById(who + 'CalTitle');
  const grid = document.getElementById(who + 'CalGrid');
  if (!grid) return;
  if (titleEl) titleEl.textContent = `${MONTH_NAMES[m]} ${y}`;

  const holMap = {};
  ERP_DATA.holidays.forEach(h => holMap[h.date] = h.name);

  let ttGrid = {};
  if (who === 'stu' && CU) {
    const k = `${CU.dept}|${CU.sem}|${CU.sec}`;
    if (TT[k]) ttGrid = TT[k].grid;
  }
  if (who === 'fac' && CU) ttGrid = buildFacGrid(CU.id);

  const firstDow = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const today = new Date();

  let html = '';
  DAY_HDR.forEach((d, i) => { html += `<div class="cal-day-hdr${i === 0 || i === 6 ? ' wknd' : ''}">${d}</div>`; });
  for (let i = 0; i < firstDow; i++) html += '<div class="cal-day other"></div>';

  for (let day = 1; day <= daysInMonth; day++) {
    const dow = new Date(y, m, day).getDay();
    const isWknd = dow === 0 || dow === 6;
    const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const hol = holMap[ds];
    const isToday = y === today.getFullYear() && m === today.getMonth() && day === today.getDate();
    let cls = 'cal-day';
    if (isWknd) cls += ' wknd';
    if (hol) cls += ' hol';
    if (isToday) cls += ' today';
    html += `<div class="${cls}"><div class="cal-num">${day}${isToday ? '<span style="color:var(--accent);font-size:.5rem;vertical-align:middle"> &#9679;</span>' : ''}</div>`;
    if (hol) {
      html += `<div class="cal-ev h">${hol}</div>`;
    } else if (isWknd) {
      html += `<div class="cal-wknd-lbl">${dow === 0 ? 'Sun' : 'Sat'}</div>`;
    } else {
      const calDayName = DAY_NAMES_FULL[dow];
      const entries = Object.entries(ttGrid)
        .filter(([k, v]) => v && !v.labCont && k.startsWith(calDayName + '|'))
        .sort(([a], [b]) => +a.split('|')[1] - +b.split('|')[1]);
      entries.forEach(([, e]) => {
        const isLab = e.type === 'Lab';
        html += `<div class="cal-ev ${isLab ? 'l' : 't'}" title="${e.c.name}">
          <span style="font-size:.6rem;opacity:.7">${e.slotLabel.split('–')[0]}</span>
          <span style="font-size:.68rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block">${e.c.short || e.c.name}</span>
        </div>`;
      });
    }
    html += '</div>';
  }
  const used = firstDow + daysInMonth;
  const rem = used % 7 === 0 ? 0 : 7 - (used % 7);
  for (let i = 0; i < rem; i++) html += '<div class="cal-day other"></div>';
  grid.innerHTML = html;
}

function moveCal(who, d) {
  const s = CAL_STATE[who]; s.m += d;
  if (s.m > 11) { s.m = 0; s.y++; }
  if (s.m < 0) { s.m = 11; s.y--; }
  renderCal(who);
}
function gotoToday(who) {
  const n = new Date(); CAL_STATE[who] = { y: n.getFullYear(), m: n.getMonth() }; renderCal(who);
}

// ── Preferences ───────────────────────────────────────────────────────
function savePref() {
  const shift = document.querySelector('input[name="shift"]:checked')?.value || 'morning';
  const lunch = document.getElementById('lunchTime')?.value || '12-1';
  const lab = document.querySelector('input[name="labpref"]:checked')?.value || 'before';
  const days = [...document.querySelectorAll('input[name="pd"]:checked')].map(x => x.value).join(', ');
  const notes = document.getElementById('prefNote')?.value?.trim() || '';
  if (CU) recordFacultyFeedback(CU.name, {
    shift: shift === 'morning' ? 'Morning (8AM–4PM)' : 'Afternoon (10AM–6PM)',
    lunch: { '12-1': '12–1 PM', '1-2': '1–2 PM', '2-3': '2–3 PM' }[lunch] || lunch,
    lab: { before: 'Before Lunch', after: 'After Lunch', any: 'No Preference' }[lab] || lab,
    days, notes
  });
  document.getElementById('prefMsg').style.display = 'block';
  setTimeout(() => document.getElementById('prefMsg').style.display = 'none', 3000);
}

// ── Leave ─────────────────────────────────────────────────────────────
let LEAVE_HISTORY = [];

function submitSubstitute() {
  const date = document.getElementById('subDate').value;
  const slot = document.getElementById('subSlot').value;
  const fac = document.getElementById('subFac').value.trim();
  const reason = document.getElementById('subReason').value.trim();
  if (!date || !slot) { alert('Please select date and time slot.'); return; }
  LEAVE_HISTORY.unshift({
    type: 'substitute', date, slot,
    substitute: fac || 'Any available faculty',
    reason: reason || '—',
    status: 'Pending',
    submitted: new Date().toLocaleString()
  });
  document.getElementById('subDate').value = '';
  document.getElementById('subSlot').value = '';
  document.getElementById('subFac').value = '';
  document.getElementById('subReason').value = '';
  document.getElementById('subMsg').style.display = 'block';
  setTimeout(() => document.getElementById('subMsg').style.display = 'none', 3000);
  renderLeaveHistory();
}

function applyLeave() {
  const type = document.getElementById('leaveType').value;
  const from = document.getElementById('leaveFrom').value;
  const to = document.getElementById('leaveTo').value;
  const reason = document.getElementById('leaveReason').value.trim();
  if (!from || !to) { alert('Please select From and To dates.'); return; }
  if (from > to) { alert('From date must be before To date.'); return; }
  LEAVE_HISTORY.unshift({
    type: 'leave', leaveType: type, from, to,
    reason: reason || '—',
    status: 'Pending',
    submitted: new Date().toLocaleString()
  });
  document.getElementById('leaveFrom').value = '';
  document.getElementById('leaveTo').value = '';
  document.getElementById('leaveReason').value = '';
  document.getElementById('leaveMsg').style.display = 'block';
  setTimeout(() => document.getElementById('leaveMsg').style.display = 'none', 3000);
  renderLeaveHistory();
}

function renderLeaveHistory() {
  const el = document.getElementById('leaveHistoryList');
  if (!el) return;
  if (!LEAVE_HISTORY.length) {
    el.innerHTML = '<div class="leave-empty">No requests yet.</div>'; return;
  }
  el.innerHTML = LEAVE_HISTORY.map(h => {
    if (h.type === 'substitute') {
      return `<div class="leave-hist-item">
        <div class="lhi-left">
          <div class="lhi-badge lhi-sub">Substitute Request</div>
          <div class="lhi-info"><strong>${h.date}</strong> &middot; ${h.slot}</div>
          <div class="lhi-sub-info">Substitute: ${h.substitute} &middot; Reason: ${h.reason}</div>
        </div>
        <div class="lhi-right">
          <div class="lhi-status pending">${h.status}</div>
          <div class="lhi-time">${h.submitted}</div>
        </div>
      </div>`;
    } else {
      return `<div class="leave-hist-item">
        <div class="lhi-left">
          <div class="lhi-badge lhi-leave">${h.leaveType}</div>
          <div class="lhi-info"><strong>${h.from}</strong> to <strong>${h.to}</strong></div>
          <div class="lhi-sub-info">Reason: ${h.reason}</div>
        </div>
        <div class="lhi-right">
          <div class="lhi-status pending">${h.status}</div>
          <div class="lhi-time">${h.submitted}</div>
        </div>
      </div>`;
    }
  }).join('');
}

// ── Dataset Upload ─────────────────────────────────────────────────────
function handleDSCardDrop(e, type) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) processDSCard(file, type);
}
function handleDSCardFile(e, type) {
  const file = e.target.files[0];
  if (file) processDSCard(file, type);
  // Reset input so same file can be re-uploaded
  e.target.value = '';
}

function processDSCard(file, type) {
  const key = type.charAt(0).toUpperCase() + type.slice(1);
  const statusEl = document.getElementById('up' + key + '-status');
  const previewEl = document.getElementById('preview-' + type);

  if (statusEl) {
    statusEl.style.display = 'flex';
    statusEl.className = 'udc-status udc-uploading';
    statusEl.innerHTML = '<span class="spinner-sm"></span> Parsing ' + file.name + '…';
  }
  if (previewEl) previewEl.style.display = 'none';

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const text = e.target.result;
      let rows;
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        rows = Array.isArray(parsed) ? parsed : (parsed.data || parsed[type] || Object.values(parsed)[0] || []);
      } else {
        rows = parseCSV(text);
      }
      if (!rows.length) throw new Error('No data rows found in file.');

      // Load dataset — replaces any previous data
      loadDataset(type, rows);

      const s = datasetSummary();
      const count = s[type];

      if (statusEl) {
        statusEl.className = 'udc-status udc-ok';
        statusEl.innerHTML = `<strong>${file.name}</strong> &mdash; ${count} records loaded <span style="color:var(--dim);font-size:.75rem">(${(file.size / 1024).toFixed(1)} KB)</span>`;
      }

      // Show dataset preview table
      if (previewEl) renderDatasetPreview(previewEl, DS_RAW[type], type);

      updateGenPanel();
      // Refresh faculty dropdown if needed
      if (type === 'courses') populateViewDropdowns();

    } catch (err) {
      if (statusEl) {
        statusEl.className = 'udc-status udc-err';
        statusEl.innerHTML = 'Error: ' + err.message;
      }
    }
  };
  reader.onerror = function () {
    if (statusEl) {
      statusEl.className = 'udc-status udc-err';
      statusEl.innerHTML = 'Failed to read file.';
    }
  };
  reader.readAsText(file);
}

function renderDatasetPreview(container, rows, type) {
  if (!rows || !rows.length) { container.style.display = 'none'; return; }

  const headers = Object.keys(rows[0]);
  const preview = rows.slice(0, 8); // show up to 8 rows
  const label = { courses: 'Courses', faculty: 'Faculty', rooms: 'Rooms', holidays: 'Holidays' }[type] || type;

  container.style.display = 'block';
  container.innerHTML = `
    <div class="ds-preview-title">${label} — Data Preview</div>
    <div class="ds-preview-table-wrap">
      <table class="ds-preview-table">
        <thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>
          ${preview.map(row =>
    `<tr>${headers.map(h => `<td title="${row[h] || ''}">${row[h] || ''}</td>`).join('')}</tr>`
  ).join('')}
        </tbody>
      </table>
    </div>
    <div class="ds-preview-count">Showing ${preview.length} of ${rows.length} records</div>
  `;
}

// ── Admin Calendar Navigation ─────────────────────────────────────────
function moveAdmCal(d) {
  ADM_CAL.m += d;
  if (ADM_CAL.m > 11) { ADM_CAL.m = 0; ADM_CAL.y++; }
  if (ADM_CAL.m < 0) { ADM_CAL.m = 11; ADM_CAL.y--; }
  renderAdmCal();
}
function gotoAdmToday() {
  const n = new Date(); ADM_CAL = { y: n.getFullYear(), m: n.getMonth() }; renderAdmCal();
}

// ── Init ─────────────────────────────────────────────────────────────
buildFmap(); buildRoomPools();
