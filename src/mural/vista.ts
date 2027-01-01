// Redesenha o mural e põe lista e botões de acordo com o estado.
import { $ } from '../dom.ts';
import { pieces, state, select, muralDialog } from './estado.ts';
import { paintThumbnail } from './imagens.ts';
import { showAdjustments } from './painel.ts';
import { drawPreview } from './desenho.ts';

// a lista de miniaturas e os botões acompanham a escolha
export function updateMural() {
  pieces.forEach(paintThumbnail);
  $('lista-mural').replaceChildren(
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
  $('gerar-mural').disabled = !pieces.length;
  $('grade-mural').disabled = pieces.length < 2;
  $('grade-mural').textContent = state.beforeGrid ? 'Desfazer grade' : 'Organizar em grade';
  state.isEditing &&= !!state.selected;
  muralDialog.classList.toggle('editando', state.isEditing);
  $('editor-mural').hidden = !state.isEditing;
  $('editar-peca').hidden = !state.selected || state.isEditing;
  if (state.isEditing) showAdjustments();
  drawPreview();
}
