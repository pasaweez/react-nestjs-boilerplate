// Quake Watch MCP server, official TS SDK v2 (@modelcontextprotocol/server).
// MODE=stdio (default) or MODE=http (PORT, optional MCP_TOKEN for bearer auth).
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import * as z from 'zod/v4';
import { McpServer, ResourceTemplate, createMcpHandler, requireBearerAuth } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { toNodeHandler } from '@modelcontextprotocol/node';

const db = new DatabaseSync(process.env.DB_PATH ?? new URL('../data/quakes.db', import.meta.url).pathname);

function distKm(lat1, lon1, lat2, lon2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

function buildServer() {
  const server = new McpServer({ name: 'quake-watch', version: '0.1.0' });
  server.registerTool('quakes_near', {
    description: 'List quakes within radiusKm of a point with magnitude >= minMag',
    inputSchema: z.object({
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
      radiusKm: z.number().positive().max(20000),
      minMag: z.number().min(0).max(10).default(0),
    }),
  }, async ({ lat, lon, radiusKm, minMag }) => {
    const rows = db.prepare('SELECT * FROM quakes WHERE mag >= ?').all(minMag)
      .map((q) => ({ ...q, distanceKm: Math.round(distKm(lat, lon, q.lat, q.lon)) }))
      .filter((q) => q.distanceKm <= radiusKm).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 20);
    return { content: [{ type: 'text', text: JSON.stringify(rows) }] };
  });
  server.registerTool('add_watch_area', {
    description: 'Save a watch area; alerts fire for quakes inside it',
    inputSchema: z.object({
      name: z.string().min(1).max(80),
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
      radiusKm: z.number().min(1).max(500),
      minMagnitude: z.number().min(0).max(10),
    }),
  }, async (a) => {
    const r = db.prepare('INSERT INTO watch_areas(name,lat,lon,radius_km,min_magnitude) VALUES (?,?,?,?,?)')
      .run(a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude);
    return { content: [{ type: 'text', text: JSON.stringify({ id: Number(r.lastInsertRowid), ...a }) }] };
  });
  server.registerResource('quake', new ResourceTemplate('quake://{id}', { list: undefined }),
    { title: 'Quake', description: 'One quake by id', mimeType: 'application/json' },
    async (uri, { id }) => {
      const q = db.prepare('SELECT * FROM quakes WHERE id = ?').get(String(id));
      if (!q) throw new Error(`quake ${id} not found`);
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(q) }] };
    });
  return server;
}

if ((process.env.MODE ?? 'stdio') === 'stdio') {
  await buildServer().connect(new StdioServerTransport());
} else {
  const handler = toNodeHandler(createMcpHandler(buildServer));
  const token = process.env.MCP_TOKEN;
  const gate = token ? requireBearerAuth({
    verifier: { verifyAccessToken: async (t) => {
      if (t !== token) throw new Error('bad token');
      return { token: t, clientId: 'spike', scopes: ['mcp'], expiresAt: Math.floor(Date.now() / 1000) + 3600 };
    } },
    requiredScopes: ['mcp'],
  }) : null;
  createServer(async (req, res) => {
    if (gate) {
      const auth = await gate(new Request('http://x' + req.url, { headers: req.headers }));
      if (auth instanceof Response) { res.writeHead(auth.status, Object.fromEntries(auth.headers)); return res.end(await auth.text()); }
    }
    void handler(req, res);
  }).listen(Number(process.env.PORT ?? 56401), '127.0.0.1');
}
