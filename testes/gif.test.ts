import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criarGif, criarPaleta } from '../src/gif.ts';

const CORES = [
  [255, 0, 0],
  [0, 0, 255],
  [0, 255, 0],
  [255, 255, 255],
];

// imagem RGBA com as quatro cores em ordem embaralhada (sempre a mesma)
function criarImagem(pixels: number) {
  let semente = 1;
  const dados = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    semente = (semente * 16807) % 2147483647;
    dados.set([...CORES[semente % CORES.length], 255], i * 4);
  }
  return dados;
}

// O caminho inverso do LZW, para conferir que o arquivo guarda os pixels certos
function descomprimir(bytes: number[]) {
  const LIMPAR = 256;
  const FIM = 257;
  const saida: number[] = [];
  let dicionario: number[][] = [];
  let anterior: number[] | null = null;
  let bits = 9;
  let posicao = 0;
  const ler = () => {
    let codigo = 0;
    for (let i = 0; i < bits; i++, posicao++) codigo |= ((bytes[posicao >> 3] >> (posicao & 7)) & 1) << i;
    return codigo;
  };
  for (;;) {
    const codigo = ler();
    if (codigo === FIM) return saida;
    if (codigo === LIMPAR) {
      dicionario = Array.from({ length: 258 }, (_, i) => [i]);
      bits = 9;
      anterior = null;
      continue;
    }
    const sequencia: number[] = dicionario[codigo] ?? [...anterior!, anterior![0]];
    saida.push(...sequencia);
    if (anterior && dicionario.length < 4096) dicionario.push([...anterior, sequencia[0]]);
    anterior = sequencia;
    if (dicionario.length === 1 << bits && bits < 12) bits++;
  }
}

test('a paleta guarda as cores que existem na imagem', () => {
  const paleta = criarPaleta([criarImagem(2000)]);
  const naPaleta = new Set(Array.from({ length: 256 }, (_, i) => paleta.slice(i * 3, i * 3 + 3).join()));
  for (const cor of CORES) assert.ok(naPaleta.has(cor.join()), `faltou a cor ${cor}`);
});

// 40 mil pixels embaralhados enchem o dicionário, que precisa recomeçar no meio
test('o GIF gerado devolve os mesmos pixels ao ser lido', async () => {
  const lado = 200;
  const imagem = criarImagem(lado * lado);
  const paleta = criarPaleta([imagem]);
  const gif = criarGif(lado, lado, paleta, 5);
  gif.adicionar(imagem);
  const arquivo = new Uint8Array(await gif.terminar().arrayBuffer());

  assert.equal(String.fromCharCode(...arquivo.slice(0, 6)), 'GIF89a');
  assert.equal(arquivo.at(-1), 0x3b);

  // cabeçalho, paleta, repetição, controle do quadro e descrição da imagem vêm antes dos pixels
  let i = 13 + 768 + 19 + 8 + 10 + 1;
  const comprimido: number[] = [];
  while (arquivo[i]) {
    comprimido.push(...arquivo.slice(i + 1, i + 1 + arquivo[i]));
    i += arquivo[i] + 1;
  }
  const lidos = descomprimir(comprimido).flatMap(indice => [...paleta.slice(indice * 3, indice * 3 + 3), 255]);
  assert.deepEqual(new Uint8ClampedArray(lidos), imagem);
});
