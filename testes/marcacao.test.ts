// `$('nome')` devolve nulo, sem erro de tipo, se o id não existe. Estes testes avisam.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const src = new URL('../src/', import.meta.url);
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]!));

const sources = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .filter(file => file.endsWith('.ts'))
  .map(file => readFileSync(new URL(file.replace(/\\/g, '/'), src), 'utf8'))
  .join('\n')
  .replace(/\/\/.*$/gm, ''); // sem os comentários

test('todo id pedido pelo código existe no HTML', () => {
  const requested = [...sources.matchAll(/(?<![\w$])\$(?:<\w+>)?\('([\w-]+)'\)/g)].map(match => match[1]!);
  assert.deepEqual([...new Set(requested.filter(id => !ids.has(id)))], []);
});

test('todo id citado pelo próprio HTML existe', () => {
  const cited = [...html.matchAll(/\s(?:for|aria-controls|aria-labelledby)="([^"]+)"/g)].flatMap(match =>
    match[1]!.split(' '),
  );
  assert.deepEqual(
    cited.filter(id => !ids.has(id)),
    [],
  );
});

test('os controles do editor do mural existem para cada propriedade', () => {
  const colors = ['brightness', 'contrast', 'saturation', 'temperature'];
  for (const name of [...colors, 'straighten', 'corners', 'border', 'feather'])
    for (const id of [`mural-${name}`, `mural-${name}-value`]) assert.ok(ids.has(id), id);
});

test('todo seletor do código aponta para algo que existe', () => {
  const classes = new Set([...html.matchAll(/\sclass="([^"]+)"/g)].flatMap(match => match[1]!.split(' ')));
  // nomes de grupo vêm do HTML ou de botões criados pelo código
  const names = new Set(
    [...html.matchAll(/\sname="([^"]+)"/g), ...sources.matchAll(/\.name = '([\w-]+)'/g)].map(match => match[1]!),
  );
  const selectors = [
    ...sources.matchAll(/(?:querySelector(?:All)?(?:<\w+>)?|closest(?:<\w+>)?)\(\s*(['"`])(.*?)\1/g),
  ].map(match => match[2]!);
  const missing = selectors.flatMap(selector => [
    ...[...selector.matchAll(/\[name="([\w-]+)"\]/g)].filter(([, name]) => !names.has(name!)),
    ...[...selector.matchAll(/#([a-z][\w-]*)/g)].filter(([, id]) => !ids.has(id!)),
    ...[...selector.matchAll(/(?<![\w$])\.([a-z][\w-]*)/g)].filter(([, name]) => !classes.has(name!)),
  ]);
  assert.deepEqual(
    missing.map(match => match[0]),
    [],
  );
});
