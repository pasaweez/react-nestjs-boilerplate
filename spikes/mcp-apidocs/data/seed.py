import sqlite3, random, os, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'quakes.db')
if os.path.exists(p): os.remove(p)
c = sqlite3.connect(p)
c.executescript("""CREATE TABLE quakes(id TEXT PRIMARY KEY, mag REAL NOT NULL, place TEXT NOT NULL, time INTEGER NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL);
CREATE TABLE watch_areas(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, radius_km REAL NOT NULL, min_magnitude REAL NOT NULL);""")
random.seed(7)
rows = [('q%03d' % i, round(random.uniform(1, 7), 1), 'Place %d' % i, 1766000000000 + i * 60000, round(random.uniform(-60, 60), 3), round(random.uniform(-180, 180), 3)) for i in range(200)]
rows.append(('tokyo1', 5.4, '10 km E of Tokyo', 1766100000000, 35.7, 139.8))
c.executemany('INSERT INTO quakes VALUES (?,?,?,?,?,?)', rows)
c.commit(); print('seeded', c.execute('select count(*) from quakes').fetchone()[0])
