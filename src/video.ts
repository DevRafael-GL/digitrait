// Baixar vídeo sem travar o uso: os quadros são desenhados e comprimidos num Web Worker
// (uma segunda linha de execução, com o próprio canvas), sem depender do relógio.
// Onde o navegador não der conta, vale a gravação da tela (salvarVideo, em exportar.ts).
import type { Quadro, Tira } from './tipos.ts';
import {
  retrato,
  DURACAO,
  blocoDaMensagem,
  visaoGeral,
  vistaDaMensagem,
  aparencia,
  argumentosDaTira,
  tamanhoDoCirculo,
  aviso,
  exportando,
  gravando,
  somParaDesenho,
} from './app.ts';
import { temAudio, musica, arquivoDaMusica, analisarTrecho, cortarSom } from './audio.ts';
import { $ } from './dom.ts';
import { TEMPO_FINAL, TEMPO_DA_REVELACAO, exportar, salvarVideo, baixar } from './exportar.ts';
import { duracaoDoTrecho, trecho } from './corte.ts';

const QUADROS_POR_SEGUNDO = 30;
export type Qualidade = 'padrao' | 'alta' | 'maxima';
// `lado` é o menor lado do vídeo e `maior` o teto do outro. O ganho vem da resolução: a
// 1080 px cada número tem poucos pixels e vira um borrão. O codec diz o tamanho que aceita.
export const QUALIDADES_DO_VIDEO = {
  padrao: { lado: 1080, maior: 1920, bitrate: 12e6, codec: 'avc1.640028' },
  alta: { lado: 1440, maior: 2560, bitrate: 30e6, codec: 'avc1.640033' },
  maxima: { lado: 2160, maior: 3840, bitrate: 60e6, codec: 'avc1.640033' },
};
const FORMATO_DO_SOM: AudioEncoderConfig & { sampleRate: number } = {
  codec: 'mp4a.40.2',
  sampleRate: 48000,
  numberOfChannels: 2,
  bitrate: 128000,
};

interface Trabalho {
  worker: Worker | null;
}
export let trabalho: Trabalho | null = null; // o vídeo sendo gerado agora (um por vez)
let usarGravacao = false; // o segundo plano falhou: o próximo pedido grava a tela

const formatoDaImagem = (largura: number, altura: number, { codec, bitrate }: { codec: string; bitrate: number }) => ({
  codec,
  width: largura,
  height: altura,
  bitrate,
  framerate: QUADROS_POR_SEGUNDO,
  latencyMode: 'quality' as const,
  avc: { format: 'avc' as const },
});

// ---------- Na página ----------
// Tamanho do vídeo: o lado menor como a qualidade pede, sem o maior passar do teto (sempre pares)
function tamanhoDoVideo({ lado: menor, maior }: { lado: number; maior: number }) {
  const { largura, altura } = retrato!;
  const escala = Math.min(menor / Math.min(largura, altura), maior / Math.max(largura, altura));
  const par = (lado: number) => Math.round((lado * escala) / 2) * 2;
  return [par(largura), par(altura)];
}

// Quanto o vídeo vai durar, em ms (a janela Baixar também mostra)
export function tempoDoVideo() {
  const comSom = temAudio() && !musica.paused;
  const escolhida = $<HTMLSelectElement>('duracao-video').value;
  const semSom = DURACAO + TEMPO_FINAL;
  const revelacaoNoFim = blocoDaMensagem ? TEMPO_DA_REVELACAO : 0;
  const segundos = escolhida === 'trecho' ? duracaoDoTrecho() : Number(escolhida);
  const antesDoFim = comSom ? Math.max(segundos * 1000 - revelacaoNoFim, semSom) : semSom;
  return { comSom, antesDoFim, duracao: antesDoFim + revelacaoNoFim };
}

// Tudo que o vídeo usa é copiado no clique: daí em diante, mexer na página não o altera
function anotarPedido() {
  const { comSom, antesDoFim, duracao } = tempoDoVideo();

  // a câmera e a revelação andam como na tela, que dá dois passos para cada quadro do vídeo
  const camera = visaoGeral();
  const destino = blocoDaMensagem && vistaDaMensagem();
  let revelar = 0;
  const base = { ...aparencia(), margem: temAudio(), alcanceMouse: 0, forcaMouse: 0 };
  const quadros: Quadro[] = [];
  for (let i = 0; i < Math.ceil((duracao * QUADROS_POR_SEGUNDO) / 1000); i++) {
    const ms = (i * 1000) / QUADROS_POR_SEGUNDO;
    if (destino && ms >= antesDoFim) {
      for (let passo = 0; passo < 2; passo++) {
        for (const k of ['x', 'y', 'zoom'] as const) camera[k] += (destino[k] - camera[k]) * 0.06;
        revelar += (1 - revelar) * 0.05;
      }
    }
    quadros.push({ ...base, progresso: Math.min(ms / DURACAO, 1), tempo: ms / 1000, camera: { ...camera }, revelar });
  }

  const qualidade = QUALIDADES_DO_VIDEO[$<HTMLSelectElement>('qualidade-video').value as Qualidade];
  const [largura, altura] = tamanhoDoVideo(qualidade);
  return {
    quadros,
    formato: formatoDaImagem(largura, altura, qualidade),
    acimaDoPadrao: qualidade !== QUALIDADES_DO_VIDEO.padrao,
    particulas: {
      largura: retrato!.largura,
      altura: retrato!.altura,
      total: retrato!.total,
      atributos: structuredClone(retrato!.atributos),
    },
    tira: [...argumentosDaTira!] as Tira,
    musica: comSom
      ? {
          arquivo: arquivoDaMusica,
          parte: { ...trecho },
          segundos: duracao / 1000,
          estilo: $<HTMLSelectElement>('estilo-som').selectedIndex,
          intensidade: Number($('intensidade').value),
          circulo: tamanhoDoCirculo(),
        }
      : null,
  };
}

async function daConta(pedido: ReturnType<typeof anotarPedido>) {
  if (usarGravacao || !window.Worker || !window.OffscreenCanvas || !window.VideoEncoder) return false;
  if (pedido.musica && !window.AudioEncoder) return false;
  const imagem = await VideoEncoder.isConfigSupported(pedido.formato);
  const som = !pedido.musica || (await AudioEncoder.isConfigSupported(FORMATO_DO_SOM));
  return imagem.supported && (som === true || som.supported);
}

function mostrarAndamento(etapa: string, feito?: number) {
  $('video-andamento').hidden = false;
  $('video-etapa').textContent = etapa;
  if (feito === undefined)
    $<HTMLProgressElement>('video-progresso').removeAttribute('value'); // barra em espera
  else $<HTMLProgressElement>('video-progresso').value = feito;
}

function terminarTrabalho(mensagem: string) {
  trabalho!.worker?.terminate();
  trabalho = null;
  $('video-andamento').hidden = true;
  $('video').disabled = false;
  aviso(mensagem);
}

async function gerarVideo() {
  if (!retrato || trabalho || exportando || gravando) return;
  const atual: Trabalho = (trabalho = { worker: null });
  const cancelado = () => trabalho !== atual;
  $('video').disabled = true;
  try {
    const pedido = anotarPedido();
    mostrarAndamento('Preparando o vídeo...');
    const suportado = await daConta(pedido);
    if (cancelado()) return;
    if (!suportado && pedido.acimaDoPadrao && !usarGravacao) {
      return terminarTrabalho('Este navegador não gera o vídeo nessa qualidade. Escolha a Padrão.');
    }
    if (!suportado) {
      usarGravacao = false;
      terminarTrabalho('');
      return exportar(salvarVideo);
    }
    let pcm: Float32Array<ArrayBuffer>[] | null = null;
    if (pedido.musica) {
      mostrarAndamento('Analisando a música...');
      const { arquivo, parte, segundos, estilo, intensidade, circulo } = pedido.musica;
      const escutado = await analisarTrecho(segundos, arquivo, parte);
      pcm = await cortarSom(arquivo!, parte, segundos, FORMATO_DO_SOM.sampleRate);
      for (const quadro of pedido.quadros)
        quadro.musica = somParaDesenho(escutado(quadro.tempo!), estilo, intensidade, circulo);
    }
    if (cancelado()) return;
    mostrarAndamento('Gerando o vídeo: 0%', 0);
    atual.worker = new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module' });
    const blob = await new Promise<Blob>((ok, falhou) => {
      atual.worker!.onmessage = ({ data }) => {
        if (data.blob) ok(data.blob);
        else if (data.erro) falhou(new Error(data.erro));
        else mostrarAndamento(`Gerando o vídeo: ${Math.round(data.feito * 100)}%`, data.feito);
      };
      atual.worker!.onerror = e => falhou(new Error(e.message));
      // o arquivo da música fica aqui: o worker recebe o som já cortado, em pcm
      atual.worker!.postMessage({ ...pedido, musica: undefined, formatoDoSom: FORMATO_DO_SOM, pcm });
    });
    baixar(blob, 'digitrait.mp4');
    terminarTrabalho('Vídeo gerado. Veja os downloads do navegador.');
  } catch (erro) {
    if (cancelado()) return;
    console.error(erro);
    usarGravacao = true;
    terminarTrabalho('Não deu para gerar o vídeo em segundo plano. Clique de novo para gravar pela tela.');
  }
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  $('video').addEventListener('click', gerarVideo);
  $('video-cancelar').addEventListener('click', () => {
    if (trabalho) terminarTrabalho('Vídeo cancelado.');
  });
}
