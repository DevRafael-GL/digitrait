// O elemento que toca a música e o trecho escolhido dela: usados pela análise do som e pelo corte.
import type { Trecho } from './tipos.ts';

export const musica = new Audio();
export const trecho: Trecho = { inicio: 0, fim: Infinity };

// Volta ao começo do trecho quando a música sai dele
export function manterNoTrecho() {
  if (musica.paused || musica.seeking) return;
  // a folga evita voltar de novo logo depois de um salto, que nem sempre é exato
  if (musica.currentTime >= trecho.fim || musica.currentTime < trecho.inicio - 0.3) musica.currentTime = trecho.inicio;
}
