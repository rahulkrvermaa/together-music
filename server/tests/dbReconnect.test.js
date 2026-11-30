import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB, usePersistentStore } from '../config/db.js';

test('room storage stays on MongoDB across a driver reconnect', async () => {
  const previousUri = process.env.MONGODB_URI;
  const connect = mongoose.connect;
  const connection = mongoose.connection;
  const previousState = connection.readyState;
  try {
    process.env.MONGODB_URI = 'mongodb://localhost/test';
    mongoose.connect = async () => { connection.readyState = 1; };
    assert.equal(usePersistentStore(), false);
    await connectDB();
    assert.equal(usePersistentStore(), true);
    connection.readyState = 0;
    assert.throws(usePersistentStore, { status: 503 });
    connection.readyState = 1;
    connection.emit('reconnected');
    assert.equal(usePersistentStore(), true);
  } finally {
    mongoose.connect = connect;
    connection.readyState = previousState;
    if (previousUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previousUri;
  }
});
