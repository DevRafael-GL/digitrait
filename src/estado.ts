// O que várias partes do programa precisam saber. Não importa quem o usa, para não criar círculos.
import { $ } from './dom.ts';
import { CHARSETS } from './caracteres.ts';

export let photo: ImageBitmap | null = null;

export function setPhoto(newImage: ImageBitmap) {
  photo = newImage;
}

export const isPixelMode = () => !!CHARSETS[$<HTMLSelectElement>('caracteres').selectedIndex].pixels;

export interface VideoJob {
  worker: Worker | null;
}

export let videoJob: VideoJob | null = null; // o vídeo sendo gerado agora (um por vez)

export function setVideoJob(next: VideoJob | null) {
  videoJob = next;
}
