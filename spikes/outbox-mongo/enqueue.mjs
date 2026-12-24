// Child process for crash cases 1 and 2. SCENARIO: in-tx-mid | in-tx | after-commit. The parent kill -9s it on the printed marker.
import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
const { SCENARIO, MSG_ID } = process.env;
const hang = () => new Promise(() => setInterval(() => {}, 1000));
await p.$connect();
console.log('READY');
await p.$transaction(async (tx) => {
  await tx.biz.create({ data: { name: MSG_ID } });
  if (SCENARIO === 'in-tx-mid') { console.log('IN_TX'); await hang(); }
  await tx.outbox.create({ data: { msgId: MSG_ID, body: JSON.stringify({ n: MSG_ID }), seq: 1 } });
  if (SCENARIO === 'in-tx') { console.log('IN_TX'); await hang(); }
});
console.log('COMMITTED');
await hang(); // parent kills us here, before any worker ran
