// Mensagem escondida: escrita no meio dos caracteres do retrato, só aparece
// para quem aproxima, ou quando é revelada.
import type { Particles, Point } from '../core/types.ts';
import { splitCharacters } from '../core/charsets.ts';
import { CELL } from './particles.ts';

const LUMA_WEIGHTS = [0.299, 0.587, 0.114];

// Quebra a mensagem em linhas de no máximo `width` caracteres, sem cortar palavras
function wrapLines(text: string, width: number) {
  const lines: string[][] = [];
  let line: string[] = []; // lista de caracteres, para um emoji não ser cortado ao meio
  for (let word of text.split(/\s+/).filter(Boolean).map(splitCharacters)) {
    while (word.length > width) {
      // palavra maior que a linha: aí não há jeito
      if (line.length) {
        lines.push(line);
        line = [];
      }
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    const joined = line.length ? [...line, ' ', ...word] : word;
    if (joined.length <= width) line = joined;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line.length) lines.push(line);
  return lines;
}

// Procura a área mais clara do retrato (de preferência perto do meio) para o bloco
function findSpot(colors: Float32Array, columns: number, lines: number, width: number, height: number) {
  let best = { x: 0, y: 0, score: -Infinity };
  for (let y = 0; y <= lines - height; y += 2) {
    for (let x = 0; x <= columns - width; x += 2) {
      let light = 0;
      for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
          const p = ((y + j) * columns + x + i) * 3;
          for (let c = 0; c < 3; c++) light += colors[p + c] * LUMA_WEIGHTS[c];
        }
      }
      const distanceFromCenter = Math.hypot((x + width / 2) / columns - 0.5, (y + height / 2) / lines - 0.5);
      const score = light / (width * height) - 0.4 * distanceFromCenter;
      if (score > best.score) best = { x, y, score };
    }
  }
  return best;
}

// Escreve a mensagem no retrato. Os caracteres dela entram no fim da tira.
// Devolve a tira completa e o bloco ocupado (em células), ou null se não há mensagem.
// `spot` é o ponto escolhido (de 0 a 1 na largura e na altura); sem ele, é automático
export function embedMessage(portrait: Particles, letters: string[], text: string, spot: Point | null) {
  const [highlight] = portrait.attributes.highlight;
  highlight.fill(0);
  const columns = portrait.width / CELL;
  const lines = portrait.height / CELL;
  const sentence = text.trim();
  if (!sentence) return { strip: letters, block: null };

  const width = Math.min(Math.max(Math.ceil(Math.sqrt(sentence.length * 3)), 12), 28, columns);
  // uma linha sim, outra não, para dar para ler
  const writtenLines = wrapLines(sentence, width).slice(0, Math.ceil(lines / 2));
  const height = writtenLines.length * 2 - 1;
  // centraliza o bloco no ponto escolhido, sem deixá-lo sair do retrato
  const clamp = (value: number, maximum: number) => Math.min(Math.max(Math.round(value), 0), maximum);
  const blockPosition = spot
    ? {
        x: clamp(spot.x * columns - width / 2, columns - width),
        y: clamp(spot.y * lines - height / 2, lines - height),
      }
    : findSpot(portrait.attributes.photoColor[0], columns, lines, width, height);
  const block = { ...blockPosition, width, height };

  const strip = [...letters];
  const position = new Map<string, number>();
  const [digit] = portrait.attributes.digit;
  writtenLines.forEach((line, n) => {
    const leftover = Math.floor((width - line.length) / 2); // centraliza
    for (let i = 0; i < line.length; i++) {
      const letter = line[i];
      if (letter === ' ') continue; // o espaço continua com um caractere do retrato
      if (!position.has(letter)) position.set(letter, strip.push(letter) - 1);
      const p = (block.y + n * 2) * columns + block.x + leftover + i;
      digit[p] = position.get(letter)!;
      highlight[p] = 1;
    }
  });
  return { strip, block };
}
