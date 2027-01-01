// Animações de entrada. A posição na lista é o número que o shader recebe:
// para criar uma nova, acrescente o id e o texto aqui e o movimento em shaders.ts.

import type { Movement } from './tipos.ts';

// o `id` é o que o código usa; o `label` é o texto que aparece na tela e pode mudar à vontade
export type AnimationId =
  | 'none'
  | 'swirl'
  | 'rain'
  | 'explosion'
  | 'spiral'
  | 'wave'
  | 'fromLights'
  | 'typing'
  | 'blocks'
  | 'converge'
  | 'decoding';
export type MovementId =
  'none' | 'flag' | 'water' | 'breathe' | 'shine' | 'relief3d' | 'crest' | 'codeRain' | 'sparkle';

export const ANIMATIONS: { id: AnimationId; label: string }[] = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'swirl', label: 'Redemoinho' },
  { id: 'rain', label: 'Chuva' },
  { id: 'explosion', label: 'Explosão' },
  { id: 'spiral', label: 'Espiral' },
  { id: 'wave', label: 'Onda' },
  { id: 'fromLights', label: 'Das luzes' },
  { id: 'typing', label: 'Digitação' },
  { id: 'blocks', label: 'Blocos' },
  { id: 'converge', label: 'Encontro' },
  { id: 'decoding', label: 'Decodificação' },
];

// Movimentos que continuam depois de o retrato se formar. O primeiro é o padrão.
// `shrinks`: o retrato fica um pouco menor para as bordas não serem cortadas.
export const MOVEMENTS: Movement[] = [
  { id: 'none', label: 'Nenhum' },
  { id: 'flag', label: 'Bandeira', shrinks: true },
  { id: 'water', label: 'Água', shrinks: true },
  { id: 'breathe', label: 'Respirar', shrinks: true },
  { id: 'shine', label: 'Reflexo' },
  { id: 'relief3d', label: 'Relevo 3D', shrinks: true },
  { id: 'crest', label: 'Crista', shrinks: true },
  { id: 'codeRain', label: 'Chuva de código' },
  { id: 'sparkle', label: 'Cintilar' },
];

// Só fazem sentido com caracteres: no modo Pixels saem do menu
export const CHARACTER_EFFECTS: string[] = ['decoding', 'codeRain', 'sparkle'] satisfies (AnimationId | MovementId)[];
