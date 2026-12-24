import json,statistics as s,sys,pathlib
d=pathlib.Path(__file__).resolve().parents[1]/'results/raw'
out={}
for n in ['cold-ox','cold-leg','cached-ox','cached-leg']:
    ms=json.load(open(d/(n+'.json')))['results'][0]['measurements']
    w=[m['time_wall_clock']['value'] for m in ms]; c=[m['time_cpu']['value'] for m in ms]
    out[n]={'n':len(w),'wall_median_ms':round(s.median(w)*1000),'wall_min_ms':round(min(w)*1000),'wall_max_ms':round(max(w)*1000),'cpu_median_s':round(s.median(c),1)}
    print(n,out[n])
json.dump(out,open(d.parent/'oxlint-turbo-bench.json','w'),indent=1)
