"""Check that every quote in docs/research/sources/structure.md is in its raw file.
Entry format in the sources file:  - (raw: <name>) "<exact quote>"
Whitespace is normalised on both sides. Exit 1 if any quote is missing. Run fetch.sh first.
Usage: python3 -I claims.py"""
import re,sys,os
H=os.path.dirname(os.path.abspath(__file__))
src=os.path.join(H,'../../../docs/research/sources/structure.md')
norm=lambda t:re.sub(r'\s+',' ',t).strip()
bad=0;n=0
for line in open(src,encoding='utf-8'):
    m=re.search(r'\(raw: ([\w.-]+)\)\s+"(.*)"\s*$',line.rstrip())
    if not m: continue
    n+=1
    raw=norm(open(os.path.join(H,'raw',m.group(1)+'.txt'),encoding='utf-8',errors='ignore').read())
    if norm(m.group(2)) not in raw:
        bad+=1;print('MISSING',m.group(1),'::',m.group(2)[:90])
print(n,'quotes checked,',bad,'missing')
sys.exit(1 if bad else 0)
