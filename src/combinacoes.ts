// Combinações prontas: um toque escolhe cor, caracteres e animações de uma vez.
// Para criar uma nova, basta acrescentar uma linha.
import { $ } from './dom.ts';
import type { AnimationId, MovementId } from './animacoes.ts';
import type { CharsetId } from './caracteres.ts';

// o que um tema pode definir: só o nome e as quatro escolhas são obrigatórios
interface Combinacao {
  nome: string;
  estilo: string;
  caracteres: CharsetId;
  entrada: AnimationId;
  movimento: MovementId;
  detalhe?: number;
  brilho?: number;
  contraste?: number;
  nitidez?: number;
  granulado?: number;
  fundo?: boolean;
}

// Todo tema parte destes ajustes, para dar o mesmo resultado não importa o que foi mexido antes.
// Se um tema precisar de outro valor, é só escrever na linha dele.
const AJUSTES_PADRAO = { detalhe: 300, brilho: 1.2, contraste: 0, nitidez: 0, granulado: 0, fundo: false };

const COMBINACOES: Combinacao[] = [
  { nome: 'Clássico', estilo: 'foto', caracteres: 'numbers', entrada: 'swirl', movimento: 'none' },
  { nome: 'Terminal', estilo: 'terminal', caracteres: 'binary', entrada: 'typing', movimento: 'none' },
  { nome: 'Cinema', estilo: 'cinza', caracteres: 'numbers', entrada: 'fromLights', movimento: 'relief3d' },
  { nome: 'Oceano', estilo: 'gelo', caracteres: 'numbers', entrada: 'wave', movimento: 'water' },
  { nome: 'Retrô', estilo: 'ambar', caracteres: 'ascii', entrada: 'blocks', movimento: 'shine' },
  { nome: 'Rosé', estilo: 'rosado', caracteres: 'letters', entrada: 'spiral', movimento: 'breathe' },
];

// Muda os próprios controles, para o painel mostrar o que foi escolhido
function usarCombinacao(combinacao: Combinacao) {
  const { estilo, caracteres, entrada, movimento, detalhe, brilho, contraste, nitidez, granulado, fundo } = {
    ...AJUSTES_PADRAO,
    ...combinacao,
  };
  const escolher = (id: string, valor: string | number, evento: string) => {
    $(id).value = String(valor);
    $(id).dispatchEvent(new Event(evento));
  };
  const cor = document.querySelector<HTMLInputElement>(`input[name="estilo"][value="${estilo}"]`)!;
  cor.checked = true;
  cor.dispatchEvent(new Event('change'));
  $('fundo').checked = fundo;
  $('sem-numeros').checked = false;
  $('fundo').dispatchEvent(new Event('input'));
  escolher('brilho', brilho, 'input');
  escolher('granulado', granulado, 'input');
  if (Number($('contraste').value) !== contraste) escolher('contraste', contraste, 'input');
  if (Number($('nitidez').value) !== nitidez) escolher('nitidez', nitidez, 'input');
  // mudar o detalhe recria todos os números: só quando for preciso
  if (Number($('colunas').value) !== detalhe) escolher('colunas', detalhe, 'input');
  escolher('caracteres', caracteres, 'change');
  escolher('movimento', movimento, 'input');
  escolher('animacao', entrada, 'change'); // por último: recomeça a animação
  marcarTema();
}

// Um tema fica marcado só enquanto todos os controles estiverem como ele define
function temaEmUso(combinacao: Combinacao) {
  const t = { ...AJUSTES_PADRAO, ...combinacao };
  return (
    document.querySelector<HTMLInputElement>('input[name="estilo"]:checked')?.value === t.estilo &&
    $('caracteres').value === t.caracteres &&
    $('animacao').value === t.entrada &&
    $('movimento').value === t.movimento &&
    Number($('colunas').value) === t.detalhe &&
    Number($('brilho').value) === t.brilho &&
    Number($('contraste').value) === t.contraste &&
    Number($('nitidez').value) === t.nitidez &&
    Number($('granulado').value) === t.granulado &&
    $('fundo').checked === t.fundo
  );
}

function marcarTema() {
  [...$('combinacoes').children].forEach((botao, i) =>
    botao.setAttribute('aria-pressed', String(temaEmUso(COMBINACOES[i]))),
  );
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  for (const combinacao of COMBINACOES) {
    const botao = document.createElement('button');
    botao.className = 'botao';
    botao.textContent = combinacao.nome;
    botao.addEventListener('click', () => usarCombinacao(combinacao));
    $('combinacoes').append(botao);
  }

  // qualquer ajuste feito à mão no painel atualiza a marca
  for (const evento of ['input', 'change']) document.querySelector('.painel')!.addEventListener(evento, marcarTema);
  marcarTema();
}
