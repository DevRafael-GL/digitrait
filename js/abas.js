// As abas do painel: mostra só os controles do assunto escolhido.

const ABAS = [...document.querySelectorAll('[role="tab"]')];

export function abrirAba(escolhida) {
  for (const aba of ABAS) {
    const aberta = aba === escolhida;
    aba.setAttribute('aria-selected', aberta);
    document.getElementById(aba.getAttribute('aria-controls')).hidden = !aberta;
  }
}

// Liga os controles; chamado por principal.js
export function iniciar() {
  for (const aba of ABAS) aba.addEventListener('click', () => abrirAba(aba));
}
