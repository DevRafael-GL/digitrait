// Pinta o mural: a mesma função serve à prévia e à imagem final.
import type { Peca } from '../tipos.ts';
import { $ } from '../dom.ts';
import { raioDosCantos, fotoNoQuadro, caixa, prenderNoMural } from './geometria.ts';
import { fonteDaPeca } from './imagens.ts';
import { pecas, previa, estado, medidas } from './estado.ts';

const LADO_DA_PREVIA = 1000;

// a foto dentro do quadro, já recortada pelos cantos
function pintarFoto(
  ctx: CanvasRenderingContext2D,
  peca: Peca,
  esquerda: number,
  topo: number,
  largura: number,
  altura: number,
  completa?: boolean,
) {
  const angulo = ((peca.endireitar ?? 0) * Math.PI) / 180;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(esquerda, topo, largura, altura, raioDosCantos(peca, largura, altura));
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000';
  if ((peca.zoom ?? 1) < 1) ctx.fillRect(esquerda, topo, largura, altura); // preto onde a foto não alcança
  ctx.translate(esquerda + largura / 2, topo + altura / 2);
  ctx.rotate(angulo);
  // girada, a foto precisa crescer um pouco para os cantos do quadro não ficarem vazios
  const folga = Math.cos(angulo) + Math.abs(Math.sin(angulo)) * Math.max(largura / altura, altura / largura);
  ctx.scale(folga, folga);
  const dentro = fotoNoQuadro(peca, largura, altura);
  ctx.drawImage(fonteDaPeca(peca, completa), dentro.x - largura / 2, dentro.y - altura / 2, dentro.w, dentro.h);
  ctx.restore();
}

// Bordas esfumadas: a foto é desenhada à parte e apagada aos poucos perto da beirada.
// A máscara é a sombra borrada de um retângulo menor (o ctx.filter não é confiável no Safari).
const camada = document.createElement('canvas');

const mascara = document.createElement('canvas');

function pintarEsfumada(
  ctx: CanvasRenderingContext2D,
  peca: Peca,
  esquerda: number,
  topo: number,
  largura: number,
  altura: number,
  completa?: boolean,
) {
  camada.width = mascara.width = largura;
  camada.height = mascara.height = altura;
  const c = camada.getContext('2d')!;
  pintarFoto(c, peca, 0, 0, largura, altura, completa);
  const faixa = (peca.esfumado! / 100) * 0.25 * Math.min(largura, altura);
  const m = mascara.getContext('2d')!;
  const longe = largura * 2; // o retângulo fica fora do canvas; só a sombra cai dentro
  m.shadowColor = '#000';
  m.shadowBlur = faixa;
  m.shadowOffsetX = longe;
  m.beginPath();
  m.roundRect(
    faixa - longe,
    faixa,
    largura - 2 * faixa,
    altura - 2 * faixa,
    Math.max(0, raioDosCantos(peca, largura, altura) - faixa),
  );
  m.fill();
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mascara, 0, 0);
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(camada, esquerda, topo);
}

// a espessura acompanha o mural, e não a foto: todas as bordas iguais ficam iguais
function pintarBorda(
  ctx: CanvasRenderingContext2D,
  peca: Peca,
  esquerda: number,
  topo: number,
  largura: number,
  altura: number,
  ladoDoMural: number,
) {
  const espessura = (peca.borda! / 100) * 0.05 * ladoDoMural;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(esquerda, topo, largura, altura, raioDosCantos(peca, largura, altura));
  ctx.clip();
  ctx.lineWidth = 2 * espessura; // a metade de fora é cortada
  ctx.strokeStyle = peca.corBorda ?? '#ffffff';
  ctx.stroke();
  ctx.restore();
}

export function pintarMural(ctx: CanvasRenderingContext2D, l: number, a: number, completa = false) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, l, a);
  ctx.imageSmoothingQuality = 'high';
  for (const peca of pecas) {
    const { x, y, w, h } = caixa(peca, l, a);
    // bordas em pixels inteiros: peças encostadas não deixam um risco entre elas
    const esquerda = Math.round(x),
      topo = Math.round(y);
    const largura = Math.max(1, Math.round(x + w) - esquerda),
      altura = Math.max(1, Math.round(y + h) - topo);
    (peca.esfumado ? pintarEsfumada : pintarFoto)(ctx, peca, esquerda, topo, largura, altura, completa);
    if (peca.borda) pintarBorda(ctx, peca, esquerda, topo, largura, altura, Math.min(l, a));
  }
}

// quantos pixels da prévia cabem em um pixel da tela
export const escalaDaPrevia = () => previa.width / (previa.getBoundingClientRect().width || previa.width);

// logo abaixo da foto escolhida; sem espaço ali, dentro dela
function posicionarBotaoDeEditar() {
  if (!estado.escolhida || estado.editando) return;
  const c = caixa(estado.escolhida!, previa.width, previa.height);
  const base = c.y + c.h;
  const cabeAbaixo = base + 58 * escalaDaPrevia() < previa.height;
  const botao = $('editar-peca');
  botao.style.left = `clamp(72px, ${((c.x + c.w / 2) / previa.width) * 100}%, calc(100% - 72px))`;
  botao.style.top = `calc(${prenderNoMural(base / previa.height, 0, 1) * 100}% + ${cabeAbaixo ? 14 : -52}px)`;
}

export function desenharPrevia() {
  posicionarBotaoDeEditar();
  [previa.width, previa.height] = medidas(LADO_DA_PREVIA);
  const ctx = previa.getContext('2d')!;
  pintarMural(ctx, previa.width, previa.height);
  if (!pecas.length) {
    // vazio, o quadro diz por onde começar
    ctx.fillStyle = '#948c92';
    ctx.font = `${16 * escalaDaPrevia()}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ['Toque em + Fotos', 'para começar'].forEach((linha, i) =>
      ctx.fillText(linha, previa.width / 2, previa.height / 2 + (i - 0.5) * 24 * escalaDaPrevia()),
    );
  }
  const e = escalaDaPrevia();
  ctx.strokeStyle = '#ff4fa3';
  ctx.lineWidth = e;
  for (const { eixo, em } of estado.guias) {
    ctx.beginPath();
    if (eixo === 'x') {
      ctx.moveTo(em, 0);
      ctx.lineTo(em, previa.height);
    } else {
      ctx.moveTo(0, em);
      ctx.lineTo(previa.width, em);
    }
    ctx.stroke();
  }
  if (!estado.escolhida) return;
  const { x, y, w, h } = caixa(estado.escolhida!, previa.width, previa.height);
  ctx.strokeStyle = ctx.fillStyle = '#6fc2b5';
  ctx.lineWidth = 2 * e;
  if (estado.editando) ctx.setLineDash([8 * e, 6 * e]); // tracejado: agora se mexe na foto
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  if (estado.editando) return;
  ctx.beginPath();
  ctx.arc(x + w, y + h, 9 * e, 0, Math.PI * 2); // alça de tamanho
  ctx.fill();
}
