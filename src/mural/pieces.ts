// Entrada, saída e ordem das fotos.
import type { Piece } from '../core/types.ts';
import { isTouchScreen } from '../core/dom.ts';
import { forgetGrid, buildGrid } from './grid.ts';
import { pieces, state, muralAspectRatio } from './state.ts';
import { createThumbnail } from './images.ts';
import { updateMural } from './view.ts';
import { showMuralNotice } from './panel.ts';
import { fullPhotoZoom } from './geometry.ts';
import type { Arrangement } from './types.ts';

const MAX_PIECES = 20;

const PIECE_SIDE = isTouchScreen ? 1200 : 2000; // fotos grandes são reduzidas ao entrar

// onde cada foto nova aparece, para não caírem todas uma em cima da outra
const SPOTS = [
  [0.3, 0.3],
  [0.7, 0.7],
  [0.7, 0.3],
  [0.3, 0.7],
  [0.5, 0.5],
];

export function createPiece(image: ImageBitmap) {
  forgetGrid();
  const first = !pieces.length;
  if (first) state.originalAspectRatio = image.width / image.height;
  const [x, y] = first ? [0.5, 0.5] : SPOTS[(pieces.length - 1) % SPOTS.length];
  state.selected = { image, original: image, thumbnail: createThumbnail(image), x, y, width: first ? 1 : 0.5 };
  // a primeira enche o mural sem passar da altura
  if (first) state.selected!.width = Math.min(1, image.width / image.height / muralAspectRatio());
  pieces.push(state.selected!);
}

export async function downscaled(origin: ImageBitmapSource) {
  const image = await createImageBitmap(origin);
  const scale = PIECE_SIDE / Math.max(image.width, image.height);
  if (scale >= 1) return image;
  const smallest = await createImageBitmap(image, {
    resizeWidth: Math.round(image.width * scale),
    resizeHeight: Math.round(image.height * scale),
    resizeQuality: 'high',
  });
  image.close();
  return smallest;
}

export async function addPhotos(files: Iterable<File>) {
  let failures = 0;
  let leftovers = 0;
  for (const file of files) {
    // uma de cada vez, para manter a ordem escolhida
    if (pieces.length >= MAX_PIECES) {
      leftovers++;
      continue;
    }
    try {
      createPiece(await downscaled(file));
      updateMural();
    } catch {
      failures++;
    }
  }
  showMuralNotice(
    [
      failures && `${failures} arquivo(s) não puderam ser abertos.`,
      leftovers && `O mural aceita até ${MAX_PIECES} fotos.`,
    ]
      .filter(Boolean)
      .join(' '),
  );
}

// a última removida fica guardada para o Desfazer
let removed: { piece: Piece; position: number; grid: Arrangement | null } | null = null;

export function remove() {
  const position = pieces.indexOf(state.selected!);
  if (position < 0) return;
  removed?.piece.image.close();
  removed?.piece.original.close(); // fechar duas vezes a mesma não faz mal
  const grid = state.beforeGrid;
  forgetGrid();
  const [piece] = pieces.splice(position, 1);
  removed = { piece, position, grid };
  state.beforeEdit = null;
  state.isEditing = false;
  state.selected = pieces[Math.min(position, pieces.length - 1)] ?? null;
  showMuralNotice('Foto removida', 'Desfazer', undoRemoval);
  updateMural();
}

function undoRemoval() {
  if (!removed || pieces.length >= MAX_PIECES) return;
  const { piece, position, grid } = removed;
  removed = null;
  pieces.splice(position, 0, piece);
  state.beforeGrid ??= grid;
  state.selected = piece;
  showMuralNotice('');
  updateMural();
}

// Põe a peça em outra posição da ordem. Com a grade ativa, as fotos trocam de quadro junto
// (a última é a do centro); fora dela, muda só quem fica por cima.
export function reorder(piece: Piece, to: number) {
  const from = pieces.indexOf(piece);
  if (from < 0 || to < 0 || to >= pieces.length || from === to) return;
  pieces.splice(from, 1);
  pieces.splice(to, 0, piece);
  if (state.beforeGrid) buildGrid();
  updateMural();
}

export function toggleGrid() {
  if (state.beforeGrid) {
    // volta só o que a grade mudou: o que foi aproximado ou enquadrado depois continua
    for (const [piece, before] of state.beforeGrid) {
      Object.assign(piece, before);
      if (piece.zoom! < fullPhotoZoom(piece)) piece.zoom = fullPhotoZoom(piece);
    }
    state.beforeGrid = null;
  } else {
    state.beforeGrid = pieces.map((piece): Arrangement[number] => [
      piece,
      { x: piece.x, y: piece.y, width: piece.width, crop: piece.crop },
    ]);
    buildGrid();
  }
  updateMural();
}
