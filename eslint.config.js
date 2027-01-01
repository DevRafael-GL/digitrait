// Verificador do código: as regras recomendadas do ESLint e do TypeScript.
// A formatação fica por conta do Prettier, então não há regras de estilo aqui.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import ts from 'typescript-eslint';

export default defineConfig({ ignores: ['dist/'] }, js.configs.recommended, ts.configs.recommended);
