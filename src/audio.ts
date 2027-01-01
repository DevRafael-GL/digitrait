// Faz o retrato reagir a uma música. Este arquivo só toca e "escuta" o som:
// devolve três níveis de 0 a 1 (grave, médio e agudo). Quem desenha não sabe de onde eles vêm.
import type { Som, Trecho } from './tipos.ts';
import { manterNoTrecho, trecho, musica } from './musica.ts';

// A posição na lista é o número que o shader recebe
export type SoundStyleId = 'pulse' | 'equalizer' | 'rings';
export const ESTILOS_DE_SOM: { id: SoundStyleId; label: string }[] = [
  { id: 'pulse', label: 'Pulso' },
  { id: 'equalizer', label: 'Equalizador' },
  { id: 'rings', label: 'Anéis' },
];

const BARRAS = 16; // faixas do equalizador, dos graves aos agudos
const ANEIS = 4; // quantos anéis podem estar abertos ao mesmo tempo
const VIDA_DO_ANEL = 2; // segundos

// faixas de frequência, em hertz
const FAIXAS = [
  [40, 160],
  [300, 2000],
  [4000, 10000],
];

interface Escuta {
  som: number[];
  media: number[];
  barras: Float32Array;
  inicioDosAneis: number[];
  proximoAnel: number;
  naBatida: boolean;
  presenca: number;
}

// o que `ouvir` precisa de um analisador: serve o do navegador e o de reserva
interface Analisador {
  readonly context: BaseAudioContext;
  readonly frequencyBinCount: number;
  getByteFrequencyData(destino: Uint8Array<ArrayBuffer>): void;
}

// o que já foi ouvido: há um para a música tocando e outro a cada análise para o GIF
const criarEscuta = (): Escuta => ({
  som: [0, 0, 0], // o que o desenho usa
  media: [0, 0, 0], // volume habitual de cada faixa, para destacar as batidas
  barras: new Float32Array(BARRAS),
  inicioDosAneis: new Array(ANEIS).fill(-Infinity), // em segundos
  proximoAnel: 0,
  naBatida: false,
  presenca: 0, // vai de 0 a 1 quando a música toca, para o efeito entrar e sair suave
});

const aoVivo = criarEscuta();
export let arquivoDaMusica: Blob | null = null;
let analisador: AnalyserNode | null = null;
let saidaParaGravar: MediaStreamAudioDestinationNode | null = null; // cópia do som que vai para o vídeo

function criarAnalisador(contexto: BaseAudioContext) {
  const novo = contexto.createAnalyser();
  novo.fftSize = 1024;
  novo.smoothingTimeConstant = 0.6;
  return novo;
}

export const temAudio = () => !!musica.src;

// Só pode ser criado depois de um clique: é uma regra dos navegadores
function prepararAnalise() {
  if (!analisador) {
    const contexto = new AudioContext();
    analisador = criarAnalisador(contexto);
    const fonte = contexto.createMediaElementSource(musica);
    fonte.connect(analisador);
    analisador.connect(contexto.destination); // sem isto a música não sai nas caixas
    saidaParaGravar = contexto.createMediaStreamDestination();
    analisador.connect(saidaParaGravar);
  }
  (analisador.context as AudioContext).resume();
}

export function carregarAudio(arquivo: Blob) {
  if (!arquivo) return;
  prepararAnalise();
  if (musica.src) URL.revokeObjectURL(musica.src);
  musica.src = URL.createObjectURL(arquivo);
  arquivoDaMusica = arquivo;
  aoVivo.media.fill(0);
  tocar();
}

export function removerAudio() {
  musica.pause();
  if (musica.src) URL.revokeObjectURL(musica.src);
  musica.removeAttribute('src');
  arquivoDaMusica = null;
  musica.load();
}

export function tocar() {
  prepararAnalise();
  musica.play().catch(() => {}); // arquivo inválido: o evento "error" avisa
}

// A faixa de som a gravar no vídeo. Lista vazia se não há música tocando
export const trilhaDaMusica = () => (saidaParaGravar && !musica.paused ? saidaParaGravar.stream.getAudioTracks() : []);

// volume de 0 a 1 entre duas frequências
function volumeDaFaixa(amostras: Uint8Array, taxa: number, de: number, ate: number) {
  const hertzPorPosicao = taxa / (amostras.length * 2);
  const primeira = Math.round(de / hertzPorPosicao);
  const ultima = Math.max(Math.round(ate / hertzPorPosicao), primeira);
  let soma = 0;
  for (let p = primeira; p <= ultima; p++) soma += amostras[p];
  return soma / (ultima - primeira + 1) / 255;
}

// quantos segundos tem cada anel no instante `agora`
const idadesDosAneis = (escuta: Escuta, agora: number) =>
  escuta.inicioDosAneis.map(inicio => Math.min(agora - inicio, VIDA_DO_ANEL));

// Atualiza o estado com o som do instante `agora` (em segundos)
function ouvir(escuta: Escuta, fonte: Analisador, agora: number, tocando: boolean) {
  const amostras = new Uint8Array(fonte.frequencyBinCount);
  fonte.getByteFrequencyData(amostras);
  const volumeEntre = (de: number, ate: number) =>
    tocando ? volumeDaFaixa(amostras, fonte.context.sampleRate, de, ate) : 0;
  const { som, media, barras, inicioDosAneis } = escuta;

  // equalizador: faixas cada vez mais largas, como o ouvido percebe, de 40 Hz a 10 kHz
  for (let i = 0; i < BARRAS; i++) {
    const volume = volumeEntre(40 * 250 ** (i / BARRAS), 40 * 250 ** ((i + 1) / BARRAS));
    barras[i] = Math.max(volume ** 1.5, barras[i] * 0.9);
    if (barras[i] < 0.005) barras[i] = 0;
  }

  // anéis: um novo quando o grave salta acima do habitual
  const salto = volumeEntre(...(FAIXAS[0] as [number, number])) - media[0];
  const ultimoAnel = inicioDosAneis[(escuta.proximoAnel + ANEIS - 1) % ANEIS];
  if (salto > 0.08 && !escuta.naBatida && agora - ultimoAnel > 0.2) {
    inicioDosAneis[escuta.proximoAnel] = agora;
    escuta.proximoAnel = (escuta.proximoAnel + 1) % ANEIS;
  }
  escuta.naBatida = salto > 0.04; // espera o grave baixar antes de contar outra batida

  escuta.presenca += ((tocando ? 1 : 0) - escuta.presenca) * 0.08;
  if (escuta.presenca < 0.005) escuta.presenca = 0;

  FAIXAS.forEach(([de, ate], i) => {
    const volume = volumeEntre(de, ate);
    // o que passa do habitual é a batida; um pouco do volume mantém o retrato vivo
    const nivel = Math.min(Math.max((volume - media[i]) * 4 + volume * 0.4, 0), 1);
    media[i] += (volume - media[i]) * 0.04;
    som[i] = Math.max(nivel, som[i] * 0.88); // sobe na hora e desce devagar
    if (som[i] < 0.005) som[i] = 0;
  });
}

// O retrato do que se ouve num instante, no formato que o desenho usa
const fotografarEscuta = (escuta: Escuta, agora: number): Som => ({
  som: [...escuta.som],
  barras: escuta.barras.slice(),
  aneis: idadesDosAneis(escuta, agora),
  presenca: escuta.presenca,
});

export const escutaAoVivo = () => fotografarEscuta(aoVivo, performance.now() / 1000);

// Lê o som deste instante. Devolve true enquanto o retrato precisar ser redesenhado
export function atualizarSom() {
  if (!analisador) return false;
  manterNoTrecho(); // definido em musica.ts; aqui é conferido a cada quadro, sem atraso
  const agora = performance.now() / 1000;
  ouvir(aoVivo, analisador, agora, !musica.paused);
  return (
    !musica.paused ||
    aoVivo.presenca > 0 ||
    aoVivo.som.some(Boolean) ||
    idadesDosAneis(aoVivo, agora).some(idade => idade < VIDA_DO_ANEL)
  );
}

// O Firefox não sabe pausar a análise sem tocar (OfflineAudioContext.suspend). Para ele, este
// analisador faz as contas do AnalyserNode direto nas amostras do som, como a especificação
// do Web Audio descreve: janela de Blackman, FFT, suavização e decibéis convertidos em bytes.
function criarAnalisadorDeReserva(
  contexto: BaseAudioContext,
  som: AudioBuffer,
  parte: Trecho,
  { fftSize, smoothingTimeConstant, minDecibels, maxDecibels }: AnalyserNode,
) {
  const taxa = som.sampleRate;
  const canais = Array.from({ length: som.numberOfChannels }, (_, c) => som.getChannelData(c));
  const inicio = Math.round(parte.inicio * taxa);
  const tamanho = Math.max(Math.min(Math.round(parte.fim * taxa), som.length) - inicio, 1);
  const janela = Float32Array.from(
    { length: fftSize },
    (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / fftSize) + 0.08 * Math.cos((4 * Math.PI * i) / fftSize),
  );
  const suave = new Float32Array(fftSize / 2);
  const real = new Float32Array(fftSize),
    imaginario = new Float32Array(fftSize);
  let fim = 0; // até qual amostra já foi ouvido

  return {
    context: contexto,
    frequencyBinCount: fftSize / 2,
    ouvirAte(amostra: number) {
      fim = amostra;
    },
    getByteFrequencyData(destino: Uint8Array) {
      // as últimas `fftSize` amostras, em mono; antes do começo é silêncio, e o trecho se repete
      for (let i = 0; i < fftSize; i++) {
        const n = fim - fftSize + i;
        let valor = 0;
        if (n >= 0) for (const canal of canais) valor += canal[inicio + (n % tamanho)];
        real[i] = (valor / canais.length) * janela[i];
        imaginario[i] = 0;
      }
      transformarFourier(real, imaginario);
      for (let k = 0; k < fftSize / 2; k++) {
        const forca = Math.hypot(real[k], imaginario[k]) / fftSize;
        suave[k] = smoothingTimeConstant * suave[k] + (1 - smoothingTimeConstant) * forca;
        const decibeis = 20 * Math.log10(suave[k]);
        destino[k] = Math.min(Math.max((255 / (maxDecibels - minDecibels)) * (decibeis - minDecibels), 0), 255);
      }
    },
  };
}

// Transformada rápida de Fourier, no próprio lugar (o tamanho precisa ser uma potência de 2)
function transformarFourier(real: Float32Array, imaginario: Float32Array) {
  const total = real.length;
  for (let i = 1, j = 0; i < total; i++) {
    // reordena as amostras pelos bits invertidos
    let bit = total >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginario[i], imaginario[j]] = [imaginario[j], imaginario[i]];
    }
  }
  for (let bloco = 2; bloco <= total; bloco *= 2) {
    const angulo = (-2 * Math.PI) / bloco;
    for (let i = 0; i < total; i += bloco) {
      for (let k = 0; k < bloco / 2; k++) {
        const cos = Math.cos(angulo * k),
          sen = Math.sin(angulo * k);
        const a = i + k,
          b = a + bloco / 2;
        const r = real[b] * cos - imaginario[b] * sen;
        const m = real[b] * sen + imaginario[b] * cos;
        real[b] = real[a] - r;
        imaginario[b] = imaginario[a] - m;
        real[a] += r;
        imaginario[a] += m;
      }
    }
  }
}

// Ouve o trecho sem tocar, mais rápido que o tempo real, e anota o som a cada 1/60 s
// (o mesmo ritmo da tela). Devolve uma função: instante em segundos → o que se ouve
export async function analisarTrecho(segundos: number, arquivo = arquivoDaMusica, parte: Trecho = { ...trecho }) {
  const PASSO = 1 / 60;
  const contexto = new OfflineAudioContext(1, Math.ceil(segundos * 44100), 44100);
  const fonte = contexto.createBufferSource();
  fonte.buffer = await contexto.decodeAudioData(await arquivo!.arrayBuffer());
  // como na reprodução: começa no início do trecho e repete só ele
  Object.assign(fonte, { loop: true, loopStart: parte.inicio, loopEnd: Math.min(parte.fim, fonte.buffer.duration) });
  const leitor = criarAnalisador(contexto);
  fonte.connect(leitor);
  leitor.connect(contexto.destination);

  const escuta = criarEscuta();
  const quadros: Som[] = [];
  const anotar = (n: number, analisado: Analisador) => {
    ouvir(escuta, analisado, n * PASSO, true);
    quadros.push(fotografarEscuta(escuta, n * PASSO));
  };
  if (contexto.suspend) {
    for (let n = 1; n * PASSO < segundos; n++) {
      contexto.suspend(n * PASSO).then(() => {
        anotar(n, leitor);
        contexto.resume();
      });
    }
    fonte.start(0, parte.inicio);
    await contexto.startRendering();
  } else {
    const reserva = criarAnalisadorDeReserva(
      contexto,
      fonte.buffer,
      { inicio: parte.inicio, fim: fonte.loopEnd },
      leitor,
    );
    for (let n = 1; n * PASSO < segundos; n++) {
      // o navegador pausa em blocos de 128 amostras: paramos nos mesmos pontos que ele
      reserva.ouvirAte(Math.ceil(Math.floor(n * PASSO * contexto.sampleRate) / 128) * 128);
      anotar(n, reserva);
    }
  }
  return (instante: number) => quadros[Math.min(Math.floor(instante / PASSO), quadros.length - 1)];
}

// O som do trecho, repetido até completar `segundos`: os dois canais, para a trilha do vídeo
export async function cortarSom(arquivo: Blob, parte: Trecho, segundos: number, taxa: number) {
  const som = await new OfflineAudioContext(2, 1, taxa).decodeAudioData(await arquivo.arrayBuffer());
  const inicio = Math.round(parte.inicio * taxa);
  const tamanho = Math.max(Math.min(Math.round(parte.fim * taxa), som.length) - inicio, 1);
  return [0, 1].map(c => {
    const origem = som.getChannelData(Math.min(c, som.numberOfChannels - 1)); // mono vale para os dois
    const canal = new Float32Array(Math.round(segundos * taxa));
    for (let i = 0; i < canal.length; i += tamanho) {
      canal.set(origem.subarray(inicio, inicio + Math.min(tamanho, canal.length - i)), i);
    }
    return canal;
  });
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  musica.loop = true;
}
