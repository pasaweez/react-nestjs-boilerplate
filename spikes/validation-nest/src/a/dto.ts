// Variant A: class-validator + class-transformer + @nestjs/swagger decorators (NestJS default).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, MinLength,
  Validate, ValidateIf, ValidateNested, ValidatorConstraint, ValidatorConstraintInterface, ValidationArguments,
} from 'class-validator';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

@ValidatorConstraint({ name: 'tempMinNotAboveMax' })
class TempMinNotAboveMax implements ValidatorConstraintInterface {
  validate(min: number, args: ValidationArguments) { return min <= (args.object as AlertsDto).temperatureMax; }
  defaultMessage() { return 'temperatureMin must be <= temperatureMax'; }
}

export class AlertsDto {
  @ApiProperty({ minimum: 0, maximum: 1000 }) @IsNumber() @Min(0) @Max(1000) pm25!: number;
  @ApiProperty({ minimum: -50, maximum: 60 }) @IsNumber() @Min(-50) @Max(60) temperatureMax!: number;
  @ApiPropertyOptional({ minimum: -50, maximum: 60 }) @IsOptional() @IsNumber() @Min(-50) @Max(60) @Validate(TempMinNotAboveMax) temperatureMin?: number;
  @ApiProperty({ minimum: 0, maximum: 300 }) @IsNumber() @Min(0) @Max(300) windGust!: number;
  @ApiProperty({ minimum: 0, maximum: 500 }) @IsNumber() @Min(0) @Max(500) rain!: number;
}
export class QuietHoursDto {
  @ApiProperty({ pattern: HHMM.source }) @IsString() @Matches(HHMM) start!: string;
  @ApiProperty({ pattern: HHMM.source }) @IsString() @Matches(HHMM) end!: string;
}
export class PrefsDto {
  @ApiProperty({ enum: ['metric', 'imperial'] }) @IsIn(['metric', 'imperial']) units!: 'metric' | 'imperial';
  @ApiProperty({ enum: ['off', 'daily', 'weekly'] }) @IsIn(['off', 'daily', 'weekly']) digest!: 'off' | 'daily' | 'weekly';
  @ApiProperty() @IsBoolean() notifyEmail!: boolean;
  @ApiProperty() @IsBoolean() notifyWebhook!: boolean;
}
export class WatchAreaDto {
  @ApiProperty({ minLength: 1, maxLength: 80 }) @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) description?: string;
  @ApiProperty({ minimum: -90, maximum: 90 }) @IsNumber() @Min(-90) @Max(90) lat!: number;
  @ApiProperty({ minimum: -180, maximum: 180 }) @IsNumber() @Min(-180) @Max(180) lon!: number;
  @ApiProperty({ minimum: 1, maximum: 200 }) @IsNumber() @Min(1) @Max(200) radiusKm!: number;
  @ApiProperty({ type: AlertsDto }) @IsDefined() @ValidateNested() @Type(() => AlertsDto) alerts!: AlertsDto;
  @ApiProperty({ type: [String], maxItems: 5, items: { type: 'string', minLength: 1, maxLength: 24 } })
  @IsArray() @ArrayMaxSize(5) @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(24, { each: true }) tags!: string[];
  @ApiProperty({ enum: ['info', 'warning', 'severe'] }) @IsIn(['info', 'warning', 'severe']) severity!: 'info' | 'warning' | 'severe';
  @ApiProperty({ type: 'integer', minimum: 0, maximum: 1440 }) @IsInt() @Min(0) @Max(1440) cooldownMinutes!: number;
  // required when prefs.notifyWebhook is true; if present it must be https
  @ApiPropertyOptional({ format: 'uri', pattern: '^https://' })
  @ValidateIf((o: WatchAreaDto) => o.webhookUrl !== undefined || o.prefs?.notifyWebhook === true)
  @IsUrl({ protocols: ['https'], require_protocol: true }) webhookUrl?: string;
  @ApiProperty({ type: QuietHoursDto }) @IsDefined() @ValidateNested() @Type(() => QuietHoursDto) quietHours!: QuietHoursDto;
  @ApiProperty({ type: PrefsDto }) @IsDefined() @ValidateNested() @Type(() => PrefsDto) prefs!: PrefsDto;
}

// response side
export class WatchAreaResponseDto extends WatchAreaDto {
  @ApiProperty({ type: 'integer' }) id!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class StationsQueryDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 60 }) @IsOptional() @IsString() @MinLength(1) @MaxLength(60) district?: string;
  @ApiPropertyOptional({ minimum: 0, maximum: 1000 }) @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1000) minPm25?: number;
  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 10000, default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page: number = 1;
}
export class StationDto {
  @ApiProperty() id!: string; @ApiProperty() name!: string; @ApiProperty() district!: string; @ApiProperty() pm25!: number;
}
export class EchoDto {
  @ApiPropertyOptional() district?: string; @ApiPropertyOptional() minPm25?: number; @ApiProperty() page!: number;
  @ApiProperty() minPm25Type!: string; @ApiProperty() pageType!: string;
}
export class StationsPageDto {
  @ApiProperty({ type: [StationDto] }) items!: StationDto[];
  @ApiProperty({ type: 'integer' }) page!: number;
  @ApiProperty({ type: 'integer' }) total!: number;
  @ApiProperty({ type: EchoDto }) echo!: EchoDto;
}
