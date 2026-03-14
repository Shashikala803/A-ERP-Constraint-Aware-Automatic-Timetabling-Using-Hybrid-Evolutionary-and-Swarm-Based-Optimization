// ══════════════════════════════════════════════════════════════════
//  A-ERP — Express API Server
//  Persists generated timetable data to MongoDB Atlas
//
//  Endpoints:
//    POST   /api/timetables/save       — save a full generation result
//    GET    /api/timetables            — list all saved generations
//    GET    /api/timetables/:id        — fetch one generation by id
//    DELETE /api/timetables/:id        — delete a generation
//    GET    /api/timetables/:id/export — export as CSV text
//    GET    /api/health                — health check + DB status
// ══════════════════════════════════════════════════════════════════

'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { ObjectId } = require('mongodb');
const { connect, getDb, close } = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;

// ── Middleware ────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || 'http://localhost:5500',
  methods: ['GET', 'POST', 'DELETE'],
}));
app.use(express.json({ limit: '10mb' })); // timetable payloads can be large

// ── API key guard (for write/delete routes) ───────────────────────
function requireSecret(req, res, next) {
  const key = req.headers['x-api-secret'] || req.query.secret;
  if (!process.env.API_SECRET || key === process.env.API_SECRET) {
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized — invalid API secret.' });
}

// ════════════════════════════════════════════════════════════════
//  ROUTES
// ════════════════════════════════════════════════════════════════

// ── Health check ─────────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  try {
    const db = await getDb();
    const ping = await db.command({ ping: 1 });
    res.json({
      status: 'ok',
      database: db.databaseName,
      atlas: ping.ok === 1 ? 'connected' : 'error',
      time: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({ status: 'error', message: err.message });
  }
});

// ── Save a full generation result ─────────────────────────────────
// Body: { label, generatedAt, stats, timetables, datasets }
app.post('/api/timetables/save', requireSecret, async (req, res) => {
  try {
    const { label, generatedAt, stats, timetables, datasets } = req.body;

    if (!timetables || typeof timetables !== 'object') {
      return res.status(400).json({ error: 'Missing or invalid "timetables" field.' });
    }

    const db = await getDb();
    const col = db.collection(process.env.COLLECTION_TIMETABLES || 'timetables');

    // Build the document stored in Atlas
    const doc = {
      label: label || `Generation ${new Date().toLocaleString()}`,
      generatedAt: generatedAt ? new Date(generatedAt) : new Date(),
      savedAt: new Date(),
      stats: stats || {},
      // Store each section timetable as an array entry for easier querying
      sections: Object.entries(timetables).map(([key, tt]) => ({
        key,
        dept: tt.dept,
        sem: tt.sem,
        sec: tt.sec,
        grid: tt.grid,        // full slot map
        sessionCount: Object.values(tt.grid).filter(e => e && !e.labCont).length,
      })),
      // Summary of datasets used
      datasets: {
        courses: datasets?.courses || 0,
        faculty: datasets?.faculty || 0,
        rooms: datasets?.rooms || 0,
        holidays: datasets?.holidays || 0,
      },
    };

    const result = await col.insertOne(doc);
    console.log(`[DB] Saved timetable generation: ${result.insertedId} (${doc.sections.length} sections)`);

    res.status(201).json({
      message: 'Timetable saved successfully.',
      id: result.insertedId,
      sections: doc.sections.length,
      savedAt: doc.savedAt,
    });
  } catch (err) {
    console.error('[DB] Save error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── List all saved generations (summary only, no grid data) ───────
app.get('/api/timetables', async (req, res) => {
  try {
    const db = await getDb();
    const col = db.collection(process.env.COLLECTION_TIMETABLES || 'timetables');

    const docs = await col.find(
      {},
      {
        projection: {
          label: 1,
          generatedAt: 1,
          savedAt: 1,
          stats: 1,
          datasets: 1,
          'sections.key': 1,
          'sections.dept': 1,
          'sections.sem': 1,
          'sections.sec': 1,
          'sections.sessionCount': 1,
        }
      }
    ).sort({ savedAt: -1 }).limit(50).toArray();

    res.json({ count: docs.length, generations: docs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Fetch a single generation (full grid data) ────────────────────
app.get('/api/timetables/:id', async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid ID format.' });
    }
    const db = await getDb();
    const col = db.collection(process.env.COLLECTION_TIMETABLES || 'timetables');
    const doc = await col.findOne({ _id: new ObjectId(req.params.id) });

    if (!doc) return res.status(404).json({ error: 'Timetable generation not found.' });
    res.json(doc);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Delete a generation ───────────────────────────────────────────
app.delete('/api/timetables/:id', requireSecret, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid ID format.' });
    }
    const db = await getDb();
    const col = db.collection(process.env.COLLECTION_TIMETABLES || 'timetables');
    const result = await col.deleteOne({ _id: new ObjectId(req.params.id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Timetable not found.' });
    }
    res.json({ message: 'Timetable deleted.', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Export a generation as CSV ────────────────────────────────────
app.get('/api/timetables/:id/export', async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid ID format.' });
    }
    const db = await getDb();
    const col = db.collection(process.env.COLLECTION_TIMETABLES || 'timetables');
    const doc = await col.findOne({ _id: new ObjectId(req.params.id) });
    if (!doc) return res.status(404).json({ error: 'Not found.' });

    let csv = 'Department,Semester,Section,Day,Time,Course,Type,Faculty,Room\n';
    for (const section of doc.sections) {
      for (const [, e] of Object.entries(section.grid)) {
        if (!e || e.labCont) continue;
        csv += [
          section.dept, section.sem, section.sec,
          e.day,
          `"${e.slotLabel}"`,
          `"${e.c?.name || ''}"`,
          e.type,
          `"${e.facId}"`,
          e.room,
        ].join(',') + '\n';
      }
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="timetable_${req.params.id}.csv"`);
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ════════════════════════════════════════════════════════════════
//  START SERVER
// ════════════════════════════════════════════════════════════════

async function start() {
  try {
    await connect(); // verify DB is reachable before accepting requests
    app.listen(PORT, () => {
      console.log(`\n[Server] A-ERP v3 API running on http://localhost:${PORT}`);
      console.log(`[Server] Health: http://localhost:${PORT}/api/health`);
      console.log(`[Server] ENV:    ${process.env.NODE_ENV || 'development'}\n`);
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err.message);
    console.error('[Server] Check your MONGODB_URI in server/.env');
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', async () => { await close(); process.exit(0); });
process.on('SIGTERM', async () => { await close(); process.exit(0); });

start();
