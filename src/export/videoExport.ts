// Baixar vídeo sem travar o uso: os quadros são desenhados e comprimidos num Web Worker
// (uma segunda linha de execução, com o próprio canvas), sem depender do relógio.
// Onde o navegador não der conta, vale a gravação da tela (recordScreen, em exportFiles.ts).
import type { Frame, Strip } from '../core/types.ts';
import { DURATION, appearance, circleSize, soundForDrawing } from '../portrait/draw.ts';
import { overview, messageView } from '../portrait/camera.ts';
import { hasAudio, musicFile, analyzeClip, cutAudio } from '../audio/soundReaction.ts';
import { $ } from '../core/dom.ts';
import { HOLD_TIME, REVEAL_TIME, exportFile, recordScreen, download } from './exportFiles.ts';
import { clipDuration } from '../audio/musicClip.ts';
import { music, clip } from '../audio/musicPlayer.ts';
import { session, type VideoJob } from '../core/state.ts';
import { showNotice } from '../core/notice.ts';

const FRAMES_PER_SECOND = 30;
export type Quality = 'standard' | 'high' | 'maximum';
// `side` é o menor lado do vídeo e `largest` o teto do outro. O ganho vem da resolução: a
// 1080 px cada número tem poucos pixels e vira um borrão. O codec diz o tamanho que aceita.
export const VIDEO_QUALITIES = {
  standard: { side: 1080, largest: 1920, bitrate: 12e6, codec: 'avc1.640028' },
  high: { side: 1440, largest: 2560, bitrate: 30e6, codec: 'avc1.640033' },
  maximum: { side: 2160, largest: 3840, bitrate: 60e6, codec: 'avc1.640033' },
};
const AUDIO_SETTINGS = { sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 };
// na ordem de preferência: o AAC toca em mais lugares; o Opus é para quem não comprime AAC (Firefox)
const AUDIO_CODECS = ['mp4a.40.2', 'opus'];

// o primeiro formato de som que este navegador sabe comprimir
async function supportedAudioFormat() {
  for (const codec of AUDIO_CODECS) {
    const format = { codec, ...AUDIO_SETTINGS };
    if ((await AudioEncoder.isConfigSupported(format)).supported) return format;
  }
  return null;
}

let useScreenRecording = false; // o segundo plano falhou: o próximo pedido grava a tela

const videoFormat = (width: number, height: number, { codec, bitrate }: { codec: string; bitrate: number }) => ({
  codec,
  width: width,
  height: height,
  bitrate,
  framerate: FRAMES_PER_SECOND,
  latencyMode: 'quality' as const,
  avc: { format: 'avc' as const },
});

// ---------- Na página ----------
// Tamanho do vídeo: o lado menor como a qualidade pede, sem o maior passar do teto (sempre pares)
function videoSize({ side: smallest, largest }: { side: number; largest: number }) {
  const { width, height } = session.portrait!;
  const scale = Math.min(smallest / Math.min(width, height), largest / Math.max(width, height));
  const even = (side: number) => Math.round((side * scale) / 2) * 2;
  return [even(width), even(height)];
}

// Quanto o vídeo vai durar, em ms (a janela Baixar também mostra)
export function videoDuration() {
  const hasSound = hasAudio() && !music.paused;
  const selected = $<HTMLSelectElement>('video-duration').value;
  const withoutSound = DURATION + HOLD_TIME;
  const revealAtEnd = session.messageBlock ? REVEAL_TIME : 0;
  const seconds = selected === 'clip' ? clipDuration() : Number(selected);
  const beforeEnd = hasSound ? Math.max(seconds * 1000 - revealAtEnd, withoutSound) : withoutSound;
  return { hasSound, beforeEnd, duration: beforeEnd + revealAtEnd };
}

// Tudo que o vídeo usa é copiado no clique: daí em diante, mexer na página não o altera
function recordRequest() {
  const { hasSound, beforeEnd, duration } = videoDuration();

  // a câmera e a revelação andam como na tela, que dá dois passos para cada quadro do vídeo
  const camera = overview();
  const destination = session.messageBlock && messageView();
  let revealMessage = 0;
  const base = { ...appearance(), margin: hasAudio(), mouseRadius: 0, mouseStrength: 0 };
  const frames: Frame[] = [];
  for (let i = 0; i < Math.ceil((duration * FRAMES_PER_SECOND) / 1000); i++) {
    const ms = (i * 1000) / FRAMES_PER_SECOND;
    if (destination && ms >= beforeEnd) {
      for (let step = 0; step < 2; step++) {
        for (const k of ['x', 'y', 'zoom'] as const) camera[k] += (destination[k] - camera[k]) * 0.06;
        revealMessage += (1 - revealMessage) * 0.05;
      }
    }
    frames.push({
      ...base,
      progress: Math.min(ms / DURATION, 1),
      time: ms / 1000,
      camera: { ...camera },
      revealMessage,
    });
  }

  const quality = VIDEO_QUALITIES[$<HTMLSelectElement>('video-quality').value as Quality];
  const [width, height] = videoSize(quality);
  return {
    frames,
    aspect: videoFormat(width, height, quality),
    isAboveDefault: quality !== VIDEO_QUALITIES.standard,
    particles: {
      width: session.portrait!.width,
      height: session.portrait!.height,
      total: session.portrait!.total,
      attributes: structuredClone(session.portrait!.attributes),
    },
    strip: [...session.stripArguments!] as Strip,
    music: hasSound
      ? {
          file: musicFile,
          part: { ...clip },
          seconds: duration / 1000,
          style: $<HTMLSelectElement>('sound-style').selectedIndex,
          intensity: Number($('sound-intensity').value),
          circle: circleSize(),
        }
      : null,
  };
}

async function isEnough(request: ReturnType<typeof recordRequest>, audioFormat: AudioEncoderConfig | null) {
  if (useScreenRecording || !window.Worker || !window.OffscreenCanvas || !window.VideoEncoder) return false;
  if (request.music && !audioFormat) return false;
  return (await VideoEncoder.isConfigSupported(request.aspect)).supported;
}

function showProgress(stage: string, done?: number) {
  $('video-status').hidden = false;
  $('video-stage').textContent = stage;
  if (done === undefined)
    $<HTMLProgressElement>('video-progress').removeAttribute('value'); // barra em espera
  else $<HTMLProgressElement>('video-progress').value = done;
}

function finishVideoJob(message: string) {
  session.videoJob!.worker?.terminate();
  session.videoJob = null;
  $('video-status').hidden = true;
  $('save-video').disabled = false;
  showNotice(message);
}

async function generateVideo() {
  if (!session.portrait || session.videoJob || session.isExporting || session.isRecording) return;
  const current: VideoJob = { worker: null };
  session.videoJob = current;
  const isCancelled = () => session.videoJob !== current;
  $('save-video').disabled = true;
  try {
    const request = recordRequest();
    showProgress('Preparando o vídeo...');
    const audioFormat = request.music && window.AudioEncoder ? await supportedAudioFormat() : null;
    const isSupported = await isEnough(request, audioFormat);
    if (isCancelled()) return;
    if (!isSupported && request.isAboveDefault && !useScreenRecording) {
      return finishVideoJob('Este navegador não gera o vídeo nessa qualidade. Escolha a Padrão.');
    }
    if (!isSupported) {
      useScreenRecording = false;
      finishVideoJob('');
      return exportFile(recordScreen);
    }
    let pcm: Float32Array<ArrayBuffer>[] | null = null;
    if (request.music) {
      showProgress('Analisando a música...');
      const { file, part, seconds, style, intensity, circle } = request.music;
      const analyzedSound = await analyzeClip(seconds, file, part);
      pcm = await cutAudio(file!, part, seconds, AUDIO_SETTINGS.sampleRate);
      for (const frame of request.frames)
        frame.music = soundForDrawing(analyzedSound(frame.time!), style, intensity, circle);
    }
    if (isCancelled()) return;
    showProgress('Gerando o vídeo: 0%', 0);
    current.worker = new Worker(new URL('./videoWorker.ts', import.meta.url), { type: 'module' });
    const blob = await new Promise<Blob>((ok, fail) => {
      current.worker!.onmessage = ({ data }) => {
        if (data.blob) ok(data.blob);
        else if (data.error) fail(new Error(data.error));
        else showProgress(`Gerando o vídeo: ${Math.round(data.done * 100)}%`, data.done);
      };
      current.worker!.onerror = e => fail(new Error(e.message));
      // o arquivo da música fica aqui: o worker recebe o som já cortado, em pcm
      current.worker!.postMessage({ ...request, music: undefined, audioFormat, pcm });
    });
    download(blob, 'digitrait.mp4');
    finishVideoJob('Vídeo gerado. Veja os downloads do navegador.');
  } catch (error) {
    if (isCancelled()) return;
    console.error(error);
    useScreenRecording = true;
    finishVideoJob('Não deu para gerar o vídeo em segundo plano. Clique de novo para gravar pela tela.');
  }
}

// Liga os controles; chamado por main.ts
export function init() {
  $('save-video').addEventListener('click', generateVideo);
  $('video-cancel').addEventListener('click', () => {
    if (session.videoJob) finishVideoJob('Vídeo cancelado.');
  });
}
