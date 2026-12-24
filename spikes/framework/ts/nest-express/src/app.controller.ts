import { Body, Controller, Get, HttpCode, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard.js';
import { DbService } from './db.service.js';
import { AreaDto, LoginDto } from './dto.js';
import { RateGuard } from './rate.guard.js';

const toArea = (r: any) => ({ id: r.id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radius_km, minMagnitude: r.min_magnitude });

@Controller()
export class AppController {
  constructor(private readonly db: DbService, private readonly jwt: JwtService) {}

  @Get('health') health() { return { status: 'ok' }; }

  @Get('public/quakes') @UseGuards(RateGuard)
  async quakes(@Query('minMag') minMag?: string) {
    const r = await this.db.pool.query('SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50', [Number(minMag ?? 0) || 0]);
    return r.rows;
  }

  @Post('auth/login') @HttpCode(200)
  async login(@Body() b: LoginDto) {
    if (b.email !== 'demo@example.com' || b.password !== 'password123') throw new UnauthorizedException();
    return { accessToken: await this.jwt.signAsync({ sub: '1' }) };
  }

  @Get('me/areas') @UseGuards(AuthGuard)
  async areas(@Req() req: any) {
    const r = await this.db.pool.query('SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50', [req.userId]);
    return r.rows.map(toArea);
  }

  @Post('me/areas') @UseGuards(AuthGuard)
  async create(@Req() req: any, @Body() a: AreaDto) {
    const r = await this.db.pool.query('INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, name, lat, lon, radius_km, min_magnitude', [req.userId, a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude]);
    return toArea(r.rows[0]);
  }

  @Get('boom') boom() { throw new Error('boom'); }
}
