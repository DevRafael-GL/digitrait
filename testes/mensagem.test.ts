import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esconderMensagem } from '../src/mensagem.ts';
import { CELULA } from '../src/particulas.ts';
import type { Particulas } from '../src/tipos.ts';

const NUMEROS = Array.from('0123456789');
const COLUNAS = 40;
const LINHAS = 30;

// só o que a mensagem lê e escreve num retrato
function criarRetrato() {
  const celulas = COLUNAS * LINHAS;
  const atributos = {
    destaque: [new Float32Array(celulas).fill(1)],
    digito: [new Float32Array(celulas)],
    corFoto: [new Float32Array(celulas * 3)],
  };
  return { largura: COLUNAS * CELULA, altura: LINHAS * CELULA, atributos } as unknown as Particulas;
}

const destacadas = (retrato: Particulas) => retrato.atributos.destaque[0].reduce((soma, valor) => soma + valor, 0);

test('sem mensagem, a tira não muda e nada fica destacado', () => {
  const retrato = criarRetrato();
  const { tira, bloco } = esconderMensagem(retrato, NUMEROS, '   ', null);
  assert.deepEqual(tira, NUMEROS);
  assert.equal(bloco, null);
  assert.equal(destacadas(retrato), 0);
});

test('a mensagem entra no ponto escolhido e as letras vão para o fim da tira', () => {
  const retrato = criarRetrato();
  const { tira, bloco } = esconderMensagem(retrato, NUMEROS, 'oi', { x: 0.5, y: 0.5 });
  assert.deepEqual(tira, [...NUMEROS, 'o', 'i']);
  assert.deepEqual(bloco, { x: 14, y: 15, largura: 12, altura: 1 });
  const primeira = 15 * COLUNAS + 14 + 5; // linha, coluna do bloco e a folga para centralizar
  assert.deepEqual([...retrato.atributos.digito[0].slice(primeira, primeira + 2)], [10, 11]);
  assert.equal(destacadas(retrato), 2);
});

test('as palavras quebram de linha inteiras, uma linha sim e outra não', () => {
  const retrato = criarRetrato();
  const { bloco } = esconderMensagem(retrato, NUMEROS, 'aaaaaaaaaa bbbbbbbbbb', { x: 0, y: 0 });
  assert.equal(bloco!.altura, 3);
  assert.equal(destacadas(retrato), 20);
});

test('uma palavra maior que a linha é cortada sem perder letras', () => {
  const retrato = criarRetrato();
  const { tira, bloco } = esconderMensagem(retrato, NUMEROS, 'x'.repeat(30), { x: 1, y: 1 });
  assert.equal(bloco!.altura, 5);
  assert.equal(destacadas(retrato), 30);
  assert.deepEqual(tira, [...NUMEROS, 'x']);
});

test('no local automático, a mensagem procura a área clara', () => {
  const retrato = criarRetrato();
  const [cores] = retrato.atributos.corFoto;
  for (let y = 0; y < LINHAS; y++) cores.fill(1, y * COLUNAS * 3, (y * COLUNAS + 14) * 3);
  assert.equal(esconderMensagem(retrato, NUMEROS, 'oi', null).bloco!.x, 2);
});
