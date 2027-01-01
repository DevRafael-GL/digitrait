// Mural: várias fotos arrastadas, redimensionadas e sobrepostas. No fim viram uma imagem só,
// que segue o mesmo caminho de uma foto comum: o resto do programa nem fica sabendo.
// Usa o que o app.ts define: foto, usarFoto, $, telaDeToque.
import type { Peca } from './tipos.ts';
import { $, telaDeToque } from './dom.ts';
import { foto, usarFoto } from './app.ts';

const janelaMural = $<HTMLDialogElement>('janela-mural');
const previa = $<HTMLCanvasElement>('previa-mural');
const pecas: Peca[] = [];         // a ordem da lista é a ordem de sobreposição
let escolhida: Peca | null = null;      // a peça selecionada
let gesto: Gesto | null = null;        // o que está sendo feito com o ponteiro
let proporcaoOriginal = 4 / 5;
let guias: Guia[] = [];           // linhas de alinhamento mostradas enquanto se arrasta
let antesDaGrade: Arrumacao | null = null;   // como as peças estavam, para desfazer a grade
let editando = false;        // painel aberto: arrastar move a foto dentro do quadro, e não o quadro
let fotoVista: ImageBitmap | null = null;      // a última foto que o mural já conhece

type Eixo = 'x' | 'y';
interface Guia { eixo: Eixo; em: number }
// onde cada peça estava antes da grade
type Arrumacao = [Peca, Pick<Peca, 'x' | 'y' | 'largura' | 'corte'>][];
// o que está sendo feito com o ponteiro; `folga` existe até ele sair do lugar
type Gesto = { folga?: { x: number; y: number; raio: number } } & (
  | { tipo: 'tamanho'; distancia: number; largura: number }
  | { tipo: 'foto'; x: number; y: number }
  | { tipo: 'mover'; dx: number; dy: number }
);
type Cor = 'brilho' | 'contraste' | 'saturacao' | 'temperatura';
type Aba = 'recorte' | 'girar' | 'forma' | 'cor';

const MAXIMO_DE_PECAS = 20;
const LADO_DA_PECA = telaDeToque ? 1200 : 2000;   // fotos grandes são reduzidas ao entrar
const LADO_DO_MURAL = telaDeToque ? 1080 : 1920;  // maior lado da imagem gerada
const LADO_DA_PREVIA = 1000;
const IMA = 8;               // a quantos pixels da tela uma borda "gruda" numa linha
// onde cada foto nova aparece, para não caírem todas uma em cima da outra
const LUGARES = [[0.3, 0.3], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7], [0.5, 0.5]];

const avisoDoMural = (texto: string, acao?: string, fazer?: () => void) => {
  $('aviso-mural').textContent = texto;
  if (!acao) return;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'botao';
  botao.textContent = acao;
  botao.addEventListener('click', fazer!);
  $('aviso-mural').append(botao);
};
const prenderNoMural = (valor: number, minimo: number, maximo: number) => Math.min(Math.max(valor, minimo), maximo);

// ---------- Cor ----------
// Calculada pixel a pixel (o ctx.filter não é confiável no Safari). A foto da peça nunca é alterada:
// a versão colorida é feita à parte, então voltar os ajustes a zero devolve as cores originais.
const CORES: Cor[] = ['brilho', 'contraste', 'saturacao', 'temperatura']; // de -100 a 100
const LADO_DA_COR = 640; // na prévia, menor para o controle não engasgar; o mural final é calculado em tamanho cheio

function colorir(imagem: ImageBitmap, peca: Peca, ladoMaximo = Infinity) {
  const [brilho, contraste, saturacao, temperatura] = CORES.map(nome => peca[nome] ?? 0);
  const escala = Math.min(1, ladoMaximo / Math.max(imagem.width, imagem.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(imagem.width * escala));
  tela.height = Math.max(1, Math.round(imagem.height * escala));
  const ctx = tela.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
  const dados = ctx.getImageData(0, 0, tela.width, tela.height);
  const pixels = dados.data;
  // temperatura, brilho e contraste dependem só do próprio canal: uma tabela para cada um
  const forca = 1 + contraste / 100 * (contraste < 0 ? 0.8 : 1);
  const [r, g, b] = [0.4, 0, -0.4].map(quente => Uint8ClampedArray.from({ length: 256 },
    (_, v) => (v + temperatura * quente + brilho * 0.9 - 128) * forca + 128));
  const vivo = 1 + saturacao / 100;
  for (let i = 0; i < pixels.length; i += 4) {
    const vr = r[pixels[i]], vg = g[pixels[i + 1]], vb = b[pixels[i + 2]];
    const cinza = 0.299 * vr + 0.587 * vg + 0.114 * vb;
    pixels[i] = cinza + (vr - cinza) * vivo;
    pixels[i + 1] = cinza + (vg - cinza) * vivo;
    pixels[i + 2] = cinza + (vb - cinza) * vivo;
  }
  ctx.putImageData(dados, 0, 0);
  return tela;
}

const coloridas = new WeakMap<ImageBitmap, { chave: string; tela: HTMLCanvasElement }>(); // foto -> a versão colorida da prévia e os ajustes que a geraram
function fonteDaPeca(peca: Peca, completa = false) {
  if (CORES.every(nome => !peca[nome])) return peca.imagem;
  if (completa) return colorir(peca.imagem, peca);
  const chave = CORES.map(nome => peca[nome] ?? 0).join();
  let feita = coloridas.get(peca.imagem);
  if (feita?.chave !== chave) coloridas.set(peca.imagem, feita = { chave, tela: colorir(peca.imagem, peca, LADO_DA_COR) });
  return feita!.tela;
}

function pintarMiniatura(peca: Peca) {
  const fonte = fonteDaPeca(peca);
  const lado = Math.min(fonte.width, fonte.height);
  peca.miniatura.getContext('2d')!.drawImage(fonte, (fonte.width - lado) / 2, (fonte.height - lado) / 2, lado, lado, 0, 0, 48, 48);
}

// arrastando um ajuste, no máximo um cálculo por quadro da tela
let corPendente = 0;
function mudarCor(nome: Cor, valor: number) {
  if (valor) escolhida![nome] = valor;
  else delete escolhida![nome];
  mostrarCores();
  const peca = escolhida!;
  corPendente ||= requestAnimationFrame(() => {
    corPendente = 0;
    desenharPrevia();
    if (pecas.includes(peca)) pintarMiniatura(peca);
  });
}

function mostrarCores() {
  for (const nome of CORES) {
    const valor = escolhida![nome] ?? 0;
    $(`${nome}-mural`).value = String(valor);
    $(`valor-${nome}-mural`).textContent = valor > 0 ? `+${valor}` : String(valor);
  }
}

function proporcaoDoMural() {
  const valor = $<HTMLSelectElement>('formato-mural').value;
  return valor === 'original' ? proporcaoOriginal : Number(valor);
}

function medidas(maiorLado: number) {
  const proporcao = proporcaoDoMural(); // largura / altura
  return proporcao > 1 ? [maiorLado, Math.round(maiorLado / proporcao)] : [Math.round(maiorLado * proporcao), maiorLado];
}

// largura / altura do que aparece: a da foto, ou a do recorte feito pela grade
const proporcaoDaPeca = ({ imagem, corte }: Peca) => corte ?? imagem.width / imagem.height;

// x e y são o centro, em fração do mural; `largura` é fração da largura dele.
// A altura vem da proporção da própria foto: trocar o formato não distorce ninguém.
function caixa(peca: Peca, l: number, a: number) {
  const { x, y, largura } = peca;
  const w = largura * l;
  const h = w / proporcaoDaPeca(peca);
  return { x: x * l - w / 2, y: y * a - h / 2, w, h };
}

// Onde a foto fica dentro do quadro recortado. Com zoom 1 ela o enche; `focoX` e `focoY`
// (de 0 a 1) dizem qual parte aparece. Sem ajuste, o meio, puxado para o rosto.
function fotoNoQuadro({ imagem, zoom = 1, focoX = 0.5, focoY = 0.35 }: Peca, largura: number, altura: number) {
  const escala = Math.max(largura / imagem.width, altura / imagem.height) * zoom;
  const w = imagem.width * escala, h = imagem.height * escala;
  return { x: (largura - w) * focoX, y: (altura - h) * focoY, w, h };
}

// o zoom em que a foto aparece inteira dentro do quadro
function zoomDaFotoInteira(peca: Peca) {
  const razao = proporcaoDaPeca(peca) * peca.imagem.height / peca.imagem.width;
  return Math.min(razao, 1 / razao);
}

// a mesma função desenha a prévia e a imagem final
// cantos: de 0 (retos) a 100 (o lado menor vira um semicírculo; num quadro quadrado, um círculo)
const raioDosCantos = (peca: Peca, largura: number, altura: number) => (peca.cantos ?? 0) / 100 * Math.min(largura, altura) / 2;

// a foto dentro do quadro, já recortada pelos cantos
function pintarFoto(ctx: CanvasRenderingContext2D, peca: Peca, esquerda: number, topo: number, largura: number, altura: number, completa?: boolean) {
  const angulo = (peca.endireitar ?? 0) * Math.PI / 180;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(esquerda, topo, largura, altura, raioDosCantos(peca, largura, altura));
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000';
  if ((peca.zoom ?? 1) < 1) ctx.fillRect(esquerda, topo, largura, altura); // preto onde a foto não alcança
  ctx.translate(esquerda + largura / 2, topo + altura / 2);
  ctx.rotate(angulo);
  // girada, a foto precisa crescer um pouco para os cantos do quadro não ficarem vazios
  const folga = Math.cos(angulo) + Math.abs(Math.sin(angulo)) * Math.max(largura / altura, altura / largura);
  ctx.scale(folga, folga);
  const dentro = fotoNoQuadro(peca, largura, altura);
  ctx.drawImage(fonteDaPeca(peca, completa), dentro.x - largura / 2, dentro.y - altura / 2, dentro.w, dentro.h);
  ctx.restore();
}

// Bordas esfumadas: a foto é desenhada à parte e apagada aos poucos perto da beirada.
// A máscara é a sombra borrada de um retângulo menor (o ctx.filter não é confiável no Safari).
const camada = document.createElement('canvas');
const mascara = document.createElement('canvas');
function pintarEsfumada(ctx: CanvasRenderingContext2D, peca: Peca, esquerda: number, topo: number, largura: number, altura: number, completa?: boolean) {
  camada.width = mascara.width = largura;
  camada.height = mascara.height = altura;
  const c = camada.getContext('2d')!;
  pintarFoto(c, peca, 0, 0, largura, altura, completa);
  const faixa = peca.esfumado! / 100 * 0.25 * Math.min(largura, altura);
  const m = mascara.getContext('2d')!;
  const longe = largura * 2; // o retângulo fica fora do canvas; só a sombra cai dentro
  m.shadowColor = '#000';
  m.shadowBlur = faixa;
  m.shadowOffsetX = longe;
  m.beginPath();
  m.roundRect(faixa - longe, faixa, largura - 2 * faixa, altura - 2 * faixa,
    Math.max(0, raioDosCantos(peca, largura, altura) - faixa));
  m.fill();
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mascara, 0, 0);
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(camada, esquerda, topo);
}

// a espessura acompanha o mural, e não a foto: todas as bordas iguais ficam iguais
function pintarBorda(ctx: CanvasRenderingContext2D, peca: Peca, esquerda: number, topo: number, largura: number, altura: number, ladoDoMural: number) {
  const espessura = peca.borda! / 100 * 0.05 * ladoDoMural;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(esquerda, topo, largura, altura, raioDosCantos(peca, largura, altura));
  ctx.clip();
  ctx.lineWidth = 2 * espessura; // a metade de fora é cortada
  ctx.strokeStyle = peca.corBorda ?? '#ffffff';
  ctx.stroke();
  ctx.restore();
}

function pintarMural(ctx: CanvasRenderingContext2D, l: number, a: number, completa = false) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, l, a);
  ctx.imageSmoothingQuality = 'high';
  for (const peca of pecas) {
    const { x, y, w, h } = caixa(peca, l, a);
    // bordas em pixels inteiros: peças encostadas não deixam um risco entre elas
    const esquerda = Math.round(x), topo = Math.round(y);
    const largura = Math.max(1, Math.round(x + w) - esquerda), altura = Math.max(1, Math.round(y + h) - topo);
    (peca.esfumado ? pintarEsfumada : pintarFoto)(ctx, peca, esquerda, topo, largura, altura, completa);
    if (peca.borda) pintarBorda(ctx, peca, esquerda, topo, largura, altura, Math.min(l, a));
  }
}

// quantos pixels da prévia cabem em um pixel da tela
const escalaDaPrevia = () => previa.width / (previa.getBoundingClientRect().width || previa.width);

// logo abaixo da foto escolhida; sem espaço ali, dentro dela
function posicionarBotaoDeEditar() {
  if (!escolhida || editando) return;
  const c = caixa(escolhida!, previa.width, previa.height);
  const base = c.y + c.h;
  const cabeAbaixo = base + 58 * escalaDaPrevia() < previa.height;
  const botao = $('editar-peca');
  botao.style.left = `clamp(72px, ${(c.x + c.w / 2) / previa.width * 100}%, calc(100% - 72px))`;
  botao.style.top = `calc(${prenderNoMural(base / previa.height, 0, 1) * 100}% + ${cabeAbaixo ? 14 : -52}px)`;
}

function desenharPrevia() {
  posicionarBotaoDeEditar();
  [previa.width, previa.height] = medidas(LADO_DA_PREVIA);
  const ctx = previa.getContext('2d')!;
  pintarMural(ctx, previa.width, previa.height);
  if (!pecas.length) { // vazio, o quadro diz por onde começar
    ctx.fillStyle = '#948c92';
    ctx.font = `${16 * escalaDaPrevia()}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ['Toque em + Fotos', 'para começar'].forEach((linha, i) =>
      ctx.fillText(linha, previa.width / 2, previa.height / 2 + (i - 0.5) * 24 * escalaDaPrevia()));
  }
  const e = escalaDaPrevia();
  ctx.strokeStyle = '#ff4fa3';
  ctx.lineWidth = e;
  for (const { eixo, em } of guias) {
    ctx.beginPath();
    if (eixo === 'x') { ctx.moveTo(em, 0); ctx.lineTo(em, previa.height); }
    else { ctx.moveTo(0, em); ctx.lineTo(previa.width, em); }
    ctx.stroke();
  }
  if (!escolhida) return;
  const { x, y, w, h } = caixa(escolhida!, previa.width, previa.height);
  ctx.strokeStyle = ctx.fillStyle = '#6fc2b5';
  ctx.lineWidth = 2 * e;
  if (editando) ctx.setLineDash([8 * e, 6 * e]); // tracejado: agora se mexe na foto
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  if (editando) return;
  ctx.beginPath();
  ctx.arc(x + w, y + h, 9 * e, 0, Math.PI * 2); // alça de tamanho
  ctx.fill();
}

// a lista de miniaturas e os botões acompanham a escolha
function atualizarMural() {
  pecas.forEach(pintarMiniatura);
  $('lista-mural').replaceChildren(...pecas.map((peca, i) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.setAttribute('aria-label', `Foto ${i + 1}`);
    botao.setAttribute('aria-pressed', String(peca === escolhida));
    botao.append(peca.miniatura);
    botao.addEventListener('click', () => { selecionar(peca); atualizarMural(); });
    return botao;
  }));
  $('gerar-mural').disabled = !pecas.length;
  $('grade-mural').disabled = pecas.length < 2;
  $('grade-mural').textContent = antesDaGrade ? 'Desfazer grade' : 'Organizar em grade';
  editando &&= !!escolhida;
  janelaMural.classList.toggle('editando', editando);
  $('editor-mural').hidden = !editando;
  $('editar-peca').hidden = !escolhida || editando;
  if (editando) mostrarAjustes();
  desenharPrevia();
}

// os controles do painel mostram os valores da peça escolhida
function mostrarAjustes() {
  mostrarTamanhoDaPeca();
  mostrarZoomDaPeca();
  mostrarCores();
  $('endireitar-mural').value = String(escolhida!.endireitar ?? 0);
  $('valor-endireitar').textContent = `${escolhida!.endireitar ?? 0}°`;
  $('cantos-mural').value = String(escolhida!.cantos ?? 0);
  $('valor-cantos').textContent = `${escolhida!.cantos ?? 0}%`;
  for (const nome of ['borda', 'esfumado'] as const) {
    $(`${nome}-mural`).value = String(escolhida![nome] ?? 0);
    $(`valor-${nome}`).textContent = `${escolhida![nome] ?? 0}%`;
  }
  const cor = escolhida!.corBorda ?? '#ffffff';
  $('cor-borda-mural').value = cor;
  for (const botao of document.querySelectorAll<HTMLElement>('[data-cor-borda]')) botao.setAttribute('aria-pressed', String(botao.dataset.corBorda === cor));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-espelha]')) botao.setAttribute('aria-pressed', String(!!escolhida!.espelho));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-quadro]')) {
    botao.setAttribute('aria-pressed', String(Number(botao.dataset.quadro) === (escolhida!.formato ?? 0)));
  }
}

function mostrarTamanhoDaPeca() {
  const valor = escolhida ? Math.round(escolhida!.largura * 100) : '';
  $('tamanho-mural').value = String(valor || 50);
  $('numero-mural').value = String(valor);
}

// depois de um ajuste à mão, não há mais uma grade para desfazer
function esquecerGrade() {
  if (!antesDaGrade) return;
  antesDaGrade = null;
  $('grade-mural').textContent = 'Organizar em grade';
}

function mudarTamanho(porcento: number) {
  if (!escolhida || !porcento) return;
  esquecerGrade();
  escolhida!.largura = prenderNoMural(porcento, 10, 200) / 100;
  desenharPrevia();
}

// ---------- Enquadramento de uma foto ----------
function mostrarZoomDaPeca() {
  $('zoom-mural').min = String(Math.floor(zoomDaFotoInteira(escolhida!) * 100));
  $('zoom-mural').value = String(Math.round((escolhida!.zoom ?? 1) * 100));
  $('valor-zoom-mural').textContent = `${$('zoom-mural').value}%`;
}

function ajustarZoom(zoom: number) {
  escolhida!.zoom = prenderNoMural(zoom, zoomDaFotoInteira(escolhida!), 4);
  mostrarZoomDaPeca();
  desenharPrevia();
}

// move a foto dentro do quadro, em pixels da prévia
function moverFoto(dx: number, dy: number) {
  const c = caixa(escolhida!, previa.width, previa.height);
  const dentro = fotoNoQuadro(escolhida!, c.w, c.h);
  const sobraX = c.w - dentro.w, sobraY = c.h - dentro.h; // negativa quando a foto passa do quadro
  if (Math.abs(sobraX) > 0.5) escolhida!.focoX = prenderNoMural((dentro.x + dx) / sobraX, 0, 1);
  if (Math.abs(sobraY) > 0.5) escolhida!.focoY = prenderNoMural((dentro.y + dy) / sobraY, 0, 1);
  desenharPrevia();
}

// como tudo estava quando o painel abriu, para o Cancelar do celular
let antesDeEditar: { antesDaGrade: Arrumacao | null; pecas: { peca: Peca; dados: Peca }[] } | null = null;

function abrirEditor() {
  if (!escolhida) return;
  editando = true;
  antesDeEditar = { antesDaGrade, pecas: pecas.map(peca => ({ peca, dados: { ...peca } })) };
  avisoDoMural('');
  mostrarFerramentas();
  atualizarMural();
  previa.focus();
}

const guardada = (imagem: ImageBitmap) => !!antesDeEditar?.pecas.some(({ dados }) => dados.imagem === imagem);

function fecharEditor() {
  // as imagens guardadas que ninguém mais usa podem sair da memória
  for (const { peca, dados } of antesDeEditar?.pecas ?? []) {
    if (dados.imagem !== peca.imagem && dados.imagem !== dados.original) dados.imagem.close();
  }
  antesDeEditar = null;
  editando = false;
  atualizarMural();
}

function cancelarEdicao() {
  if (girando || !antesDeEditar) return;
  for (const { peca, dados } of antesDeEditar.pecas) {
    if (!pecas.includes(peca)) continue;
    if (peca.imagem !== dados.imagem && peca.imagem !== peca.original) peca.imagem.close();
    for (const nome of Object.keys(peca)) delete peca[nome as keyof Peca];
    Object.assign(peca, dados);
  }
  antesDaGrade = antesDeEditar.antesDaGrade;
  antesDeEditar = null;
  editando = false;
  atualizarMural();
}

// ferramenta aberta e, no celular, qual controle de cada uma aparece
const controleDe: Record<Aba, string> = { recorte: 'quadro', girar: 'giro', forma: 'cantos', cor: 'brilho' };
function mostrarFerramentas(aba = $('editor-mural').dataset.aba as Aba) {
  $('editor-mural').dataset.aba = aba;
  for (const botao of document.querySelectorAll<HTMLElement>('.abas-editor button')) botao.setAttribute('aria-pressed', String(botao.dataset.aba === aba));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-escolhe]')) {
    botao.hidden = botao.dataset.tool !== aba;
    botao.setAttribute('aria-pressed', String(botao.dataset.escolhe === controleDe[aba]));
  }
  for (const controle of document.querySelectorAll<HTMLElement>('.controle')) {
    controle.classList.toggle('ativo', controle.dataset.ctl === controleDe[aba]);
  }
}

// escolher outra foto com o painel aberto passa a editar a nova
function selecionar(peca: Peca | null) { escolhida = peca; }

// ao mudar o formato do quadro a foto ocupa a mesma área: ida e volta não a encolhem
function manterArea(peca: Peca, proporcaoAntiga: number) {
  peca.largura = prenderNoMural(peca.largura * Math.sqrt(proporcaoDaPeca(peca) / proporcaoAntiga), 0.1, 2);
}

// Muda o formato do quadro (0 = o da própria foto)
function mudarQuadro(formato: number) {
  esquecerGrade();
  const antes = proporcaoDaPeca(escolhida!);
  escolhida!.formato = escolhida!.corte = formato || undefined;
  delete escolhida!.zoom;
  delete escolhida!.focoX;
  delete escolhida!.focoY;
  manterArea(escolhida!, antes);
  atualizarMural();
}

// ---------- Girar e espelhar ----------
// A imagem da peça é refeita: assim o recorte, a grade e o tamanho continuam valendo sem contas extras
async function transformar(peca: Peca, giro: number, espelhar: boolean) {
  const { imagem } = peca;
  const deitada = giro % 180 !== 0;
  const tela = document.createElement('canvas');
  tela.width = deitada ? imagem.height : imagem.width;
  tela.height = deitada ? imagem.width : imagem.height;
  const ctx = tela.getContext('2d')!;
  ctx.translate(tela.width / 2, tela.height / 2);
  if (espelhar) ctx.scale(-1, 1);
  ctx.rotate(giro * Math.PI / 180);
  ctx.drawImage(imagem, -imagem.width / 2, -imagem.height / 2);
  trocarImagem(peca, await createImageBitmap(tela));
}

function trocarImagem(peca: Peca, nova: ImageBitmap) {
  if (peca.imagem !== peca.original && !guardada(peca.imagem)) peca.imagem.close();
  peca.imagem = nova;
  peca.miniatura = criarMiniatura(nova);
}

let girando = false; // um giro de cada vez: cada um parte do resultado do anterior
async function girar(giro: number, espelhar = false) {
  const peca = escolhida;
  if (!peca || girando) return;
  girando = true;
  const antes = proporcaoDaPeca(peca);
  await transformar(peca, giro, espelhar);
  girando = false;
  delete peca.focoX;
  delete peca.focoY;
  if (espelhar) peca.espelho = !peca.espelho;
  // sem recorte, o quadro deita junto e mantém o mesmo tamanho na tela
  else if (!peca.corte) peca.largura = prenderNoMural(peca.largura / antes, 0.1, 2);
  atualizarMural();
}

// volta a foto ao que era ao entrar no mural; o lugar e o tamanho do quadro ficam
function restaurar() {
  const peca = escolhida!;
  const antes = proporcaoDaPeca(peca);
  trocarImagem(peca, peca.original);
  for (const nome of ['zoom', 'focoX', 'focoY', 'endireitar', 'cantos', 'borda', 'corBorda', 'esfumado', 'espelho', 'formato', ...CORES] as const) delete peca[nome];
  if (!antesDaGrade) {
    delete peca.corte;
    manterArea(peca, antes);
  }
  atualizarMural();
}

// ---------- Grade ----------
// Células do mesmo tamanho; cada foto é recortada para encher a sua.
// Com número ímpar a partir de 5, a foto de cima fica no centro, sobre as outras.
function montarGrade() {
  const comDestaque = pecas.length >= 5 && pecas.length % 2 === 1;
  const celulas = pecas.length - (comDestaque ? 1 : 0);
  let colunas = Math.ceil(Math.sqrt(celulas));
  if (celulas === 3 || celulas === 8) colunas = celulas === 3 ? 3 : 4;
  let linhas = Math.ceil(celulas / colunas);
  if (proporcaoDoMural() < 1 && colunas * linhas === celulas) [colunas, linhas] = [linhas, colunas]; // em pé, empilha
  pecas.slice(0, celulas).forEach((peca, i) => {
    const linha = Math.floor(i / colunas);
    const nestaLinha = Math.min(colunas, celulas - linha * colunas); // a última, incompleta, fica centrada
    peca.largura = 1 / colunas;
    peca.corte = proporcaoDoMural() * linhas / colunas;
    peca.x = (i % colunas + 0.5 + (colunas - nestaLinha) / 2) / colunas;
    peca.y = (linha + 0.5) / linhas;
  });
  if (comDestaque) {
    const peca = pecas.at(-1)!;
    peca.corte = peca.formato;
    Object.assign(peca, { x: 0.5, y: 0.5, largura: Math.min(0.38, 0.45 * proporcaoDaPeca(peca) / proporcaoDoMural()) });
  }
}

function alternarGrade() {
  if (antesDaGrade) {
    // volta só o que a grade mudou: o que foi aproximado ou enquadrado depois continua
    for (const [peca, antes] of antesDaGrade) {
      Object.assign(peca, antes);
      if (peca.zoom! < zoomDaFotoInteira(peca)) peca.zoom = zoomDaFotoInteira(peca);
    }
    antesDaGrade = null;
  } else {
    antesDaGrade = pecas.map((peca): Arrumacao[number] => [peca, { x: peca.x, y: peca.y, largura: peca.largura, corte: peca.corte }]);
    montarGrade();
  }
  atualizarMural();
}

// ---------- Ímã ----------
// Linhas em que vale a pena alinhar: bordas e meio do mural e das outras fotos
function linhasDeApoio(eixo: Eixo, l: number, a: number) {
  const tamanho = eixo === 'x' ? l : a;
  const linhas = [0, tamanho / 2, tamanho];
  for (const peca of pecas) {
    if (peca === escolhida) continue;
    const c = caixa(peca, l, a);
    const [inicio, lado] = eixo === 'x' ? [c.x, c.w] : [c.y, c.h];
    linhas.push(inicio, inicio + lado / 2, inicio + lado);
  }
  return linhas;
}

// Ao mover: se uma borda ou o meio da foto passa perto de uma linha, encaixa nela
function grudarPosicao(l: number, a: number) {
  const limite = IMA * escalaDaPrevia();
  for (const eixo of ['x', 'y'] as const) {
    const c = caixa(escolhida!, l, a);
    const [inicio, lado, tamanho] = eixo === 'x' ? [c.x, c.w, l] : [c.y, c.h, a];
    let melhor: { falta: number; em: number } | null = null;
    for (const em of linhasDeApoio(eixo, l, a)) {
      for (const borda of [inicio + lado / 2, inicio, inicio + lado]) { // o meio tem preferência
        const falta = em - borda;
        if (Math.abs(falta) < limite && (!melhor || Math.abs(falta) < Math.abs(melhor.falta) - 0.5)) melhor = { falta, em };
      }
    }
    if (!melhor) continue;
    escolhida![eixo] = prenderNoMural(escolhida![eixo] + melhor.falta / tamanho, 0, 1);
    guias.push({ eixo, em: melhor.em });
  }
}

// Ao redimensionar: encaixa na largura de outra foto ou numa linha de apoio
function grudarTamanho(l: number, a: number) {
  const limite = IMA * 2 * escalaDaPrevia();
  const largura = escolhida!.largura * l;
  const proporcao = proporcaoDaPeca(escolhida!);
  const opcoes: { w: number; guia?: Guia }[] = pecas.filter(peca => peca !== escolhida).map(peca => ({ w: peca.largura * l }));
  for (const em of linhasDeApoio('x', l, a)) opcoes.push({ w: (em - escolhida!.x * l) * 2, guia: { eixo: 'x', em } });
  for (const em of linhasDeApoio('y', l, a)) opcoes.push({ w: (em - escolhida!.y * a) * 2 * proporcao, guia: { eixo: 'y', em } });
  const perto = opcoes.filter(o => o.w > 0 && Math.abs(o.w - largura) < limite)
    .sort((um, outro) => Math.abs(um.w - largura) - Math.abs(outro.w - largura))[0];
  if (!perto) return;
  escolhida!.largura = prenderNoMural(perto.w / l, 0.1, 2);
  if (perto.guia) guias.push(perto.guia);
}

function criarMiniatura(imagem: ImageBitmap) {
  const miniatura = document.createElement('canvas');
  miniatura.width = miniatura.height = 48;
  const lado = Math.min(imagem.width, imagem.height);
  miniatura.getContext('2d')!.drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, 48, 48);
  return miniatura;
}

function criarPeca(imagem: ImageBitmap) {
  esquecerGrade();
  const primeira = !pecas.length;
  if (primeira) proporcaoOriginal = imagem.width / imagem.height;
  const [x, y] = primeira ? [0.5, 0.5] : LUGARES[(pecas.length - 1) % LUGARES.length];
  escolhida = { imagem, original: imagem, miniatura: criarMiniatura(imagem), x, y, largura: primeira ? 1 : 0.5 };
  // a primeira enche o mural sem passar da altura
  if (primeira) escolhida!.largura = Math.min(1, imagem.width / imagem.height / proporcaoDoMural());
  pecas.push(escolhida!);
}

async function reduzida(origem: ImageBitmapSource) {
  const imagem = await createImageBitmap(origem);
  const escala = LADO_DA_PECA / Math.max(imagem.width, imagem.height);
  if (escala >= 1) return imagem;
  const menor = await createImageBitmap(imagem, {
    resizeWidth: Math.round(imagem.width * escala),
    resizeHeight: Math.round(imagem.height * escala),
    resizeQuality: 'high',
  });
  imagem.close();
  return menor;
}

async function adicionarFotos(arquivos: Iterable<File>) {
  let falhas = 0;
  let sobraram = 0;
  for (const arquivo of arquivos) { // uma de cada vez, para manter a ordem escolhida
    if (pecas.length >= MAXIMO_DE_PECAS) { sobraram++; continue; }
    try {
      criarPeca(await reduzida(arquivo));
      atualizarMural();
    } catch {
      falhas++;
    }
  }
  avisoDoMural([
    falhas && `${falhas} arquivo(s) não puderam ser abertos.`,
    sobraram && `O mural aceita até ${MAXIMO_DE_PECAS} fotos.`,
  ].filter(Boolean).join(' '));
}

// a última removida fica guardada para o Desfazer
let removida: { peca: Peca; posicao: number; grade: Arrumacao | null } | null = null;

function remover() {
  const posicao = pecas.indexOf(escolhida!);
  if (posicao < 0) return;
  removida?.peca.imagem.close();
  removida?.peca.original.close(); // fechar duas vezes a mesma não faz mal
  const grade = antesDaGrade;
  esquecerGrade();
  const [peca] = pecas.splice(posicao, 1);
  removida = { peca, posicao, grade };
  antesDeEditar = null;
  editando = false;
  escolhida = pecas[Math.min(posicao, pecas.length - 1)] ?? null;
  avisoDoMural('Foto removida', 'Desfazer', desfazerRemocao);
  atualizarMural();
}

function desfazerRemocao() {
  if (!removida || pecas.length >= MAXIMO_DE_PECAS) return;
  const { peca, posicao, grade } = removida;
  removida = null;
  pecas.splice(posicao, 0, peca);
  antesDaGrade ??= grade;
  escolhida = peca;
  avisoDoMural('');
  atualizarMural();
}

// Põe a peça em outra posição da ordem. Com a grade ativa, as fotos trocam de quadro junto
// (a última é a do centro); fora dela, muda só quem fica por cima.
function reordenar(peca: Peca, para: number) {
  const de = pecas.indexOf(peca);
  if (de < 0 || para < 0 || para >= pecas.length || de === para) return;
  pecas.splice(de, 1);
  pecas.splice(para, 0, peca);
  if (antesDaGrade) montarGrade();
  atualizarMural();
}

// ---------- Arrastar miniaturas ----------
const listaDoMural = $('lista-mural');
let miniatura: { peca: Peca; x: number; y: number; arrastando: boolean } | null = null; // a que está sendo segurada

function moverPara(x: number, y: number) {
  esquecerGrade();
  escolhida!.x = prenderNoMural(x, 0, 1); // o centro fica dentro: a foto nunca some do mural
  escolhida!.y = prenderNoMural(y, 0, 1);
}

// ---------- Ponteiro (mouse e toque) ----------
function ponto(evento: MouseEvent) {
  const r = previa.getBoundingClientRect();
  return {
    x: (evento.clientX - r.left) / r.width * previa.width,
    y: (evento.clientY - r.top) / r.height * previa.height,
  };
}

// um clique que treme não é um arraste: só vale depois de alguns pixels (o dedo treme mais que o mouse)
const folgaDoArraste = ({ clientX, clientY, pointerType }: PointerEvent) => ({ x: clientX, y: clientY, raio: pointerType === 'touch' ? 10 : 4 });

// ---------- Botões ----------
async function abrirMural() {
  if (janelaMural.open) return;
  janelaMural.showModal();
  avisoDoMural('');
  // a foto aberta no retrato entra no mural (a não ser que ela já seja o próprio mural)
  if (foto && foto !== fotoVista) {
    fotoVista = foto;
    criarPeca(await reduzida(foto));
  }
  atualizarMural();
}

async function gerarMural() {
  const final = document.createElement('canvas');
  [final.width, final.height] = medidas(LADO_DO_MURAL);
  pintarMural(final.getContext('2d')!, final.width, final.height, true);
  const imagem = await createImageBitmap(final);
  fotoVista = imagem;
  janelaMural.close();
  usarFoto(imagem);
}
// escolher uma cor sem ter borda liga uma fina, para a escolha aparecer
function corDaBorda(cor: string) {
  escolhida!.corBorda = cor;
  escolhida!.borda ||= 20;
  mostrarAjustes();
  desenharPrevia();
}

// Liga os controles; chamado por principal.ts
export function iniciar() {
  listaDoMural.addEventListener('pointerdown', evento => {
    const botao = (evento.target as Element).closest('button');
    if (!botao || evento.button !== 0) return;
    const peca = pecas[[...listaDoMural.children].indexOf(botao)];
    miniatura = { peca, x: evento.clientX, y: evento.clientY, arrastando: false };
  });

  listaDoMural.addEventListener('pointermove', evento => {
    if (!miniatura) return;
    if (!miniatura.arrastando) {
      // um pequeno tremor ainda é um clique
      if (Math.hypot(evento.clientX - miniatura.x, evento.clientY - miniatura.y) < 6) return;
      miniatura.arrastando = true;
      // a lista segura o ponteiro, porque os botões são recriados a cada troca
      listaDoMural.setPointerCapture(evento.pointerId);
      selecionar(miniatura.peca);
      atualizarMural();
    }
    const sob = document.elementFromPoint(evento.clientX, evento.clientY)?.closest('#lista-mural button');
    if (sob) reordenar(miniatura.peca, [...listaDoMural.children].indexOf(sob));
  });

  for (const fim of ['pointerup', 'pointercancel']) addEventListener(fim, () => { miniatura = null; });

  listaDoMural.addEventListener('keydown', evento => {
    const passo = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[evento.key];
    const de = [...listaDoMural.children].indexOf(evento.target as Element);
    if (!passo || de < 0) return;
    evento.preventDefault();
    selecionar(pecas[de]);
    reordenar(pecas[de], de + passo);
    (listaDoMural.children[pecas.indexOf(escolhida!)] as HTMLElement).focus();
  });

  previa.addEventListener('pointerdown', evento => {
    if (evento.button !== 0) return;
    const p = ponto(evento);
    const { width: l, height: a } = previa;
    previa.setPointerCapture(evento.pointerId);
    if (escolhida && !editando) {
      const c = caixa(escolhida!, l, a);
      if (Math.hypot(p.x - c.x - c.w, p.y - c.y - c.h) < 22 * escalaDaPrevia()) {
        // o centro fica parado; a distância até ele diz quanto aumentar
        gesto = { tipo: 'tamanho', distancia: Math.hypot(c.w, c.h) / 2, largura: escolhida!.largura, folga: folgaDoArraste(evento) };
        return;
      }
    }
    selecionar(pecas.findLast(peca => { // a de cima primeiro
      const c = caixa(peca, l, a);
      return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h;
    }) ?? null);
    if (!escolhida) gesto = null;
    else if (editando) gesto = { tipo: 'foto', x: p.x, y: p.y };
    else gesto = { tipo: 'mover', dx: escolhida!.x - p.x / l, dy: escolhida!.y - p.y / a };
    if (gesto) gesto.folga = folgaDoArraste(evento);
    atualizarMural();
  });

  previa.addEventListener('pointermove', evento => {
    if (!gesto) return;
    const p = ponto(evento);
    const { width: l, height: a } = previa;
    if (gesto.tipo === 'foto') {
      moverFoto(p.x - gesto.x, p.y - gesto.y);
      Object.assign(gesto, { x: p.x, y: p.y });
      return;
    }
    if (gesto.folga) {
      if (Math.hypot(evento.clientX - gesto.folga.x, evento.clientY - gesto.folga.y) < gesto.folga.raio) return;
      delete gesto.folga; // passou da folga: daqui em diante acompanha tudo
    }
    guias = [];
    const solto = evento.altKey; // com Alt, sem ímã: ajuste fino
    if (gesto.tipo === 'mover') {
      moverPara(p.x / l + gesto.dx, p.y / a + gesto.dy);
      if (!solto) grudarPosicao(l, a);
    } else {
      esquecerGrade();
      const distancia = Math.hypot(p.x - escolhida!.x * l, p.y - escolhida!.y * a);
      escolhida!.largura = prenderNoMural(gesto.largura * distancia / gesto.distancia, 0.1, 2);
      if (!solto) grudarTamanho(l, a);
      mostrarTamanhoDaPeca();
    }
    desenharPrevia();
  });

  for (const fim of ['pointerup', 'pointercancel']) previa.addEventListener(fim, () => {
    gesto = null;
    guias = [];
    desenharPrevia();
  });

  previa.addEventListener('keydown', evento => {
    if (!escolhida) return;
    const seta = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[evento.key];
    if (evento.key === 'Delete') return remover();
    if (!seta) return;
    evento.preventDefault();
    if (editando) return moverFoto(seta[0] * 8, seta[1] * 8);
    moverPara(escolhida!.x + seta[0] * 0.01, escolhida!.y + seta[1] * 0.01);
    desenharPrevia();
  });

  $('abrir-mural').addEventListener('click', abrirMural);
  $('fechar-mural').addEventListener('click', () => janelaMural.close()); // a montagem fica guardada
  $('gerar-mural').addEventListener('click', gerarMural);
  $<HTMLSelectElement>('formato-mural').addEventListener('change', () => {
    if (antesDaGrade) montarGrade(); // as células mudam junto com o formato
    desenharPrevia();
  });
  $('grade-mural').addEventListener('click', alternarGrade);
  $('zoom-mural').addEventListener('input', () => ajustarZoom(Number($('zoom-mural').value) / 100));
  $('foto-inteira').addEventListener('click', () => ajustarZoom(zoomDaFotoInteira(escolhida!)));
  $('editar-peca').addEventListener('click', abrirEditor);
  previa.addEventListener('dblclick', () => { if (!editando) abrirEditor(); });
  // enquanto se arrasta, o botão sai da frente
  previa.addEventListener('pointerdown', () => $('editar-peca').classList.add('arrastando'));
  for (const fim of ['pointerup', 'pointercancel']) addEventListener(fim, () => $('editar-peca').classList.remove('arrastando'));
  $('concluir-editor').addEventListener('click', fecharEditor);
  $('restaurar-peca').addEventListener('click', restaurar);
  $('cancelar-editor').addEventListener('click', cancelarEdicao);
  for (const botao of document.querySelectorAll<HTMLElement>('[data-giro]')) botao.addEventListener('click', () => girar(Number(botao.dataset.giro)));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-espelha]')) botao.addEventListener('click', () => girar(0, true));
  for (const botao of document.querySelectorAll<HTMLElement>('.abas-editor button')) {
    botao.addEventListener('click', () => mostrarFerramentas(botao.dataset.aba as Aba));
  }
  for (const botao of document.querySelectorAll<HTMLElement>('[data-escolhe]')) {
    botao.addEventListener('click', () => {
      controleDe[botao.dataset.tool as Aba] = botao.dataset.escolhe!;
      mostrarFerramentas();
    });
  }
  for (const botao of document.querySelectorAll<HTMLElement>('[data-quadro]')) {
    botao.addEventListener('click', () => mudarQuadro(Number(botao.dataset.quadro)));
  }
  for (const [id, nome] of [['endireitar-mural', 'endireitar'], ['cantos-mural', 'cantos'], ['borda-mural', 'borda'], ['esfumado-mural', 'esfumado']] as const) {
    $(id).addEventListener('input', () => {
      escolhida![nome] = Number($(id).value);
      mostrarAjustes();
      desenharPrevia();
    });
  }
  for (const nome of CORES) $(`${nome}-mural`).addEventListener('input', evento => mudarCor(nome, Number((evento.target as HTMLInputElement).value)));
  for (const botao of document.querySelectorAll<HTMLElement>('[data-cor-borda]')) botao.addEventListener('click', () => corDaBorda(botao.dataset.corBorda!));
  $('cor-borda-mural').addEventListener('input', evento => corDaBorda((evento.target as HTMLInputElement).value));
  // Esc fecha primeiro o painel, depois o mural
  janelaMural.addEventListener('cancel', evento => {
    if (!editando) return;
    evento.preventDefault();
    fecharEditor();
  });
  previa.addEventListener('wheel', evento => {
    if (!editando) return;
    evento.preventDefault();
    ajustarZoom((escolhida!.zoom ?? 1) * Math.exp(-evento.deltaY * 0.001));
  }, { passive: false });
  $('remover-peca').addEventListener('click', remover);
  $('tamanho-mural').addEventListener('input', () => {
    mudarTamanho(Number($('tamanho-mural').value));
    $('numero-mural').value = $('tamanho-mural').value;
  });
  // digitando, só vale um número já completo; ao sair do campo ele é ajustado aos limites
  $('numero-mural').addEventListener('input', () => {
    const valor = Number($('numero-mural').value);
    if (valor < 10 || valor > 200) return;
    mudarTamanho(valor);
    $('tamanho-mural').value = String(valor);
  });
  $('numero-mural').addEventListener('change', () => {
    mudarTamanho(Number($('numero-mural').value));
    mostrarTamanhoDaPeca();
  });
  $('arquivos-mural').addEventListener('change', evento => {
    adicionarFotos([...(evento.target as HTMLInputElement).files!]);
    (evento.target as HTMLInputElement).value = ''; // permite escolher a mesma foto de novo
  });

  // com o mural aberto, o que for solto entra nele, e não no retrato (app.ts)
  janelaMural.addEventListener('dragover', evento => { evento.preventDefault(); evento.stopPropagation(); });
  janelaMural.addEventListener('drop', evento => {
    evento.preventDefault();
    evento.stopPropagation();
    adicionarFotos([...evento.dataTransfer!.files]);
  });
}
