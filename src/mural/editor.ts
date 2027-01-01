// A edição de uma foto: abrir e fechar o painel, girar, recortar e restaurar.
import type { Peca } from '../tipos.ts';
import { estado, pecas, previa } from './estado.ts';
import { avisoDoMural, mostrarFerramentas } from './painel.ts';
import { atualizarMural } from './vista.ts';
import { criarMiniatura, CORES } from './imagens.ts';
import { proporcaoDaPeca, prenderNoMural, manterArea } from './geometria.ts';
import { esquecerGrade } from './grade.ts';

const guardada = (imagem: ImageBitmap) => !!estado.antesDeEditar?.pecas.some(({ dados }) => dados.imagem === imagem);

export function abrirEditor() {
  if (!estado.escolhida) return;
  estado.editando = true;
  estado.antesDeEditar = {
    antesDaGrade: estado.antesDaGrade,
    pecas: pecas.map(peca => ({ peca, dados: { ...peca } })),
  };
  avisoDoMural('');
  mostrarFerramentas();
  atualizarMural();
  previa.focus();
}

export function fecharEditor() {
  // as imagens guardadas que ninguém mais usa podem sair da memória
  for (const { peca, dados } of estado.antesDeEditar?.pecas ?? []) {
    if (dados.imagem !== peca.imagem && dados.imagem !== dados.original) dados.imagem.close();
  }
  estado.antesDeEditar = null;
  estado.editando = false;
  atualizarMural();
}

export function cancelarEdicao() {
  if (girando || !estado.antesDeEditar) return;
  for (const { peca, dados } of estado.antesDeEditar.pecas) {
    if (!pecas.includes(peca)) continue;
    if (peca.imagem !== dados.imagem && peca.imagem !== peca.original) peca.imagem.close();
    for (const nome of Object.keys(peca)) delete peca[nome as keyof Peca];
    Object.assign(peca, dados);
  }
  estado.antesDaGrade = estado.antesDeEditar.antesDaGrade;
  estado.antesDeEditar = null;
  estado.editando = false;
  atualizarMural();
}

let girando = false; // um giro de cada vez: cada um parte do resultado do anterior

// ---------- Girar e espelhar ----------
// A imagem da peça é refeita: assim o recorte, a grade e o tamanho continuam valendo sem contas extras
async function transformar(peca: Peca, giro: number, espelhar: boolean) {
  const { imagem } = peca;
  const deitada = giro % 180 !== 0;
  const tela = document.createElement('canvas');
  tela.width = deitada ? imagem.height : imagem.width;
  tela.height = deitada ? imagem.width : imagem.height;
  const ctx = tela.getContext('2d')!;
  ctx.translate(tela.width / 2, tela.height / 2);
  if (espelhar) ctx.scale(-1, 1);
  ctx.rotate((giro * Math.PI) / 180);
  ctx.drawImage(imagem, -imagem.width / 2, -imagem.height / 2);
  trocarImagem(peca, await createImageBitmap(tela));
}

function trocarImagem(peca: Peca, nova: ImageBitmap) {
  if (peca.imagem !== peca.original && !guardada(peca.imagem)) peca.imagem.close();
  peca.imagem = nova;
  peca.miniatura = criarMiniatura(nova);
}

export async function girar(giro: number, espelhar = false) {
  const peca = estado.escolhida;
  if (!peca || girando) return;
  girando = true;
  const antes = proporcaoDaPeca(peca);
  await transformar(peca, giro, espelhar);
  girando = false;
  delete peca.focoX;
  delete peca.focoY;
  if (espelhar) peca.espelho = !peca.espelho;
  // sem recorte, o quadro deita junto e mantém o mesmo tamanho na tela
  else if (!peca.corte) peca.largura = prenderNoMural(peca.largura / antes, 0.1, 2);
  atualizarMural();
}

// volta a foto ao que era ao entrar no mural; o lugar e o tamanho do quadro ficam
export function restaurar() {
  const peca = estado.escolhida!;
  const antes = proporcaoDaPeca(peca);
  trocarImagem(peca, peca.original);
  for (const nome of [
    'zoom',
    'focoX',
    'focoY',
    'endireitar',
    'cantos',
    'borda',
    'corBorda',
    'esfumado',
    'espelho',
    'formato',
    ...CORES,
  ] as const)
    delete peca[nome];
  if (!estado.antesDaGrade) {
    delete peca.corte;
    manterArea(peca, antes);
  }
  atualizarMural();
}

// Muda o formato do quadro (0 = o da própria foto)
export function mudarQuadro(formato: number) {
  esquecerGrade();
  const antes = proporcaoDaPeca(estado.escolhida!);
  estado.escolhida!.formato = estado.escolhida!.corte = formato || undefined;
  delete estado.escolhida!.zoom;
  delete estado.escolhida!.focoX;
  delete estado.escolhida!.focoY;
  manterArea(estado.escolhida!, antes);
  atualizarMural();
}
