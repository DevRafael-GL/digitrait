// A mensagem escondida: escrever, revelar e escolher o local.
import { $ } from '../core/dom.ts';
import { showNotice, showUsageHint } from '../core/notice.ts';
import { session } from '../core/state.ts';
import type { ClientPoint } from '../core/types.ts';
import { overview, toPortraitPoint } from '../portrait/camera.ts';
import { canvas } from '../portrait/stage.ts';
import { showValues } from './appearanceControls.ts';
import { applyCharacters } from './compositionView.ts';
import { hideMessage, revealMessage, updateCursor } from './portraitView.ts';

// Liga ou desliga o modo em que o clique no retrato marca o local
function pickSpot() {
  if (session.isPickingSpot) {
    // segundo toque no botão: volta ao automático
    stopPicking();
    session.messageSpot = null;
    applyCharacters();
    revealMessage();
    return;
  }
  session.isPickingSpot = true;
  $('pick-spot').classList.add('switched-on');
  $('pick-spot').textContent = 'Usar local automático';
  hideMessage();
  Object.assign(session.targetView, overview());
  canvas.style.cursor = 'crosshair';
  showNotice('Clique no retrato onde a mensagem deve ficar. Ou toque em Usar local automático.');
}

export function stopPicking() {
  if (!session.isPickingSpot) return;
  session.isPickingSpot = false;
  $('pick-spot').classList.remove('switched-on');
  $('pick-spot').textContent = '⌖ Escolher local';
  updateCursor();
  showUsageHint();
}

export function markSpot(event: ClientPoint) {
  const point = toPortraitPoint(event, session.camera);
  session.messageSpot = { x: point.x / session.portrait!.width, y: point.y / session.portrait!.height };
  stopPicking();
  applyCharacters();
  revealMessage(); // mostra como ficou
}

// Liga os controles; chamado por main.ts
export function init() {
  $('message').addEventListener('input', () => {
    showValues();
    stopPicking();
    hideMessage();
    if (session.portrait) Object.assign(session.targetView, overview());
    applyCharacters();
  });
  $('pick-spot').addEventListener('click', pickSpot);
  $('reveal').addEventListener('click', () => {
    stopPicking();
    if (!session.isRevealed) return revealMessage();
    hideMessage();
    Object.assign(session.targetView, overview());
    updateCursor();
  });
}
