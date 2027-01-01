import assert from 'node:assert/strict';
import { test } from 'node:test';
import { embedMessage } from '../src/portrait/hiddenMessage.ts';
import { CELL } from '../src/portrait/particles.ts';
import type { Particles } from '../src/core/types.ts';

const DIGITS = Array.from('0123456789');
const COLUMNS = 40;
const ROWS = 30;

// só o que a mensagem lê e escreve num retrato
function createPortrait() {
  const cells = COLUMNS * ROWS;
  const attributes = {
    highlight: [new Float32Array(cells).fill(1)],
    digit: [new Float32Array(cells)],
    photoColor: [new Float32Array(cells * 3)],
  };
  return { width: COLUMNS * CELL, height: ROWS * CELL, attributes } as unknown as Particles;
}

const highlighted = (portrait: Particles) => portrait.attributes.highlight[0].reduce((sum, value) => sum + value, 0);

test('sem mensagem, a tira não muda e nada fica destacado', () => {
  const portrait = createPortrait();
  const { strip, block } = embedMessage(portrait, DIGITS, '   ', null);
  assert.deepEqual(strip, DIGITS);
  assert.equal(block, null);
  assert.equal(highlighted(portrait), 0);
});

test('a mensagem entra no ponto escolhido e as letras vão para o fim da tira', () => {
  const portrait = createPortrait();
  const { strip, block } = embedMessage(portrait, DIGITS, 'oi', { x: 0.5, y: 0.5 });
  assert.deepEqual(strip, [...DIGITS, 'o', 'i']);
  assert.deepEqual(block, { x: 14, y: 15, width: 12, height: 1 });
  const first = 15 * COLUMNS + 14 + 5; // linha, coluna do bloco e a folga para centralizar
  assert.deepEqual([...portrait.attributes.digit[0].slice(first, first + 2)], [10, 11]);
  assert.equal(highlighted(portrait), 2);
});

test('as palavras quebram de linha inteiras, uma linha sim e outra não', () => {
  const portrait = createPortrait();
  const { block } = embedMessage(portrait, DIGITS, 'aaaaaaaaaa bbbbbbbbbb', { x: 0, y: 0 });
  assert.equal(block!.height, 3);
  assert.equal(highlighted(portrait), 20);
});

test('uma palavra maior que a linha é cortada sem perder letras', () => {
  const portrait = createPortrait();
  const { strip, block } = embedMessage(portrait, DIGITS, 'x'.repeat(30), { x: 1, y: 1 });
  assert.equal(block!.height, 5);
  assert.equal(highlighted(portrait), 30);
  assert.deepEqual(strip, [...DIGITS, 'x']);
});

test('no local automático, a mensagem procura a área clara', () => {
  const portrait = createPortrait();
  const [colors] = portrait.attributes.photoColor;
  for (let y = 0; y < ROWS; y++) colors.fill(1, y * COLUMNS * 3, (y * COLUMNS + 14) * 3);
  assert.equal(embedMessage(portrait, DIGITS, 'oi', null).block!.x, 2);
});
