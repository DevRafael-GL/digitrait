// A edição de uma foto: abrir e fechar o painel, girar, recortar e restaurar.
import type { Piece } from '../tipos.ts';
import { state, pieces, preview } from './estado.ts';
import { showMuralNotice, showTools } from './painel.ts';
import { updateMural } from './vista.ts';
import { createThumbnail, COLOR_ADJUSTMENTS } from './imagens.ts';
import { pieceAspectRatio, clampToRange, keepArea } from './geometria.ts';
import { forgetGrid } from './grade.ts';

const isKept = (image: ImageBitmap) => !!state.beforeEdit?.pieces.some(({ data }) => data.image === image);

export function openEditor() {
  if (!state.selected) return;
  state.isEditing = true;
  state.beforeEdit = {
    beforeGrid: state.beforeGrid,
    pieces: pieces.map(piece => ({ piece, data: { ...piece } })),
  };
  showMuralNotice('');
  showTools();
  updateMural();
  preview.focus();
}

export function closeEditor() {
  // as imagens guardadas que ninguém mais usa podem sair da memória
  for (const { piece, data } of state.beforeEdit?.pieces ?? []) {
    if (data.image !== piece.image && data.image !== data.original) data.image.close();
  }
  state.beforeEdit = null;
  state.isEditing = false;
  updateMural();
}

export function cancelEdit() {
  if (isRotating || !state.beforeEdit) return;
  for (const { piece, data } of state.beforeEdit.pieces) {
    if (!pieces.includes(piece)) continue;
    if (piece.image !== data.image && piece.image !== piece.original) piece.image.close();
    for (const name of Object.keys(piece)) delete piece[name as keyof Piece];
    Object.assign(piece, data);
  }
  state.beforeGrid = state.beforeEdit.beforeGrid;
  state.beforeEdit = null;
  state.isEditing = false;
  updateMural();
}

let isRotating = false; // um giro de cada vez: cada um parte do resultado do anterior

// ---------- Girar e espelhar ----------
// A imagem da peça é refeita: assim o recorte, a grade e o tamanho continuam valendo sem contas extras
async function transform(piece: Piece, rotation: number, mirror: boolean) {
  const { image } = piece;
  const isSideways = rotation % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = isSideways ? image.height : image.width;
  canvas.height = isSideways ? image.width : image.height;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  if (mirror) ctx.scale(-1, 1);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(image, -image.width / 2, -image.height / 2);
  replaceImage(piece, await createImageBitmap(canvas));
}

function replaceImage(piece: Piece, newImage: ImageBitmap) {
  if (piece.image !== piece.original && !isKept(piece.image)) piece.image.close();
  piece.image = newImage;
  piece.thumbnail = createThumbnail(newImage);
}

export async function rotate(rotation: number, mirror = false) {
  const piece = state.selected;
  if (!piece || isRotating) return;
  isRotating = true;
  const before = pieceAspectRatio(piece);
  await transform(piece, rotation, mirror);
  isRotating = false;
  delete piece.focusX;
  delete piece.focusY;
  if (mirror) piece.isMirrored = !piece.isMirrored;
  // sem recorte, o quadro deita junto e mantém o mesmo tamanho na tela
  else if (!piece.crop) piece.width = clampToRange(piece.width / before, 0.1, 2);
  updateMural();
}

// volta a foto ao que era ao entrar no mural; o lugar e o tamanho do quadro ficam
export function restore() {
  const piece = state.selected!;
  const before = pieceAspectRatio(piece);
  replaceImage(piece, piece.original);
  for (const name of [
    'zoom',
    'focusX',
    'focusY',
    'straighten',
    'corners',
    'border',
    'borderColor',
    'feather',
    'isMirrored',
    'aspect',
    ...COLOR_ADJUSTMENTS,
  ] as const)
    delete piece[name];
  if (!state.beforeGrid) {
    delete piece.crop;
    keepArea(piece, before);
  }
  updateMural();
}

// Muda o formato do quadro (0 = o da própria foto)
export function setFrame(aspect: number) {
  forgetGrid();
  const before = pieceAspectRatio(state.selected!);
  state.selected!.aspect = state.selected!.crop = aspect || undefined;
  delete state.selected!.zoom;
  delete state.selected!.focusX;
  delete state.selected!.focusY;
  keepArea(state.selected!, before);
  updateMural();
}
