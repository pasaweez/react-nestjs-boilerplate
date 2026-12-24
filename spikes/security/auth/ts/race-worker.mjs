// worker_threads worker: opens its own connection to the shared file DB and calls refresh() with the given token.
import { parentPort, workerData } from 'node:worker_threads';
import { Auth } from './auth.mjs';
const a = new Auth({ privateKey: workerData.priv, publicKey: workerData.pub, db: workerData.db });
parentPort.postMessage('ready');
parentPort.once('message', async () => {
  try { const r = await a.refresh(workerData.token); parentPort.postMessage({ ok: true, refresh: r.refresh }); }
  catch (e) { parentPort.postMessage({ ok: false, err: e.message }); }
});
