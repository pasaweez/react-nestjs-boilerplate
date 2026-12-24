#!/usr/bin/env python3
"""usage: transcript.py <agentId> -> files read before first edit, tool counts, from the subagent transcript."""
import glob, json, re, sys
f = glob.glob(f'~/.claude/projects/*/*/subagents/agent-{sys.argv[1]}.jsonl')[0]
reads, first_edit, tools, seen_edit = [], None, {}, False
for line in open(f):
    e = json.loads(line)
    c = e.get('message', {}).get('content')
    if e.get('type') != 'assistant' or not isinstance(c, list): continue
    for b in c:
        if b.get('type') != 'tool_use': continue
        n, i = b['name'], b['input']; tools[n] = tools.get(n, 0) + 1
        if n in ('Edit', 'Write', 'NotebookEdit'):
            if not seen_edit: seen_edit = True; first_edit = i.get('file_path')
        elif not seen_edit:
            if n == 'Read': reads.append(i['file_path'])
            elif n == 'Bash':
                cmd = i.get('command', '')
                if re.search(r"sed -i|perl -pi|\btee\b|open\([^)]*['\"]w['\"]\)|>\s*\S+\.(ts|md|yaml|sql)|cat\s*>|cat <<|write_text", cmd):
                    seen_edit = True; first_edit = 'bash:' + cmd[:80]; continue
                if re.search(r"\b(cat|head|tail|sed -n|nl|less|bat)\b", cmd):
                    m0 = re.search(r"cd (/tmp/trial/[\w-]+)", cmd); base = m0.group(1) if m0 else None
                    for m in re.findall(r"[\w@./-]+\.(?:ts|md|yaml|sql|json)\b", cmd):
                        if m.startswith('/tmp/trial/'): reads.append(m)
                        elif base and not m.startswith('/'): reads.append(base + '/' + m)
reads = [r.replace('/tmp/trial/', '') for r in reads]
print(json.dumps({'tools': tools, 'files_read_before_first_edit': len(set(reads)), 'list': sorted(set(reads)), 'first_edit': first_edit}, indent=1))
