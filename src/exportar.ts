// Salvar o retrato como PNG, ou a animação como GIF ou vídeo.
// Usa o que o app.ts define: tela, retrato, desenhar, visaoGeral etc.
import type { Som } from './tipos.ts';
import {
  retrato,
  exportando,
  definirExportando,
  aviso,
  ajustarTela,
  repetir,
  qualidadeEscolhida,
  tamanhoDoPng,
  renderizador,
  tela,
  desenhar,
  visaoGeral,
  DURACAO,
  camera,
  alvo,
  definirRevelacao,
  definirGravando,
  blocoDaMensagem,
  revelar,
} from './app.ts';
import { temAudio, musica, analisarTrecho, trilhaDaMusica } from './audio.ts';
import { $ } from './dom.ts';
import { criarPaleta, criarGif } from './gif.ts';
import { trecho, duracaoDoTrecho } from './corte.ts';

export const TEMPO_FINAL = 1500; // quanto o retrato formado aparece no fim, em ms
const TEMPO_COM_MOVIMENTO = 4000; // no GIF, quando há o que ver depois de formado
// Tamanho do GIF: imagens deitadas ganham largura, para não saírem baixinhas
const GIF_PONTOS = 200000; // total aproximado de pixels (400 × 500)
const GIF_LARGURA_MINIMA = 400,
  GIF_LARGURA_MAXIMA = 960;
const GIF_ATRASO = 8; // centésimos de segundo por quadro (12,5 por segundo)
export const TEMPO_DA_REVELACAO = 4000; // fim do vídeo, quando há mensagem escondida
const LADO_DO_BLOCO = 2048; // o PNG é montado em pedaços deste tamanho

export const pausa = (ms: number) => new Promise(ok => setTimeout(ok, ms));

export function baixar(blob: Blob, nome: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Trava os controles para nada mudar no meio da exportação
export async function exportar(tarefa: () => Promise<void>, repetirDepois = true) {
  if (!retrato || exportando) return;
  definirExportando(true);
  // só os que estão ligados: os outros continuam desligados depois
  const controles = [
    ...document.querySelectorAll<HTMLInputElement>('.painel :is(input, button, select, textarea):not(:disabled)'),
  ];
  controles.forEach(c => {
    c.disabled = true;
  });
  try {
    await tarefa();
    aviso('Arquivo gerado. Veja os downloads do navegador.');
  } catch (erro) {
    console.error(erro);
    aviso('Não foi possível gerar o arquivo. Tente uma qualidade ou um Detalhe menor.');
  } finally {
    controles.forEach(c => {
      c.disabled = false;
    });
    definirExportando(false);
    ajustarTela();
    if (repetirDepois) repetir();
  }
}

// Desenha o retrato já formado, bloco por bloco, numa imagem do tamanho escolhido.
// (O canvas do WebGL sozinho não chega aos tamanhos maiores.)
async function salvarPng() {
  const ampliar = qualidadeEscolhida();
  const imagem = document.createElement('canvas');
  const base = tamanhoDoPng();
  imagem.width = base.largura * ampliar;
  imagem.height = base.altura * ampliar;
  const ctx = imagem.getContext('2d')!;
  aviso('Gerando PNG...');
  await pausa(30); // deixa o aviso aparecer antes do trabalho pesado

  // ampliado, o número tem proporcionalmente menos tinta e a imagem escurece:
  // um traço um pouco mais grosso mantém a mesma luz do tamanho 1×
  if (ampliar > 1) renderizador!.engrossar(4.5);
  try {
    for (let y = 0; y < imagem.height; y += LADO_DO_BLOCO) {
      for (let x = 0; x < imagem.width; x += LADO_DO_BLOCO) {
        tela.width = Math.min(LADO_DO_BLOCO, imagem.width - x);
        tela.height = Math.min(LADO_DO_BLOCO, imagem.height - y);
        desenhar(1, visaoGeral(), true, undefined, { ampliar, x, y });
        ctx.drawImage(tela, x, y);
      }
    }
  } finally {
    renderizador!.engrossar(3);
  }
  const blob = await new Promise<Blob | null>(ok => imagem.toBlob(ok));
  if (!blob) throw new Error('imagem grande demais para este navegador');
  baixar(blob, 'digitrait.png');
}

// Desenha cada instante da animação, um por um, sem depender do relógio
async function salvarGif() {
  const proporcao = retrato!.largura / retrato!.altura;
  const largura = Math.min(
    GIF_LARGURA_MAXIMA,
    Math.max(GIF_LARGURA_MINIMA, Math.round(Math.sqrt(GIF_PONTOS * proporcao))),
  );
  const altura = Math.round((largura * retrato!.altura) / retrato!.largura);
  const copia = document.createElement('canvas');
  copia.width = largura;
  copia.height = altura;
  const ctx = copia.getContext('2d', { willReadFrequently: true })!;
  tela.width = largura;
  tela.height = altura;

  // com a música tocando, o retrato reage a ela; pausada, o GIF sai como sem música
  const comSom = temAudio() && !musica.paused;
  // parado, não adianta alongar: seriam quadros repetidos pesando no arquivo
  const final = comSom || $<HTMLSelectElement>('movimento').selectedIndex > 0 ? TEMPO_COM_MOVIMENTO : TEMPO_FINAL;
  let escutado: ((instante: number) => Som) | null = null;
  if (comSom) {
    aviso('Analisando a música...');
    try {
      escutado = await analisarTrecho((DURACAO + final) / 1000);
    } catch (erro) {
      console.error(erro);
      throw new Error('não foi possível analisar a música', { cause: erro });
    }
  }

  const quadroEm = (ms: number) => {
    desenhar(Math.min(ms / DURACAO, 1), visaoGeral(), false, ms / 1000, undefined, escutado?.(ms / 1000));
    ctx.drawImage(tela, 0, 0);
    return ctx.getImageData(0, 0, largura, altura).data;
  };

  const paleta = criarPaleta([0.4, 0.7, 1, comSom ? 1.5 : 1].map(f => quadroEm(DURACAO * f)));
  const gif = criarGif(largura, altura, paleta, GIF_ATRASO);
  const total = Math.ceil((DURACAO + final) / (GIF_ATRASO * 10));
  for (let i = 0; i < total; i++) {
    gif.adicionar(quadroEm(i * GIF_ATRASO * 10));
    aviso(`Gerando GIF: ${Math.round(((i + 1) / total) * 100)}%`);
    await pausa(0); // deixa a página atualizar o aviso
  }
  baixar(gif.terminar(), 'digitrait.gif');
}

// Reserva do video.ts: grava o canvas em tempo real com o MediaRecorder do navegador
export async function salvarVideo() {
  // com a música tocando, ela entra no vídeo; pausada, o vídeo sai mudo
  const trilha = trilhaDaMusica();
  const comSom = trilha.length > 0;
  const formatos = comSom
    ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm']
    : ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'];
  const tipo = formatos.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!tipo) throw new Error('sem suporte a gravação de vídeo');

  // alguns formatos de vídeo exigem largura e altura pares
  tela.width -= tela.width % 2;
  tela.height -= tela.height % 2;

  repetir();
  Object.assign(camera, alvo); // o vídeo começa da visão completa, sem a mensagem
  definirRevelacao(0);
  definirExportando(false); // a animação normal precisa desenhar enquanto gravamos
  const fluxo = new MediaStream([...tela.captureStream(30).getVideoTracks(), ...trilha]);
  const gravador = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: 12e6 });
  const pedacos: Blob[] = [];
  gravador.ondataavailable = e => pedacos.push(e.data);
  const parou = new Promise(ok => {
    gravador.onstop = ok;
  });
  definirGravando(true);
  try {
    if (comSom) {
      // o vídeo começa junto com o trecho escolhido
      musica.currentTime = trecho.inicio;
      if (musica.seeking) await new Promise(ok => musica.addEventListener('seeked', ok, { once: true }));
    }
    const semSom = DURACAO + TEMPO_FINAL;
    // com música o vídeo tem a duração escolhida, contando a revelação da mensagem no fim
    const escolhida = $<HTMLSelectElement>('duracao-video').value;
    const segundos = escolhida === 'trecho' ? duracaoDoTrecho() : Number(escolhida);
    const antesDoFim = comSom ? Math.max(segundos * 1000 - (blocoDaMensagem ? TEMPO_DA_REVELACAO : 0), semSom) : semSom;
    gravador.start();
    aviso(`Gravando o vídeo${comSom ? ' com a música' : ''}. Deixe esta aba visível.`);
    await pausa(antesDoFim);
    if (blocoDaMensagem) {
      // o vídeo termina aproximando e revelando a mensagem
      revelar();
      await pausa(TEMPO_DA_REVELACAO);
    }
    gravador.stop();
    await parou;
  } finally {
    definirGravando(false);
  }
  const extensao = tipo.startsWith('video/mp4') ? 'mp4' : 'webm';
  baixar(new Blob(pedacos, { type: tipo }), `digitrait.${extensao}`);
}
// o botão de vídeo é ligado em video.ts, que só recorre à gravação acima se precisar

// Liga os controles; chamado por principal.ts
export function iniciar() {
  $('salvar').addEventListener('click', () => exportar(salvarPng, false));
  $('gif').addEventListener('click', () => exportar(salvarGif));
}
