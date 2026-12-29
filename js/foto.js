// Leitura da foto: nada aqui sabe como os números serão desenhados.

const abrirFoto = arquivo => createImageBitmap(arquivo);

// como a foto está posicionada dentro do retrato; quem muda é o enquadrar.js
const enquadramento = { zoom: 1, x: 0, y: 0 };

// Reduz a foto até que 1 pixel corresponda a 1 número
// `nitidez` vai de 0 (como na foto) a 1; `contraste`, de -0.5 a 0.5
function amostrar(imagem, colunas, nitidez = 0, contraste = 0, { zoom, x, y } = enquadramento) {
  const linhas = Math.max(1, Math.round(colunas * imagem.height / imagem.width));
  const pequena = document.createElement('canvas');
  pequena.width = colunas;
  pequena.height = linhas;
  const ctx = pequena.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  // a foto pode ser ampliada e deslocada (x e y são frações do retrato); o que sobra fica preto
  ctx.drawImage(imagem,
    colunas * ((1 - zoom) / 2 + x), linhas * ((1 - zoom) / 2 + y),
    colunas * zoom, linhas * zoom);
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
function realcar(pixels, largura, altura, forca) {
  const original = pixels.slice();
  const raio = Math.max(1, Math.round(largura / 150)); // mesmo efeito em qualquer nível de detalhe
  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      const soma = [0, 0, 0];
      let vizinhos = 0;
      for (let v = Math.max(0, y - raio); v <= Math.min(altura - 1, y + raio); v++) {
        for (let h = Math.max(0, x - raio); h <= Math.min(largura - 1, x + raio); h++) {
          const j = (v * largura + h) * 4;
          for (let c = 0; c < 3; c++) soma[c] += original[j + c];
          vizinhos++;
        }
      }
      const i = (y * largura + x) * 4;
      // a lista de pixels já limita o resultado entre 0 e 255
      for (let c = 0; c < 3; c++) pixels[i + c] = original[i + c] + 2 * forca * (original[i + c] - soma[c] / vizinhos);
    }
  }
}
