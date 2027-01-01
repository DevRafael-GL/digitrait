// Enquadramento: move e redimensiona a foto dentro do retrato. Os efeitos ficam parados
// no centro, então é assim que se coloca o rosto, por exemplo, dentro do círculo dos anéis.
// Com a seção aberta, arrastar e rolar sobre o retrato ajustam a foto em vez da câmera.
import type { Point } from '../core/types.ts';
import { $ } from '../core/dom.ts';
import { updateColors } from './compositionView.ts';
import { overview } from '../portrait/camera.ts';
import { stage, canvas } from '../portrait/stage.ts';
import { framing } from '../portrait/photo.ts';
import { session } from '../core/state.ts';
import { showFraming } from './framingControls.ts';
import { showUsageHint, showNotice } from '../core/notice.ts';

const FRAMING_CONTROLS = ['framing-zoom', 'framing-x', 'framing-y'];
let photoDrag: Point | null = null; // último ponto do cursor enquanto a foto é arrastada
let isFramePending = false;

const isFraming = () =>
  $<HTMLDetailsElement>('framing').open && !!session.photo && !session.isExporting && !session.isRecording;

// Guarda o enquadramento, mostra nos controles e redesenha uma vez por quadro de tela
function applyFraming({ zoom = framing.zoom, x = framing.x, y = framing.y }: Partial<typeof framing>) {
  const clamp = (value: number, minimum: number, maximum: number) => Math.min(Math.max(value, minimum), maximum);
  Object.assign(framing, { zoom: clamp(zoom, 0.5, 3), x: clamp(x, -1, 1), y: clamp(y, -1, 1) });
  showFraming();
  if (!session.photo || isFramePending) return;
  isFramePending = true;
  requestAnimationFrame(() => {
    isFramePending = false;
    if (!session.isExporting && !session.isRecording) updateColors();
  });
}

// Estes eventos são ouvidos no palco, antes de chegarem ao retrato: assim o zoom e o
// arraste da câmera (cameraGestures.ts) nem ficam sabendo enquanto se enquadra
const intercept = <K extends keyof HTMLElementEventMap>(type: K, handle: (event: HTMLElementEventMap[K]) => void) =>
  stage.addEventListener(
    type,
    event => {
      if (event.target !== canvas || !isFraming()) return;
      event.stopPropagation();
      handle(event);
    },
    { capture: true, passive: false },
  );

// Liga os controles; chamado por main.ts
export function init() {
  for (const id of FRAMING_CONTROLS) {
    $(id).addEventListener('input', () =>
      applyFraming({
        zoom: Number($('framing-zoom').value) / 100,
        x: Number($('framing-x').value) / 100,
        y: Number($('framing-y').value) / 100,
      }),
    );
  }
  $('center-photo').addEventListener('click', () => applyFraming({ zoom: 1, x: 0, y: 0 }));

  $('framing').addEventListener('toggle', () => {
    if (!session.photo) return;
    if (!$<HTMLDetailsElement>('framing').open) return showUsageHint();
    Object.assign(session.targetView, overview()); // enquadrar se faz vendo o retrato inteiro
    showNotice('Arraste o retrato para mover a foto e role para mudar o tamanho.');
  });

  intercept('wheel', e => {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    applyFraming({ zoom: framing.zoom * Math.exp(-delta * 0.001) });
  });
  intercept('pointerdown', e => {
    if (e.button !== 0) return;
    photoDrag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  intercept('pointermove', e => {
    if (!photoDrag) return;
    const r = canvas.getBoundingClientRect();
    applyFraming({
      x: framing.x + (e.clientX - photoDrag.x) / r.width,
      y: framing.y + (e.clientY - photoDrag.y) / r.height,
    });
    photoDrag = { x: e.clientX, y: e.clientY };
  });
  for (const end of ['pointerup', 'pointercancel'] as const)
    intercept(end, () => {
      photoDrag = null;
    });
  intercept('click', () => {}); // o clique não aproxima a câmera
}
