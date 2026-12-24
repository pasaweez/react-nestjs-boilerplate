#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/8ad1798834c67e9d4152c82f3654e54ee18a78be58a728cfef44aa6e7c1a323e/contract';
import startContract from '../../snapshots/8ad1798834c67e9d4152c82f3654e54ee18a78be58a728cfef44aa6e7c1a323e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/94ef930bc1f479e21d9251dac0decf6c68ebb6b27dd10bb2bac07962a7a59c4e/contract';
import endContract from '../../snapshots/94ef930bc1f479e21d9251dac0decf6c68ebb6b27dd10bb2bac07962a7a59c4e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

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
              name: 'radius_km',
              typeSql: 'REAL',
              default: { kind: 'literal', value: 50 },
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
          'Recreates table watch_areas to apply schema changes: database/watch_areas/column:radius_km/default',
        postchecks: [
          {
            description: 'verify "radius_km" default on "watch_areas"',
            columnDefault: 'radius_km',
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
