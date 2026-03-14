// ══════════════════════════════════════════════════════════════════
//  A-ERP — MongoDB Atlas Connection
// ══════════════════════════════════════════════════════════════════

'use strict';

const { MongoClient } = require('mongodb');

let client = null;
let db = null;

async function connect() {
  if (db) return db; // already connected

  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<username>')) {
    throw new Error(
      'MONGODB_URI is not configured. ' +
      'Copy server/.env.example to server/.env and fill in your Atlas credentials.'
    );
  }

  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 10000,
  });

  await client.connect();
  db = client.db(process.env.DB_NAME || 'aerp_db');
  console.log(`[DB] Connected to MongoDB Atlas — database: "${db.databaseName}"`);
  return db;
}

async function getDb() {
  if (!db) await connect();
  return db;
}

async function close() {
  if (client) {
    await client.close();
    client = null;
    db = null;
    console.log('[DB] Connection closed.');
  }
}

module.exports = { connect, getDb, close };
