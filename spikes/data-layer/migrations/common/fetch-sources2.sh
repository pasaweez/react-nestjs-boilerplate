#!/bin/bash
# Second batch of docs pages (HTML) into /tmp/mig-src.
cd /tmp/mig-src || exit 1
while read -r f u; do
  curl -sSfL --max-time 40 -A "Mozilla/5.0" -o "$f" "$u" && echo "ok $f $(wc -c <"$f")" || echo "FAIL $f"
done <<'EOF'
mikro.html https://mikro-orm.io/docs/migrations
prisma-mongo.html https://www.prisma.io/docs/orm/overview/databases/mongodb
prisma-proto.html https://www.prisma.io/docs/orm/prisma-migrate/workflows/prototyping-your-schema
prisma-custom.html https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations
drizzle-gen.html https://orm.drizzle.team/docs/drizzle-kit-generate
drizzle-mig.html https://orm.drizzle.team/docs/migrations
ent-ver.html https://entgo.io/docs/versioned-migrations
gorm-mig.html https://gorm.io/docs/migration.html
bun-mig.html https://bun.uptrace.dev/guide/migrations.html
mikro-mongo.html https://mikro-orm.io/docs/usage-with-mongo
typeorm-mongo.html https://typeorm.io/docs/drivers/mongodb/
EOF
