// Leitura da foto: nada aqui sabe como os números serão desenhados.

import type { Amostra } from './tipos.ts';

export const abrirFoto = (arquivo: Blob) => createImageBitmap(arquivo);

// como a foto está posicionada dentro do retrato; quem muda é o enquadrar.ts
export const enquadramento = { zoom: 1, x: 0, y: 0 };

// Reduz a foto até que 1 pixel corresponda a 1 número
// `nitidez` vai de 0 (como na foto) a 1; `contraste`, de -0.5 a 0.5
export function amostrar(
  imagem: ImageBitmap,
  colunas: number,
  nitidez = 0,
  contraste = 0,
  { zoom, x, y } = enquadramento,
): Amostra {
  const linhas = Math.max(1, Math.round((colunas * imagem.height) / imagem.width));
  const pequena = document.createElement('canvas');
  pequena.width = colunas;
  pequena.height = linhas;
  const ctx = pequena.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  // a foto pode ser ampliada e deslocada (x e y são frações do retrato); o que sobra fica preto
  ctx.drawImage(imagem, colunas * ((1 - zoom) / 2 + x), linhas * ((1 - zoom) / 2 + y), colunas * zoom, linhas * zoom);
  const pixels = ctx.getImageData(0, 0, colunas, linhas).data;
  if (contraste !== 0) {
    // afasta (ou aproxima) cada cor do cinza médio
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) pixels[i + c] = 128 + (pixels[i + c] - 128) * (1 + contraste);
    }
  }
  if (nitidez > 0) realcar(pixels, colunas, linhas, nitidez);
  return { colunas, linhas, pixels };
}

// Realça contornos: cada ponto se afasta da média dos vizinhos (máscara de nitidez)
// A soma dos vizinhos é reaproveitada de um ponto para o seguinte (primeiro nas linhas,
// depois nas colunas), senão 2 milhões de pixels travariam a página
function realcar(pixels: Uint8ClampedArray, largura: number, altura: number, forca: number) {
  const raio = Math.max(1, Math.round(largura / 150)); // mesmo efeito em qualquer nível de detalhe
  const linhas = new Int32Array(largura * altura * 3); // soma dos vizinhos de cada lado
  for (let y = 0; y < altura; y++) {
    for (let c = 0; c < 3; c++) {
      const inicio = y * largura;
      let soma = 0;
      for (let x = 0; x < Math.min(raio, largura); x++) soma += pixels[(inicio + x) * 4 + c];
      for (let x = 0; x < largura; x++) {
        if (x + raio < largura) soma += pixels[(inicio + x + raio) * 4 + c];
        if (x - raio > 0) soma -= pixels[(inicio + x - raio - 1) * 4 + c];
        linhas[(inicio + x) * 3 + c] = soma;
      }
    }
  }
  const somas = new Int32Array(largura * 3); // soma do quadrado em volta, coluna por coluna
  const juntar = (y: number, sinal: number) => {
    for (let k = 0, j = y * largura * 3; k < somas.length; k++, j++) somas[k] += sinal * linhas[j];
  };
  for (let y = 0; y < Math.min(raio, altura); y++) juntar(y, 1);
  for (let y = 0; y < altura; y++) {
    if (y + raio < altura) juntar(y + raio, 1);
    if (y - raio > 0) juntar(y - raio - 1, -1);
    const emY = Math.min(altura - 1, y + raio) - Math.max(0, y - raio) + 1;
    for (let x = 0; x < largura; x++) {
      const vizinhos = emY * (Math.min(largura - 1, x + raio) - Math.max(0, x - raio) + 1);
      const i = (y * largura + x) * 4;
      // a lista de pixels já limita o resultado entre 0 e 255
      for (let c = 0; c < 3; c++) pixels[i + c] += 2 * forca * (pixels[i + c] - somas[x * 3 + c] / vizinhos);
    }
  }
}
