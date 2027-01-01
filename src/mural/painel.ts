// Os controles do painel de edição: mostram a foto escolhida e aplicam os ajustes.
import { $ } from '../dom.ts';
import { estado, pecas, previa } from './estado.ts';
import { desenharPrevia } from './desenho.ts';
import { pintarMiniatura, CORES } from './imagens.ts';
import { esquecerGrade } from './grade.ts';
import { prenderNoMural, zoomDaFotoInteira, caixa, fotoNoQuadro } from './geometria.ts';
import type { Cor, Aba } from './tipos.ts';

export const avisoDoMural = (texto: string, acao?: string, fazer?: () => void) => {
  $('aviso-mural').textContent = texto;
  if (!acao) return;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'botao';
  botao.textContent = acao;
  botao.addEventListener('click', fazer!);
  $('aviso-mural').append(botao);
};

// arrastando um ajuste, no máximo um cálculo por quadro da tela
let corPendente = 0;

export function mudarCor(nome: Cor, valor: number) {
  if (valor) estado.escolhida![nome] = valor;
  else delete estado.escolhida![nome];
  mostrarCores();
  const peca = estado.escolhida!;
  corPendente ||= requestAnimationFrame(() => {
    corPendente = 0;
    desenharPrevia();
    if (pecas.includes(peca)) pintarMiniatura(peca);
  });
}

function mostrarCores() {
  for (const nome of CORES) {
    const valor = estado.escolhida![nome] ?? 0;
    $(`${nome}-mural`).value = String(valor);
    $(`valor-${nome}-mural`).textContent = valor > 0 ? `+${valor}` : String(valor);
  }
}

// os controles do painel mostram os valores da peça escolhida
export function mostrarAjustes() {
  mostrarTamanhoDaPeca();
  mostrarZoomDaPeca();
  mostrarCores();
  $('endireitar-mural').value = String(estado.escolhida!.endireitar ?? 0);
  $('valor-endireitar').textContent = `${estado.escolhida!.endireitar ?? 0}°`;
  $('cantos-mural').value = String(estado.escolhida!.cantos ?? 0);
  $('valor-cantos').textContent = `${estado.escolhida!.cantos ?? 0}%`;
  for (const nome of ['borda', 'esfumado'] as const) {
    $(`${nome}-mural`).value = String(estado.escolhida![nome] ?? 0);
    $(`valor-${nome}`).textContent = `${estado.escolhida![nome] ?? 0}%`;
  }
  const cor = estado.escolhida!.corBorda ?? '#ffffff';
  $('cor-borda-mural').value = cor;
  for (const botao of document.querySelectorAll<HTMLElement>('[data-cor-borda]'))
    botao.setAttribute('aria-pressed', String(botao.dataset.corBorda === cor));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-espelha]'))
    botao.setAttribute('aria-pressed', String(!!estado.escolhida!.espelho));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-quadro]')) {
    botao.setAttribute('aria-pressed', String(Number(botao.dataset.quadro) === (estado.escolhida!.formato ?? 0)));
  }
}

export function mostrarTamanhoDaPeca() {
  const valor = estado.escolhida ? Math.round(estado.escolhida!.largura * 100) : '';
  $('tamanho-mural').value = String(valor || 50);
  $('numero-mural').value = String(valor);
}

export function mudarTamanho(porcento: number) {
  if (!estado.escolhida || !porcento) return;
  esquecerGrade();
  estado.escolhida!.largura = prenderNoMural(porcento, 10, 200) / 100;
  desenharPrevia();
}

// ---------- Enquadramento de uma foto ----------
function mostrarZoomDaPeca() {
  $('zoom-mural').min = String(Math.floor(zoomDaFotoInteira(estado.escolhida!) * 100));
  $('zoom-mural').value = String(Math.round((estado.escolhida!.zoom ?? 1) * 100));
  $('valor-zoom-mural').textContent = `${$('zoom-mural').value}%`;
}

export function ajustarZoom(zoom: number) {
  estado.escolhida!.zoom = prenderNoMural(zoom, zoomDaFotoInteira(estado.escolhida!), 4);
  mostrarZoomDaPeca();
  desenharPrevia();
}

// move a foto dentro do quadro, em pixels da prévia
export function moverFoto(dx: number, dy: number) {
  const c = caixa(estado.escolhida!, previa.width, previa.height);
  const dentro = fotoNoQuadro(estado.escolhida!, c.w, c.h);
  const sobraX = c.w - dentro.w,
    sobraY = c.h - dentro.h; // negativa quando a foto passa do quadro
  if (Math.abs(sobraX) > 0.5) estado.escolhida!.focoX = prenderNoMural((dentro.x + dx) / sobraX, 0, 1);
  if (Math.abs(sobraY) > 0.5) estado.escolhida!.focoY = prenderNoMural((dentro.y + dy) / sobraY, 0, 1);
  desenharPrevia();
}

// ferramenta aberta e, no celular, qual controle de cada uma aparece
export const controleDe: Record<Aba, string> = { recorte: 'quadro', girar: 'giro', forma: 'cantos', cor: 'brilho' };

export function mostrarFerramentas(aba = $('editor-mural').dataset.aba as Aba) {
  $('editor-mural').dataset.aba = aba;
  for (const botao of document.querySelectorAll<HTMLElement>('.abas-editor button'))
    botao.setAttribute('aria-pressed', String(botao.dataset.aba === aba));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-escolhe]')) {
    botao.hidden = botao.dataset.tool !== aba;
    botao.setAttribute('aria-pressed', String(botao.dataset.escolhe === controleDe[aba]));
  }
  for (const controle of document.querySelectorAll<HTMLElement>('.controle')) {
    controle.classList.toggle('ativo', controle.dataset.ctl === controleDe[aba]);
  }
}

// escolher uma cor sem ter borda liga uma fina, para a escolha aparecer
export function corDaBorda(cor: string) {
  estado.escolhida!.corBorda = cor;
  estado.escolhida!.borda ||= 20;
  mostrarAjustes();
  desenharPrevia();
}
