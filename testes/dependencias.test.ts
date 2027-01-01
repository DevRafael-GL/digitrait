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
  assert.equal(reachable(locate('trabalhador.ts')).has(locate('dom.ts')), false);
});
