// CLI used by the cross-language driver: reads JSON on stdin.
//  sign   {impl, secrets[], id, ts, body} -> prints signature header
//  verify {impl, secrets[], headers, body} -> exit 0 ok, 1 rejected (message on stderr)
import { IMPLS } from './lib.mjs';
const input = JSON.parse(await new Promise((r) => { let s = ''; process.stdin.on('data', (c) => (s += c)); process.stdin.on('end', () => r(s)); }));
const body = Buffer.from(input.body, 'utf8');
if (process.argv[2] === 'sign') process.stdout.write(IMPLS[input.impl].sign(input.secrets, input.id, input.ts, body));
else { try { IMPLS[input.impl].verify(input.secrets, input.headers, body); } catch (e) { process.stderr.write(e.message); process.exit(1); } }
