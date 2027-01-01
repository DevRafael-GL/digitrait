// Leitura da foto: nada aqui sabe como os números serão desenhados.

import type { Sample } from '../core/types.ts';

export const openPhoto = (file: Blob) => createImageBitmap(file);

// como a foto está posicionada dentro do retrato; quem muda é o framingGestures.ts
export const framing = { zoom: 1, x: 0, y: 0 };

// Reduz a foto até que 1 pixel corresponda a 1 número
// `sharpness` vai de 0 (como na foto) a 1; `contrast`, de -0.5 a 0.5
export function samplePhoto(
  image: ImageBitmap,
  columns: number,
  sharpness = 0,
  contrast = 0,
  { zoom, x, y } = framing,
): Sample {
  const lines = Math.max(1, Math.round((columns * image.height) / image.width));
  const small = document.createElement('canvas');
  small.width = columns;
  small.height = lines;
  const ctx = small.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  // a foto pode ser ampliada e deslocada (x e y são frações do retrato); o que sobra fica preto
  ctx.drawImage(image, columns * ((1 - zoom) / 2 + x), lines * ((1 - zoom) / 2 + y), columns * zoom, lines * zoom);
  const pixels = ctx.getImageData(0, 0, columns, lines).data;
  if (contrast !== 0) {
    // afasta (ou aproxima) cada cor do cinza médio
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) pixels[i + c] = 128 + (pixels[i + c] - 128) * (1 + contrast);
    }
  }
  if (sharpness > 0) enhance(pixels, columns, lines, sharpness);
  return { columns, lines, pixels };
}

// Realça contornos: cada ponto se afasta da média dos vizinhos (máscara de nitidez)
// A soma dos vizinhos é reaproveitada de um ponto para o seguinte (primeiro nas linhas,
// depois nas colunas), senão 2 milhões de pixels travariam a página
function enhance(pixels: Uint8ClampedArray, width: number, height: number, strength: number) {
  const radius = Math.max(1, Math.round(width / 150)); // mesmo efeito em qualquer nível de detalhe
  const lines = new Int32Array(width * height * 3); // soma dos vizinhos de cada lado
  for (let y = 0; y < height; y++) {
    for (let c = 0; c < 3; c++) {
      const start = y * width;
      let sum = 0;
      for (let x = 0; x < Math.min(radius, width); x++) sum += pixels[(start + x) * 4 + c];
      for (let x = 0; x < width; x++) {
        if (x + radius < width) sum += pixels[(start + x + radius) * 4 + c];
        if (x - radius > 0) sum -= pixels[(start + x - radius - 1) * 4 + c];
        lines[(start + x) * 3 + c] = sum;
      }
    }
  }
  const sums = new Int32Array(width * 3); // soma do quadrado em volta, coluna por coluna
  const join = (y: number, sign: number) => {
    for (let k = 0, j = y * width * 3; k < sums.length; k++, j++) sums[k] += sign * lines[j];
  };
  for (let y = 0; y < Math.min(radius, height); y++) join(y, 1);
  for (let y = 0; y < height; y++) {
    if (y + radius < height) join(y + radius, 1);
    if (y - radius > 0) join(y - radius - 1, -1);
    const atY = Math.min(height - 1, y + radius) - Math.max(0, y - radius) + 1;
    for (let x = 0; x < width; x++) {
      const neighbors = atY * (Math.min(width - 1, x + radius) - Math.max(0, x - radius) + 1);
      const i = (y * width + x) * 4;
      // a lista de pixels já limita o resultado entre 0 e 255
      for (let c = 0; c < 3; c++) pixels[i + c] += 2 * strength * (pixels[i + c] - sums[x * 3 + c] / neighbors);
    }
  }
}
