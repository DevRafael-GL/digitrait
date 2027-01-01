// Os botões e controles de edição da foto escolhida.
import { $ } from '../core/dom.ts';
import { buildGrid } from './grid.ts';
import { state, preview } from './state.ts';
import { fullPhotoZoom } from './geometry.ts';
import {
  showPieceSize,
  setPieceZoom,
  showTools,
  activeControl,
  showAdjustments,
  setColorAdjustment,
  setBorderColor,
  setPieceSize,
} from './panel.ts';
import { remove, toggleGrid, addPhotos } from './pieces.ts';
import { drawPreview } from './drawing.ts';
import { openEditor, closeEditor, restore, cancelEdit, rotate, setFrame } from './editor.ts';
import { COLOR_ADJUSTMENTS } from './images.ts';
import type { EditorTab } from './types.ts';

// Liga os controles; chamado por mural.ts
export function init() {
  $<HTMLSelectElement>('mural-aspect').addEventListener('change', () => {
    if (state.beforeGrid) buildGrid(); // as células mudam junto com o formato
    drawPreview();
  });
  $('mural-grid').addEventListener('click', toggleGrid);
  $('mural-zoom').addEventListener('input', () => setPieceZoom(Number($('mural-zoom').value) / 100));
  $('show-full-photo').addEventListener('click', () => setPieceZoom(fullPhotoZoom(state.selected!)));
  $('edit-piece').addEventListener('click', openEditor);
  preview.addEventListener('dblclick', () => {
    if (!state.isEditing) openEditor();
  });
  // enquanto se arrasta, o botão sai da frente
  preview.addEventListener('pointerdown', () => $('edit-piece').classList.add('dragging'));
  for (const end of ['pointerup', 'pointercancel'])
    addEventListener(end, () => $('edit-piece').classList.remove('dragging'));
  $('finish-edit').addEventListener('click', closeEditor);
  $('restore-piece').addEventListener('click', restore);
  $('cancel-edit').addEventListener('click', cancelEdit);
  for (const button of document.querySelectorAll<HTMLElement>('[data-rotate]'))
    button.addEventListener('click', () => rotate(Number(button.dataset.rotate)));
  for (const button of document.querySelectorAll<HTMLElement>('[data-mirror]'))
    button.addEventListener('click', () => rotate(0, true));
  for (const button of document.querySelectorAll<HTMLElement>('.editor-tabs button')) {
    button.addEventListener('click', () => showTools(button.dataset.tab as EditorTab));
  }
  for (const button of document.querySelectorAll<HTMLElement>('[data-chooses]')) {
    button.addEventListener('click', () => {
      activeControl[button.dataset.tool as EditorTab] = button.dataset.chooses!;
      showTools();
    });
  }
  for (const button of document.querySelectorAll<HTMLElement>('[data-ratio]')) {
    button.addEventListener('click', () => setFrame(Number(button.dataset.ratio)));
  }
  for (const [id, name] of [
    ['mural-straighten', 'straighten'],
    ['mural-corners', 'corners'],
    ['mural-border', 'border'],
    ['mural-feather', 'feather'],
  ] as const) {
    $(id).addEventListener('input', () => {
      state.selected![name] = Number($(id).value);
      showAdjustments();
      drawPreview();
    });
  }
  for (const name of COLOR_ADJUSTMENTS)
    $(`mural-${name}`).addEventListener('input', event =>
      setColorAdjustment(name, Number((event.target as HTMLInputElement).value)),
    );
  for (const button of document.querySelectorAll<HTMLElement>('[data-border-color]'))
    button.addEventListener('click', () => setBorderColor(button.dataset.borderColor!));
  $('mural-border-color').addEventListener('input', event => setBorderColor((event.target as HTMLInputElement).value));

  $('remove-piece').addEventListener('click', remove);
  $('mural-size').addEventListener('input', () => {
    setPieceSize(Number($('mural-size').value));
    $('mural-size-number').value = $('mural-size').value;
  });
  // digitando, só vale um número já completo; ao sair do campo ele é ajustado aos limites
  $('mural-size-number').addEventListener('input', () => {
    const value = Number($('mural-size-number').value);
    if (value < 10 || value > 200) return;
    setPieceSize(value);
    $('mural-size').value = String(value);
  });
  $('mural-size-number').addEventListener('change', () => {
    setPieceSize(Number($('mural-size-number').value));
    showPieceSize();
  });
  $('mural-input').addEventListener('change', event => {
    addPhotos([...(event.target as HTMLInputElement).files!]);
    (event.target as HTMLInputElement).value = ''; // permite escolher a mesma foto de novo
  });
}
