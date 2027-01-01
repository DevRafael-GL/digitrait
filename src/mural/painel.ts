// Os controles do painel de edição: mostram a foto escolhida e aplicam os ajustes.
import { $ } from '../dom.ts';
import { state, pieces, preview } from './estado.ts';
import { drawPreview } from './desenho.ts';
import { paintThumbnail, COLOR_ADJUSTMENTS } from './imagens.ts';
import { forgetGrid } from './grade.ts';
import { clampToRange, fullPhotoZoom, box, photoInFrame } from './geometria.ts';
import type { ColorAdjustment, EditorTab } from './tipos.ts';

export const showMuralNotice = (text: string, action?: string, onAction?: () => void) => {
  $('aviso-mural').textContent = text;
  if (!action) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'botao';
  button.textContent = action;
  button.addEventListener('click', onAction!);
  $('aviso-mural').append(button);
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
    $(`${name}-mural`).value = String(value);
    $(`valor-${name}-mural`).textContent = value > 0 ? `+${value}` : String(value);
  }
}

// os controles do painel mostram os valores da peça escolhida
export function showAdjustments() {
  showPieceSize();
  showPieceZoom();
  showColorValues();
  $('endireitar-mural').value = String(state.selected!.endireitar ?? 0);
  $('valor-endireitar').textContent = `${state.selected!.endireitar ?? 0}°`;
  $('cantos-mural').value = String(state.selected!.cantos ?? 0);
  $('valor-cantos').textContent = `${state.selected!.cantos ?? 0}%`;
  for (const name of ['borda', 'esfumado'] as const) {
    $(`${name}-mural`).value = String(state.selected![name] ?? 0);
    $(`valor-${name}`).textContent = `${state.selected![name] ?? 0}%`;
  }
  const color = state.selected!.borderColor ?? '#ffffff';
  $('cor-borda-mural').value = color;
  for (const button of document.querySelectorAll<HTMLElement>('[data-cor-borda]'))
    button.setAttribute('aria-pressed', String(button.dataset.corBorda === color));
  for (const button of document.querySelectorAll<HTMLElement>('[data-espelha]'))
    button.setAttribute('aria-pressed', String(!!state.selected!.isMirrored));
  for (const button of document.querySelectorAll<HTMLElement>('[data-quadro]')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.quadro) === (state.selected!.aspect ?? 0)));
  }
}

export function showPieceSize() {
  const value = state.selected ? Math.round(state.selected!.width * 100) : '';
  $('tamanho-mural').value = String(value || 50);
  $('numero-mural').value = String(value);
}

export function setPieceSize(percent: number) {
  if (!state.selected || !percent) return;
  forgetGrid();
  state.selected!.width = clampToRange(percent, 10, 200) / 100;
  drawPreview();
}

// ---------- Enquadramento de uma foto ----------
function showPieceZoom() {
  $('zoom-mural').min = String(Math.floor(fullPhotoZoom(state.selected!) * 100));
  $('zoom-mural').value = String(Math.round((state.selected!.zoom ?? 1) * 100));
  $('valor-zoom-mural').textContent = `${$('zoom-mural').value}%`;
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
  recorte: 'quadro',
  girar: 'giro',
  forma: 'cantos',
  cor: 'brilho',
};

export function showTools(tab = $('editor-mural').dataset.aba as EditorTab) {
  $('editor-mural').dataset.aba = tab;
  for (const button of document.querySelectorAll<HTMLElement>('.abas-editor button'))
    button.setAttribute('aria-pressed', String(button.dataset.aba === tab));
  for (const button of document.querySelectorAll<HTMLElement>('[data-escolhe]')) {
    button.hidden = button.dataset.tool !== tab;
    button.setAttribute('aria-pressed', String(button.dataset.escolhe === activeControl[tab]));
  }
  for (const control of document.querySelectorAll<HTMLElement>('.controle')) {
    control.classList.toggle('ativo', control.dataset.ctl === activeControl[tab]);
  }
}

// escolher uma cor sem ter borda liga uma fina, para a escolha aparecer
export function setBorderColor(color: string) {
  state.selected!.borderColor = color;
  state.selected!.borda ||= 20;
  showAdjustments();
  drawPreview();
}
