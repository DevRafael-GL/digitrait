// A versão colorida de cada foto e a miniatura dela.
import type { Peca } from '../tipos.ts';
import type { Cor } from './tipos.ts';

// ---------- Cor ----------
// Calculada pixel a pixel (o ctx.filter não é confiável no Safari). A foto da peça nunca é alterada:
// a versão colorida é feita à parte, então voltar os ajustes a zero devolve as cores originais.
export const CORES: Cor[] = ['brilho', 'contraste', 'saturacao', 'temperatura']; // de -100 a 100

const LADO_DA_COR = 640; // na prévia, menor para o controle não engasgar; o mural final é calculado em tamanho cheio

function colorir(imagem: ImageBitmap, peca: Peca, ladoMaximo = Infinity) {
  const [brilho, contraste, saturacao, temperatura] = CORES.map(nome => peca[nome] ?? 0);
  const escala = Math.min(1, ladoMaximo / Math.max(imagem.width, imagem.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(imagem.width * escala));
  tela.height = Math.max(1, Math.round(imagem.height * escala));
  const ctx = tela.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
  const dados = ctx.getImageData(0, 0, tela.width, tela.height);
  const pixels = dados.data;
  // temperatura, brilho e contraste dependem só do próprio canal: uma tabela para cada um
  const forca = 1 + (contraste / 100) * (contraste < 0 ? 0.8 : 1);
  const [r, g, b] = [0.4, 0, -0.4].map(quente =>
    Uint8ClampedArray.from({ length: 256 }, (_, v) => (v + temperatura * quente + brilho * 0.9 - 128) * forca + 128),
  );
  const vivo = 1 + saturacao / 100;
  for (let i = 0; i < pixels.length; i += 4) {
    const vr = r[pixels[i]],
      vg = g[pixels[i + 1]],
      vb = b[pixels[i + 2]];
    const cinza = 0.299 * vr + 0.587 * vg + 0.114 * vb;
    pixels[i] = cinza + (vr - cinza) * vivo;
    pixels[i + 1] = cinza + (vg - cinza) * vivo;
    pixels[i + 2] = cinza + (vb - cinza) * vivo;
  }
  ctx.putImageData(dados, 0, 0);
  return tela;
}

const coloridas = new WeakMap<ImageBitmap, { chave: string; tela: HTMLCanvasElement }>(); // foto -> a versão colorida da prévia e os ajustes que a geraram

export function fonteDaPeca(peca: Peca, completa = false) {
  if (CORES.every(nome => !peca[nome])) return peca.imagem;
  if (completa) return colorir(peca.imagem, peca);
  const chave = CORES.map(nome => peca[nome] ?? 0).join();
  let feita = coloridas.get(peca.imagem);
  if (feita?.chave !== chave)
    coloridas.set(peca.imagem, (feita = { chave, tela: colorir(peca.imagem, peca, LADO_DA_COR) }));
  return feita!.tela;
}

export function criarMiniatura(imagem: ImageBitmap) {
  const miniatura = document.createElement('canvas');
  miniatura.width = miniatura.height = 48;
  const lado = Math.min(imagem.width, imagem.height);
  miniatura
    .getContext('2d')!
    .drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, 48, 48);
  return miniatura;
}

export function pintarMiniatura(peca: Peca) {
  const fonte = fonteDaPeca(peca);
  const lado = Math.min(fonte.width, fonte.height);
  peca.miniatura
    .getContext('2d')!
    .drawImage(fonte, (fonte.width - lado) / 2, (fonte.height - lado) / 2, lado, lado, 0, 0, 48, 48);
}
