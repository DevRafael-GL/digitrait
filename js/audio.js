// Faz o retrato reagir a uma música. Este arquivo só toca e "escuta" o som:
// devolve três níveis de 0 a 1 (grave, médio e agudo). Quem desenha não sabe de onde eles vêm.

// A posição na lista é o número que o shader recebe
const ESTILOS_DE_SOM = ['Pulso', 'Equalizador', 'Anéis'];

const BARRAS = 16;      // faixas do equalizador, dos graves aos agudos
const ANEIS = 4;        // quantos anéis podem estar abertos ao mesmo tempo
const VIDA_DO_ANEL = 2; // segundos

// faixas de frequência, em hertz
const FAIXAS = [[40, 160], [300, 2000], [4000, 10000]];

const musica = new Audio();
musica.loop = true;

const som = [0, 0, 0];   // o que o desenho usa
const media = [0, 0, 0]; // volume habitual de cada faixa, para destacar as batidas
const barras = new Float32Array(BARRAS);
const inicioDosAneis = new Array(ANEIS).fill(-Infinity); // em segundos
let proximoAnel = 0;
let naBatida = false;
let presenca = 0; // vai de 0 a 1 quando a música toca, para o efeito entrar e sair suave
let analisador = null;
let saidaParaGravar = null; // cópia do som que vai para o vídeo
let amostras = null;

const temAudio = () => !!musica.src;

// Só pode ser criado depois de um clique: é uma regra dos navegadores
function prepararAnalise() {
  if (!analisador) {
    const contexto = new AudioContext();
    analisador = contexto.createAnalyser();
    analisador.fftSize = 1024;
    analisador.smoothingTimeConstant = 0.6;
    amostras = new Uint8Array(analisador.frequencyBinCount);
    const fonte = contexto.createMediaElementSource(musica);
    fonte.connect(analisador);
    analisador.connect(contexto.destination); // sem isto a música não sai nas caixas
    saidaParaGravar = contexto.createMediaStreamDestination();
    analisador.connect(saidaParaGravar);
  }
  analisador.context.resume();
}

function carregarAudio(arquivo) {
  if (!arquivo) return;
  prepararAnalise();
  if (musica.src) URL.revokeObjectURL(musica.src);
  musica.src = URL.createObjectURL(arquivo);
  media.fill(0);
  tocar();
}

function removerAudio() {
  musica.pause();
  if (musica.src) URL.revokeObjectURL(musica.src);
  musica.removeAttribute('src');
  musica.load();
}

function tocar() {
  prepararAnalise();
  musica.play().catch(() => {}); // arquivo inválido: o evento "error" avisa
}

// Lê o som deste instante. Devolve true enquanto o retrato precisar ser redesenhado
// A faixa de som a gravar no vídeo. Lista vazia se não há música tocando
const trilhaDaMusica = () => (saidaParaGravar && !musica.paused ? saidaParaGravar.stream.getAudioTracks() : []);

// volume de 0 a 1 entre duas frequências
function volumeDaFaixa(de, ate) {
  if (musica.paused) return 0;
  const hertzPorPosicao = analisador.context.sampleRate / analisador.fftSize;
  const primeira = Math.round(de / hertzPorPosicao);
  const ultima = Math.max(Math.round(ate / hertzPorPosicao), primeira);
  let soma = 0;
  for (let p = primeira; p <= ultima; p++) soma += amostras[p];
  return soma / (ultima - primeira + 1) / 255;
}

// quantos segundos tem cada anel
const idadesDosAneis = () => inicioDosAneis.map(inicio => Math.min(performance.now() / 1000 - inicio, VIDA_DO_ANEL));

function atualizarSom() {
  if (!analisador) return false;
  manterNoTrecho(); // definido em corte.js; aqui é conferido a cada quadro, sem atraso
  analisador.getByteFrequencyData(amostras);

  // equalizador: faixas cada vez mais largas, como o ouvido percebe, de 40 Hz a 10 kHz
  for (let i = 0; i < BARRAS; i++) {
    const volume = volumeDaFaixa(40 * 250 ** (i / BARRAS), 40 * 250 ** ((i + 1) / BARRAS));
    barras[i] = Math.max(volume ** 1.5, barras[i] * 0.9);
    if (barras[i] < 0.005) barras[i] = 0;
  }

  // anéis: um novo quando o grave salta acima do habitual
  const grave = volumeDaFaixa(...FAIXAS[0]);
  const salto = grave - media[0];
  const agora = performance.now() / 1000;
  const ultimoAnel = inicioDosAneis[(proximoAnel + ANEIS - 1) % ANEIS];
  if (salto > 0.08 && !naBatida && agora - ultimoAnel > 0.2) {
    inicioDosAneis[proximoAnel] = agora;
    proximoAnel = (proximoAnel + 1) % ANEIS;
  }
  naBatida = salto > 0.04; // espera o grave baixar antes de contar outra batida

  presenca += ((musica.paused ? 0 : 1) - presenca) * 0.08;
  if (presenca < 0.005) presenca = 0;

  FAIXAS.forEach(([de, ate], i) => {
    const volume = volumeDaFaixa(de, ate);
    // o que passa do habitual é a batida; um pouco do volume mantém o retrato vivo
    const nivel = Math.min(Math.max((volume - media[i]) * 4 + volume * 0.4, 0), 1);
    media[i] += (volume - media[i]) * 0.04;
    som[i] = Math.max(nivel, som[i] * 0.88); // sobe na hora e desce devagar
    if (som[i] < 0.005) som[i] = 0;
  });
  return !musica.paused || presenca > 0 || som.some(Boolean)
    || idadesDosAneis().some(idade => idade < VIDA_DO_ANEL);
}
