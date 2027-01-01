// Regras de arquitetura: quem pode importar quem.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const raiz = path.join(import.meta.dirname, '..', 'src');
const modulos = readdirSync(raiz, { recursive: true, encoding: 'utf8' })
  .map(arquivo => arquivo.replaceAll('\\', '/'))
  .filter(arquivo => arquivo.endsWith('.ts'));

// o que cada módulo importa (os `import type` somem na compilação e não contam)
const dependencias = new Map(
  modulos.map(modulo => {
    const codigo = readFileSync(path.join(raiz, modulo), 'utf8');
    const importados = [...codigo.matchAll(/^(?:import|export) (?!type )(?:[^;']*?from )?'(\.[^']+)';/gm)];
    return [modulo, importados.map(achado => path.posix.join(path.posix.dirname(modulo), achado[1]))];
  }),
);

// todos os módulos que `origem` alcança, direta ou indiretamente
function alcancados(origem: string, vistos = new Set<string>()) {
  for (const destino of dependencias.get(origem)!) {
    if (vistos.has(destino)) continue;
    vistos.add(destino);
    alcancados(destino, vistos);
  }
  return vistos;
}

test('não há dependências circulares entre os módulos', () => {
  assert.deepEqual(
    modulos.filter(modulo => alcancados(modulo).has(modulo)),
    [],
  );
});

// acha o módulo pelo nome do arquivo, para a regra continuar valendo se ele mudar de pasta
function localizar(nome: string) {
  const modulo = modulos.find(caminho => path.posix.basename(caminho) === nome);
  assert.ok(modulo, `não achei o módulo ${nome}`);
  return modulo;
}

test('o worker do vídeo não depende da página', () => {
  assert.equal(alcancados(localizar('trabalhador.ts')).has(localizar('dom.ts')), false);
});
