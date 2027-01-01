// Dá a partida no app e roda o laço de animação.
import { updateSound } from './audio/soundReaction.ts';
import { $ } from './core/dom.ts';
import { showNotice } from './core/notice.ts';
import { session } from './core/state.ts';
import { moveMouse } from './portrait/camera.ts';
import { DURATION, draw } from './portrait/draw.ts';
import { renderer } from './portrait/stage.ts';
import { createStyleButtons, showValues, toggleMouseEffect } from './ui/appearanceControls.ts';
import { applyCharacters } from './ui/compositionView.ts';

// Um quadro: aproxima câmera e cursor do destino e redesenha se algo mudou
function frame(now: number) {
  if (session.portrait && !session.isExporting) {
    let isMoving = false;
    for (const k of ['x', 'y', 'zoom'] as const) {
      const remaining = session.targetView[k] - session.camera[k];
      if (!remaining) continue;
      // no fim, encaixa no valor exato: uma sobra de 0,001 no zoom já deixa a imagem xadrez
      session.camera[k] = Math.abs(remaining) > 0.001 ? session.camera[k] + remaining * 0.06 : session.targetView[k];
      isMoving = true;
    }
    if (moveMouse()) isMoving = true;
    if (updateSound()) isMoving = true;
    const remaining = Number(session.isRevealed) - session.reveal;
    if (remaining) {
      session.reveal = Math.abs(remaining) > 0.01 ? session.reveal + remaining * 0.05 : Number(session.isRevealed);
      isMoving = true;
    }
    // sem movimento e já formado, não há por que redesenhar centenas de milhares de números
    // gravando, desenha sempre: sem quadros novos o vídeo perde o tempo parado do fim
    if (
      session.isRecording ||
      $<HTMLSelectElement>('movement').selectedIndex > 0 ||
      session.needsRedraw ||
      isMoving ||
      now - session.formationStart < DURATION + 100
    ) {
      draw(Math.min((now - session.formationStart) / DURATION, 1), session.camera);
      session.needsRedraw = false;
    }
  }
  requestAnimationFrame(frame);
}

// Mostra o estado inicial, com os controles já ligados, e começa a animar; chamado por main.ts
export function init() {
  showValues();
  createStyleButtons();
  applyCharacters();
  toggleMouseEffect(); // o navegador pode lembrar a marcação ao recarregar
  if (renderer) {
    requestAnimationFrame(frame);
  } else {
    showNotice('Este navegador não tem WebGL 2, necessário para a animação.');
    $('photo-input').disabled = true;
  }
}
