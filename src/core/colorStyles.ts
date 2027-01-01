// Estilos de cor do retrato. Para criar um novo, basta acrescentar uma linha.
// O primeiro da lista é o padrão. `tint` é a cor (vermelho, verde, azul, de 0 a 1) que as partes mais claras recebem.

import type { ColorStyle } from './types.ts';

export const STYLES: ColorStyle[] = [
  { id: 'photo', name: 'Cores da foto', tint: [1.0, 1.0, 1.0], usesPhotoColors: true },
  { id: 'pink', name: 'Rosado', tint: [1.0, 0.86, 0.86] },
  { id: 'sepia', name: 'Sépia', tint: [1.0, 0.86, 0.66] },
  { id: 'terminal', name: 'Verde terminal', tint: [0.35, 1.0, 0.5] },
  { id: 'amber', name: 'Âmbar', tint: [1.0, 0.7, 0.22] },
  { id: 'ice', name: 'Azul gelo', tint: [0.62, 0.84, 1.0] },
  { id: 'gray', name: 'Preto e branco', tint: [1.0, 1.0, 1.0] },
];
