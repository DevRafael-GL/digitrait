// Liga a interface às outras partes: controles, câmera e animação.
import type { Aparencia, Bloco, BlocoDoPng, Estilo, Particulas, Ponto, Som, Tira, Vista } from './tipos.ts';
import { $, telaDeToque } from './dom.ts';
import { criarRenderizador, MARGEM_DA_ONDA } from './renderizador.ts';
import { ESTILOS } from './estilos.ts';
import { abrirFoto, amostrar } from './foto.ts';
import { pausa } from './exportar.ts';
import { trabalho } from './video.ts';
import { zerarEnquadramento } from './enquadrar.ts';
import { atualizarMenu } from './menu.ts';
import { CONJUNTOS, lerCaracteres } from './caracteres.ts';
import { pintarParticulas, criarParticulas, distribuirCaracteres, CELULA } from './particulas.ts';
import { esconderMensagem } from './mensagem.ts';
import {
  temAudio,
  escutaAoVivo,
  atualizarSom,
  ESTILOS_DE_SOM,
  carregarAudio,
  removerAudio,
  musica,
  tocar,
} from './audio.ts';
import { MOVIMENTOS, ANIMACOES } from './animacoes.ts';
import { abrirAba } from './abas.ts';

// um ponto da janela, como vem nos eventos do mouse e do toque
interface PontoDaJanela {
  clientX: number;
  clientY: number;
}

export const DURACAO = 5000; // tempo da formação, em milissegundos
export const tela = $<HTMLCanvasElement>('tela');
export const palco = $<HTMLElement>('palco');
export const renderizador = criarRenderizador(tela);

export let foto: ImageBitmap | null = null;
export let retrato: Particulas | null = null;
let inicio = 0;
let estilo = ESTILOS[0];
export let blocoDaMensagem: Bloco | null = null; // onde a mensagem está, em células
let revelada = false;
export let argumentosDaTira: Tira | null = null; // últimos caracteres desenhados (o vídeo repete)
let lugarDaMensagem: Ponto | null = null; // ponto escolhido no retrato; null = automático
let escolhendoLugar = false; // o próximo clique no retrato marca o local
let revelacao = 0; // vai suavemente de 0 a 1
export let exportando = false; // gerando GIF: a animação normal fica parada
export let gravando = false; // gravando vídeo: o tamanho do canvas não pode mudar
let mudou = true; // só redesenha quando algo mudou
export const camera = { x: 0, y: 0, zoom: 1 };
export const alvo = { x: 0, y: 0, zoom: 1 };
let ponteiro: PontoDaJanela | null = null; // posição do cursor na janela, ou null fora do retrato
const mouse = { x: 0, y: 0, forca: 0 }; // o mesmo, no retrato e suavizado

export const aviso = (texto: string) => {
  $('aviso').textContent = texto;
};
export const visaoGeral = () => ({ x: retrato!.largura / 2, y: retrato!.altura / 2, zoom: 1 });

export const avisarUso = () =>
  aviso(
    $('reagir').checked
      ? 'Passe o mouse para afastar os números. Role para aproximar e arraste para mover.'
      : 'Role ou clique para aproximar. Arraste para mover e clique para voltar.',
  );

// os ajustes do mouse só aparecem com o efeito ligado
function alternarMouse() {
  $('opcoes-mouse').hidden = !$('reagir').checked;
  if (retrato) avisarUso();
  mudou = true;
}

async function carregarFoto(arquivo?: File) {
  if (!arquivo || !renderizador || exportando || gravando) return;
  let nova;
  try {
    nova = await abrirFoto(arquivo);
  } catch {
    aviso('Não consegui abrir esse arquivo. Tente um JPG ou PNG.');
    return;
  }
  await usarFoto(nova);
}

// Recebe a imagem já aberta: de um arquivo ou montada no mural (mural/)
export async function usarFoto(nova: ImageBitmap) {
  // uma exportação pode ter começado enquanto a foto abria: espera ela terminar
  while (exportando || gravando) await pausa(200);
  foto = nova;
  palco.classList.add('com-foto');
  lugarDaMensagem = null; // o local escolhido valia para a foto anterior
  pararDeEscolher();
  for (const id of ['repetir', 'abrir-baixar', 'salvar', 'gif', 'video', 'copiar']) $(id).disabled = false;
  if (trabalho) $('video').disabled = true; // um vídeo por vez (video.ts)
  avisarUso();
  zerarEnquadramento(); // o da foto anterior não serve para esta
  montar();
  repetir();
  atualizarMenu();
}

// Em fotos muito altas, o Detalhe escolhido daria números demais: aí ele é reduzido
const MAXIMO_DE_NUMEROS = 1500000;
// telas de toque costumam ser celulares e tablets, com bem menos memória
// no modo Pixels cada ponto é um pixel da foto: não há Detalhe para escolher
const MAXIMO_DE_PIXELS = telaDeToque ? 500000 : 2000000;
export const modoPixel = () => !!CONJUNTOS[$<HTMLSelectElement>('caracteres').selectedIndex].pixels;

function colunasDaFoto() {
  const [pedidas, maximo] = modoPixel()
    ? [foto!.width, MAXIMO_DE_PIXELS]
    : [Number($('colunas').value), MAXIMO_DE_NUMEROS];
  return Math.min(pedidas, Math.floor(Math.sqrt((maximo * foto!.width) / foto!.height)));
}

const amostraAtual = () =>
  amostrar(foto!, colunasDaFoto(), Number($('nitidez').value) / 100, Number($('contraste').value) / 100);

// Contraste e nitidez só mudam as cores: o zoom e os caracteres sorteados continuam
export function atualizarCores() {
  pintarParticulas(retrato!.atributos.corFoto[0], amostraAtual().pixels);
  // no ASCII o caractere depende do brilho, então precisa ser escolhido de novo
  if (!CONJUNTOS[$<HTMLSelectElement>('caracteres').selectedIndex].porBrilho) {
    renderizador!.carregar(retrato!);
    mudou = true;
    return;
  }
  const antes = blocoDaMensagem;
  aplicarCaracteres();
  // no local automático a mensagem pode ter mudado de lugar: se está revelada, a câmera vai junto
  const depois = blocoDaMensagem;
  if (revelada && depois && (depois.x !== antes!.x || depois.y !== antes!.y)) revelar();
}

function montar() {
  retrato = criarParticulas(amostraAtual());
  retrato!.pixels = modoPixel();
  esconder();
  aplicarCaracteres();
  Object.assign(alvo, visaoGeral());
  Object.assign(camera, alvo);
  ajustarTela();
  mostrarTamanho();
}

// Redesenha a tira e diz a cada partícula qual caractere usar
function aplicarCaracteres() {
  const conjunto = CONJUNTOS[$<HTMLSelectElement>('caracteres').selectedIndex];
  $('texto').hidden = !conjunto.proprio;
  // entrar ou sair do modo Pixels muda a quantidade de pontos: a foto é lida de novo
  if (retrato && retrato!.pixels !== !!conjunto.pixels) return montar();
  const caracteres = lerCaracteres(conjunto, $('texto').value);
  const { letras } = caracteres;
  mudou = true;
  if (!retrato) {
    renderizador?.definirCaracteres(letras, caracteres.porBrilho);
    return;
  }
  distribuirCaracteres(retrato, letras.length, caracteres);
  // sem caracteres não há onde escrever a mensagem
  const { tira, bloco } = conjunto.pixels
    ? { tira: letras, bloco: null }
    : esconderMensagem(retrato, letras, $('mensagem').value, lugarDaMensagem);
  blocoDaMensagem = bloco;
  $('revelar').disabled = !bloco;
  $('local').disabled = !bloco;
  argumentosDaTira = [tira, caracteres.porBrilho, 3, letras.length];
  renderizador!.definirCaracteres(...argumentosDaTira);
  renderizador!.carregar(retrato!);
  const soNumeros = letras.every(letra => /\d/.test(letra));
  $('total').textContent =
    `${retrato!.total.toLocaleString('pt-BR')} ${conjunto.pixels ? 'pixels' : soNumeros ? 'números' : 'caracteres'}`;
}

// Faz o retrato caber no palco, sem perder nitidez
export function ajustarTela() {
  if (!retrato || exportando || gravando) return;
  const margem = document.body.classList.contains('cheia') ? 0 : 32; // em tela cheia, até a borda
  const escala = Math.min(
    (palco.clientWidth - margem) / retrato!.largura,
    (palco.clientHeight - margem) / retrato!.altura,
  );
  // o canvas tem exatamente os pixels que aparecem, para o navegador não redimensionar
  tela.width = Math.round(retrato!.largura * escala * devicePixelRatio);
  tela.height = Math.round(retrato!.altura * escala * devicePixelRatio);
  tela.style.width = tela.width / devicePixelRatio + 'px';
  tela.style.height = tela.height / devicePixelRatio + 'px';
  mudou = true;
}

// com música, o retrato fica um pouco menor para as bordas não serem cortadas na batida
const comMargemDoSom = () => temAudio() && !exportando;

// Como o retrato está configurado: vale para a tela e para o vídeo
export const aparencia = (): Aparencia => ({
  brilho: Number($('brilho').value),
  granulado: Number($('granulado').value) / 100,
  usarCor: !!estilo.coresDaFoto,
  tom: estilo.tom,
  animacao: $<HTMLSelectElement>('animacao').selectedIndex,
  pixels: retrato!.pixels,
  fundoColorido: retrato!.pixels || $('fundo').checked,
  semNumeros: retrato!.pixels || ($('fundo').checked && $('sem-numeros').checked),
  movimento: $<HTMLSelectElement>('movimento').selectedIndex,
});

export const tamanhoDoCirculo = () => Number($('circulo').value) / 100;

// O que se ouve num instante, com o estilo, a intensidade e o círculo escolhidos
export const somParaDesenho = (
  ouvido: Som | null | undefined,
  estiloSom = $<HTMLSelectElement>('estilo-som').selectedIndex,
  intensidade = Number($('intensidade').value),
  circulo = tamanhoDoCirculo(),
) =>
  ouvido && {
    estilo: estiloSom,
    niveis: ouvido.som.map(nivel => nivel * intensidade),
    barras: ouvido.barras,
    aneis: ouvido.aneis,
    presenca: ouvido.presenca,
    intensidade,
    circulo,
  };

// `escutado` é o som de um instante já analisado (GIF); sem ele vale o que está tocando
export function desenhar(
  progresso: number,
  vista: Vista,
  direto = false,
  tempo?: number,
  png?: BlocoDoPng,
  escutado?: Som,
) {
  // o PNG não tem som; na exportação, só entra o som que ela mesma passar
  const ouvido = direto ? null : (escutado ?? (exportando ? null : escutaAoVivo()));
  renderizador!.desenhar({
    ...aparencia(),
    musica: somParaDesenho(ouvido),
    margem: !direto && (!!escutado || comMargemDoSom()),
    direto,
    png,
    tempo,
    progresso,
    camera: vista,
    revelar: exportando ? 0 : revelacao,
    mouse: exportando ? null : mouse, // o GIF não registra o cursor
    alcanceMouse: Number($('alcance').value) / 100, // fração da largura
    forcaMouse: $('reagir').checked ? Number($('forca').value) : 0,
  });
}

// Converte um ponto da janela em um ponto do retrato, considerando a câmera
function noRetrato({ clientX, clientY }: PontoDaJanela, vista: Vista) {
  const r = tela.getBoundingClientRect();
  const zoom =
    vista.zoom *
    (MOVIMENTOS[$<HTMLSelectElement>('movimento').selectedIndex].encolhe || comMargemDoSom() ? MARGEM_DA_ONDA : 1);
  return {
    x: vista.x + (((clientX - r.left) / r.width - 0.5) * retrato!.largura) / zoom,
    y: vista.y + (((clientY - r.top) / r.height - 0.5) * retrato!.altura) / zoom,
  };
}

// Aproxima o cursor suave do cursor real; devolve true enquanto houver mudança
function moverMouse() {
  const forcaAlvo = ponteiro ? 1 : 0;
  const antes = { ...mouse };
  if (ponteiro) {
    const destino = noRetrato(ponteiro, camera);
    const passo = mouse.forca < 0.01 ? 1 : 0.2; // ao entrar, começa já no lugar
    mouse.x += (destino.x - mouse.x) * passo;
    mouse.y += (destino.y - mouse.y) * passo;
  }
  mouse.forca += (forcaAlvo - mouse.forca) * 0.08;
  if (Math.abs(forcaAlvo - mouse.forca) < 0.001) mouse.forca = forcaAlvo;
  return Math.abs(mouse.x - antes.x) + Math.abs(mouse.y - antes.y) > 0.01 || mouse.forca !== antes.forca;
}

function quadro(agora: number) {
  if (retrato && !exportando) {
    let movendo = false;
    for (const k of ['x', 'y', 'zoom'] as const) {
      const falta = alvo[k] - camera[k];
      if (!falta) continue;
      // no fim, encaixa no valor exato: uma sobra de 0,001 no zoom já deixa a imagem xadrez
      camera[k] = Math.abs(falta) > 0.001 ? camera[k] + falta * 0.06 : alvo[k];
      movendo = true;
    }
    if (moverMouse()) movendo = true;
    if (atualizarSom()) movendo = true;
    const falta = Number(revelada) - revelacao;
    if (falta) {
      revelacao = Math.abs(falta) > 0.01 ? revelacao + falta * 0.05 : Number(revelada);
      movendo = true;
    }
    // sem movimento e já formado, não há por que redesenhar centenas de milhares de números
    // gravando, desenha sempre: sem quadros novos o vídeo perde o tempo parado do fim
    if (
      gravando ||
      $<HTMLSelectElement>('movimento').selectedIndex > 0 ||
      mudou ||
      movendo ||
      agora - inicio < DURACAO + 100
    ) {
      desenhar(Math.min((agora - inicio) / DURACAO, 1), camera);
      mudou = false;
    }
  }
  requestAnimationFrame(quadro);
}

export function repetir() {
  esconder();
  Object.assign(alvo, visaoGeral());
  tela.style.cursor = 'zoom-in';
  inicio = performance.now();
}

// Onde a câmera fica para mostrar a mensagem
export function vistaDaMensagem() {
  const { x, y, largura, altura } = blocoDaMensagem!;
  const zoom = Math.min(retrato!.largura / CELULA / (largura * 1.3), retrato!.altura / CELULA / (altura * 1.5));
  return limitar({
    x: (x + largura / 2) * CELULA,
    y: (y + altura / 2) * CELULA,
    zoom: Math.min(Math.max(zoom, 1), ZOOM_MAXIMO),
  });
}

// Leva a câmera até a mensagem e a destaca
export function revelar() {
  if (!blocoDaMensagem) return;
  Object.assign(alvo, vistaDaMensagem());
  revelada = true;
  $('revelar').textContent = 'Esconder';
  ajustarCursor();
}

// Liga ou desliga o modo em que o clique no retrato marca o local
function escolherLugar() {
  if (escolhendoLugar) {
    // segundo toque no botão: volta ao automático
    pararDeEscolher();
    lugarDaMensagem = null;
    aplicarCaracteres();
    revelar();
    return;
  }
  escolhendoLugar = true;
  $('local').classList.add('ligado');
  $('local').textContent = 'Usar local automático';
  esconder();
  Object.assign(alvo, visaoGeral());
  tela.style.cursor = 'crosshair';
  aviso('Clique no retrato onde a mensagem deve ficar. Ou toque em Usar local automático.');
}

function pararDeEscolher() {
  if (!escolhendoLugar) return;
  escolhendoLugar = false;
  $('local').classList.remove('ligado');
  $('local').textContent = '⌖ Escolher local';
  ajustarCursor();
  avisarUso();
}

function marcarLugar(evento: PontoDaJanela) {
  const ponto = noRetrato(evento, camera);
  lugarDaMensagem = { x: ponto.x / retrato!.largura, y: ponto.y / retrato!.altura };
  pararDeEscolher();
  aplicarCaracteres();
  revelar(); // mostra como ficou
}

function esconder() {
  revelada = false;
  $('revelar').textContent = 'Revelar';
}

export const qualidadeEscolhida = () =>
  Number(document.querySelector<HTMLInputElement>('input[name="qualidade"]:checked')!.value);

// maior imagem que o Chrome e o Edge conseguem gerar, em pixels (16384 × 16384)
const LIMITE_DO_PNG = 268435456;

// tamanho do PNG na qualidade 1×: 8 pontos por número, ou 1 por pixel
export function tamanhoDoPng() {
  const lado = retrato!.pixels ? 1 : CELULA;
  return { lado, largura: (retrato!.largura / CELULA) * lado, altura: (retrato!.altura / CELULA) * lado };
}

// Diz o tamanho que o PNG vai ter na qualidade escolhida
function mostrarTamanho() {
  if (!retrato) return;
  // desliga as qualidades que não cabem; se a escolhida for uma delas, passa para a maior que cabe
  const botoes = [...document.querySelectorAll<HTMLInputElement>('input[name="qualidade"]')];
  const base = tamanhoDoPng();
  for (const botao of botoes) {
    const ampliar = Number(botao.value);
    botao.disabled = ampliar > 1 && base.largura * base.altura * ampliar ** 2 > LIMITE_DO_PNG;
  }
  if (botoes.some(botao => botao.checked && botao.disabled))
    botoes.filter(botao => !botao.disabled).at(-1)!.checked = true;
  const largura = base.largura * qualidadeEscolhida();
  const altura = base.altura * qualidadeEscolhida();
  const cm = (px: number) => Math.round((px / 300) * 2.54); // impressão nítida usa 300 pontos por polegada
  $('dica-qualidade').textContent =
    `Imprime até ${cm(largura)} × ${cm(altura)} cm (${largura} × ${altura} px)` +
    (botoes.some(botao => botao.disabled)
      ? retrato!.pixels
        ? '. Qualidade maior não cabe nesta foto.'
        : '. Para qualidade maior, reduza o Detalhe.'
      : '');
}

function mostrarValores() {
  $('valor-colunas').textContent = $('colunas').value;
  $('valor-contraste').textContent = `${$('contraste').value}%`;
  $('valor-nitidez').textContent = `${$('nitidez').value}%`;
  $('valor-granulado').textContent = `${$('granulado').value}%`;
  $('valor-brilho').textContent = Number($('brilho').value).toFixed(1);
  $('valor-alcance').textContent = `${$('alcance').value}%`;
  $('valor-intensidade').textContent = Number($('intensidade').value).toFixed(1);
  $('valor-circulo').textContent = `${$('circulo').value}%`;
  $('valor-forca').textContent = Number($('forca').value).toFixed(1);
  $('valor-mensagem').textContent = `${$('mensagem').value.length}/200`;
}

// Cria um botão redondo para cada estilo da lista
function criarEstilos() {
  for (const opcao of ESTILOS) {
    const botao = document.createElement('input');
    botao.type = 'radio';
    botao.name = 'estilo';
    botao.value = opcao.id;
    botao.title = opcao.nome;
    botao.setAttribute('aria-label', opcao.nome);
    botao.style.setProperty(
      '--amostra',
      opcao.coresDaFoto
        ? 'conic-gradient(#e66, #ec5, #6c6, #5ad, #a7e, #e66)'
        : `rgb(${opcao.tom.map(v => Math.round(v * 225)).join(',')})`,
    );
    botao.addEventListener('change', () => escolherEstilo(opcao));
    $('estilos').append(botao);
  }
  // o navegador pode lembrar a marcação ao recarregar
  const marcado = document.querySelector<HTMLInputElement>('input[name="estilo"]:checked');
  const inicial = ESTILOS.find(o => o.id === marcado?.value) ?? ESTILOS[0];
  document.querySelector<HTMLInputElement>(`input[value="${inicial.id}"]`)!.checked = true;
  escolherEstilo(inicial);
}

function escolherEstilo(opcao: Estilo) {
  estilo = opcao;
  $('valor-estilo').textContent = opcao.nome;
  mudou = true;
}
// arrastar o controle gera dezenas de eventos: as cores são refeitas no máximo uma vez por quadro
let coresPendentes = false;
function escolherAudio(arquivo?: File) {
  if (!arquivo || exportando || gravando) return;
  carregarAudio(arquivo);
  $('nome-musica').textContent = arquivo.name;
  $('opcoes-audio').hidden = false;
  abrirAba($('aba-musica')); // o arquivo pode ter sido arrastado com outra aba aberta
  mudou = true;
  atualizarMenu();
}

// ---------- Zoom e arraste ----------
const ZOOM_MAXIMO = 24; // com o Detalhe no máximo, é preciso aproximar bastante para ler
let arraste: (PontoDaJanela & { moveu: boolean }) | null = null; // onde o botão foi apertado e se o cursor já se moveu
let arrastou = false; // para o fim de um arraste não contar como clique

// Mantém a vista dentro do retrato; sem zoom, ela fica centralizada
function limitar(vista: Vista) {
  const prender = (valor: number, total: number) => {
    const meio = total / vista.zoom / 2;
    return Math.min(Math.max(valor, meio), total - meio);
  };
  vista.x = prender(vista.x, retrato!.largura);
  vista.y = prender(vista.y, retrato!.altura);
  return vista;
}

function ajustarCursor() {
  tela.style.cursor = escolhendoLugar ? 'crosshair' : arraste?.moveu ? 'grabbing' : alvo.zoom > 1 ? 'grab' : 'zoom-in';
}

// Outros módulos podem ler estas variáveis, mas só este pode alterá-las
export function definirExportando(valor: boolean) {
  exportando = valor;
}
export function definirGravando(valor: boolean) {
  gravando = valor;
}
export function definirRevelacao(valor: number) {
  revelacao = valor;
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  if (telaDeToque) $('colunas').max = '480';

  // ---------- Eventos ----------
  // "Nenhuma" vem no topo da lista, mas a entrada padrão continua sendo o Redemoinho
  for (const nome of ANIMACOES)
    $<HTMLSelectElement>('animacao').add(new Option(nome, nome, nome === 'Redemoinho', nome === 'Redemoinho'));
  for (const { nome } of MOVIMENTOS) $<HTMLSelectElement>('movimento').add(new Option(nome));
  $<HTMLSelectElement>('animacao').addEventListener('change', () => {
    if (retrato) repetir();
  });
  for (const { nome } of CONJUNTOS) $<HTMLSelectElement>('caracteres').add(new Option(nome));
  $<HTMLSelectElement>('caracteres').addEventListener('change', aplicarCaracteres);
  $('texto').addEventListener('input', aplicarCaracteres);
  $('mensagem').addEventListener('input', () => {
    mostrarValores();
    pararDeEscolher();
    esconder();
    if (retrato) Object.assign(alvo, visaoGeral());
    aplicarCaracteres();
  });
  $('local').addEventListener('click', escolherLugar);
  $('revelar').addEventListener('click', () => {
    pararDeEscolher();
    if (!revelada) return revelar();
    esconder();
    Object.assign(alvo, visaoGeral());
    ajustarCursor();
  });
  $('arquivo').addEventListener('change', e => carregarFoto((e.target as HTMLInputElement).files![0]));
  $('colunas').addEventListener('input', () => {
    mostrarValores();
    if (foto) montar();
  });
  for (const id of ['contraste', 'nitidez']) {
    $(id).addEventListener('input', () => {
      mostrarValores();
      if (!foto || coresPendentes) return;
      coresPendentes = true;
      requestAnimationFrame(() => {
        coresPendentes = false;
        atualizarCores();
      });
    });
  }
  for (const id of ['brilho', 'granulado', 'alcance', 'forca', 'intensidade', 'circulo'])
    $(id).addEventListener('input', mostrarValores);
  $('repetir').addEventListener('click', repetir);
  $('reagir').addEventListener('change', alternarMouse);
  for (const id of ['brilho', 'granulado', 'alcance', 'forca', 'fundo', 'sem-numeros', 'movimento'])
    $(id).addEventListener('input', () => {
      mudou = true;
    });
  addEventListener('resize', ajustarTela);
  for (const botao of document.querySelectorAll<HTMLInputElement>('input[name="qualidade"]'))
    botao.addEventListener('change', mostrarTamanho);

  // Arrastar e soltar uma foto em qualquer lugar da página
  addEventListener('dragover', e => {
    e.preventDefault();
    palco.classList.add('arrastando');
  });
  addEventListener('dragleave', e => {
    if (!e.relatedTarget) palco.classList.remove('arrastando');
  });
  addEventListener('drop', e => {
    e.preventDefault();
    palco.classList.remove('arrastando');
    const arquivo = e.dataTransfer!.files[0];
    if (/^(audio|video)\//.test(arquivo?.type))
      escolherAudio(arquivo); // de um vídeo, só o som é usado
    else carregarFoto(arquivo);
  });

  // ---------- Música ----------
  for (const nome of ESTILOS_DE_SOM) $<HTMLSelectElement>('estilo-som').add(new Option(nome));
  for (const id of ['estilo-som', 'circulo'])
    $(id).addEventListener('input', () => {
      mudou = true;
    });

  $('remover-musica').addEventListener('click', () => {
    removerAudio();
    $('opcoes-audio').hidden = true;
    mudou = true;
    atualizarMenu();
  });

  $('arquivo-audio').addEventListener('change', e => {
    escolherAudio((e.target as HTMLInputElement).files![0]);
    (e.target as HTMLInputElement).value = ''; // permite escolher o mesmo arquivo de novo
  });
  $('tocar').addEventListener('click', () => (musica.paused ? tocar() : musica.pause()));
  for (const evento of ['play', 'pause']) {
    musica.addEventListener(evento, () => {
      $('tocar').textContent = musica.paused ? 'Tocar música' : 'Pausar música';
    });
  }
  musica.addEventListener(
    'error',
    () => musica.getAttribute('src') && aviso('Não consegui tocar esse arquivo. Tente um MP3 ou MP4.'),
  );

  // A rolagem aproxima ou afasta, mantendo parado o ponto que está sob o cursor
  tela.addEventListener(
    'wheel',
    e => {
      if (!retrato || exportando || gravando) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // alguns navegadores contam em linhas
      const zoom = Math.min(Math.max(alvo.zoom * Math.exp(-delta * 0.0015), 1), ZOOM_MAXIMO);
      const ponto = noRetrato(e, alvo);
      alvo.x = ponto.x - ((ponto.x - alvo.x) * alvo.zoom) / zoom;
      alvo.y = ponto.y - ((ponto.y - alvo.y) * alvo.zoom) / zoom;
      alvo.zoom = zoom;
      limitar(alvo);
      ajustarCursor();
    },
    { passive: false },
  );

  tela.addEventListener('pointerdown', e => {
    arrastou = false;
    if (e.button !== 0 || alvo.zoom <= 1 || exportando || gravando) return;
    arraste = { clientX: e.clientX, clientY: e.clientY, moveu: false };
    tela.setPointerCapture(e.pointerId);
  });

  tela.addEventListener('pointermove', e => {
    if (!arraste) return;
    // um tremor de poucos pixels ainda é um clique
    if (!arraste.moveu && Math.hypot(e.clientX - arraste.clientX, e.clientY - arraste.clientY) < 5) return;
    const antes = noRetrato(arraste, alvo),
      agora = noRetrato(e, alvo);
    alvo.x += antes.x - agora.x;
    alvo.y += antes.y - agora.y;
    Object.assign(camera, limitar(alvo)); // ao arrastar, a câmera acompanha sem atraso
    arraste = { clientX: e.clientX, clientY: e.clientY, moveu: true };
    mudou = true;
    ajustarCursor();
  });

  for (const fim of ['pointerup', 'pointercancel']) {
    tela.addEventListener(fim, () => {
      arrastou = !!arraste?.moveu;
      arraste = null;
      ajustarCursor();
    });
  }

  tela.addEventListener('click', e => {
    if (arrastou || exportando || gravando) return;
    if (escolhendoLugar) return marcarLugar(e);
    if (revelada) esconder(); // o clique volta à visão completa
    if (alvo.zoom > 1) {
      Object.assign(alvo, visaoGeral());
    } else {
      Object.assign(alvo, noRetrato(e, visaoGeral()), { zoom: 6 });
      limitar(alvo);
    }
    ajustarCursor();
  });

  tela.addEventListener('pointermove', e => {
    ponteiro = { clientX: e.clientX, clientY: e.clientY };
  });
  for (const fim of ['pointerleave', 'pointercancel'])
    tela.addEventListener(fim, () => {
      ponteiro = null;
    });

  mostrarValores();
  criarEstilos();
  aplicarCaracteres();
  alternarMouse(); // o navegador pode lembrar a marcação ao recarregar
  if (renderizador) {
    requestAnimationFrame(quadro);
  } else {
    aviso('Este navegador não tem WebGL 2, necessário para a animação.');
    $('arquivo').disabled = true;
  }
}
