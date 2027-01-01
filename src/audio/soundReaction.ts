// Faz o retrato reagir a uma música. Este arquivo só toca e "escuta" o som:
// devolve três níveis de 0 a 1 (grave, médio e agudo). Quem desenha não sabe de onde eles vêm.
import type { SoundFrame, Clip } from '../core/types.ts';
import { keepInClip, clip, music } from './musicPlayer.ts';

// A posição na lista é o número que o shader recebe
export type SoundStyleId = 'pulse' | 'equalizer' | 'rings';
export const SOUND_STYLES: { id: SoundStyleId; label: string }[] = [
  { id: 'pulse', label: 'Pulso' },
  { id: 'equalizer', label: 'Equalizador' },
  { id: 'rings', label: 'Anéis' },
];

const BARS = 16; // faixas do equalizador, dos graves aos agudos
const RINGS = 4; // quantos anéis podem estar abertos ao mesmo tempo
const RING_LIFETIME = 2; // segundos

// faixas de frequência, em hertz
const FREQUENCY_BANDS = [
  [40, 160],
  [300, 2000],
  [4000, 10000],
];

interface Listener {
  sound: number[];
  average: number[];
  bars: Float32Array;
  ringStarts: number[];
  nextRing: number;
  onBeat: boolean;
  presence: number;
}

// o que `listen` precisa de um analisador: serve o do navegador e o de reserva
interface Analyser {
  readonly context: BaseAudioContext;
  readonly frequencyBinCount: number;
  getByteFrequencyData(destination: Uint8Array<ArrayBuffer>): void;
}

// o que já foi ouvido: há um para a música tocando e outro a cada análise para o GIF
const createListener = (): Listener => ({
  sound: [0, 0, 0], // o que o desenho usa
  average: [0, 0, 0], // volume habitual de cada faixa, para destacar as batidas
  bars: new Float32Array(BARS),
  ringStarts: new Array(RINGS).fill(-Infinity), // em segundos
  nextRing: 0,
  onBeat: false,
  presence: 0, // vai de 0 a 1 quando a música toca, para o efeito entrar e sair suave
});

const liveListener = createListener();
export let musicFile: Blob | null = null;
let analyser: AnalyserNode | null = null;
let recordingOutput: MediaStreamAudioDestinationNode | null = null; // cópia do som que vai para o vídeo

function createAnalyser(context: BaseAudioContext) {
  const next = context.createAnalyser();
  next.fftSize = 1024;
  next.smoothingTimeConstant = 0.6;
  return next;
}

export const hasAudio = () => !!music.src;

// Só pode ser criado depois de um clique: é uma regra dos navegadores
function setUpAnalysis() {
  if (!analyser) {
    const context = new AudioContext();
    analyser = createAnalyser(context);
    const source = context.createMediaElementSource(music);
    source.connect(analyser);
    analyser.connect(context.destination); // sem isto a música não sai nas caixas
    recordingOutput = context.createMediaStreamDestination();
    analyser.connect(recordingOutput);
  }
  (analyser.context as AudioContext).resume();
}

export function loadAudio(file: Blob) {
  if (!file) return;
  setUpAnalysis();
  if (music.src) URL.revokeObjectURL(music.src);
  music.src = URL.createObjectURL(file);
  musicFile = file;
  liveListener.average.fill(0);
  play();
}

export function removeAudio() {
  music.pause();
  if (music.src) URL.revokeObjectURL(music.src);
  music.removeAttribute('src');
  musicFile = null;
  music.load();
}

export function play() {
  setUpAnalysis();
  music.play().catch(() => {}); // arquivo inválido: o evento "error" avisa
}

// A faixa de som a gravar no vídeo. Lista vazia se não há música tocando
export const musicTrack = () => (recordingOutput && !music.paused ? recordingOutput.stream.getAudioTracks() : []);

// volume de 0 a 1 entre duas frequências
function bandVolume(samples: Uint8Array, sampleRateHz: number, from: number, to: number) {
  const hertzPerBin = sampleRateHz / (samples.length * 2);
  const first = Math.round(from / hertzPerBin);
  const last = Math.max(Math.round(to / hertzPerBin), first);
  let sum = 0;
  for (let p = first; p <= last; p++) sum += samples[p];
  return sum / (last - first + 1) / 255;
}

// quantos segundos tem cada anel no instante `now`
const ringAges = (listener: Listener, now: number) =>
  listener.ringStarts.map(start => Math.min(now - start, RING_LIFETIME));

// Atualiza o estado com o som do instante `now` (em segundos)
function listen(listener: Listener, source: Analyser, now: number, isPlaying: boolean) {
  const samples = new Uint8Array(source.frequencyBinCount);
  source.getByteFrequencyData(samples);
  const volumeBetween = (from: number, to: number) =>
    isPlaying ? bandVolume(samples, source.context.sampleRate, from, to) : 0;
  const { sound, average, bars, ringStarts } = listener;

  // equalizador: faixas cada vez mais largas, como o ouvido percebe, de 40 Hz a 10 kHz
  for (let i = 0; i < BARS; i++) {
    const volume = volumeBetween(40 * 250 ** (i / BARS), 40 * 250 ** ((i + 1) / BARS));
    bars[i] = Math.max(volume ** 1.5, bars[i] * 0.9);
    if (bars[i] < 0.005) bars[i] = 0;
  }

  // anéis: um novo quando o grave salta acima do habitual
  const jump = volumeBetween(...(FREQUENCY_BANDS[0] as [number, number])) - average[0];
  const lastRing = ringStarts[(listener.nextRing + RINGS - 1) % RINGS];
  if (jump > 0.08 && !listener.onBeat && now - lastRing > 0.2) {
    ringStarts[listener.nextRing] = now;
    listener.nextRing = (listener.nextRing + 1) % RINGS;
  }
  listener.onBeat = jump > 0.04; // espera o grave baixar antes de contar outra batida

  listener.presence += ((isPlaying ? 1 : 0) - listener.presence) * 0.08;
  if (listener.presence < 0.005) listener.presence = 0;

  FREQUENCY_BANDS.forEach(([from, to], i) => {
    const volume = volumeBetween(from, to);
    // o que passa do habitual é a batida; um pouco do volume mantém o retrato vivo
    const level = Math.min(Math.max((volume - average[i]) * 4 + volume * 0.4, 0), 1);
    average[i] += (volume - average[i]) * 0.04;
    sound[i] = Math.max(level, sound[i] * 0.88); // sobe na hora e desce devagar
    if (sound[i] < 0.005) sound[i] = 0;
  });
}

// O retrato do que se ouve num instante, no formato que o desenho usa
const snapshotListener = (listener: Listener, now: number): SoundFrame => ({
  sound: [...listener.sound],
  bars: listener.bars.slice(),
  rings: ringAges(listener, now),
  presence: listener.presence,
});

export const liveSound = () => snapshotListener(liveListener, performance.now() / 1000);

// Lê o som deste instante. Devolve true enquanto o retrato precisar ser redesenhado
export function updateSound() {
  if (!analyser) return false;
  keepInClip(); // definido em musicPlayer.ts; aqui é conferido a cada quadro, sem atraso
  const now = performance.now() / 1000;
  listen(liveListener, analyser, now, !music.paused);
  return (
    !music.paused ||
    liveListener.presence > 0 ||
    liveListener.sound.some(Boolean) ||
    ringAges(liveListener, now).some(age => age < RING_LIFETIME)
  );
}

// O Firefox não sabe pausar a análise sem tocar (OfflineAudioContext.suspend). Para ele, este
// analisador faz as contas do AnalyserNode direto nas amostras do som, como a especificação
// do Web Audio descreve: janela de Blackman, FFT, suavização e decibéis convertidos em bytes.
function createFallbackAnalyser(
  context: BaseAudioContext,
  sound: AudioBuffer,
  part: Clip,
  { fftSize, smoothingTimeConstant, minDecibels, maxDecibels }: AnalyserNode,
) {
  const sampleRateHz = sound.sampleRate;
  const channels = Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c));
  const start = Math.round(part.start * sampleRateHz);
  const size = Math.max(Math.min(Math.round(part.end * sampleRateHz), sound.length) - start, 1);
  const blackmanWindow = Float32Array.from(
    { length: fftSize },
    (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / fftSize) + 0.08 * Math.cos((4 * Math.PI * i) / fftSize),
  );
  const smooth = new Float32Array(fftSize / 2);
  const real = new Float32Array(fftSize),
    imaginary = new Float32Array(fftSize);
  let end = 0; // até qual amostra já foi ouvido

  return {
    context: context,
    frequencyBinCount: fftSize / 2,
    listenUntil(sample: number) {
      end = sample;
    },
    getByteFrequencyData(destination: Uint8Array) {
      // as últimas `fftSize` amostras, em mono; antes do começo é silêncio, e o trecho se repete
      for (let i = 0; i < fftSize; i++) {
        const n = end - fftSize + i;
        let value = 0;
        if (n >= 0) for (const channel of channels) value += channel[start + (n % size)];
        real[i] = (value / channels.length) * blackmanWindow[i];
        imaginary[i] = 0;
      }
      fourierTransform(real, imaginary);
      for (let k = 0; k < fftSize / 2; k++) {
        const strength = Math.hypot(real[k], imaginary[k]) / fftSize;
        smooth[k] = smoothingTimeConstant * smooth[k] + (1 - smoothingTimeConstant) * strength;
        const decibels = 20 * Math.log10(smooth[k]);
        destination[k] = Math.min(Math.max((255 / (maxDecibels - minDecibels)) * (decibels - minDecibels), 0), 255);
      }
    },
  };
}

// Transformada rápida de Fourier, no próprio lugar (o tamanho precisa ser uma potência de 2)
function fourierTransform(real: Float32Array, imaginary: Float32Array) {
  const total = real.length;
  for (let i = 1, j = 0; i < total; i++) {
    // reordena as amostras pelos bits invertidos
    let bit = total >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
    }
  }
  for (let block = 2; block <= total; block *= 2) {
    const angle = (-2 * Math.PI) / block;
    for (let i = 0; i < total; i += block) {
      for (let k = 0; k < block / 2; k++) {
        const cos = Math.cos(angle * k),
          sin = Math.sin(angle * k);
        const a = i + k,
          b = a + block / 2;
        const r = real[b] * cos - imaginary[b] * sin;
        const m = real[b] * sin + imaginary[b] * cos;
        real[b] = real[a] - r;
        imaginary[b] = imaginary[a] - m;
        real[a] += r;
        imaginary[a] += m;
      }
    }
  }
}

// Ouve o trecho sem tocar, mais rápido que o tempo real, e anota o som a cada 1/60 s
// (o mesmo ritmo da tela). Devolve uma função: instante em segundos → o que se ouve
export async function analyzeClip(seconds: number, file = musicFile, part: Clip = { ...clip }) {
  const STEP = 1 / 60;
  const context = new OfflineAudioContext(1, Math.ceil(seconds * 44100), 44100);
  const source = context.createBufferSource();
  source.buffer = await context.decodeAudioData(await file!.arrayBuffer());
  // como na reprodução: começa no início do trecho e repete só ele
  Object.assign(source, { loop: true, loopStart: part.start, loopEnd: Math.min(part.end, source.buffer.duration) });
  const reader = createAnalyser(context);
  source.connect(reader);
  reader.connect(context.destination);

  const listener = createListener();
  const frames: SoundFrame[] = [];
  const recordFrame = (n: number, source: Analyser) => {
    listen(listener, source, n * STEP, true);
    frames.push(snapshotListener(listener, n * STEP));
  };
  if (context.suspend) {
    for (let n = 1; n * STEP < seconds; n++) {
      context.suspend(n * STEP).then(() => {
        recordFrame(n, reader);
        context.resume();
      });
    }
    source.start(0, part.start);
    await context.startRendering();
  } else {
    const fallback = createFallbackAnalyser(context, source.buffer, { start: part.start, end: source.loopEnd }, reader);
    for (let n = 1; n * STEP < seconds; n++) {
      // o navegador pausa em blocos de 128 amostras: paramos nos mesmos pontos que ele
      fallback.listenUntil(Math.ceil(Math.floor(n * STEP * context.sampleRate) / 128) * 128);
      recordFrame(n, fallback);
    }
  }
  return (instant: number) => frames[Math.min(Math.floor(instant / STEP), frames.length - 1)];
}

// O som do trecho, repetido até completar `seconds`: os dois canais, para a trilha do vídeo
export async function cutAudio(file: Blob, part: Clip, seconds: number, sampleRateHz: number) {
  const sound = await new OfflineAudioContext(2, 1, sampleRateHz).decodeAudioData(await file.arrayBuffer());
  const start = Math.round(part.start * sampleRateHz);
  const size = Math.max(Math.min(Math.round(part.end * sampleRateHz), sound.length) - start, 1);
  return [0, 1].map(c => {
    const origin = sound.getChannelData(Math.min(c, sound.numberOfChannels - 1)); // mono vale para os dois
    const channel = new Float32Array(Math.round(seconds * sampleRateHz));
    for (let i = 0; i < channel.length; i += size) {
      channel.set(origin.subarray(start, start + Math.min(size, channel.length - i)), i);
    }
    return channel;
  });
}

// Liga os controles; chamado por main.ts
export function init() {
  music.loop = true;
}
