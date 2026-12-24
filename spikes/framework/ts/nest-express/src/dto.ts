import { IsNumber, IsString, Length, Max, Min } from 'class-validator';

export class LoginDto {
  @IsString() email: string;
  @IsString() password: string;
}
export class AreaDto {
  @IsString() @Length(1, 80) name: string;
  @IsNumber() @Min(-90) @Max(90) lat: number;
  @IsNumber() @Min(-180) @Max(180) lon: number;
  @IsNumber() @Min(1) @Max(500) radiusKm: number;
  @IsNumber() @Min(0) @Max(10) minMagnitude: number;
}
