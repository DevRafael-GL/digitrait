// Gestos na prévia: mover, redimensionar e enquadrar as fotos com ponteiro, teclado e rolagem.
import { forgetGrid, snapPosition, snapSize } from './grid.ts';
import { state, preview, pieces, select } from './state.ts';
import { clampToRange, box } from './geometry.ts';
import { panPhoto, showPieceSize, setPieceZoom } from './panel.ts';
import { remove } from './pieces.ts';
import { updateMural } from './view.ts';
import { previewScale, drawPreview } from './drawing.ts';
import type { Gesture } from './types.ts';

let gesture: Gesture | null = null; // o que está sendo feito com o ponteiro

function moveTo(x: number, y: number) {
  forgetGrid();
  state.selected!.x = clampToRange(x, 0, 1); // o centro fica dentro: a foto nunca some do mural
  state.selected!.y = clampToRange(y, 0, 1);
}

function point(event: MouseEvent) {
  const r = preview.getBoundingClientRect();
  return {
    x: ((event.clientX - r.left) / r.width) * preview.width,
    y: ((event.clientY - r.top) / r.height) * preview.height,
  };
}

// um clique que treme não é um arraste: só vale depois de alguns pixels (o dedo treme mais que o mouse)
const dragSlack = ({ clientX, clientY, pointerType }: PointerEvent) => ({
  x: clientX,
  y: clientY,
  radius: pointerType === 'touch' ? 10 : 4,
});

// Liga os eventos; chamado por mural.ts
export function init() {
  preview.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const p = point(event);
    const { width: l, height: a } = preview;
    preview.setPointerCapture(event.pointerId);
    if (state.selected && !state.isEditing) {
      const c = box(state.selected!, l, a);
      if (Math.hypot(p.x - c.x - c.w, p.y - c.y - c.h) < 22 * previewScale()) {
        // o centro fica parado; a distância até ele diz quanto aumentar
        gesture = {
          type: 'size',
          distance: Math.hypot(c.w, c.h) / 2,
          width: state.selected!.width,
          slack: dragSlack(event),
        };
        return;
      }
    }
    select(
      pieces.findLast(piece => {
        // a de cima primeiro
        const c = box(piece, l, a);
        return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h;
      }) ?? null,
    );
    if (!state.selected) gesture = null;
    else if (state.isEditing) gesture = { type: 'photo', x: p.x, y: p.y };
    else gesture = { type: 'move', dx: state.selected!.x - p.x / l, dy: state.selected!.y - p.y / a };
    if (gesture) gesture.slack = dragSlack(event);
    updateMural();
  });

  preview.addEventListener('pointermove', event => {
    if (!gesture) return;
    const p = point(event);
    const { width: l, height: a } = preview;
    if (gesture.type === 'photo') {
      panPhoto(p.x - gesture.x, p.y - gesture.y);
      Object.assign(gesture, { x: p.x, y: p.y });
      return;
    }
    if (gesture.slack) {
      if (Math.hypot(event.clientX - gesture.slack.x, event.clientY - gesture.slack.y) < gesture.slack.radius) return;
      delete gesture.slack; // passou da folga: daqui em diante acompanha tudo
    }
    state.guides = [];
    const dropped = event.altKey; // com Alt, sem ímã: ajuste fino
    if (gesture.type === 'move') {
      moveTo(p.x / l + gesture.dx, p.y / a + gesture.dy);
      if (!dropped) snapPosition(l, a);
    } else {
      forgetGrid();
      const distance = Math.hypot(p.x - state.selected!.x * l, p.y - state.selected!.y * a);
      state.selected!.width = clampToRange((gesture.width * distance) / gesture.distance, 0.1, 2);
      if (!dropped) snapSize(l, a);
      showPieceSize();
    }
    drawPreview();
  });

  for (const end of ['pointerup', 'pointercancel'])
    preview.addEventListener(end, () => {
      gesture = null;
      state.guides = [];
      drawPreview();
    });

  preview.addEventListener('keydown', event => {
    if (!state.selected) return;
    const arrow = (
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>
    )[event.key];
    if (event.key === 'Delete') return remove();
    if (!arrow) return;
    event.preventDefault();
    if (state.isEditing) return panPhoto(arrow[0] * 8, arrow[1] * 8);
    moveTo(state.selected!.x + arrow[0] * 0.01, state.selected!.y + arrow[1] * 0.01);
    drawPreview();
  });

  preview.addEventListener(
    'wheel',
    event => {
      if (!state.isEditing) return;
      event.preventDefault();
      setPieceZoom((state.selected!.zoom ?? 1) * Math.exp(-event.deltaY * 0.001));
    },
    { passive: false },
  );
}
