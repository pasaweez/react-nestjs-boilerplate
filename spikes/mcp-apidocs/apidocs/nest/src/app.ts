import 'reflect-metadata';
import { Body, Controller, Get, Module, Post, Query, Headers, UnauthorizedException, UseGuards, CanActivate, ExecutionContext, Injectable, ValidationPipe, HttpCode } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiResponse, ApiTags, ApiOperation, DocumentBuilder } from '@nestjs/swagger';
import { IsNumber, IsString, Min, Max, MinLength, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class Quake {
  @ApiProperty() id!: string;
  @ApiProperty() mag!: number;
  @ApiProperty() place!: string;
  @ApiProperty({ type: 'integer' }) time!: number;
  @ApiProperty() lat!: number;
  @ApiProperty() lon!: number;
}
export class AreaInput {
  @ApiProperty({ minLength: 1, maxLength: 80 }) @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @ApiProperty({ minimum: -90, maximum: 90 }) @IsNumber() @Min(-90) @Max(90) lat!: number;
  @ApiProperty({ minimum: -180, maximum: 180 }) @IsNumber() @Min(-180) @Max(180) lon!: number;
  @ApiProperty({ minimum: 1, maximum: 500 }) @IsNumber() @Min(1) @Max(500) radiusKm!: number;
  @ApiProperty({ minimum: 0, maximum: 10 }) @IsNumber() @Min(0) @Max(10) minMagnitude!: number;
}
export class Area extends AreaInput {
  @ApiProperty({ type: 'integer' }) id!: number;
}
export class Unauthorized { @ApiProperty() error!: string; }
export class FieldError { @ApiProperty() field!: string; @ApiProperty() message!: string; }
export class ValidationError { @ApiProperty({ type: [FieldError] }) errors!: FieldError[]; }

@Injectable()
export class BearerGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    if (ctx.switchToHttp().getRequest().headers.authorization !== 'Bearer demo') throw new UnauthorizedException({ error: 'unauthorized' });
    return true;
  }
}

const quakes: Quake[] = [{ id: 'q1', mag: 5.4, place: 'Tokyo', time: 1766100000000, lat: 35.7, lon: 139.8 }];
const areas: Area[] = [];

@ApiTags('quakes')
@Controller('public')
export class PublicController {
  @Get('quakes')
  @ApiOperation({ operationId: 'listQuakes', summary: 'List recent quakes', description: 'Up to 50 recent quakes, optionally filtered by minimum magnitude.' })
  @ApiResponse({ status: 200, type: [Quake] })
  list(@Query('minMag') minMag?: string): Quake[] { return quakes.filter((q) => q.mag >= Number(minMag ?? 0)); }
}

@ApiTags('areas')
@ApiBearerAuth()
@UseGuards(BearerGuard)
@Controller('me')
export class MeController {
  @Get('areas')
  @ApiOperation({ operationId: 'listAreas', summary: 'List my watch areas', description: 'Watch areas of the signed-in user.' })
  @ApiResponse({ status: 200, type: [Area] })
  @ApiResponse({ status: 401, type: Unauthorized })
  list(): Area[] { return areas; }

  @Post('areas')
  @HttpCode(201)
  @ApiOperation({ operationId: 'addArea', summary: 'Add a watch area', description: 'Creates a watch area. Alerts fire for quakes inside it.' })
  @ApiResponse({ status: 201, type: Area })
  @ApiResponse({ status: 400, type: ValidationError })
  @ApiResponse({ status: 401, type: Unauthorized })
  add(@Body() body: AreaInput): Area { const a = { id: areas.length + 1, ...body }; areas.push(a); return a; }
}

@Module({ controllers: [PublicController, MeController], providers: [BearerGuard] })
export class AppModule {}

export const pipe = () => new ValidationPipe({
  exceptionFactory: (errs) => {
    const { BadRequestException } = require('@nestjs/common');
    return new BadRequestException({ errors: errs.map((e) => ({ field: e.property, message: Object.values(e.constraints ?? {})[0] })) });
  },
});
export const docConfig = () => new DocumentBuilder().setTitle('Quake Watch API').setVersion('0.1.0').setDescription('Quake feed and watch areas.').setContact('Quake Watch maintainers', 'https://example.com/contact', 'maintainers@example.com').addServer('http://127.0.0.1:56412').addTag('quakes', 'Public quake data').addTag('areas', 'Watch areas').addBearerAuth().setOpenAPIVersion('3.1.0').build();
