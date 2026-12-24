#!/usr/bin/env python3
"""usage: finish.py <s> <t> <run> <agentId> <tokens> <tool_uses> <duration_ms>"""
import json, subprocess, sys
s, t, r, aid, tok, tu, ms = sys.argv[1:8]
R = '<repo>/spikes/trials'
d = f'/tmp/trial/{s}-{t}-r{r}'
run = lambda *a: json.loads(subprocess.run(a, capture_output=True, text=True).stdout)
post = run('python3', '-I', f'{R}/post.py', d, s, t)
tr = run('python3', '-I', f'{R}/transcript.py', aid)
rec = dict(skeleton=s, task=t, run=int(r), agent=aid, tokens=int(tok), tool_uses=int(tu), seconds=round(int(ms)/1000, 1), **post, transcript=tr)
json.dump(rec, open(f'{R}/runs/{s}-{t}-r{r}.json', 'w'), indent=1)
print(json.dumps({k: rec[k] for k in ('tokens','tool_uses','seconds','hidden','tests_passed','tests_total','tsc_errors','wrong_place','rule_violations')}), tr['files_read_before_first_edit'], rec['tests_failed'])
