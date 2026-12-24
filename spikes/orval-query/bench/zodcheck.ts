// Compare orval-generated zod (CreateAreaBody, ListStationsQueryParams) with the backend zod (contracts) on the validation spike's 28 body cases + query cases.
import { writeFileSync } from 'node:fs';
import { cases, normPath } from './cases';
import { WatchAreaInput, StationsQuery } from '../contracts/index.js';
import { CreateAreaBody, ListStationsQueryParams } from '../gen/zod/endpoints/index.zod';

const rows: any[] = [];
for (const [id, payload, expectPath] of cases) {
  const be = WatchAreaInput.safeParse(payload), og = CreateAreaBody.safeParse(payload);
  const paths = (r: any) => (r.success ? [] : r.error.issues.map((i: any) => normPath(i.path)));
  rows.push({ id, expected: expectPath === null ? 'valid' : 'invalid', backend: be.success ? 'valid' : 'invalid', orval: og.success ? 'valid' : 'invalid',
    agree: be.success === og.success, backendPaths: paths(be), orvalPaths: paths(og) });
}
const qcases: [string, any][] = [
  ['minPm25=50&page=2', { minPm25: '50', page: '2' }], ['none', {}], ['minPm25= (empty)', { minPm25: '' }], ['page=1.5', { page: '1.5' }],
  ['minPm25=abc', { minPm25: 'abc' }], ['page=0', { page: '0' }], ['district empty', { district: '' }], ['numbers as numbers', { minPm25: 50, page: 2 }],
];
for (const [id, q] of qcases) {
  const be = StationsQuery.safeParse(q), og = ListStationsQueryParams.safeParse(q);
  rows.push({ id: 'query: ' + id, backend: be.success ? 'valid' : 'invalid', orval: og.success ? 'valid' : 'invalid', agree: be.success === og.success });
}
const body = rows.filter((r) => !r.id.startsWith('query'));
const agree = rows.filter((r) => r.agree).length;
const summary = { total: rows.length, agree, bodyTotal: body.length, bodyAgree: body.filter((r) => r.agree).length, disagreements: rows.filter((r) => !r.agree), rows };
writeFileSync('results/zod-agreement.json', JSON.stringify(summary, null, 1));
console.log(`agree ${agree}/${rows.length} (body ${summary.bodyAgree}/${summary.bodyTotal})`);
for (const d of summary.disagreements) console.log('DISAGREE', d.id, 'backend=', d.backend, 'orval=', d.orval);
