// As fotos do mural e o que está sendo feito com elas. Os outros arquivos leem e alteram daqui.
import type { Piece } from '../core/types.ts';
import { $ } from '../core/dom.ts';
import type { Guide, Arrangement, EditSnapshot } from './types.ts';

export const muralDialog = $<HTMLDialogElement>('mural-dialog');

export const preview = $<HTMLCanvasElement>('mural-preview');

export const pieces: Piece[] = []; // a ordem da lista é a ordem de sobreposição

// o que muda enquanto se usa o mural; fica num objeto porque um import não pode ser reatribuído
export const state = {
  selected: null as Piece | null, // a peça selecionada
  isEditing: false, // painel aberto: arrastar move a foto dentro do quadro, e não o quadro
  beforeGrid: null as Arrangement | null, // como as peças estavam, para desfazer a grade
  beforeEdit: null as EditSnapshot | null, // como tudo estava quando o painel abriu, para o Cancelar do celular
  guides: [] as Guide[], // linhas de alinhamento mostradas enquanto se arrasta
  originalAspectRatio: 4 / 5,
};

// escolher outra foto com o painel aberto passa a editar a nova
export function select(piece: Piece | null) {
  state.selected = piece;
}

export function muralAspectRatio() {
  const value = $<HTMLSelectElement>('mural-aspect').value;
  return value === 'original' ? state.originalAspectRatio : Number(value);
}

export function measurements(longestSide: number) {
  const aspectRatio = muralAspectRatio(); // largura / altura
  return aspectRatio > 1
    ? [longestSide, Math.round(longestSide / aspectRatio)]
    : [Math.round(longestSide * aspectRatio), longestSide];
}
