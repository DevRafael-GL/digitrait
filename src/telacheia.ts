// Tela cheia: o retrato ocupa a janela toda, sem o menu.
// O visual vem da classe "cheia" (CSS), que funciona em qualquer navegador. Onde dá,
// também pedimos a tela cheia de verdade, que esconde as barras (o Safari do iPhone não deixa).
import { $ } from './dom.ts';
import { ajustarTela } from './app.ts';

let telaCheiaDoNavegador = false;

function mostrarTelaCheia(ligar: boolean) {
  document.body.classList.toggle('cheia', ligar);
  document.querySelector<HTMLElement>('.painel')!.inert = ligar; // o menu coberto não recebe o teclado
  const botao = $('tela-cheia');
  botao.textContent = ligar ? '✕' : '⛶';
  botao.title = ligar ? 'Sair da tela cheia' : 'Tela cheia';
  botao.setAttribute('aria-label', botao.title);
  ajustarTela();
}

function alternarTelaCheia() {
  const ligar = !document.body.classList.contains('cheia');
  mostrarTelaCheia(ligar);
  if (ligar) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  $('tela-cheia').addEventListener('click', alternarTelaCheia);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('cheia')) alternarTelaCheia();
  });
  // sair pelo próprio navegador (Esc ou o "voltar" do Android) também traz o menu de volta
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) telaCheiaDoNavegador = true;
    else if (telaCheiaDoNavegador) {
      telaCheiaDoNavegador = false;
      mostrarTelaCheia(false);
    }
  });
}
