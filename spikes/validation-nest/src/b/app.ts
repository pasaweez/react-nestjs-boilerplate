// Variant B: zod 4 + nestjs-zod (createZodDto, ZodValidationPipe, cleanupOpenApiDoc). Schemas live in packages/contracts.
import { Body, Controller, Get, HttpCode, Module, Post, Query, UseGuards } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { createZodDto, ZodValidationPipe } from 'nestjs-zod';
import { StationsPage, StationsQuery, WatchAreaInput, WatchAreaResponse } from '../../packages/contracts/src/index.js';
import { findStations, saveArea } from '../common/store.js';
import { BearerGuard } from '../common/guard.js';

export class WatchAreaDto extends createZodDto(WatchAreaInput) {}
class WatchAreaResponseDto extends createZodDto(WatchAreaResponse) {}
class StationsQueryDto extends createZodDto(StationsQuery) {}
class StationsPageDto extends createZodDto(StationsPage) {}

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
  list(@Query() q: StationsQueryDto) { return findStations(q); }
}

@Module({ controllers: [AreasController, StationsController], providers: [BearerGuard, { provide: APP_PIPE, useClass: ZodValidationPipe }] })
export class AppModule {}
