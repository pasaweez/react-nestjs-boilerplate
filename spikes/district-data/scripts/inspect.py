import json,sys
d=json.load(open(sys.argv[1]))
fs=d['features'];print(len(fs));print(d.get('crs'))
print(json.dumps(fs[0]['properties'],ensure_ascii=False))
b=[f for f in fs if 'กรุงเทพ' in str(f['properties'].values()) or 'Bangkok' in str(f['properties'].values())]
print(len(b))
for f in b[:3]:print(json.dumps(f['properties'],ensure_ascii=False),f['geometry']['type'])
