// As miniaturas: arrastar ou usar as setas para mudar a ordem das fotos.
import type { Piece } from '../core/types.ts';
import { $ } from '../core/dom.ts';
import { state, pieces, select } from './state.ts';
import { reorder } from './pieces.ts';
import { updateMural } from './view.ts';

const muralList = $('mural-list');

let thumbnail: { piece: Piece; x: number; y: number; isDragging: boolean } | null = null; // a que está sendo segurada

// Liga os eventos; chamado por mural.ts
export function init() {
  muralList.addEventListener('pointerdown', event => {
    const button = (event.target as Element).closest('button');
    if (!button || event.button !== 0) return;
    const piece = pieces[[...muralList.children].indexOf(button)];
    thumbnail = { piece, x: event.clientX, y: event.clientY, isDragging: false };
  });

  muralList.addEventListener('pointermove', event => {
    if (!thumbnail) return;
    if (!thumbnail.isDragging) {
      // um pequeno tremor ainda é um clique
      if (Math.hypot(event.clientX - thumbnail.x, event.clientY - thumbnail.y) < 6) return;
      thumbnail.isDragging = true;
      // a lista segura o ponteiro, porque os botões são recriados a cada troca
      muralList.setPointerCapture(event.pointerId);
      select(thumbnail.piece);
      updateMural();
    }
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest('#mural-list button');
    if (under) reorder(thumbnail.piece, [...muralList.children].indexOf(under));
  });

  for (const end of ['pointerup', 'pointercancel'])
    addEventListener(end, () => {
      thumbnail = null;
    });

  muralList.addEventListener('keydown', event => {
    const step = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[event.key];
    const from = [...muralList.children].indexOf(event.target as Element);
    if (!step || from < 0) return;
    event.preventDefault();
    select(pieces[from]);
    reorder(pieces[from], from + step);
    (muralList.children[pieces.indexOf(state.selected!)] as HTMLElement).focus();
  });
}
