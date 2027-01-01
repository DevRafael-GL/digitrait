// O que roda dentro do worker do vídeo: desenha os quadros num canvas próprio, comprime e monta o MP4.
// O desenho é o mesmo da página (renderizador.js), importado aqui.
import type { PedidoAoWorker } from './tipos.ts';
import { criarRenderizador } from './renderizador.ts';
import { criarMp4, type Amostra, type SomDoMp4 } from './mp4.ts';

onmessage = async ({ data }: MessageEvent<PedidoAoWorker>) => {
  try {
    postMessage({ blob: await gerar(data) });
  } catch (erro) {
    postMessage({ erro: String((erro as Error)?.message ?? erro) });
  }
};

// o que o VideoEncoder e o AudioEncoder têm em comum
interface Codificador<F> extends EventTarget {
  configure(formato: F): void;
  readonly encodeQueueSize: number;
  flush(): Promise<void>;
  close(): void;
}
interface Avisos {
  output(
    pedaco: EncodedVideoChunk | EncodedAudioChunk,
    info?: { decoderConfig?: { description?: AllowSharedBufferSource } },
  ): void;
  error(erro: Error): void;
}
interface Saida<C> {
  amostras: Amostra[];
  descricao: Uint8Array | null;
  falha: Error | null;
  codificador: C;
  folga(limite: number): Promise<void>;
  terminar(): Promise<void>;
}

// Cria um compressor que guarda o que sai; devolve também a lista e a ficha do formato
function compressor<F, C extends Codificador<F>>(Tipo: new (avisos: Avisos) => C, formato: F) {
  const saida = { amostras: [], descricao: null, falha: null } as unknown as Saida<C>;
  let ultimo = -Infinity;
  let acordar: (valor?: unknown) => void = () => {};
  saida.codificador = new Tipo({
    output(pedaco, info) {
      const ficha = info?.decoderConfig?.description;
      if (ficha)
        saida.descricao = new Uint8Array(
          ArrayBuffer.isView(ficha)
            ? (ficha.buffer.slice(ficha.byteOffset, ficha.byteOffset + ficha.byteLength) as ArrayBuffer)
            : (ficha.slice(0) as ArrayBuffer),
        );
      const dados = new Uint8Array(pedaco.byteLength);
      pedaco.copyTo(dados);
      // o MP4 daqui supõe os quadros na ordem em que são mostrados
      if (pedaco.timestamp < ultimo) saida.falha = new Error('quadros fora de ordem');
      ultimo = pedaco.timestamp;
      saida.amostras.push({ dados, chave: pedaco.type === 'key' });
    },
    error(erro) {
      saida.falha = erro;
      acordar();
    }, // depois de um erro a fila não anda mais
  });
  saida.codificador.configure(formato);
  // espera a fila esvaziar um pouco, para a memória não encher
  saida.folga = async (limite: number) => {
    while (saida.codificador.encodeQueueSize > limite && !saida.falha) {
      await new Promise<unknown>(ok => {
        acordar = ok;
        saida.codificador.addEventListener('dequeue', ok, { once: true });
      });
    }
    if (saida.falha) throw saida.falha;
  };
  saida.terminar = async () => {
    await saida.codificador.flush();
    if (saida.falha) throw saida.falha;
    saida.codificador.close();
  };
  return saida;
}

async function gerar({ formato, formatoDoSom, particulas, tira, quadros, pcm }: PedidoAoWorker) {
  const { width, height, framerate } = formato;
  const tela = new OffscreenCanvas(width, height);
  const renderizador = criarRenderizador(tela);
  if (!renderizador) throw new Error('sem WebGL 2 no worker');
  renderizador.definirCaracteres(...tira);
  renderizador.carregar(particulas);

  const imagem = compressor(VideoEncoder, formato);
  for (let i = 0; i < quadros.length; i++) {
    renderizador.desenhar(quadros[i]);
    const quadro = new VideoFrame(tela, {
      timestamp: Math.round((i * 1e6) / framerate),
      duration: Math.round(1e6 / framerate),
    });
    imagem.codificador.encode(quadro, { keyFrame: i % (framerate * 2) === 0 });
    quadro.close();
    await imagem.folga(4);
    if (i % 5 === 0) postMessage({ feito: (i + 1) / quadros.length });
  }
  await imagem.terminar();

  let som: SomDoMp4 | null = null;
  if (pcm) {
    const audio = compressor(AudioEncoder, formatoDoSom);
    const { sampleRate: taxa, numberOfChannels: canais } = formatoDoSom;
    for (let i = 0; i < pcm[0].length; i += 4096) {
      const quantos = Math.min(4096, pcm[0].length - i);
      const dados = new Float32Array(quantos * canais); // um canal depois do outro
      pcm.forEach((canal, c) => dados.set(canal.subarray(i, i + quantos), c * quantos));
      const amostra = new AudioData({
        format: 'f32-planar',
        sampleRate: taxa,
        numberOfFrames: quantos,
        numberOfChannels: canais,
        timestamp: Math.round((i * 1e6) / taxa),
        data: dados,
      });
      audio.codificador.encode(amostra);
      amostra.close();
      await audio.folga(16);
    }
    await audio.terminar();
    som = {
      taxa,
      canais,
      bitrate: formatoDoSom.bitrate!,
      amostras: audio.amostras,
      descricao: audio.descricao ?? new Uint8Array([0x11, 0x90]), // AAC-LC, 48 kHz, estéreo
    };
  }
  return criarMp4(
    { largura: width, altura: height, fps: framerate, descricao: imagem.descricao!, amostras: imagem.amostras },
    som,
  );
}
