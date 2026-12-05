import './env.js';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { classifyMongoUri } from './mongoUri.js';

let memoryServer;

export async function connectDb({ allowMemory = true } = {}) {
  const info = classifyMongoUri(undefined, process.env);
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(info.uri, {
      serverSelectionTimeoutMS: info.local ? 4000 : 15000,
    });
    console.log(`MongoDB connected (${info.scheme}, ${info.source}) ${info.hosts.join(', ')} / ${info.database}`);
    return { mode: info.scheme === 'srv' ? 'atlas' : 'server', ...info };
  } catch (error) {
    if (!allowMemory || !info.local) {
      console.error(`Could not connect to MongoDB at ${info.hosts.join(', ')}: ${error?.name || ''} ${String(error?.message || '').replace(/mongodb(\+srv)?:\/\/\S+/g, 'mongodb://***')}`);
      throw error;
    }
    console.warn(`MongoDB is not running at ${info.hosts.join(', ')}.`);
    console.warn('Starting an embedded MongoDB for this process. Data resets when the API stops.');
    console.warn('For saved data, start MongoDB or set MONGO_URI (or MONGODB_URI) to an Atlas mongodb+srv URI.');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri('finova');
    await mongoose.connect(uri);
    return { mode: 'memory', uri, scheme: 'memory', hosts: ['memory'], local: true };
  }
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
