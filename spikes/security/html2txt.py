import re,sys,html
for p in sys.argv[1:]:
    t=open(p,errors='ignore').read()
    t=re.sub(r'<(script|style)[^>]*>.*?</\1>','',t,flags=re.S)
    t=re.sub(r'<h[1-6][^>]*>(.*?)</h[1-6]>',lambda m:' \u00a7\u00a7 '+re.sub(r'<[^>]+>','',m.group(1))+' \u00a7\u00a7 ',t,flags=re.S)
    t=html.unescape(re.sub(r'<[^>]+>',' ',t)); t=re.sub(r'\s+',' ',t)
    open(p+'.txt','w').write(t)
