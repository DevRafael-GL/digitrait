// Mural: várias fotos arrastadas, redimensionadas e sobrepostas. No fim viram uma imagem só,
// que segue o mesmo caminho de uma foto comum: o resto do programa nem fica sabendo.
// Os outros arquivos desta pasta cuidam de cada parte; aqui ficam abrir, fechar e gerar a imagem.
import { isTouchScreen, $ } from '../core/dom.ts';
import { usePhoto } from '../ui/photoInput.ts';
import { state, muralDialog, measurements } from './state.ts';
import { showMuralNotice } from './panel.ts';
import { createPiece, downscaled, addPhotos } from './pieces.ts';
import { updateMural } from './view.ts';
import { paintMural } from './drawing.ts';
import { closeEditor } from './editor.ts';
import { session } from '../core/state.ts';
import { init as initPreviewGestures } from './previewGestures.ts';
import { init as initThumbnails } from './thumbnails.ts';
import { init as initToolbar } from './toolbar.ts';

const MURAL_SIDE = isTouchScreen ? 1080 : 1920; // maior lado da imagem gerada

let lastSeenPhoto: ImageBitmap | null = null; // a última foto que o mural já conhece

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
  initThumbnails();
  initPreviewGestures();
  initToolbar();

  $('open-mural').addEventListener('click', openMural);
  $('close-mural').addEventListener('click', () => muralDialog.close()); // a montagem fica guardada
  $('mural-export').addEventListener('click', exportMural);

  // Esc fecha primeiro o painel, depois o mural
  muralDialog.addEventListener('cancel', event => {
    if (!state.isEditing) return;
    event.preventDefault();
    closeEditor();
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
