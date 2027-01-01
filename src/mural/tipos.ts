// Tipos usados só dentro do mural.
import type { Peca } from '../tipos.ts';

export type Eixo = 'x' | 'y';
export interface Guia {
  eixo: Eixo;
  em: number;
}
// onde cada peça estava antes da grade
export type Arrumacao = [Peca, Pick<Peca, 'x' | 'y' | 'largura' | 'corte'>][];
// o que está sendo feito com o ponteiro; `folga` existe até ele sair do lugar
export type Gesto = { folga?: { x: number; y: number; raio: number } } & (
  | { tipo: 'tamanho'; distancia: number; largura: number }
  | { tipo: 'foto'; x: number; y: number }
  | { tipo: 'mover'; dx: number; dy: number }
);
export type Cor = 'brilho' | 'contraste' | 'saturacao' | 'temperatura';
export type Aba = 'recorte' | 'girar' | 'forma' | 'cor';
// como tudo estava quando o painel de edição abriu
export interface Edicao {
  antesDaGrade: Arrumacao | null;
  pecas: { peca: Peca; dados: Peca }[];
}
