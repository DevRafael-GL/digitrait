// Compara o site publicado com o que está na pasta agora. Precisa do Chrome (ou da variável CHROME).
// Uso: npm run comparar          (contra origin/master)
//      npm run comparar -- HEAD  (contra outro commit ou branch)
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PROJECT_ROOT, TEMP_DIR, PUBLISHED_DIR } from './browser.mjs';

// monta em uma pasta temporária a versão que serve de referência
async function prepareReference(reference) {
  const code = path.join(TEMP_DIR, 'codigo');
  for (const folder of [code, PUBLISHED_DIR]) fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(code, { recursive: true });
  const tarFile = path.join(TEMP_DIR, 'codigo.tar');
  execFileSync('git', ['archive', '--format=tar', `--output=${tarFile}`, reference], { cwd: PROJECT_ROOT });
  execFileSync('tar', ['-xf', '../codigo.tar'], { cwd: code });

  // a versão antiga, em JavaScript puro, é publicada como está; a com Vite precisa ser compilada
  if (!fs.existsSync(path.join(code, 'vite.config.js'))) return fs.cpSync(code, PUBLISHED_DIR, { recursive: true });
  const vite = await import(pathToFileURL(path.join(PROJECT_ROOT, 'node_modules/vite/dist/node/index.js')).href);
  await vite.build({ root: code, configFile: false, base: './', build: { outDir: PUBLISHED_DIR }, logLevel: 'error' });
}

const run = args =>
  new Promise(ok => {
    const child = spawn(process.execPath, args, { cwd: import.meta.dirname });
    let output = '';
    child.stdout.on('data', chunk => (output += chunk));
    child.stderr.on('data', chunk => (output += chunk));
    const timer = setTimeout(() => child.kill(), 180000);
    child.on('close', code => {
      clearTimeout(timer);
      console.log(output);
      ok(code === 0 ? null : args.join(' '));
    });
  });

const reference = process.argv[2] ?? 'origin/master';
await prepareReference(reference);
console.log(`Comparando dist/ com ${reference}\n`);

// de duas em duas, para não abrir navegadores demais ao mesmo tempo
const failures = [];
for (const batch of [
  [['controls.mjs'], ['gestures.mjs', 'celular']],
  [
    ['gestures.mjs', 'desktop'],
    ['gestures.mjs', 'arquivos'],
  ],
]) {
  failures.push(...(await Promise.all(batch.map(run))).filter(Boolean));
}
console.log(failures.length ? `DIFERENÇAS ou falhas em: ${failures.join(', ')}` : 'Nenhuma diferença.');
process.exit(failures.length ? 1 : 0);
