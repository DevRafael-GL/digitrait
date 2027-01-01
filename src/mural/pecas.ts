// Entrada, saída e ordem das fotos.
import type { Peca } from '../tipos.ts';
import { telaDeToque } from '../dom.ts';
import { esquecerGrade, montarGrade } from './grade.ts';
import { pecas, estado, proporcaoDoMural } from './estado.ts';
import { criarMiniatura } from './imagens.ts';
import { atualizarMural } from './vista.ts';
import { avisoDoMural } from './painel.ts';
import { zoomDaFotoInteira } from './geometria.ts';
import type { Arrumacao } from './tipos.ts';

const MAXIMO_DE_PECAS = 20;

const LADO_DA_PECA = telaDeToque ? 1200 : 2000; // fotos grandes são reduzidas ao entrar

// onde cada foto nova aparece, para não caírem todas uma em cima da outra
const LUGARES = [
  [0.3, 0.3],
  [0.7, 0.7],
  [0.7, 0.3],
  [0.3, 0.7],
  [0.5, 0.5],
];

export function criarPeca(imagem: ImageBitmap) {
  esquecerGrade();
  const primeira = !pecas.length;
  if (primeira) estado.proporcaoOriginal = imagem.width / imagem.height;
  const [x, y] = primeira ? [0.5, 0.5] : LUGARES[(pecas.length - 1) % LUGARES.length];
  estado.escolhida = { imagem, original: imagem, miniatura: criarMiniatura(imagem), x, y, largura: primeira ? 1 : 0.5 };
  // a primeira enche o mural sem passar da altura
  if (primeira) estado.escolhida!.largura = Math.min(1, imagem.width / imagem.height / proporcaoDoMural());
  pecas.push(estado.escolhida!);
}

export async function reduzida(origem: ImageBitmapSource) {
  const imagem = await createImageBitmap(origem);
  const escala = LADO_DA_PECA / Math.max(imagem.width, imagem.height);
  if (escala >= 1) return imagem;
  const menor = await createImageBitmap(imagem, {
    resizeWidth: Math.round(imagem.width * escala),
    resizeHeight: Math.round(imagem.height * escala),
    resizeQuality: 'high',
  });
  imagem.close();
  return menor;
}

export async function adicionarFotos(arquivos: Iterable<File>) {
  let falhas = 0;
  let sobraram = 0;
  for (const arquivo of arquivos) {
    // uma de cada vez, para manter a ordem escolhida
    if (pecas.length >= MAXIMO_DE_PECAS) {
      sobraram++;
      continue;
    }
    try {
      criarPeca(await reduzida(arquivo));
      atualizarMural();
    } catch {
      falhas++;
    }
  }
  avisoDoMural(
    [
      falhas && `${falhas} arquivo(s) não puderam ser abertos.`,
      sobraram && `O mural aceita até ${MAXIMO_DE_PECAS} fotos.`,
    ]
      .filter(Boolean)
      .join(' '),
  );
}

// a última removida fica guardada para o Desfazer
let removida: { peca: Peca; posicao: number; grade: Arrumacao | null } | null = null;

export function remover() {
  const posicao = pecas.indexOf(estado.escolhida!);
  if (posicao < 0) return;
  removida?.peca.imagem.close();
  removida?.peca.original.close(); // fechar duas vezes a mesma não faz mal
  const grade = estado.antesDaGrade;
  esquecerGrade();
  const [peca] = pecas.splice(posicao, 1);
  removida = { peca, posicao, grade };
  estado.antesDeEditar = null;
  estado.editando = false;
  estado.escolhida = pecas[Math.min(posicao, pecas.length - 1)] ?? null;
  avisoDoMural('Foto removida', 'Desfazer', desfazerRemocao);
  atualizarMural();
}

function desfazerRemocao() {
  if (!removida || pecas.length >= MAXIMO_DE_PECAS) return;
  const { peca, posicao, grade } = removida;
  removida = null;
  pecas.splice(posicao, 0, peca);
  estado.antesDaGrade ??= grade;
  estado.escolhida = peca;
  avisoDoMural('');
  atualizarMural();
}

// Põe a peça em outra posição da ordem. Com a grade ativa, as fotos trocam de quadro junto
// (a última é a do centro); fora dela, muda só quem fica por cima.
export function reordenar(peca: Peca, para: number) {
  const de = pecas.indexOf(peca);
  if (de < 0 || para < 0 || para >= pecas.length || de === para) return;
  pecas.splice(de, 1);
  pecas.splice(para, 0, peca);
  if (estado.antesDaGrade) montarGrade();
  atualizarMural();
}

export function alternarGrade() {
  if (estado.antesDaGrade) {
    // volta só o que a grade mudou: o que foi aproximado ou enquadrado depois continua
    for (const [peca, antes] of estado.antesDaGrade) {
      Object.assign(peca, antes);
      if (peca.zoom! < zoomDaFotoInteira(peca)) peca.zoom = zoomDaFotoInteira(peca);
    }
    estado.antesDaGrade = null;
  } else {
    estado.antesDaGrade = pecas.map((peca): Arrumacao[number] => [
      peca,
      { x: peca.x, y: peca.y, largura: peca.largura, corte: peca.corte },
    ]);
    montarGrade();
  }
  atualizarMural();
}
