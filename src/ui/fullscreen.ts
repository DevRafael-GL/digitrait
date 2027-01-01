// Tela cheia: o retrato ocupa a janela toda, sem o menu.
// O visual vem da classe "fullscreen" (CSS), que funciona em qualquer navegador. Onde dá,
// também pedimos a tela cheia de verdade, que esconde as barras (o Safari do iPhone não deixa).
import { $ } from '../core/dom.ts';
import { fitCanvas } from '../portrait/stage.ts';

let browserFullscreen = false;

function showFullscreen(link: boolean) {
  document.body.classList.toggle('fullscreen', link);
  document.querySelector<HTMLElement>('.panel')!.inert = link; // o menu coberto não recebe o teclado
  const button = $('fullscreen-button');
  button.textContent = link ? '✕' : '⛶';
  button.title = link ? 'Sair da tela cheia' : 'Tela cheia';
  button.setAttribute('aria-label', button.title);
  fitCanvas();
}

function toggleFullscreen() {
  const link = !document.body.classList.contains('fullscreen');
  showFullscreen(link);
  if (link) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}

// Liga os controles; chamado por main.ts
export function init() {
  $('fullscreen-button').addEventListener('click', toggleFullscreen);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('fullscreen')) toggleFullscreen();
  });
  // sair pelo próprio navegador (Esc ou o "voltar" do Android) também traz o menu de volta
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) browserFullscreen = true;
    else if (browserFullscreen) {
      browserFullscreen = false;
      showFullscreen(false);
    }
  });
}
