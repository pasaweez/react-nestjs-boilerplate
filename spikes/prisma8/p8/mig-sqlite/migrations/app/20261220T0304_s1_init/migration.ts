#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4ebf74619cf0633433f201884d1ee840c979449a55e3d7855f576967cf6cb8cf/contract';
import endContract from '../../snapshots/4ebf74619cf0633433f201884d1ee840c979449a55e3d7855f576967cf6cb8cf/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  foreignKey,
  primaryKey,
  unique,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'alerts',
        columns: [
          col('area_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('quake_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('sent_at', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id']), foreignKey(['area_id'], 'watch_areas', ['id'])],
      }),
      this.createTable({
        table: 'quakes',
        columns: [
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lat', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('lon', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('mag', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('place', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('time', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'users',
        columns: [
          col('created_at', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('email', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['email'])],
      }),
      this.createTable({
        table: 'watch_areas',
        columns: [
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lat', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('lon', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('min_magnitude', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('radius_km', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('user_id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id']), foreignKey(['user_id'], 'users', ['id'])],
      }),
      this.createIndex({
        table: 'alerts',
        index: 'alerts_area_id_idx_106c7330',
        columns: ['area_id'],
      }),
      this.createIndex({ table: 'quakes', index: 'quakes_mag_idx_67e902cd', columns: ['mag'] }),
      this.createIndex({ table: 'quakes', index: 'quakes_time_idx_5dc6f487', columns: ['time'] }),
      this.createIndex({
        table: 'watch_areas',
        index: 'watch_areas_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
