// Mural: várias fotos arrastadas, redimensionadas e sobrepostas. No fim viram uma imagem só,
// que segue o mesmo caminho de uma foto comum: o resto do programa nem fica sabendo.
// Usa o que o app.js define: foto, usarFoto, $, telaDeToque.

const janelaMural = $('janela-mural');
const previa = $('previa-mural');
const pecas = [];            // a ordem da lista é a ordem de sobreposição
let escolhida = null;        // a peça selecionada
let gesto = null;          // o que está sendo feito com o ponteiro
let proporcaoOriginal = 4 / 5;
let fotoVista = null;        // a última foto que o mural já conhece

const MAXIMO_DE_PECAS = 20;
const LADO_DA_PECA = telaDeToque ? 1200 : 2000;   // fotos grandes são reduzidas ao entrar
const LADO_DO_MURAL = telaDeToque ? 1080 : 1920;  // maior lado da imagem gerada
const LADO_DA_PREVIA = 1000;
// onde cada foto nova aparece, para não caírem todas uma em cima da outra
const LUGARES = [[0.3, 0.3], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7], [0.5, 0.5]];

const avisoDoMural = texto => { $('aviso-mural').textContent = texto; };
const prenderNoMural = (valor, minimo, maximo) => Math.min(Math.max(valor, minimo), maximo);

function proporcaoDoMural() {
  const valor = $('formato-mural').value;
  return valor === 'original' ? proporcaoOriginal : Number(valor);
}

function medidas(maiorLado) {
  const proporcao = proporcaoDoMural(); // largura / altura
  return proporcao > 1 ? [maiorLado, Math.round(maiorLado / proporcao)] : [Math.round(maiorLado * proporcao), maiorLado];
}

// x e y são o centro, em fração do mural; `largura` é fração da largura dele.
// A altura vem da proporção da própria foto: trocar o formato não distorce ninguém.
function caixa({ imagem, x, y, largura }, l, a) {
  const w = largura * l;
  const h = w * imagem.height / imagem.width;
  return { x: x * l - w / 2, y: y * a - h / 2, w, h };
}

// a mesma função desenha a prévia e a imagem final
function pintarMural(ctx, l, a) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, l, a);
  ctx.imageSmoothingQuality = 'high';
  for (const peca of pecas) {
    const { x, y, w, h } = caixa(peca, l, a);
    ctx.drawImage(peca.imagem, x, y, w, h);
  }
}

// quantos pixels da prévia cabem em um pixel da tela
const escalaDaPrevia = () => previa.width / (previa.getBoundingClientRect().width || previa.width);

function desenharPrevia() {
  [previa.width, previa.height] = medidas(LADO_DA_PREVIA);
  const ctx = previa.getContext('2d');
  pintarMural(ctx, previa.width, previa.height);
  if (!pecas.length) { // vazio, o quadro diz por onde começar
    ctx.fillStyle = '#948c92';
    ctx.font = `${16 * escalaDaPrevia()}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ['Toque em + Fotos', 'para começar'].forEach((linha, i) =>
      ctx.fillText(linha, previa.width / 2, previa.height / 2 + (i - 0.5) * 24 * escalaDaPrevia()));
  }
  if (!escolhida) return;
  const e = escalaDaPrevia();
  const { x, y, w, h } = caixa(escolhida, previa.width, previa.height);
  ctx.strokeStyle = ctx.fillStyle = '#6fc2b5';
  ctx.lineWidth = 2 * e;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.arc(x + w, y + h, 9 * e, 0, Math.PI * 2); // alça de tamanho
  ctx.fill();
}

// a lista de miniaturas e os botões acompanham a escolha
function atualizarMural() {
  $('lista-mural').replaceChildren(...pecas.map((peca, i) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.setAttribute('aria-label', `Foto ${i + 1}`);
    botao.setAttribute('aria-pressed', peca === escolhida);
    botao.append(peca.miniatura);
    botao.addEventListener('click', () => { escolhida = peca; atualizarMural(); });
    return botao;
  }));
  const posicao = pecas.indexOf(escolhida);
  $('tamanho-mural').disabled = $('remover-peca').disabled = !escolhida;
  $('frente-peca').disabled = !escolhida || posicao === pecas.length - 1;
  $('tras-peca').disabled = !escolhida || posicao === 0;
  if (escolhida) $('tamanho-mural').value = Math.round(escolhida.largura * 100);
  $('gerar-mural').disabled = !pecas.length;
  desenharPrevia();
}

function criarPeca(imagem) {
  const miniatura = document.createElement('canvas');
  miniatura.width = miniatura.height = 48;
  const lado = Math.min(imagem.width, imagem.height);
  miniatura.getContext('2d').drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, 48, 48);
  const primeira = !pecas.length;
  if (primeira) proporcaoOriginal = imagem.width / imagem.height;
  const [x, y] = primeira ? [0.5, 0.5] : LUGARES[(pecas.length - 1) % LUGARES.length];
  escolhida = { imagem, miniatura, x, y, largura: primeira ? 1 : 0.5 };
  // a primeira enche o mural sem passar da altura
  if (primeira) escolhida.largura = Math.min(1, imagem.width / imagem.height / proporcaoDoMural());
  pecas.push(escolhida);
}

async function reduzida(origem) {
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

async function adicionarFotos(arquivos) {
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

function remover() {
  const posicao = pecas.indexOf(escolhida);
  if (posicao < 0) return;
  pecas.splice(posicao, 1)[0].imagem.close();
  escolhida = pecas[Math.min(posicao, pecas.length - 1)] ?? null;
  atualizarMural();
}

// troca a peça escolhida de lugar com a vizinha de cima (+1) ou de baixo (-1)
function mudarOrdem(passo) {
  const de = pecas.indexOf(escolhida);
  const para = de + passo;
  if (de < 0 || para < 0 || para >= pecas.length) return;
  [pecas[de], pecas[para]] = [pecas[para], pecas[de]];
  atualizarMural();
}

function moverPara(x, y) {
  escolhida.x = prenderNoMural(x, 0, 1); // o centro fica dentro: a foto nunca some do mural
  escolhida.y = prenderNoMural(y, 0, 1);
}

// ---------- Ponteiro (mouse e toque) ----------
function ponto(evento) {
  const r = previa.getBoundingClientRect();
  return {
    x: (evento.clientX - r.left) / r.width * previa.width,
    y: (evento.clientY - r.top) / r.height * previa.height,
  };
}

previa.addEventListener('pointerdown', evento => {
  if (evento.button !== 0) return;
  const p = ponto(evento);
  const { width: l, height: a } = previa;
  previa.setPointerCapture(evento.pointerId);
  if (escolhida) {
    const c = caixa(escolhida, l, a);
    if (Math.hypot(p.x - c.x - c.w, p.y - c.y - c.h) < 22 * escalaDaPrevia()) {
      // o centro fica parado; a distância até ele diz quanto aumentar
      gesto = { tipo: 'tamanho', distancia: Math.hypot(c.w, c.h) / 2, largura: escolhida.largura };
      return;
    }
  }
  escolhida = pecas.findLast(peca => { // a de cima primeiro
    const c = caixa(peca, l, a);
    return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h;
  }) ?? null;
  gesto = escolhida && { tipo: 'mover', dx: escolhida.x - p.x / l, dy: escolhida.y - p.y / a };
  atualizarMural();
});

previa.addEventListener('pointermove', evento => {
  if (!gesto) return;
  const p = ponto(evento);
  const { width: l, height: a } = previa;
  if (gesto.tipo === 'mover') {
    moverPara(p.x / l + gesto.dx, p.y / a + gesto.dy);
  } else {
    const distancia = Math.hypot(p.x - escolhida.x * l, p.y - escolhida.y * a);
    escolhida.largura = prenderNoMural(gesto.largura * distancia / gesto.distancia, 0.1, 2);
    $('tamanho-mural').value = Math.round(escolhida.largura * 100);
  }
  desenharPrevia();
});

for (const fim of ['pointerup', 'pointercancel']) previa.addEventListener(fim, () => { gesto = null; });

previa.addEventListener('keydown', evento => {
  if (!escolhida) return;
  const seta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[evento.key];
  if (evento.key === 'Delete') return remover();
  if (!seta) return;
  evento.preventDefault();
  moverPara(escolhida.x + seta[0] * 0.01, escolhida.y + seta[1] * 0.01);
  desenharPrevia();
});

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
  pintarMural(final.getContext('2d'), final.width, final.height);
  const imagem = await createImageBitmap(final);
  fotoVista = imagem;
  janelaMural.close();
  usarFoto(imagem);
}

$('abrir-mural').addEventListener('click', abrirMural);
$('fechar-mural').addEventListener('click', () => janelaMural.close()); // a montagem fica guardada
$('gerar-mural').addEventListener('click', gerarMural);
$('formato-mural').addEventListener('change', desenharPrevia);
$('remover-peca').addEventListener('click', remover);
$('frente-peca').addEventListener('click', () => mudarOrdem(1));
$('tras-peca').addEventListener('click', () => mudarOrdem(-1));
$('tamanho-mural').addEventListener('input', () => {
  escolhida.largura = Number($('tamanho-mural').value) / 100;
  desenharPrevia();
});
$('arquivos-mural').addEventListener('change', evento => {
  adicionarFotos([...evento.target.files]);
  evento.target.value = ''; // permite escolher a mesma foto de novo
});

// com o mural aberto, o que for solto entra nele, e não no retrato (app.js)
janelaMural.addEventListener('dragover', evento => { evento.preventDefault(); evento.stopPropagation(); });
janelaMural.addEventListener('drop', evento => {
  evento.preventDefault();
  evento.stopPropagation();
  adicionarFotos([...evento.dataTransfer.files]);
});
