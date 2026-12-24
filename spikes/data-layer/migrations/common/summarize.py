#!/usr/bin/env python3
"""Compact a stream of sqlcheck report lines: python3 summarize.py < log"""
import sys, json
for l in sys.stdin:
    l = l.strip()
    if not l.startswith("{"): print(l); continue
    r = json.loads(l)
    idx = {t: [n for n, u in v] for t, v in r["indexes"].items()}
    print(f'[{r["label"]}] counts={list(r["counts"].values())} fk_viol={r["fk_violations"]} fks={ {t:len(v) for t,v in r["fks"].items()} } idx={ {t:len(v) for t,v in idx.items()} } sv={r['schema_version']} mh={r['master_hash']} dflt={r.get('default_insert')} sums={ {t:v.split(":")[0] for t,v in r["checksums"].items()} }')
