import mongoose from 'mongoose';

export function configureMongoose(nodeEnv = process.env.NODE_ENV) {
  mongoose.set('strict', 'throw');
  mongoose.set('strictQuery', true);
  mongoose.set('autoIndex', nodeEnv !== 'production');
}

export async function connectDatabase(uri, options = {}) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB.');
  }
  configureMongoose(options.nodeEnv);
  await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
    ...options.mongooseOptions,
  });
  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function checkDatabaseReady() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
