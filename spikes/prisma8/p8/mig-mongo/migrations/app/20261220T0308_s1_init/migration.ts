#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/977550edbb62abd4f8e854fb05fae366e4940976e0a6f70ca8fb54a0cea0eb12/contract';
import endContract from '../../snapshots/977550edbb62abd4f8e854fb05fae366e4940976e0a6f70ca8fb54a0cea0eb12/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  createCollection,
  createIndex,
} from '@prisma/orm-mongo/migration';

class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      createCollection('alerts', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              areaId: { bsonType: 'objectId' },
              quakeId: { bsonType: 'string' },
              sentAt: { bsonType: 'date' },
            },
            required: ['_id', 'areaId', 'quakeId', 'sentAt'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('quakes', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'string' },
              lat: { bsonType: 'double' },
              lon: { bsonType: 'double' },
              mag: { bsonType: 'double' },
              place: { bsonType: 'string' },
              time: { bsonType: 'date' },
            },
            required: ['_id', 'lat', 'lon', 'mag', 'place', 'time'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('users', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              createdAt: { bsonType: 'date' },
              email: { bsonType: 'string' },
            },
            required: ['_id', 'createdAt', 'email'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createCollection('watch_areas', {
        validator: {
          $jsonSchema: {
            additionalProperties: false,
            bsonType: 'object',
            properties: {
              _id: { bsonType: 'objectId' },
              lat: { bsonType: 'double' },
              lon: { bsonType: 'double' },
              minMagnitude: { bsonType: 'double' },
              name: { bsonType: 'string' },
              radiusKm: { bsonType: 'double' },
              userId: { bsonType: 'objectId' },
            },
            required: ['_id', 'lat', 'lon', 'minMagnitude', 'name', 'radiusKm', 'userId'],
          },
        },
        validationLevel: 'strict',
        validationAction: 'error',
      }),
      createIndex('alerts', [{ direction: 1, field: 'areaId' }], { name: 'areaId_1' }),
      createIndex('quakes', [{ direction: 1, field: 'mag' }], { name: 'mag_1' }),
      createIndex('quakes', [{ direction: 1, field: 'time' }], { name: 'time_1' }),
      createIndex('users', [{ direction: 1, field: 'email' }], { name: 'email_1', unique: true }),
      createIndex('watch_areas', [{ direction: 1, field: 'userId' }], { name: 'userId_1' }),
    ];
  }
}

export default M;
MigrationCLI.run(import.meta.url, M);
