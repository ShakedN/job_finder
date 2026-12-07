import { MongoMemoryServer } from 'mongodb-memory-server';

declare global {
  var __MONGO__: MongoMemoryServer | undefined;
}

/**
 * Starts one in-memory MongoDB for the whole e2e run. Env set here is inherited by the test
 * workers; `setup-env.ts` then gives each worker its own database on this server.
 */
export default async function globalSetup(): Promise<void> {
  const mongo = await MongoMemoryServer.create();
  globalThis.__MONGO__ = mongo;
  process.env.MONGO_BASE_URI = mongo.getUri();
}
