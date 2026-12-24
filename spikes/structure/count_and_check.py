"""1) count lines of the 3 outline blocks in structure.md section 4; 2) check every quoted string (>=25 chars) in structure.md exists in some raw file.
Usage: python3 -I count_and_check.py [--write]  (--write replaces COUNTS_PLACEHOLDER)"""
import re,os,sys,glob
H=os.path.dirname(os.path.abspath(__file__)); P=os.path.join(H,'../../../docs/research/structure.md')
t=open(P,encoding='utf-8').read()
sec=t.split('## 4. Candidate outlines')[1].split('## 5.')[0]
blocks=re.findall(r'```\n(.*?)```',sec,re.S)
names=['root AGENTS.md','root CLAUDE.md','apps/api/AGENTS.md']
out='\n'.join(f'- {n}: {b.count(chr(10))} lines' for n,b in zip(names,blocks))
print(out)
norm=lambda s:re.sub(r'\s+',' ',s).strip()
raw=norm(' '.join(open(f,encoding='utf-8',errors='ignore').read() for f in glob.glob(H+'/raw/*.txt')))
miss=0
for q in re.findall(r'"([^"\n]{25,})"',t):
    if norm(q) not in raw: miss+=1;print('NOT IN RAW:',q[:100])
print('missing quotes:',miss)
if '--write' in sys.argv: open(P,'w',encoding='utf-8').write(t.replace('COUNTS_PLACEHOLDER',out))
