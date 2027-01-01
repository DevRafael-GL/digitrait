// Regras de arquitetura: quem pode importar quem.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.join(import.meta.dirname, '..', 'src');
const modules = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .map(file => file.replaceAll('\\', '/'))
  .filter(file => file.endsWith('.ts'));

// o que cada módulo importa (os `import type` somem na compilação e não contam)
const dependencies = new Map(
  modules.map(moduleName => {
    const code = readFileSync(path.join(root, moduleName), 'utf8');
    const imports = [...code.matchAll(/^(?:import|export) (?!type )(?:[^;']*?from )?'(\.[^']+)';/gm)];
    return [moduleName, imports.map(match => path.posix.join(path.posix.dirname(moduleName), match[1]))];
  }),
);

// todos os módulos que `origin` alcança, direta ou indiretamente
function reachable(origin: string, visited = new Set<string>()) {
  for (const destination of dependencies.get(origin)!) {
    if (visited.has(destination)) continue;
    visited.add(destination);
    reachable(destination, visited);
  }
  return visited;
}

test('não há dependências circulares entre os módulos', () => {
  assert.deepEqual(
    modules.filter(moduleName => reachable(moduleName).has(moduleName)),
    [],
  );
});

// acha o módulo pelo nome do arquivo, para a regra continuar valendo se ele mudar de pasta
function locate(name: string) {
  const moduleName = modules.find(modulePath => path.posix.basename(modulePath) === name);
  assert.ok(moduleName, `não achei o módulo ${name}`);
  return moduleName;
}

test('o worker do vídeo não depende da página', () => {
  assert.equal(reachable(locate('videoWorker.ts')).has(locate('dom.ts')), false);
});

test('a pasta core não importa nada das outras pastas', () => {
  const outside = modules
    .filter(moduleName => moduleName.startsWith('core/'))
    .flatMap(moduleName => {
      const code = readFileSync(path.join(root, moduleName), 'utf8');
      // aqui os `import type` também contam: a base não deve nem conhecer o resto
      return [...code.matchAll(/(?:from|^import)\s+'(\.[^']+)'/gm)]
        .map(match => path.posix.join('core', match[1]!))
        .filter(destination => !destination.startsWith('core/'))
        .map(destination => `${moduleName} -> ${destination}`);
    });
  assert.ok(modules.some(moduleName => moduleName.startsWith('core/')));
  assert.deepEqual(outside, []);
});

test('a pasta portrait só conhece a si mesma, o core e o audio', () => {
  const allowed = ['portrait/', 'core/', 'audio/'];
  const portraitModules = modules.filter(moduleName => moduleName.startsWith('portrait/'));
  const outside = portraitModules.flatMap(moduleName => {
    const code = readFileSync(path.join(root, moduleName), 'utf8');
    return [...code.matchAll(/(?:from|^import)\s+'(\.[^']+)'/gm)]
      .map(match => path.posix.join('portrait', match[1]!))
      .filter(destination => !allowed.some(folder => destination.startsWith(folder)))
      .map(destination => `${moduleName} -> ${destination}`);
  });
  assert.ok(portraitModules.length);
  assert.deepEqual(outside, []);
});

test('só o main.ts importa o app.ts, que fica no topo', () => {
  const importers = modules.filter(moduleName => dependencies.get(moduleName)!.includes('app.ts'));
  assert.deepEqual(importers, ['main.ts']);
});
