import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC compila os decorators com metadados (necessários para a injeção de dependências do NestJS).
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.spec.ts'],
    environment: 'node',
  },
});
