import { defineConfig } from 'vite';
export default defineConfig({ build: { lib: { entry: 'src/entry.ts', formats: ['es'], fileName: 'entry' }, minify: true, outDir: 'dist', emptyOutDir: true }, logLevel: 'warn' });
