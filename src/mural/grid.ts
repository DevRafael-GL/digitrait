// Organizar em grade e o ímã que alinha as fotos.
import { $ } from '../core/dom.ts';
import { state, pieces, muralAspectRatio } from './state.ts';
import { pieceAspectRatio, box, clampToRange } from './geometry.ts';
import { previewScale } from './drawing.ts';
import type { Axis, Guide } from './types.ts';

const SNAP_DISTANCE = 8; // a quantos pixels da tela uma borda "gruda" numa linha

// depois de um ajuste à mão, não há mais uma grade para desfazer
export function forgetGrid() {
  if (!state.beforeGrid) return;
  state.beforeGrid = null;
  $('mural-grid').textContent = 'Organizar em grade';
}

// ---------- Grade ----------
// Células do mesmo tamanho; cada foto é recortada para encher a sua.
// Com número ímpar a partir de 5, a foto de cima fica no centro, sobre as outras.
export function buildGrid() {
  const hasHighlight = pieces.length >= 5 && pieces.length % 2 === 1;
  const cells = pieces.length - (hasHighlight ? 1 : 0);
  let columns = Math.ceil(Math.sqrt(cells));
  if (cells === 3 || cells === 8) columns = cells === 3 ? 3 : 4;
  let lines = Math.ceil(cells / columns);
  if (muralAspectRatio() < 1 && columns * lines === cells) [columns, lines] = [lines, columns]; // em pé, empilha
  pieces.slice(0, cells).forEach((piece, i) => {
    const line = Math.floor(i / columns);
    const inThisRow = Math.min(columns, cells - line * columns); // a última, incompleta, fica centrada
    piece.width = 1 / columns;
    piece.crop = (muralAspectRatio() * lines) / columns;
    piece.x = ((i % columns) + 0.5 + (columns - inThisRow) / 2) / columns;
    piece.y = (line + 0.5) / lines;
  });
  if (hasHighlight) {
    const piece = pieces.at(-1)!;
    piece.crop = piece.aspect;
    Object.assign(piece, {
      x: 0.5,
      y: 0.5,
      width: Math.min(0.38, (0.45 * pieceAspectRatio(piece)) / muralAspectRatio()),
    });
  }
}

// ---------- Ímã ----------
// Linhas em que vale a pena alinhar: bordas e meio do mural e das outras fotos
function snapLines(axis: Axis, l: number, a: number) {
  const size = axis === 'x' ? l : a;
  const lines = [0, size / 2, size];
  for (const piece of pieces) {
    if (piece === state.selected) continue;
    const c = box(piece, l, a);
    const [start, side] = axis === 'x' ? [c.x, c.w] : [c.y, c.h];
    lines.push(start, start + side / 2, start + side);
  }
  return lines;
}

// Ao mover: se uma borda ou o meio da foto passa perto de uma linha, encaixa nela
export function snapPosition(l: number, a: number) {
  const limit = SNAP_DISTANCE * previewScale();
  for (const axis of ['x', 'y'] as const) {
    const c = box(state.selected!, l, a);
    const [start, side, size] = axis === 'x' ? [c.x, c.w, l] : [c.y, c.h, a];
    let best: { remaining: number; position: number } | null = null;
    for (const position of snapLines(axis, l, a)) {
      for (const border of [start + side / 2, start, start + side]) {
        // o meio tem preferência
        const remaining = position - border;
        if (Math.abs(remaining) < limit && (!best || Math.abs(remaining) < Math.abs(best.remaining) - 0.5))
          best = { remaining, position };
      }
    }
    if (!best) continue;
    state.selected![axis] = clampToRange(state.selected![axis] + best.remaining / size, 0, 1);
    state.guides.push({ axis, position: best.position });
  }
}

// Ao redimensionar: encaixa na largura de outra foto ou numa linha de apoio
export function snapSize(l: number, a: number) {
  const limit = SNAP_DISTANCE * 2 * previewScale();
  const width = state.selected!.width * l;
  const aspectRatio = pieceAspectRatio(state.selected!);
  const options: { w: number; guide?: Guide }[] = pieces
    .filter(piece => piece !== state.selected)
    .map(piece => ({ w: piece.width * l }));
  for (const position of snapLines('x', l, a))
    options.push({ w: (position - state.selected!.x * l) * 2, guide: { axis: 'x', position } });
  for (const position of snapLines('y', l, a))
    options.push({ w: (position - state.selected!.y * a) * 2 * aspectRatio, guide: { axis: 'y', position } });
  const nearest = options
    .filter(o => o.w > 0 && Math.abs(o.w - width) < limit)
    .sort((first, second) => Math.abs(first.w - width) - Math.abs(second.w - width))[0];
  if (!nearest) return;
  state.selected!.width = clampToRange(nearest.w / l, 0.1, 2);
  if (nearest.guide) state.guides.push(nearest.guide);
}
