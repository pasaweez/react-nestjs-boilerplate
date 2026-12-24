import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AuthGuard } from './auth.guard.js';
import { DbService } from './db.service.js';
import { RateGuard } from './rate.guard.js';

export const SECRET = 'spike-secret-spike-secret-spike-0';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 10_000, limit: 20 }]),
    JwtModule.register({ secret: SECRET, signOptions: { algorithm: 'HS256', expiresIn: '15m' } }),
  ],
  controllers: [AppController],
  providers: [DbService, AuthGuard, RateGuard],
})
export class AppModule {}
