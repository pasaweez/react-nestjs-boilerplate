import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { apiExamples } from './examples.ts';
import { Jobs } from './jobs/jobs.ts';
import { relayOutboxJob } from './outbox/outbox.jobs.ts';

const config = loadConfig();
const app = await createApp(config);
app.enableShutdownHooks();
await app.listen(config.PORT, config.HOST);
// Not awaited: the app serves requests while Redis is down.
void app
  .get(Jobs)
  .start(app, config.REDIS_URL, [relayOutboxJob, ...apiExamples.jobs]);
