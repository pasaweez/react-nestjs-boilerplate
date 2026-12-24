import json, math, re, sys
D = '<repo>/spikes/data/'
OUT = '<repo>/packages/schemas/data/bangkok-districts.json'
LAT0 = 13.75
KX = math.cos(math.radians(LAT0))


def proj(p):
    return (p[0] * KX, p[1])


def ring_cent(r):
    a = cx = cy = 0.0
    pts = [proj(p) for p in r]
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]; x1, y1 = pts[i + 1]
        c = x0 * y1 - x1 * y0
        a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
    a /= 2
    return a, (cx / (6 * a), cy / (6 * a)) if a else (0, 0)


def poly_cent(poly):  # poly = [outer, hole...]
    A = X = Y = 0.0
    for i, r in enumerate(poly):
        a, (cx, cy) = ring_cent(r)
        a = abs(a) if i == 0 else -abs(a)
        A += a; X += a * cx; Y += a * cy
    return A, X, Y


def pip_ring(x, y, r):
    ins = False
    for i in range(len(r) - 1):
        x0, y0 = r[i]; x1, y1 = r[i + 1]
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            ins = not ins
    return ins


def inside(x, y, mp):
    for poly in mp:
        if pip_ring(x, y, poly[0]) and not any(pip_ring(x, y, h) for h in poly[1:]):
            return True
    return False


def rep_point(mp, cx, cy):
    # widest interior interval on the horizontal line through the centroid latitude
    xs = []
    for poly in mp:
        for r in poly:
            for i in range(len(r) - 1):
                x0, y0 = r[i]; x1, y1 = r[i + 1]
                if (y0 > cy) != (y1 > cy):
                    xs.append((x1 - x0) * (cy - y0) / (y1 - y0) + x0)
    xs.sort()
    best = None
    for i in range(0, len(xs) - 1):
        m = (xs[i] + xs[i + 1]) / 2
        if inside(m, cy, mp) and (best is None or xs[i + 1] - xs[i] > best[0]):
            best = (xs[i + 1] - xs[i], m)
    return best[1], cy


def hav(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


fs = json.load(open(D + 'hdx/tha_admin2.geojson'))['features']
bk = [f for f in fs if f['properties']['adm1_pcode'] == 'THA.001']
rows = []; outside = []
for f in bk:
    p = f['properties']; g = f['geometry']
    mp = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    A = X = Y = 0.0
    for poly in mp:
        a, x, y = poly_cent(poly)
        A += a; X += x; Y += y
    cx, cy = X / A, Y / A  # projected x (lon*KX), lat
    lon, lat = cx / KX, cy
    method = 'centroid'
    if not inside(lon, lat, mp):
        lon, lat = rep_point(mp, lon, lat)
        method = 'representative'
        outside.append(p['adm2_name'])
    rows.append(dict(id=re.sub(r'[^a-z0-9]+', '-', p['adm2_name'].lower()).strip('-'),
                     nameTh=p['adm2_name1'], nameEn=p['adm2_name'],
                     lat=round(lat, 5), lon=round(lon, 5), _m=method, _pc=p['adm2_pcode'], _area=p['area_sqkm']))
rows.sort(key=lambda r: r['_pc'])
print('count', len(rows), 'ids unique', len({r['id'] for r in rows}), 'outside polygon:', outside)
print('rounded points inside polygon:', sum(inside(r['lon'], r['lat'], (lambda g: g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']])(f['geometry'])) for r, f in zip(sorted(rows, key=lambda r: r['_pc']), sorted(bk, key=lambda f: f['properties']['adm2_pcode']))))
# names vs wikipedia list
wt = json.load(open(D + 'wiki/list.json'))['parse']['wikitext']
wn = set()
for m in re.finditer(r'\[\[([^\]|]*district[^\]|]*)\|([^\]]*)\]\]', wt):
    wn.add(m.group(2).strip())
wn.discard('amphoe')
mine = {r['nameEn'] for r in rows}
print('wiki names', len(wn), 'only wiki', sorted(wn - mine), 'only hdx', sorted(mine - wn))
# osm
ov = json.load(open(D + 'osm/ov.json'))['elements']
osmn = {e['tags']['name:en'].replace(' District', '') for e in ov}
print('osm names', len(osmn), 'only osm', sorted(osmn - mine), 'only hdx', sorted(mine - osmn))
thosm = {e['tags']['name'].replace('เขต', '') for e in ov}
print('thai vs osm', sorted({r['nameTh'] for r in rows} ^ thosm))
oc = {e['tags']['name:en'].replace(' District', ''): (e['center']['lat'], e['center']['lon']) for e in ov}
ds = sorted((hav(r['lat'], r['lon'], *oc[r['nameEn']]), r['nameEn']) for r in rows if r['nameEn'] in oc)
print('vs OSM bbox-center km: median %.2f max %.2f (%s)' % (ds[len(ds) // 2][0], ds[-1][0], ds[-1][1]))
wk = {}
for p in json.load(open(D + 'wiki/coords.json'))['query']['pages']:
    wk[p['title'].replace(' district', '')] = (p['coordinates'][0]['lat'], p['coordinates'][0]['lon'])
for n, c in wk.items():
    r = next(r for r in rows if r['nameEn'] == n)
    print('wiki check %-18s hdx(%.5f,%.5f) wiki(%.5f,%.5f) %.2f km | osm-bboxcenter %.2f km' % (n, r['lat'], r['lon'], *c, hav(r['lat'], r['lon'], *c), hav(r['lat'], r['lon'], *oc[n])))
# air4thai
st = [s for s in json.load(open(D + 'a4t/aqi.json'))['stations'] if 'กรุงเทพ' in s['areaTH']]
print('bkk stations', len(st))
rep = []
for r in rows:
    best = min(((hav(r['lat'], r['lon'], float(s['lat']), float(s['long'])), s['stationID']) for s in st))
    rep.append((r['id'], best[1], best[0]))
within = [x for x in rep if x[2] <= 5]
print('within 5km:', len(within), 'of', len(rep), '; max nearest %.2f; median %.2f' % (max(x[2] for x in rep), sorted(x[2] for x in rep)[25]))
print('beyond 5 km:', [(a, round(c, 2)) for a, b, c in rep if c > 5])
json.dump([{k: v for k, v in r.items() if not k.startswith('_')} for r in rows], open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
with open(D + 'nearest-station.tsv', 'w') as f:
    for a, b, c in rep:
        f.write('%s\t%s\t%.2f\n' % (a, b, c))
