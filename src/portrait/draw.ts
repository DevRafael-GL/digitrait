// Desenha um quadro do retrato com as escolhas feitas no menu.
import { $ } from '../core/dom.ts';
import { session } from '../core/state.ts';
import type { Appearance, PngTile, SoundFrame, View } from '../core/types.ts';
import { liveSound } from '../audio/soundReaction.ts';
import { needsSoundMargin } from './camera.ts';
import { renderer } from './stage.ts';

export const DURATION = 5000; // tempo da formação, em milissegundos

// Como o retrato está configurado: vale para a tela e para o vídeo
export const appearance = (): Appearance => ({
  brightness: Number($('brightness').value),
  grain: Number($('grain').value) / 100,
  usesPhotoColor: !!session.style.usesPhotoColors,
  tint: session.style.tint,
  animation: $<HTMLSelectElement>('animation').selectedIndex,
  pixels: session.portrait!.pixels,
  hasColoredBackground: session.portrait!.pixels || $('colored-background').checked,
  hideNumbers: session.portrait!.pixels || ($('colored-background').checked && $('hide-characters').checked),
  movement: $<HTMLSelectElement>('movement').selectedIndex,
});

export const circleSize = () => Number($('circle-size').value) / 100;

// O que se ouve num instante, com o estilo, a intensidade e o círculo escolhidos
export const soundForDrawing = (
  heard: SoundFrame | null | undefined,
  soundStyle = $<HTMLSelectElement>('sound-style').selectedIndex,
  intensity = Number($('sound-intensity').value),
  circle = circleSize(),
) =>
  heard && {
    style: soundStyle,
    levels: heard.sound.map(level => level * intensity),
    bars: heard.bars,
    rings: heard.rings,
    presence: heard.presence,
    intensity,
    circle,
  };

// `analyzedSound` é o som de um instante já analisado (GIF); sem ele vale o que está tocando
export function draw(
  progress: number,
  view: View,
  isDirect = false,
  time?: number,
  png?: PngTile,
  analyzedSound?: SoundFrame,
) {
  // o PNG não tem som; na exportação, só entra o som que ela mesma passar
  const heard = isDirect ? null : (analyzedSound ?? (session.isExporting ? null : liveSound()));
  renderer!.draw({
    ...appearance(),
    music: soundForDrawing(heard),
    margin: !isDirect && (!!analyzedSound || needsSoundMargin()),
    isDirect,
    png,
    time,
    progress,
    camera: view,
    revealMessage: session.isExporting ? 0 : session.reveal,
    mouse: session.isExporting ? null : session.mouse, // o GIF não registra o cursor
    mouseRadius: Number($('mouse-radius').value) / 100, // fração da largura
    mouseStrength: $('react-to-mouse').checked ? Number($('mouse-strength').value) : 0,
  });
}
