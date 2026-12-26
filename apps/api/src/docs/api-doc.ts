import { applyDecorators } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { errorSchema, jsonSchema } from '@repo/schemas';
import type { z } from 'zod';

export const openApiSchema = (schema: z.ZodType, io: 'input' | 'output') =>
  jsonSchema(schema, io) as object;

const ERRORS = {
  400: 'The request is not valid.',
  401: 'No valid session.',
  404: 'Not found, or not yours.',
  409: 'The current state does not allow this.',
  413: 'The body is too large.',
  415: 'This type is not accepted.',
  429: 'Too many requests. Wait `Retry-After` seconds.',
  502: 'A service behind the API is unavailable.',
  503: 'Temporarily unavailable. Try again later.',
} as const;

/** One operation: its id, its success response, and the errors it can return. */
export function ApiDoc(doc: {
  id: string;
  summary: string;
  description: string;
  status?: 200 | 201 | 202 | 204;
  response?: z.ZodType;
  errors?: readonly (keyof typeof ERRORS)[];
}) {
  const { id, summary, description, status = 200, response, errors = [] } = doc;
  return applyDecorators(
    ApiOperation({ operationId: id, summary, description }),
    ApiResponse({
      status,
      description: 'Success.',
      ...(response && { schema: openApiSchema(response, 'output') }),
    }),
    ...errors.map((code) =>
      ApiResponse({
        status: code,
        description: ERRORS[code],
        schema: openApiSchema(errorSchema, 'output'),
      }),
    ),
  );
}
