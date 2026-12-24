#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/72592c2da4b8aac0f280f8d6a9fa0c2e9a6f4e9825d92f3c26556896fe89321a/contract';
import startContract from '../../snapshots/72592c2da4b8aac0f280f8d6a9fa0c2e9a6f4e9825d92f3c26556896fe89321a/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b948e0f2d2ae14fec1ee58497ce7e0e3b86b610e7b8a35934d7aff8e98854383/contract';
import endContract from '../../snapshots/b948e0f2d2ae14fec1ee58497ce7e0e3b86b610e7b8a35934d7aff8e98854383/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.recreateTable({
        tableName: 'alerts',
        contractTable: {
          columns: [
            {
              name: 'area_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'quake_id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'sent_at',
              typeSql: 'TEXT',
              default: { kind: 'function', expression: sql`now()` },
              codecRef: { codecId: 'sqlite/datetime@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [],
          foreignKeys: [
            { columns: ['area_id'], references: { table: 'watch_areas', columns: ['id'] } },
          ],
        },
        schemaColumnNames: ['area_id', 'id', 'quake_id', 'sent_at'],
        indexes: [{ name: 'alerts_area_id_idx_106c7330', columns: ['area_id'] }],
        summary:
          'Recreates table alerts to apply schema changes: database/alerts/column:sent_at/default',
        postchecks: [
          {
            description: 'verify "sent_at" default on "alerts"',
            columnDefault: 'sent_at',
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
