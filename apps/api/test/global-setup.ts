import { MongoMemoryServer } from 'mongodb-memory-server';

declare global {
  var __MONGO__: MongoMemoryServer | undefined;
}

/**
 * Starts one in-memory MongoDB for the whole e2e run. Env set here is inherited by the test
 * workers, so ConfigModule sees a valid MONGO_URI when AppModule is imported.
 */
export default async function globalSetup(): Promise<void> {
  const mongo = await MongoMemoryServer.create();
  globalThis.__MONGO__ = mongo;
  process.env.MONGO_URI = mongo.getUri('jobradar-e2e');
}
