import sys,re,html
s=open(sys.argv[1],encoding='utf8').read()
m=re.search(r'<article.*?</article>',s,re.S)
s=m.group(0) if m else s
s=re.sub(r'<(script|style).*?</\1>','',s,flags=re.S)
s=re.sub(r'</(p|li|h\d|div|tr|pre)>','\n',s)
s=re.sub(r'<[^>]+>','',s)
print(re.sub(r'\n\s*\n+','\n',html.unescape(s)))
