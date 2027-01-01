// Gestos no retrato: rolar para aproximar, arrastar para mover e clicar.
import { session } from '../core/state.ts';
import type { ClientPoint } from '../core/types.ts';
import { clampView, MAX_ZOOM, overview, toPortraitPoint } from '../portrait/camera.ts';
import { canvas } from '../portrait/stage.ts';
import { markSpot } from './messageControls.ts';
import { hideMessage, updateCursor } from './portraitView.ts';

let drag: (ClientPoint & { hasMoved: boolean }) | null = null; // onde o botão foi apertado e se o cursor já se moveu
let hasDragged = false; // para o fim de um arraste não contar como clique

// Liga os controles; chamado por main.ts
export function init() {
  // A rolagem aproxima ou afasta, mantendo parado o ponto que está sob o cursor
  canvas.addEventListener(
    'wheel',
    e => {
      if (!session.portrait || session.isExporting || session.isRecording) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // alguns navegadores contam em linhas
      const zoom = Math.min(Math.max(session.targetView.zoom * Math.exp(-delta * 0.0015), 1), MAX_ZOOM);
      const point = toPortraitPoint(e, session.targetView);
      session.targetView.x = point.x - ((point.x - session.targetView.x) * session.targetView.zoom) / zoom;
      session.targetView.y = point.y - ((point.y - session.targetView.y) * session.targetView.zoom) / zoom;
      session.targetView.zoom = zoom;
      clampView(session.targetView);
      updateCursor();
    },
    { passive: false },
  );

  canvas.addEventListener('pointerdown', e => {
    hasDragged = false;
    if (e.button !== 0 || session.targetView.zoom <= 1 || session.isExporting || session.isRecording) return;
    drag = { clientX: e.clientX, clientY: e.clientY, hasMoved: false };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    // um tremor de poucos pixels ainda é um clique
    if (!drag.hasMoved && Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) < 5) return;
    const before = toPortraitPoint(drag, session.targetView),
      now = toPortraitPoint(e, session.targetView);
    session.targetView.x += before.x - now.x;
    session.targetView.y += before.y - now.y;
    Object.assign(session.camera, clampView(session.targetView)); // ao arrastar, a câmera acompanha sem atraso
    drag = { clientX: e.clientX, clientY: e.clientY, hasMoved: true };
    session.isDragging = true;
    session.needsRedraw = true;
    updateCursor();
  });

  for (const end of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(end, () => {
      hasDragged = !!drag?.hasMoved;
      drag = null;
      session.isDragging = false;
      updateCursor();
    });
  }

  canvas.addEventListener('click', e => {
    if (hasDragged || session.isExporting || session.isRecording) return;
    if (session.isPickingSpot) return markSpot(e);
    if (session.isRevealed) hideMessage(); // o clique volta à visão completa
    if (session.targetView.zoom > 1) {
      Object.assign(session.targetView, overview());
    } else {
      Object.assign(session.targetView, toPortraitPoint(e, overview()), { zoom: 6 });
      clampView(session.targetView);
    }
    updateCursor();
  });

  canvas.addEventListener('pointermove', e => {
    session.pointer = { clientX: e.clientX, clientY: e.clientY };
  });
  for (const end of ['pointerleave', 'pointercancel'])
    canvas.addEventListener(end, () => {
      session.pointer = null;
    });
}
