// Mural: várias fotos arrastadas, redimensionadas e sobrepostas. No fim viram uma imagem só,
// que segue o mesmo caminho de uma foto comum: o resto do programa nem fica sabendo.
// Os outros arquivos desta pasta cuidam de cada parte; aqui ficam a entrada e os controles.
import type { Peca } from '../tipos.ts';
import { telaDeToque, $ } from '../dom.ts';
import { usarFoto } from '../app.ts';
import { esquecerGrade, grudarPosicao, grudarTamanho, montarGrade } from './grade.ts';
import { estado, previa, janelaMural, medidas, pecas, selecionar } from './estado.ts';
import { prenderNoMural, caixa, zoomDaFotoInteira } from './geometria.ts';
import {
  avisoDoMural,
  moverFoto,
  mostrarTamanhoDaPeca,
  ajustarZoom,
  mostrarFerramentas,
  controleDe,
  mostrarAjustes,
  mudarCor,
  corDaBorda,
  mudarTamanho,
} from './painel.ts';
import { criarPeca, reduzida, reordenar, remover, alternarGrade, adicionarFotos } from './pecas.ts';
import { atualizarMural } from './vista.ts';
import { pintarMural, escalaDaPrevia, desenharPrevia } from './desenho.ts';
import { abrirEditor, fecharEditor, restaurar, cancelarEdicao, girar, mudarQuadro } from './editor.ts';
import { CORES } from './imagens.ts';
import type { Gesto, Aba } from './tipos.ts';
import { foto } from '../estado.ts';

const LADO_DO_MURAL = telaDeToque ? 1080 : 1920; // maior lado da imagem gerada

// ---------- Arrastar miniaturas ----------
const listaDoMural = $('lista-mural');

let miniatura: { peca: Peca; x: number; y: number; arrastando: boolean } | null = null; // a que está sendo segurada

let fotoVista: ImageBitmap | null = null; // a última foto que o mural já conhece

// ---------- Ponteiro (mouse e toque) ----------
let gesto: Gesto | null = null; // o que está sendo feito com o ponteiro

function moverPara(x: number, y: number) {
  esquecerGrade();
  estado.escolhida!.x = prenderNoMural(x, 0, 1); // o centro fica dentro: a foto nunca some do mural
  estado.escolhida!.y = prenderNoMural(y, 0, 1);
}

function ponto(evento: MouseEvent) {
  const r = previa.getBoundingClientRect();
  return {
    x: ((evento.clientX - r.left) / r.width) * previa.width,
    y: ((evento.clientY - r.top) / r.height) * previa.height,
  };
}

// um clique que treme não é um arraste: só vale depois de alguns pixels (o dedo treme mais que o mouse)
const folgaDoArraste = ({ clientX, clientY, pointerType }: PointerEvent) => ({
  x: clientX,
  y: clientY,
  raio: pointerType === 'touch' ? 10 : 4,
});

// ---------- Botões ----------
async function abrirMural() {
  if (janelaMural.open) return;
  janelaMural.showModal();
  avisoDoMural('');
  // a foto aberta no retrato entra no mural (a não ser que ela já seja o próprio mural)
  if (foto && foto !== fotoVista) {
    fotoVista = foto;
    criarPeca(await reduzida(foto));
  }
  atualizarMural();
}

async function gerarMural() {
  const final = document.createElement('canvas');
  [final.width, final.height] = medidas(LADO_DO_MURAL);
  pintarMural(final.getContext('2d')!, final.width, final.height, true);
  const imagem = await createImageBitmap(final);
  fotoVista = imagem;
  janelaMural.close();
  usarFoto(imagem);
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  listaDoMural.addEventListener('pointerdown', evento => {
    const botao = (evento.target as Element).closest('button');
    if (!botao || evento.button !== 0) return;
    const peca = pecas[[...listaDoMural.children].indexOf(botao)];
    miniatura = { peca, x: evento.clientX, y: evento.clientY, arrastando: false };
  });

  listaDoMural.addEventListener('pointermove', evento => {
    if (!miniatura) return;
    if (!miniatura.arrastando) {
      // um pequeno tremor ainda é um clique
      if (Math.hypot(evento.clientX - miniatura.x, evento.clientY - miniatura.y) < 6) return;
      miniatura.arrastando = true;
      // a lista segura o ponteiro, porque os botões são recriados a cada troca
      listaDoMural.setPointerCapture(evento.pointerId);
      selecionar(miniatura.peca);
      atualizarMural();
    }
    const sob = document.elementFromPoint(evento.clientX, evento.clientY)?.closest('#lista-mural button');
    if (sob) reordenar(miniatura.peca, [...listaDoMural.children].indexOf(sob));
  });

  for (const fim of ['pointerup', 'pointercancel'])
    addEventListener(fim, () => {
      miniatura = null;
    });

  listaDoMural.addEventListener('keydown', evento => {
    const passo = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[evento.key];
    const de = [...listaDoMural.children].indexOf(evento.target as Element);
    if (!passo || de < 0) return;
    evento.preventDefault();
    selecionar(pecas[de]);
    reordenar(pecas[de], de + passo);
    (listaDoMural.children[pecas.indexOf(estado.escolhida!)] as HTMLElement).focus();
  });

  previa.addEventListener('pointerdown', evento => {
    if (evento.button !== 0) return;
    const p = ponto(evento);
    const { width: l, height: a } = previa;
    previa.setPointerCapture(evento.pointerId);
    if (estado.escolhida && !estado.editando) {
      const c = caixa(estado.escolhida!, l, a);
      if (Math.hypot(p.x - c.x - c.w, p.y - c.y - c.h) < 22 * escalaDaPrevia()) {
        // o centro fica parado; a distância até ele diz quanto aumentar
        gesto = {
          tipo: 'tamanho',
          distancia: Math.hypot(c.w, c.h) / 2,
          largura: estado.escolhida!.largura,
          folga: folgaDoArraste(evento),
        };
        return;
      }
    }
    selecionar(
      pecas.findLast(peca => {
        // a de cima primeiro
        const c = caixa(peca, l, a);
        return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h;
      }) ?? null,
    );
    if (!estado.escolhida) gesto = null;
    else if (estado.editando) gesto = { tipo: 'foto', x: p.x, y: p.y };
    else gesto = { tipo: 'mover', dx: estado.escolhida!.x - p.x / l, dy: estado.escolhida!.y - p.y / a };
    if (gesto) gesto.folga = folgaDoArraste(evento);
    atualizarMural();
  });

  previa.addEventListener('pointermove', evento => {
    if (!gesto) return;
    const p = ponto(evento);
    const { width: l, height: a } = previa;
    if (gesto.tipo === 'foto') {
      moverFoto(p.x - gesto.x, p.y - gesto.y);
      Object.assign(gesto, { x: p.x, y: p.y });
      return;
    }
    if (gesto.folga) {
      if (Math.hypot(evento.clientX - gesto.folga.x, evento.clientY - gesto.folga.y) < gesto.folga.raio) return;
      delete gesto.folga; // passou da folga: daqui em diante acompanha tudo
    }
    estado.guias = [];
    const solto = evento.altKey; // com Alt, sem ímã: ajuste fino
    if (gesto.tipo === 'mover') {
      moverPara(p.x / l + gesto.dx, p.y / a + gesto.dy);
      if (!solto) grudarPosicao(l, a);
    } else {
      esquecerGrade();
      const distancia = Math.hypot(p.x - estado.escolhida!.x * l, p.y - estado.escolhida!.y * a);
      estado.escolhida!.largura = prenderNoMural((gesto.largura * distancia) / gesto.distancia, 0.1, 2);
      if (!solto) grudarTamanho(l, a);
      mostrarTamanhoDaPeca();
    }
    desenharPrevia();
  });

  for (const fim of ['pointerup', 'pointercancel'])
    previa.addEventListener(fim, () => {
      gesto = null;
      estado.guias = [];
      desenharPrevia();
    });

  previa.addEventListener('keydown', evento => {
    if (!estado.escolhida) return;
    const seta = (
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>
    )[evento.key];
    if (evento.key === 'Delete') return remover();
    if (!seta) return;
    evento.preventDefault();
    if (estado.editando) return moverFoto(seta[0] * 8, seta[1] * 8);
    moverPara(estado.escolhida!.x + seta[0] * 0.01, estado.escolhida!.y + seta[1] * 0.01);
    desenharPrevia();
  });

  $('abrir-mural').addEventListener('click', abrirMural);
  $('fechar-mural').addEventListener('click', () => janelaMural.close()); // a montagem fica guardada
  $('gerar-mural').addEventListener('click', gerarMural);
  $<HTMLSelectElement>('formato-mural').addEventListener('change', () => {
    if (estado.antesDaGrade) montarGrade(); // as células mudam junto com o formato
    desenharPrevia();
  });
  $('grade-mural').addEventListener('click', alternarGrade);
  $('zoom-mural').addEventListener('input', () => ajustarZoom(Number($('zoom-mural').value) / 100));
  $('foto-inteira').addEventListener('click', () => ajustarZoom(zoomDaFotoInteira(estado.escolhida!)));
  $('editar-peca').addEventListener('click', abrirEditor);
  previa.addEventListener('dblclick', () => {
    if (!estado.editando) abrirEditor();
  });
  // enquanto se arrasta, o botão sai da frente
  previa.addEventListener('pointerdown', () => $('editar-peca').classList.add('arrastando'));
  for (const fim of ['pointerup', 'pointercancel'])
    addEventListener(fim, () => $('editar-peca').classList.remove('arrastando'));
  $('concluir-editor').addEventListener('click', fecharEditor);
  $('restaurar-peca').addEventListener('click', restaurar);
  $('cancelar-editor').addEventListener('click', cancelarEdicao);
  for (const botao of document.querySelectorAll<HTMLElement>('[data-giro]'))
    botao.addEventListener('click', () => girar(Number(botao.dataset.giro)));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-espelha]'))
    botao.addEventListener('click', () => girar(0, true));
  for (const botao of document.querySelectorAll<HTMLElement>('.abas-editor button')) {
    botao.addEventListener('click', () => mostrarFerramentas(botao.dataset.aba as Aba));
  }
  for (const botao of document.querySelectorAll<HTMLElement>('[data-escolhe]')) {
    botao.addEventListener('click', () => {
      controleDe[botao.dataset.tool as Aba] = botao.dataset.escolhe!;
      mostrarFerramentas();
    });
  }
  for (const botao of document.querySelectorAll<HTMLElement>('[data-quadro]')) {
    botao.addEventListener('click', () => mudarQuadro(Number(botao.dataset.quadro)));
  }
  for (const [id, nome] of [
    ['endireitar-mural', 'endireitar'],
    ['cantos-mural', 'cantos'],
    ['borda-mural', 'borda'],
    ['esfumado-mural', 'esfumado'],
  ] as const) {
    $(id).addEventListener('input', () => {
      estado.escolhida![nome] = Number($(id).value);
      mostrarAjustes();
      desenharPrevia();
    });
  }
  for (const nome of CORES)
    $(`${nome}-mural`).addEventListener('input', evento =>
      mudarCor(nome, Number((evento.target as HTMLInputElement).value)),
    );
  for (const botao of document.querySelectorAll<HTMLElement>('[data-cor-borda]'))
    botao.addEventListener('click', () => corDaBorda(botao.dataset.corBorda!));
  $('cor-borda-mural').addEventListener('input', evento => corDaBorda((evento.target as HTMLInputElement).value));
  // Esc fecha primeiro o painel, depois o mural
  janelaMural.addEventListener('cancel', evento => {
    if (!estado.editando) return;
    evento.preventDefault();
    fecharEditor();
  });
  previa.addEventListener(
    'wheel',
    evento => {
      if (!estado.editando) return;
      evento.preventDefault();
      ajustarZoom((estado.escolhida!.zoom ?? 1) * Math.exp(-evento.deltaY * 0.001));
    },
    { passive: false },
  );
  $('remover-peca').addEventListener('click', remover);
  $('tamanho-mural').addEventListener('input', () => {
    mudarTamanho(Number($('tamanho-mural').value));
    $('numero-mural').value = $('tamanho-mural').value;
  });
  // digitando, só vale um número já completo; ao sair do campo ele é ajustado aos limites
  $('numero-mural').addEventListener('input', () => {
    const valor = Number($('numero-mural').value);
    if (valor < 10 || valor > 200) return;
    mudarTamanho(valor);
    $('tamanho-mural').value = String(valor);
  });
  $('numero-mural').addEventListener('change', () => {
    mudarTamanho(Number($('numero-mural').value));
    mostrarTamanhoDaPeca();
  });
  $('arquivos-mural').addEventListener('change', evento => {
    adicionarFotos([...(evento.target as HTMLInputElement).files!]);
    (evento.target as HTMLInputElement).value = ''; // permite escolher a mesma foto de novo
  });

  // com o mural aberto, o que for solto entra nele, e não no retrato (app.ts)
  janelaMural.addEventListener('dragover', evento => {
    evento.preventDefault();
    evento.stopPropagation();
  });
  janelaMural.addEventListener('drop', evento => {
    evento.preventDefault();
    evento.stopPropagation();
    adicionarFotos([...evento.dataTransfer!.files]);
  });
}
