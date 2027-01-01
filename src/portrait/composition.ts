// Monta o retrato: lê a foto, distribui os caracteres e esconde a mensagem.
// Não mexe na interface: devolve o que montou, e quem chamou decide o que mostrar.
import { CHARSETS, readCharacters } from '../core/charsets.ts';
import { $, isTouchScreen } from '../core/dom.ts';
import { session, isPixelMode } from '../core/state.ts';
import { overview } from './camera.ts';
import { embedMessage } from './hiddenMessage.ts';
import { createParticles, distributeCharacters, paintParticles } from './particles.ts';
import { samplePhoto } from './photo.ts';
import { renderer } from './stage.ts';

export interface Composition {
  letters: string[];
  isPixelCharset: boolean;
  isRebuilt: boolean; // os pontos foram recriados: o tamanho do retrato pode ter mudado
}

// Em fotos muito altas, o Detalhe escolhido daria números demais: aí ele é reduzido
const MAX_DIGITS = 1500000;
// telas de toque costumam ser celulares e tablets, com bem menos memória
// no modo Pixels cada ponto é um pixel da foto: não há Detalhe para escolher
const MAX_PIXELS = isTouchScreen ? 500000 : 2000000;

function photoColumns() {
  const [requested, maximum] = isPixelMode()
    ? [session.photo!.width, MAX_PIXELS]
    : [Number($('columns').value), MAX_DIGITS];
  return Math.min(requested, Math.floor(Math.sqrt((maximum * session.photo!.width) / session.photo!.height)));
}

const currentSample = () =>
  samplePhoto(session.photo!, photoColumns(), Number($('sharpness').value) / 100, Number($('contrast').value) / 100);

export const selectedCharset = () => CHARSETS[$<HTMLSelectElement>('charset').selectedIndex];

// Cria os pontos a partir da foto e mostra o retrato inteiro
export function buildPortrait(): Composition {
  session.portrait = createParticles(currentSample());
  session.portrait!.pixels = isPixelMode();
  const composition = composeCharacters()!;
  Object.assign(session.targetView, overview());
  Object.assign(session.camera, session.targetView);
  return { ...composition, isRebuilt: true };
}

// Redesenha a tira e diz a cada partícula qual caractere usar. Sem foto, devolve null
export function composeCharacters(): Composition | null {
  const charset = selectedCharset();
  // entrar ou sair do modo Pixels muda a quantidade de pontos: a foto é lida de novo
  if (session.portrait && session.portrait!.pixels !== !!charset.pixels) return buildPortrait();
  const characters = readCharacters(charset, $('custom-text').value);
  const { letters } = characters;
  session.needsRedraw = true;
  if (!session.portrait) {
    renderer?.setCharacters(letters, characters.byBrightness);
    return null;
  }
  distributeCharacters(session.portrait, letters.length, characters);
  // sem caracteres não há onde escrever a mensagem
  const { strip, block } = charset.pixels
    ? { strip: letters, block: null }
    : embedMessage(session.portrait, letters, $('message').value, session.messageSpot);
  session.messageBlock = block;
  session.stripArguments = [strip, characters.byBrightness, 3, letters.length];
  renderer!.setCharacters(...session.stripArguments);
  renderer!.load(session.portrait!);
  return { letters, isPixelCharset: !!charset.pixels, isRebuilt: false };
}

// Contraste e nitidez só mudam as cores: o zoom e os caracteres sorteados continuam
export function repaintColors(): Composition | null {
  paintParticles(session.portrait!.attributes.photoColor[0], currentSample().pixels);
  // no ASCII o caractere depende do brilho, então precisa ser escolhido de novo
  if (selectedCharset().byBrightness) return composeCharacters();
  renderer!.load(session.portrait!);
  session.needsRedraw = true;
  return null;
}
