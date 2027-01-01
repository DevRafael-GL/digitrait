// Verificador do código: as regras recomendadas do ESLint e do TypeScript.
// A formatação fica por conta do Prettier, então não há regras de estilo aqui.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import ts from 'typescript-eslint';

export default defineConfig({ ignores: ['dist/'] }, js.configs.recommended, ts.configs.recommended, {
  // os roteiros de comparação rodam no Node
  files: ['testes/**/*.mjs'],
  languageOptions: {
    globals: { process: 'readonly', console: 'readonly', fetch: 'readonly', WebSocket: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly' },
  },
});
