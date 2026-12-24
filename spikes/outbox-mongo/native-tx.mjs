// Item 4b: the server's own error for a transaction on standalone (bypasses Prisma's P2031 pre-check). Env: STANDALONE_URL, RS_URL.
import { PrismaClient } from '@prisma/client';
const out = {};
for (const [name, url] of [['standalone', process.env.STANDALONE_URL], ['replica_set', process.env.RS_URL]]) {
  const p = new PrismaClient({ datasourceUrl: url });
  const runs = [];
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await p.$runCommandRaw({ insert: 'Biz', documents: [{ name: `native-${name}-${i}` }], txnNumber: { $numberLong: '1' }, startTransaction: true, autocommit: false });
      runs.push({ ok: r.ok }); // not committed: the session is abandoned
    } catch (e) { runs.push({ ok: false, message: e.meta?.message ?? e.message }); }
  }
  out[name] = runs; await p.$disconnect();
}
console.log(JSON.stringify(out, null, 1));
