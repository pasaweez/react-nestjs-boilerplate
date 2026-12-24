# usage: sh rebuild.sh <name> <Model> <field> <plain|recipe>
n=$1
run() { perl -e 'alarm 60; exec @ARGV' npx prisma "$@" </dev/null 2>&1 | grep -v npm | grep -v "│"; }
mkdir -p $n && cp -R prisma/schema.prisma prisma/migrations $n/
sed -i '' "/^model $2 /,/^}/ s/^\(  $3  *\)String$/\1String?/" $n/schema.prisma
echo "changed:"; diff prisma/schema.prisma $n/schema.prisma
printf 'import { defineConfig } from "prisma/config";\nexport default defineConfig({ schema: "%s/schema.prisma", migrations: { path: "%s/migrations" }, datasource: { url: process.env.DATABASE_URL! } });\n' $n $n > $n.config.ts
export DATABASE_URL=file:$PWD/data/$n.db
run migrate deploy --config $n.config.ts | tail -2
node seed-trg.mjs data/$n.db; echo before; node state.mjs data/$n.db
run migrate dev --config $n.config.ts --name rebuild --create-only | grep -iE "created|error"
F=$(ls -d $n/migrations/*_rebuild)/migration.sql
if [ "$4" = recipe ]; then { echo 'DROP TRIGGER IF EXISTS "user_created_outbox";'; cat $F; cat prisma/migrations/*outbox_user_trigger/migration.sql; } > $n/tmp.sql; cp $n/tmp.sql $F; fi
grep -E "^(CREATE TABLE|CREATE TRIGGER|DROP|ALTER)" $F
run migrate deploy --config $n.config.ts | grep -v "^$" | tail -14
echo after; node state.mjs data/$n.db insert
