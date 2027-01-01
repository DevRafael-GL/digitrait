// O que roda dentro do worker do vídeo: desenha os quadros num canvas próprio, comprime e monta o MP4.
// O desenho é o mesmo da página (renderer.ts), importado aqui.
import type { WorkerRequest } from '../core/types.ts';
import { createRenderer } from '../portrait/renderer.ts';
import { probeEncoder, type EncoderQuirks } from './encoderProbe.ts';
import { createMp4, type EncodedSample, type Mp4Audio } from './mp4Muxer.ts';
import { rgbaToNv12 } from './nv12.ts';

onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    postMessage({ blob: await generate(data) });
  } catch (error) {
    postMessage({ error: String((error as Error)?.message ?? error) });
  }
};

// o que o VideoEncoder e o AudioEncoder têm em comum
interface Encoder<F> extends EventTarget {
  configure(aspect: F): void;
  readonly encodeQueueSize: number;
  flush(): Promise<void>;
  close(): void;
}
interface Notices {
  output(
    chunk: EncodedVideoChunk | EncodedAudioChunk,
    info?: { decoderConfig?: { description?: AllowSharedBufferSource } },
  ): void;
  error(error: Error): void;
}
interface EncoderOutput<C> {
  samples: EncodedSample[];
  description: Uint8Array | null;
  failure: Error | null;
  encoder: C;
  slack(limit: number): Promise<void>;
  finish(): Promise<void>;
}

class OutOfOrderError extends Error {
  constructor() {
    super('quadros fora de ordem');
  }
}

// o mesmo nível (os dois últimos dígitos), no perfil sem B-frames
const baselineProfile = (codec: string) => 'avc1.42E0' + codec.slice(-2);

// Cria um compressor que guarda o que sai; devolve também a lista e a ficha do formato
function encoder<F, C extends Encoder<F>>(Kind: new (notices: Notices) => C, aspect: F) {
  const output = { samples: [], description: null, failure: null } as unknown as EncoderOutput<C>;
  let last = -Infinity;
  let wakeUp: (value?: unknown) => void = () => {};
  output.encoder = new Kind({
    output(chunk, info) {
      const token = info?.decoderConfig?.description;
      if (token)
        output.description = new Uint8Array(
          ArrayBuffer.isView(token)
            ? (token.buffer.slice(token.byteOffset, token.byteOffset + token.byteLength) as ArrayBuffer)
            : (token.slice(0) as ArrayBuffer),
        );
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      // o MP4 daqui supõe os quadros na ordem em que são mostrados
      if (chunk.timestamp < last) output.failure = new OutOfOrderError();
      last = chunk.timestamp;
      output.samples.push({ data, key: chunk.type === 'key' });
    },
    error(error) {
      output.failure = error;
      wakeUp();
    }, // depois de um erro a fila não anda mais
  });
  output.encoder.configure(aspect);
  // espera a fila esvaziar um pouco, para a memória não encher
  output.slack = async (limit: number) => {
    while (output.encoder.encodeQueueSize > limit && !output.failure) {
      await new Promise<unknown>(ok => {
        wakeUp = ok;
        output.encoder.addEventListener('dequeue', ok, { once: true });
      });
    }
    if (output.failure) throw output.failure;
  };
  output.finish = async () => {
    await output.encoder.flush();
    if (output.failure) throw output.failure;
    output.encoder.close();
  };
  return output;
}

async function generate({ aspect, audioFormat, particles, strip, frames, pcm }: WorkerRequest) {
  const { width, height, framerate } = aspect;
  const canvas = new OffscreenCanvas(width, height);
  const renderer = createRenderer(canvas);
  if (!renderer) throw new Error('sem WebGL 2 no worker');
  renderer.setCharacters(...strip);
  renderer.load(particles);

  // se o teste nem comprimir, segue o caminho comum e deixa o motivo no console
  const quirks: EncoderQuirks = await probeEncoder(aspect).catch(error => {
    console.warn('o teste do compressor falhou:', error);
    return { reorders: false, inBandHeaders: false, wrongColor: false };
  });
  // o MP4 daqui não aceita B-frames, e o perfil Baseline não os tem
  const format = quirks.reorders ? { ...aspect, codec: baselineProfile(aspect.codec) } : aspect;
  // O compressor do Firefox gasta quase tudo nos trechos agitados e depois borra a imagem até se
  // recuperar; um compressor novo a cada segundo começa sem essa dívida. Não há como sondar isso
  // em poucos quadros, então qualquer um dos outros defeitos liga a troca
  const segment = quirks.reorders || quirks.inBandHeaders || quirks.wrongColor ? framerate : Infinity;

  // a conversão própria precisa ler os pontos do desenho, e para isso passa por uma tela 2D
  const reader = quirks.wrongColor
    ? new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
    : null;

  function takeFrame(i: number) {
    const timing = { timestamp: Math.round((i * 1e6) / framerate), duration: Math.round(1e6 / framerate) };
    if (!reader) return new VideoFrame(canvas, timing);
    reader.drawImage(canvas, 0, 0);
    const pixels = reader.getImageData(0, 0, width, height).data;
    return new VideoFrame(rgbaToNv12(pixels, width, height), {
      ...timing,
      format: 'NV12',
      codedWidth: width,
      codedHeight: height,
      colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
    });
  }

  const encodeVideo = async (format: typeof aspect, segment: number) => {
    let image = encoder(VideoEncoder, format);
    const samples: EncodedSample[] = [];
    let description: Uint8Array | null = null;
    const closeSegment = async () => {
      await image.finish();
      samples.push(...image.samples);
      description ??= image.description;
    };
    for (let i = 0; i < frames.length; i++) {
      if (i > 0 && i % segment === 0) {
        await closeSegment();
        image = encoder(VideoEncoder, format);
      }
      renderer.draw(frames[i]);
      const frame = takeFrame(i);
      image.encoder.encode(frame, { keyFrame: i % segment === 0 || i % (framerate * 2) === 0 });
      frame.close();
      await image.slack(4);
      if (i % 5 === 0) postMessage({ done: (i + 1) / frames.length });
    }
    await closeSegment();
    return { samples, description };
  };
  // o teste é curto e pode não ver os B-frames: se eles surgirem no vídeo, refaz no Baseline
  const video = await encodeVideo(format, segment).catch(error => {
    if (!(error instanceof OutOfOrderError)) throw error;
    return encodeVideo({ ...aspect, codec: baselineProfile(aspect.codec) }, framerate);
  });

  let sound: Mp4Audio | null = null;
  if (pcm && audioFormat) {
    const audio = encoder(AudioEncoder, audioFormat);
    const { sampleRate: sampleRateHz, numberOfChannels: channels } = audioFormat;
    for (let i = 0; i < pcm[0].length; i += 4096) {
      const count = Math.min(4096, pcm[0].length - i);
      const data = new Float32Array(count * channels); // um canal depois do outro
      pcm.forEach((channel, c) => data.set(channel.subarray(i, i + count), c * count));
      const sample = new AudioData({
        format: 'f32-planar',
        sampleRate: sampleRateHz,
        numberOfFrames: count,
        numberOfChannels: channels,
        timestamp: Math.round((i * 1e6) / sampleRateHz),
        data: data,
      });
      audio.encoder.encode(sample);
      sample.close();
      await audio.slack(16);
    }
    await audio.finish();
    const codec = audioFormat.codec === 'opus' ? 'opus' : 'aac';
    sound = {
      codec,
      sampleRateHz,
      channels,
      bitrate: audioFormat.bitrate!,
      samples: audio.samples,
      // sem a ficha do AAC, vale a de AAC-LC, 48 kHz, estéreo
      description: audio.description ?? (codec === 'aac' ? new Uint8Array([0x11, 0x90]) : null),
    };
  }
  return createMp4(
    { width: width, height: height, fps: framerate, description: video.description!, samples: video.samples },
    sound,
  );
}
