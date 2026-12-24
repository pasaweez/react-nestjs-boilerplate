#!/bin/bash
# drizzle-kit 0.31.11 SQLite chain. Usage: run.sh [seed]
export PATH=$HOME/.nvm/versions/node/v24.20.0/bin:$PATH
cd "$(dirname "$0")"; C=../../common; export DB_FILE=mig.sqlite; rm -rf drizzle mig.sqlite mig.sqlite-wal mig.sqlite-shm
rep() { python3 $C/sqlcheck.py report $DB_FILE "$1" | python3 $C/summarize.py | sed -E 's/fks=.*dflt/dflt/'; }
gen() { cp steps/s$1.ts schema.ts; echo "== generate s$1"; python3 $C/ptyrun.py 'rename|created|Is .* column=>DOWN,ENTER' -- npx drizzle-kit generate --name $2 2>&1 | grep -vE "^(No config|Reading config)" | tail -${TAIL:-6}; }
mig() { npx drizzle-kit migrate 2>&1 | grep -E "applied|rror|constraint|FOREIGN" | head -5; }
gen 1 init; mig; rep s1
[ "$1" = seed ] && python3 $C/sqlcheck.py seed $DB_FILE && rep s1-seeded
gen 2 depth; mig; rep s2
gen 3 rename; mig; rep s3
gen 4 sentat; mig; rep s4
gen 5 dropcol; mig; rep s5
echo "== rerun migrate"; mig; rep rerun
gen 8 parentrebuild; mig; echo "exit=$? (drizzle-kit migrate prints no error)"; rep s8-after-failed-migrate
# the generated file is valid only when the connection has foreign_keys=OFF (a pragma inside the migrator transaction is a no-op)
FK_OFF=1 DB_FILE=$DB_FILE npx tsx migrate-runtime.ts | tail -2; rep s8-with-connection-fk-off
