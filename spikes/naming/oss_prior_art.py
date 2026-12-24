# Check how well-known open source repos keep benchmarks, design docs, samples, meeting notes, and what they ignore.
import json, subprocess

def gh(path):
    r = subprocess.run(["gh", "api", path], capture_output=True, text=True)
    return json.loads(r.stdout) if r.returncode == 0 else None

def has(repo, path):
    d = gh(f"repos/{repo}/contents/{path}")
    if d is None: return "MISSING"
    return f"dir ({len(d)} entries)" if isinstance(d, list) else "file"

checks = [
    ("nodejs/node", "benchmark"), ("oven-sh/bun", "bench"), ("nestjs/nest", "benchmarks"),
    ("nestjs/nest", "sample"), ("prisma/prisma", "sandbox"), ("fastify/fastify", "benchmark"),
    ("backstage/backstage", "docs/architecture-decisions"), ("rust-lang/rfcs", "text"),
    ("golang/proposal", "design"), ("nodejs/TSC", "meetings"), ("vitejs/vite", "playground"),
    ("brocoders/nestjs-boilerplate", "docs"), ("vercel/next.js", "bench"),
    ("openai/codex", "AGENTS.md"), ("vitejs/vite", "AGENTS.md"),
]
for repo, path in checks:
    print(f"{repo}/{path}: {has(repo, path)}")

print("\n.gitignore lines that look like local scratch or notes:")
import base64, re
for repo in ["nodejs/node", "oven-sh/bun", "vercel/next.js", "nestjs/nest", "prisma/prisma", "vitejs/vite", "brocoders/nestjs-boilerplate", "denoland/deno"]:
    d = gh(f"repos/{repo}/contents/.gitignore")
    if not d: print(repo, "no .gitignore"); continue
    txt = base64.b64decode(d["content"]).decode(errors="ignore")
    hits = [l for l in txt.splitlines() if re.search(r"scratch|tmp|temp|notes|local|playground|sandbox|\.env|private|personal", l, re.I)]
    print(f"{repo}: {hits[:12]}")
