// Mural: várias fotos arrastadas, redimensionadas e sobrepostas. No fim viram uma imagem só,
// que segue o mesmo caminho de uma foto comum: o resto do programa nem fica sabendo.
// Os outros arquivos desta pasta cuidam de cada parte; aqui ficam a entrada e os controles.
import type { Piece } from '../core/types.ts';
import { isTouchScreen, $ } from '../core/dom.ts';
import { usePhoto } from '../ui/photoInput.ts';
import { forgetGrid, snapPosition, snapSize, buildGrid } from './grid.ts';
import { state, preview, muralDialog, measurements, pieces, select } from './state.ts';
import { clampToRange, box, fullPhotoZoom } from './geometry.ts';
import {
  showMuralNotice,
  panPhoto,
  showPieceSize,
  setPieceZoom,
  showTools,
  activeControl,
  showAdjustments,
  setColorAdjustment,
  setBorderColor,
  setPieceSize,
} from './panel.ts';
import { createPiece, downscaled, reorder, remove, toggleGrid, addPhotos } from './pieces.ts';
import { updateMural } from './view.ts';
import { paintMural, previewScale, drawPreview } from './drawing.ts';
import { openEditor, closeEditor, restore, cancelEdit, rotate, setFrame } from './editor.ts';
import { COLOR_ADJUSTMENTS } from './images.ts';
import type { Gesture, EditorTab } from './types.ts';
import { session } from '../core/state.ts';

const MURAL_SIDE = isTouchScreen ? 1080 : 1920; // maior lado da imagem gerada

// ---------- Arrastar miniaturas ----------
const muralList = $('mural-list');

let thumbnail: { piece: Piece; x: number; y: number; isDragging: boolean } | null = null; // a que está sendo segurada

let lastSeenPhoto: ImageBitmap | null = null; // a última foto que o mural já conhece

// ---------- Ponteiro (mouse e toque) ----------
let gesture: Gesture | null = null; // o que está sendo feito com o ponteiro

function moveTo(x: number, y: number) {
  forgetGrid();
  state.selected!.x = clampToRange(x, 0, 1); // o centro fica dentro: a foto nunca some do mural
  state.selected!.y = clampToRange(y, 0, 1);
}

function point(event: MouseEvent) {
  const r = preview.getBoundingClientRect();
  return {
    x: ((event.clientX - r.left) / r.width) * preview.width,
    y: ((event.clientY - r.top) / r.height) * preview.height,
  };
}

// um clique que treme não é um arraste: só vale depois de alguns pixels (o dedo treme mais que o mouse)
const dragSlack = ({ clientX, clientY, pointerType }: PointerEvent) => ({
  x: clientX,
  y: clientY,
  radius: pointerType === 'touch' ? 10 : 4,
});

// ---------- Botões ----------
async function openMural() {
  if (muralDialog.open) return;
  muralDialog.showModal();
  showMuralNotice('');
  // a foto aberta no retrato entra no mural (a não ser que ela já seja o próprio mural)
  if (session.photo && session.photo !== lastSeenPhoto) {
    lastSeenPhoto = session.photo;
    createPiece(await downscaled(session.photo));
  }
  updateMural();
}

async function exportMural() {
  const final = document.createElement('canvas');
  [final.width, final.height] = measurements(MURAL_SIDE);
  paintMural(final.getContext('2d')!, final.width, final.height, true);
  const image = await createImageBitmap(final);
  lastSeenPhoto = image;
  muralDialog.close();
  usePhoto(image);
}

// Liga os controles; chamado por main.ts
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

  preview.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const p = point(event);
    const { width: l, height: a } = preview;
    preview.setPointerCapture(event.pointerId);
    if (state.selected && !state.isEditing) {
      const c = box(state.selected!, l, a);
      if (Math.hypot(p.x - c.x - c.w, p.y - c.y - c.h) < 22 * previewScale()) {
        // o centro fica parado; a distância até ele diz quanto aumentar
        gesture = {
          type: 'size',
          distance: Math.hypot(c.w, c.h) / 2,
          width: state.selected!.width,
          slack: dragSlack(event),
        };
        return;
      }
    }
    select(
      pieces.findLast(piece => {
        // a de cima primeiro
        const c = box(piece, l, a);
        return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h;
      }) ?? null,
    );
    if (!state.selected) gesture = null;
    else if (state.isEditing) gesture = { type: 'photo', x: p.x, y: p.y };
    else gesture = { type: 'move', dx: state.selected!.x - p.x / l, dy: state.selected!.y - p.y / a };
    if (gesture) gesture.slack = dragSlack(event);
    updateMural();
  });

  preview.addEventListener('pointermove', event => {
    if (!gesture) return;
    const p = point(event);
    const { width: l, height: a } = preview;
    if (gesture.type === 'photo') {
      panPhoto(p.x - gesture.x, p.y - gesture.y);
      Object.assign(gesture, { x: p.x, y: p.y });
      return;
    }
    if (gesture.slack) {
      if (Math.hypot(event.clientX - gesture.slack.x, event.clientY - gesture.slack.y) < gesture.slack.radius) return;
      delete gesture.slack; // passou da folga: daqui em diante acompanha tudo
    }
    state.guides = [];
    const dropped = event.altKey; // com Alt, sem ímã: ajuste fino
    if (gesture.type === 'move') {
      moveTo(p.x / l + gesture.dx, p.y / a + gesture.dy);
      if (!dropped) snapPosition(l, a);
    } else {
      forgetGrid();
      const distance = Math.hypot(p.x - state.selected!.x * l, p.y - state.selected!.y * a);
      state.selected!.width = clampToRange((gesture.width * distance) / gesture.distance, 0.1, 2);
      if (!dropped) snapSize(l, a);
      showPieceSize();
    }
    drawPreview();
  });

  for (const end of ['pointerup', 'pointercancel'])
    preview.addEventListener(end, () => {
      gesture = null;
      state.guides = [];
      drawPreview();
    });

  preview.addEventListener('keydown', event => {
    if (!state.selected) return;
    const arrow = (
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>
    )[event.key];
    if (event.key === 'Delete') return remove();
    if (!arrow) return;
    event.preventDefault();
    if (state.isEditing) return panPhoto(arrow[0] * 8, arrow[1] * 8);
    moveTo(state.selected!.x + arrow[0] * 0.01, state.selected!.y + arrow[1] * 0.01);
    drawPreview();
  });

  $('open-mural').addEventListener('click', openMural);
  $('close-mural').addEventListener('click', () => muralDialog.close()); // a montagem fica guardada
  $('mural-export').addEventListener('click', exportMural);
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
  // Esc fecha primeiro o painel, depois o mural
  muralDialog.addEventListener('cancel', event => {
    if (!state.isEditing) return;
    event.preventDefault();
    closeEditor();
  });
  preview.addEventListener(
    'wheel',
    event => {
      if (!state.isEditing) return;
      event.preventDefault();
      setPieceZoom((state.selected!.zoom ?? 1) * Math.exp(-event.deltaY * 0.001));
    },
    { passive: false },
  );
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

  // com o mural aberto, o que for solto entra nele, e não no retrato (ui/photoInput.ts)
  muralDialog.addEventListener('dragover', event => {
    event.preventDefault();
    event.stopPropagation();
  });
  muralDialog.addEventListener('drop', event => {
    event.preventDefault();
    event.stopPropagation();
    addPhotos([...event.dataTransfer!.files]);
  });
}
