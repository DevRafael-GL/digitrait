// O tamanho do PNG em cada qualidade, e o aviso de até quanto ele imprime.
import { $ } from '../core/dom.ts';
import { session } from '../core/state.ts';
import { CELL } from '../portrait/particles.ts';

export const selectedQuality = () =>
  Number(document.querySelector<HTMLInputElement>('input[name="quality"]:checked')!.value);

// maior imagem que o Chrome e o Edge conseguem gerar, em pixels (16384 × 16384)
const PNG_PIXEL_LIMIT = 268435456;

// tamanho do PNG na qualidade 1×: 8 pontos por número, ou 1 por pixel
export function pngSize() {
  const side = session.portrait!.pixels ? 1 : CELL;
  return { side, width: (session.portrait!.width / CELL) * side, height: (session.portrait!.height / CELL) * side };
}

// Diz o tamanho que o PNG vai ter na qualidade escolhida
export function showExportSize() {
  if (!session.portrait) return;
  // desliga as qualidades que não cabem; se a escolhida for uma delas, passa para a maior que cabe
  const buttons = [...document.querySelectorAll<HTMLInputElement>('input[name="quality"]')];
  const base = pngSize();
  for (const button of buttons) {
    const scaleFactor = Number(button.value);
    button.disabled = scaleFactor > 1 && base.width * base.height * scaleFactor ** 2 > PNG_PIXEL_LIMIT;
  }
  if (buttons.some(button => button.checked && button.disabled))
    buttons.filter(button => !button.disabled).at(-1)!.checked = true;
  const width = base.width * selectedQuality();
  const height = base.height * selectedQuality();
  const cm = (px: number) => Math.round((px / 300) * 2.54); // impressão nítida usa 300 pontos por polegada
  $('quality-hint').textContent =
    `Imprime até ${cm(width)} × ${cm(height)} cm (${width} × ${height} px)` +
    (buttons.some(button => button.disabled)
      ? session.portrait!.pixels
        ? '. Qualidade maior não cabe nesta foto.'
        : '. Para qualidade maior, reduza o Detalhe.'
      : '');
}
