import assert from 'node:assert/strict';
import { test } from 'node:test';
import { box, photoInFrame, keepArea, cornerRadius, fullPhotoZoom } from '../src/mural/geometry.ts';
import type { Piece } from '../src/core/types.ts';

// uma foto em pé, no meio do mural, ocupando metade da largura
const createPiece = (overrides: Partial<Piece> = {}) =>
  ({ image: { width: 100, height: 200 }, x: 0.5, y: 0.5, width: 0.5, ...overrides }) as Piece;

test('a caixa da peça segue a proporção da foto, ou a do recorte', () => {
  assert.deepEqual(box(createPiece(), 1000, 800), { x: 250, y: -100, w: 500, h: 1000 });
  assert.deepEqual(box(createPiece({ crop: 1 }), 1000, 800), { x: 250, y: 150, w: 500, h: 500 });
});

test('a foto enche o quadro recortado e puxa para o rosto', () => {
  assert.deepEqual(photoInFrame(createPiece(), 100, 100), { x: 0, y: -35, w: 100, h: 200 });
});

test('o zoom da foto inteira faz ela caber no quadro', () => {
  assert.equal(fullPhotoZoom(createPiece({ crop: 1 })), 0.5);
});

test('com os cantos no máximo, o lado menor vira um semicírculo', () => {
  assert.equal(cornerRadius(createPiece({ corners: 100 }), 200, 100), 50);
});

test('mudar o formato do quadro mantém a área da foto', () => {
  const piece = createPiece({ width: 0.4 });
  keepArea(piece, 2);
  assert.equal(piece.width, 0.2);
});
