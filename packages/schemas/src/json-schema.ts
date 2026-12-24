import { z } from 'zod';

/**
 * A zod schema as JSON Schema 2020-12, the dialect of OpenAPI 3.1 and AsyncAPI 3. Use `input` for
 * what a client sends (before transforms) and `output` for what it receives.
 */
export function jsonSchema(schema: z.ZodType, io: 'input' | 'output') {
  const { $schema: _dialect, ...rest } = z.toJSONSchema(schema, {
    io,
    target: 'draft-2020-12',
  });
  return rest;
}
