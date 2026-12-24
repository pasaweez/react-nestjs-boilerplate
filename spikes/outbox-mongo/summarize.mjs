// Builds results/outbox-mongo.json from raw/*.json. Usage: node summarize.mjs <out path>
import fs from 'node:fs';
const cases = JSON.parse(fs.readFileSync('raw/cases.json')), race = JSON.parse(fs.readFileSync('raw/race.json')), nat = JSON.parse(fs.readFileSync('raw/native-tx.json'));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const raceSummary = race.map((c) => ({ receiver_delay_ms: c.receiver_delay_ms, db: c.db, variant: c.label, events: c.events, runs: c.runs.length,
  duplicate_sends_per_run: c.runs.map((r) => r.duplicate_sends), ids_sent_more_than_once_per_run: c.runs.map((r) => r.ids_sent_more_than_once),
  all_delivered: c.runs.every((r) => r.delivered === c.events && r.distinct_ids === c.events), median_run_ms: med(c.runs.map((r) => r.ms)), worker_errors: c.runs.flatMap((r) => r.worker_err), nonzero_exit: c.runs.some((r) => r.worker_exit.some((x) => x !== 0)) }));
const R = cases.results;
const out = {
  date: '2026-12-20',
  versions: { node: process.version, prisma: '6.19.3', '@prisma/client': '6.19.3', standardwebhooks: '1.4.2', mongo_image: 'mongo:8 (mongod v8.3.18)', sqlite: 'node:sqlite (SQLite 3.x bundled in Node 24.20.0)' },
  crash_cases_mongo: {
    case1a_kill_after_biz_write_before_outbox_write: R.case1a.map((r) => ({ run: r.run, killed: r.exit, biz: r.after_1500ms.biz, outbox: r.after_1500ms.outbox })),
    case1b_kill_after_both_writes_before_commit: R.case1b.map((r) => ({ run: r.run, killed: r.exit, biz: r.after_1500ms.biz, outbox: r.after_1500ms.outbox })),
    case2_kill_after_commit_fresh_worker: R.case2.map((r) => ({ run: r.run, after_kill: r.after_kill, sends: r.hits, side_effects: r.after_worker.effects, status: r.status })),
    case3_kill9_after_send_before_mark: R.case3.map((r) => ({ run: r.run, after_crash: r.after_crash, resend_after_ms: r.resend_after_ms, sends_total: r.hits, side_effects: r.effects, status: r.status })),
    case3b_10_concurrent_same_webhook_id: R.case3b.map((r) => ({ run: r.run, http_codes: r.codes, side_effects: r.effects, processed_rows: r.processed_rows, duplicates_answered: r.duplicates, write_conflict_retries: r.write_conflict_retries, errors: r.errors })),
  },
  standalone_vs_replica_set: { prisma_standalone_runs: cases.standalone, docs_left_on_standalone: cases.standalone_docs_left, native_runCommandRaw_tx: nat },
  race_two_workers_200_events: raceSummary,
};
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + '\n');
console.log(raceSummary.map((r) => [r.receiver_delay_ms, r.db, r.variant, r.duplicate_sends_per_run.join('/'), r.all_delivered, r.median_run_ms, r.nonzero_exit, r.worker_errors.length].join(' | ')).join('\n'));
