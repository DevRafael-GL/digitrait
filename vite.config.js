import { cpSync } from 'node:fs';
import { defineConfig } from 'vite';

// Os scripts ainda são clássicos, e o Vite só empacota módulos: copiamos a pasta como está.
// Sai daqui quando o projeto passar a usar import/export.
const copiarScripts = () => ({
  name: 'copiar-scripts-classicos',
  apply: 'build',
  closeBundle: () => cpSync('js', 'dist/js', { recursive: true }),
});

export default defineConfig({
  base: './', // caminhos relativos: o site fica em /digitrait/ no GitHub Pages
  plugins: [copiarScripts()],
});
