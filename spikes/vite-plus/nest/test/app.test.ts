import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { AppService } from '../src/app.service.js';
import { GreeterService } from '../src/greeter.service.js';

describe('AppService', () => {
  it('emits design:paramtypes', () => {
    expect(Reflect.getMetadata('design:paramtypes', AppService)).toEqual([GreeterService]);
  });
  it('resolves constructor injection without @Inject', async () => {
    const mod = await Test.createTestingModule({ providers: [GreeterService, AppService] }).compile();
    expect(mod.get(AppService).hello()).toBe('hello quake');
  });
});
