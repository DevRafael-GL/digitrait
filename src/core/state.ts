// O que várias partes do programa precisam saber. Não importa quem o usa, para não criar círculos.
import { $ } from './dom.ts';
import { CHARSETS } from './charsets.ts';
import { STYLES } from './colorStyles.ts';
import type { Block, ClientPoint, Particles, Point, Strip } from './types.ts';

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
  messageSpot: null as Point | null, // ponto escolhido no retrato; null = automático
  stripArguments: null as Strip | null, // últimos caracteres desenhados (o vídeo repete)
  reveal: 0, // vai suavemente de 0 a 1
  needsRedraw: true, // só redesenha quando algo mudou
  style: STYLES[0], // o estilo de cor escolhido
  pointer: null as ClientPoint | null, // posição do cursor na janela, ou null fora do retrato
  mouse: { x: 0, y: 0, strength: 0 }, // o mesmo, no retrato e suavizado
  isRevealed: false, // a mensagem está em destaque
  isPickingSpot: false, // o próximo clique no retrato marca o local
  isDragging: false, // o retrato está sendo arrastado
  formationStart: 0, // quando a animação de entrada começou
  isExporting: false, // gerando GIF: a animação normal fica parada
  isRecording: false, // gravando vídeo: o tamanho do canvas não pode mudar
  videoJob: null as VideoJob | null, // o vídeo sendo gerado agora (um por vez)
};

export const isPixelMode = () => !!CHARSETS[$<HTMLSelectElement>('charset').selectedIndex].pixels;
