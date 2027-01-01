// Pinta o mural: a mesma função serve à prévia e à imagem final.
import type { Piece } from '../core/types.ts';
import { $ } from '../core/dom.ts';
import { cornerRadius, photoInFrame, box, clampToRange } from './geometry.ts';
import { pieceSource } from './images.ts';
import { pieces, preview, state, measurements } from './state.ts';

const PREVIEW_SIDE = 1000;

// a foto dentro do quadro, já recortada pelos cantos
function paintPhoto(
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  left: number,
  top: number,
  width: number,
  height: number,
  isComplete?: boolean,
) {
  const angle = ((piece.straighten ?? 0) * Math.PI) / 180;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, cornerRadius(piece, width, height));
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000';
  if ((piece.zoom ?? 1) < 1) ctx.fillRect(left, top, width, height); // preto onde a foto não alcança
  ctx.translate(left + width / 2, top + height / 2);
  ctx.rotate(angle);
  // girada, a foto precisa crescer um pouco para os cantos do quadro não ficarem vazios
  const slack = Math.cos(angle) + Math.abs(Math.sin(angle)) * Math.max(width / height, height / width);
  ctx.scale(slack, slack);
  const inside = photoInFrame(piece, width, height);
  ctx.drawImage(pieceSource(piece, isComplete), inside.x - width / 2, inside.y - height / 2, inside.w, inside.h);
  ctx.restore();
}

// Bordas esfumadas: a foto é desenhada à parte e apagada aos poucos perto da beirada.
// A máscara é a sombra borrada de um retângulo menor (o ctx.filter não é confiável no Safari).
const layer = document.createElement('canvas');

const mask = document.createElement('canvas');

function paintFeathered(
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  left: number,
  top: number,
  width: number,
  height: number,
  isComplete?: boolean,
) {
  layer.width = mask.width = width;
  layer.height = mask.height = height;
  const c = layer.getContext('2d')!;
  paintPhoto(c, piece, 0, 0, width, height, isComplete);
  const band = (piece.feather! / 100) * 0.25 * Math.min(width, height);
  const m = mask.getContext('2d')!;
  const distanceFromCenter = width * 2; // o retângulo fica fora do canvas; só a sombra cai dentro
  m.shadowColor = '#000';
  m.shadowBlur = band;
  m.shadowOffsetX = distanceFromCenter;
  m.beginPath();
  m.roundRect(
    band - distanceFromCenter,
    band,
    width - 2 * band,
    height - 2 * band,
    Math.max(0, cornerRadius(piece, width, height) - band),
  );
  m.fill();
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mask, 0, 0);
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer, left, top);
}

// a espessura acompanha o mural, e não a foto: todas as bordas iguais ficam iguais
function paintBorder(
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  left: number,
  top: number,
  width: number,
  height: number,
  muralSide: number,
) {
  const thickness = (piece.border! / 100) * 0.05 * muralSide;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, cornerRadius(piece, width, height));
  ctx.clip();
  ctx.lineWidth = 2 * thickness; // a metade de fora é cortada
  ctx.strokeStyle = piece.borderColor ?? '#ffffff';
  ctx.stroke();
  ctx.restore();
}

export function paintMural(ctx: CanvasRenderingContext2D, l: number, a: number, isComplete = false) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, l, a);
  ctx.imageSmoothingQuality = 'high';
  for (const piece of pieces) {
    const { x, y, w, h } = box(piece, l, a);
    // bordas em pixels inteiros: peças encostadas não deixam um risco entre elas
    const left = Math.round(x),
      top = Math.round(y);
    const width = Math.max(1, Math.round(x + w) - left),
      height = Math.max(1, Math.round(y + h) - top);
    (piece.feather ? paintFeathered : paintPhoto)(ctx, piece, left, top, width, height, isComplete);
    if (piece.border) paintBorder(ctx, piece, left, top, width, height, Math.min(l, a));
  }
}

// quantos pixels da prévia cabem em um pixel da tela
export const previewScale = () => preview.width / (preview.getBoundingClientRect().width || preview.width);

// logo abaixo da foto escolhida; sem espaço ali, dentro dela
function positionEditButton() {
  if (!state.selected || state.isEditing) return;
  const c = box(state.selected!, preview.width, preview.height);
  const base = c.y + c.h;
  const fitsBelow = base + 58 * previewScale() < preview.height;
  const button = $('edit-piece');
  button.style.left = `clamp(72px, ${((c.x + c.w / 2) / preview.width) * 100}%, calc(100% - 72px))`;
  button.style.top = `calc(${clampToRange(base / preview.height, 0, 1) * 100}% + ${fitsBelow ? 14 : -52}px)`;
}

export function drawPreview() {
  positionEditButton();
  [preview.width, preview.height] = measurements(PREVIEW_SIDE);
  const ctx = preview.getContext('2d')!;
  paintMural(ctx, preview.width, preview.height);
  if (!pieces.length) {
    // vazio, o quadro diz por onde começar
    ctx.fillStyle = '#948c92';
    ctx.font = `${16 * previewScale()}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ['Toque em + Fotos', 'para começar'].forEach((line, i) =>
      ctx.fillText(line, preview.width / 2, preview.height / 2 + (i - 0.5) * 24 * previewScale()),
    );
  }
  const e = previewScale();
  ctx.strokeStyle = '#ff4fa3';
  ctx.lineWidth = e;
  for (const { axis, position } of state.guides) {
    ctx.beginPath();
    if (axis === 'x') {
      ctx.moveTo(position, 0);
      ctx.lineTo(position, preview.height);
    } else {
      ctx.moveTo(0, position);
      ctx.lineTo(preview.width, position);
    }
    ctx.stroke();
  }
  if (!state.selected) return;
  const { x, y, w, h } = box(state.selected!, preview.width, preview.height);
  ctx.strokeStyle = ctx.fillStyle = '#6fc2b5';
  ctx.lineWidth = 2 * e;
  if (state.isEditing) ctx.setLineDash([8 * e, 6 * e]); // tracejado: agora se mexe na foto
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  if (state.isEditing) return;
  ctx.beginPath();
  ctx.arc(x + w, y + h, 9 * e, 0, Math.PI * 2); // alça de tamanho
  ctx.fill();
}
