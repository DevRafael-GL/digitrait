// A janela "Baixar": escolhe-se o formato e só aparecem as opções dele.
// Quem gera os arquivos continua sendo exportar.js, video.js e texto.js.
import { $ } from './dom.js';
import { tempoDoVideo, QUALIDADES_DO_VIDEO, trabalho } from './video.js';
import { temAudio } from './audio.js';

const janelaBaixar = $('janela-baixar');

function atualizarJanela() {
  const formato = document.querySelector('input[name="formato"]:checked').value;
  for (const parte of janelaBaixar.querySelectorAll('[data-formato]')) parte.hidden = parte.dataset.formato !== formato;

  // duração e tamanho do vídeo dependem de a música estar tocando
  const { comSom, duracao } = tempoDoVideo();
  $('opcao-duracao').hidden = !comSom;
  const { bitrate } = QUALIDADES_DO_VIDEO[$('qualidade-video').value];
  const megas = Math.max(Math.round(bitrate * duracao / 1000 / 8 / 1e6), 1);
  $('resumo-video').textContent = `${Math.round(duracao / 1000)} s ${comSom ? 'com música' : 'sem som'}, até ${megas} MB.`
    + (temAudio() && !comSom ? ' Toque a música para ela entrar no vídeo.' : '')
    + (trabalho ? ' Há um vídeo sendo gerado.' : '');
}

// Liga os controles; chamado por principal.js
export function iniciar() {
  $('abrir-baixar').addEventListener('click', () => {
    atualizarJanela();
    janelaBaixar.showModal();
  });
  janelaBaixar.addEventListener('change', atualizarJanela);
  $('fechar-baixar').addEventListener('click', () => janelaBaixar.close());
  // um toque fora da janela também fecha
  janelaBaixar.addEventListener('click', e => { if (e.target === janelaBaixar) janelaBaixar.close(); });
  // escolhido o arquivo, a janela sai da frente para o retrato e o andamento aparecerem
  for (const id of ['salvar', 'video', 'gif', 'copiar']) $(id).addEventListener('click', () => janelaBaixar.close());
}
