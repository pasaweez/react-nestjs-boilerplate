// Shared: signing sender helper + receiver (count-only, or Mongo dedup via Prisma tx).
import http from 'node:http';
import crypto from 'node:crypto';
import { Webhook } from 'standardwebhooks';

export const newSecret = () => 'whsec_' + crypto.randomBytes(32).toString('base64'); // runtime only

export async function send(url, secret, msgId, body) {
  const ts = new Date();
  const sig = new Webhook(secret).sign(msgId, ts, body);
  const r = await fetch(url, {
    method: 'POST', body, signal: AbortSignal.timeout(5000),
    headers: { 'content-type': 'application/json', 'webhook-id': msgId, 'webhook-timestamp': String(Math.floor(ts / 1000)), 'webhook-signature': sig },
  });
  await r.arrayBuffer();
  return r.status;
}

// prisma = null -> count-only receiver (used for the race tests). prisma = client -> unique index on webhookId,
// insert + side effect in ONE $transaction.
export function startReceiver({ secret, port, prisma = null, delayMs = 0 }) {
  const hits = new Map(); // webhook-id -> number of HTTP requests that passed signature verification
  const stats = { requests: 0, rejected: 0, applied: 0, duplicates: 0, writeConflictRetries: 0, errors: [] };
  const wh = new Webhook(secret);
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      stats.requests++;
      const body = Buffer.concat(chunks);
      try { wh.verify(body, req.headers, { jsonParse: false }); } catch (e) { stats.rejected++; res.writeHead(401); return res.end(); }
      const id = req.headers['webhook-id'];
      hits.set(id, (hits.get(id) ?? 0) + 1);
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      if (prisma) {
        for (let i = 0; i < 8; i++) {
          try {
            await prisma.$transaction(async (tx) => {
              await tx.processed.create({ data: { webhookId: id } });
              await tx.effect.create({ data: { webhookId: id, body: body.toString() } });
            });
            stats.applied++; break;
          } catch (e) {
            if (e.code === 'P2002') { stats.duplicates++; break; } // unique index hit: already processed -> still answer 2xx
            if (e.code === 'P2034') { stats.writeConflictRetries++; continue; } // Mongo write conflict between two tx: retry, then P2002
            stats.errors.push(`${e.code ?? ''} ${String(e.message).split('\n').slice(-2).join(' ')}`.slice(0, 300));
            res.writeHead(500); return res.end();
          }
        }
      }
      res.writeHead(200); res.end('ok');
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({
    url: `http://127.0.0.1:${port}/hook`, hits, stats,
    close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }),
  })));
}
