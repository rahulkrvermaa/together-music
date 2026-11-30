import mongoose from 'mongoose';

let dbConnected = false;
let hasConnected = false;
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
      hasConnected = true;
      dbConnected = true;
    });
    mongoose.connection.on('reconnected', () => {
      hasConnected = true;
      dbConnected = true;
      console.log('[DB] Reconnected to MongoDB Atlas');
    });
    mongoose.connection.on('disconnected', () => {
      dbConnected = false;
      console.warn('[DB] Disconnected from MongoDB Atlas');
    });
    mongoose.connection.on('error', (err) => {
      console.error('[DB] MongoDB error:', err?.name);
    });
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    hasConnected = true;
    dbConnected = true;
    console.log('[DB] Connected to MongoDB Atlas');
    return true;
  } catch (err) {
    console.error('[DB] MongoDB connection failed:', err.name);
    console.warn('[DB] Falling back to in-memory store.');
    dbConnected = false;
    return false;
  }
}

export function isDbConnected() {
  return dbConnected && mongoose.connection.readyState === 1;
}

// Keep rooms and libraries on the same store during a driver reconnect.
export function usePersistentStore() {
  if (isDbConnected()) return true;
  if (hasConnected) {
    throw Object.assign(new Error('Database reconnecting. Try again shortly.'), { status: 503 });
  }
  return false;
}
