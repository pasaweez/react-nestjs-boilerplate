# Structure + agent-friendliness trial (area: trials)

Skeletons: skel-a (Fastify, feature-first), skel-b (Fastify, layer-first), skel-c (NestJS modules). Same features, same seeded bug (`>` instead of `>=` in matchAreas).
Setup: `cd skel-X && export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH && npm install` (better-sqlite3 needs its install script approved if npm asks).
Run cell: `./prep.sh <a|b|c> <t1|t2|t3> <run>` -> temp dir; start agent with prompt = dir + "Read the repo's AGENTS.md first." + task; then `python3 -I finish.py <s> <t> <run> <agentId> <tokens> <tool_uses> <duration_ms>` (runs post.py, hidden check via run_hidden.sh, transcript.py). `python3 -I aggregate.py` prints the tables.
Hidden checks: `hidden/` (never copied into a skeleton before the run). Run logs: `runs/*.json`, transcripts `runs/transcripts/`.
`mkb.py` generated skel-b from skel-a.
