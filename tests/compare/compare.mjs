// Compara o site publicado com o que está na pasta agora. Precisa do Chrome (ou da variável CHROME).
// Uso: npm run comparar          (contra origin/master)
//      npm run comparar -- HEAD  (contra outro commit ou branch)
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PROJETO, PASTA_TEMPORARIA, PUBLICADO } from './browser.mjs';

// monta em uma pasta temporária a versão que serve de referência
async function prepararReferencia(referencia) {
  const codigo = path.join(PASTA_TEMPORARIA, 'codigo');
  for (const pasta of [codigo, PUBLICADO]) fs.rmSync(pasta, { recursive: true, force: true });
  fs.mkdirSync(codigo, { recursive: true });
  const pacote = path.join(PASTA_TEMPORARIA, 'codigo.tar');
  execFileSync('git', ['archive', '--format=tar', `--output=${pacote}`, referencia], { cwd: PROJETO });
  execFileSync('tar', ['-xf', '../codigo.tar'], { cwd: codigo });

  // a versão antiga, em JavaScript puro, é publicada como está; a com Vite precisa ser compilada
  if (!fs.existsSync(path.join(codigo, 'vite.config.js'))) return fs.cpSync(codigo, PUBLICADO, { recursive: true });
  const vite = await import(pathToFileURL(path.join(PROJETO, 'node_modules/vite/dist/node/index.js')).href);
  await vite.build({ root: codigo, configFile: false, base: './', build: { outDir: PUBLICADO }, logLevel: 'error' });
}

const rodar = argumentos =>
  new Promise(ok => {
    const processo = spawn(process.execPath, argumentos, { cwd: import.meta.dirname });
    let saida = '';
    processo.stdout.on('data', parte => (saida += parte));
    processo.stderr.on('data', parte => (saida += parte));
    const limite = setTimeout(() => processo.kill(), 180000);
    processo.on('close', codigo => {
      clearTimeout(limite);
      console.log(saida);
      ok(codigo === 0 ? null : argumentos.join(' '));
    });
  });

const referencia = process.argv[2] ?? 'origin/master';
await prepararReferencia(referencia);
console.log(`Comparando dist/ com ${referencia}\n`);

// de duas em duas, para não abrir navegadores demais ao mesmo tempo
const falhas = [];
for (const dupla of [
  [['controls.mjs'], ['gestures.mjs', 'celular']],
  [
    ['gestures.mjs', 'desktop'],
    ['gestures.mjs', 'arquivos'],
  ],
]) {
  falhas.push(...(await Promise.all(dupla.map(rodar))).filter(Boolean));
}
console.log(falhas.length ? `DIFERENÇAS ou falhas em: ${falhas.join(', ')}` : 'Nenhuma diferença.');
process.exit(falhas.length ? 1 : 0);
