import { BadRequestException, Body, Controller, Get, Inject, NotFoundException, Param, Post } from '@nestjs/common';
import type { CreateUserDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Post()
  create(@Body() dto: CreateUserDto) {
    if (typeof dto?.name !== 'string' || !dto.name) throw new BadRequestException('name required');
    return this.users.create(dto);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    const user = await this.users.get(Number(id));
    if (!user) throw new NotFoundException();
    return user;
  }
}
