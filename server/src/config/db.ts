import mongoose from 'mongoose';
import { env } from './env.js';

let supportsTransactions = false;

export function dbSupportsTransactions(): boolean {
  return supportsTransactions;
}

export async function connectDB(uri = env.MONGODB_URI): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  // Detect replica set / mongos support for multi-document transactions.
  // Standalone local MongoDB still uses atomic conditional updates for oversell protection.
  try {
    const admin = mongoose.connection.db?.admin();
    const hello = await admin?.command({ hello: 1 });
    supportsTransactions = Boolean(hello && (hello.setName || hello.msg === 'isdbgrid'));
  } catch {
    supportsTransactions = false;
  }

  console.log(
    `[DB] Connected to MongoDB (${conn.connection.name}) | transactions=${supportsTransactions ? 'enabled' : 'atomic-fallback'}`
  );
  return conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}

export async function withOptionalTransaction<T>(
  fn: (session?: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  if (!supportsTransactions) {
    return fn(undefined);
  }
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
