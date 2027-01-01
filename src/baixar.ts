// A janela "Baixar": escolhe-se o formato e só aparecem as opções dele.
// Quem gera os arquivos continua sendo exportar.ts, video.ts e texto.ts.
import { $ } from './dom.ts';
import { tempoDoVideo, QUALIDADES_DO_VIDEO, type Qualidade } from './video.ts';
import { temAudio } from './audio.ts';
import { trabalho } from './estado.ts';

const janelaBaixar = $<HTMLDialogElement>('janela-baixar');

function atualizarJanela() {
  const formato = document.querySelector<HTMLInputElement>('input[name="formato"]:checked')!.value;
  for (const parte of janelaBaixar.querySelectorAll<HTMLElement>('[data-formato]'))
    parte.hidden = parte.dataset.formato !== formato;

  // duração e tamanho do vídeo dependem de a música estar tocando
  const { comSom, duracao } = tempoDoVideo();
  $('opcao-duracao').hidden = !comSom;
  const { bitrate } = QUALIDADES_DO_VIDEO[$<HTMLSelectElement>('qualidade-video').value as Qualidade];
  const megas = Math.max(Math.round((bitrate * duracao) / 1000 / 8 / 1e6), 1);
  $('resumo-video').textContent =
    `${Math.round(duracao / 1000)} s ${comSom ? 'com música' : 'sem som'}, até ${megas} MB.` +
    (temAudio() && !comSom ? ' Toque a música para ela entrar no vídeo.' : '') +
    (trabalho ? ' Há um vídeo sendo gerado.' : '');
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  $('abrir-baixar').addEventListener('click', () => {
    atualizarJanela();
    janelaBaixar.showModal();
  });
  janelaBaixar.addEventListener('change', atualizarJanela);
  $('fechar-baixar').addEventListener('click', () => janelaBaixar.close());
  // um toque fora da janela também fecha
  janelaBaixar.addEventListener('click', e => {
    if (e.target === janelaBaixar) janelaBaixar.close();
  });
  // escolhido o arquivo, a janela sai da frente para o retrato e o andamento aparecerem
  for (const id of ['salvar', 'video', 'gif', 'copiar']) $(id).addEventListener('click', () => janelaBaixar.close());
}
