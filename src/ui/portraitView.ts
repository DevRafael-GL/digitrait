// O que a tela mostra do retrato: o cursor, a mensagem revelada e o recomeço da animação.
import { $ } from '../core/dom.ts';
import { session } from '../core/state.ts';
import { messageView, overview } from '../portrait/camera.ts';
import { canvas } from '../portrait/stage.ts';

export function updateCursor() {
  canvas.style.cursor = session.isPickingSpot
    ? 'crosshair'
    : session.isDragging
      ? 'grabbing'
      : session.targetView.zoom > 1
        ? 'grab'
        : 'zoom-in';
}

export function replay() {
  hideMessage();
  Object.assign(session.targetView, overview());
  canvas.style.cursor = 'zoom-in';
  session.formationStart = performance.now();
}

// Leva a câmera até a mensagem e a destaca
export function revealMessage() {
  if (!session.messageBlock) return;
  Object.assign(session.targetView, messageView());
  session.isRevealed = true;
  $('reveal').textContent = 'Esconder';
  updateCursor();
}

export function hideMessage() {
  session.isRevealed = false;
  $('reveal').textContent = 'Revelar';
}
