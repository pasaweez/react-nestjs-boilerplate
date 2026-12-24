import { Body, Controller, Get, HttpCode, Module, Post, Query, UseGuards, ValidationPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BearerGuard } from '../common/guard.js';
import { findStations, saveArea } from '../common/store.js';
import { StationsPageDto, StationsQueryDto, WatchAreaDto, WatchAreaResponseDto } from './dto.js';

@ApiTags('areas')
@ApiBearerAuth()
@UseGuards(BearerGuard)
@Controller('areas')
class AreasController {
  @Post()
  @HttpCode(201)
  @ApiOperation({ operationId: 'createArea', summary: 'Create a watch area', description: 'Alerts fire when readings inside the area pass a threshold.' })
  @ApiResponse({ status: 201, type: WatchAreaResponseDto })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  create(@Body() body: WatchAreaDto) { return saveArea(body); }
}

@ApiTags('stations')
@Controller('public/stations')
class StationsController {
  @Get()
  @ApiOperation({ operationId: 'listStations', summary: 'List air-quality stations', description: 'Filter by district and minimum PM2.5, 20 per page.' })
  @ApiResponse({ status: 200, type: StationsPageDto })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  list(@Query() q: StationsQueryDto) { return findStations(q as any); }
}

@Module({ controllers: [AreasController, StationsController], providers: [BearerGuard] })
export class AppModule {}

// default pipe options people usually pick: transform, whitelist, forbidNonWhitelisted
export const pipe = () => new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });

// A+ : same pipe, but exceptionFactory flattens the ValidationError tree to {path, code, message}
import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
const flat = (errs: ValidationError[], prefix = ''): { path: string; code: string; message: string }[] =>
  errs.flatMap((e) => {
    const path = prefix ? `${prefix}.${e.property}` : e.property;
    const own = Object.entries(e.constraints ?? {}).map(([code, message]) => ({ path, code, message }));
    return [...own, ...flat(e.children ?? [], path)];
  });
export const pipeStructured = () => new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true,
  exceptionFactory: (errs) => new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: flat(errs) }) });
