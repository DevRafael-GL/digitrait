// Codificador de GIF animado, sem bibliotecas.
// Um GIF usa no máximo 256 cores e comprime cada quadro com o algoritmo LZW.

// ---------- 1. Escolher as 256 cores (corte pela mediana) ----------
// Começa com um grupo com todos os pixels e vai partindo o grupo mais variado ao meio.
export function criarPaleta(amostras: Uint8ClampedArray[]) {
  const pixels: number[][] = [];
  for (const dados of amostras) {
    for (let i = 0; i < dados.length; i += 4 * 7) pixels.push([dados[i], dados[i + 1], dados[i + 2]]);
  }

  function medir(grupo: number[][]) {
    let canal = 0,
      faixa = 0;
    for (let c = 0; c < 3; c++) {
      let min = 255,
        max = 0;
      for (const p of grupo) {
        if (p[c] < min) min = p[c];
        if (p[c] > max) max = p[c];
      }
      if (max - min > faixa) {
        faixa = max - min;
        canal = c;
      }
    }
    return { grupo, canal, peso: faixa * grupo.length };
  }

  const caixas = [medir(pixels)];
  while (caixas.length < 256) {
    let maior = 0;
    for (let i = 1; i < caixas.length; i++) if (caixas[i].peso > caixas[maior].peso) maior = i;
    const { grupo, canal, peso } = caixas[maior];
    if (!peso) break; // não há mais o que dividir
    grupo.sort((a, b) => a[canal] - b[canal]);
    const meio = grupo.length >> 1;
    caixas.splice(maior, 1, medir(grupo.slice(0, meio)), medir(grupo.slice(meio)));
  }

  const paleta = new Uint8Array(256 * 3); // o que sobrar fica preto
  caixas.forEach(({ grupo }, i) => {
    for (let c = 0; c < 3; c++) paleta[i * 3 + c] = Math.round(grupo.reduce((s, p) => s + p[c], 0) / grupo.length);
  });
  return paleta;
}

// ---------- 2. Trocar cada pixel pelo número da cor mais parecida ----------
function indexar(dados: Uint8ClampedArray, paleta: Uint8Array, memoria: Int16Array) {
  const indices = new Uint8Array(dados.length / 4);
  for (let i = 0; i < indices.length; i++) {
    const r = dados[i * 4] >> 3,
      g = dados[i * 4 + 1] >> 3,
      b = dados[i * 4 + 2] >> 3;
    const chave = (r << 10) | (g << 5) | b;
    if (memoria[chave] < 0) {
      let melhor = 0,
        menor = Infinity;
      for (let c = 0; c < 256; c++) {
        const dr = paleta[c * 3] - r * 8 - 4;
        const dg = paleta[c * 3 + 1] - g * 8 - 4;
        const db = paleta[c * 3 + 2] - b * 8 - 4;
        const distancia = dr * dr + dg * dg + db * db;
        if (distancia < menor) {
          menor = distancia;
          melhor = c;
        }
      }
      memoria[chave] = melhor;
    }
    indices[i] = memoria[chave];
  }
  return indices;
}

// ---------- 3. Comprimir com LZW ----------
// Sequências que se repetem ganham um código próprio num dicionário.
function comprimir(indices: Uint8Array) {
  const LIMPAR = 256,
    FIM = 257;
  const saida: number[] = [];
  const dicionario = new Map<number, number>();
  let proximo = 258,
    bits = 9,
    acumulado = 0,
    sobra = 0;

  function emitir(codigo: number) {
    acumulado |= codigo << sobra;
    sobra += bits;
    while (sobra >= 8) {
      saida.push(acumulado & 255);
      acumulado >>= 8;
      sobra -= 8;
    }
  }

  emitir(LIMPAR);
  let atual = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const chave = (atual << 8) | indices[i];
    const codigo = dicionario.get(chave);
    if (codigo !== undefined) {
      atual = codigo;
      continue;
    }
    emitir(atual);
    if (proximo === 4096) {
      // dicionário cheio: recomeça
      emitir(LIMPAR);
      dicionario.clear();
      proximo = 258;
      bits = 9;
    } else {
      if (proximo >= 1 << bits) bits++;
      dicionario.set(chave, proximo++);
    }
    atual = indices[i];
  }
  emitir(atual);
  if (proximo >= 1 << bits && bits < 12) bits++;
  emitir(FIM);
  if (sobra) saida.push(acumulado & 255);
  return saida;
}

// ---------- 4. Montar o arquivo ----------
// `atraso` é o tempo de cada quadro em centésimos de segundo.
export function criarGif(largura: number, altura: number, paleta: Uint8Array<ArrayBuffer>, atraso: number) {
  const partes: Uint8Array<ArrayBuffer>[] = [];
  const memoria = new Int16Array(32768).fill(-1);
  const bytes = (lista: number[]) => partes.push(Uint8Array.from(lista));
  const doisBytes = (n: number) => [n & 255, n >> 8];
  const texto = (t: string) => [...t].map(c => c.charCodeAt(0));

  bytes([...texto('GIF89a'), ...doisBytes(largura), ...doisBytes(altura), 0xf7, 0, 0]);
  partes.push(paleta);
  bytes([0x21, 0xff, 11, ...texto('NETSCAPE2.0'), 3, 1, 0, 0, 0]); // repetir para sempre

  return {
    adicionar(dados: Uint8ClampedArray) {
      bytes([0x21, 0xf9, 4, 0, ...doisBytes(atraso), 0, 0]);
      bytes([0x2c, 0, 0, 0, 0, ...doisBytes(largura), ...doisBytes(altura), 0, 8]);
      const comprimido = comprimir(indexar(dados, paleta, memoria));
      for (let i = 0; i < comprimido.length; i += 255) {
        const bloco = comprimido.slice(i, i + 255);
        bytes([bloco.length, ...bloco]);
      }
      bytes([0]);
    },
    terminar() {
      bytes([0x3b]);
      return new Blob(partes, { type: 'image/gif' });
    },
  };
}
