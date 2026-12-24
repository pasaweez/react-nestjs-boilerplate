// Variant N: Nest 12 built-in Standard Schema support (no nestjs-zod): @Body({ schema }), StandardSchemaValidationPipe,
// and @nestjs/swagger standardSchemaConverter fed by zod's own z.toJSONSchema(). Same contracts package as B.
import { Body, Controller, Get, HttpCode, Module, NotFoundException, Param, ParseIntPipe, Post, Query, StandardSchemaValidationPipe, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { StationsPage, StationsQuery, WatchAreaInput, WatchAreaResponse } from '../contracts/index.js';
import { findStations, getArea, saveArea } from './store.js';
import { BearerGuard } from './guard.js';

@ApiTags('areas')
@ApiBearerAuth()
@UseGuards(BearerGuard)
@Controller('areas')
class AreasController {
  @Post()
  @HttpCode(201)
  @ApiOperation({ operationId: 'createArea', summary: 'Create a watch area', description: 'Alerts fire when readings inside the area pass a threshold.' })
  @ApiResponse({ status: 201, standardSchema: WatchAreaResponse })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  create(@Body({ schema: WatchAreaInput }) body: WatchAreaInput) { return saveArea(body); }

  @Get(':id')
  @ApiOperation({ operationId: 'getArea', summary: 'Get one watch area' })
  @ApiParam({ name: 'id', type: 'integer' })
  @ApiResponse({ status: 200, standardSchema: WatchAreaResponse })
  @ApiResponse({ status: 404, description: 'Not found' })
  get(@Param('id', ParseIntPipe) id: number) { const a = getArea(id); if (!a) throw new NotFoundException(); return a; }
}

@ApiTags('stations')
@Controller('public/stations')
class StationsController {
  @Get()
  @ApiOperation({ operationId: 'listStations', summary: 'List air-quality stations', description: 'Filter by district and minimum PM2.5, 20 per page.' })
  @ApiResponse({ status: 200, standardSchema: StationsPage })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  list(@Query({ schema: StationsQuery }) q: StationsQuery) { return findStations(q); }
}

@Module({ controllers: [AreasController, StationsController], providers: [BearerGuard] })
export class AppModule {}

export const pipe = () => new StandardSchemaValidationPipe();
export const standardSchemaConverter = (schema: unknown, { schemaType }: { schemaType: 'input' | 'output' }) =>
  ({ schema: z.toJSONSchema(schema as z.ZodType, { io: schemaType === 'input' ? 'input' : 'output', target: 'draft-2020-12', unrepresentable: 'any' }) });
