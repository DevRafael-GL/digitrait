// A janela "Baixar": escolhe-se o formato e só aparecem as opções dele.
// Quem gera os arquivos continua sendo exportFiles.ts, videoExport.ts e textExport.ts.
import { $ } from '../core/dom.ts';
import { videoDuration, VIDEO_QUALITIES, type Quality } from '../export/videoExport.ts';
import { hasAudio } from '../audio/soundReaction.ts';
import { session } from '../core/state.ts';

const downloadDialog = $<HTMLDialogElement>('download-dialog');

function updateDialog() {
  const aspect = document.querySelector<HTMLInputElement>('input[name="format"]:checked')!.value;
  for (const part of downloadDialog.querySelectorAll<HTMLElement>('[data-format]'))
    part.hidden = part.dataset.format !== aspect;

  // duração e tamanho do vídeo dependem de a música estar tocando
  const { hasSound, duration } = videoDuration();
  $('duration-option').hidden = !hasSound;
  const { bitrate } = VIDEO_QUALITIES[$<HTMLSelectElement>('video-quality').value as Quality];
  const megabytes = Math.max(Math.round((bitrate * duration) / 1000 / 8 / 1e6), 1);
  $('video-summary').textContent =
    `${Math.round(duration / 1000)} s ${hasSound ? 'com música' : 'sem som'}, até ${megabytes} MB.` +
    (hasAudio() && !hasSound ? ' Toque a música para ela entrar no vídeo.' : '') +
    (session.videoJob ? ' Há um vídeo sendo gerado.' : '');
}

// Liga os controles; chamado por main.ts
export function init() {
  $('open-download').addEventListener('click', () => {
    updateDialog();
    downloadDialog.showModal();
  });
  downloadDialog.addEventListener('change', updateDialog);
  $('close-download').addEventListener('click', () => downloadDialog.close());
  // um toque fora da janela também fecha
  downloadDialog.addEventListener('click', e => {
    if (e.target === downloadDialog) downloadDialog.close();
  });
  // escolhido o arquivo, a janela sai da frente para o retrato e o andamento aparecerem
  for (const id of ['save-png', 'save-video', 'save-gif', 'copy-text'])
    $(id).addEventListener('click', () => downloadDialog.close());
}
