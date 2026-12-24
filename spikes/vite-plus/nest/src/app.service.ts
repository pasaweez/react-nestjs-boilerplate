import { Injectable } from '@nestjs/common';
import { GreeterService } from './greeter.service.js';

@Injectable()
export class AppService {
  // constructor injection by emitted design:paramtypes metadata, no @Inject token
  constructor(private readonly greeter: GreeterService) {}
  hello(): string {
    return this.greeter.greet('quake');
  }
}
