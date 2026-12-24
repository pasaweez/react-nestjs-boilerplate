// usage: node cluster.mjs <workers> <entry.js>   (cwd = server dir). Primary forks N workers that import the entry.
import cluster from 'node:cluster';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [n, entry] = [Number(process.argv[2]), process.argv[3]];
if (cluster.isPrimary) {
  for (let i = 0; i < n; i++) cluster.fork();
  cluster.on('exit', () => process.exit(1));
} else {
  await import(pathToFileURL(path.resolve(entry)).href);
}
