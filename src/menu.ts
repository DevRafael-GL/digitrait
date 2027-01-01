// O que aparece no menu conforme as escolhas. As regras ficam juntas aqui, para
// nenhuma opção aparecer onde não tem efeito.
import { $, isTouchScreen } from './dom.ts';
import { CHARACTER_EFFECTS } from './animacoes.ts';
import { hasAudio } from './audio.ts';
import { isPixelMode, photo } from './estado.ts';

export function updateMenu() {
  const pixels = isPixelMode();
  const hasPhoto = !!photo;

  // no modo Pixels não há caracteres: somem os controles que só mexem neles
  $('colunas').parentElement!.hidden = pixels;
  $('opcao-fundo').hidden = pixels;
  $('opcao-numeros').hidden = pixels || !$('fundo').checked;
  $('mensagem').disabled = pixels;
  $('sem-mensagem').hidden = !pixels;

  // efeitos feitos para os caracteres saem do menu no modo Pixels
  for (const [id, fallback] of [
    ['animacao', 'swirl'],
    ['movimento', 'none'],
  ]) {
    for (const option of $<HTMLSelectElement>(id).options)
      option.hidden = option.disabled = pixels && CHARACTER_EFFECTS.includes(option.value);
    if ($<HTMLSelectElement>(id).selectedOptions[0].disabled) $(id).value = fallback;
  }

  // sem animação de entrada não há o que repetir
  $('repetir').disabled = !hasPhoto || $<HTMLSelectElement>('animacao').value === 'none';
  $('opcao-mouse').hidden = isTouchScreen; // em tela de toque não há cursor para seguir

  const hasMusic = hasAudio();
  $('sem-musica').hidden = hasMusic;
  const rings = $<HTMLSelectElement>('estilo-som').value === 'rings';
  $('controle-circulo').hidden = !rings;
  $('dica-aneis').hidden = !rings || $<HTMLSelectElement>('movimento').value === 'water';
}

// Liga os controles; chamado por principal.ts
export function init() {
  // direto nos controles (e não no painel), porque os temas disparam os eventos neles
  for (const id of ['caracteres', 'animacao']) $(id).addEventListener('change', updateMenu);
  for (const id of ['fundo', 'movimento', 'estilo-som']) $(id).addEventListener('input', updateMenu);
  updateMenu();
}
