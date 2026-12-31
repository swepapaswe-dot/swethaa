const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');

let memoryServer = null;

function resolveLocalDbPath() {
  if (process.env.LOCAL_DB_PATH && process.env.LOCAL_DB_PATH.trim()) {
    return path.resolve(process.env.LOCAL_DB_PATH.trim());
  }
  // Store outside OneDrive to prevent file-locking and slow WiredTiger startup on Windows
  const baseDir = process.env.LOCALAPPDATA || os.homedir();
  return path.join(baseDir, 'CorpFlow', 'mongodb');
}

async function startEmbeddedMongo() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const dbPath = resolveLocalDbPath();
  const launchTimeout = Math.max(15000, Number(process.env.LOCAL_DB_LAUNCH_TIMEOUT_MS) || 60000);

  fs.mkdirSync(dbPath, { recursive: true });

  // Remove stale zero-byte lock file only if a previous hard crash left one behind
  const lockFile = path.join(dbPath, 'mongod.lock');
  if (fs.existsSync(lockFile)) {
    try {
      const stat = fs.statSync(lockFile);
      if (stat.size === 0) fs.unlinkSync(lockFile);
    } catch (_err) {
      // Ignore if actively held by another running mongod
    }
  }

  console.log(`[DB] Starting local persistent MongoDB at: ${dbPath}`);
  memoryServer = await MongoMemoryServer.create({
    instance: {
      dbName: 'corpflow',
      dbPath,
      storageEngine: 'wiredTiger',
      launchTimeout,
      args: ['--quiet']
    }
  });

  const uri = memoryServer.getUri('corpflow');
  console.log('[DB] Local persistent MongoDB started successfully.');
  return uri;
}

async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/corpflow';
  const forceLocal = process.env.USE_LOCAL_DB === 'true';

  mongoose.set('strictQuery', true);

  if (forceLocal) {
    const embeddedUri = await startEmbeddedMongo();
    await mongoose.connect(embeddedUri, { serverSelectionTimeoutMS: 15000 });
    console.log(`[DB] Connected to embedded MongoDB: ${mongoose.connection.name}`);
    return { connection: mongoose.connection, isEmbedded: true };
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 3000
    });
    console.log(`[DB] Connected to MongoDB: ${mongoose.connection.name}`);
    return { connection: mongoose.connection, isEmbedded: false };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`[DB] Could not connect to ${mongoUri} (${err.message}). Falling back to local persistent MongoDB...`);
      const embeddedUri = await startEmbeddedMongo();
      await mongoose.connect(embeddedUri, { serverSelectionTimeoutMS: 15000 });
      console.log(`[DB] Connected to embedded MongoDB: ${mongoose.connection.name}`);
      return { connection: mongoose.connection, isEmbedded: true };
    }
    throw err;
  }
}

async function stopDB() {
  try {
    await mongoose.disconnect();
  } catch (_err) {}
  if (memoryServer) {
    try {
      await memoryServer.stop();
    } catch (_err) {}
    memoryServer = null;
  }
}

module.exports = { connectDB, stopDB, resolveLocalDbPath };
