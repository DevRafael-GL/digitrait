// Os controles de "Enquadrar a foto" e os valores que eles mostram.
import { $ } from './dom.ts';
import { framing } from './foto.ts';

export function showFraming() {
  $('quadro-zoom').value = String(Math.round(framing.zoom * 100));
  $('quadro-x').value = String(Math.round(framing.x * 100));
  $('quadro-y').value = String(Math.round(framing.y * 100));
  $('valor-quadro-zoom').textContent = `${$('quadro-zoom').value}%`;
}

// só os valores: quem troca a foto redesenha o retrato logo em seguida
export function resetFraming() {
  Object.assign(framing, { zoom: 1, x: 0, y: 0 });
  showFraming();
}
