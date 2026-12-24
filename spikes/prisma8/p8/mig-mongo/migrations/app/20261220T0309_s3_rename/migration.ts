#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/058a76835ab8f8298dc97445c552e77120529db71d19224bafe7786a90316562/contract';
import endContract from '../../snapshots/058a76835ab8f8298dc97445c552e77120529db71d19224bafe7786a90316562/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/c6cdd99b40e3547d01c4cc0919cc5345b211973ed0da93e45514ed859dc5e6ef/contract';
import startContract from '../../snapshots/c6cdd99b40e3547d01c4cc0919cc5345b211973ed0da93e45514ed859dc5e6ef/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, collMod, renameField } from '@prisma/orm-mongo/migration';

class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      renameField('watch_areas', 'name', 'label'),
      collMod(
        'watch_areas',
        {
          validator: {
            $jsonSchema: {
              additionalProperties: false,
              bsonType: 'object',
              properties: {
                _id: { bsonType: 'objectId' },
                label: { bsonType: 'string' },
                lat: { bsonType: 'double' },
                lon: { bsonType: 'double' },
                minMagnitude: { bsonType: 'double' },
                radiusKm: { bsonType: 'double' },
                userId: { bsonType: 'objectId' },
              },
              required: ['_id', 'label', 'lat', 'lon', 'minMagnitude', 'radiusKm', 'userId'],
            },
          },
          validationLevel: 'strict',
          validationAction: 'error',
        },
        {
          id: 'validator.watch_areas.update',
          label: 'Update validator on watch_areas (added: label; removed: name)',
          operationClass: 'widening',
          checkDocuments: true,
        },
      ),
    ];
  }
}

export default M;
MigrationCLI.run(import.meta.url, M);
