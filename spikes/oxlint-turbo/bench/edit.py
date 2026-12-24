# edit one web file, rerun the 3 tasks, restore; 5 reps per toolchain. Run from spike root.
import subprocess,time,statistics as st,json,os,shutil
os.environ['PATH']=os.path.expanduser('~/.nvm/versions/node/v24.20.0/bin:')+os.environ['PATH']
os.chdir('mono'); F='apps/web/src/lib/utils.ts'; orig=open(F).read()
T='node_modules/.bin/turbo'
S={'ox':['lint','format:check','typecheck'],'leg':['lint:eslint','format:check:prettier','typecheck']}
run=lambda a:subprocess.run([T,'run',*a,'--only','--output-logs=none'],capture_output=True,text=True)
out={}
for k,a in S.items():
    run(a); ts=[]
    for i in range(5):
        open(F,'w').write(orig+f'// edit {i} {k} {time.time()}\n'); t=time.time(); r=run(a); ts.append(time.time()-t)
        cached=[l for l in (r.stdout+r.stderr).splitlines() if 'Cached:' in l][0].strip()
        open(F,'w').write(orig); run(a)
    out[k]={'median_ms':round(st.median(ts)*1000),'min_ms':round(min(ts)*1000),'max_ms':round(max(ts)*1000),'cache_line':cached}
    print(k,out[k])
open(F,'w').write(orig)
json.dump(out,open('../results/raw/edit.json','w'),indent=1)
