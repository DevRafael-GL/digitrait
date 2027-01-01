// Os controles de "Enquadrar a foto" e os valores que eles mostram.
import { $ } from './dom.ts';
import { enquadramento } from './foto.ts';

export function mostrarEnquadramento() {
  $('quadro-zoom').value = String(Math.round(enquadramento.zoom * 100));
  $('quadro-x').value = String(Math.round(enquadramento.x * 100));
  $('quadro-y').value = String(Math.round(enquadramento.y * 100));
  $('valor-quadro-zoom').textContent = `${$('quadro-zoom').value}%`;
}

// só os valores: quem troca a foto redesenha o retrato logo em seguida
export function zerarEnquadramento() {
  Object.assign(enquadramento, { zoom: 1, x: 0, y: 0 });
  mostrarEnquadramento();
}
