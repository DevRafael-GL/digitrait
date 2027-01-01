import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGif, createPalette } from '../src/export/gifEncoder.ts';

const COLOR_ADJUSTMENTS = [
  [255, 0, 0],
  [0, 0, 255],
  [0, 255, 0],
  [255, 255, 255],
];

// imagem RGBA com as quatro cores em ordem embaralhada (sempre a mesma)
function createImage(pixels: number) {
  let seed = 1;
  const data = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    seed = (seed * 16807) % 2147483647;
    data.set([...COLOR_ADJUSTMENTS[seed % COLOR_ADJUSTMENTS.length], 255], i * 4);
  }
  return data;
}

// O caminho inverso do LZW, para conferir que o arquivo guarda os pixels certos
function decompress(bytes: number[]) {
  const CLEAR_CODE = 256;
  const END = 257;
  const output: number[] = [];
  let dictionary: number[][] = [];
  let previous: number[] | null = null;
  let bits = 9;
  let position = 0;
  const read = () => {
    let code = 0;
    for (let i = 0; i < bits; i++, position++) code |= ((bytes[position >> 3] >> (position & 7)) & 1) << i;
    return code;
  };
  for (;;) {
    const code = read();
    if (code === END) return output;
    if (code === CLEAR_CODE) {
      dictionary = Array.from({ length: 258 }, (_, i) => [i]);
      bits = 9;
      previous = null;
      continue;
    }
    const sequence: number[] = dictionary[code] ?? [...previous!, previous![0]];
    output.push(...sequence);
    if (previous && dictionary.length < 4096) dictionary.push([...previous, sequence[0]]);
    previous = sequence;
    if (dictionary.length === 1 << bits && bits < 12) bits++;
  }
}

test('a paleta guarda as cores que existem na imagem', () => {
  const palette = createPalette([createImage(2000)]);
  const inPalette = new Set(Array.from({ length: 256 }, (_, i) => palette.slice(i * 3, i * 3 + 3).join()));
  for (const color of COLOR_ADJUSTMENTS) assert.ok(inPalette.has(color.join()), `faltou a cor ${color}`);
});

// 40 mil pixels embaralhados enchem o dicionário, que precisa recomeçar no meio
test('o GIF gerado devolve os mesmos pixels ao ser lido', async () => {
  const side = 200;
  const image = createImage(side * side);
  const palette = createPalette([image]);
  const gif = createGif(side, side, palette, 5);
  gif.add(image);
  const file = new Uint8Array(await gif.finish().arrayBuffer());

  assert.equal(String.fromCharCode(...file.slice(0, 6)), 'GIF89a');
  assert.equal(file.at(-1), 0x3b);

  // cabeçalho, paleta, repetição, controle do quadro e descrição da imagem vêm antes dos pixels
  let i = 13 + 768 + 19 + 8 + 10 + 1;
  const compressed: number[] = [];
  while (file[i]) {
    compressed.push(...file.slice(i + 1, i + 1 + file[i]));
    i += file[i] + 1;
  }
  const readPixels = decompress(compressed).flatMap(index => [...palette.slice(index * 3, index * 3 + 3), 255]);
  assert.deepEqual(new Uint8ClampedArray(readPixels), image);
});
