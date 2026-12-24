#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/058a76835ab8f8298dc97445c552e77120529db71d19224bafe7786a90316562/contract';
import endContract from '../../snapshots/058a76835ab8f8298dc97445c552e77120529db71d19224bafe7786a90316562/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/3c1fd33966c651ea019072d5d8577ee6ddb3c0c13ea18852e30389db8f465b53/contract';
import startContract from '../../snapshots/3c1fd33966c651ea019072d5d8577ee6ddb3c0c13ea18852e30389db8f465b53/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, collMod, fillField } from '@prisma/orm-mongo/migration';

class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      fillField({ collection: 'watch_areas', field: 'minMagnitude', value: { $toDouble: 0 } }),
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
          label: 'Update validator on watch_areas (added: minMagnitude)',
          operationClass: 'widening',
          checkDocuments: true,
        },
      ),
    ];
  }
}

export default M;
MigrationCLI.run(import.meta.url, M);
