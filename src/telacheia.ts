// Tela cheia: o retrato ocupa a janela toda, sem o menu.
// O visual vem da classe "cheia" (CSS), que funciona em qualquer navegador. Onde dá,
// também pedimos a tela cheia de verdade, que esconde as barras (o Safari do iPhone não deixa).
import { $ } from './dom.ts';
import { fitCanvas } from './app.ts';

let browserFullscreen = false;

function showFullscreen(link: boolean) {
  document.body.classList.toggle('cheia', link);
  document.querySelector<HTMLElement>('.painel')!.inert = link; // o menu coberto não recebe o teclado
  const button = $('tela-cheia');
  button.textContent = link ? '✕' : '⛶';
  button.title = link ? 'Sair da tela cheia' : 'Tela cheia';
  button.setAttribute('aria-label', button.title);
  fitCanvas();
}

function toggleFullscreen() {
  const link = !document.body.classList.contains('cheia');
  showFullscreen(link);
  if (link) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}

// Liga os controles; chamado por principal.ts
export function init() {
  $('tela-cheia').addEventListener('click', toggleFullscreen);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('cheia')) toggleFullscreen();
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
