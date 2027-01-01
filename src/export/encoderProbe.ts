// Comprime alguns quadros de teste e olha o que saiu. Os navegadores não avisam os próprios
// defeitos, e perguntar o nome deles não serve: uma versão nova pode corrigir um e não o outro.
// Roda dentro do worker (videoWorker.ts): não use nada da página aqui.
import { videoDescription } from './mp4Muxer.ts';

export interface EncoderQuirks {
  reorders: boolean; // usa B-frames: os quadros saem fora da ordem de exibição
  inBandHeaders: boolean; // manda os blocos SPS/PPS junto do quadro
  wrongColor: boolean; // converte as cores por uma fórmula diferente da que o player usa
}

const TEST_COLOR = [192, 16, 48]; // um vermelho: é onde a troca de fórmula mais aparece

export async function probeEncoder(config: VideoEncoderConfig): Promise<EncoderQuirks> {
  const { width, height, framerate = 30 } = config;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;
  const chunks: EncodedVideoChunk[] = [];
  let decoderConfig: VideoDecoderConfig | undefined;
  let failure: Error | null = null;
  const fail = (error: Error) => (failure = error);

  const encoder = new VideoEncoder({
    output(chunk, info) {
      chunks.push(chunk);
      decoderConfig ??= info?.decoderConfig;
    },
    error: fail,
  });
  encoder.configure(config);
  for (let i = 0; i < 10; i++) {
    context.fillStyle = `rgb(${TEST_COLOR.join()})`;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#fff';
    context.fillRect(i * 40, i * 40, 200, 200); // algo se movendo, para haver o que prever
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / framerate) });
    encoder.encode(frame, { keyFrame: i === 0 });
    frame.close();
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;

  const first = new Uint8Array(chunks[0].byteLength);
  chunks[0].copyTo(first);
  // a ficha do navegador pode estar com defeito: monta a partir do quadro, como no arquivo final
  const browserDescription = new Uint8Array(decoderConfig!.description as ArrayBuffer);
  const description = videoDescription({ description: browserDescription, samples: [{ data: first, key: true }] });
  const reorders = chunks.some((chunk, i) => i > 0 && chunk.timestamp < chunks[i - 1].timestamp);
  const inBandHeaders = description !== browserDescription;

  // A cor só se confere decodificando, a parte que mais varia entre versões. Se ela falhar, vale o
  // resto do teste: quem já mostrou outro defeito também recebe a conversão própria
  const wrongColor = await hasWrongColor({ ...decoderConfig!, description }, chunks[0], canvas).catch(error => {
    console.warn('não deu para conferir a cor do compressor:', error);
    return reorders || inBandHeaders;
  });
  return { reorders, inBandHeaders, wrongColor };
}

// decodifica o primeiro quadro e compara o vermelho com o que foi desenhado
async function hasWrongColor(config: VideoDecoderConfig, chunk: EncodedVideoChunk, canvas: OffscreenCanvas) {
  const context = canvas.getContext('2d')!;
  let pixel: Uint8ClampedArray | null = null;
  let failure: Error | null = null;
  const decoder = new VideoDecoder({
    output(frame) {
      context.drawImage(frame, 0, 0);
      pixel = context.getImageData(canvas.width - 20, canvas.height - 20, 1, 1).data; // longe do quadrado branco
      frame.close();
    },
    error: error => (failure = error),
  });
  decoder.configure(config);
  decoder.decode(chunk);
  await decoder.flush();
  decoder.close();
  if (failure || !pixel) throw failure ?? new Error('nenhum quadro decodificado');
  const decoded: Uint8ClampedArray = pixel;
  return TEST_COLOR.some((value, channel) => Math.abs(decoded[channel] - value) > 12);
}
