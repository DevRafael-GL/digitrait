// Salvar o retrato como PNG, ou a animação como GIF ou vídeo.
// Usa o canvas e o desenho de portrait/, e o replay e a revelação de ui/portraitView.ts.
import type { SoundFrame } from '../core/types.ts';
import { fitCanvas, renderer, canvas } from '../portrait/stage.ts';
import { replay, revealMessage } from '../ui/portraitView.ts';
import { selectedQuality, pngSize } from './exportSize.ts';
import { draw, DURATION } from '../portrait/draw.ts';
import { overview } from '../portrait/camera.ts';
import { hasAudio, analyzeClip, musicTrack } from '../audio/soundReaction.ts';
import { $ } from '../core/dom.ts';
import { createPalette, createGif } from './gifEncoder.ts';
import { clipDuration } from '../audio/musicClip.ts';
import { music, clip } from '../audio/musicPlayer.ts';
import { wait } from '../core/utils.ts';
import { session } from '../core/state.ts';
import { showNotice } from '../core/notice.ts';

export const HOLD_TIME = 1500; // quanto o retrato formado aparece no fim, em ms
const TIME_WITH_MOVEMENT = 4000; // no GIF, quando há o que ver depois de formado
// Tamanho do GIF: imagens deitadas ganham largura, para não saírem baixinhas
const GIF_DOTS = 200000; // total aproximado de pixels (400 × 500)
const GIF_MIN_WIDTH = 400,
  GIF_MAX_WIDTH = 960;
const GIF_DELAY = 8; // centésimos de segundo por quadro (12,5 por segundo)
export const REVEAL_TIME = 4000; // fim do vídeo, quando há mensagem escondida
const TILE_SIDE = 2048; // o PNG é montado em pedaços deste tamanho

export function download(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Trava os controles para nada mudar no meio da exportação
export async function exportFile(task: () => Promise<void>, replayLater = true) {
  if (!session.portrait || session.isExporting) return;
  session.isExporting = true;
  // só os que estão ligados: os outros continuam desligados depois
  const controls = [
    ...document.querySelectorAll<HTMLInputElement>('.panel :is(input, button, select, textarea):not(:disabled)'),
  ];
  controls.forEach(c => {
    c.disabled = true;
  });
  try {
    await task();
    showNotice('Arquivo gerado. Veja os downloads do navegador.');
  } catch (error) {
    console.error(error);
    showNotice('Não foi possível gerar o arquivo. Tente uma qualidade ou um Detalhe menor.');
  } finally {
    controls.forEach(c => {
      c.disabled = false;
    });
    session.isExporting = false;
    fitCanvas();
    if (replayLater) replay();
  }
}

// Desenha o retrato já formado, bloco por bloco, numa imagem do tamanho escolhido.
// (O canvas do WebGL sozinho não chega aos tamanhos maiores.)
async function savePng() {
  const scaleFactor = selectedQuality();
  const image = document.createElement('canvas');
  const base = pngSize();
  image.width = base.width * scaleFactor;
  image.height = base.height * scaleFactor;
  const ctx = image.getContext('2d')!;
  showNotice('Gerando PNG...');
  await wait(30); // deixa o aviso aparecer antes do trabalho pesado

  // ampliado, o número tem proporcionalmente menos tinta e a imagem escurece:
  // um traço um pouco mais grosso mantém a mesma luz do tamanho 1×
  if (scaleFactor > 1) renderer!.thicken(4.5);
  try {
    for (let y = 0; y < image.height; y += TILE_SIDE) {
      for (let x = 0; x < image.width; x += TILE_SIDE) {
        canvas.width = Math.min(TILE_SIDE, image.width - x);
        canvas.height = Math.min(TILE_SIDE, image.height - y);
        draw(1, overview(), true, undefined, { scaleFactor, x, y });
        ctx.drawImage(canvas, x, y);
      }
    }
  } finally {
    renderer!.thicken(3);
  }
  const blob = await new Promise<Blob | null>(ok => image.toBlob(ok));
  if (!blob) throw new Error('imagem grande demais para este navegador');
  download(blob, 'digitrait.png');
}

// Desenha cada instante da animação, um por um, sem depender do relógio
async function saveGif() {
  const aspectRatio = session.portrait!.width / session.portrait!.height;
  const width = Math.min(GIF_MAX_WIDTH, Math.max(GIF_MIN_WIDTH, Math.round(Math.sqrt(GIF_DOTS * aspectRatio))));
  const height = Math.round((width * session.portrait!.height) / session.portrait!.width);
  const copy = document.createElement('canvas');
  copy.width = width;
  copy.height = height;
  const ctx = copy.getContext('2d', { willReadFrequently: true })!;
  canvas.width = width;
  canvas.height = height;

  // com a música tocando, o retrato reage a ela; pausada, o GIF sai como sem música
  const hasSound = hasAudio() && !music.paused;
  // parado, não adianta alongar: seriam quadros repetidos pesando no arquivo
  const final = hasSound || $<HTMLSelectElement>('movement').selectedIndex > 0 ? TIME_WITH_MOVEMENT : HOLD_TIME;
  let analyzedSound: ((instant: number) => SoundFrame) | null = null;
  if (hasSound) {
    showNotice('Analisando a música...');
    try {
      analyzedSound = await analyzeClip((DURATION + final) / 1000);
    } catch (error) {
      console.error(error);
      throw new Error('não foi possível analisar a música', { cause: error });
    }
  }

  const frameAt = (ms: number) => {
    draw(Math.min(ms / DURATION, 1), overview(), false, ms / 1000, undefined, analyzedSound?.(ms / 1000));
    ctx.drawImage(canvas, 0, 0);
    return ctx.getImageData(0, 0, width, height).data;
  };

  const palette = createPalette([0.4, 0.7, 1, hasSound ? 1.5 : 1].map(f => frameAt(DURATION * f)));
  const gif = createGif(width, height, palette, GIF_DELAY);
  const total = Math.ceil((DURATION + final) / (GIF_DELAY * 10));
  for (let i = 0; i < total; i++) {
    gif.add(frameAt(i * GIF_DELAY * 10));
    showNotice(`Gerando GIF: ${Math.round(((i + 1) / total) * 100)}%`);
    await wait(0); // deixa a página atualizar o aviso
  }
  download(gif.finish(), 'digitrait.gif');
}

// Reserva do videoExport.ts: grava o canvas em tempo real com o MediaRecorder do navegador
export async function recordScreen() {
  // com a música tocando, ela entra no vídeo; pausada, o vídeo sai mudo
  const track = musicTrack();
  const hasSound = track.length > 0;
  const mimeTypes = hasSound
    ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm']
    : ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'];
  const type = mimeTypes.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('sem suporte a gravação de vídeo');

  // alguns formatos de vídeo exigem largura e altura pares
  canvas.width -= canvas.width % 2;
  canvas.height -= canvas.height % 2;

  replay();
  Object.assign(session.camera, session.targetView); // o vídeo começa da visão completa, sem a mensagem
  session.reveal = 0;
  session.isExporting = false; // a animação normal precisa desenhar enquanto gravamos
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...track]);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = e => chunks.push(e.data);
  const stopped = new Promise(ok => {
    recorder.onstop = ok;
  });
  session.isRecording = true;
  try {
    if (hasSound) {
      // o vídeo começa junto com o trecho escolhido
      music.currentTime = clip.start;
      if (music.seeking) await new Promise(ok => music.addEventListener('seeked', ok, { once: true }));
    }
    const withoutSound = DURATION + HOLD_TIME;
    // com música o vídeo tem a duração escolhida, contando a revelação da mensagem no fim
    const selected = $<HTMLSelectElement>('video-duration').value;
    const seconds = selected === 'clip' ? clipDuration() : Number(selected);
    const beforeEnd = hasSound
      ? Math.max(seconds * 1000 - (session.messageBlock ? REVEAL_TIME : 0), withoutSound)
      : withoutSound;
    recorder.start();
    showNotice(`Gravando o vídeo${hasSound ? ' com a música' : ''}. Deixe esta aba visível.`);
    await wait(beforeEnd);
    if (session.messageBlock) {
      // o vídeo termina aproximando e revelando a mensagem
      revealMessage();
      await wait(REVEAL_TIME);
    }
    recorder.stop();
    await stopped;
  } finally {
    session.isRecording = false;
  }
  const extension = type.startsWith('video/mp4') ? 'mp4' : 'webm';
  download(new Blob(chunks, { type: type }), `digitrait.${extension}`);
}
// o botão de vídeo é ligado em videoExport.ts, que só recorre à gravação acima se precisar

// Liga os controles; chamado por main.ts
export function init() {
  $('save-png').addEventListener('click', () => exportFile(savePng, false));
  $('save-gif').addEventListener('click', () => exportFile(saveGif));
}
