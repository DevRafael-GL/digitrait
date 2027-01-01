// Transforma os pixels lidos em partículas (os dados de cada número).

import type { Sample, Characters, Particles } from '../core/types.ts';

export const CELL = 8; // espaço de cada número, nas unidades do retrato

// Copia as cores da foto (0 a 255, com transparência) para as partículas (0 a 1, sem ela)
export function paintParticles(photoColor: Float32Array, pixels: Uint8ClampedArray) {
  for (let i = 0; i < photoColor.length / 3; i++) {
    for (let c = 0; c < 3; c++) photoColor[i * 3 + c] = pixels[i * 4 + c] / 255;
  }
}

export function createParticles({ columns, lines, pixels }: Sample): Particles {
  const total = columns * lines;
  const destination = new Float32Array(total * 2); // posição final
  const photoColor = new Float32Array(total * 3); // cor do pixel
  const randomness = new Float32Array(total * 4); // sorteios do movimento
  const digit = new Float32Array(total); // qual caractere (preenchido por distributeCharacters)
  const highlight = new Float32Array(total); // 1 = letra da mensagem escondida

  for (let i = 0; i < total; i++) {
    destination[i * 2] = ((i % columns) + 0.5) * CELL;
    destination[i * 2 + 1] = (Math.floor(i / columns) + 0.5) * CELL;
    for (let c = 0; c < 4; c++) randomness[i * 4 + c] = Math.random();
  }

  paintParticles(photoColor, pixels);

  return {
    total,
    width: columns * CELL,
    height: lines * CELL,
    attributes: {
      destination: [destination, 2],
      photoColor: [photoColor, 3],
      randomness: [randomness, 4],
      digit: [digit, 1],
      highlight: [highlight, 1],
    },
  };
}

// Escolhe o caractere de cada partícula: sorteado, em sequência para
// formar um texto, ou pelo brilho do ponto (ASCII)
export function distributeCharacters(
  { attributes, width }: Particles,
  count: number,
  { inOrder, byBrightness }: Pick<Characters, 'inOrder' | 'byBrightness'>,
) {
  const [colors] = attributes.photoColor;
  const [digit] = attributes.digit;
  const columns = width / CELL;
  let lineStart = 0;
  for (let i = 0; i < digit.length; i++) {
    // cada linha começa num ponto sorteado do texto, para as repetições não formarem listras
    if (i % columns === 0) lineStart = Math.floor(Math.random() * count);
    if (byBrightness) {
      const light = 0.299 * colors[i * 3] + 0.587 * colors[i * 3 + 1] + 0.114 * colors[i * 3 + 2];
      const contrast = Math.min(Math.max((light - 0.05) / 0.82, 0), 1); // o mesmo do shader
      // expoente < 1 clareia os meios-tons; o sorteio mistura os níveis vizinhos,
      // para o degradê não virar degraus
      const level = Math.pow(contrast, 0.7) * (count - 1);
      digit[i] = Math.floor(level + Math.random());
      continue;
    }
    digit[i] = inOrder ? (lineStart + (i % columns)) % count : Math.floor(Math.random() * count);
  }
}
