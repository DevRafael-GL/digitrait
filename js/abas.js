// As abas do painel: mostra só os controles do assunto escolhido.

const ABAS = [...document.querySelectorAll('[role="tab"]')];

function abrirAba(escolhida) {
  for (const aba of ABAS) {
    const aberta = aba === escolhida;
    aba.setAttribute('aria-selected', aberta);
    document.getElementById(aba.getAttribute('aria-controls')).hidden = !aberta;
  }
}

for (const aba of ABAS) aba.addEventListener('click', () => abrirAba(aba));
