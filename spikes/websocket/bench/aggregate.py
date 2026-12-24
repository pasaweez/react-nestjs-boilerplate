import json, glob, statistics as st, collections, pathlib, sys
R = pathlib.Path(__file__).parent.parent / 'results-raw'
runs = collections.defaultdict(list)
for f in sorted(R.glob('load-*-r*.json')):
    d = json.load(open(f)); k = f"{d['impl']}-{d['adapter']}"; d['_file'] = f.name; runs[k].append(d)
def med(xs): return round(st.median(xs), 2)
def rng(xs): return [round(min(xs), 2), round(max(xs), 2)]
summ = {}
for k, rs in runs.items():
    ok = [r for r in rs if 'error' not in r]
    g = lambda fn: [fn(r) for r in ok]
    metrics = {
      'connect_p50_ms': g(lambda r: r['connect_ms']['p50']), 'connect_p99_ms': g(lambda r: r['connect_ms']['p99']),
      'lat_p50_ms': g(lambda r: r['latency_ms']['p50']), 'lat_p95_ms': g(lambda r: r['latency_ms']['p95']), 'lat_p99_ms': g(lambda r: r['latency_ms']['p99']), 'lat_max_ms': g(lambda r: r['latency_ms']['max']),
      'lost': g(lambda r: r['messages']['lost']), 'dup': g(lambda r: r['messages']['duplicates']),
      'server_cpu_pct_sum_AB': g(lambda r: sum(s['cpu_pct_of_one_core'] for s in r['server'])),
      'server_rss_max_MB_sum_AB': g(lambda r: sum(s['rss_max_MB'] for s in r['server'])),
      'server_rss_max_MB_per_instance': g(lambda r: max(s['rss_max_MB'] for s in r['server'])),
      'idle_rss_MB_per_instance': g(lambda r: max(r['idle_rss_MB'])),
      'generator_cpu_pct': g(lambda r: r['generator']['cpu_pct_of_one_core']), 'generator_loop_p99_ms': g(lambda r: r['generator']['loop_delay_ms']['p99']), 'generator_loop_max_ms': g(lambda r: r['generator']['loop_delay_ms']['max']),
      'loadavg1_before': g(lambda r: r['load_before'][0]), 'loadavg1_after': g(lambda r: r['load_after'][0]),
      'errors': g(lambda r: r['error_count']), 'connect_fail': g(lambda r: r['connect_fail']), 'cross_ready_ms': g(lambda r: r['cross_ready_ms']),
    }
    summ[k] = {'runs': len(ok), 'files': [r['_file'] for r in rs], 'per_run': metrics, 'median_of_runs': {m: med(v) for m, v in metrics.items()}, 'min_max_of_runs': {m: rng(v) for m, v in metrics.items()}}
json.dump(summ, open(sys.argv[1], 'w'), indent=1)
hdr = ['connect_p50_ms','connect_p99_ms','lat_p50_ms','lat_p95_ms','lat_p99_ms','lost','server_cpu_pct_sum_AB','server_rss_max_MB_per_instance','generator_cpu_pct','generator_loop_p99_ms','errors']
for k in sorted(summ):
    print(k, summ[k]['runs'], {m: (summ[k]['median_of_runs'][m], summ[k]['min_max_of_runs'][m]) for m in hdr})
