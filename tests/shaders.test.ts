// O WebGL ignora, sem erro, um nome que não existe no shader. Estes testes avisam.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FRAGMENT_SHADER, GRAIN_SHADER, SCREEN_FRAGMENT_SHADER, VERTEX_SHADER } from '../src/portrait/shaders.ts';
import { createParticles } from '../src/portrait/particles.ts';

const source = (file: string) => readFileSync(new URL('../src/portrait/' + file, import.meta.url), 'utf8');
// o código que manda valores para os shaders
const code = source('renderer.ts') + source('screenPasses.ts');

const declared = (shader: string, qualifier: 'uniform' | 'in') =>
  [...shader.matchAll(new RegExp(`^${qualifier} \\w+ ([^;]+);`, 'gm'))]
    .flatMap(([, names]) => names!.split(','))
    .map(name => name.trim().replace(/\[\d+\]$/, ''))
    .sort();

const listed = (list: string) =>
  [...code.match(new RegExp(`const ${list} = \\[([^\\]]*)\\]`))![1]!.matchAll(/'(\w+)'/g)].map(match => match[1]!);

const requested = (program: string) =>
  [...code.matchAll(new RegExp(`getUniformLocation\\(${program}, '(\\w+)'\\)`, 'g'))].map(match => match[1]!);

test('o programa dos números recebe todos os uniforms que declara', () => {
  const both = new Set([...declared(VERTEX_SHADER, 'uniform'), ...declared(FRAGMENT_SHADER, 'uniform')]);
  // a tira de caracteres usa a textura 0, que já é a padrão
  both.delete('strip');
  assert.deepEqual([...listed('uniformNames'), ...requested('program')].sort(), [...both].sort());
});

test('os programas de redução e de granulado recebem os nomes certos', () => {
  assert.deepEqual(requested('downscaleProgram').sort(), declared(SCREEN_FRAGMENT_SHADER, 'uniform'));
  assert.deepEqual(listed('grainNames').sort(), declared(GRAIN_SHADER, 'uniform'));
});

test('cada atributo das partículas existe no shader', () => {
  const { attributes } = createParticles({ columns: 2, lines: 2, pixels: new Uint8ClampedArray(4 * 4) });
  assert.deepEqual(Object.keys(attributes).sort(), declared(VERTEX_SHADER, 'in'));
});
