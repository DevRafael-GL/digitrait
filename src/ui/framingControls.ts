// Os controles de "Enquadrar a foto" e os valores que eles mostram.
import { $ } from '../core/dom.ts';
import { framing } from '../portrait/photo.ts';

export function showFraming() {
  $('framing-zoom').value = String(Math.round(framing.zoom * 100));
  $('framing-x').value = String(Math.round(framing.x * 100));
  $('framing-y').value = String(Math.round(framing.y * 100));
  $('framing-zoom-value').textContent = `${$('framing-zoom').value}%`;
}

// só os valores: quem troca a foto redesenha o retrato logo em seguida
export function resetFraming() {
  Object.assign(framing, { zoom: 1, x: 0, y: 0 });
  showFraming();
}
