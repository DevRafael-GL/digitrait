// Onde o retrato aparece: o canvas, o renderizador e o ajuste ao tamanho da janela.
import { $ } from '../core/dom.ts';
import { session } from '../core/state.ts';
import { createRenderer } from './renderer.ts';

export const canvas = $<HTMLCanvasElement>('canvas');
export const stage = $<HTMLElement>('stage');
export const renderer = createRenderer(canvas);

// Faz o retrato caber no palco, sem perder nitidez
export function fitCanvas() {
  if (!session.portrait || session.isExporting || session.isRecording) return;
  const margin = document.body.classList.contains('fullscreen') ? 0 : 32; // em tela cheia, até a borda
  const scale = Math.min(
    (stage.clientWidth - margin) / session.portrait!.width,
    (stage.clientHeight - margin) / session.portrait!.height,
  );
  // o canvas tem exatamente os pixels que aparecem, para o navegador não redimensionar
  canvas.width = Math.round(session.portrait!.width * scale * devicePixelRatio);
  canvas.height = Math.round(session.portrait!.height * scale * devicePixelRatio);
  canvas.style.width = canvas.width / devicePixelRatio + 'px';
  canvas.style.height = canvas.height / devicePixelRatio + 'px';
  session.needsRedraw = true;
}
