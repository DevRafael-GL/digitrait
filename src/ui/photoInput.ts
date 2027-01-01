// A foto: escolher, arrastar para a página ou receber do mural.
import { $ } from '../core/dom.ts';
import { showNotice, showUsageHint } from '../core/notice.ts';
import { session } from '../core/state.ts';
import { wait } from '../core/utils.ts';
import { openPhoto } from '../portrait/photo.ts';
import { renderer, stage } from '../portrait/stage.ts';
import { rebuildPortrait } from './compositionView.ts';
import { resetFraming } from './framingControls.ts';
import { updateMenu } from './menu.ts';
import { stopPicking } from './messageControls.ts';
import { chooseAudio } from './musicControls.ts';
import { replay } from './portraitView.ts';

async function loadPhoto(file?: File) {
  if (!file || !renderer || session.isExporting || session.isRecording) return;
  let newImage;
  try {
    newImage = await openPhoto(file);
  } catch {
    showNotice('Não consegui abrir esse arquivo. Tente um JPG ou PNG.');
    return;
  }
  await usePhoto(newImage);
}

// Recebe a imagem já aberta: de um arquivo ou montada no mural (mural/)
export async function usePhoto(newImage: ImageBitmap) {
  // uma exportação pode ter começado enquanto a foto abria: espera ela terminar
  while (session.isExporting || session.isRecording) await wait(200);
  session.photo = newImage;
  stage.classList.add('has-photo');
  session.messageSpot = null; // o local escolhido valia para a foto anterior
  stopPicking();
  for (const id of ['replay', 'open-download', 'save-png', 'save-gif', 'save-video', 'copy-text'])
    $(id).disabled = false;
  if (session.videoJob) $('save-video').disabled = true; // um vídeo por vez (videoExport.ts)
  showUsageHint();
  resetFraming(); // o da foto anterior não serve para esta
  rebuildPortrait();
  replay();
  updateMenu();
}

// Liga os controles; chamado por main.ts
export function init() {
  $('photo-input').addEventListener('change', e => loadPhoto((e.target as HTMLInputElement).files![0]));

  // Arrastar e soltar uma foto em qualquer lugar da página
  addEventListener('dragover', e => {
    e.preventDefault();
    stage.classList.add('dragging');
  });
  addEventListener('dragleave', e => {
    if (!e.relatedTarget) stage.classList.remove('dragging');
  });
  addEventListener('drop', e => {
    e.preventDefault();
    stage.classList.remove('dragging');
    const file = e.dataTransfer!.files[0];
    if (/^(audio|video)\//.test(file?.type))
      chooseAudio(file); // de um vídeo, só o som é usado
    else loadPhoto(file);
  });
}
