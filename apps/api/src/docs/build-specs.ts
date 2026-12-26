import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { asyncApiDocument, openApiWebhooks } from '@repo/schemas';
import { createApp } from '../app.ts';
import type { Auth } from '../auth/auth.ts';
import type { Config } from '../config.ts';

const openApiConfig = () =>
  new DocumentBuilder()
    .setTitle('API')
    .setDescription('The REST API and the webhooks it sends.')
    .setVersion('1.0.0')
    .setOpenAPIVersion('3.1.0')
    .setContact(
      'Maintainers',
      'https://example.com',
      'maintainers@example.com',
    )
    .setLicense('MIT', 'https://opensource.org/license/mit')
    .addServer('/', 'This API')
    .addCookieAuth('better-auth.session_token')
    .addTag('public', 'No sign-in needed.')
    .addTag('private', 'Needs a signed-in session.')
    .addTag('webhooks', 'Events this API sends to your endpoints.')
    .build();

/**
 * Both documents, as plain JSON. No `init()`: nothing connects to Redis or the database, and the
 * values of `config` do not reach the documents.
 */
export async function buildSpecs(config: Config) {
  // No route runs here, and the auth routes are not documented.
  // No base path: the committed documents must be the same for every deployment.
  const app = await createApp(
    { ...config, BASE_PATH: '' },
    { authFactory: () => ({}) as Auth },
  );
  try {
    const openapi = SwaggerModule.createDocument(app, {
      ...openApiConfig(),
      webhooks: openApiWebhooks() as never,
    });
    return JSON.parse(
      JSON.stringify({
        'openapi.json': openapi,
        'asyncapi.yaml': asyncApiDocument(),
      }),
    ) as Record<'openapi.json' | 'asyncapi.yaml', unknown>;
  } finally {
    await app.close();
  }
}
