#!/usr/bin/env python3
"""Tool-neutral checks on a SQLite file. Usage: sqlcheck.py seed DB | report DB [label]
seed: 1,000 rows per table through raw SQL, shaped by each column's declared type.
report: row counts, PRAGMA foreign_key_check, indexes, FKs, per-table checksum over the columns that exist."""
import sqlite3, sys, hashlib, json, random, datetime

def cols(c, t):
    return {r[1]: (r[2].upper(), r[3], r[4]) for r in c.execute(f"pragma table_info('{t}')")}

def tsval(decl, i):
    ms = 1_700_000_000_000 + i * 60_000
    if "INT" in decl: return ms
    if "REAL" in decl or "FLOAT" in decl or "DOUBLE" in decl: return float(ms)
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.UTC).strftime("%Y-%m-%d %H:%M:%S")

def seed(db):
    c = sqlite3.connect(db); c.execute("pragma foreign_keys=on"); random.seed(7)
    N = 1000
    for i in range(N):
        c.execute("insert into users(id,email,created_at) values(?,?,?)", (f"u{i}", f"u{i}@example.com", tsval(cols(c,'users')['created_at'][0], i)))
    wc = cols(c, "watch_areas"); lab = "label" if "label" in wc else "name"
    for i in range(N):
        c.execute(f"insert into watch_areas(id,user_id,{lab},lat,lon,radius_km,min_magnitude) values(?,?,?,?,?,?,?)",
                  (f"a{i}", f"u{i}", f"area {i}", random.uniform(-80, 80), random.uniform(-180, 180), 100.0, 4.5))
    qc = cols(c, "quakes")
    for i in range(N):
        c.execute("insert into quakes(id,mag,place,time,lat,lon) values(?,?,?,?,?,?)",
                  (f"q{i}", random.uniform(2, 8), f"place {i}", tsval(qc['time'][0], i), random.uniform(-80, 80), random.uniform(-180, 180)))
    ac = cols(c, "alerts")
    for i in range(N):
        c.execute("insert into alerts(id,area_id,quake_id,sent_at) values(?,?,?,?)", (f"l{i}", f"a{i}", f"q{i}", tsval(ac['sent_at'][0], i)))
    c.commit()

CHK = {"users": ["id","email","created_at"], "watch_areas": ["id","user_id","name|label","lat","lon","radius_km","min_magnitude"],
       "quakes": ["id","mag","place","time","lat","lon"], "alerts": ["id","area_id","quake_id","sent_at"]}

def report(db, label=""):
    c = sqlite3.connect(db); out = {"label": label}
    tabs = [r[0] for r in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by 1")]
    out["tables"] = tabs
    out["counts"] = {t: c.execute(f'select count(*) from "{t}"').fetchone()[0] for t in tabs if t in CHK}
    out["fk_violations"] = len(c.execute("pragma foreign_key_check").fetchall())
    out["fks"] = {t: [(r[3], r[2], r[4]) for r in c.execute(f"pragma foreign_key_list('{t}')")] for t in CHK if t in tabs}
    out["indexes"] = {t: sorted((r[1], r[2]) for r in c.execute(f"pragma index_list('{t}')") if not r[1].startswith("sqlite_autoindex") or r[2]) for t in CHK if t in tabs}
    out["columns"] = {t: {k: (v[0], "NN" if v[1] else "null", v[2]) for k, v in cols(c, t).items()} for t in CHK if t in tabs}
    sums = {}
    for t, want in CHK.items():
        if t not in tabs: continue
        have = cols(c, t); sel = []
        for w in want:
            for alt in w.split("|"):
                if alt in have: sel.append(alt); break
        rows = c.execute(f'select {",".join(sel)} from "{t}" order by id').fetchall()
        sums[t] = hashlib.sha1(json.dumps([[str(x) for x in r] for r in rows]).encode()).hexdigest()[:10] + ":" + ",".join(sel)
    out["checksums"] = sums
    out["schema_version"] = c.execute("pragma schema_version").fetchone()[0]
    out["master_hash"] = hashlib.sha1("\n".join(str(r[0]) for r in c.execute("select sql from sqlite_master where name not like 'sqlite_%' and name not like '%migration%' and name not like '%drizzle%' order by name")).encode()).hexdigest()[:8]
    # default proof: insert an alert without sent_at, then roll back
    try:
        c.execute("pragma foreign_keys=on"); c.execute("begin")
        a = c.execute("select id from watch_areas limit 1").fetchone(); q = c.execute("select id from quakes limit 1").fetchone()
        if a and q:
            c.execute("insert into alerts(id,area_id,quake_id) values('zz-default',?,?)", (a[0], q[0]))
            out["default_insert"] = str(c.execute("select sent_at from alerts where id='zz-default'").fetchone()[0])
        c.execute("rollback")
    except Exception as e:
        out["default_insert"] = "ERR " + str(e); c.execute("rollback") if c.in_transaction else None
    print(json.dumps(out))

if __name__ == "__main__":
    a = sys.argv
    {"seed": lambda: seed(a[2]), "report": lambda: report(a[2], a[3] if len(a) > 3 else "")}[a[1]]()
