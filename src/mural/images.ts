// A versão colorida de cada foto e a miniatura dela.
import type { Piece } from '../core/types.ts';
import type { ColorAdjustment } from './types.ts';

// ---------- Cor ----------
// Calculada pixel a pixel (o ctx.filter não é confiável no Safari). A foto da peça nunca é alterada:
// a versão colorida é feita à parte, então voltar os ajustes a zero devolve as cores originais.
export const COLOR_ADJUSTMENTS: ColorAdjustment[] = ['brightness', 'contrast', 'saturation', 'temperature']; // de -100 a 100

const COLOR_PREVIEW_SIDE = 640; // na prévia, menor para o controle não engasgar; o mural final é calculado em tamanho cheio

function colorize(image: ImageBitmap, piece: Piece, maxSide = Infinity) {
  const [brightness, contrast, saturation, temperature] = COLOR_ADJUSTMENTS.map(name => piece[name] ?? 0);
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = data.data;
  // temperatura, brilho e contraste dependem só do próprio canal: uma tabela para cada um
  const strength = 1 + (contrast / 100) * (contrast < 0 ? 0.8 : 1);
  const [r, g, b] = [0.4, 0, -0.4].map(warmth =>
    Uint8ClampedArray.from(
      { length: 256 },
      (_, v) => (v + temperature * warmth + brightness * 0.9 - 128) * strength + 128,
    ),
  );
  const live = 1 + saturation / 100;
  for (let i = 0; i < pixels.length; i += 4) {
    const vr = r[pixels[i]],
      vg = g[pixels[i + 1]],
      vb = b[pixels[i + 2]];
    const gray = 0.299 * vr + 0.587 * vg + 0.114 * vb;
    pixels[i] = gray + (vr - gray) * live;
    pixels[i + 1] = gray + (vg - gray) * live;
    pixels[i + 2] = gray + (vb - gray) * live;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

const coloredCache = new WeakMap<ImageBitmap, { key: string; canvas: HTMLCanvasElement }>(); // foto -> a versão colorida da prévia e os ajustes que a geraram

export function pieceSource(piece: Piece, isComplete = false) {
  if (COLOR_ADJUSTMENTS.every(name => !piece[name])) return piece.image;
  if (isComplete) return colorize(piece.image, piece);
  const key = COLOR_ADJUSTMENTS.map(name => piece[name] ?? 0).join();
  let done = coloredCache.get(piece.image);
  if (done?.key !== key)
    coloredCache.set(piece.image, (done = { key, canvas: colorize(piece.image, piece, COLOR_PREVIEW_SIDE) }));
  return done!.canvas;
}

export function createThumbnail(image: ImageBitmap) {
  const thumbnail = document.createElement('canvas');
  thumbnail.width = thumbnail.height = 48;
  const side = Math.min(image.width, image.height);
  thumbnail
    .getContext('2d')!
    .drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 48, 48);
  return thumbnail;
}

export function paintThumbnail(piece: Piece) {
  const source = pieceSource(piece);
  const side = Math.min(source.width, source.height);
  piece.thumbnail
    .getContext('2d')!
    .drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, 48, 48);
}
