import sys, json
for l in sys.stdin:
    l=l.strip()
    if not l.startswith("{"): continue
    r=json.loads(l)
    if "counts" in r:
        print("  counts", r["counts"], "dup_email", r["dup_email"])
        for c in ("watch_areas","quakes","alerts"):
            print("  ", c, "fields", sorted(r["fields"].get(c,{}).keys()))
        print("   idx", {c:i for c,i in r["indexes"].items() if c in ("users","watch_areas","quakes","alerts")})
    else: print("  probe", json.dumps(r))
