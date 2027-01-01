// Formato dos dados que passam de um módulo para outro. Só tipos: nada daqui existe quando o app roda.

import type { CharsetId } from './caracteres.ts';
import type { MovementId } from './animacoes.ts';

export interface Ponto {
  x: number;
  y: number;
}

// a câmera: o centro, em unidades do retrato, e o zoom
export interface Vista {
  x: number;
  y: number;
  zoom: number;
}

// onde a mensagem escondida está, em células
export interface Bloco {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface Estilo {
  id: string;
  nome: string;
  tom: number[];
  coresDaFoto?: boolean;
}
export interface Movimento {
  id: MovementId;
  label: string;
  encolhe?: boolean;
}
export interface Conjunto {
  id: CharsetId;
  label: string;
  letras?: string;
  porBrilho?: boolean;
  proprio?: boolean;
  pixels?: boolean;
}
export interface Caracteres {
  letras: string[];
  emOrdem: boolean;
  porBrilho?: boolean;
}

// a foto reduzida: um pixel por número
export interface Amostra {
  colunas: number;
  linhas: number;
  pixels: Uint8ClampedArray;
}

// os dados de um atributo e quantos valores cada partícula usa
export type Atributo = [dados: Float32Array<ArrayBuffer>, quantos: number];

export interface Particulas {
  total: number;
  largura: number;
  altura: number;
  atributos: Record<'destino' | 'corFoto' | 'acaso' | 'digito' | 'destaque', Atributo>;
  pixels?: boolean;
}

// o que o renderizador precisa para desenhar os caracteres
export type Tira = [letras: string[], porBrilho: boolean | undefined, contorno: number, base: number];

// o som de um instante, como o audio.ts o escuta
export interface Som {
  som: number[];
  barras: Float32Array;
  aneis: number[];
  presenca: number;
}

// o mesmo, já com as escolhas do painel, como o desenho o usa
export interface SomNoDesenho {
  estilo: number;
  niveis: number[];
  barras: Float32Array;
  aneis: number[];
  presenca: number;
  intensidade: number;
  circulo: number;
}

export interface Trecho {
  inicio: number;
  fim: number;
}

// como o retrato está configurado no painel
export interface Aparencia {
  brilho: number;
  granulado: number;
  usarCor: boolean;
  tom: number[];
  animacao: number;
  pixels?: boolean;
  fundoColorido?: boolean;
  semNumeros?: boolean;
  movimento: number;
}

// bloco do PNG: quantas vezes ampliar e o canto superior esquerdo
export interface BlocoDoPng {
  ampliar: number;
  x: number;
  y: number;
}

// tudo o que define um quadro da animação
export interface Quadro extends Aparencia {
  progresso: number;
  camera: Vista;
  revelar?: number;
  mouse?: (Ponto & { forca: number }) | null;
  alcanceMouse: number;
  forcaMouse: number;
  musica?: SomNoDesenho | null;
  margem?: boolean;
  direto?: boolean;
  png?: BlocoDoPng;
  tempo?: number;
}

// o que o vídeo copia da página no momento do clique
export interface Pedido {
  formato: VideoEncoderConfig & { width: number; height: number; framerate: number };
  particulas: Particulas;
  tira: Tira;
  quadros: Quadro[];
}

// o pedido como chega ao worker
export interface PedidoAoWorker extends Pedido {
  formatoDoSom: AudioEncoderConfig;
  pcm: Float32Array<ArrayBuffer>[] | null;
}

// uma foto dentro do mural
export interface Peca {
  imagem: ImageBitmap;
  original: ImageBitmap;
  miniatura: HTMLCanvasElement;
  x: number; // o centro, em fração do mural
  y: number;
  largura: number; // fração da largura do mural
  corte?: number; // largura / altura, quando recortada
  formato?: number;
  zoom?: number;
  focoX?: number;
  focoY?: number;
  endireitar?: number;
  cantos?: number;
  borda?: number;
  corBorda?: string;
  esfumado?: number;
  espelho?: boolean;
  brilho?: number;
  contraste?: number;
  saturacao?: number;
  temperatura?: number;
}
