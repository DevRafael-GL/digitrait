// Com que caracteres o retrato é desenhado. O primeiro da lista é o padrão.
// Para criar um conjunto novo, basta acrescentar uma linha.

import type { Caracteres, Conjunto } from './tipos.ts';

export type CharsetId = 'numbers' | 'binary' | 'letters' | 'symbols' | 'ascii' | 'custom' | 'pixels';

export const CONJUNTOS: Conjunto[] = [
  { id: 'numbers', label: 'Números', letras: '0123456789' },
  { id: 'binary', label: '0 e 1', letras: '01' },
  { id: 'letters', label: 'Letras', letras: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  { id: 'symbols', label: 'Símbolos', letras: '@#$%&*+=?' },
  { id: 'ascii', label: 'ASCII', letras: ' .:-=+*#%@', porBrilho: true }, // do mais vazio ao mais cheio
  { id: 'custom', label: 'Meu texto', proprio: true }, // escrito em sequência nas linhas, para ler de perto
  { id: 'pixels', label: 'Pixels', letras: '0', pixels: true }, // sem caracteres: a própria foto, ponto por ponto
];

// Separa um texto em caracteres como a pessoa os vê: um emoji pode ocupar várias posições na string
export function separarCaracteres(texto: string) {
  if (!Intl.Segmenter) return Array.from(texto); // navegadores antigos
  return Array.from(new Intl.Segmenter().segment(texto), parte => parte.segment);
}

// Devolve os caracteres a desenhar e como distribuí-los
export function lerCaracteres(conjunto: Conjunto, texto?: string): Caracteres {
  if (!conjunto.proprio)
    return { letras: Array.from(conjunto.letras!), emOrdem: false, porBrilho: !!conjunto.porBrilho };
  // um ponto no lugar dos espaços evita buracos no retrato
  const limpo = texto!.trim().replace(/\s+/g, '·');
  if (!limpo) return lerCaracteres(CONJUNTOS[0]);
  return { letras: separarCaracteres(limpo + '·'), emOrdem: true };
}
