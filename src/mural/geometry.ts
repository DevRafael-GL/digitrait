// Contas de posição e tamanho. Não mexem na tela nem no estado.
import type { Piece } from '../core/types.ts';

export const clampToRange = (value: number, minimum: number, maximum: number) =>
  Math.min(Math.max(value, minimum), maximum);

// largura / altura do que aparece: a da foto, ou a do recorte feito pela grade
export const pieceAspectRatio = ({ image, crop }: Piece) => crop ?? image.width / image.height;

// x e y são o centro, em fração do mural; `width` é fração da largura dele.
// A altura vem da proporção da própria foto: trocar o formato não distorce ninguém.
export function box(piece: Piece, l: number, a: number) {
  const { x, y, width } = piece;
  const w = width * l;
  const h = w / pieceAspectRatio(piece);
  return { x: x * l - w / 2, y: y * a - h / 2, w, h };
}

// Onde a foto fica dentro do quadro recortado. Com zoom 1 ela o enche; `focusX` e `focusY`
// (de 0 a 1) dizem qual parte aparece. Sem ajuste, o meio, puxado para o rosto.
export function photoInFrame({ image, zoom = 1, focusX = 0.5, focusY = 0.35 }: Piece, width: number, height: number) {
  const scale = Math.max(width / image.width, height / image.height) * zoom;
  const w = image.width * scale,
    h = image.height * scale;
  return { x: (width - w) * focusX, y: (height - h) * focusY, w, h };
}

// o zoom em que a foto aparece inteira dentro do quadro
export function fullPhotoZoom(piece: Piece) {
  const ratio = (pieceAspectRatio(piece) * piece.image.height) / piece.image.width;
  return Math.min(ratio, 1 / ratio);
}

// a mesma função desenha a prévia e a imagem final
// cantos: de 0 (retos) a 100 (o lado menor vira um semicírculo; num quadro quadrado, um círculo)
export const cornerRadius = (piece: Piece, width: number, height: number) =>
  (((piece.corners ?? 0) / 100) * Math.min(width, height)) / 2;

// ao mudar o formato do quadro a foto ocupa a mesma área: ida e volta não a encolhem
export function keepArea(piece: Piece, previousAspectRatio: number) {
  piece.width = clampToRange(piece.width * Math.sqrt(pieceAspectRatio(piece) / previousAspectRatio), 0.1, 2);
}
