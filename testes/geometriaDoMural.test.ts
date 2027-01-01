import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caixa, fotoNoQuadro, manterArea, raioDosCantos, zoomDaFotoInteira } from '../src/mural/geometria.ts';
import type { Peca } from '../src/tipos.ts';

// uma foto em pé, no meio do mural, ocupando metade da largura
const criarPeca = (mudancas: Partial<Peca> = {}) =>
  ({ imagem: { width: 100, height: 200 }, x: 0.5, y: 0.5, largura: 0.5, ...mudancas }) as Peca;

test('a caixa da peça segue a proporção da foto, ou a do recorte', () => {
  assert.deepEqual(caixa(criarPeca(), 1000, 800), { x: 250, y: -100, w: 500, h: 1000 });
  assert.deepEqual(caixa(criarPeca({ corte: 1 }), 1000, 800), { x: 250, y: 150, w: 500, h: 500 });
});

test('a foto enche o quadro recortado e puxa para o rosto', () => {
  assert.deepEqual(fotoNoQuadro(criarPeca(), 100, 100), { x: 0, y: -35, w: 100, h: 200 });
});

test('o zoom da foto inteira faz ela caber no quadro', () => {
  assert.equal(zoomDaFotoInteira(criarPeca({ corte: 1 })), 0.5);
});

test('com os cantos no máximo, o lado menor vira um semicírculo', () => {
  assert.equal(raioDosCantos(criarPeca({ cantos: 100 }), 200, 100), 50);
});

test('mudar o formato do quadro mantém a área da foto', () => {
  const peca = criarPeca({ largura: 0.4 });
  manterArea(peca, 2);
  assert.equal(peca.largura, 0.2);
});
