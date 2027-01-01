// As abas do painel: mostra só os controles do assunto escolhido.

const ABAS = [...document.querySelectorAll<HTMLElement>('[role="tab"]')];

export function abrirAba(escolhida: HTMLElement) {
  for (const aba of ABAS) {
    const aberta = aba === escolhida;
    aba.setAttribute('aria-selected', String(aberta));
    document.getElementById(aba.getAttribute('aria-controls')!)!.hidden = !aberta;
  }
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  for (const aba of ABAS) aba.addEventListener('click', () => abrirAba(aba));
}
