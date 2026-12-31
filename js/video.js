// Baixar vídeo sem travar o uso: os quadros são desenhados e comprimidos num Web Worker
// (uma segunda linha de execução, com o próprio canvas), sem depender do relógio.
// Onde o navegador não der conta, vale a gravação da tela (salvarVideo, em exportar.js).

const QUADROS_POR_SEGUNDO = 30;
// `lado` é o menor lado do vídeo e `maior` o teto do outro. O ganho vem da resolução: a
// 1080 px cada número tem poucos pixels e vira um borrão. O codec diz o tamanho que aceita.
const QUALIDADES_DO_VIDEO = {
  padrao: { lado: 1080, maior: 1920, bitrate: 12e6, codec: 'avc1.640028' },
  alta:   { lado: 1440, maior: 2560, bitrate: 30e6, codec: 'avc1.640033' },
  maxima: { lado: 2160, maior: 3840, bitrate: 60e6, codec: 'avc1.640033' },
};
const FORMATO_DO_SOM = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 };

let trabalho = null;        // o vídeo sendo gerado agora (um por vez)
let usarGravacao = false;   // o segundo plano falhou: o próximo pedido grava a tela

const formatoDaImagem = (largura, altura, { codec, bitrate }) => ({
  codec, width: largura, height: altura, bitrate,
  framerate: QUADROS_POR_SEGUNDO, latencyMode: 'quality', avc: { format: 'avc' },
});

// ---------- O que roda dentro do worker ----------
// Esta função é copiada como texto para o worker: não use nada da página aqui dentro
function trabalhadorDeVideo() {
  onmessage = async ({ data }) => {
    try {
      postMessage({ blob: await gerar(data) });
    } catch (erro) {
      postMessage({ erro: String(erro?.message ?? erro) });
    }
  };

  // Cria um compressor que guarda o que sai; devolve também a lista e a ficha do formato
  function compressor(Tipo, formato) {
    const saida = { amostras: [], descricao: null, falha: null };
    let ultimo = -Infinity;
    let acordar = () => {};
    saida.codificador = new Tipo({
      output(pedaco, info) {
        const ficha = info?.decoderConfig?.description;
        if (ficha) saida.descricao = new Uint8Array(ArrayBuffer.isView(ficha) ? ficha.buffer.slice(ficha.byteOffset, ficha.byteOffset + ficha.byteLength) : ficha.slice(0));
        const dados = new Uint8Array(pedaco.byteLength);
        pedaco.copyTo(dados);
        // o MP4 daqui supõe os quadros na ordem em que são mostrados
        if (pedaco.timestamp < ultimo) saida.falha = new Error('quadros fora de ordem');
        ultimo = pedaco.timestamp;
        saida.amostras.push({ dados, chave: pedaco.type === 'key' });
      },
      error(erro) { saida.falha = erro; acordar(); }, // depois de um erro a fila não anda mais
    });
    saida.codificador.configure(formato);
    // espera a fila esvaziar um pouco, para a memória não encher
    saida.folga = async limite => {
      while (saida.codificador.encodeQueueSize > limite && !saida.falha) {
        await new Promise(ok => {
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

  async function gerar({ formato, formatoDoSom, particulas, tira, quadros, pcm }) {
    const { width, height, framerate } = formato;
    const tela = new OffscreenCanvas(width, height);
    const renderizador = criarRenderizador(tela);
    if (!renderizador) throw new Error('sem WebGL 2 no worker');
    renderizador.definirCaracteres(...tira);
    renderizador.carregar(particulas);

    const imagem = compressor(VideoEncoder, formato);
    for (let i = 0; i < quadros.length; i++) {
      renderizador.desenhar(quadros[i]);
      const quadro = new VideoFrame(tela, { timestamp: Math.round(i * 1e6 / framerate), duration: Math.round(1e6 / framerate) });
      imagem.codificador.encode(quadro, { keyFrame: i % (framerate * 2) === 0 });
      quadro.close();
      await imagem.folga(4);
      if (i % 5 === 0) postMessage({ feito: (i + 1) / quadros.length });
    }
    await imagem.terminar();

    let som = null;
    if (pcm) {
      const audio = compressor(AudioEncoder, formatoDoSom);
      const { sampleRate: taxa, numberOfChannels: canais } = formatoDoSom;
      for (let i = 0; i < pcm[0].length; i += 4096) {
        const quantos = Math.min(4096, pcm[0].length - i);
        const dados = new Float32Array(quantos * canais); // um canal depois do outro
        pcm.forEach((canal, c) => dados.set(canal.subarray(i, i + quantos), c * quantos));
        const amostra = new AudioData({ format: 'f32-planar', sampleRate: taxa, numberOfFrames: quantos, numberOfChannels: canais, timestamp: Math.round(i * 1e6 / taxa), data: dados });
        audio.codificador.encode(amostra);
        amostra.close();
        await audio.folga(16);
      }
      await audio.terminar();
      som = {
        taxa, canais, bitrate: formatoDoSom.bitrate, amostras: audio.amostras,
        descricao: audio.descricao ?? new Uint8Array([0x11, 0x90]), // AAC-LC, 48 kHz, estéreo
      };
    }
    return criarMp4({ largura: width, altura: height, fps: framerate, descricao: imagem.descricao, amostras: imagem.amostras }, som);
  }
}

// O worker é montado com o texto das funções da página. Assim o mesmo desenho serve aos
// dois, e funciona até abrindo o index.html com dois cliques (sem servidor).
function criarTrabalhador() {
  const codigo = [
    ...Object.entries({ SHADER_VERTICE, SHADER_PIXEL, SHADER_TELA_VERTICE, SHADER_TELA_PIXEL, SHADER_GRAO, MOVIMENTOS, CELULA, MARGEM_DA_ONDA, SEM_ANEIS })
      .map(([nome, valor]) => `const ${nome} = ${JSON.stringify(valor)};`),
    `const SEM_BARRAS = new Float32Array(${SEM_BARRAS.length});`,
    criarRenderizador, criarMp4, `(${trabalhadorDeVideo})();`,
  ].join('\n');
  const endereco = URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }));
  const worker = new Worker(endereco);
  setTimeout(() => URL.revokeObjectURL(endereco), 10000);
  return worker;
}

// ---------- Na página ----------
// Tamanho do vídeo: o lado menor como a qualidade pede, sem o maior passar do teto (sempre pares)
function tamanhoDoVideo({ lado: menor, maior }) {
  const { largura, altura } = retrato;
  const escala = Math.min(menor / Math.min(largura, altura), maior / Math.max(largura, altura));
  const par = lado => Math.round(lado * escala / 2) * 2;
  return [par(largura), par(altura)];
}

// Quanto o vídeo vai durar, em ms (a janela Baixar também mostra)
function tempoDoVideo() {
  const comSom = temAudio() && !musica.paused;
  const escolhida = $('duracao-video').value;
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
  const quadros = [];
  for (let i = 0; i < Math.ceil(duracao * QUADROS_POR_SEGUNDO / 1000); i++) {
    const ms = i * 1000 / QUADROS_POR_SEGUNDO;
    if (destino && ms >= antesDoFim) {
      for (let passo = 0; passo < 2; passo++) {
        for (const k of ['x', 'y', 'zoom']) camera[k] += (destino[k] - camera[k]) * 0.06;
        revelar += (1 - revelar) * 0.05;
      }
    }
    quadros.push({ ...base, progresso: Math.min(ms / DURACAO, 1), tempo: ms / 1000, camera: { ...camera }, revelar });
  }

  const qualidade = QUALIDADES_DO_VIDEO[$('qualidade-video').value];
  const [largura, altura] = tamanhoDoVideo(qualidade);
  return {
    quadros,
    formato: formatoDaImagem(largura, altura, qualidade),
    acimaDoPadrao: qualidade !== QUALIDADES_DO_VIDEO.padrao,
    particulas: { largura: retrato.largura, altura: retrato.altura, total: retrato.total, atributos: structuredClone(retrato.atributos) },
    tira: [...argumentosDaTira],
    musica: comSom ? {
      arquivo: arquivoDaMusica, parte: { ...trecho }, segundos: duracao / 1000,
      estilo: $('estilo-som').selectedIndex, intensidade: Number($('intensidade').value), circulo: tamanhoDoCirculo(),
    } : null,
  };
}

async function daConta(pedido) {
  if (usarGravacao || !window.Worker || !window.OffscreenCanvas || !window.VideoEncoder) return false;
  if (pedido.musica && !window.AudioEncoder) return false;
  const imagem = await VideoEncoder.isConfigSupported(pedido.formato);
  const som = !pedido.musica || await AudioEncoder.isConfigSupported(FORMATO_DO_SOM);
  return imagem.supported && (som === true || som.supported);
}

function mostrarAndamento(etapa, feito) {
  $('video-andamento').hidden = false;
  $('video-etapa').textContent = etapa;
  if (feito === undefined) $('video-progresso').removeAttribute('value'); // barra em espera
  else $('video-progresso').value = feito;
}

function terminarTrabalho(mensagem) {
  trabalho.worker?.terminate();
  trabalho = null;
  $('video-andamento').hidden = true;
  $('video').disabled = false;
  aviso(mensagem);
}

async function gerarVideo() {
  if (!retrato || trabalho || exportando || gravando) return;
  const atual = trabalho = { worker: null };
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
    let pcm = null;
    if (pedido.musica) {
      mostrarAndamento('Analisando a música...');
      const { arquivo, parte, segundos, estilo, intensidade, circulo } = pedido.musica;
      const escutado = await analisarTrecho(segundos, arquivo, parte);
      pcm = await cortarSom(arquivo, parte, segundos, FORMATO_DO_SOM.sampleRate);
      for (const quadro of pedido.quadros) quadro.musica = somParaDesenho(escutado(quadro.tempo), estilo, intensidade, circulo);
    }
    if (cancelado()) return;
    mostrarAndamento('Gerando o vídeo: 0%', 0);
    atual.worker = criarTrabalhador();
    const blob = await new Promise((ok, falhou) => {
      atual.worker.onmessage = ({ data }) => {
        if (data.blob) ok(data.blob);
        else if (data.erro) falhou(new Error(data.erro));
        else mostrarAndamento(`Gerando o vídeo: ${Math.round(data.feito * 100)}%`, data.feito);
      };
      atual.worker.onerror = e => falhou(new Error(e.message));
      const { musica: _, ...resto } = pedido;
      atual.worker.postMessage({ ...resto, formatoDoSom: FORMATO_DO_SOM, pcm });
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

$('video').addEventListener('click', gerarVideo);
$('video-cancelar').addEventListener('click', () => { if (trabalho) terminarTrabalho('Vídeo cancelado.'); });
