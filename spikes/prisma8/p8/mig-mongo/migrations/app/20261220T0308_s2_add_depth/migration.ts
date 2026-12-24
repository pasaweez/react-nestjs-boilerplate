#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/977550edbb62abd4f8e854fb05fae366e4940976e0a6f70ca8fb54a0cea0eb12/contract';
import startContract from '../../snapshots/977550edbb62abd4f8e854fb05fae366e4940976e0a6f70ca8fb54a0cea0eb12/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c6cdd99b40e3547d01c4cc0919cc5345b211973ed0da93e45514ed859dc5e6ef/contract';
import endContract from '../../snapshots/c6cdd99b40e3547d01c4cc0919cc5345b211973ed0da93e45514ed859dc5e6ef/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, collMod } from '@prisma/orm-mongo/migration';

class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      collMod(
        'quakes',
        {
          validator: {
            $jsonSchema: {
              additionalProperties: false,
              bsonType: 'object',
              properties: {
                _id: { bsonType: 'string' },
                depthKm: { bsonType: ['null', 'double'] },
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
        },
        {
          id: 'validator.quakes.update',
          label: 'Update validator on quakes (added: depthKm)',
          operationClass: 'widening',
          checkDocuments: true,
        },
      ),
    ];
  }
}

export default M;
MigrationCLI.run(import.meta.url, M);
