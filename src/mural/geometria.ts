// Contas de posição e tamanho. Não mexem na tela nem no estado.
import type { Peca } from '../tipos.ts';

export const prenderNoMural = (valor: number, minimo: number, maximo: number) =>
  Math.min(Math.max(valor, minimo), maximo);

// largura / altura do que aparece: a da foto, ou a do recorte feito pela grade
export const proporcaoDaPeca = ({ imagem, corte }: Peca) => corte ?? imagem.width / imagem.height;

// x e y são o centro, em fração do mural; `largura` é fração da largura dele.
// A altura vem da proporção da própria foto: trocar o formato não distorce ninguém.
export function caixa(peca: Peca, l: number, a: number) {
  const { x, y, largura } = peca;
  const w = largura * l;
  const h = w / proporcaoDaPeca(peca);
  return { x: x * l - w / 2, y: y * a - h / 2, w, h };
}

// Onde a foto fica dentro do quadro recortado. Com zoom 1 ela o enche; `focoX` e `focoY`
// (de 0 a 1) dizem qual parte aparece. Sem ajuste, o meio, puxado para o rosto.
export function fotoNoQuadro({ imagem, zoom = 1, focoX = 0.5, focoY = 0.35 }: Peca, largura: number, altura: number) {
  const escala = Math.max(largura / imagem.width, altura / imagem.height) * zoom;
  const w = imagem.width * escala,
    h = imagem.height * escala;
  return { x: (largura - w) * focoX, y: (altura - h) * focoY, w, h };
}

// o zoom em que a foto aparece inteira dentro do quadro
export function zoomDaFotoInteira(peca: Peca) {
  const razao = (proporcaoDaPeca(peca) * peca.imagem.height) / peca.imagem.width;
  return Math.min(razao, 1 / razao);
}

// a mesma função desenha a prévia e a imagem final
// cantos: de 0 (retos) a 100 (o lado menor vira um semicírculo; num quadro quadrado, um círculo)
export const raioDosCantos = (peca: Peca, largura: number, altura: number) =>
  (((peca.cantos ?? 0) / 100) * Math.min(largura, altura)) / 2;

// ao mudar o formato do quadro a foto ocupa a mesma área: ida e volta não a encolhem
export function manterArea(peca: Peca, proporcaoAntiga: number) {
  peca.largura = prenderNoMural(peca.largura * Math.sqrt(proporcaoDaPeca(peca) / proporcaoAntiga), 0.1, 2);
}
