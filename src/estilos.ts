// Estilos de cor do retrato. Para criar um novo, basta acrescentar uma linha.
// O primeiro da lista é o padrão. `tom` é a cor (vermelho, verde, azul, de 0 a 1) que as partes mais claras recebem.

import type { Estilo } from './tipos.ts';

export const ESTILOS: Estilo[] = [
  { id: 'foto',     nome: 'Cores da foto',   tom: [1.0, 1.0, 1.0], coresDaFoto: true },
  { id: 'rosado',   nome: 'Rosado',          tom: [1.0, 0.86, 0.86] },
  { id: 'sepia',    nome: 'Sépia',           tom: [1.0, 0.86, 0.66] },
  { id: 'terminal', nome: 'Verde terminal',  tom: [0.35, 1.0, 0.5] },
  { id: 'ambar',    nome: 'Âmbar',           tom: [1.0, 0.7, 0.22] },
  { id: 'gelo',     nome: 'Azul gelo',       tom: [0.62, 0.84, 1.0] },
  { id: 'cinza',    nome: 'Preto e branco',  tom: [1.0, 1.0, 1.0] },
];
