import { lingui } from '@lingui/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // One .env at the repo root for every app.
  envDir: '../..',
  resolve: { alias: { '@': `${import.meta.dirname}/src` } },
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      generatedRouteTree: './src/routeTree.gen.ts',
    }),
    react(),
    lingui({
      macroTransform: true,
      // Not in dev: one missing text there fails the whole catalog.
      failOnMissing: command === 'build',
      failOnCompileError: true,
    }),
    tailwindcss(),
  ],
  // localhost, not an IP: a passkey rpID must be a host name.
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
}));
