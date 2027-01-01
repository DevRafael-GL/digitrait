// Organizar em grade e o ímã que alinha as fotos.
import { $ } from '../dom.ts';
import { estado, pecas, proporcaoDoMural } from './estado.ts';
import { proporcaoDaPeca, caixa, prenderNoMural } from './geometria.ts';
import { escalaDaPrevia } from './desenho.ts';
import type { Eixo, Guia } from './tipos.ts';

const IMA = 8; // a quantos pixels da tela uma borda "gruda" numa linha

// depois de um ajuste à mão, não há mais uma grade para desfazer
export function esquecerGrade() {
  if (!estado.antesDaGrade) return;
  estado.antesDaGrade = null;
  $('grade-mural').textContent = 'Organizar em grade';
}

// ---------- Grade ----------
// Células do mesmo tamanho; cada foto é recortada para encher a sua.
// Com número ímpar a partir de 5, a foto de cima fica no centro, sobre as outras.
export function montarGrade() {
  const comDestaque = pecas.length >= 5 && pecas.length % 2 === 1;
  const celulas = pecas.length - (comDestaque ? 1 : 0);
  let colunas = Math.ceil(Math.sqrt(celulas));
  if (celulas === 3 || celulas === 8) colunas = celulas === 3 ? 3 : 4;
  let linhas = Math.ceil(celulas / colunas);
  if (proporcaoDoMural() < 1 && colunas * linhas === celulas) [colunas, linhas] = [linhas, colunas]; // em pé, empilha
  pecas.slice(0, celulas).forEach((peca, i) => {
    const linha = Math.floor(i / colunas);
    const nestaLinha = Math.min(colunas, celulas - linha * colunas); // a última, incompleta, fica centrada
    peca.largura = 1 / colunas;
    peca.corte = (proporcaoDoMural() * linhas) / colunas;
    peca.x = ((i % colunas) + 0.5 + (colunas - nestaLinha) / 2) / colunas;
    peca.y = (linha + 0.5) / linhas;
  });
  if (comDestaque) {
    const peca = pecas.at(-1)!;
    peca.corte = peca.formato;
    Object.assign(peca, {
      x: 0.5,
      y: 0.5,
      largura: Math.min(0.38, (0.45 * proporcaoDaPeca(peca)) / proporcaoDoMural()),
    });
  }
}

// ---------- Ímã ----------
// Linhas em que vale a pena alinhar: bordas e meio do mural e das outras fotos
function linhasDeApoio(eixo: Eixo, l: number, a: number) {
  const tamanho = eixo === 'x' ? l : a;
  const linhas = [0, tamanho / 2, tamanho];
  for (const peca of pecas) {
    if (peca === estado.escolhida) continue;
    const c = caixa(peca, l, a);
    const [inicio, lado] = eixo === 'x' ? [c.x, c.w] : [c.y, c.h];
    linhas.push(inicio, inicio + lado / 2, inicio + lado);
  }
  return linhas;
}

// Ao mover: se uma borda ou o meio da foto passa perto de uma linha, encaixa nela
export function grudarPosicao(l: number, a: number) {
  const limite = IMA * escalaDaPrevia();
  for (const eixo of ['x', 'y'] as const) {
    const c = caixa(estado.escolhida!, l, a);
    const [inicio, lado, tamanho] = eixo === 'x' ? [c.x, c.w, l] : [c.y, c.h, a];
    let melhor: { falta: number; em: number } | null = null;
    for (const em of linhasDeApoio(eixo, l, a)) {
      for (const borda of [inicio + lado / 2, inicio, inicio + lado]) {
        // o meio tem preferência
        const falta = em - borda;
        if (Math.abs(falta) < limite && (!melhor || Math.abs(falta) < Math.abs(melhor.falta) - 0.5))
          melhor = { falta, em };
      }
    }
    if (!melhor) continue;
    estado.escolhida![eixo] = prenderNoMural(estado.escolhida![eixo] + melhor.falta / tamanho, 0, 1);
    estado.guias.push({ eixo, em: melhor.em });
  }
}

// Ao redimensionar: encaixa na largura de outra foto ou numa linha de apoio
export function grudarTamanho(l: number, a: number) {
  const limite = IMA * 2 * escalaDaPrevia();
  const largura = estado.escolhida!.largura * l;
  const proporcao = proporcaoDaPeca(estado.escolhida!);
  const opcoes: { w: number; guia?: Guia }[] = pecas
    .filter(peca => peca !== estado.escolhida)
    .map(peca => ({ w: peca.largura * l }));
  for (const em of linhasDeApoio('x', l, a))
    opcoes.push({ w: (em - estado.escolhida!.x * l) * 2, guia: { eixo: 'x', em } });
  for (const em of linhasDeApoio('y', l, a))
    opcoes.push({ w: (em - estado.escolhida!.y * a) * 2 * proporcao, guia: { eixo: 'y', em } });
  const perto = opcoes
    .filter(o => o.w > 0 && Math.abs(o.w - largura) < limite)
    .sort((um, outro) => Math.abs(um.w - largura) - Math.abs(outro.w - largura))[0];
  if (!perto) return;
  estado.escolhida!.largura = prenderNoMural(perto.w / l, 0.1, 2);
  if (perto.guia) estado.guias.push(perto.guia);
}
