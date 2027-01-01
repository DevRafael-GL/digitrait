// Liga a interface às outras partes: controles, câmera e animação.
import type { Appearance, PngTile, ColorStyle, Point, SoundFrame, View } from './core/types.ts';
import { $, isTouchScreen } from './core/dom.ts';
import { createRenderer, WAVE_MARGIN } from './portrait/renderer.ts';
import { STYLES } from './core/colorStyles.ts';
import { openPhoto, samplePhoto } from './portrait/photo.ts';
import { updateMenu } from './ui/menu.ts';
import { CHARSETS, readCharacters } from './core/charsets.ts';
import { paintParticles, createParticles, distributeCharacters, CELL } from './portrait/particles.ts';
import { embedMessage } from './portrait/hiddenMessage.ts';
import { hasAudio, liveSound, updateSound, SOUND_STYLES, loadAudio, removeAudio, play } from './audio/soundReaction.ts';
import { MOVEMENTS, ANIMATIONS } from './core/animations.ts';
import { openTab } from './ui/tabs.ts';
import { wait } from './core/utils.ts';
import { session, isPixelMode } from './core/state.ts';
import { resetFraming } from './ui/framingControls.ts';
import { music } from './audio/musicPlayer.ts';
import { showNotice, showUsageHint } from './core/notice.ts';

// um ponto da janela, como vem nos eventos do mouse e do toque
interface ClientPoint {
  clientX: number;
  clientY: number;
}

export const DURATION = 5000; // tempo da formação, em milissegundos
export const canvas = $<HTMLCanvasElement>('canvas');
export const stage = $<HTMLElement>('stage');
export const renderer = createRenderer(canvas);

let start = 0;
let style = STYLES[0];
let isRevealed = false;
let messageSpot: Point | null = null; // ponto escolhido no retrato; null = automático
let isPickingSpot = false; // o próximo clique no retrato marca o local
let pointer: ClientPoint | null = null; // posição do cursor na janela, ou null fora do retrato
const mouse = { x: 0, y: 0, strength: 0 }; // o mesmo, no retrato e suavizado

export const overview = () => ({ x: session.portrait!.width / 2, y: session.portrait!.height / 2, zoom: 1 });

// os ajustes do mouse só aparecem com o efeito ligado
function toggleMouseEffect() {
  $('mouse-settings').hidden = !$('react-to-mouse').checked;
  if (session.portrait) showUsageHint();
  session.needsRedraw = true;
}

async function loadPhoto(file?: File) {
  if (!file || !renderer || session.isExporting || session.isRecording) return;
  let newImage;
  try {
    newImage = await openPhoto(file);
  } catch {
    showNotice('Não consegui abrir esse arquivo. Tente um JPG ou PNG.');
    return;
  }
  await usePhoto(newImage);
}

// Recebe a imagem já aberta: de um arquivo ou montada no mural (mural/)
export async function usePhoto(newImage: ImageBitmap) {
  // uma exportação pode ter começado enquanto a foto abria: espera ela terminar
  while (session.isExporting || session.isRecording) await wait(200);
  session.photo = newImage;
  stage.classList.add('has-photo');
  messageSpot = null; // o local escolhido valia para a foto anterior
  stopPicking();
  for (const id of ['replay', 'open-download', 'save-png', 'save-gif', 'save-video', 'copy-text'])
    $(id).disabled = false;
  if (session.videoJob) $('save-video').disabled = true; // um vídeo por vez (videoExport.ts)
  showUsageHint();
  resetFraming(); // o da foto anterior não serve para esta
  buildPortrait();
  replay();
  updateMenu();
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

// Contraste e nitidez só mudam as cores: o zoom e os caracteres sorteados continuam
export function updateColors() {
  paintParticles(session.portrait!.attributes.photoColor[0], currentSample().pixels);
  // no ASCII o caractere depende do brilho, então precisa ser escolhido de novo
  if (!CHARSETS[$<HTMLSelectElement>('charset').selectedIndex].byBrightness) {
    renderer!.load(session.portrait!);
    session.needsRedraw = true;
    return;
  }
  const before = session.messageBlock;
  applyCharacters();
  // no local automático a mensagem pode ter mudado de lugar: se está revelada, a câmera vai junto
  const after = session.messageBlock;
  if (isRevealed && after && (after.x !== before!.x || after.y !== before!.y)) revealMessage();
}

function buildPortrait() {
  session.portrait = createParticles(currentSample());
  session.portrait!.pixels = isPixelMode();
  hideMessage();
  applyCharacters();
  Object.assign(session.targetView, overview());
  Object.assign(session.camera, session.targetView);
  fitCanvas();
  showExportSize();
}

// Redesenha a tira e diz a cada partícula qual caractere usar
function applyCharacters() {
  const charset = CHARSETS[$<HTMLSelectElement>('charset').selectedIndex];
  $('custom-text').hidden = !charset.isCustom;
  // entrar ou sair do modo Pixels muda a quantidade de pontos: a foto é lida de novo
  if (session.portrait && session.portrait!.pixels !== !!charset.pixels) return buildPortrait();
  const characters = readCharacters(charset, $('custom-text').value);
  const { letters } = characters;
  session.needsRedraw = true;
  if (!session.portrait) {
    renderer?.setCharacters(letters, characters.byBrightness);
    return;
  }
  distributeCharacters(session.portrait, letters.length, characters);
  // sem caracteres não há onde escrever a mensagem
  const { strip, block } = charset.pixels
    ? { strip: letters, block: null }
    : embedMessage(session.portrait, letters, $('message').value, messageSpot);
  session.messageBlock = block;
  $('reveal').disabled = !block;
  $('pick-spot').disabled = !block;
  session.stripArguments = [strip, characters.byBrightness, 3, letters.length];
  renderer!.setCharacters(...session.stripArguments);
  renderer!.load(session.portrait!);
  const onlyDigits = letters.every(letter => /\d/.test(letter));
  $('total').textContent =
    `${session.portrait!.total.toLocaleString('pt-BR')} ${charset.pixels ? 'pixels' : onlyDigits ? 'números' : 'caracteres'}`;
}

// Faz o retrato caber no palco, sem perder nitidez
export function fitCanvas() {
  if (!session.portrait || session.isExporting || session.isRecording) return;
  const margin = document.body.classList.contains('fullscreen') ? 0 : 32; // em tela cheia, até a borda
  const scale = Math.min(
    (stage.clientWidth - margin) / session.portrait!.width,
    (stage.clientHeight - margin) / session.portrait!.height,
  );
  // o canvas tem exatamente os pixels que aparecem, para o navegador não redimensionar
  canvas.width = Math.round(session.portrait!.width * scale * devicePixelRatio);
  canvas.height = Math.round(session.portrait!.height * scale * devicePixelRatio);
  canvas.style.width = canvas.width / devicePixelRatio + 'px';
  canvas.style.height = canvas.height / devicePixelRatio + 'px';
  session.needsRedraw = true;
}

// com música, o retrato fica um pouco menor para as bordas não serem cortadas na batida
const needsSoundMargin = () => hasAudio() && !session.isExporting;

// Como o retrato está configurado: vale para a tela e para o vídeo
export const appearance = (): Appearance => ({
  brightness: Number($('brightness').value),
  grain: Number($('grain').value) / 100,
  usesPhotoColor: !!style.usesPhotoColors,
  tint: style.tint,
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
    mouse: session.isExporting ? null : mouse, // o GIF não registra o cursor
    mouseRadius: Number($('mouse-radius').value) / 100, // fração da largura
    mouseStrength: $('react-to-mouse').checked ? Number($('mouse-strength').value) : 0,
  });
}

// Converte um ponto da janela em um ponto do retrato, considerando a câmera
function toPortraitPoint({ clientX, clientY }: ClientPoint, view: View) {
  const r = canvas.getBoundingClientRect();
  const zoom =
    view.zoom *
    (MOVEMENTS[$<HTMLSelectElement>('movement').selectedIndex].shrinks || needsSoundMargin() ? WAVE_MARGIN : 1);
  return {
    x: view.x + (((clientX - r.left) / r.width - 0.5) * session.portrait!.width) / zoom,
    y: view.y + (((clientY - r.top) / r.height - 0.5) * session.portrait!.height) / zoom,
  };
}

// Aproxima o cursor suave do cursor real; devolve true enquanto houver mudança
function moveMouse() {
  const targetStrength = pointer ? 1 : 0;
  const before = { ...mouse };
  if (pointer) {
    const destination = toPortraitPoint(pointer, session.camera);
    const step = mouse.strength < 0.01 ? 1 : 0.2; // ao entrar, começa já no lugar
    mouse.x += (destination.x - mouse.x) * step;
    mouse.y += (destination.y - mouse.y) * step;
  }
  mouse.strength += (targetStrength - mouse.strength) * 0.08;
  if (Math.abs(targetStrength - mouse.strength) < 0.001) mouse.strength = targetStrength;
  return Math.abs(mouse.x - before.x) + Math.abs(mouse.y - before.y) > 0.01 || mouse.strength !== before.strength;
}

function frame(now: number) {
  if (session.portrait && !session.isExporting) {
    let isMoving = false;
    for (const k of ['x', 'y', 'zoom'] as const) {
      const remaining = session.targetView[k] - session.camera[k];
      if (!remaining) continue;
      // no fim, encaixa no valor exato: uma sobra de 0,001 no zoom já deixa a imagem xadrez
      session.camera[k] = Math.abs(remaining) > 0.001 ? session.camera[k] + remaining * 0.06 : session.targetView[k];
      isMoving = true;
    }
    if (moveMouse()) isMoving = true;
    if (updateSound()) isMoving = true;
    const remaining = Number(isRevealed) - session.reveal;
    if (remaining) {
      session.reveal = Math.abs(remaining) > 0.01 ? session.reveal + remaining * 0.05 : Number(isRevealed);
      isMoving = true;
    }
    // sem movimento e já formado, não há por que redesenhar centenas de milhares de números
    // gravando, desenha sempre: sem quadros novos o vídeo perde o tempo parado do fim
    if (
      session.isRecording ||
      $<HTMLSelectElement>('movement').selectedIndex > 0 ||
      session.needsRedraw ||
      isMoving ||
      now - start < DURATION + 100
    ) {
      draw(Math.min((now - start) / DURATION, 1), session.camera);
      session.needsRedraw = false;
    }
  }
  requestAnimationFrame(frame);
}

export function replay() {
  hideMessage();
  Object.assign(session.targetView, overview());
  canvas.style.cursor = 'zoom-in';
  start = performance.now();
}

// Onde a câmera fica para mostrar a mensagem
export function messageView() {
  const { x, y, width, height } = session.messageBlock!;
  const zoom = Math.min(
    session.portrait!.width / CELL / (width * 1.3),
    session.portrait!.height / CELL / (height * 1.5),
  );
  return clampView({
    x: (x + width / 2) * CELL,
    y: (y + height / 2) * CELL,
    zoom: Math.min(Math.max(zoom, 1), MAX_ZOOM),
  });
}

// Leva a câmera até a mensagem e a destaca
export function revealMessage() {
  if (!session.messageBlock) return;
  Object.assign(session.targetView, messageView());
  isRevealed = true;
  $('reveal').textContent = 'Esconder';
  updateCursor();
}

// Liga ou desliga o modo em que o clique no retrato marca o local
function pickSpot() {
  if (isPickingSpot) {
    // segundo toque no botão: volta ao automático
    stopPicking();
    messageSpot = null;
    applyCharacters();
    revealMessage();
    return;
  }
  isPickingSpot = true;
  $('pick-spot').classList.add('switched-on');
  $('pick-spot').textContent = 'Usar local automático';
  hideMessage();
  Object.assign(session.targetView, overview());
  canvas.style.cursor = 'crosshair';
  showNotice('Clique no retrato onde a mensagem deve ficar. Ou toque em Usar local automático.');
}

function stopPicking() {
  if (!isPickingSpot) return;
  isPickingSpot = false;
  $('pick-spot').classList.remove('switched-on');
  $('pick-spot').textContent = '⌖ Escolher local';
  updateCursor();
  showUsageHint();
}

function markSpot(event: ClientPoint) {
  const point = toPortraitPoint(event, session.camera);
  messageSpot = { x: point.x / session.portrait!.width, y: point.y / session.portrait!.height };
  stopPicking();
  applyCharacters();
  revealMessage(); // mostra como ficou
}

function hideMessage() {
  isRevealed = false;
  $('reveal').textContent = 'Revelar';
}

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
function showExportSize() {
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

function showValues() {
  $('columns-value').textContent = $('columns').value;
  $('contrast-value').textContent = `${$('contrast').value}%`;
  $('sharpness-value').textContent = `${$('sharpness').value}%`;
  $('grain-value').textContent = `${$('grain').value}%`;
  $('brightness-value').textContent = Number($('brightness').value).toFixed(1);
  $('mouse-radius-value').textContent = `${$('mouse-radius').value}%`;
  $('sound-intensity-value').textContent = Number($('sound-intensity').value).toFixed(1);
  $('circle-size-value').textContent = `${$('circle-size').value}%`;
  $('mouse-strength-value').textContent = Number($('mouse-strength').value).toFixed(1);
  $('message-length').textContent = `${$('message').value.length}/200`;
}

// Cria um botão redondo para cada estilo da lista
function createStyleButtons() {
  for (const option of STYLES) {
    const button = document.createElement('input');
    button.type = 'radio';
    button.name = 'color-style';
    button.value = option.id;
    button.title = option.name;
    button.setAttribute('aria-label', option.name);
    button.style.setProperty(
      '--swatch',
      option.usesPhotoColors
        ? 'conic-gradient(#e66, #ec5, #6c6, #5ad, #a7e, #e66)'
        : `rgb(${option.tint.map(v => Math.round(v * 225)).join(',')})`,
    );
    button.addEventListener('change', () => chooseStyle(option));
    $('color-styles').append(button);
  }
  // o navegador pode lembrar a marcação ao recarregar
  const checked = document.querySelector<HTMLInputElement>('input[name="color-style"]:checked');
  const initial = STYLES.find(o => o.id === checked?.value) ?? STYLES[0];
  document.querySelector<HTMLInputElement>(`input[value="${initial.id}"]`)!.checked = true;
  chooseStyle(initial);
}

function chooseStyle(option: ColorStyle) {
  style = option;
  $('color-style-value').textContent = option.name;
  session.needsRedraw = true;
}
// arrastar o controle gera dezenas de eventos: as cores são refeitas no máximo uma vez por quadro
let isColorUpdatePending = false;
function chooseAudio(file?: File) {
  if (!file || session.isExporting || session.isRecording) return;
  loadAudio(file);
  $('music-name').textContent = file.name;
  $('music-settings').hidden = false;
  openTab($('tab-music')); // o arquivo pode ter sido arrastado com outra aba aberta
  session.needsRedraw = true;
  updateMenu();
}

// ---------- Zoom e arraste ----------
const MAX_ZOOM = 24; // com o Detalhe no máximo, é preciso aproximar bastante para ler
let drag: (ClientPoint & { hasMoved: boolean }) | null = null; // onde o botão foi apertado e se o cursor já se hasMoved
let hasDragged = false; // para o fim de um arraste não contar como clique

// Mantém a vista dentro do retrato; sem zoom, ela fica centralizada
function clampView(view: View) {
  const clamp = (value: number, total: number) => {
    const middle = total / view.zoom / 2;
    return Math.min(Math.max(value, middle), total - middle);
  };
  view.x = clamp(view.x, session.portrait!.width);
  view.y = clamp(view.y, session.portrait!.height);
  return view;
}

function updateCursor() {
  canvas.style.cursor = isPickingSpot
    ? 'crosshair'
    : drag?.hasMoved
      ? 'grabbing'
      : session.targetView.zoom > 1
        ? 'grab'
        : 'zoom-in';
}

// Liga os controles; chamado por main.ts
export function init() {
  if (isTouchScreen) $('columns').max = '480';

  // ---------- Eventos ----------
  // "Nenhuma" vem no topo da lista, mas a entrada padrão continua sendo o Redemoinho
  for (const { id, label } of ANIMATIONS)
    $<HTMLSelectElement>('animation').add(new Option(label, id, id === 'swirl', id === 'swirl'));
  for (const { id, label } of MOVEMENTS) $<HTMLSelectElement>('movement').add(new Option(label, id));
  $<HTMLSelectElement>('animation').addEventListener('change', () => {
    if (session.portrait) replay();
  });
  for (const { id, label } of CHARSETS) $<HTMLSelectElement>('charset').add(new Option(label, id));
  $<HTMLSelectElement>('charset').addEventListener('change', applyCharacters);
  $('custom-text').addEventListener('input', applyCharacters);
  $('message').addEventListener('input', () => {
    showValues();
    stopPicking();
    hideMessage();
    if (session.portrait) Object.assign(session.targetView, overview());
    applyCharacters();
  });
  $('pick-spot').addEventListener('click', pickSpot);
  $('reveal').addEventListener('click', () => {
    stopPicking();
    if (!isRevealed) return revealMessage();
    hideMessage();
    Object.assign(session.targetView, overview());
    updateCursor();
  });
  $('photo-input').addEventListener('change', e => loadPhoto((e.target as HTMLInputElement).files![0]));
  $('columns').addEventListener('input', () => {
    showValues();
    if (session.photo) buildPortrait();
  });
  for (const id of ['contrast', 'sharpness']) {
    $(id).addEventListener('input', () => {
      showValues();
      if (!session.photo || isColorUpdatePending) return;
      isColorUpdatePending = true;
      requestAnimationFrame(() => {
        isColorUpdatePending = false;
        updateColors();
      });
    });
  }
  for (const id of ['brightness', 'grain', 'mouse-radius', 'mouse-strength', 'sound-intensity', 'circle-size'])
    $(id).addEventListener('input', showValues);
  $('replay').addEventListener('click', replay);
  $('react-to-mouse').addEventListener('change', toggleMouseEffect);
  for (const id of [
    'brightness',
    'grain',
    'mouse-radius',
    'mouse-strength',
    'colored-background',
    'hide-characters',
    'movement',
  ])
    $(id).addEventListener('input', () => {
      session.needsRedraw = true;
    });
  addEventListener('resize', fitCanvas);
  for (const button of document.querySelectorAll<HTMLInputElement>('input[name="quality"]'))
    button.addEventListener('change', showExportSize);

  // Arrastar e soltar uma foto em qualquer lugar da página
  addEventListener('dragover', e => {
    e.preventDefault();
    stage.classList.add('dragging');
  });
  addEventListener('dragleave', e => {
    if (!e.relatedTarget) stage.classList.remove('dragging');
  });
  addEventListener('drop', e => {
    e.preventDefault();
    stage.classList.remove('dragging');
    const file = e.dataTransfer!.files[0];
    if (/^(audio|video)\//.test(file?.type))
      chooseAudio(file); // de um vídeo, só o som é usado
    else loadPhoto(file);
  });

  // ---------- Música ----------
  for (const { id, label } of SOUND_STYLES) $<HTMLSelectElement>('sound-style').add(new Option(label, id));
  for (const id of ['sound-style', 'circle-size'])
    $(id).addEventListener('input', () => {
      session.needsRedraw = true;
    });

  $('remove-music').addEventListener('click', () => {
    removeAudio();
    $('music-settings').hidden = true;
    session.needsRedraw = true;
    updateMenu();
  });

  $('music-input').addEventListener('change', e => {
    chooseAudio((e.target as HTMLInputElement).files![0]);
    (e.target as HTMLInputElement).value = ''; // permite escolher o mesmo arquivo de novo
  });
  $('toggle-music').addEventListener('click', () => (music.paused ? play() : music.pause()));
  for (const event of ['play', 'pause']) {
    music.addEventListener(event, () => {
      $('toggle-music').textContent = music.paused ? 'Tocar música' : 'Pausar música';
    });
  }
  music.addEventListener(
    'error',
    () => music.getAttribute('src') && showNotice('Não consegui tocar esse arquivo. Tente um MP3 ou MP4.'),
  );

  // A rolagem aproxima ou afasta, mantendo parado o ponto que está sob o cursor
  canvas.addEventListener(
    'wheel',
    e => {
      if (!session.portrait || session.isExporting || session.isRecording) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // alguns navegadores contam em linhas
      const zoom = Math.min(Math.max(session.targetView.zoom * Math.exp(-delta * 0.0015), 1), MAX_ZOOM);
      const point = toPortraitPoint(e, session.targetView);
      session.targetView.x = point.x - ((point.x - session.targetView.x) * session.targetView.zoom) / zoom;
      session.targetView.y = point.y - ((point.y - session.targetView.y) * session.targetView.zoom) / zoom;
      session.targetView.zoom = zoom;
      clampView(session.targetView);
      updateCursor();
    },
    { passive: false },
  );

  canvas.addEventListener('pointerdown', e => {
    hasDragged = false;
    if (e.button !== 0 || session.targetView.zoom <= 1 || session.isExporting || session.isRecording) return;
    drag = { clientX: e.clientX, clientY: e.clientY, hasMoved: false };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    // um tremor de poucos pixels ainda é um clique
    if (!drag.hasMoved && Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) < 5) return;
    const before = toPortraitPoint(drag, session.targetView),
      now = toPortraitPoint(e, session.targetView);
    session.targetView.x += before.x - now.x;
    session.targetView.y += before.y - now.y;
    Object.assign(session.camera, clampView(session.targetView)); // ao arrastar, a câmera acompanha sem atraso
    drag = { clientX: e.clientX, clientY: e.clientY, hasMoved: true };
    session.needsRedraw = true;
    updateCursor();
  });

  for (const end of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(end, () => {
      hasDragged = !!drag?.hasMoved;
      drag = null;
      updateCursor();
    });
  }

  canvas.addEventListener('click', e => {
    if (hasDragged || session.isExporting || session.isRecording) return;
    if (isPickingSpot) return markSpot(e);
    if (isRevealed) hideMessage(); // o clique volta à visão completa
    if (session.targetView.zoom > 1) {
      Object.assign(session.targetView, overview());
    } else {
      Object.assign(session.targetView, toPortraitPoint(e, overview()), { zoom: 6 });
      clampView(session.targetView);
    }
    updateCursor();
  });

  canvas.addEventListener('pointermove', e => {
    pointer = { clientX: e.clientX, clientY: e.clientY };
  });
  for (const end of ['pointerleave', 'pointercancel'])
    canvas.addEventListener(end, () => {
      pointer = null;
    });

  showValues();
  createStyleButtons();
  applyCharacters();
  toggleMouseEffect(); // o navegador pode lembrar a marcação ao recarregar
  if (renderer) {
    requestAnimationFrame(frame);
  } else {
    showNotice('Este navegador não tem WebGL 2, necessário para a animação.');
    $('photo-input').disabled = true;
  }
}
