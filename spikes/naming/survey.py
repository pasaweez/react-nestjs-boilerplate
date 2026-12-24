# Survey GitHub repo names for the rename. Writes raw.json and prints a summary.
import json, re, subprocess, time, collections, pathlib

OUT = pathlib.Path(__file__).parent

def search(q, pages=10, sort="stars"):
    items = []
    for p in range(1, pages + 1):
        r = subprocess.run(["gh", "api", "-X", "GET", "search/repositories",
                            "-f", f"q={q}", "-f", f"sort={sort}", "-f", "per_page=100", "-f", f"page={p}"],
                           capture_output=True, text=True)
        time.sleep(2.2)  # search limit 30/min
        if r.returncode:
            print("ERR", q, p, r.stderr[:200]); break
        d = json.loads(r.stdout)
        items += [{"name": i["name"], "full": i["full_name"], "stars": i["stargazers_count"],
                   "desc": i["description"], "topics": i.get("topics", [])} for i in d["items"]]
        if p == 1: total = d["total_count"]
        if len(d["items"]) < 100: break
    return total, items

def count(q):
    r = subprocess.run(["gh", "api", "-X", "GET", "search/repositories", "-f", f"q={q}", "-f", "per_page=1"],
                       capture_output=True, text=True)
    time.sleep(2.2)
    return json.loads(r.stdout)["total_count"] if r.returncode == 0 else None

SUFFIX = ["boilerplate", "template", "starter-kit", "starterkit", "starter", "kit", "skeleton", "seed", "monorepo", "scaffold"]

def suffix_of(name):
    n = name.lower()
    for s in SUFFIX:  # starter-kit before starter, starter before kit
        if re.search(rf"(^|[-_.]){re.escape(s)}($|[-_.])", n) or (s == "starterkit" and "starterkit" in n):
            return s
    return "none"

def order(name, other):
    n = name.lower()
    a, b = n.find("react"), n.find(other)
    if a < 0 or b < 0: return "missing"
    return "react-first" if a < b else f"{other}-first"

raw = {}

# 1. Repos with both nestjs and react in the name.
total, items = search("nestjs react in:name")
items = [i for i in items if "nest" in i["name"].lower() and "react" in i["name"].lower()]
raw["nestjs_react"] = {"total": total, "items": items}

# 2. Order convention for react + other backends (stars >= 10).
for other in ["express", "django", "fastapi", "flask", "go", "rails", "laravel"]:
    t, it = search(f"react {other} in:name stars:>=10", pages=3)
    raw[f"order_{other}"] = {"total": t, "items": [i for i in it if other in i["name"].lower() and "react" in i["name"].lower()]}

# 3. Suffix use among popular NestJS repos.
t, it = search("nestjs in:name stars:>=100", pages=10)
raw["nestjs_popular"] = {"total": t, "items": it}

# 4. Topic sizes (people browse and filter by topic).
topics = ["boilerplate", "template", "starter", "starter-kit", "starterkit", "kit", "starter-template",
          "nestjs-boilerplate", "nestjs-template", "nestjs-starter", "nestjs-starter-kit",
          "react-boilerplate", "react-template", "react-starter", "react-starter-kit", "fullstack", "monorepo"]
raw["topics"] = {t_: count(f"topic:{t_}") for t_ in topics}

# 5. Keyword hit counts (name, description, readme) for each candidate phrase.
raw["keyword"] = {s: {"all": count(f'"nestjs {s}"'), "stars10": count(f'"nestjs {s}" stars:>=10')}
                  for s in ["boilerplate", "template", "starter", "starter kit", "kit"]}

(OUT / "raw.json").write_text(json.dumps(raw, indent=1, ensure_ascii=False))

def table(items, key):
    c, s = collections.Counter(), collections.Counter()
    for i in items:
        k = key(i["name"]); c[k] += 1; s[k] += i["stars"]
    return {k: {"repos": c[k], "stars": s[k]} for k, _ in c.most_common()}

summary = {
    "nestjs_react_total": raw["nestjs_react"]["total"],
    "nestjs_react_n": len(raw["nestjs_react"]["items"]),
    "nestjs_react_order": table(raw["nestjs_react"]["items"], lambda n: order(n, "nest")),
    "nestjs_react_suffix": table(raw["nestjs_react"]["items"], suffix_of),
    "nestjs_react_top15": [(i["full"], i["stars"]) for i in raw["nestjs_react"]["items"][:15]],
    "order_other_backends": {o: table(raw[f"order_{o}"]["items"], lambda n, o=o: order(n, o)) for o in
                             ["express", "django", "fastapi", "flask", "go", "rails", "laravel"]},
    "nestjs_popular_n": len(raw["nestjs_popular"]["items"]),
    "nestjs_popular_suffix": table(raw["nestjs_popular"]["items"], suffix_of),
    "nestjs_popular_top_by_suffix": {s: [(i["full"], i["stars"]) for i in raw["nestjs_popular"]["items"] if suffix_of(i["name"]) == s][:4]
                                     for s in SUFFIX},
    "topics": raw["topics"],
    "keyword": raw["keyword"],
}
(OUT / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))
print(json.dumps(summary, indent=1, ensure_ascii=False))
