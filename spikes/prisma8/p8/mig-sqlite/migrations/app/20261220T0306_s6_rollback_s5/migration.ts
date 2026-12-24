#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/8ad1798834c67e9d4152c82f3654e54ee18a78be58a728cfef44aa6e7c1a323e/contract';
import startContract from '../../snapshots/8ad1798834c67e9d4152c82f3654e54ee18a78be58a728cfef44aa6e7c1a323e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b948e0f2d2ae14fec1ee58497ce7e0e3b86b610e7b8a35934d7aff8e98854383/contract';
import endContract from '../../snapshots/b948e0f2d2ae14fec1ee58497ce7e0e3b86b610e7b8a35934d7aff8e98854383/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.recreateTable({
        tableName: 'watch_areas',
        contractTable: {
          columns: [
            {
              name: 'id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'label',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'lat',
              typeSql: 'REAL',
              codecRef: { codecId: 'sqlite/real@1' },
              nullable: false,
            },
            {
              name: 'lon',
              typeSql: 'REAL',
              codecRef: { codecId: 'sqlite/real@1' },
              nullable: false,
            },
            {
              name: 'min_magnitude',
              typeSql: 'REAL',
              codecRef: { codecId: 'sqlite/real@1' },
              nullable: false,
            },
            {
              name: 'radius_km',
              typeSql: 'REAL',
              codecRef: { codecId: 'sqlite/real@1' },
              nullable: false,
            },
            {
              name: 'user_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [],
          foreignKeys: [{ columns: ['user_id'], references: { table: 'users', columns: ['id'] } }],
        },
        schemaColumnNames: ['id', 'label', 'lat', 'lon', 'radius_km', 'user_id'],
        indexes: [{ name: 'watch_areas_user_id_idx_6c952402', columns: ['user_id'] }],
        summary:
          'Recreates table watch_areas to apply schema changes: database/watch_areas/column:min_magnitude',
        postchecks: [
          {
            description: 'verify "min_magnitude" nullability on "watch_areas"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('watch_areas') WHERE name = 'min_magnitude' AND "notnull" = 1`,
          },
        ],
        operationClass: 'additive',
        temporaryValues: { min_magnitude: sql`0` },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
