// Com que caracteres o retrato é desenhado. O primeiro da lista é o padrão.
// Para criar um conjunto novo, basta acrescentar uma linha.

import type { Characters, Charset } from './types.ts';

export type CharsetId = 'numbers' | 'binary' | 'letters' | 'symbols' | 'ascii' | 'custom' | 'pixels';

export const CHARSETS: Charset[] = [
  { id: 'numbers', label: 'Números', letters: '0123456789' },
  { id: 'binary', label: '0 e 1', letters: '01' },
  { id: 'letters', label: 'Letras', letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  { id: 'symbols', label: 'Símbolos', letters: '@#$%&*+=?' },
  { id: 'ascii', label: 'ASCII', letters: ' .:-=+*#%@', byBrightness: true }, // do mais vazio ao mais cheio
  { id: 'custom', label: 'Meu texto', isCustom: true }, // escrito em sequência nas linhas, para ler de perto
  { id: 'pixels', label: 'Pixels', letters: '0', pixels: true }, // sem caracteres: a própria foto, ponto por ponto
];

// Separa um texto em caracteres como a pessoa os vê: um emoji pode ocupar várias posições na string
export function splitCharacters(text: string) {
  if (!Intl.Segmenter) return Array.from(text); // navegadores antigos
  return Array.from(new Intl.Segmenter().segment(text), part => part.segment);
}

// Devolve os caracteres a desenhar e como distribuí-los
export function readCharacters(charset: Charset, text?: string): Characters {
  if (!charset.isCustom)
    return { letters: Array.from(charset.letters!), inOrder: false, byBrightness: !!charset.byBrightness };
  // um ponto no lugar dos espaços evita buracos no retrato
  const cleaned = text!.trim().replace(/\s+/g, '·');
  if (!cleaned) return readCharacters(CHARSETS[0]);
  return { letters: splitCharacters(cleaned + '·'), inOrder: true };
}
