import { Injectable } from '@nestjs/common';

@Injectable()
export class GreeterService {
  greet(name: string): string {
    return `hello ${name}`;
  }
}
