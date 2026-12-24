import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule, docConfig, pipe } from './app';

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(pipe());
  if (process.argv[2] === 'serve') {
    await app.listen(Number(process.env.PORT ?? 56412), '127.0.0.1');
  } else {
    process.stdout.write(JSON.stringify(SwaggerModule.createDocument(app, docConfig()), null, 2) + '\n');
    await app.close();
  }
}
main();
