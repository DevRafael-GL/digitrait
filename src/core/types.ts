// Formato dos dados que passam de um módulo para outro. Só tipos: nada daqui existe quando o app roda.

import type { CharsetId } from './charsets.ts';
import type { MovementId } from './animations.ts';

export interface Point {
  x: number;
  y: number;
}

// a câmera: o centro, em unidades do retrato, e o zoom
export interface View {
  x: number;
  y: number;
  zoom: number;
}

// onde a mensagem escondida está, em células
export interface Block {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ColorStyle {
  id: string;
  name: string;
  tint: number[];
  usesPhotoColors?: boolean;
}
export interface Movement {
  id: MovementId;
  label: string;
  shrinks?: boolean;
}
export interface Charset {
  id: CharsetId;
  label: string;
  letters?: string;
  byBrightness?: boolean;
  isCustom?: boolean;
  pixels?: boolean;
}
export interface Characters {
  letters: string[];
  inOrder: boolean;
  byBrightness?: boolean;
}

// a foto reduzida: um pixel por número
export interface Sample {
  columns: number;
  lines: number;
  pixels: Uint8ClampedArray;
}

// os dados de um atributo e quantos valores cada partícula usa
export type Attribute = [data: Float32Array<ArrayBuffer>, count: number];

export interface Particles {
  total: number;
  width: number;
  height: number;
  attributes: Record<'destination' | 'photoColor' | 'randomness' | 'digit' | 'highlight', Attribute>;
  pixels?: boolean;
}

// o que o renderizador precisa para desenhar os caracteres
export type Strip = [letters: string[], byBrightness: boolean | undefined, outline: number, base: number];

// o som de um instante, como o soundReaction.ts o escuta
export interface SoundFrame {
  sound: number[];
  bars: Float32Array;
  rings: number[];
  presence: number;
}

// o mesmo, já com as escolhas do painel, como o desenho o usa
export interface DrawnSound {
  style: number;
  levels: number[];
  bars: Float32Array;
  rings: number[];
  presence: number;
  intensity: number;
  circle: number;
}

export interface Clip {
  start: number;
  end: number;
}

// como o retrato está configurado no painel
export interface Appearance {
  brightness: number;
  grain: number;
  usesPhotoColor: boolean;
  tint: number[];
  animation: number;
  pixels?: boolean;
  hasColoredBackground?: boolean;
  hideNumbers?: boolean;
  movement: number;
}

// bloco do PNG: quantas vezes ampliar e o canto superior esquerdo
export interface PngTile {
  scaleFactor: number;
  x: number;
  y: number;
}

// tudo o que define um quadro da animação
export interface Frame extends Appearance {
  progress: number;
  camera: View;
  revealMessage?: number;
  mouse?: (Point & { strength: number }) | null;
  mouseRadius: number;
  mouseStrength: number;
  music?: DrawnSound | null;
  margin?: boolean;
  isDirect?: boolean;
  png?: PngTile;
  time?: number;
}

// o que o vídeo copia da página no momento do clique
export interface VideoRequest {
  aspect: VideoEncoderConfig & { width: number; height: number; framerate: number };
  particles: Particles;
  strip: Strip;
  frames: Frame[];
}

// o pedido como chega ao worker
export interface WorkerRequest extends VideoRequest {
  audioFormat: AudioEncoderConfig | null; // null quando o vídeo não tem música
  pcm: Float32Array<ArrayBuffer>[] | null;
}

// uma foto dentro do mural
export interface Piece {
  image: ImageBitmap;
  original: ImageBitmap;
  thumbnail: HTMLCanvasElement;
  x: number; // o centro, em fração do mural
  y: number;
  width: number; // fração da largura do mural
  crop?: number; // largura / altura, quando recortada
  aspect?: number;
  zoom?: number;
  focusX?: number;
  focusY?: number;
  straighten?: number;
  corners?: number;
  border?: number;
  borderColor?: string;
  feather?: number;
  isMirrored?: boolean;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  temperature?: number;
}

// um ponto da janela, como vem nos eventos do mouse e do toque
export interface ClientPoint {
  clientX: number;
  clientY: number;
}
