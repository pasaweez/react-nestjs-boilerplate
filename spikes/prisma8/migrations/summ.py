import sys, json
for l in sys.stdin:
    l=l.strip()
    if not l.startswith("{"): continue
    r=json.loads(l)
    print("  counts", r["counts"], "fk_viol", r["fk_violations"], "tables", [t for t in r["tables"] if not t.startswith("prisma")])
    print("  watch_areas cols", sorted(r["columns"].get("watch_areas",{}).keys()), "quakes cols", sorted(r["columns"].get("quakes",{}).keys()))
    print("  alerts.sent_at", r["columns"].get("alerts",{}).get("sent_at"), "default_insert", r.get("default_insert"))
    print("  checksums", {k:v for k,v in r["checksums"].items()})
