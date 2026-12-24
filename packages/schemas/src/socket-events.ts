import type { z } from 'zod';
import { exampleSocketEvents } from './examples.ts';
import { jsonSchema } from './json-schema.ts';

export interface SocketEventDef {
  readonly summary: string;
  /** The payload of the event. */
  readonly data: z.ZodType;
}
export type SocketEventCatalog = Readonly<Record<string, SocketEventDef>>;

/** Events the server sends to the browser. Core has none yet. */
export const coreSocketEvents = {} satisfies SocketEventCatalog;

export const socketEventCatalog = {
  ...coreSocketEvents,
  ...exampleSocketEvents,
};

/** The AsyncAPI 3 document: one channel and one `send` operation per event. */
export function asyncApiDocument(
  catalog: SocketEventCatalog = socketEventCatalog,
) {
  const events = Object.entries(catalog);
  const build = <T>(value: (name: string, def: SocketEventDef) => T) =>
    Object.fromEntries(
      events.map(([name, def]) => [name, value(name, def)] as const),
    );
  return {
    asyncapi: '3.1.0',
    info: {
      title: 'Live events',
      version: '1.0.0',
      description:
        'Socket.IO events that the server sends to a signed-in browser.',
      contact: {
        name: 'Maintainers',
        url: 'https://example.com',
        email: 'maintainers@example.com',
      },
      license: { name: 'MIT', url: 'https://opensource.org/license/mit' },
      tags: [{ name: 'live', description: 'Live updates over Socket.IO.' }],
    },
    defaultContentType: 'application/json',
    // Socket.IO runs on the API's own host.
    servers: {
      api: {
        host: 'localhost:3000',
        protocol: 'wss',
        description: 'The API (local address).',
      },
    },
    channels: build((name) => ({
      address: name,
      messages: { [name]: { $ref: `#/components/messages/${name}` } },
    })),
    operations: build((name, def) => ({
      action: 'send',
      summary: def.summary,
      description: def.summary,
      channel: { $ref: `#/channels/${name}` },
      messages: [{ $ref: `#/channels/${name}/messages/${name}` }],
    })),
    components: {
      messages: build((name, def) => ({
        name,
        summary: def.summary,
        payload: jsonSchema(def.data, 'output'),
      })),
    },
  };
}
