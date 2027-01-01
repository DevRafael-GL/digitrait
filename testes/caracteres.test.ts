import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONJUNTOS, lerCaracteres, separarCaracteres } from '../src/caracteres.ts';

const meuTexto = CONJUNTOS.find(conjunto => conjunto.proprio)!;

test('um emoji composto conta como um caractere só', () => {
  assert.deepEqual(separarCaracteres('a👨‍👩‍👧b'), ['a', '👨‍👩‍👧', 'b']);
});

test('um conjunto pronto devolve as próprias letras, sem ordem fixa', () => {
  const { letras, emOrdem, porBrilho } = lerCaracteres(CONJUNTOS[0]);
  assert.equal(letras.join(''), '0123456789');
  assert.equal(emOrdem, false);
  assert.equal(porBrilho, false);
});

test('no texto próprio os espaços viram um ponto, também entre o fim e o começo', () => {
  const { letras, emOrdem } = lerCaracteres(meuTexto, '  oi   mundo ');
  assert.equal(letras.join(''), 'oi·mundo·');
  assert.equal(emOrdem, true);
});

test('texto vazio volta para os números', () => {
  assert.equal(lerCaracteres(meuTexto, '   ').letras.join(''), '0123456789');
});
