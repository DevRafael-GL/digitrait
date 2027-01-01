// A câmera: que parte do retrato a tela mostra, e onde o cursor está nele.
import { MOVEMENTS } from '../core/animations.ts';
import { $ } from '../core/dom.ts';
import { session } from '../core/state.ts';
import type { ClientPoint, View } from '../core/types.ts';
import { hasAudio } from '../audio/soundReaction.ts';
import { CELL } from './particles.ts';
import { WAVE_MARGIN } from './renderer.ts';
import { canvas } from './stage.ts';

export const MAX_ZOOM = 24; // com o Detalhe no máximo, é preciso aproximar bastante para ler

export const overview = () => ({ x: session.portrait!.width / 2, y: session.portrait!.height / 2, zoom: 1 });

// Mantém a vista dentro do retrato; sem zoom, ela fica centralizada
export function clampView(view: View) {
  const clamp = (value: number, total: number) => {
    const middle = total / view.zoom / 2;
    return Math.min(Math.max(value, middle), total - middle);
  };
  view.x = clamp(view.x, session.portrait!.width);
  view.y = clamp(view.y, session.portrait!.height);
  return view;
}

// com música, o retrato fica um pouco menor para as bordas não serem cortadas na batida
export const needsSoundMargin = () => hasAudio() && !session.isExporting;

// Converte um ponto da janela em um ponto do retrato, considerando a câmera
export function toPortraitPoint({ clientX, clientY }: ClientPoint, view: View) {
  const r = canvas.getBoundingClientRect();
  const zoom =
    view.zoom *
    (MOVEMENTS[$<HTMLSelectElement>('movement').selectedIndex].shrinks || needsSoundMargin() ? WAVE_MARGIN : 1);
  return {
    x: view.x + (((clientX - r.left) / r.width - 0.5) * session.portrait!.width) / zoom,
    y: view.y + (((clientY - r.top) / r.height - 0.5) * session.portrait!.height) / zoom,
  };
}

// Aproxima o cursor suave do cursor real; devolve true enquanto houver mudança
export function moveMouse() {
  const targetStrength = session.pointer ? 1 : 0;
  const before = { ...session.mouse };
  if (session.pointer) {
    const destination = toPortraitPoint(session.pointer, session.camera);
    const step = session.mouse.strength < 0.01 ? 1 : 0.2; // ao entrar, começa já no lugar
    session.mouse.x += (destination.x - session.mouse.x) * step;
    session.mouse.y += (destination.y - session.mouse.y) * step;
  }
  session.mouse.strength += (targetStrength - session.mouse.strength) * 0.08;
  if (Math.abs(targetStrength - session.mouse.strength) < 0.001) session.mouse.strength = targetStrength;
  return (
    Math.abs(session.mouse.x - before.x) + Math.abs(session.mouse.y - before.y) > 0.01 ||
    session.mouse.strength !== before.strength
  );
}

// Onde a câmera fica para mostrar a mensagem
export function messageView() {
  const { x, y, width, height } = session.messageBlock!;
  const zoom = Math.min(
    session.portrait!.width / CELL / (width * 1.3),
    session.portrait!.height / CELL / (height * 1.5),
  );
  return clampView({
    x: (x + width / 2) * CELL,
    y: (y + height / 2) * CELL,
    zoom: Math.min(Math.max(zoom, 1), MAX_ZOOM),
  });
}
