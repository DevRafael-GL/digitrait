// Os controles do painel de edição: mostram a foto escolhida e aplicam os ajustes.
import { $ } from '../core/dom.ts';
import { state, pieces, preview } from './state.ts';
import { drawPreview } from './drawing.ts';
import { paintThumbnail, COLOR_ADJUSTMENTS } from './images.ts';
import { forgetGrid } from './grid.ts';
import { clampToRange, fullPhotoZoom, box, photoInFrame } from './geometry.ts';
import type { ColorAdjustment, EditorTab } from './types.ts';

export const showMuralNotice = (text: string, action?: string, onAction?: () => void) => {
  $('mural-notice').textContent = text;
  if (!action) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button';
  button.textContent = action;
  button.addEventListener('click', onAction!);
  $('mural-notice').append(button);
};

// arrastando um ajuste, no máximo um cálculo por quadro da tela
let pendingColorFrame = 0;

export function setColorAdjustment(name: ColorAdjustment, value: number) {
  if (value) state.selected![name] = value;
  else delete state.selected![name];
  showColorValues();
  const piece = state.selected!;
  pendingColorFrame ||= requestAnimationFrame(() => {
    pendingColorFrame = 0;
    drawPreview();
    if (pieces.includes(piece)) paintThumbnail(piece);
  });
}

function showColorValues() {
  for (const name of COLOR_ADJUSTMENTS) {
    const value = state.selected![name] ?? 0;
    $(`mural-${name}`).value = String(value);
    $(`mural-${name}-value`).textContent = value > 0 ? `+${value}` : String(value);
  }
}

// os controles do painel mostram os valores da peça escolhida
export function showAdjustments() {
  showPieceSize();
  showPieceZoom();
  showColorValues();
  $('mural-straighten').value = String(state.selected!.straighten ?? 0);
  $('mural-straighten-value').textContent = `${state.selected!.straighten ?? 0}°`;
  $('mural-corners').value = String(state.selected!.corners ?? 0);
  $('mural-corners-value').textContent = `${state.selected!.corners ?? 0}%`;
  for (const name of ['border', 'feather'] as const) {
    $(`mural-${name}`).value = String(state.selected![name] ?? 0);
    $(`mural-${name}-value`).textContent = `${state.selected![name] ?? 0}%`;
  }
  const color = state.selected!.borderColor ?? '#ffffff';
  $('mural-border-color').value = color;
  for (const button of document.querySelectorAll<HTMLElement>('[data-border-color]'))
    button.setAttribute('aria-pressed', String(button.dataset.borderColor === color));
  for (const button of document.querySelectorAll<HTMLElement>('[data-mirror]'))
    button.setAttribute('aria-pressed', String(!!state.selected!.isMirrored));
  for (const button of document.querySelectorAll<HTMLElement>('[data-ratio]')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.ratio) === (state.selected!.aspect ?? 0)));
  }
}

export function showPieceSize() {
  const value = state.selected ? Math.round(state.selected!.width * 100) : '';
  $('mural-size').value = String(value || 50);
  $('mural-size-number').value = String(value);
}

export function setPieceSize(percent: number) {
  if (!state.selected || !percent) return;
  forgetGrid();
  state.selected!.width = clampToRange(percent, 10, 200) / 100;
  drawPreview();
}

// ---------- Enquadramento de uma foto ----------
function showPieceZoom() {
  $('mural-zoom').min = String(Math.floor(fullPhotoZoom(state.selected!) * 100));
  $('mural-zoom').value = String(Math.round((state.selected!.zoom ?? 1) * 100));
  $('mural-zoom-value').textContent = `${$('mural-zoom').value}%`;
}

export function setPieceZoom(zoom: number) {
  state.selected!.zoom = clampToRange(zoom, fullPhotoZoom(state.selected!), 4);
  showPieceZoom();
  drawPreview();
}

// move a foto dentro do quadro, em pixels da prévia
export function panPhoto(dx: number, dy: number) {
  const c = box(state.selected!, preview.width, preview.height);
  const inside = photoInFrame(state.selected!, c.w, c.h);
  const leftoverX = c.w - inside.w,
    leftoverY = c.h - inside.h; // negativa quando a foto passa do quadro
  if (Math.abs(leftoverX) > 0.5) state.selected!.focusX = clampToRange((inside.x + dx) / leftoverX, 0, 1);
  if (Math.abs(leftoverY) > 0.5) state.selected!.focusY = clampToRange((inside.y + dy) / leftoverY, 0, 1);
  drawPreview();
}

// ferramenta aberta e, no celular, qual controle de cada uma aparece
export const activeControl: Record<EditorTab, string> = {
  crop: 'crop',
  rotate: 'rotation',
  outline: 'corners',
  color: 'brightness',
};

export function showTools(tab = $('mural-editor').dataset.tab as EditorTab) {
  $('mural-editor').dataset.tab = tab;
  for (const button of document.querySelectorAll<HTMLElement>('.editor-tabs button'))
    button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
  for (const button of document.querySelectorAll<HTMLElement>('[data-chooses]')) {
    button.hidden = button.dataset.tool !== tab;
    button.setAttribute('aria-pressed', String(button.dataset.chooses === activeControl[tab]));
  }
  for (const control of document.querySelectorAll<HTMLElement>('.control')) {
    control.classList.toggle('active', control.dataset.control === activeControl[tab]);
  }
}

// escolher uma cor sem ter borda liga uma fina, para a escolha aparecer
export function setBorderColor(color: string) {
  state.selected!.borderColor = color;
  state.selected!.border ||= 20;
  showAdjustments();
  drawPreview();
}
