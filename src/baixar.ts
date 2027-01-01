// A janela "Baixar": escolhe-se o formato e só aparecem as opções dele.
// Quem gera os arquivos continua sendo exportar.ts, video.ts e texto.ts.
import { $ } from './dom.ts';
import { videoDuration, VIDEO_QUALITIES, type Quality } from './video.ts';
import { hasAudio } from './audio.ts';
import { videoJob } from './estado.ts';

const downloadDialog = $<HTMLDialogElement>('janela-baixar');

function updateDialog() {
  const aspect = document.querySelector<HTMLInputElement>('input[name="formato"]:checked')!.value;
  for (const part of downloadDialog.querySelectorAll<HTMLElement>('[data-formato]'))
    part.hidden = part.dataset.formato !== aspect;

  // duração e tamanho do vídeo dependem de a música estar tocando
  const { hasSound, duration } = videoDuration();
  $('opcao-duracao').hidden = !hasSound;
  const { bitrate } = VIDEO_QUALITIES[$<HTMLSelectElement>('qualidade-video').value as Quality];
  const megabytes = Math.max(Math.round((bitrate * duration) / 1000 / 8 / 1e6), 1);
  $('resumo-video').textContent =
    `${Math.round(duration / 1000)} s ${hasSound ? 'com música' : 'sem som'}, até ${megabytes} MB.` +
    (hasAudio() && !hasSound ? ' Toque a música para ela entrar no vídeo.' : '') +
    (videoJob ? ' Há um vídeo sendo gerado.' : '');
}

// Liga os controles; chamado por principal.ts
export function init() {
  $('abrir-baixar').addEventListener('click', () => {
    updateDialog();
    downloadDialog.showModal();
  });
  downloadDialog.addEventListener('change', updateDialog);
  $('fechar-baixar').addEventListener('click', () => downloadDialog.close());
  // um toque fora da janela também fecha
  downloadDialog.addEventListener('click', e => {
    if (e.target === downloadDialog) downloadDialog.close();
  });
  // escolhido o arquivo, a janela sai da frente para o retrato e o andamento aparecerem
  for (const id of ['salvar', 'video', 'gif', 'copiar']) $(id).addEventListener('click', () => downloadDialog.close());
}
