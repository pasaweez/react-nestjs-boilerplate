import { app } from './app.mjs';
const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: 'Quake Watch API', version: '0.1.0', description: 'Quake feed and watch areas.', contact: { name: 'Quake Watch maintainers', url: 'https://example.com/contact' } }, servers: [{ url: 'http://127.0.0.1:56410' }], tags: [{ name: 'quakes', description: 'Public quake data' }, { name: 'areas', description: 'Watch areas' }] });
process.stdout.write(JSON.stringify(doc, null, 2) + '\n');
