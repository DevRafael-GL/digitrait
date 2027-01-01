// O que aparece no menu conforme as escolhas. As regras ficam juntas aqui, para
// nenhuma opção aparecer onde não tem efeito.
import { $, isTouchScreen } from '../core/dom.ts';
import { CHARACTER_EFFECTS } from '../core/animations.ts';
import { hasAudio } from '../audio/soundReaction.ts';
import { session, isPixelMode } from '../core/state.ts';

export function updateMenu() {
  const pixels = isPixelMode();
  const hasPhoto = !!session.photo;

  // no modo Pixels não há caracteres: somem os controles que só mexem neles
  $('columns').parentElement!.hidden = pixels;
  $('background-option').hidden = pixels;
  $('hide-characters-option').hidden = pixels || !$('colored-background').checked;
  $('message').disabled = pixels;
  $('no-message-note').hidden = !pixels;

  // efeitos feitos para os caracteres saem do menu no modo Pixels
  for (const [id, fallback] of [
    ['animation', 'swirl'],
    ['movement', 'none'],
  ]) {
    for (const option of $<HTMLSelectElement>(id).options)
      option.hidden = option.disabled = pixels && CHARACTER_EFFECTS.includes(option.value);
    if ($<HTMLSelectElement>(id).selectedOptions[0].disabled) $(id).value = fallback;
  }

  // sem animação de entrada não há o que repetir
  $('replay').disabled = !hasPhoto || $<HTMLSelectElement>('animation').value === 'none';
  $('mouse-option').hidden = isTouchScreen; // em tela de toque não há cursor para seguir

  const hasMusic = hasAudio();
  $('no-music-note').hidden = hasMusic;
  const rings = $<HTMLSelectElement>('sound-style').value === 'rings';
  $('circle-control').hidden = !rings;
  $('rings-hint').hidden = !rings || $<HTMLSelectElement>('movement').value === 'water';
}

// Liga os controles; chamado por main.ts
export function init() {
  // direto nos controles (e não no painel), porque os temas disparam os eventos neles
  for (const id of ['charset', 'animation']) $(id).addEventListener('change', updateMenu);
  for (const id of ['colored-background', 'movement', 'sound-style']) $(id).addEventListener('input', updateMenu);
  updateMenu();
}
