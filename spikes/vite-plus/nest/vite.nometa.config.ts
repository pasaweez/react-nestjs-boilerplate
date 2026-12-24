import { defineConfig } from 'vite-plus';
export default defineConfig({ test: { include: ['test/**/*.test.ts'] }, oxc: { decorator: { legacy: true, emitDecoratorMetadata: false } } });
