// O que várias partes do programa precisam saber. Não importa quem o usa, para não criar círculos.
import { $ } from './dom.ts';
import { CONJUNTOS } from './caracteres.ts';

export let foto: ImageBitmap | null = null;

export function definirFoto(nova: ImageBitmap) {
  foto = nova;
}

export const modoPixel = () => !!CONJUNTOS[$<HTMLSelectElement>('caracteres').selectedIndex].pixels;

export interface Trabalho {
  worker: Worker | null;
}

export let trabalho: Trabalho | null = null; // o vídeo sendo gerado agora (um por vez)

export function definirTrabalho(novo: Trabalho | null) {
  trabalho = novo;
}
