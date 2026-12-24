import { MongoDBContainer } from '@testcontainers/mongodb';
export default async function () {
  if (process.env.DB_TYPE !== 'mongodb') return;
  const c = await new MongoDBContainer('mongo:7')
    .withName('tool-mongo-ts')
    .withExposedPorts({ container: 27017, host: 56520 })
    .start();
  process.env.MONGO_URL = c.getConnectionString();
  globalThis.__MONGO__ = c;
}
