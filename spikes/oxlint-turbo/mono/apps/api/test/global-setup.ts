// Starts one Mongo replica-set container when DB_TYPE=mongodb. Fixed name and host port (parallel-run rules).
import {
  MongoDBContainer,
  type StartedMongoDBContainer,
} from '@testcontainers/mongodb';

let c: StartedMongoDBContainer | undefined;
export async function setup() {
  if (process.env.DB_TYPE !== 'mongodb') return;
  c = await new MongoDBContainer('mongo:7')
    .withName('tool-mongo-ts')
    .withExposedPorts({ container: 27017, host: 56520 })
    .start();
  process.env.MONGO_URL = c.getConnectionString();
}
export async function teardown() {
  await c?.stop();
}
