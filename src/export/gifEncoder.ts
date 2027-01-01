// Codificador de GIF animado, sem bibliotecas.
// Um GIF usa no máximo 256 cores e comprime cada quadro com o algoritmo LZW.

// ---------- 1. Escolher as 256 cores (corte pela mediana) ----------
// Começa com um grupo com todos os pixels e vai partindo o grupo mais variado ao meio.
export function createPalette(samples: Uint8ClampedArray[]) {
  const pixels: number[][] = [];
  for (const data of samples) {
    for (let i = 0; i < data.length; i += 4 * 7) pixels.push([data[i], data[i + 1], data[i + 2]]);
  }

  function measure(group: number[][]) {
    let channel = 0,
      band = 0;
    for (let c = 0; c < 3; c++) {
      let min = 255,
        max = 0;
      for (const p of group) {
        if (p[c] < min) min = p[c];
        if (p[c] > max) max = p[c];
      }
      if (max - min > band) {
        band = max - min;
        channel = c;
      }
    }
    return { group, channel, weight: band * group.length };
  }

  const boxes = [measure(pixels)];
  while (boxes.length < 256) {
    let largest = 0;
    for (let i = 1; i < boxes.length; i++) if (boxes[i].weight > boxes[largest].weight) largest = i;
    const { group, channel, weight } = boxes[largest];
    if (!weight) break; // não há mais o que dividir
    group.sort((a, b) => a[channel] - b[channel]);
    const middle = group.length >> 1;
    boxes.splice(largest, 1, measure(group.slice(0, middle)), measure(group.slice(middle)));
  }

  const palette = new Uint8Array(256 * 3); // o que sobrar fica preto
  boxes.forEach(({ group }, i) => {
    for (let c = 0; c < 3; c++) palette[i * 3 + c] = Math.round(group.reduce((s, p) => s + p[c], 0) / group.length);
  });
  return palette;
}

// ---------- 2. Trocar cada pixel pelo número da cor mais parecida ----------
function toIndices(data: Uint8ClampedArray, palette: Uint8Array, cache: Int16Array) {
  const indices = new Uint8Array(data.length / 4);
  for (let i = 0; i < indices.length; i++) {
    const r = data[i * 4] >> 3,
      g = data[i * 4 + 1] >> 3,
      b = data[i * 4 + 2] >> 3;
    const key = (r << 10) | (g << 5) | b;
    if (cache[key] < 0) {
      let best = 0,
        smallest = Infinity;
      for (let c = 0; c < 256; c++) {
        const dr = palette[c * 3] - r * 8 - 4;
        const dg = palette[c * 3 + 1] - g * 8 - 4;
        const db = palette[c * 3 + 2] - b * 8 - 4;
        const distance = dr * dr + dg * dg + db * db;
        if (distance < smallest) {
          smallest = distance;
          best = c;
        }
      }
      cache[key] = best;
    }
    indices[i] = cache[key];
  }
  return indices;
}

// ---------- 3. Comprimir com LZW ----------
// Sequências que se repetem ganham um código próprio num dicionário.
function compress(indices: Uint8Array) {
  const CLEAR_CODE = 256,
    END = 257;
  const output: number[] = [];
  const dictionary = new Map<number, number>();
  let next = 258,
    bits = 9,
    buffer = 0,
    leftover = 0;

  function emit(code: number) {
    buffer |= code << leftover;
    leftover += bits;
    while (leftover >= 8) {
      output.push(buffer & 255);
      buffer >>= 8;
      leftover -= 8;
    }
  }

  emit(CLEAR_CODE);
  let current = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const key = (current << 8) | indices[i];
    const code = dictionary.get(key);
    if (code !== undefined) {
      current = code;
      continue;
    }
    emit(current);
    if (next === 4096) {
      // dicionário cheio: recomeça
      emit(CLEAR_CODE);
      dictionary.clear();
      next = 258;
      bits = 9;
    } else {
      if (next >= 1 << bits) bits++;
      dictionary.set(key, next++);
    }
    current = indices[i];
  }
  emit(current);
  if (next >= 1 << bits && bits < 12) bits++;
  emit(END);
  if (leftover) output.push(buffer & 255);
  return output;
}

// ---------- 4. Montar o arquivo ----------
// `delay` é o tempo de cada quadro em centésimos de segundo.
export function createGif(width: number, height: number, palette: Uint8Array<ArrayBuffer>, delay: number) {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const cache = new Int16Array(32768).fill(-1);
  const bytes = (list: number[]) => parts.push(Uint8Array.from(list));
  const twoBytes = (n: number) => [n & 255, n >> 8];
  const text = (t: string) => [...t].map(c => c.charCodeAt(0));

  bytes([...text('GIF89a'), ...twoBytes(width), ...twoBytes(height), 0xf7, 0, 0]);
  parts.push(palette);
  bytes([0x21, 0xff, 11, ...text('NETSCAPE2.0'), 3, 1, 0, 0, 0]); // repetir para sempre

  return {
    add(data: Uint8ClampedArray) {
      bytes([0x21, 0xf9, 4, 0, ...twoBytes(delay), 0, 0]);
      bytes([0x2c, 0, 0, 0, 0, ...twoBytes(width), ...twoBytes(height), 0, 8]);
      const compressed = compress(toIndices(data, palette, cache));
      for (let i = 0; i < compressed.length; i += 255) {
        const block = compressed.slice(i, i + 255);
        bytes([block.length, ...block]);
      }
      bytes([0]);
    },
    finish() {
      bytes([0x3b]);
      return new Blob(parts, { type: 'image/gif' });
    },
  };
}
