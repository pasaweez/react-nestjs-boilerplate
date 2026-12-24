#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/4ebf74619cf0633433f201884d1ee840c979449a55e3d7855f576967cf6cb8cf/contract';
import startContract from '../../snapshots/4ebf74619cf0633433f201884d1ee840c979449a55e3d7855f576967cf6cb8cf/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f5c79e9e0558e81e8bfb4c7c2676512a016680537e2eb1d2cf4fa2e8359610ec/contract';
import endContract from '../../snapshots/f5c79e9e0558e81e8bfb4c7c2676512a016680537e2eb1d2cf4fa2e8359610ec/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        table: 'quakes',
        column: {
          name: 'depth_km',
          typeSql: 'REAL',
          codecRef: { codecId: 'sqlite/real@1' },
          nullable: true,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
