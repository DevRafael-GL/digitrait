// Redesenha o mural e põe lista e botões de acordo com o estado.
import { $ } from '../core/dom.ts';
import { pieces, state, select, muralDialog } from './state.ts';
import { paintThumbnail } from './images.ts';
import { showAdjustments } from './panel.ts';
import { drawPreview } from './drawing.ts';

// a lista de miniaturas e os botões acompanham a escolha
export function updateMural() {
  pieces.forEach(paintThumbnail);
  $('mural-list').replaceChildren(
    ...pieces.map((piece, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', `Foto ${i + 1}`);
      button.setAttribute('aria-pressed', String(piece === state.selected));
      button.append(piece.thumbnail);
      button.addEventListener('click', () => {
        select(piece);
        updateMural();
      });
      return button;
    }),
  );
  $('mural-export').disabled = !pieces.length;
  $('mural-grid').disabled = pieces.length < 2;
  $('mural-grid').textContent = state.beforeGrid ? 'Desfazer grade' : 'Organizar em grade';
  state.isEditing &&= !!state.selected;
  muralDialog.classList.toggle('editing', state.isEditing);
  $('mural-editor').hidden = !state.isEditing;
  $('edit-piece').hidden = !state.selected || state.isEditing;
  if (state.isEditing) showAdjustments();
  drawPreview();
}
