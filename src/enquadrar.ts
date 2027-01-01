// Enquadramento: move e redimensiona a foto dentro do retrato. Os efeitos ficam parados
// no centro, então é assim que se coloca o rosto, por exemplo, dentro do círculo dos anéis.
// Com a seção aberta, arrastar e rolar sobre o retrato ajustam a foto em vez da câmera.
import type { Ponto } from './tipos.ts';
import { $ } from './dom.ts';
import { foto, exportando, gravando, atualizarCores, avisarUso, alvo, visaoGeral, aviso, palco, tela } from './app.ts';
import { enquadramento } from './foto.ts';

const CONTROLES_DO_QUADRO = ['quadro-zoom', 'quadro-x', 'quadro-y'];
let arrasteDaFoto: Ponto | null = null; // último ponto do cursor enquanto a foto é arrastada
let pedidoDeQuadro = false;

const enquadrando = () => $<HTMLDetailsElement>('enquadrar').open && !!foto && !exportando && !gravando;

// Guarda o enquadramento, mostra nos controles e redesenha uma vez por quadro de tela
function enquadrarEm({
  zoom = enquadramento.zoom,
  x = enquadramento.x,
  y = enquadramento.y,
}: Partial<typeof enquadramento>) {
  const prender = (valor: number, minimo: number, maximo: number) => Math.min(Math.max(valor, minimo), maximo);
  Object.assign(enquadramento, { zoom: prender(zoom, 0.5, 3), x: prender(x, -1, 1), y: prender(y, -1, 1) });
  $('quadro-zoom').value = String(Math.round(enquadramento.zoom * 100));
  $('quadro-x').value = String(Math.round(enquadramento.x * 100));
  $('quadro-y').value = String(Math.round(enquadramento.y * 100));
  $('valor-quadro-zoom').textContent = `${$('quadro-zoom').value}%`;
  if (!foto || pedidoDeQuadro) return;
  pedidoDeQuadro = true;
  requestAnimationFrame(() => {
    pedidoDeQuadro = false;
    if (!exportando && !gravando) atualizarCores();
  });
}

export const zerarEnquadramento = () => {
  Object.assign(enquadramento, { zoom: 1, x: 0, y: 0 });
  enquadrarEm({});
};

// Estes eventos são ouvidos no palco, antes de chegarem ao retrato: assim o zoom e o
// arraste da câmera (em app.ts) nem ficam sabendo enquanto se enquadra
const interceptar = <K extends keyof HTMLElementEventMap>(tipo: K, tratar: (evento: HTMLElementEventMap[K]) => void) =>
  palco.addEventListener(
    tipo,
    evento => {
      if (evento.target !== tela || !enquadrando()) return;
      evento.stopPropagation();
      tratar(evento);
    },
    { capture: true, passive: false },
  );

// Liga os controles; chamado por principal.ts
export function iniciar() {
  for (const id of CONTROLES_DO_QUADRO) {
    $(id).addEventListener('input', () =>
      enquadrarEm({
        zoom: Number($('quadro-zoom').value) / 100,
        x: Number($('quadro-x').value) / 100,
        y: Number($('quadro-y').value) / 100,
      }),
    );
  }
  $('centralizar').addEventListener('click', () => enquadrarEm({ zoom: 1, x: 0, y: 0 }));

  $('enquadrar').addEventListener('toggle', () => {
    if (!foto) return;
    if (!$<HTMLDetailsElement>('enquadrar').open) return avisarUso();
    Object.assign(alvo, visaoGeral()); // enquadrar se faz vendo o retrato inteiro
    aviso('Arraste o retrato para mover a foto e role para mudar o tamanho.');
  });

  interceptar('wheel', e => {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    enquadrarEm({ zoom: enquadramento.zoom * Math.exp(-delta * 0.001) });
  });
  interceptar('pointerdown', e => {
    if (e.button !== 0) return;
    arrasteDaFoto = { x: e.clientX, y: e.clientY };
    tela.setPointerCapture(e.pointerId);
  });
  interceptar('pointermove', e => {
    if (!arrasteDaFoto) return;
    const r = tela.getBoundingClientRect();
    enquadrarEm({
      x: enquadramento.x + (e.clientX - arrasteDaFoto.x) / r.width,
      y: enquadramento.y + (e.clientY - arrasteDaFoto.y) / r.height,
    });
    arrasteDaFoto = { x: e.clientX, y: e.clientY };
  });
  for (const fim of ['pointerup', 'pointercancel'] as const)
    interceptar(fim, () => {
      arrasteDaFoto = null;
    });
  interceptar('click', () => {}); // o clique não aproxima a câmera
}
