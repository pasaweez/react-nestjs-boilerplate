import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const config = loadConfig();
const app = await createApp(config);
app.enableShutdownHooks();
await app.listen(config.EVENTS_PORT, config.EVENTS_HOST);
