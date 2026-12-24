"""Merge raw results into results/websocket-2026-12-20.json. Run: python3 -I results.py"""
import json, glob, statistics as st, collections, pathlib
HERE = pathlib.Path(__file__).resolve().parent; RAW = HERE.parent / 'results-raw'; OUT = HERE.parents[3] / 'results' / 'websocket-2026-12-20.json'
def agg(prefix):
    runs = collections.defaultdict(list)
    for f in sorted(RAW.glob(f'{prefix}-*-r*.json')):
        d = json.load(open(f)); d['_file'] = f.name; runs[f"{d['impl']}-{d['adapter']}"].append(d)
    out = {}
    for k, rs in runs.items():
        ok = [r for r in rs if 'error' not in r]
        g = lambda fn: [fn(r) for r in ok]
        m = {
          'connect_p50_ms': g(lambda r: r['connect_ms']['p50']), 'connect_p99_ms': g(lambda r: r['connect_ms']['p99']),
          'lat_p50_ms': g(lambda r: r['latency_ms']['p50']), 'lat_p95_ms': g(lambda r: r['latency_ms']['p95']), 'lat_p99_ms': g(lambda r: r['latency_ms']['p99']), 'lat_max_ms': g(lambda r: r['latency_ms']['max']),
          'messages_expected': g(lambda r: r['messages']['expected']), 'lost': g(lambda r: r['messages']['lost']), 'duplicates': g(lambda r: r['messages']['duplicates']),
          'server_cpu_pct_A': g(lambda r: r['server'][0]['cpu_pct_of_one_core']), 'server_cpu_pct_B': g(lambda r: r['server'][1]['cpu_pct_of_one_core']),
          'server_rss_max_MB_A': g(lambda r: r['server'][0]['rss_max_MB']), 'server_rss_max_MB_B': g(lambda r: r['server'][1]['rss_max_MB']),
          'idle_rss_MB_A': g(lambda r: r['idle_rss_MB'][0]),
          'generator_cpu_pct': g(lambda r: r['generator']['cpu_pct_of_one_core']), 'generator_loop_p99_ms': g(lambda r: r['generator']['loop_delay_ms']['p99']), 'generator_loop_max_ms': g(lambda r: r['generator']['loop_delay_ms']['max']),
          'loadavg1_before': g(lambda r: r['load_before'][0]), 'loadavg1_after': g(lambda r: r['load_after'][0]),
          'errors': g(lambda r: r['error_count']), 'connect_fail': g(lambda r: r['connect_fail']), 'cross_ready_ms': g(lambda r: r['cross_ready_ms']),
        }
        out[k] = {'runs_ok': len(ok), 'runs_failed': len(rs) - len(ok), 'files': [r['_file'] for r in rs], 'per_run': m,
                  'median_of_runs': {a: round(st.median(v), 2) for a, v in m.items() if v}, 'min_max_of_runs': {a: [round(min(v), 2), round(max(v), 2)] for a, v in m.items() if v}}
    return out
chk = {}
for f in sorted(RAW.glob('correct-*.json')):
    d = json.load(open(f)); c = d['checks']; s3 = c['1_S3_auth']; k = f.stem.replace('correct-', '')
    chk[k] = {'S3_valid_ws': s3['valid_ws'], 'S3_valid_polling_upgrade': s3['valid_polling_then_upgrade'],
      'S3_bad_tokens_rejected': {n: (isinstance(v, dict) and v.get('rejected', False)) for n, v in s3.items() if n not in ('valid_ws', 'valid_polling_then_upgrade')},
      'rooms_and_F4': {'emit_on_A': c['2_room_isolation_emit_on_A']['received'], 'emit_on_B_room2': c['3_F4_cross_instance_emit_on_B']['received'], 'cross_latency_ms': c['3_F4_cross_instance_emit_on_B'].get('cross_latency_ms_Z')},
      'restart': {k2: {x: v[x] for x in ('reconnect_ms_after_kill', 'reconnect_ms_after_server_up', 'msgs_before', 'msgs_after_restart')} for k2, v in c['4_restart'].items()},
      'token_expiry': c['4b_token_expiry'], 'cross_ready_ms': c.get('cross_ready_ms_after_healthy'), 'load_before': d['load_before'], 'load_after': d['load_after']}
rec = {f.stem.replace('recovery-', ''): {x: json.load(open(f))[x] for x in ('client_recovered_flag', 'events', 'received')} for f in sorted(RAW.glob('recovery-*.json'))}
legacy = json.load(open(RAW / 'legacy-googollee.json'))
res = {
 'date': '2026-12-20', 'area': 'websocket',
 'environment': {'machine': 'Apple M3, 16 GB, macOS 27.2.1', 'docker': '29.1.3, 8 CPUs, 8.2 GB', 'node': 'v24.20.0', 'go': '1.27.5', 'redis': 'redis:7-alpine = 7.4.12 (docker, 127.0.0.1:56700, container ws-redis, no persistence)',
   'ts': {'socket.io': '4.8.4', '@socket.io/redis-adapter': '8.3.0', '@socket.io/redis-streams-adapter': '0.3.1', 'ioredis': '6.2.0', 'jose': '6.3.1'}, 'client': {'socket.io-client': '4.8.4'},
   'go_modules': {'github.com/zishang520/socket.io/servers/socket/v3': 'v3.0.6', 'github.com/zishang520/socket.io/adapters/redis/v3': 'v3.0.6', 'github.com/redis/go-redis/v9': 'v9.24.1', 'github.com/golang-jwt/jwt/v5': 'v5.4.0', 'github.com/googollee/go-socket.io': 'v1.7.0'},
   'background_load': 'owner browser and Docker; 1-minute load average on 8 cores: 4.9 to 12 before and after the 60 s runs (one reading of 17.5), 13 to 20 during the headroom probe (see loadavg1_before/after per run)'},
 'checks_1_to_4': chk, 'connection_state_recovery': rec, 'googollee_go_socket_io_v1_7_0': legacy,
 'load_1000_clients_60s': agg('load'), 'headroom_probe_10x_rate_30s': agg('hr'),
 'load_design': {'clients': 1000, 'instances': 2, 'rooms': 50, 'clients_per_room_per_instance': 10, 'msg_rate': '1 per second per room (rooms 0-24 emitted by A, 25-49 by B)', 'window_s': 60, 'warmup_s': '5 s of messages, ignored', 'transport': 'websocket only', 'payload_bytes_json': 'about 230', 'latency': 'client receive time minus server timestamp in payload (same host, same wall clock, microsecond resolution)', 'runs_per_candidate': 3, 'order': 'rotated by 2 candidates each run'},
}
OUT.parent.mkdir(exist_ok=True); json.dump(res, open(OUT, 'w'), indent=1); print('wrote', OUT, len(json.dumps(res)))
