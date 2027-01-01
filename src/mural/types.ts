// Tipos usados só dentro do mural.
import type { Piece } from '../core/types.ts';

export type Axis = 'x' | 'y';
export interface Guide {
  axis: Axis;
  position: number;
}
// onde cada peça estava antes da grade
export type Arrangement = [Piece, Pick<Piece, 'x' | 'y' | 'width' | 'crop'>][];
// o que está sendo feito com o ponteiro; `slack` existe até ele sair do lugar
export type Gesture = { slack?: { x: number; y: number; radius: number } } & (
  | { type: 'size'; distance: number; width: number }
  | { type: 'photo'; x: number; y: number }
  | { type: 'move'; dx: number; dy: number }
);
export type ColorAdjustment = 'brightness' | 'contrast' | 'saturation' | 'temperature';
export type EditorTab = 'crop' | 'rotate' | 'outline' | 'color';
// como tudo estava quando o painel de edição abriu
export interface EditSnapshot {
  beforeGrid: Arrangement | null;
  pieces: { piece: Piece; data: Piece }[];
}
