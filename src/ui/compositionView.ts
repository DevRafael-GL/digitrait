// Monta o retrato (portrait/composition.ts) e reflete o resultado na interface.
import { $ } from '../core/dom.ts';
import { session } from '../core/state.ts';
import { showExportSize } from '../export/exportSize.ts';
import {
  buildPortrait,
  composeCharacters,
  repaintColors,
  selectedCharset,
  type Composition,
} from '../portrait/composition.ts';
import { fitCanvas } from '../portrait/stage.ts';
import { hideMessage, revealMessage } from './portraitView.ts';

// Atualiza a interface depois de uma montagem (portrait/composition.ts)
export function showComposition(composition: Composition | null) {
  if (!composition) return;
  const { letters, isPixelCharset, isRebuilt } = composition;
  $('reveal').disabled = !session.messageBlock;
  $('pick-spot').disabled = !session.messageBlock;
  const unit = isPixelCharset ? 'pixels' : letters.every(letter => /\d/.test(letter)) ? 'números' : 'caracteres';
  $('total').textContent = `${session.portrait!.total.toLocaleString('pt-BR')} ${unit}`;
  if (!isRebuilt) return;
  hideMessage();
  fitCanvas();
  showExportSize();
}

export const rebuildPortrait = () => showComposition(buildPortrait());

export function applyCharacters() {
  $('custom-text').hidden = !selectedCharset().isCustom;
  showComposition(composeCharacters());
}

// Chamado também por ui/framingGestures.ts, quando o enquadramento muda
export function updateColors() {
  const before = session.messageBlock;
  showComposition(repaintColors());
  // no local automático a mensagem pode ter mudado de lugar: se está revelada, a câmera vai junto
  const after = session.messageBlock;
  if (session.isRevealed && after && (after.x !== before!.x || after.y !== before!.y)) revealMessage();
}
