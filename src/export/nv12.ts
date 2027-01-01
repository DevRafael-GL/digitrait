// Converte os pontos RGBA de um quadro para NV12 BT.709, o formato que o compressor de vídeo usa:
// um plano de brilho (Y), um valor por ponto, e um de cor (U e V alternados), um par a cada 2×2
// pontos. Só é usado quando o navegador erra essa conta (o Firefox troca o vermelho por laranja).
// Largura e altura precisam ser pares. Roda dentro do worker: não use nada da página aqui.
export function rgbaToNv12(rgba: Uint8ClampedArray, width: number, height: number) {
  const nv12 = new Uint8Array(width * height * 1.5);
  let color = width * height; // onde começa o plano de cor
  for (let row = 0; row < height; row += 2) {
    for (let column = 0; column < width; column += 2) {
      let red = 0;
      let green = 0;
      let blue = 0;
      for (const pixel of [0, 1, width, width + 1]) {
        const at = (row * width + column + pixel) * 4;
        const r = rgba[at];
        const g = rgba[at + 1];
        const b = rgba[at + 2];
        // pesos do BT.709 multiplicados por 256; o vídeo usa a faixa de 16 a 235
        nv12[row * width + column + pixel] = ((47 * r + 157 * g + 16 * b + 128) >> 8) + 16;
        red += r;
        green += g;
        blue += b;
      }
      // a cor é a média dos quatro pontos (por isso o >> 10, e não >> 8)
      nv12[color++] = ((-26 * red - 86 * green + 112 * blue + 512) >> 10) + 128;
      nv12[color++] = ((112 * red - 102 * green - 10 * blue + 512) >> 10) + 128;
    }
  }
  return nv12;
}
