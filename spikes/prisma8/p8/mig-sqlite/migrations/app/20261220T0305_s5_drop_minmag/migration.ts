#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8ad1798834c67e9d4152c82f3654e54ee18a78be58a728cfef44aa6e7c1a323e/contract';
import endContract from '../../snapshots/8ad1798834c67e9d4152c82f3654e54ee18a78be58a728cfef44aa6e7c1a323e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b948e0f2d2ae14fec1ee58497ce7e0e3b86b610e7b8a35934d7aff8e98854383/contract';
import startContract from '../../snapshots/b948e0f2d2ae14fec1ee58497ce7e0e3b86b610e7b8a35934d7aff8e98854383/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [this.dropColumn({ table: 'watch_areas', column: 'min_magnitude' })];
  }
}

MigrationCLI.run(import.meta.url, M);
