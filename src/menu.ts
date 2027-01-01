// O que aparece no menu conforme as escolhas. As regras ficam juntas aqui, para
// nenhuma opção aparecer onde não tem efeito.
import { $, telaDeToque } from './dom.ts';
import { EFEITOS_DE_CARACTERES } from './animacoes.ts';
import { temAudio, ESTILOS_DE_SOM } from './audio.ts';
import { modoPixel, foto } from './estado.ts';

export function atualizarMenu() {
  const pixels = modoPixel();
  const comFoto = !!foto;

  // no modo Pixels não há caracteres: somem os controles que só mexem neles
  $('colunas').parentElement!.hidden = pixels;
  $('opcao-fundo').hidden = pixels;
  $('opcao-numeros').hidden = pixels || !$('fundo').checked;
  $('mensagem').disabled = pixels;
  $('sem-mensagem').hidden = !pixels;

  // efeitos feitos para os caracteres saem do menu no modo Pixels
  for (const [id, padrao] of [
    ['animacao', 'Redemoinho'],
    ['movimento', 'Nenhum'],
  ]) {
    for (const opcao of $<HTMLSelectElement>(id).options)
      opcao.hidden = opcao.disabled = pixels && EFEITOS_DE_CARACTERES.includes(opcao.value);
    if ($<HTMLSelectElement>(id).selectedOptions[0].disabled) $(id).value = padrao;
  }

  // sem animação de entrada não há o que repetir
  $('repetir').disabled = !comFoto || $<HTMLSelectElement>('animacao').value === 'Nenhuma';
  $('opcao-mouse').hidden = telaDeToque; // em tela de toque não há cursor para seguir

  const comMusica = temAudio();
  $('sem-musica').hidden = comMusica;
  const aneis = ESTILOS_DE_SOM[$<HTMLSelectElement>('estilo-som').selectedIndex] === 'Anéis';
  $('controle-circulo').hidden = !aneis;
  $('dica-aneis').hidden = !aneis || $<HTMLSelectElement>('movimento').value === 'Água';
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  // direto nos controles (e não no painel), porque os temas disparam os eventos neles
  for (const id of ['caracteres', 'animacao']) $(id).addEventListener('change', atualizarMenu);
  for (const id of ['fundo', 'movimento', 'estilo-som']) $(id).addEventListener('input', atualizarMenu);
  atualizarMenu();
}
