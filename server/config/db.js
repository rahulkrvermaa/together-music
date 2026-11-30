import mongoose from 'mongoose';

let dbConnected = false;
let listenersRegistered = false;

export async function connectDB() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    console.warn('[DB] MONGODB_URI not set. Running with in-memory store (data will not persist across restarts).');
    dbConnected = false;
    return false;
  }

  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on('connected', () => {
      dbConnected = true;
    });
    mongoose.connection.on('reconnected', () => {
      dbConnected = true;
      console.log('[DB] Reconnected to MongoDB Atlas');
    });
    mongoose.connection.on('disconnected', () => {
      dbConnected = false;
      console.warn('[DB] Disconnected from MongoDB Atlas');
    });
    mongoose.connection.on('error', (err) => {
      console.error('[DB] MongoDB error:', err?.message || err);
    });
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    dbConnected = true;
    console.log('[DB] Connected to MongoDB Atlas');
    return true;
  } catch (err) {
    console.error('[DB] MongoDB connection failed:', err.message);
    console.warn('[DB] Falling back to in-memory store.');
    dbConnected = false;
    return false;
  }
}

export function isDbConnected() {
  return dbConnected && mongoose.connection.readyState === 1;
}
