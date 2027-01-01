// Copiar o retrato como texto, para colar num chat.
// Usa a foto de state.ts e o aviso de notice.ts. Texto não tem cor.
import { samplePhoto } from '../portrait/photo.ts';

import { $ } from '../core/dom.ts';
import { session } from '../core/state.ts';
import { showNotice } from '../core/notice.ts';

const RAMP = ' .:-=+*#%@'; // do mais vazio (sombra) ao mais cheio (luz)

// Monta o retrato em linhas de texto, com a largura pedida
function buildText(columns: number) {
  const sample = samplePhoto(
    session.photo!,
    columns,
    Number($('sharpness').value) / 100,
    Number($('contrast').value) / 100,
  );
  const brightness = Number($('brightness').value);
  const lines: string[] = [];
  // uma letra é mais ou menos duas vezes mais alta que larga: cada uma vale 2 linhas
  for (let y = 0; y < sample.lines; y += 2) {
    let line = '';
    for (let x = 0; x < sample.columns; x++) {
      let light = 0;
      const below = Math.min(y + 1, sample.lines - 1);
      for (const l of [y, below]) {
        const i = (l * sample.columns + x) * 4;
        const [r, g, b] = sample.pixels.slice(i, i + 3);
        light += (0.299 * r + 0.587 * g + 0.114 * b) / 255 / 2;
      }
      const contrast = Math.min(Math.max((light - 0.05) / 0.82, 0), 1);
      line += RAMP[Math.round(Math.pow(contrast, 1 / brightness) * (RAMP.length - 1))];
    }
    lines.push(line.trimEnd());
  }
  return lines.join('\n').replace(/^\n+|\n+$/g, ''); // sem linhas vazias nas pontas
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // caminho antigo, para navegadores que negam o de cima
    const box = document.createElement('textarea');
    box.value = text;
    (document.querySelector('dialog[open]') ?? document.body).append(box); // fora da janela aberta não dá para selecionar
    box.select();
    const hasCopied = document.execCommand('copy');
    box.remove();
    if (!hasCopied) throw new Error('o navegador não deixou copiar');
  }
}

// Liga os controles; chamado por main.ts
export function init() {
  $('copy-text').addEventListener('click', async () => {
    // as três crases fazem WhatsApp, Discord e outros usarem letras de mesma largura
    const text = '```\n' + buildText(Number($<HTMLSelectElement>('text-width').value)) + '\n```';
    try {
      await copy(text);
      showNotice(`Texto copiado (${text.length.toLocaleString('pt-BR')} caracteres). Cole no chat.`);
    } catch (error) {
      console.error(error);
      showNotice('Não consegui copiar o texto neste navegador.');
    }
  });
}
