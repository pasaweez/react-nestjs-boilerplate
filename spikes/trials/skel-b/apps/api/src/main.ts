import { createDb } from '@rnb/db';
import { buildApp } from './app';
import { config } from './config';

await buildApp(createDb(config.dbFile)).listen({ port: config.port });
