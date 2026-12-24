import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { apiReference } from '@scalar/nestjs-api-reference';

export type Variant = 'a' | 'a2' | 'b' | 'n';

export async function buildApp(variant: Variant, opts: { logger?: boolean } = {}) {
  let mod: any;
  mod = await import(`./${variant === 'a2' ? 'a' : variant}/app.js`);
  // mod = await import(`./c/app.js`);
  const app = await NestFactory.create<NestFastifyApplication>(mod.AppModule, new FastifyAdapter(), { logger: opts.logger ? ['error', 'warn'] : false });
  if (variant === 'n') (globalThis as any).__nConv = mod.standardSchemaConverter;
  if (variant === 'a') app.useGlobalPipes(mod.pipe());
  if (variant === 'n') app.useGlobalPipes(mod.pipe());
  if (variant === 'a2') app.useGlobalPipes(mod.pipeStructured());
  return app;
}

export function buildDoc(app: NestFastifyApplication, variant: Variant) {
  const cfg = new DocumentBuilder()
    .setTitle('Weather Watch API').setVersion('0.1.0').setDescription('Watch areas and air-quality stations.')
    .setContact('Maintainers', 'https://example.com/contact', 'maintainers@example.com')
    .addServer(process.env.SERVER_URL ?? 'http://127.0.0.1:3000').addTag('areas', 'Watch areas').addTag('stations', 'Public stations')
    .addBearerAuth().setOpenAPIVersion('3.1.0').build();
  const nMod = variant === 'n' ? { standardSchemaConverter: (globalThis as any).__nConv } : {};
  const doc = SwaggerModule.createDocument(app, cfg, nMod);
  return variant === 'b' ? cleanupOpenApiDoc(doc) : doc;
}

if (process.argv[1] && /server\.(js|ts)$/.test(process.argv[1])) {
  const variant = (process.env.VARIANT ?? 'a') as Variant;
  const port = Number(process.env.PORT ?? 3000);
  buildApp(variant, { logger: true }).then(async (app) => {
    if (process.env.DOCS === '1') {
      const doc = buildDoc(app, variant);
      SwaggerModule.setup('docs', app, doc); // Swagger UI at /docs (needs @fastify/static)
      app.use('/reference', apiReference({ content: doc, withFastify: true })); // Scalar at /reference
    }
    await app.listen(port, '127.0.0.1');
    console.log(`variant ${variant} on ${port}`);
  });
}
