// Faz o retrato reagir a uma música. Este arquivo só toca e "escuta" o som:
// devolve três níveis de 0 a 1 (grave, médio e agudo). Quem desenha não sabe de onde eles vêm.

// faixas de frequência, em hertz
const FAIXAS = [[40, 160], [300, 2000], [4000, 10000]];

const musica = new Audio();
musica.loop = true;

const som = [0, 0, 0];   // o que o desenho usa
const media = [0, 0, 0]; // volume habitual de cada faixa, para destacar as batidas
let analisador = null;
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

function tocar() {
  prepararAnalise();
  musica.play().catch(() => {}); // arquivo inválido: o evento "error" avisa
}

// Lê o som deste instante. Devolve true enquanto o retrato precisar ser redesenhado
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

// Lê o som deste instante. Devolve true enquanto o retrato precisar ser redesenhado
function atualizarSom() {
  if (!analisador) return false;
  analisador.getByteFrequencyData(amostras);

  FAIXAS.forEach(([de, ate], i) => {
    const volume = volumeDaFaixa(de, ate);
    // o que passa do habitual é a batida; um pouco do volume mantém o retrato vivo
    const nivel = Math.min(Math.max((volume - media[i]) * 4 + volume * 0.4, 0), 1);
    media[i] += (volume - media[i]) * 0.04;
    som[i] = Math.max(nivel, som[i] * 0.88); // sobe na hora e desce devagar
    if (som[i] < 0.005) som[i] = 0;
  });
  return !musica.paused || som.some(Boolean);
}
