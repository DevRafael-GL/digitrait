import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHARSETS, readCharacters, splitCharacters } from '../src/core/charsets.ts';

const customText = CHARSETS.find(charset => charset.isCustom)!;

test('um emoji composto conta como um caractere só', () => {
  assert.deepEqual(splitCharacters('a👨‍👩‍👧b'), ['a', '👨‍👩‍👧', 'b']);
});

test('um conjunto pronto devolve as próprias letras, sem ordem fixa', () => {
  const { letters, inOrder, byBrightness } = readCharacters(CHARSETS[0]);
  assert.equal(letters.join(''), '0123456789');
  assert.equal(inOrder, false);
  assert.equal(byBrightness, false);
});

test('no texto próprio os espaços viram um ponto, também entre o fim e o começo', () => {
  const { letters, inOrder } = readCharacters(customText, '  oi   mundo ');
  assert.equal(letters.join(''), 'oi·mundo·');
  assert.equal(inOrder, true);
});

test('texto vazio volta para os números', () => {
  assert.equal(readCharacters(customText, '   ').letters.join(''), '0123456789');
});
