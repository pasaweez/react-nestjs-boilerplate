import 'reflect-metadata';
import { runSpec } from '../shared/spec.js';
import { AppModule } from './app.module.js';

await runSpec(AppModule);
