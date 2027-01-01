// O que várias partes do programa precisam saber. Não importa quem o usa, para não criar círculos.
import { $ } from './dom.ts';
import { CHARSETS } from './charsets.ts';
import type { Block, Particles, Strip } from './types.ts';

export interface VideoJob {
  worker: Worker | null;
}

// Um objeto só: quem lê vê sempre o valor atual, e quem muda escreve `session.nome = valor`
export const session = {
  photo: null as ImageBitmap | null,
  portrait: null as Particles | null,
  camera: { x: 0, y: 0, zoom: 1 }, // o que a tela mostra agora
  targetView: { x: 0, y: 0, zoom: 1 }, // para onde a câmera está indo
  messageBlock: null as Block | null, // onde a mensagem está, em células
  stripArguments: null as Strip | null, // últimos caracteres desenhados (o vídeo repete)
  reveal: 0, // vai suavemente de 0 a 1
  needsRedraw: true, // só redesenha quando algo mudou
  isExporting: false, // gerando GIF: a animação normal fica parada
  isRecording: false, // gravando vídeo: o tamanho do canvas não pode mudar
  videoJob: null as VideoJob | null, // o vídeo sendo gerado agora (um por vez)
};

export const isPixelMode = () => !!CHARSETS[$<HTMLSelectElement>('charset').selectedIndex].pixels;
