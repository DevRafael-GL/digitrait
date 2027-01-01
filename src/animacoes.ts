// Animações de entrada. A posição na lista é o número que o shader recebe:
// para criar uma nova, acrescente o nome aqui e o movimento em shaders.ts.

import type { Movimento } from './tipos.ts';

export const ANIMACOES = [
  'Nenhuma',
  'Redemoinho',
  'Chuva',
  'Explosão',
  'Espiral',
  'Onda',
  'Das luzes',
  'Digitação',
  'Blocos',
  'Encontro',
  'Decodificação',
];

// Movimentos que continuam depois de o retrato se formar. O primeiro é o padrão.
// `encolhe`: o retrato fica um pouco menor para as bordas não serem cortadas.
export const MOVIMENTOS: Movimento[] = [
  { nome: 'Nenhum' },
  { nome: 'Bandeira', encolhe: true },
  { nome: 'Água', encolhe: true },
  { nome: 'Respirar', encolhe: true },
  { nome: 'Reflexo' },
  { nome: 'Relevo 3D', encolhe: true },
  { nome: 'Crista', encolhe: true },
  { nome: 'Chuva de código' },
  { nome: 'Cintilar' },
];

// Só fazem sentido com caracteres: no modo Pixels saem do menu
export const EFEITOS_DE_CARACTERES = ['Decodificação', 'Chuva de código', 'Cintilar'];
