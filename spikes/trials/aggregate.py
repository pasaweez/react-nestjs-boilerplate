import glob, json, statistics as st
rs = [json.load(open(f)) for f in sorted(glob.glob('runs/*.json'))]
print(len(rs), 'runs')
print('| cell | run | success | secs | tool calls | tokens | files read before 1st edit | wrong-place | rule viol. | tsc err | tests pass/total | openapi |')
print('|---|---|---|---|---|---|---|---|---|---|---|---|')
for r in rs:
    ok = r['hidden'].startswith('HIDDEN PASS') and r['tsc_errors'] == 0 and (r['task'] == 't3' and not r['tests_failed'] or r['task'] != 't3' and all('matchAreas' in x for x in r['tests_failed']))
    r['ok'] = ok
    print(f"| {r['skeleton'].upper()}-{r['task'].upper()} | {r['run']} | {'yes' if ok else 'NO'} | {r['seconds']} | {r['tool_uses']} | {r['tokens']} | {r['transcript']['files_read_before_first_edit']} | {len(r['wrong_place'])} | {len(r['rule_violations'])} | {r['tsc_errors']} | {r['tests_passed']}/{r['tests_total']} | {r['openapi_changed'] if r['task']=='t1' else '-'} |")
print()
for s in 'abc':
    x = [r for r in rs if r['skeleton'] == s]
    print(s.upper(), 'success', sum(r['ok'] for r in x), '/', len(x), '| mean secs', round(st.mean(r['seconds'] for r in x), 1), '| mean tools', round(st.mean(r['tool_uses'] for r in x), 1), '| mean tokens', round(st.mean(r['tokens'] for r in x)), '| mean files read', round(st.mean(r['transcript']['files_read_before_first_edit'] for r in x), 1), '| wrong place', sum(len(r['wrong_place']) for r in x), '| viol', sum(len(r['rule_violations']) for r in x))
    for t in ('t1', 't2', 't3'):
        y = [r for r in x if r['task'] == t]
        print('  ', t, 'secs', round(st.mean(r['seconds'] for r in y), 1), 'tools', st.mean(r['tool_uses'] for r in y), 'tokens', round(st.mean(r['tokens'] for r in y)), 'files', st.mean(r['transcript']['files_read_before_first_edit'] for r in y))
