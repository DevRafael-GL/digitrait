// Redesenha o mural e põe lista e botões de acordo com o estado.
import { $ } from '../dom.ts';
import { pecas, estado, selecionar, janelaMural } from './estado.ts';
import { pintarMiniatura } from './imagens.ts';
import { mostrarAjustes } from './painel.ts';
import { desenharPrevia } from './desenho.ts';

// a lista de miniaturas e os botões acompanham a escolha
export function atualizarMural() {
  pecas.forEach(pintarMiniatura);
  $('lista-mural').replaceChildren(
    ...pecas.map((peca, i) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.setAttribute('aria-label', `Foto ${i + 1}`);
      botao.setAttribute('aria-pressed', String(peca === estado.escolhida));
      botao.append(peca.miniatura);
      botao.addEventListener('click', () => {
        selecionar(peca);
        atualizarMural();
      });
      return botao;
    }),
  );
  $('gerar-mural').disabled = !pecas.length;
  $('grade-mural').disabled = pecas.length < 2;
  $('grade-mural').textContent = estado.antesDaGrade ? 'Desfazer grade' : 'Organizar em grade';
  estado.editando &&= !!estado.escolhida;
  janelaMural.classList.toggle('editando', estado.editando);
  $('editor-mural').hidden = !estado.editando;
  $('editar-peca').hidden = !estado.escolhida || estado.editando;
  if (estado.editando) mostrarAjustes();
  desenharPrevia();
}
