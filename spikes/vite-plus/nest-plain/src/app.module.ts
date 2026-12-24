import { Module } from '@nestjs/common';
import { AppService } from './app.service.js';
import { GreeterService } from './greeter.service.js';

@Module({ providers: [GreeterService, AppService] })
export class AppModule {}
