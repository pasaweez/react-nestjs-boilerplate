import { defineConfig as ormConfig, prisma6Schema } from '@prisma/orm-mongo/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: ormConfig({
    contract: prisma6Schema('prisma/schemaB.prisma'),
    db: { connection: process.env['DATABASE_URL']! },
  }),
});
