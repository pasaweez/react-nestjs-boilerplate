#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/72592c2da4b8aac0f280f8d6a9fa0c2e9a6f4e9825d92f3c26556896fe89321a/contract';
import endContract from '../../snapshots/72592c2da4b8aac0f280f8d6a9fa0c2e9a6f4e9825d92f3c26556896fe89321a/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f5c79e9e0558e81e8bfb4c7c2676512a016680537e2eb1d2cf4fa2e8359610ec/contract';
import startContract from '../../snapshots/f5c79e9e0558e81e8bfb4c7c2676512a016680537e2eb1d2cf4fa2e8359610ec/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [...this.renameColumn({ table: 'watch_areas', column: 'name', to: 'label' })];
  }
}

MigrationCLI.run(import.meta.url, M);
