// As abas do painel: mostra só os controles do assunto escolhido.

const TABS = [...document.querySelectorAll<HTMLElement>('[role="tab"]')];

export function openTab(selected: HTMLElement) {
  for (const tab of TABS) {
    const isOpen = tab === selected;
    tab.setAttribute('aria-selected', String(isOpen));
    document.getElementById(tab.getAttribute('aria-controls')!)!.hidden = !isOpen;
  }
}

// Liga os controles; chamado por principal.ts
export function init() {
  for (const tab of TABS) tab.addEventListener('click', () => openTab(tab));
}
