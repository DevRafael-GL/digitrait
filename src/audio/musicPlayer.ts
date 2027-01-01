// O elemento que toca a música e o trecho escolhido dela: usados pela análise do som e pelo corte.
import type { Clip } from '../core/types.ts';

export const music = new Audio();
export const clip: Clip = { start: 0, end: Infinity };

// Volta ao começo do trecho quando a música sai dele
export function keepInClip() {
  if (music.paused || music.seeking) return;
  // a folga evita voltar de novo logo depois de um salto, que nem sempre é exato
  if (music.currentTime >= clip.end || music.currentTime < clip.start - 0.3) music.currentTime = clip.start;
}
