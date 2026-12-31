// O que aparece no menu conforme as escolhas. As regras ficam juntas aqui, para
// nenhuma opção aparecer onde não tem efeito.
import { modoPixel, foto } from './app.js';
import { $, telaDeToque } from './dom.js';
import { EFEITOS_DE_CARACTERES } from './animacoes.js';
import { temAudio, ESTILOS_DE_SOM } from './audio.js';

export function atualizarMenu() {
  const pixels = modoPixel();
  const comFoto = !!foto;

  // no modo Pixels não há caracteres: somem os controles que só mexem neles
  $('colunas').parentElement.hidden = pixels;
  $('opcao-fundo').hidden = pixels;
  $('opcao-numeros').hidden = pixels || !$('fundo').checked;
  $('mensagem').disabled = pixels;
  $('sem-mensagem').hidden = !pixels;

  // efeitos feitos para os caracteres saem do menu no modo Pixels
  for (const [id, padrao] of [['animacao', 'Redemoinho'], ['movimento', 'Nenhum']]) {
    for (const opcao of $(id).options) opcao.hidden = opcao.disabled = pixels && EFEITOS_DE_CARACTERES.includes(opcao.value);
    if ($(id).selectedOptions[0].disabled) $(id).value = padrao;
  }

  // sem animação de entrada não há o que repetir
  $('repetir').disabled = !comFoto || $('animacao').value === 'Nenhuma';
  $('opcao-mouse').hidden = telaDeToque; // em tela de toque não há cursor para seguir

  const comMusica = temAudio();
  $('sem-musica').hidden = comMusica;
  const aneis = ESTILOS_DE_SOM[$('estilo-som').selectedIndex] === 'Anéis';
  $('controle-circulo').hidden = !aneis;
  $('dica-aneis').hidden = !aneis || $('movimento').value === 'Água';
}

// Liga os controles; chamado por principal.js
export function iniciar() {
  // direto nos controles (e não no painel), porque os temas disparam os eventos neles
  for (const id of ['caracteres', 'animacao']) $(id).addEventListener('change', atualizarMenu);
  for (const id of ['fundo', 'movimento', 'estilo-som']) $(id).addEventListener('input', atualizarMenu);
  atualizarMenu();
}
