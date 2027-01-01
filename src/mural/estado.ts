// As fotos do mural e o que está sendo feito com elas. Os outros arquivos leem e alteram daqui.
import type { Peca } from '../tipos.ts';
import { $ } from '../dom.ts';
import type { Guia, Arrumacao, Edicao } from './tipos.ts';

export const janelaMural = $<HTMLDialogElement>('janela-mural');

export const previa = $<HTMLCanvasElement>('previa-mural');

export const pecas: Peca[] = [];         // a ordem da lista é a ordem de sobreposição

// o que muda enquanto se usa o mural; fica num objeto porque um import não pode ser reatribuído
export const estado = {
  escolhida: null as Peca | null,             // a peça selecionada
  editando: false,                            // painel aberto: arrastar move a foto dentro do quadro, e não o quadro
  antesDaGrade: null as Arrumacao | null,     // como as peças estavam, para desfazer a grade
  antesDeEditar: null as Edicao | null,       // como tudo estava quando o painel abriu, para o Cancelar do celular
  guias: [] as Guia[],                        // linhas de alinhamento mostradas enquanto se arrasta
  proporcaoOriginal: 4 / 5,
};

// escolher outra foto com o painel aberto passa a editar a nova
export function selecionar(peca: Peca | null) { estado.escolhida = peca; }

export function proporcaoDoMural() {
  const valor = $<HTMLSelectElement>('formato-mural').value;
  return valor === 'original' ? estado.proporcaoOriginal : Number(valor);
}

export function medidas(maiorLado: number) {
  const proporcao = proporcaoDoMural(); // largura / altura
  return proporcao > 1 ? [maiorLado, Math.round(maiorLado / proporcao)] : [Math.round(maiorLado * proporcao), maiorLado];
}
