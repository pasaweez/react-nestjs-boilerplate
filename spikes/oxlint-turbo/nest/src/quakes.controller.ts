import { Body, Controller, Get, Inject, Param, Post, Query } from '@nestjs/common';
import { AppService } from './app.service.js';
import { GreeterService } from './greeter.service.js';

export class CreateQuakeDto {
  mag!: number;
  place!: string;
}

@Controller('quakes')
export class QuakesController {
  constructor(
    private readonly app: AppService,
    private readonly greeter: GreeterService,
    @Inject('REGION') private readonly region: string,
  ) {}

  @Get()
  list(@Query('min') min?: string): string {
    return `${this.app.hello()} ${this.region} ${min ?? ''}`;
  }

  @Get(':id')
  one(@Param('id') id: string): string {
    return this.greeter.greet(id);
  }

  @Post()
  add(@Body() body: CreateQuakeDto): CreateQuakeDto {
    return body;
  }
}
